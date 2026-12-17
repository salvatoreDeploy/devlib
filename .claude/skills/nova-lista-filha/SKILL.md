---
name: nova-lista-filha
description: Use ao criar uma lista ordenada pendurada num recurso (ex: snippets, pacotes complementares de uma biblioteca) que é editada e salva inteira de uma vez — tabela filha com position + PUT /<recurso>/:id/<lista> que regrava tudo numa transação. Invoque com /nova-lista-filha ou ao implementar um item "tabela <x> + PUT /libraries/:id/<x> substitui a lista" do BACKLOG.md.
---

# Lista filha regravada inteira (db + api)

Duas implementações completas servem de template literal — leia os arquivos e specs de uma delas antes de escrever, e copie a estrutura:

- `library_snippets` (#139): rota própria `GET`/`PUT /libraries/:id/snippets`
- `library_companion_packages` (#143): `PUT` próprio, leitura embutida em `GET /libraries/:id` e nas rotas de pacote

Esta skill cobre a fatia db + api. A tela (lista no modo edição) é outra subtask — ver `/novo-form-web`. O ciclo (plano, specs primeiro, aprovações, PR) continua sendo o de `/nova-feature`.

## 1. Decidir antes do plano — PERGUNTE ao humano

**Onde a lista é lida?** Regra (ver `docs/DECISIONS.md`, entradas de 2026-12-13 e 2026-12-17):

- **Rota própria** (`GET /<recurso>/:id/<lista>`, padrão snippets/tags) quando a lista é independente do resto do detalhe.
- **Embutida no detalhe** quando depende de um estado do recurso (ex: complementares só existem com vínculo npm). Atenção: `libraryWithPackageResponseSchema` é compartilhado com vincular/verificar/desvincular e o web grava essas respostas no cache do detalhe — embutir obriga essas rotas a devolver a lista também.

Também perguntar: limite máximo, regra de unicidade (com/sem diferenciar maiúsculas), regras que dependem do banco (vão no service, não no zod) e o que acontece com a lista quando o estado do qual ela depende muda (ex: desvincular apaga os complementares).

## 2. Esqueleto (specs primeiro, como em `/nova-feature`)

- **db**: `pgTable` com `id`, `library_id` (`onDelete: "cascade"`), colunas, `position integer not null`, `created_at`, `unique().on(libraryId, position)`. Unicidade de conteúdo fica no zod, não no banco. Migration com `npm run db:generate -w @devlib/db` (com o `.env` carregado). `schema.spec.ts`: nome, colunas, tipos, cascade, unique.
- **repositório**: `list<X>(id)` ordenado por `position`; `replace<X>(id, itens)` = `db.transaction` → delete por `library_id` → (`[]` para aqui) → insert com `position: índice` → `.returning()` ordenado. Spec com fake de `transaction` que garante que o `db` de fora não escreve.
- **service**: repositório = dados & `findLibraryById`; `LibraryNotFoundError` → 404; regras que dependem do banco → erros de domínio próprios (mensagem específica, não reaproveitar erro com mensagem de outro contexto).
- **rota `PUT`**: body `{ <lista>: z.array(...).max(N).superRefine(repetidos) }`, trim nos textos, getter de repositório exportado e reusado pela rota de leitura, mapa de erros → 400/404/409, resposta só com os campos que o cliente usa. Registrar em `server.ts`.
- **integração** (`*.integration.spec.ts`): grava na ordem, lê igual, novo `PUT` substitui, `[]` limpa, cascade ao excluir o recurso, e os erros de domínio sem gravar nada.

## 3. Armadilhas já vistas

- Se a leitura entra numa função compartilhada (ex: `refreshLibraryPackage`), verificar quem mais a chama — a verificação em lote do projeto ganharia uma consulta por biblioteca (#143 separou `refreshLibraryPackageRecord`).
- `toLibraryResponse` exige a lista no tipo: esquecer em uma rota vira erro de tipo, não campo sumido em silêncio — manter assim.
- Atualizar `docs/APP.md` (item + linha na tabela de rotas) e `docs/DECISIONS.md` com a escolha do passo 1.
