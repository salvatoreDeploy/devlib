# Backlog e plano de sprints — DevLib

Documento de referência única para saber o que fazer a cada dia. Atualizar os checkboxes conforme o trabalho avança — não recriar este arquivo do zero.

## Quebrando um item em tasks menores

Um item de sprint pode (e deve, quando grande) ser quebrado em subtasks antes de começar a implementar — isso é decidido no passo 0 da skill `nova-feature`. Quando isso acontecer, registre as subtasks aqui mesmo, indentadas sob o item original, cada uma virando seu próprio ciclo completo (plano → specs → código → testes → PR):

```
- [ ] Cadastro de biblioteca (manual)
  - [ ] Rota POST /libraries com validação zod
  - [ ] Service de criação + verificação de duplicidade
  - [ ] Tela de formulário no web
  - [ ] Ligação form → rota
```

Cada subtask vira um PR pequeno e revisável, não um PR gigante no final. Marcar a subtask como concluída só depois do PR dela ser mesclado — o item pai só é marcado quando todas as subtasks estiverem feitas.

## Escopo do MVP

Entra no MVP (v1):

- Login/registro com JWT
- CRUD de projetos
- CRUD de bibliotecas (cadastro manual)
- Associação projeto ↔ biblioteca (nos dois sentidos)
- Categorias predefinidas + tags livres
- Notas por biblioteca

Fica para depois do MVP (v1.1+):

- Integração automática com npm/PyPI (busca e autopreenchimento)
- Snippets de instalação/configuração
- Dashboard de métricas
- Multiusuário/times
- API pública com chave de API (endpoint read-only pra consultar bibliotecas de um projeto fora do app)

> Motivo: o MVP prova o valor central (rastrear lib ↔ projeto) com o menor esforço. As integrações externas e métricas dependem de dados reais no catálogo pra fazerem sentido.

## Sprint 1 — Fundação

- [x] Scaffold do monorepo (turborepo + npm workspaces)
- [x] `apps/api`: Fastify rodando com rota de health check
- [x] `apps/web`: Next.js rodando, página em branco
- [x] `Dockerfile` de desenvolvimento em `apps/api` e `apps/web`, funcionando via `docker compose up -d --build`
- [x] `packages/db`: schema Drizzle inicial (users, projects, libraries, categories, tags, project_libraries, library_tags)
  - [x] `packages/db`: setup do pacote (package.json, config do Drizzle, conexão)
  - [x] `packages/db`: schema de users + refresh_tokens
  - [x] `packages/db`: schema de categories + tags
  - [x] `packages/db`: schema de libraries + projects
  - [x] `packages/db`: schema das tabelas de associação (project_libraries, library_tags)
- [x] Migration inicial rodando contra Postgres local
  - [x] Validar/rodar as migrations já geradas (uma por subtask de schema) contra o Postgres do docker-compose
  - [x] Seed de categorias predefinidas (valida o schema com dados reais; adianta parte do item de Sprint 3 "Categorias predefinidas no seed do banco")
- [x] Pipeline GitHub Actions básico: build + lint + test em cada PR
  - [x] Validar que ci-api.yml e ci-web.yml passam de verdade agora que existe package.json real em packages/db — corrigir o que falhar

## Sprint 2 — Autenticação

- [x] Rota de registro (hash argon2)
- [x] Rota de login (emite access + refresh token)
  - [x] Token service (JWT) + repositório de refresh tokens
  - [x] Rota de login (POST /auth/login)
- [x] Middleware de autenticação no Fastify
- [x] Implementação de API com Swagger/OpenAPI, utilizando a biblioteca "Swagger" link da biblioteca `https://swagger.io/`
  - [x] Setup Swagger/OpenAPI + type provider (zod)
  - [x] Migrar POST /auth/register para schema nativo (zod)
  - [x] Migrar POST /auth/login para schema nativo (zod)
- [x] Rota de refresh token
  - [x] Extensões de token service + repositório de refresh tokens (verifyRefreshToken, findRefreshTokenByHash, revokeRefreshToken)
  - [x] Rota de refresh token (POST /auth/refresh)
- [x] Tela de login funcional (web)
  - [x] Infra do frontend (Tailwind, TanStack Query, cliente de API, storage de tokens)
  - [x] Tela de login (formulário + rota /login)

## Sprint 3 — Núcleo: projetos e bibliotecas

- [x] CRUD de projetos (api + web)
  - [x] API: repositório + service de projetos (create, list, getById, update, delete)
  - [x] API: rotas REST de projetos com validação zod (POST/GET/GET:id/PATCH/DELETE /projects)
  - [x] Web: formulário de criação de projeto
  - [x] Web: formulário de edição de projeto
- [x] CRUD de bibliotecas — cadastro manual, sem integração externa ainda (api + web)
  - [x] API: repositório + service de bibliotecas (create, list, getById, update, delete)
  - [x] API: rotas REST de bibliotecas com validação zod (inclui categoryId)
  - [x] API: rota GET /categories (lista categorias globais, pra popular o select do formulário de biblioteca)
  - [x] Web: formulário de criação de biblioteca (com seleção de categoria)
  - [x] Web: formulário de edição de biblioteca
- [x] Categorias predefinidas no seed do banco
- [x] Tags livres (criar/associar)
  - [x] API: rota/service de criação de tag + associação tag↔biblioteca
  - [x] API: rota GET /libraries/:id/tags (lista tags de uma biblioteca) — necessária para o form de edição mostrar as tags atuais
  - [x] Web: componente de input de tags (criar on-the-fly) integrado ao form de biblioteca
- [x] Dashboard de projetos (lista)
  - [x] Web: tela /projects (listagem via GET /projects, ação de excluir, links pra criar/detalhe)
- [x] Tela de detalhe do projeto (tabela de bibliotecas)
  - [x] API: rota GET /projects/:id/libraries
  - [x] Web: tela /projects/[id] com dados do projeto + tabela de bibliotecas associadas
  - [x] Web: Elaborar tela home alinhada com nosso projeto, e navegação entre as telas.
- [x] Tela de detalhe da biblioteca (notas, usado em)
  - [x] API: rota GET /libraries/:id/projects
  - [x] Web: tela /libraries/[id] com notas, categoria, tags e projetos onde é usada
- [x] Seção "Bibliotecas" na Home (lista)
  - [x] API: rota GET /libraries/overview (lista bibliotecas do catálogo com `projectsCount` — quantidade de projetos do usuário autenticado que usam cada uma)
  - [x] Web: seção "Bibliotecas" na Home (`/`) — usa GET /libraries/overview, categoria resolvida via GET /categories, coluna "usada em" com a contagem e uma badge de status visual (valor fixo, sem integração real de versão ainda — ver Sprint 6), ação "+ Nova biblioteca" pra /libraries/new, linha linka pro detalhe /libraries/[id]; remove o card "Bibliotecas" do hub atual (a seção substitui o destino, seguindo a "Dashboard Libraries Section" do devlib_design.pen)

## Sprint 4 — Refatoração Front-end com Design System e Refatoração do Back-end

> Fonte: `devlib_design.pen`, que passa a ser a fonte da verdade de `docs/FRONTEND.md` (substitui o pacote HTML hi-fi de 2026-09-02 — ver `docs/DECISIONS.md`). Reverte a decisão de manter `/projects/new` como página cheia em vez de drawer (`docs/FRONTEND.md`, decisão de 2026-09-02) — os fluxos de criação/detalhe voltam a ser drawers, como no design original. Fora de escopo: abas "Métricas" e "Developers" (permanecem desabilitadas, tratadas nas Sprints 8 e 9), telas públicas "Presentation" e "Blog" (Sprint 7), campos de organização/plano/função/membros/billing (multiusuário é pós-MVP), busca de pacote npm/PyPI no drawer de biblioteca (Sprint 6), associação biblioteca↔projeto no drawer de detalhe (Sprint 5) e a seção "Preferências" do perfil (sem dado real por trás ainda).

- [x] `.pen` vira fonte da verdade do design system
  - [x] Doc: nova entrada em `docs/DECISIONS.md` (supersede a de 2026-09-02) — `.pen` como fonte da verdade, reversão da decisão página-vs-drawer
  - [x] Doc: `docs/FRONTEND.md` reescrito a partir dos tokens/telas do `devlib_design.pen`
- [x] Componentes base do design system (web)
  - [x] Web: Button/Input/Badge/Tab/Metric Card revisados pra bater com os componentes reutilizáveis do `.pen`
  - [x] Web: componente Drawer (Sheet) padrão com overlay, base pros fluxos de criação/detalhe abaixo
- [x] Perfil do usuário (api + web)
  - [x] `packages/db`: migration adicionando `name` e `avatarUrl` a `users`
  - [x] API: rota GET /users/me
  - [x] API: rota PATCH /users/me (nome, e-mail, senha)
  - [x] API: rota POST /users/me/photo
  - [x] API: rota POST /auth/logout
  - [x] Web: Profile Dropdown no header (nome/e-mail/avatar, ações "Editar perfil" e "Sair")
  - [x] Web: tela /profile (foto, dados pessoais, alteração de senha)
- [x] Header e Home (web)
  - [x] Web: Header alinhado ao Dashboard Header do `.pen`, com ProfileButton real (abre o Profile Dropdown)
  - [x] Web: Home (`/`) restilizada nos tokens/componentes novos, mantendo o hub de cards e a seção "Bibliotecas" (Sprint 3) — sem feed de atividade recente nem card de plano/billing (dependem de multiusuário, pós-MVP)
- [x] Fluxos de criação/detalhe migram de página pra drawer (web)
  - [x] Web: Drawer "Criar projeto" substitui /projects/new
  - [x] Web: Drawer "Criar biblioteca" substitui /libraries/new
  - [x] Web: Drawer "Detalhe da biblioteca" substitui /libraries/[id]
  - [x] Web: atualizar links/redirects que apontavam pras páginas antigas
- [x] Aba Categorias do projeto (api + web)
  - [x] API: repositório + service de categorias (criar, listar globais+do projeto, bloquear nome duplicado no mesmo escopo)
  - [x] API: rotas REST de categorias com validação zod (POST/GET/DELETE /projects/:id/categories)
  - [x] Web: tela "Categorias" (tabela + busca) na tab bar do projeto
  - [x] Web: Drawer "Criar categoria"
- [x] Testes
  - [x] API: testes unitários/integração de perfil, logout e categorias
- [x] Robustez de erros da API (achados da suíte de integração, PR #84)
  - [x] API: handler global de erro responde mensagem genérica em 5xx (hoje devolve `error.message`, que expõe o SQL da query em erros do Drizzle) — o erro real continua só no log
  - [x] API: `:id`/`:categoryId` que não é UUID retorna 404 em vez de 500 (traduzir `22P02` do Postgres num ponto central, sem trocar os params zod por `.uuid()`)
  - [x] API: corrida em `POST /projects/:id/categories` com mesmo nome retorna 409 em vez de 500 (traduzir `23505` em `CategoryNameAlreadyExistsError`)
  - [x] API: mesmo tratamento de `23505` em cadastro e `PATCH /users/me` (e-mail), bibliotecas e tags (nome)
  - [x] `packages/db`: migration `unique(user_id, name)` em `projects` + `23505` → 409 na criação/edição de projeto (hoje a unicidade é só no service — corrida gera projeto duplicado)

## Sprint 5 — Associação cruzada

- [x] Associação biblioteca ↔ projeto (api)
  - [x] API: repositório + service de `project_libraries` (associar com `version` opcional, bloquear duplicado projeto+biblioteca, remover associação)
  - [x] API: rotas REST de associação (`POST /projects/:id/libraries`, `DELETE /projects/:id/libraries/:libraryId`) com validação zod
  - [x] API: `PATCH /projects/:id/libraries/:libraryId` pra editar a `version` de uma associação existente (repositório + service + rota com zod) — hoje só dá pra trocar removendo e associando de novo; fora do escopo da subtask de repositório/service por decisão do plano
- [x] Associar biblioteca a projeto (a partir da tela da biblioteca)
  - [x] Web: seção "Associar a um projeto" (select de projeto + `version` opcional + botão "Associar") no Drawer Detalhe da Biblioteca
  - [x] Web: ação "Remover" na lista "Usada em" do mesmo drawer
  - [x] Web: ação "Editar" no rodapé do Drawer Detalhe da Biblioteca, linkando pra `/libraries/[id]/edit` — a página já existe e funciona, mas hoje não tem nenhum ponto de entrada na UI (achado da validação manual)
- [x] Categoria da biblioteca dentro do projeto (api + web)
  > Adicionado em 2026-11-01 revisando o fluxo: categorias de projeto (Sprint 4) não tinham onde ser usadas, e gravar uma categoria de projeto em `libraries.categoryId` (biblioteca é catálogo global) vazaria a categoria pra outros projetos/usuários e quebraria a exclusão do projeto dono (FK `NO ACTION` → 500) — hoje a API já aceita isso num `PATCH /libraries/:id` direto, inclusive com categoria de projeto de outro usuário (0 casos no banco local). Decisão: categoria passa a ser **por associação** (`project_libraries.category_id`), com a categoria global da biblioteca como padrão — reverte a decisão de 2026-09-02 (registrar em `docs/DECISIONS.md`). Fora de escopo: editar a categoria global da biblioteca de dentro do projeto, edição em massa, promover categoria de projeto a global.
  - [x] API: `POST/PATCH /libraries` só aceitam categoria global em `categoryId` — categoria de projeto responde 404 como inexistente (fecha vazamento entre projetos/usuários e o 500 ao excluir projeto); teste de integração do cenário
  - [x] `packages/db`: `project_libraries.category_id` nulável (FK → `categories`, `onDelete: set null`) + migration
  - [x] API: `PATCH /projects/:id/libraries/:libraryId` aceita `categoryId` (global ou do próprio projeto, senão 404; `null` volta ao padrão da biblioteca) além de `version`; `GET /projects/:id/libraries` devolve `projectCategoryId`
  - [x] Web: ação "Editar" por linha na aba Bibliotecas do projeto, abrindo drawer "Editar no projeto" (categoria — padrão da biblioteca, globais e do projeto — + versão), desenhado antes no `.pen`
  - [x] Web: abas Bibliotecas e Categorias do projeto usam a categoria efetiva (do projeto, senão a global) no chip e na contagem
- [x] Adicionar biblioteca a projeto (a partir da tela do projeto)
  - [x] Web: botão "Adicionar biblioteca" na aba Bibliotecas do projeto, abrindo o `CreateLibraryDrawer` estendido com busca de biblioteca existente no catálogo (associa direto) além da criação de uma nova (associa ao salvar)
  - [x] API: `POST /projects/:id/libraries` aceita `categoryId` opcional (global ou do próprio projeto, senão 404 — mesma regra do PATCH), pra associação já nascer com a categoria no projeto
  - [x] Web: `CreateLibraryDrawer`, quando aberto de dentro de um projeto, oferece a categoria **da associação** (globais+do projeto, via `GET /projects/:id/categories`) gravada em `project_libraries.category_id` — a categoria da biblioteca nova em si continua só global
  - [x] Web: ação "Remover" na tabela de bibliotecas do projeto
- [x] Importar bibliotecas de um `package.json` para o projeto (api + web)
  > Adicionado em 2026-11-04 a partir do uso real: cadastrar e associar as libs de um projeto uma a uma é cansativo, e o `package.json` já tem a lista. Decisão: o parse do `package.json` (arquivo ou texto colado, mesmo parser) fica no web e gera `{ name, version }[]`; a API recebe essa lista genérica (não acoplada ao formato npm) numa rota com `dryRun` pra prévia. Biblioteca inexistente no catálogo é criada sem categoria; já existente é reaproveitada; já associada ao projeto tem a `version` atualizada. Fora de escopo: `requirements.txt`/lockfiles/workspaces, importar só para o catálogo (sem projeto), definir categoria na importação, guardar se a dependência é dev ou prod, autopreenchimento via npm (Sprint 6).
  - [x] API: `POST /projects/:id/libraries/import` com validação zod (`items: { name, version? }[]`, limite de itens, `dryRun`) — `dryRun` devolve a classificação por item (nova no catálogo / associar / atualizar versão / sem mudança); sem `dryRun`, aplica tudo numa transação e devolve o relatório; 404 se o projeto não for do usuário
  - [x] Web: parser de `package.json` (`dependencies` + `devDependencies` → `{ name, version, dev }[]`, erro legível pra JSON inválido ou sem dependências), puro e coberto por spec
  - [x] Web: drawer "Importar package.json" na aba Bibliotecas do projeto — abas "Arquivo" (upload `.json`) e "Colar JSON" (textarea), prévia via `dryRun` com checkbox por linha (devDependencies agrupadas e desmarcáveis), confirmar e mostrar o relatório final; desenhado antes no `.pen`
- [x] Home reflete a categoria efetiva das bibliotecas nos projetos (api + web)
  > Adicionado em 2026-11-04: desde a categoria por associação (`project_libraries.category_id`), a seção "Bibliotecas" da Home continua mostrando só a categoria global, então não reflete como a lib foi classificada em cada projeto. Fora de escopo: filtro por projeto na Home, esconder bibliotecas não usadas.
  - [x] API: categorias efetivas distintas por biblioteca nos projetos do usuário (id + nome + projetos em que se aplica) — **fundida em `GET /libraries/catalog`** (decisão de 2026-11-11, ver `docs/DECISIONS.md`); `GET /libraries/overview` não muda, porque será removido
  - [x] Web: coluna Categoria da Home mostra chips distintos das categorias efetivas (tooltip "Categoria — projeto A, projeto B"); sem uso em projeto, mantém a categoria global — entra junto com a subtask web da Home paginada (usa `effectiveCategories` de `GET /libraries/catalog`)
- [x] Busca, filtros e paginação nas listas de bibliotecas (api + web)
  > Adicionado em 2026-11-11 por antecipação: a importação de `package.json` enche a aba Bibliotecas do projeto de dezenas de linhas, e a seção "Bibliotecas" da Home lista o catálogo global inteiro (compartilhado entre usuários, `GET /libraries/overview` sem paginação). Decisão: aba do projeto filtra e pagina **no cliente** (lista limitada ao projeto, API inalterada); Home filtra e pagina **no servidor** numa rota nova (`GET /libraries/catalog`), pra não quebrar os consumidores de `GET /libraries/overview` entre PRs — a rota antiga sai quando ficar sem uso. Página fixa de 10 itens, busca/filtros/página na URL (filtrar volta pra página 1), rodapé "Mostrando X–Y de Z". Filtro de categoria na Home usa a categoria **efetiva** — depende da task "Home reflete a categoria efetiva" acima. Fora de escopo: filtro de status (rastreio de versão é Sprint 6), seletor de itens por página, ordenação configurável, filtro de tags na aba do projeto, exportar lista.
  - [x] Web: aba Bibliotecas do projeto com busca por nome, filtros (categoria efetiva; com/sem versão) e paginação de 10 no cliente, estado na URL, estado vazio "nenhuma biblioteca com esses filtros" + limpar filtros; desenhado antes no `.pen`
  - [x] API: `GET /libraries/catalog` com validação zod de `q`, `categoryId` (efetiva nos projetos do usuário), `usage` (`all`/`used`/`unused`), `tagId` e `page` (página de 10), respondendo `{ items, total, page, pageSize }` com os mesmos campos por biblioteca do overview (inclusive categorias efetivas); mesmo filtro por usuário na condição do `JOIN`
  - [x] API: `GET /libraries/catalog/facets` com as opções dos filtros da Home — categorias pela mesma regra do filtro (efetiva nos projetos do usuário, global nas libs que ele não usa; com nome do projeto nas de projeto), `hasUncategorized` e tags com ao menos uma biblioteca (acrescentada em 2026-11-11: sem ela a Home não tinha como listar as opções de Categoria/Tag)
  - [x] Web: seção "Bibliotecas" da Home usa `GET /libraries/catalog` — busca, filtros (categoria e tag com opções de `GET /libraries/catalog/facets`, uso em projetos) e paginação no servidor, estado na URL; desenhado antes no `.pen`
  - [x] Web: busca de catálogo do drawer "Adicionar biblioteca" consulta `GET /libraries/catalog?q=` em vez de filtrar o overview inteiro no cliente
  - [x] API: remover `GET /libraries/overview` (sem consumidores após as subtasks acima) — breaking avisado no PR
- [x] Edição de biblioteca e de projeto em drawer, não em página (web)
  > Adicionado em 2026-11-13 a partir do uso real: o "Editar" da biblioteca (no drawer de detalhe aberto na Home) e o do `ProjectCard` levam pra páginas próprias (`/libraries/[id]/edit`, `/projects/[id]/edit`), saindo do padrão de drawer usado em criar/detalhar/associar/importar. Decisão: reverte a convenção "criação = drawer, edição = página" (Sprint 4) — edição também vira drawer. Biblioteca: o próprio drawer de detalhe entra em modo edição (Cancelar volta pro detalhe; Salvar grava e volta pro detalhe atualizado). Projeto (sem drawer de detalhe): drawer "Editar projeto" aberto pelo "···" do `ProjectCard`. As páginas de edição são removidas (link antigo cai no 404). Fora de escopo: editar a categoria **no projeto** por aqui (é o "Editar no projeto"), drawer de detalhe de projeto, redirect das URLs antigas, campos novos (Sprint 6).
  - [x] Web: modo edição no drawer "Detalhe da biblioteca" (Nome, Categoria global, Tags, Notas) no lugar de `/libraries/[id]/edit` (página + spec removidas); atualizar a convenção em `CLAUDE.md`, na skill `/novo-form-web` e em `docs/DECISIONS.md`; desenhado antes no `.pen`
  - [x] Web: drawer "Editar projeto" (Nome, Descrição) aberto pelo "Editar" do `ProjectCard` (Home e `/projects`) no lugar de `/projects/[id]/edit` (página + spec removidas); desenhado antes no `.pen`

## Sprint 6 — Integrações (pós-MVP)

> Elaborada em 2026-11-30 a partir do uso real: depois de importar o `package.json`, não dá pra saber quais libs dos projetos estão atrás da versão mais recente ou depreciadas — o badge "ATUALIZADA" é fixo desde a Sprint 3. Decisões: **npm primeiro** (PyPI no fim, por nome exato — a API do PyPI não tem busca); a biblioteca aponta pro pacote por um campo próprio (`ecosystem` + `package_name`, nuláveis — o `name` do catálogo é livre), preenchido ao importar `package.json`, no autopreenchimento ou pela ação "Vincular ao npm"; sem vínculo, sem versão/status (nunca chute pelo nome). Metadados do npm (versão mais recente, depreciada, descrição, licença, links de docs/repositório) ficam **guardados no banco** com `checked_at` e só são buscados ao vincular e pelo botão "Verificar" — as telas leem do banco e a CI nunca acessa o npm (provider isolado em `apps/api/src/providers`, testes com `fetch` mockado). Status por associação: **desatualizada** quando a major mínima da versão do projeto (ex: `^18.2.0` → 18) está abaixo da major mais recente; **depreciada** quando o npm marca o pacote como deprecated; sem versão no projeto, sem status. Na Home, o status é o **pior** entre os projetos do usuário. Fora de escopo: versão exata instalada (lockfiles), alertas/notificações, job periódico, registries privados, changelog/release notes, vulnerabilidades (`npm audit`), mais de um ecossistema por biblioteca.

- [x] Vínculo com o npm e versão mais recente (db + api + web)
  - [x] `packages/db`: `libraries` ganha `ecosystem`, `package_name`, `latest_version`, `deprecated` (mensagem do npm, nulável), `package_description`, `license`, `homepage_url`, `repository_url` e `package_checked_at` (todos nuláveis) + migration
  - [x] API: provider npm em `apps/api/src/providers/npm.provider.ts` — `getPackage(nome)` (manifesto da versão `latest`: versão, deprecated, descrição, licença, homepage, repositório; 404 → "pacote não encontrado"; timeout) — isolado, testado com `fetch` mockado
  - [x] API: vincular e verificar — `PUT /libraries/:id/package` (`{ ecosystem: "npm", packageName }`: consulta o provider e grava vínculo + metadados; 404 se o pacote não existe) e `POST /libraries/:id/package/refresh` (rebusca; 409 sem vínculo), com zod; `GET /libraries/:id` passa a devolver o bloco do pacote; inclui `DELETE /libraries/:id/package` (desvincular)
  - [x] API: `POST /projects/:id/libraries/import` vincula as libs que cria (e as existentes sem vínculo) ao npm pelo nome, sem buscar metadados (a verificação fica pro botão)
  - [x] API: `POST /projects/:id/libraries/refresh` verifica de uma vez as libs vinculadas do projeto (concorrência limitada, relatório de falhas por lib, 404 se o projeto não é do usuário)
  - [x] Web: drawer "Detalhe da biblioteca" mostra o bloco npm (pacote, versão mais recente, depreciada, licença, "↗ documentação"/"↗ repositório", "verificado há X" + "Verificar agora") e, sem vínculo, a ação "Vincular ao npm" (sugere o `name`); desenhado antes no `.pen`
- [x] Status real das bibliotecas (api + web)
  - [x] API: cálculo puro do status por associação (desatualizada por major, depreciada, sem versão) com `semver`; `GET /projects/:id/libraries` devolve `status` + `latestVersion` por lib e `GET /libraries/catalog` devolve o pior status entre os projetos do usuário (com os projetos em que está atrás)
  - [x] Web: aba Bibliotecas do projeto com coluna Status (badges atualizada/desatualizada/depreciada; "—" sem dado) e botão "Verificar versões" do projeto; Home troca o "ATUALIZADA" fixo pelo pior status, com tooltip dos projetos; desenhado antes no `.pen`
- [x] Busca no npm e autopreenchimento no cadastro (api + web)
  - [x] API: `GET /packages/npm/search?q=` pelo provider (`/-/v1/search`, até 8 resultados: nome, versão, descrição), com zod
  - [x] Web: drawer "Criar biblioteca" ganha a busca no npm (padrão "Campo de busca com resultados em dropdown" do `docs/FRONTEND.md`, debounce); escolher um pacote preenche o nome, sugere a descrição como nota (sem sobrescrever) e já cria vinculado; desenhado antes no `.pen`
- [x] Snippets de instalação e configuração (db + api + web)
  - [x] `packages/db`: `libraries.config_snippet` (texto, nulável) + migration; `POST`/`PATCH /libraries` aceitam `configSnippet` (zod)
  - [x] Web: detalhe da biblioteca mostra "Instalação" (`npm i <pacote>` com copiar, só com vínculo npm) e "Configuração básica" (bloco mono); modo edição ganha o campo; desenhado antes no `.pen`
- [x] Vários snippets de configuração por arquivo (db + api + web)
  > Substitui o campo único `config_snippet` (configuração espalhada em vários arquivos, ex: Drizzle). A coluna só sai depois que o web usar a tabela nova; a cópia dos dados vai na mesma migration que a remove.
  - [x] `packages/db` + API: tabela `library_snippets` (`library_id` com cascade, `title`, `content`, `position`) + migration; `GET /libraries/:id/snippets` (rota própria, ordenados — ver `docs/DECISIONS.md`); `PUT /libraries/:id/snippets` substitui a lista (até 10, título até 120, conteúdo até 10.000 sem trim), com zod; `configSnippet` segue funcionando
  - [x] Web: detalhe mostra os snippets em abas por título (`CodeBlock` com copiar); modo edição ganha a lista (título + textarea mono, adicionar/remover) salva pelo `PUT`; desenhado antes no `.pen`
  - [x] `packages/db` + API: migration copia cada `config_snippet` não nulo pra um snippet "Configuração" e remove a coluna; `configSnippet` sai de `POST`/`PATCH`/`GET /libraries`
  - [x] Web: drawer "Criar biblioteca" ganha "+ Configuração" recolhida (título + textarea mono), salva como snippets depois da criação, nos modos Home e projeto; desenhado antes no `.pen`
- [x] Pacotes complementares na instalação (db + api + web)
  > Ex: drizzle-orm precisa de `pg` e de `drizzle-kit` como dev. Só com vínculo npm; sem PyPI, sem adicionar peers sozinho e sem preencher pela importação do `package.json`.
  - [x] `packages/db` + API: tabela `library_companion_packages` (`library_id` com cascade, `package_name`, `dev`, `position`) + migration; `GET /libraries/:id` devolve `companionPackages`; `PUT /libraries/:id/companion-packages` substitui a lista (até 20, nome npm válido, sem repetir o pacote vinculado), com zod
  - [x] API: provider npm lê `peerDependencies` (+ `peerDependenciesMeta.optional`) da versão `latest` no vínculo e na verificação; guardadas na biblioteca e devolvidas no detalhe como sugestões (opcionais marcados)
  - [x] Web: "Instalação" agrupa `npm i <pacote> <complementares>` e `npm i -D <complementares dev>`, cada linha com copiar; modo edição ganha a lista (busca no npm pra adicionar, marcador "dev", remover) e oferece os peers sugeridos com um clique; desenhado antes no `.pen`
- [x] Resumo e filtro por status na Home (api + web)
  - [x] API: `GET /libraries/catalog` aceita filtro `status` e as facetas devolvem as contagens por status
  - [x] Web: cards de resumo (Atualizadas/Desatualizadas/Depreciadas) e filtro de status na seção "Bibliotecas" da Home, como no `.pen`
- [x] Provider PyPI (consulta por nome exato) (api + web)
  > A API JSON do PyPI só consulta por nome exato (a busca XML-RPC foi desligada) — sem busca/autopreenchimento por termo. O import de `requirements.txt` fica fora: é a task seguinte.
  - [x] API: provider PyPI (`pypi.org/pypi/<nome>/json`) e `ecosystem: "pypi"` aceito no vínculo/verificação
  - [x] API: status por associação entende versões do Python (`==4.2.1`, `~=4.2`, `>=4.2,<5`, `5.2`) em bibliotecas PyPI, com a mesma regra por major
  - [x] Web: "Vincular" e "Instalação" (`pip install <pacote>`) com PyPI
- [x] Importar bibliotecas de um `requirements.txt` para o projeto (api + web)
  > Depende do "Provider PyPI". Mesmo fluxo do `package.json`: parse no web, prévia via `dryRun`, vínculo sem buscar metadados. O `name` é único no catálogo e o mesmo nome pode existir nos dois ecossistemas (ex: `redis`): a importação procura primeiro pelo pacote vinculado; se o nome já é de uma biblioteca de outro ecossistema, cria `<nome> (PyPI)`. Fora de escopo: `pyproject.toml`, `Pipfile`, lockfiles, seguir `-r outro.txt`, instalar de URL/git/caminho local, guardar extras e marcadores de ambiente.
  - [x] API: `POST /projects/:id/libraries/import` aceita `ecosystem` (`npm` por padrão, ou `pypi`), com a regra de nome repetido entre ecossistemas no `dryRun` e na gravação
  - [x] Web: parser de `requirements.txt` (nome + versão; ignora comentários, extras e marcadores; lista as linhas não suportadas em vez de falhar), puro e coberto por spec
  - [x] Web: drawer de importação aceita `requirements.txt` além do `package.json` (arquivo ou texto colado); desenhado antes no `.pen`

## Sprint 7 — Landing pública, Blog e painel de conteúdo (pós-MVP)

> Adicionado em 2026-09-08 a partir das telas "Presentation" e "Public Blog" do `devlib_design.pen`. Decidido em 2026-12-29 (ver `docs/DECISIONS.md`): (1) a landing fica em `/` pra quem não tem sessão, e quem tem continua vendo a Home; (2) os artigos ficam no banco e são publicados por um painel em `/admin`, porque outras pessoas vão publicar (substitui o markdown no repositório, decidido no mesmo dia); (3) papéis `user`, `author` (só os próprios artigos) e `admin` (tudo).
> Fora de escopo: CRM/contatos, newsletter, "Mais lidos", comentários, convite por e-mail, revisão antes de publicar, agendamento, histórico de versões e upload de imagens (só por URL).

- [x] Decidir rota da landing pública e fonte de conteúdo do blog — antes de implementar
- [x] Tela de cadastro `/register` (web)
  > Antes da landing: "Criar conta" e "Começar agora" levam pra cá, e o link do login já aponta pra ela, mas a tela não existe (404). A API (`POST /auth/register`) está pronta. Referência: "Create Account Screen" do `.pen`, só com os campos que a API aceita.
  - [x] Web: formulário de cadastro, com erro de email já usado e entrada na conta ao terminar
- [x] Landing page pública (web)
  > Textos no código nesta etapa; viram o padrão quando a edição pelo painel existir. Fora da primeira versão: os números do hero (seriam fictícios) e os links pra Métricas e API (telas que não existem).
  - [x] Web: header/nav públicos (sem ProfileButton)
  - [x] Web: tela pública (Presentation Screen) — hero, cards de features, em `/` pra quem não tem sessão (hoje vai pro login)
- [x] Papéis de usuário (db + api)
  - [x] DB/API: papel em `users` (`user` por padrão), devolvido em `GET /users/me`, e comando pra definir o primeiro admin
  - [x] API: middleware que exige papel, conferido no banco a cada requisição, e rotas de admin pra listar usuários e trocar o papel (sem deixar o sistema sem admin)
- [ ] Artigos do blog (db + api)
  > CRUD dividido em dois PRs em 2026-12-31: tabela e regras, depois rotas.
  - [x] DB/API: tabela de artigos (título, slug, resumo, categoria, corpo em markdown, autor, rascunho/publicado), repositório e service, com autor limitado aos próprios
  - [x] API: rotas em `/admin/articles` (criar, listar, abrir, editar, publicar, despublicar e excluir) pra `author` e `admin`, com validação zod
  - [ ] API: leitura pública, só de publicados — lista com busca, categoria e paginação, e artigo por slug
- [ ] Painel `/admin` (web)
  > Telas desenhadas antes no `.pen`. Quem não é `author` nem `admin` não vê o link nem abre as telas.
  - [ ] Web: área `/admin`, link no menu do perfil e lista de artigos
  - [ ] Web: criar, editar, pré-visualizar, publicar, despublicar e excluir artigo
  - [ ] Web: usuários e papéis (só admin)
- [ ] Blog público (web)
  - [ ] Web: tela de listagem (Public Blog Screen) em `/blog`, com busca e categorias
  - [ ] Web: página do artigo `/blog/[slug]`, com markdown sanitizado; desenhada antes no `.pen`
  - [ ] Web: link "Blog" no nav público; em `/blog`, o header segue a sessão (o botão "Blog" no `Header` de quem tem sessão foi antecipado na subtask da landing e dá 404 até `/blog` existir)
- [ ] Edição da landing pelo painel (db + api + web)
  - [ ] DB/API: textos do hero, botões e cards em campos fixos, com leitura pública e gravação só por admin
  - [ ] Web: formulário em `/admin/landing`, e a landing usa o conteúdo salvo ou o padrão do código

## Sprint 8 — Métricas (pós-MVP)

- [ ] Query agregada: bibliotecas mais usadas
- [ ] Query agregada: distribuição por categoria
- [ ] Tela de dashboard de métricas

## Sprint 9 — API pública / Developers (pós-MVP)

> Adicionado em 2026-09-02 a partir da tela "Developers" do pacote de design hi-fi — não estava em nenhuma sprint antes disso. Exige um mecanismo de autenticação novo (chave de API), separado do JWT de sessão usado por `apps/web` — decidir o desenho antes de implementar a primeira subtask.

- [ ] Decidir mecanismo de chave de API (formato, revogação, escopo por projeto) — antes de implementar
- [ ] Rota `GET /v1/projects/:id/libraries` autenticada por chave de API (Bearer), somente leitura
- [ ] Tela "Developers" no projeto: gerar/exibir/revogar chave de API, exemplo de `curl`

---

## Dívida técnica / bugs conhecidos

_Achados durante o desenvolvimento que não bloqueiam a subtask em andamento, mas precisam de uma subtask própria depois. Não remover daqui sem resolver ou mover pra dentro de um sprint._

- [x] Web: não existe fluxo de logout em nenhuma tela — usuário não tem como encerrar a sessão manualmente hoje, só esperando o access token expirar (15 min) ou limpando o `localStorage` à mão. Adicionar logout nas telas que precisam dele (provavelmente um botão/menu visível nas telas protegidas, chamando `clearTokens()` e redirecionando pra `/login`) — ver `docs/FRONTEND.md` se já existe um padrão de header/nav previsto pro protótipo antes de desenhar um novo. **Resolvido**: "Sair da conta" no menu do perfil (`components/profile-menu.tsx`), presente no `Header` das telas protegidas; conferido em 2026-12-29.
- [ ] Web/API: "esqueci minha senha" no login aponta pra `/forgot-password`, que não existe (404), e a API não tem rota de redefinição. Achado em 2026-12-29 ao planejar a Sprint 7. Decidir no plano: implementar a redefinição (exige envio de e-mail, que o projeto não tem) ou tirar o link até lá.
- [ ] Web/API: feed de atividade real nos cards de projeto (Home `/` e `/projects`) — o footer "você criou/atualizou o projeto X atrás" do `ProjectCard` (fiel ao "Project Card" do `devlib_design.pen`) hoje é mockado a partir de `createdAt`/`updatedAt` do próprio projeto (ator sempre "você", ação inferida por `createdAt === updatedAt`), não um evento real. Precisa de uma tabela de eventos/activity (quem fez o quê, quando — ex: adicionar/remover biblioteca, editar projeto) pra virar dado de verdade; o campo "quem" só faz sentido de fato com multiusuário (pós-MVP). Mesma lacuna afeta a "Atividade de bibliotecas" do `.pen` (Dashboard, já fora de escopo — ver `docs/FRONTEND.md`).
- [ ] Docker: containers `web` e `api` rodam como `root` e deixam arquivos root-owned nos bind mounts do host — nenhum dos dois Dockerfiles define `USER`, então tudo que o processo escreve dentro de pastas bind-mounted (`.:/app` no `docker-compose.yml`) fica com dono `root:root`. Sintoma já ocorrido (2026-09-05): depois de `docker compose up -d` (web), `npm run dev` nativo falha com `EACCES: permission denied, unlink '.../.next/server/app-paths-manifest.json'`, porque o Next.js não consegue reescrever o próprio cache. O mesmo vale pra avatares enviados com a API no Docker (`apps/api/uploads/avatars`). Contorno atual, sem `sudo`: `docker run --rm -v <repo>/apps/web:/app -w /app alpine rm -rf .next` (repetir a cada troca Docker → nativo); detectar com `find <repo> -not -user $(whoami) -not -path "*/node_modules/*"`. **Abordagem em aberto, decidir no plano antes de implementar**: (a) `USER node` nos Dockerfiles — o usuário `node` da `node:20-alpine` tem UID 1000, igual ao do host atual, mas exige `chown` de `/app` e do volume anônimo `/app/node_modules` (criado como root pelo `npm ci`); (b) `user: "${UID:-1000}:${GID:-1000}"` no `docker-compose.yml` — portável pra outro UID, mesmo cuidado com `node_modules`; (c) volume anônimo pra `/app/apps/web/.next` — some o conflito do cache, mas não resolve os uploads da API. Qualquer opção não pode quebrar o hot reload nem o fluxo `docker compose up -d --build` + `npm run docker:clean`.
- [ ] API: `PATCH /libraries/:id` não aceita `null` em `categoryId`/`notes`, nem `PATCH /projects/:id` em `description` — hoje não dá pra remover a categoria global nem apagar as notas de uma biblioteca, nem apagar a descrição de um projeto, só trocar (campo vazio não é enviado; os drawers de edição avisam). Achado em 2026-11-13 ao levar a edição pro drawer de detalhe, que avisa a limitação no formulário. Resolver: aceitar `null` nesses campos (zod `.nullable()`, service gravando `null`) e, no web, opção "Sem categoria" no select + notas/descrição vazias enviadas como `null`.
- [ ] Web: `text-muted` está mais escuro que no `.pen` — `docs/FRONTEND.md` mapeia `text-muted` (`#A1A1A9`) pra `--muted-foreground`, mas o `globals.css` define essa variável como `#71717a` (valor de `text-faint`). Afeta todo texto com `text-muted-foreground` no app. Achado em 2026-12-30 ao implementar o cadastro. Resolver: corrigir a variável e conferir as telas, trocando por `text-text-faint` onde o desenho pede o tom mais escuro. O `CodeBlock` já usa o tom certo por um token próprio (`--text-muted`), que sai quando a variável for corrigida.

---

## Rotina diária (fluxo minimalista)

1. Atualizar `develop` local (`git pull`)
2. Escolher **um único item** do sprint atual em andamento — não pular pra outro sprint
3. Criar a branch (`feature/api-...` ou `feature/web-...`)
4. Deixar o agente (Claude Code) implementar o item
5. Rodar o checklist de `CONTRIBUTING.md` antes de aprovar o PR
6. Aprovar e mesclar em `develop` — o GitHub Actions builda e testa automaticamente
7. Marcar o checkbox correspondente neste arquivo
8. Se sobrar tempo, repetir a partir do passo 2 — nunca abrir uma segunda branch em paralelo sem terminar a primeira

> Regra de ouro do fluxo minimalista: **um item por vez, do início ao fim**, antes de começar o próximo.
