"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";
import { X } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { CodeBlock } from "@/components/code-block";
import { EditLibraryForm } from "@/components/edit-library-form";
import { LibraryPackageSection } from "@/components/library-package-section";
import { LibrarySnippetsView } from "@/components/library-snippets-view";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Sheet,
  SheetClose,
  SheetBody,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  getLibrary,
  GetLibraryError,
  getLibraryProjects,
  GetLibraryProjectsError,
  type LibraryCompanionPackage,
  type LibraryPackage,
  type LibraryDetail,
  type LibraryProject,
} from "../lib/api/libraries";
import { installCommands } from "../lib/library-companion-packages-form";
import {
  associateLibraryToProject,
  AssociateLibraryToProjectError,
  listProjects,
  ListProjectsError,
  removeLibraryFromProject,
  RemoveLibraryFromProjectError,
} from "../lib/api/projects";
import { getCategories } from "../lib/api/categories";
import { listLibraryTags } from "../lib/api/tags";

type LibraryDetailDrawerProps = {
  libraryId: string | null;
  onOpenChange: (open: boolean) => void;
};

export function LibraryDetailDrawer({
  libraryId,
  onOpenChange,
}: LibraryDetailDrawerProps) {
  const open = libraryId !== null;

  const libraryQuery = useQuery({
    queryKey: ["library", libraryId],
    queryFn: () => getLibrary(libraryId as string),
    enabled: open,
    retry: false,
  });

  // categorias buscadas em paralelo com a biblioteca (não dentro do
  // conteúdo), pro chip já nascer com o nome
  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: () => getCategories(),
    enabled: open,
  });

  const library = libraryQuery.data;
  const categoryName = library?.categoryId
    ? (categoriesQuery.data?.find((c) => c.id === library.categoryId)?.name ??
      "Categoria")
    : "Sem categoria";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        {libraryQuery.isLoading && (
          <p className="text-[13px] text-muted-foreground">carregando...</p>
        )}

        {libraryQuery.isError && (
          <p className="text-[13px] text-destructive">
            {libraryQuery.error instanceof GetLibraryError
              ? libraryQuery.error.message
              : "Não foi possível carregar a biblioteca."}
          </p>
        )}

        {/* key: modo, form de associar e confirmação de remoção recomeçam do
            zero ao trocar de biblioteca; fechar desmonta (reabre no detalhe) */}
        {library && open && (
          <LibraryDrawerBody
            key={library.id}
            library={library}
            categoryName={categoryName}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

type LibraryDrawerBodyProps = {
  library: LibraryDetail;
  categoryName: string;
};

// "Editar" troca o conteúdo do mesmo drawer pro formulário (não abre página
// nem outro drawer); Cancelar/Salvar voltam pro detalhe
function LibraryDrawerBody({ library, categoryName }: LibraryDrawerBodyProps) {
  const [mode, setMode] = useState<"detail" | "edit">("detail");

  if (mode === "edit") {
    return (
      <EditLibraryForm
        library={library}
        titleAs={SheetTitle}
        onCancel={() => setMode("detail")}
        onSaved={() => setMode("detail")}
      />
    );
  }

  return (
    <LibraryDetailContent
      library={library}
      categoryName={categoryName}
      onEdit={() => setMode("edit")}
    />
  );
}

type LibraryDetailContentProps = {
  library: LibraryDetail;
  categoryName: string;
  onEdit: () => void;
};

function LibraryDetailContent({
  library,
  categoryName,
  onEdit,
}: LibraryDetailContentProps) {
  const libraryId = library.id;
  const queryClient = useQueryClient();
  const [projectToRemove, setProjectToRemove] = useState<LibraryProject | null>(
    null,
  );

  const tagsQuery = useQuery({
    queryKey: ["library-tags", libraryId],
    queryFn: () => listLibraryTags(libraryId),
  });

  const projectsQuery = useQuery({
    queryKey: ["library-projects", libraryId],
    queryFn: () => getLibraryProjects(libraryId),
    retry: false,
  });

  const removeMutation = useMutation({
    mutationFn: (projectId: string) =>
      removeLibraryFromProject(projectId, libraryId),
    onSuccess: (_, projectId) => {
      queryClient.invalidateQueries({
        queryKey: ["library-projects", libraryId],
      });
      queryClient.invalidateQueries({
        queryKey: ["project-libraries", projectId],
      });
      queryClient.invalidateQueries({ queryKey: ["libraries-catalog"] });
      queryClient.invalidateQueries({ queryKey: ["projects-overview"] });
    },
    onSettled: () => setProjectToRemove(null),
  });

  const associate = useAssociateProject(libraryId, projectsQuery.data);

  return (
    <>
      <SheetHeader>
        <div className="flex items-center gap-2.5">
          <SheetTitle>{library.name}</SheetTitle>
          <span className="rounded-[6px] border border-input bg-secondary px-[9px] py-[3px] text-[12px] text-muted-foreground">
            {categoryName}
          </span>
        </div>
      </SheetHeader>

      <SheetBody>
        <LibraryPackageSection library={library} />

        {/* só com vínculo: sem pacote não há o que instalar */}
        {library.package && (
          <LibraryInstallSection
            pkg={library.package}
            companionPackages={library.companionPackages ?? []}
          />
        )}

        <LibrarySnippetsView libraryId={library.id} />

        <div className="flex flex-col gap-2">
          <h3 className="text-[12.5px] font-medium text-secondary-foreground">
            Notas
          </h3>
          <p className="text-[13px] text-muted-foreground">
            {library.notes ?? "Sem notas."}
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <h3 className="text-[12.5px] font-medium text-secondary-foreground">
            Tags
          </h3>

          {tagsQuery.isLoading && (
            <p className="text-[13px] text-muted-foreground">carregando...</p>
          )}

          {tagsQuery.data && tagsQuery.data.length === 0 && (
            <p className="text-[13px] text-muted-foreground">
              Nenhuma tag associada a esta biblioteca ainda.
            </p>
          )}

          {tagsQuery.data && tagsQuery.data.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {tagsQuery.data.map((tag) => (
                <span
                  key={tag.id}
                  className="inline-flex items-center gap-1 rounded-full border border-input bg-secondary px-2.5 py-1 text-xs text-secondary-foreground"
                >
                  {tag.name}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <h3 className="text-[12.5px] font-medium text-secondary-foreground">
            Usada em
          </h3>

          {projectsQuery.isLoading && (
            <p className="text-[13px] text-muted-foreground">carregando...</p>
          )}

          {projectsQuery.isError && (
            <p className="text-[13px] text-destructive">
              {projectsQuery.error instanceof GetLibraryProjectsError
                ? projectsQuery.error.message
                : "Não foi possível carregar os projetos da biblioteca."}
            </p>
          )}

          {projectsQuery.data && projectsQuery.data.length === 0 && (
            <p className="text-[13px] text-muted-foreground">
              Esta biblioteca ainda não está associada a nenhum projeto.
            </p>
          )}

          {projectsQuery.data && projectsQuery.data.length > 0 && (
            <div className="rounded-[8px] border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Versão</TableHead>
                    <TableHead className="w-8" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {projectsQuery.data.map((project) => (
                    <TableRow key={project.id}>
                      <TableCell className="font-medium">
                        {project.name}
                      </TableCell>
                      <TableCell className="font-mono text-muted-foreground">
                        {project.version ?? "—"}
                      </TableCell>
                      <TableCell className="w-8 py-1.5 pr-2">
                        <button
                          type="button"
                          aria-label={`Remover de ${project.name}`}
                          disabled={removeMutation.isPending}
                          onClick={() => {
                            removeMutation.reset();
                            setProjectToRemove(project);
                          }}
                          className="flex size-6 items-center justify-center rounded-[6px] text-text-fainter hover:bg-chip hover:text-destructive disabled:opacity-50"
                        >
                          <X className="size-3.5" />
                        </button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {removeMutation.isError && (
            <p className="text-xs text-destructive">
              {removeMutation.error instanceof RemoveLibraryFromProjectError
                ? removeMutation.error.message
                : "Não foi possível remover a biblioteca do projeto. Tente novamente."}
            </p>
          )}
        </div>

        {projectsQuery.data && <AssociateProjectSection {...associate} />}

        <div className="mt-auto flex items-center justify-end gap-2.25 pt-0.5">
          {associate.availableProjects.length > 0 && (
            <Button
              type="submit"
              form={ASSOCIATE_FORM_ID}
              disabled={
                !associate.form.watch("projectId") ||
                associate.mutation.isPending
              }
            >
              {associate.mutation.isPending ? "associando..." : "Associar"}
            </Button>
          )}
          <Button type="button" variant="outline" onClick={onEdit}>
            Editar
          </Button>
          <SheetClose asChild>
            <Button type="button" variant="outline">
              Fechar
            </Button>
          </SheetClose>
        </div>
      </SheetBody>

      <AlertDialog
        open={projectToRemove !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setProjectToRemove(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogTitle>Remover do projeto</AlertDialogTitle>
          <AlertDialogDescription>
            Remover &quot;{library.name}&quot; de &quot;
            {projectToRemove?.name}&quot;? A versão registrada nessa associação
            será perdida — a biblioteca continua no catálogo.
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={removeMutation.isPending}
              onClick={(event) => {
                event.preventDefault();
                if (projectToRemove) {
                  removeMutation.mutate(projectToRemove.id);
                }
              }}
            >
              {removeMutation.isPending ? "removendo..." : "Remover"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

const associateProjectFormSchema = z.object({
  projectId: z.string().min(1, "Selecione um projeto"),
  version: z
    .string()
    .trim()
    .max(100, "A versão deve ter no máximo 100 caracteres"),
});

type AssociateProjectFormValues = z.infer<typeof associateProjectFormSchema>;

const ASSOCIATE_FORM_ID = "associate-project-form";

// estado do form vive aqui (e não na seção) porque o botão "Associar" fica no
// rodapé do drawer, fora do <form> — ligado a ele pelo atributo form=
function useAssociateProject(libraryId: string, usedIn?: LibraryProject[]) {
  const queryClient = useQueryClient();

  const userProjectsQuery = useQuery({
    queryKey: ["projects"],
    queryFn: () => listProjects(),
  });

  const form = useForm<AssociateProjectFormValues>({
    resolver: zodResolver(associateProjectFormSchema),
    defaultValues: { projectId: "", version: "" },
  });

  const mutation = useMutation({
    // a API rejeita version "" — campo vazio vira ausência da chave
    mutationFn: ({ projectId, version }: AssociateProjectFormValues) =>
      associateLibraryToProject(projectId, {
        libraryId,
        ...(version ? { version } : {}),
      }),
    onSuccess: (association) => {
      form.reset();
      queryClient.invalidateQueries({
        queryKey: ["library-projects", libraryId],
      });
      queryClient.invalidateQueries({
        queryKey: ["project-libraries", association.projectId],
      });
      queryClient.invalidateQueries({ queryKey: ["libraries-catalog"] });
      queryClient.invalidateQueries({ queryKey: ["projects-overview"] });
    },
  });

  // projetos que já usam a biblioteca saem do select — associar de novo só
  // daria 409
  const usedInIds = new Set((usedIn ?? []).map((project) => project.id));
  const availableProjects = usedIn
    ? (userProjectsQuery.data ?? []).filter(
        (project) => !usedInIds.has(project.id),
      )
    : [];

  return { userProjectsQuery, form, mutation, availableProjects };
}

function AssociateProjectSection({
  userProjectsQuery,
  form: {
    control,
    register,
    handleSubmit,
    formState: { errors },
  },
  mutation,
  availableProjects,
}: ReturnType<typeof useAssociateProject>) {
  return (
    <div className="flex flex-col gap-[7px]">
      <h3 className="text-[12.5px] font-medium text-secondary-foreground">
        Associar a um projeto
      </h3>

      {userProjectsQuery.isLoading && (
        <p className="text-[13px] text-muted-foreground">carregando...</p>
      )}

      {userProjectsQuery.isError && (
        <p className="text-[13px] text-destructive">
          {userProjectsQuery.error instanceof ListProjectsError
            ? userProjectsQuery.error.message
            : "Não foi possível carregar seus projetos."}
        </p>
      )}

      {userProjectsQuery.data && userProjectsQuery.data.length === 0 && (
        <p className="text-[13px] text-muted-foreground">
          Você ainda não tem projetos.
        </p>
      )}

      {userProjectsQuery.data &&
        userProjectsQuery.data.length > 0 &&
        availableProjects.length === 0 && (
          <p className="text-[13px] text-muted-foreground">
            Já associada a todos os seus projetos.
          </p>
        )}

      {availableProjects.length > 0 && (
        <form
          id={ASSOCIATE_FORM_ID}
          className="flex flex-col gap-2"
          noValidate
          onSubmit={handleSubmit((data) => mutation.mutate(data))}
        >
          <div className="flex gap-2">
            <Controller
              control={control}
              name="projectId"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger
                    aria-label="Projeto"
                    className="h-10 flex-1 rounded-lg border-input bg-surface-input px-2.5 text-[13.5px] text-foreground"
                  >
                    <SelectValue placeholder="Selecione um projeto" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableProjects.map((project) => (
                      <SelectItem key={project.id} value={project.id}>
                        {project.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <Input
              type="text"
              aria-label="Versão"
              placeholder="versão (opcional)"
              aria-invalid={errors.version ? true : undefined}
              className="w-[132px]"
              {...register("version")}
            />
          </div>

          {errors.version && (
            <p className="text-xs text-destructive">{errors.version.message}</p>
          )}

          {mutation.isError && (
            <p className="text-xs text-destructive">
              {mutation.error instanceof AssociateLibraryToProjectError
                ? mutation.error.message
                : "Não foi possível associar a biblioteca. Tente novamente."}
            </p>
          )}
        </form>
      )}
    </div>
  );
}

// pacote vinculado + complementares de produção numa linha; dev numa segunda
// (`npm i -D`), só quando houver algum. No PyPI, `pip install <pacote>`
function LibraryInstallSection({
  pkg,
  companionPackages,
}: {
  pkg: LibraryPackage;
  companionPackages: LibraryCompanionPackage[];
}) {
  const commands = installCommands(pkg, companionPackages);
  return (
    <div className="flex flex-col gap-[7px]">
      <h3 className="text-[12.5px] font-medium text-secondary-foreground">
        Instalação
      </h3>
      <CodeBlock
        code={commands.dependencies}
        copyLabel="Copiar comando de instalação"
      />
      {commands.devDependencies && (
        <CodeBlock
          code={commands.devDependencies}
          copyLabel="Copiar comando de instalação (dev)"
        />
      )}
    </div>
  );
}
