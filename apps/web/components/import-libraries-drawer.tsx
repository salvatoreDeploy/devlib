"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  CircleAlert,
  CircleCheck,
  ClipboardPaste,
  Eye,
  FileCheck,
  TriangleAlert,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import {
  importProjectLibraries,
  ImportProjectLibrariesError,
  type ImportAction,
  type ImportItemInput,
  type ImportReport,
} from "../lib/api/projects";
import type { PackageEcosystem } from "../lib/api/libraries";
import { parsePackageJson } from "../lib/package-json";
import {
  parseRequirementsTxt,
  type UnsupportedRequirement,
} from "../lib/requirements-txt";
import {
  buildImportPlan,
  buildPreviewRows,
  IMPORT_MAX_ITEMS,
  isSelectable,
  resolveAction,
  toDryRunItems,
  type ImportDependency,
  type PreviewRow,
} from "../lib/library-import";

type ImportLibrariesDrawerProps = {
  projectId: string;
  projectName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function ImportLibrariesDrawer({
  projectId,
  projectName,
  open,
  onOpenChange,
}: ImportLibrariesDrawerProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        {/* conteúdo desmonta ao fechar: reabrir começa do zero */}
        <ImportFlow
          projectId={projectId}
          projectName={projectName}
          onClose={() => onOpenChange(false)}
        />
      </SheetContent>
    </Sheet>
  );
}

type ParseResult =
  | {
      ok: true;
      items: ImportDependency[];
      unsupported: UnsupportedRequirement[];
    }
  | { ok: false; error: string };

type PreviewGroup = {
  title: string;
  includes: (row: PreviewRow) => boolean;
};

type ImportFormat = "package.json" | "requirements.txt";

const FORMATS: Record<
  ImportFormat,
  {
    ecosystem: PackageEcosystem;
    extension: string;
    parse: (text: string) => ParseResult;
    placeholder: string;
    hint: string;
    groups: PreviewGroup[];
  }
> = {
  "package.json": {
    ecosystem: "npm",
    extension: ".json",
    parse: (text) => {
      const parsed = parsePackageJson(text);
      return parsed.ok ? { ...parsed, unsupported: [] } : parsed;
    },
    placeholder:
      '{\n  "dependencies": { ... },\n  "devDependencies": { ... }\n}',
    hint: "Lemos dependencies e devDependencies. Na próxima etapa você vê o que muda no projeto e escolhe o que importar — nada é gravado antes de confirmar.",
    groups: [
      { title: "dependencies", includes: (row) => !row.dev },
      { title: "devDependencies", includes: (row) => Boolean(row.dev) },
    ],
  },
  "requirements.txt": {
    ecosystem: "pypi",
    extension: ".txt",
    parse: parseRequirementsTxt,
    placeholder: "django==5.1.4\npydantic>=2.9,<3",
    hint: "Lemos nome e versão de cada linha; o que não der pra importar aparece na prévia. Na próxima etapa você escolhe o que importar — nada é gravado antes de confirmar.",
    groups: [{ title: "requirements.txt", includes: () => true }],
  },
};

const FORMAT_NAMES = Object.keys(FORMATS) as ImportFormat[];

// undefined = extensão desconhecida: fica o formato já escolhido
function formatOfFile(fileName: string) {
  return FORMAT_NAMES.find((name) =>
    fileName.toLowerCase().endsWith(FORMATS[name].extension),
  );
}

type Source = "file" | "paste";
type SelectedFile = { name: string; size: number; text: string };

function errorMessage(error: unknown, fallback: string) {
  return error instanceof ImportProjectLibrariesError
    ? error.message
    : fallback;
}

function plural(count: number, singular: string, pluralForm: string) {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

// FileReader em vez de Blob.text(): mesmo resultado no navegador e no jsdom
function readFileText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

function formatSize(bytes: number) {
  return `${(bytes / 1024).toFixed(1).replace(".", ",")} KB`;
}

function ImportFlow({
  projectId,
  projectName,
  onClose,
}: {
  projectId: string;
  projectName: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<"input" | "preview" | "report">("input");
  const [format, setFormat] = useState<ImportFormat>("package.json");
  const [source, setSource] = useState<Source>("file");
  const [file, setFile] = useState<SelectedFile | null>(null);
  const [pasted, setPasted] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [unsupported, setUnsupported] = useState<UnsupportedRequirement[]>([]);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [report, setReport] = useState<ImportReport | null>(null);
  const [unchangedOutsideRequest, setUnchangedOutsideRequest] = useState(0);

  const { ecosystem, parse, placeholder, hint, groups } = FORMATS[format];

  const previewMutation = useMutation({
    mutationFn: (items: ImportItemInput[]) =>
      importProjectLibraries(projectId, { ecosystem, items, dryRun: true }),
  });

  const importMutation = useMutation({
    mutationFn: (items: ImportItemInput[]) =>
      importProjectLibraries(projectId, { ecosystem, items, dryRun: false }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({
        queryKey: ["project-libraries", projectId],
      });
      // contagem por categoria efetiva da aba Categorias
      queryClient.invalidateQueries({
        queryKey: ["project-categories", projectId],
      });
      queryClient.invalidateQueries({ queryKey: ["libraries-catalog"] });
      queryClient.invalidateQueries({ queryKey: ["projects-overview"] });
      // "Usada em" de qualquer biblioteca tocada
      queryClient.invalidateQueries({ queryKey: ["library-projects"] });
      setReport(result);
      setStep("report");
    },
  });

  const text = source === "file" ? (file?.text ?? "") : pasted;

  async function loadFile(chosen: File | undefined) {
    if (!chosen) {
      return;
    }
    setInputError(null);
    previewMutation.reset();
    try {
      const fileText = await readFileText(chosen);
      setFormat(formatOfFile(chosen.name) ?? format);
      setFile({ name: chosen.name, size: chosen.size, text: fileText });
    } catch {
      setFile(null);
      setInputError("Não foi possível ler o arquivo. Tente de novo.");
    }
  }

  // o arquivo escolhido é do outro formato; o texto colado pode ter vindo antes
  // da escolha, então fica
  function changeFormat(next: ImportFormat) {
    setFormat(next);
    setFile(null);
    setInputError(null);
    previewMutation.reset();
  }

  function handlePreview() {
    setInputError(null);
    previewMutation.reset();

    const parsed = parse(text);
    if (!parsed.ok) {
      setInputError(parsed.error);
      return;
    }
    if (parsed.items.length > IMPORT_MAX_ITEMS) {
      setInputError(
        `O ${format} tem ${parsed.items.length} dependências — o limite por importação é ${IMPORT_MAX_ITEMS}.`,
      );
      return;
    }

    previewMutation.mutate(toDryRunItems(parsed.items), {
      onSuccess: (dryRun) => {
        const previewRows = buildPreviewRows(parsed.items, dryRun);
        setRows(previewRows);
        setUnsupported(parsed.unsupported);
        // tudo que dá pra importar vem marcado, inclusive as devDependencies
        setSelected(
          new Set(previewRows.filter(isSelectable).map((row) => row.name)),
        );
        setChoices({});
        importMutation.reset();
        setStep("preview");
      },
    });
  }

  const plan = buildImportPlan(rows, selected, choices);

  function handleImport() {
    setUnchangedOutsideRequest(plan.unchanged);
    importMutation.mutate(plan.items);
  }

  if (step === "report" && report) {
    return (
      <ReportStep
        report={report}
        format={format}
        unsupportedCount={unsupported.length}
        projectName={projectName}
        unchanged={report.summary.unchanged + unchangedOutsideRequest}
        onClose={onClose}
      />
    );
  }

  if (step === "preview") {
    return (
      <PreviewStep
        projectName={projectName}
        rows={rows}
        groups={groups}
        unsupported={unsupported}
        selected={selected}
        choices={choices}
        plan={plan}
        onSelectedChange={setSelected}
        onChoose={(name, version) =>
          setChoices((current) => ({ ...current, [name]: version }))
        }
        onBack={() => setStep("input")}
        onImport={handleImport}
        isImporting={importMutation.isPending}
        error={
          importMutation.isError
            ? errorMessage(
                importMutation.error,
                "Não foi possível importar. Tente novamente.",
              )
            : null
        }
      />
    );
  }

  const error =
    inputError ??
    (previewMutation.isError
      ? errorMessage(
          previewMutation.error,
          "Não foi possível gerar a prévia. Tente novamente.",
        )
      : null);

  return (
    <div className="flex h-full flex-col gap-4.5">
      <SheetHeader>
        <SheetTitle>Importar bibliotecas</SheetTitle>
        <SheetDescription>
          Traga para {projectName} as dependências de um package.json ou
          requirements.txt — você confere cada uma antes de importar.
        </SheetDescription>
      </SheetHeader>

      <div
        role="radiogroup"
        aria-label="Formato"
        className="flex items-center gap-4"
      >
        {FORMAT_NAMES.map((name) => (
          <label
            key={name}
            className="flex cursor-pointer items-center gap-2 text-[12.5px] text-secondary-foreground"
          >
            <input
              type="radio"
              name="import-format"
              value={name}
              checked={format === name}
              // a prévia em andamento é do formato atual
              disabled={previewMutation.isPending}
              onChange={() => changeFormat(name)}
              className="size-[13px] accent-primary"
            />
            {name}
          </label>
        ))}
      </div>

      <Tabs
        value={source}
        onValueChange={(value) => {
          setSource(value as Source);
          setInputError(null);
          previewMutation.reset();
        }}
        className="flex flex-col gap-4.5"
      >
        <TabsList>
          <TabsTrigger value="file">
            <Upload aria-hidden="true" />
            Arquivo
          </TabsTrigger>
          <TabsTrigger value="paste">
            <ClipboardPaste aria-hidden="true" />
            Colar texto
          </TabsTrigger>
        </TabsList>

        <TabsContent value="file" className="flex flex-col gap-3">
          <label
            htmlFor="import-libraries-file"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              loadFile(event.dataTransfer.files[0]);
            }}
            className="flex h-[168px] cursor-pointer flex-col items-center justify-center gap-2 rounded-[8px] border border-checkbox-border bg-surface-input p-5 text-center hover:border-text-fainter"
          >
            <Upload
              className="size-[22px] text-text-faint"
              aria-hidden="true"
            />
            <span className="text-[13px] font-medium text-secondary-foreground">
              Arraste o {format} ou clique para escolher
            </span>
            <span className="text-xs text-text-faint">
              .json ou .txt — lido no navegador
            </span>
          </label>
          <input
            id="import-libraries-file"
            type="file"
            accept=".json,application/json,.txt,text/plain"
            aria-label="Arquivo de dependências"
            className="sr-only"
            onChange={(event) => {
              loadFile(event.target.files?.[0]);
              // permite escolher de novo o mesmo arquivo depois de descartado
              event.target.value = "";
            }}
          />
          {file && (
            <div className="flex items-center gap-2.5 rounded-[8px] border border-border px-3 py-2.5">
              <FileCheck
                className="size-[15px] text-primary"
                aria-hidden="true"
              />
              <span className="font-mono text-[12.5px] text-foreground">
                {file.name}
              </span>
              <span className="text-xs text-text-faint">
                {formatSize(file.size)}
              </span>
            </div>
          )}
        </TabsContent>

        <TabsContent value="paste">
          <textarea
            aria-label={`Conteúdo do ${format}`}
            value={pasted}
            onChange={(event) => {
              setPasted(event.target.value);
              setInputError(null);
            }}
            spellCheck={false}
            placeholder={placeholder}
            aria-invalid={error ? true : undefined}
            className="h-[260px] w-full resize-none rounded-[8px] border border-input bg-surface-input p-3 font-mono text-[12px] leading-[1.55] text-muted-foreground outline-none placeholder:text-text-ghost aria-invalid:border-destructive"
          />
        </TabsContent>
      </Tabs>

      {error ? (
        <p
          role="alert"
          className="flex items-start gap-1.75 text-xs text-destructive"
        >
          <CircleAlert className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : (
        <p className="text-xs leading-normal text-text-faint">{hint}</p>
      )}

      <SheetFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button
          type="button"
          disabled={!text.trim() || previewMutation.isPending}
          onClick={handlePreview}
        >
          <Eye />
          {previewMutation.isPending ? "carregando..." : "Pré-visualizar"}
        </Button>
      </SheetFooter>
    </div>
  );
}

const BADGES: Record<ImportAction, { label: string; className: string }> = {
  create: { label: "nova", className: "bg-brand-bg text-primary" },
  associate: {
    label: "associar",
    className: "border border-input bg-secondary text-muted-foreground",
  },
  updateVersion: { label: "atualizar", className: "bg-warn-bg text-warn" },
  unchanged: {
    label: "sem mudança",
    className: "border border-border-soft text-text-fainter",
  },
};

const REPORT_BADGES: Record<
  Exclude<ImportAction, "unchanged">,
  { label: string; className: string }
> = {
  create: BADGES.create,
  associate: { ...BADGES.associate, label: "associada" },
  updateVersion: { ...BADGES.updateVersion, label: "atualizada" },
};

function ActionBadge({
  label,
  className,
}: {
  label: string;
  className: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex w-[86px] shrink-0 justify-center rounded-[6px] px-2 py-[3px] text-[10px] font-bold tracking-[0.05em] uppercase",
        className,
      )}
    >
      {label}
    </span>
  );
}

type PreviewStepProps = {
  projectName: string;
  rows: PreviewRow[];
  groups: PreviewGroup[];
  unsupported: UnsupportedRequirement[];
  selected: ReadonlySet<string>;
  choices: Record<string, string>;
  plan: ReturnType<typeof buildImportPlan>;
  onSelectedChange: (selected: ReadonlySet<string>) => void;
  onChoose: (name: string, version: string) => void;
  onBack: () => void;
  onImport: () => void;
  isImporting: boolean;
  error: string | null;
};

function PreviewStep({
  projectName,
  rows,
  groups,
  unsupported,
  selected,
  choices,
  plan,
  onSelectedChange,
  onChoose,
  onBack,
  onImport,
  isImporting,
  error,
}: PreviewStepProps) {
  function toggle(names: string[], checked: boolean) {
    const next = new Set(selected);
    for (const name of names) {
      if (checked) {
        next.add(name);
      } else {
        next.delete(name);
      }
    }
    onSelectedChange(next);
  }

  const pending = plan.pendingConflicts.length;
  const total = plan.items.length;

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <SheetHeader>
        <SheetTitle>Importar bibliotecas</SheetTitle>
        <SheetDescription>
          Confira o que muda em {projectName}. Nada foi gravado ainda.
        </SheetDescription>
      </SheetHeader>

      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 rounded-[8px] border border-border bg-card px-3 py-2.5 text-xs text-text-faint">
        <span>
          <strong className="text-[13px] text-primary">
            {plan.summary.create}
          </strong>{" "}
          novas
        </span>
        <span>
          <strong className="text-[13px] text-secondary-foreground">
            {plan.summary.associate}
          </strong>{" "}
          associar
        </span>
        <span>
          <strong className="text-[13px] text-warn">
            {plan.summary.updateVersion}
          </strong>{" "}
          atualizar
        </span>
        <span>
          <strong className="text-[13px] text-text-faint">
            {plan.unchanged}
          </strong>{" "}
          sem mudança
        </span>
      </div>

      <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-1">
        {groups.map(({ title, includes }) => {
          const groupRows = rows.filter(includes);
          if (groupRows.length === 0) {
            return null;
          }
          const selectable = groupRows
            .filter(isSelectable)
            .map((row) => row.name);
          const selectedCount = selectable.filter((name) =>
            selected.has(name),
          ).length;
          const allChecked =
            selectable.length > 0 && selectedCount === selectable.length;

          return (
            <div
              key={title}
              role="group"
              aria-label={title}
              className="flex flex-col gap-2"
            >
              <div className="flex items-center gap-2.5 px-3">
                {selectable.length > 0 && (
                  <Checkbox
                    aria-label={`Selecionar todas de ${title}`}
                    checked={
                      allChecked
                        ? true
                        : selectedCount > 0
                          ? "indeterminate"
                          : false
                    }
                    onCheckedChange={() => toggle(selectable, !allChecked)}
                  />
                )}
                <span className="font-mono text-[12.5px] font-medium text-secondary-foreground">
                  {title}
                </span>
                <span className="text-xs text-text-faint">
                  {plural(selectedCount, "selecionada", "selecionadas")}
                </span>
              </div>

              <ul className="overflow-hidden rounded-[8px] border border-border">
                {groupRows.map((row) => (
                  <PreviewRowItem
                    key={row.name}
                    row={row}
                    checked={selected.has(row.name)}
                    choice={choices[row.name]}
                    onCheckedChange={(checked) => toggle([row.name], checked)}
                    onChoose={(version) => onChoose(row.name, version)}
                  />
                ))}
              </ul>
            </div>
          );
        })}
        {unsupported.length > 0 && <UnsupportedLines lines={unsupported} />}
      </div>

      {error && (
        <p
          role="alert"
          className="flex items-start gap-1.75 text-xs text-destructive"
        >
          <CircleAlert className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
      {pending > 0 && (
        <p className="flex items-center gap-1.75 text-xs text-warn">
          <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
          Escolha a versão de {plural(
            pending,
            "biblioteca",
            "bibliotecas",
          )}{" "}
          para importar.
        </p>
      )}

      <SheetFooter className="mt-0">
        <Button type="button" variant="outline" onClick={onBack}>
          Voltar
        </Button>
        <Button
          type="button"
          disabled={total === 0 || pending > 0 || isImporting}
          onClick={onImport}
        >
          <Check />
          {isImporting ? "importando..." : `Importar ${total}`}
        </Button>
      </SheetFooter>
    </div>
  );
}

function UnsupportedLines({ lines }: { lines: UnsupportedRequirement[] }) {
  const title = plural(
    lines.length,
    "linha não será importada",
    "linhas não serão importadas",
  );

  return (
    <div role="group" aria-label={title} className="flex flex-col gap-2">
      <p className="flex items-center gap-1.75 px-3 text-xs text-warn">
        <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
        {title}
      </p>
      <ul className="rounded-[8px] border border-border">
        {lines.map(({ line, text, reason }) => (
          <li
            key={line}
            className="flex gap-2.5 border-b border-border-row px-3 py-2.5 last:border-b-0"
          >
            <span className="min-w-[15px] shrink-0 text-right font-mono text-[11.5px] leading-4 text-text-fainter">
              {line}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span
                title={text}
                className="truncate font-mono text-xs text-muted-foreground"
              >
                {text}
              </span>
              <span className="text-[11.5px] text-text-faint">{reason}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PreviewRowItem({
  row,
  checked,
  choice,
  onCheckedChange,
  onChoose,
}: {
  row: PreviewRow;
  checked: boolean;
  choice: string | undefined;
  onCheckedChange: (checked: boolean) => void;
  onChoose: (version: string) => void;
}) {
  const selectable = isSelectable(row);
  const action = resolveAction(row, choice);
  const version = row.conflict ? choice : row.version;
  const conflictOptions = row.conflict
    ? (["dependencies", "devDependencies"] as const).map((source) => ({
        source,
        version: row.conflict?.[source] ?? "",
      }))
    : [];

  let sub: { text: string; className: string } | null = null;
  if (row.conflict && action === null) {
    sub = {
      text: "versões diferentes — escolha uma",
      className: "text-warn",
    };
  } else if (action === "updateVersion") {
    sub = {
      text: row.preview.previousVersion
        ? `era ${row.preview.previousVersion}`
        : "sem versão antes",
      className: "text-text-fainter",
    };
  }

  return (
    <li
      className={cn(
        "flex flex-col gap-2 border-b border-border-row px-3 py-2.5 last:border-b-0",
        !selectable && "opacity-55",
      )}
    >
      <div className="flex items-center gap-2.5">
        {selectable ? (
          <Checkbox
            aria-label={`Importar ${row.name}`}
            checked={checked}
            onCheckedChange={(value) => onCheckedChange(value === true)}
          />
        ) : (
          <span className="size-[15px] shrink-0" aria-hidden="true" />
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-[13px] font-medium text-foreground">
            {row.name}
          </span>
          {sub && (
            <span className={cn("font-mono text-[11.5px]", sub.className)}>
              {sub.text}
            </span>
          )}
          {row.preview.libraryName !== row.name && (
            <span className="truncate font-mono text-[11.5px] text-text-fainter">
              como {row.preview.libraryName}
            </span>
          )}
        </div>
        <span className="w-[66px] shrink-0 truncate text-right font-mono text-xs text-muted-foreground">
          {version || "—"}
        </span>
        {action && <ActionBadge {...BADGES[action]} />}
      </div>

      {row.conflict && (
        <div
          role="radiogroup"
          aria-label={`Versão de ${row.name}`}
          className="flex flex-col gap-1.5 pl-[25px]"
        >
          {conflictOptions.map((option) => (
            <label
              key={option.source}
              className="flex cursor-pointer items-center gap-2"
            >
              <input
                type="radio"
                name={`import-version-${row.name}`}
                value={option.version}
                checked={choice === option.version}
                onChange={() => onChoose(option.version)}
                className="size-[13px] accent-primary"
              />
              <span className="font-mono text-xs text-secondary-foreground">
                {option.version || "sem versão"}
              </span>
              <span className="text-[11.5px] text-text-faint">
                {option.source}
              </span>
            </label>
          ))}
        </div>
      )}
    </li>
  );
}

function ReportStep({
  report,
  format,
  unsupportedCount,
  projectName,
  unchanged,
  onClose,
}: {
  report: ImportReport;
  format: ImportFormat;
  unsupportedCount: number;
  projectName: string;
  unchanged: number;
  onClose: () => void;
}) {
  const { create, associate, updateVersion } = report.summary;
  const imported = create + associate + updateVersion;
  const changed = report.items.filter((item) => item.action !== "unchanged");
  const stats = [
    {
      count: create,
      label: create === 1 ? "nova no catálogo" : "novas no catálogo",
      className: "text-primary",
    },
    {
      count: associate,
      label: associate === 1 ? "associada" : "associadas",
      className: "text-foreground",
    },
    {
      count: updateVersion,
      label: updateVersion === 1 ? "versão atualizada" : "versões atualizadas",
      className: "text-warn",
    },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col gap-4.5">
      <SheetHeader>
        <SheetTitle className="flex items-center gap-2">
          <CircleCheck
            className="size-[18px] text-primary"
            aria-hidden="true"
          />
          Importação concluída
        </SheetTitle>
        <SheetDescription>
          {plural(imported, "biblioteca importada", "bibliotecas importadas")}{" "}
          para {projectName}.
        </SheetDescription>
      </SheetHeader>

      <div className="grid grid-cols-3 gap-2.5">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="flex flex-col gap-1 rounded-[9px] border border-border bg-card px-3.5 py-3"
          >
            <span
              className={cn(
                "text-[22px] font-bold tracking-[-0.02em]",
                stat.className,
              )}
            >
              {stat.count}
            </span>
            <span className="text-xs text-text-faint">{stat.label}</span>
          </div>
        ))}
      </div>

      {(unchanged > 0 || unsupportedCount > 0) && (
        <div className="text-[12.5px] leading-normal text-text-faint">
          {unchanged > 0 && (
            <p>
              {unchanged === 1
                ? "1 já estava no projeto com a mesma versão."
                : `${unchanged} já estavam no projeto com a mesma versão.`}
            </p>
          )}
          {unsupportedCount > 0 && (
            <p>
              {unsupportedCount === 1
                ? `1 linha do ${format} não foi importada.`
                : `${unsupportedCount} linhas do ${format} não foram importadas.`}
            </p>
          )}
        </div>
      )}

      {changed.length > 0 && (
        <ul className="min-h-0 flex-1 overflow-y-auto rounded-[8px] border border-border">
          {changed.map((item) => {
            const action = item.action as Exclude<ImportAction, "unchanged">;
            return (
              <li
                key={item.name}
                className="flex items-center gap-2.5 border-b border-border-row px-3 py-2.5 last:border-b-0"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-[13px] font-medium text-foreground">
                    {item.libraryName}
                  </span>
                  {action === "updateVersion" && (
                    <span className="font-mono text-[11.5px] text-text-fainter">
                      {item.previousVersion
                        ? `era ${item.previousVersion}`
                        : "sem versão antes"}
                    </span>
                  )}
                </div>
                <span className="w-[66px] shrink-0 truncate text-right font-mono text-xs text-muted-foreground">
                  {item.version ?? "—"}
                </span>
                <ActionBadge {...REPORT_BADGES[action]} />
              </li>
            );
          })}
        </ul>
      )}

      <SheetFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Fechar
        </Button>
      </SheetFooter>
    </div>
  );
}
