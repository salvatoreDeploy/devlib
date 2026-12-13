import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { zodResolver } from "@hookform/resolvers/zod";
import { FormProvider, useForm } from "react-hook-form";
import { z } from "zod";
import { LibrarySnippetsFields } from "./library-snippets-fields";
import {
  librarySnippetsSchema,
  type LibrarySnippetsFormValues,
} from "../lib/library-snippets-form";

const schema = z.object({ snippets: librarySnippetsSchema });

function Harness({
  snippets,
  collapsible,
  onSubmit,
}: {
  snippets: LibrarySnippetsFormValues["snippets"];
  collapsible?: boolean;
  onSubmit: (values: LibrarySnippetsFormValues) => void;
}) {
  const form = useForm<LibrarySnippetsFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { snippets },
  });
  return (
    <FormProvider {...form}>
      <form noValidate onSubmit={form.handleSubmit(onSubmit)}>
        <LibrarySnippetsFields collapsible={collapsible} />
        <button type="submit">Enviar</button>
      </form>
    </FormProvider>
  );
}

function renderFields(
  snippets: LibrarySnippetsFormValues["snippets"] = [],
  collapsible = false,
) {
  const onSubmit = vi.fn();
  render(
    <Harness
      snippets={snippets}
      collapsible={collapsible}
      onSubmit={onSubmit}
    />,
  );
  return { onSubmit };
}

const titleInput = (index: number) =>
  screen.getByLabelText(`Nome do arquivo ${index + 1}`) as HTMLInputElement;
const contentInput = (index: number) =>
  screen.getByLabelText(
    `Conteúdo do arquivo ${index + 1}`,
  ) as HTMLTextAreaElement;

describe("LibrarySnippetsFields", () => {
  it("mostra um cartão por arquivo, com nome e conteúdo", () => {
    renderFields([
      { title: "drizzle.config.ts", content: "export default {};" },
      { title: ".env", content: "DB_URL=" },
    ]);

    expect(titleInput(0).value).toBe("drizzle.config.ts");
    expect(contentInput(0).value).toBe("export default {};");
    expect(titleInput(1).value).toBe(".env");
    expect(contentInput(1).value).toBe("DB_URL=");
  });

  it("'Adicionar arquivo' acrescenta um arquivo vazio no fim", async () => {
    const user = userEvent.setup();
    renderFields([{ title: "a.ts", content: "a" }]);

    await user.click(
      screen.getByRole("button", { name: /adicionar arquivo/i }),
    );

    expect(titleInput(1).value).toBe("");
    expect(contentInput(1).value).toBe("");
  });

  it("com 10 arquivos, 'Adicionar arquivo' fica desabilitado", () => {
    renderFields(
      Array.from({ length: 10 }, (_, index) => ({
        title: `arquivo-${index}.ts`,
        content: "x",
      })),
    );

    expect(
      (
        screen.getByRole("button", {
          name: /adicionar arquivo/i,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });

  it("'Remover arquivo N' tira aquele arquivo", async () => {
    const user = userEvent.setup();
    renderFields([
      { title: "a.ts", content: "a" },
      { title: "b.ts", content: "b" },
    ]);

    await user.click(screen.getByRole("button", { name: "Remover arquivo 1" }));

    expect(titleInput(0).value).toBe("b.ts");
    expect(screen.queryByLabelText("Nome do arquivo 2")).toBeNull();
  });

  it("mostra o erro de cada campo abaixo dele e não envia", async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderFields([{ title: "", content: "  " }]);

    await user.click(screen.getByRole("button", { name: "Enviar" }));

    expect(await screen.findByText("Dê um nome ao arquivo")).not.toBeNull();
    expect(
      screen.getByText("O conteúdo do arquivo não pode ficar vazio"),
    ).not.toBeNull();
    expect(titleInput(0).getAttribute("aria-invalid")).toBe("true");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("envia a lista com o título sem espaços nas pontas", async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderFields([
      { title: " a.ts ", content: "  indentado\n" },
    ]);

    await user.click(screen.getByRole("button", { name: "Enviar" }));

    await waitFor(() => {
      expect(onSubmit.mock.calls[0][0]).toEqual({
        snippets: [{ title: "a.ts", content: "  indentado\n" }],
      });
    });
  });

  it("sem collapsible e sem arquivos, mostra só 'Adicionar arquivo'", () => {
    renderFields([]);

    expect(
      screen.getByRole("button", { name: /adicionar arquivo/i }),
    ).not.toBeNull();
    expect(screen.queryByRole("button", { name: "+ Configuração" })).toBeNull();
  });

  describe("collapsible (drawer de criação)", () => {
    it("sem arquivos fica recolhido: só '+ Configuração'", () => {
      renderFields([], true);

      expect(
        screen.getByRole("button", { name: "+ Configuração" }),
      ).not.toBeNull();
      expect(
        screen.queryByRole("button", { name: /adicionar arquivo/i }),
      ).toBeNull();
      expect(screen.queryByLabelText("Nome do arquivo 1")).toBeNull();
    });

    it("'+ Configuração' abre a seção com um arquivo vazio", async () => {
      const user = userEvent.setup();
      renderFields([], true);

      await user.click(screen.getByRole("button", { name: "+ Configuração" }));

      expect(titleInput(0).value).toBe("");
      expect(
        screen.getByRole("button", { name: /adicionar arquivo/i }),
      ).not.toBeNull();
      expect(
        screen.queryByRole("button", { name: "+ Configuração" }),
      ).toBeNull();
    });

    it("remover o último arquivo recolhe de novo", async () => {
      const user = userEvent.setup();
      renderFields([], true);

      await user.click(screen.getByRole("button", { name: "+ Configuração" }));
      await user.click(
        screen.getByRole("button", { name: "Remover arquivo 1" }),
      );

      expect(
        screen.getByRole("button", { name: "+ Configuração" }),
      ).not.toBeNull();
    });
  });
});
