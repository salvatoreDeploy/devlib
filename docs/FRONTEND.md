# Padrões de frontend — DevLib

Este documento registra o design system de `apps/web`: tokens de cor, tipografia, espaçamento e a especificação de cada tela/componente. **Fonte da verdade**: `devlib_design.pen` (editado via Pencil), que substitui o pacote HTML hi-fi de 2026-09-02 — ver `docs/DECISIONS.md`, entrada "`devlib_design.pen` supersede o pacote hi-fi de 2026-09-02". **Consultar antes de implementar ou alterar qualquer tela** — não redesenhar do zero o que já está especificado aqui, e não inventar cor/espaçamento fora da tabela de tokens abaixo.

> Sobre o `.pen`: consolida num único canvas versionável as mesmas três fontes que já embasavam o pacote anterior (`README.md`, `DevLib App.dc.html` hi-fi, `DevLib Wireframes.dc.html` lo-fi — confirmado lendo a seção "Arquivos analisados" do próprio `.pen`), mais telas de drawer explícitas que o pacote HTML não tinha desenhado por completo. Consultado via Pencil MCP (`get_variables`, `batch_get`) — não abrir o arquivo `.pen` com outra ferramenta, ele é binário/proprietário.

## Divergências desta reescrita em relação à versão anterior do documento

Registradas aqui porque mudam regras que telas já implementadas seguiam — não repetir o padrão antigo em código novo nem "corrigir de volta" achando que é engano:

- **Fluxos de criação/detalhe voltam a ser drawer, não página** — reversão da decisão de 2026-09-02 (ver `docs/DECISIONS.md`). `/projects/new`, `/libraries/new` e `/libraries/[id]` migram para `Sheet` (item próprio do Sprint 4, não feito nesta subtask de documentação).
- **Fonte mono passa a ser `Geist Mono`** (fallback `ui-monospace, Menlo, monospace`), não mais a stack genérica usada até aqui. Aplicar via `next/font` quando a subtask "Componentes base do design system" mexer em tipografia.
- **Botão primário é um componente só**, não duas famílias visuais. O `.pen` reusa o mesmo componente (retângulo raio 9px, padding `10px 16px`, bg `accent`/teal, ícone lucide no slot + label) tanto para criar quanto para confirmar — só troca o ícone (`Plus` para criar, `Check` para confirmar/salvar). O "+" deixou de ser texto literal.
- **Ícones de tab corrigidos**: Bibliotecas = `Menu` (era `List`), Métricas = `LayoutDashboard` (era `BarChart3`), Developers = `Code` (era `Code2`).
- **Link externo e divergência de versão são texto literal**, não ícone: prefixo `↗` (link) e sufixo `↑` (versão acima da usada no projeto), direto no `content` do texto, na cor do token relevante (`accent` para link, `warn` para divergência) — não o componente `ExternalLink`.

## Tema: escuro, sempre

Sem alternância pra claro. Todos os valores abaixo são a paleta única do app.

## Design tokens

### Cores

| Token (doc)            | Variável `.pen`                                                                                                                    | Hex                   | Variável CSS (`globals.css`)                           | Uso                                                                                                                                                            |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bg`                   | `$bg`                                                                                                                              | `#09090B`             | `--background`                                         | fundo da aplicação                                                                                                                                             |
| `surface`              | `$surface`                                                                                                                         | `#0D0D10`             | `--card`                                               | cards, tabelas, inputs de filtro                                                                                                                               |
| `surface-drawer`       | `$surfaceDrawer`                                                                                                                   | `#0B0B0D`             | `--popover`                                            | painel lateral (drawer/Sheet)                                                                                                                                  |
| `surface-input`        | `$surfaceInput`                                                                                                                    | `#0E0E11`             | `--surface-input`                                      | inputs, textarea, select, blocos de código                                                                                                                     |
| `surface-subtle`       | `$surfaceSubtle`                                                                                                                   | `#0A0A0C`             | `--surface-subtle`                                     | rodapé de card (ex: footer do card de projeto)                                                                                                                 |
| `surface-raised`       | `$surfaceRaised`                                                                                                                   | `#101014`             | `--accent` (shadcn, hover neutro)                      | hover de linha de tabela, item de resultado de busca                                                                                                           |
| `chip`                 | `$chip`                                                                                                                            | `#15151A`             | `--secondary`                                          | chips/tags neutras                                                                                                                                             |
| `chip-alt`             | `$chipAlt`                                                                                                                         | `#17171A`             | `--chip-alt`                                           | badge BETA, tab ativa                                                                                                                                          |
| `border`               | `$border`                                                                                                                          | `#1E1E22`             | `--border`                                             | borda de card/tabela                                                                                                                                           |
| `border-strong`        | `$borderStrong`                                                                                                                    | `#26262B`             | `--input`                                              | borda de input, botão secundário, tab ativa                                                                                                                    |
| `border-soft`          | `$borderSoft`                                                                                                                      | `#1A1A1E`             | `--border-soft`                                        | divisor interno de card                                                                                                                                        |
| `border-row`           | `$borderRow`                                                                                                                       | `#141417`             | `--border-row`                                         | divisor de linha de tabela                                                                                                                                     |
| `border-faint`         | `$borderFaint`                                                                                                                     | `#17171A`             | `--border-faint`                                       | divisor de seção / borda inferior da tab bar                                                                                                                   |
| `checkbox-border`      | `$checkboxBorder` (= `$separator`, mesmo hex — o `.pen` define os dois nomes pro mesmo valor; usar só `checkbox-border` no código) | `#2E2E33`             | `--checkbox-border`                                    | borda de checkbox, avatar ring, separador "/" do breadcrumb                                                                                                    |
| `text`                 | `$text`                                                                                                                            | `#F4F4F5`             | `--foreground`                                         | texto principal                                                                                                                                                |
| `text-secondary`       | `$textSecondary`                                                                                                                   | `#D4D4D8`             | `--secondary-foreground`                               | labels de formulário (drawer), ênfase em linha de atividade                                                                                                    |
| `text-muted`           | `$textMuted`                                                                                                                       | `#A1A1A9`             | `--muted-foreground`                                   | parágrafos, valores mono                                                                                                                                       |
| `text-dim`             | `$textDim`                                                                                                                         | `#8B8B93`             | `--text-dim`                                           | legendas                                                                                                                                                       |
| `text-faint`           | `$textFaint`                                                                                                                       | `#71717A`             | `--text-faint`                                         | meta, placeholders de filtro                                                                                                                                   |
| `text-fainter`         | `$textFainter`                                                                                                                     | `#52525B`             | `--text-fainter`                                       | ícones "···", mono secundário                                                                                                                                  |
| `text-ghost`           | `$textGhost`                                                                                                                       | `#4E4E55`             | `--text-ghost`                                         | `::placeholder`                                                                                                                                                |
| **`accent`** (brand)   | `$accent`                                                                                                                          | `#2DE3BE`             | `--primary`                                            | **renomeado `brand` no código** pra não colidir com `--accent` do shadcn (que aqui significa hover neutro, não a cor de marca) — botão primário, links, barras |
| `accent-hover`         | `$accentHover`                                                                                                                     | `#5CEBCD`             | `--primary` (`hover:bg-primary/90` ou classe dedicada) | hover de botão primário                                                                                                                                        |
| `accent-ink`           | `$accentInk`                                                                                                                       | `#04231E`             | `--primary-foreground`                                 | texto sobre a cor de marca                                                                                                                                     |
| `accent-dim`           | `$accentDim`                                                                                                                       | `#22A88F`             | `--brand-dim`                                          | 2º nível de barra (ranking)                                                                                                                                    |
| `accent-dimmer`        | `$accentDimmer`                                                                                                                    | `#1A7A68`             | `--brand-dimmer`                                       | 3º nível de barra (ranking)                                                                                                                                    |
| `accent-bg`            | `$accentBg`                                                                                                                        | `#0B302A`             | `--brand-bg`                                           | fundo de badge PRO / status "atualizada"                                                                                                                       |
| `warn`                 | `$warn`                                                                                                                            | `#F5C451`             | `--warn`                                               | desatualizada, versão divergente                                                                                                                               |
| `warn-bg`              | `$warnBg`                                                                                                                          | `#33270B`             | `--warn-bg`                                            | fundo do badge "desatualizada"                                                                                                                                 |
| `danger`               | `$danger`                                                                                                                          | `#F2777A`             | `--destructive`                                        | depreciada, erro                                                                                                                                               |
| `danger-bg`            | `$dangerBg`                                                                                                                        | `#341617`             | `--danger-bg`                                          | fundo do badge "depreciada"                                                                                                                                    |
| `purple` / `purple-bg` | `$purple` / `$purpleBg`                                                                                                            | `#A98BFF` / `#241C3D` | `--purple` / `--purple-bg`                             | avatar de organização (fora de escopo, ver "Ressalvas de escopo"), fatia "orm" de gráfico                                                                      |
| `neutral-bar`          | `$neutralBar`                                                                                                                      | `#3F3F46`             | `--neutral-bar`                                        | última fatia do gráfico de categorias                                                                                                                          |
| `track`                | `$track`                                                                                                                           | `#1C1C20`             | `--track`                                              | trilha de progresso, avatar placeholder                                                                                                                        |
| `track-dark`           | `$trackDark`                                                                                                                       | `#141417`             | `--track-dark`                                         | trilha das barras de ranking                                                                                                                                   |
| `overlay`              | `$overlay`                                                                                                                         | `rgba(4,4,6,.62)`     | `--overlay`                                            | overlay atrás do drawer                                                                                                                                        |

Nunca escrever hex/cor literal num componente — sempre a classe Tailwind que resolve pro token (`bg-background`, `text-foreground`, `bg-card`, `border-border`, `bg-primary text-primary-foreground`, etc.), com as extensões acima (`bg-surface-input`, `text-text-faint`, `bg-warn-bg text-warn`, ...) expostas via `@theme inline` em `globals.css`.

### Tipografia

Fonte **Inter** (400/500/600/700), fallback `system-ui, sans-serif`, `-webkit-font-smoothing: antialiased` — `$fontHeading`/`$fontBody` no `.pen`. Mono: **`Geist Mono`** (`$fontMono`, novo — era stack genérica; carregar via `next/font` quando "Componentes base do design system" mexer nisso), fallback `ui-monospace, Menlo, monospace` (`font-mono`) — usada em versões, slugs, IDs, comandos e código.

| Elemento                | Tamanho / peso / detalhe                          |
| ----------------------- | ------------------------------------------------- |
| Título de tela (h2)     | 21px / 700 / `letter-spacing -0.015em`            |
| Título de drawer (h3)   | 19px / 700 / `-0.015em`                           |
| Título do login (h1)    | 26px / 700 / `line-height 1.25` / `-0.02em`       |
| Número de métrica       | 28px / 700 / `-0.02em`                            |
| Nome de card de projeto | 16px / 600                                        |
| Parágrafo (login)       | 15–15.5px / 400 / `line-height 1.65–1.7`          |
| Parágrafo (drawer)      | 13–13.5px / `line-height 1.6`                     |
| Linha de tabela         | 13.5px / 500; sub-linha mono 11.5px               |
| Label de formulário     | 12.5px / 500                                      |
| Meta / rodapé           | 12.5px; timestamps/mono 12px                      |
| Badge de status         | 10.5px / 700 / `letter-spacing .05em` / UPPERCASE |
| Badge BETA              | 10px / 600 / `letter-spacing .06em`               |
| Tab                     | 13.5px / 500                                      |
| Botão primário          | 12.5–13px / 600                                   |

### Ícones

**`lucide-react`** (já instalado) — nunca webfont/ligature, nunca emoji. Traço 1.8–2, `stroke-linecap: round`, 14–15px. Mapeamento confirmado lendo os nós de ícone do `.pen` (campo `icon`, biblioteca `lucide`):

| Uso                                              | Componente lucide                                     |
| ------------------------------------------------ | ----------------------------------------------------- |
| Confirmar / concluir (entrar, salvar, associar)  | `Check`                                               |
| Criar (mesmo componente de botão, ícone trocado) | `Plus`                                                |
| Cancelar (quando o outline button leva ícone)    | `X`                                                   |
| Busca                                            | `Search`                                              |
| Chevron de dropdown/breadcrumb                   | `ChevronDown`                                         |
| Menu / lista (tab Bibliotecas)                   | `Menu`                                                |
| Tag (tab Categorias)                             | `Tag`                                                 |
| Dashboard/barras (tab Métricas)                  | `LayoutDashboard`                                     |
| Código (tab Developers)                          | `Code`                                                |
| Upload de foto                                   | `Upload`                                              |
| Editar perfil                                    | `UserPen`                                             |
| Preferências                                     | `Settings`                                            |
| Ajuda                                            | `LifeBuoy`                                            |
| Sair da conta                                    | `LogOut`                                              |
| Menu de linha ("···")                            | texto literal `···`, não ícone                        |
| Link externo                                     | prefixo literal `↗` no texto (**não** `ExternalLink`) |
| Versão acima da usada no projeto (divergência)   | sufixo literal `↑` no texto, cor `warn`               |

### Espaçamento

- Padding horizontal de página: **40px** (`$pagePadding`); header `18px 40px`; conteúdo `32px 40px 60px` (dashboard `34px 40px 60px`)
- Drawer (`Sheet` do shadcn): largura **432px**, padding `26px 28px`, gap vertical **18px** (`$cardGap`), borda esquerda 1px `border`, overlay `$overlay` cobrindo a tela toda atrás. **Rolagem**: cabeçalho e rodapé fixos, só o meio rola, dentro de `SheetBody` (`components/ui/sheet.tsx`) — a barra fica na borda do painel e os campos continuam alinhados com os botões. Erro da API vai entre o `SheetBody` e o rodapé, sempre visível. Exceção: no "Detalhe da biblioteca" só o título é fixo, as ações rolam com o conteúdo
- Barras de rolagem: finas e escuras no app inteiro, definidas uma vez no `globals.css` (`color-scheme: dark`, `scrollbar-color` com `neutral-bar`) — não estilizar por componente
- Grid do dashboard: `1fr 340px` (coluna principal / rail direita), gap **48px**; cards de projeto `1fr 1fr`, gap **20px**
- Card de projeto: corpo `18px 18px 22px`, rodapé `12px 18px`
- Tabela: header `12px 18px`, linha `13px 18px`, rodapé `14px 18px`
- Colunas (Bibliotecas, dashboard): checkbox 26px · nome `flex:2.4` · versão 110px · status 130px · usada em 150px · "···" 40px (a versão real de biblioteca é Sprint 6 — schema atual não tem esse campo, ver "Ressalvas de escopo")
- Colunas (Categorias): checkbox 26px · nome `flex:1` · bibliotecas 200px · "···" 40px
- Campo de input: altura **40px** (`$inputHeight`, login 44px)

### Raios e alturas

- Card / tabela: **11px** (`$radiusCard`) · Input, textarea, select, botão de drawer: **8px** (`$radiusInput`, login 9px) · Botão primário (criar e confirmar): **9px** · Chip neutro, badge de status: **6px** · Badge BETA/PRO: **5px** · Botão ícone "···": **7px** · Checkbox: **4px** · Pílulas (filtro, tab, tag): **999px** (`$radiusPill`, `rounded-full`) · Avatar: **999px**
- Alturas: input **40px** (login **44px**) · filtro/pílula de busca **34px** · botão ícone "···" **28px** · avatar de header **34px** · textarea **76px**
- Barras de progresso: **5px** (plano — fora de escopo), **9px** (ranking), **10px** (categoria) — todas `border-radius: 99px`

### Sombras

Nenhuma. A hierarquia visual vem só de borda + fundo (`surface` `#0D0D10` sobre `bg` `#09090B`), nunca `box-shadow`.

## Biblioteca de componentes

**shadcn/ui + Tailwind CSS.** Componentes base como ponto de partida — `Table`/lista densa, `Sheet` (drawer lateral), `Select`, `Badge`, `Checkbox`, `Input`, `Textarea`, `Tabs` cobrem quase 1:1 o design. Não construir do zero o que o shadcn já resolve.

Os 10 componentes reutilizáveis do `.pen` (subtask "Componentes base do design system" revisa/cria estes no código):

| Componente `.pen` | Mapeamento shadcn/Tailwind                                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Primary Button    | `Button` variant `default` — retângulo raio 9px, padding `10px 16px`, bg `accent`, ícone lucide (slot) + label, hover `accent-hover` |
| Outline Button    | `Button` variant `outline` — borda `border-strong`, raio 8px, sem preenchimento, ícone opcional                                      |
| Input Field       | `Input` + `Label` acima (12.5px/500, `text-secondary`)                                                                               |
| Updated Badge     | `Badge` custom — bg `accent-bg`, texto `accent`                                                                                      |
| Warning Badge     | `Badge` custom — bg `warn-bg`, texto `warn`                                                                                          |
| Danger Badge      | `Badge` custom — bg `danger-bg`, texto `danger`                                                                                      |
| Active Tab        | pílula `rounded-full`, bg `chip-alt`, borda `border-strong`, texto `text`                                                            |
| Inactive Tab      | pílula `rounded-full`, transparente, texto `text-faint`                                                                              |
| Metric Card       | card `surface`/`border`/raio 11px, label `text-faint` + valor 28px/700                                                               |
| Profile Dropdown  | `DropdownMenu`/painel próprio (ver seção "Profile Dropdown" abaixo)                                                                  |

## Botões — padrão único

Corrige a versão anterior deste documento, que descrevia duas famílias visuais (pílula de criação vs retângulo de confirmação) com o "+" como texto literal. Lendo o `.pen`, criação e confirmação usam **o mesmo componente** (Primary Button), só trocando o ícone do slot:

- **Primary Button** (usado tanto pra criar quanto pra confirmar/salvar/associar): retângulo raio **9px**, bg `accent`/teal, texto `accent-ink`, ícone lucide 14–15px no slot esquerdo + label, 12.5–13px/600, `padding: 10px 16px`, hover `accent-hover`. Ícone `Plus` quando a ação cria algo (ex: "Criar projeto", "Criar categoria"); ícone `Check` quando confirma/salva (ex: "entrar", "Salvar biblioteca", "Associar"). Rótulo em minúsculas na tela de login ("entrar"), capitalizado nos drawers ("Salvar biblioteca") — segue o `.pen` tela a tela, não uma regra única.
- **Outline Button** (ex: "Cancelar", "Gerenciar", "Remover"): sem preenchimento, borda `border-strong` (`#26262B`), texto `text-secondary`, raio 8px, hover `bg-chip`. Sem ícone na maioria dos usos reais (o componente reutilizável tem um slot de ícone `X`, mas os drawers desligam esse ícone — `enabled: false` — deixando só o texto); manter sem ícone salvo quando uma tela específica desenhar um.
- **Ícone isolado** ("···" de menu de linha): quadrado **28×28**, borda `border-strong`, raio 7px, glifo "···" em `text-fainter`, centralizado.
- **Pílulas de filtro/tab**: `rounded-full`, sem ícone (exceto tabs, que levam ícone + label) — ver `Active Tab`/`Inactive Tab` acima.

## Padrões por tipo de elemento

### Listas densas

- Linhas com borda inferior `border-row` (`#141417`) — **nunca** cards arredondados com sombra para itens de lista
- Última linha da lista não tem borda inferior
- Layout por linha: texto à esquerda, informação secundária alinhada à direita (contagem, data, versão)
- Linha inteira é clicável (não só um botão dentro dela); hover `surface-raised` (`#101014`)

### Tabelas

- Larguras de coluna fixas (ver "Espaçamento" acima), não fluidas
- Cabeçalho 12.5px/500 `text-faint`, `border-bottom` `border-soft`, checkbox 15×15 (borda `checkbox-border`, raio 4px)
- Nome 13.5px/500 + sub-linha mono 11.5px `text-fainter` (ex: nome do pacote, slug)
- Categoria como chip neutro (`chip`, borda `border-strong`, raio 6px, `text-muted`)
- Status como badge colorido — ver tabela de badges abaixo
- Linha inteira clicável; link externo usa prefixo literal `↗` na cor `accent`, não ícone

### Busca, filtros e paginação de listas

Padrão da aba Bibliotecas do projeto (Sprint 5) e, em seguida, da seção "Bibliotecas" da Home — telas `Project Libraries Screen`, `Project Libraries Filtered Empty Screen` e `Dashboard Screen` do `.pen`.

- **Barra acima da tabela** (gap 10): busca em pílula 200×34 (`surface`, borda `border-strong`, ícone `Search` em `text-fainter`, placeholder "buscar bibliotecas"/"buscar no catálogo") + filtros em pílula 34px (`components/project-libraries-toolbar.tsx`): ícone opcional + rótulo 13px `text-muted` + `ChevronDown` 13px, abrindo um `DropdownMenu` de escolha única (`DropdownMenuRadioItem`, check `accent` à esquerda do ativo, primeira opção "Todas as ..."). Pílula **ativa**: fundo `chip-alt`, borda `checkbox-border`, texto `text`, rótulo com o valor ("Categoria: ORM", "Sem versão"). Com algum filtro ativo aparece o link "× Limpar filtros" (13px `text-faint`) no fim da barra.
- **Rodapé da tabela** (`components/list-pagination.tsx`, genérico): `padding 14px 18px`, borda superior `border-row`, 12.5px `text-faint` — "Mostrando X–Y de Z <itens>" à esquerda; "Página N de M" + botões 28×28 (raio 7, `surface`, borda `border-strong`, ícones `ChevronsLeft`/`ChevronLeft`/`ChevronRight`/`ChevronsRight` 14px) à direita, desabilitados (opacidade 40%) nas bordas. Sem seletor de itens por página: página fixa de **10**.
- **Estado vazio de filtro** (dentro do card da tabela, sem cabeçalho nem rodapé): `SearchX` 22px `text-fainter`, "Nenhuma biblioteca com esses filtros." (13.5px/500 `text-secondary`), "N bibliotecas no projeto — ajuste a busca ou limpe os filtros." (12.5px `text-faint`) e Outline Button "Limpar filtros". Diferente do vazio "Nenhuma biblioteca associada a este projeto ainda." (sem barra nem rodapé).
- Estado na URL (`?q=&category=&version=&page=`); filtrar volta pra página 1.

**Na Home** (servidor): barra com busca "buscar no catálogo" (debounce de 300ms — o campo é estado local e só a URL/requisição esperam) + pílulas Categoria (`Tag`), Uso (sem ícone, rótulo do valor quando ativa: "Usadas nos meus projetos"/"Não usadas"), Status (sem ícone, "Status: Desatualizadas") e Tag (`Hash`); categoria de projeto aparece como "Nome · Projeto" no filtro. Peças compartilhadas em `components/filter-pills.tsx` (`SearchPill`, `FilterPill`, `ClearFiltersButton`), usadas pelas duas barras. Estado vazio da Home com filtro: "Nenhuma biblioteca com esses filtros." + "Ajuste a busca ou limpe os filtros." (sem total — a busca é no servidor).

**Cards de resumo por status** (Home, acima da barra, `components/library-status-summary.tsx`, telas `Dashboard Screen` e `Dashboard Screen — Status selecionado` do `.pen`): três colunas iguais, gap 10 — Atualizadas, Desatualizadas, Depreciadas. Card `surface`, borda `border`, raio 11, padding 12, gap 4; rótulo 12.5px `text-faint` + contagem 20px/700 `text` (mais compacto que o Metric Card de 28px). São botões (`aria-pressed`): hover com borda `checkbox-border`; **ativo** com fundo `chip-alt` e borda `checkbox-border`, como a pílula ativa; zerado fica desabilitado (opacidade 50%), a não ser que seja o ativo. Somem quando nenhuma biblioteca tem status.

**Chips de categoria efetiva** (coluna Categoria da Home, `components/effective-category-chips.tsx`, tela `Dashboard Screen` do `.pen`): chip neutro (`chip`, borda `border-strong`, raio 6, 12px `text-muted`); até **2** chips + um chip "+N" em `text-faint`; cada chip (e o "+N") com **tooltip** (`components/ui/tooltip.tsx`, Radix: fundo `chip-alt`, borda `checkbox-border`, raio 7, 12px `text-secondary`) "Categoria — projeto A, projeto B". Sem uso nos projetos do usuário: um chip com a categoria global (ou "Sem categoria"), sem tooltip. A linha continua inteira clicável.

### Badges de status — paleta fixa

| Status        | Fundo                 | Texto              |
| ------------- | --------------------- | ------------------ |
| atualizada    | `accent-bg` `#0B302A` | `accent` `#2DE3BE` |
| desatualizada | `warn-bg` `#33270B`   | `warn` `#F5C451`   |
| depreciada    | `danger-bg` `#341617` | `danger` `#F2777A` |

`padding: 3px 9px`, raio 6px, 10.5px/700, `letter-spacing: .05em`, UPPERCASE. Desde a Sprint 6 o status é **real** (calculado pela API), num componente único `components/library-status-badge.tsx` (`LibraryStatusBadge`) usado na coluna Status da Home e da aba Bibliotecas do projeto (telas `Dashboard Screen` e `Project Libraries Screen` do `.pen`):

- **Sem dado** (sem vínculo npm, nunca verificada, sem versão ou versão não interpretável): "—" 13px `text-fainter`, sem badge e sem tooltip.
- **Com status**: o badge ganha **tooltip** (mesmo `components/ui/tooltip.tsx` dos chips de categoria, foco por teclado via `tabIndex=0`). Na aba do projeto: "usada ^1.0.1 · mais recente 1.88.0" — a versão usada fica visível porque o status só compara majors (depreciada: "Pacote depreciado — usada X · mais recente Y"; sem versão no projeto, só "mais recente Y"). Na Home, com o **pior** status entre os projetos do usuário: "Desatualizada em A (^3.4.1), B (^3.3.0) — mais recente X" / "Atualizada nos seus projetos — mais recente X" / "Pacote depreciado · atrás em A (^1.0.0)". Textos centralizados em `lib/library-status.ts`.

**"Verificar versões"** (aba Bibliotecas do projeto, tela `Project Libraries Screen — Verificação` do `.pen`): Outline Button com `RefreshCw` ao lado de "Importar bibliotecas", só quando o projeto tem bibliotecas; "verificando..." e desabilitado durante a chamada. Resultado numa linha `role="status"` acima da tabela, 12.5px: `CircleCheck` `accent` + resumo em `text-faint` ("12 bibliotecas verificadas agora"; sem nenhuma vinculada: "Nenhuma biblioteca vinculada a um pacote neste projeto.") e, se houver, "·" + `TriangleAlert` + falhas em `warn` ("1 falhou: left-pad (pacote não encontrado)"). Erro da chamada inteira: linha `role="alert"` em `destructive`.

### Badges de categoria

Categoria já é modelada como por-projeto no schema (`categories.project_id` nulável — ver `docs/DECISIONS.md`, 2026-09-02), então a divergência sinalizada na versão anterior deste documento **já está resolvida**, não é mais uma pendência de modelo.

Paleta por categoria (mantém a tabela já validada antes, funciona em fundo escuro):

| Categoria     | Fundo     | Texto     |
| ------------- | --------- | --------- |
| frontend / ui | `#E6F1FB` | `#0C447C` |
| backend       | `#E1F5EE` | `#085041` |
| orm           | `#EEEDFE` | `#3C3489` |
| validação     | `#FAECE7` | `#712B13` |
| auth          | `#FAEEDA` | `#633806` |

### Cards de estatística (métricas)

- Grid `repeat(4,1fr)` gap 18px (dashboard de métricas, fora de escopo) ou `1fr 340px`/2 cards (sidebar do dashboard de projetos)
- Fundo `surface` (`#0D0D10`), borda `border` (`#1E1E22`), raio 11px, padding 18px
- Label 12.5px `text-faint` acima do número
- Número 28px/700, cor `text` (ou `warn`/`danger` quando o valor em si é um alerta)

### Formulários

- Label acima do campo — 12.5px/500, cor `text-secondary` (drawer) ou sem label visível, só `placeholder` (login)
- Campo: altura 40px (login 44px), bg `surface-input` (`#0E0E11`), borda `border-strong` (`#26262B`), raio 8px (login 9px), 13.5px, `outline: none`
- Campos relacionados lado a lado em grid 2 colunas (ex: nome/versão); campos sem par ocupam a linha inteira
- Textarea: mesmo tratamento, altura 76px, `resize: none`, placeholder explicando o que escrever
- Botão de confirmação: ver "Botões" acima

### Campo de busca com resultados em dropdown

Input de busca com a lupa **dentro** do campo (ícone `Search` 14px `text-faint`, `pl-9`) — o `.pen` original desenhava um botão de lupa 40×40 ao lado, descartado na implementação (Sprint 6): com debounce a busca já roda sozinha, e a busca no catálogo (Sprint 5) já usava a lupa interna. Resultados numa lista densa logo abaixo (mesmo estilo de "Listas densas", borda `border`, raio 8px), "buscando..." enquanto espera, item selecionado com fundo `surface-raised` + ✓; cada linha clicável (e ↓/↑/Enter pelo teclado) preenche o formulário abaixo. Implementado em `components/npm-package-search.tsx` (busca no npm do drawer "Criar biblioteca", ver abaixo) e na busca no catálogo do modo projeto. PyPI não tem busca (só consulta por nome exato).

### Tags como pills + input

Pills neutras (`chip`, borda `border-strong`, raio 999px, 12px, com "×" pra remover) seguidas de uma pill tracejada "+ tag" (`border: 1px dashed checkbox-border`) que revela um input. Já implementado (Sprint 3).

### Blocos de código / comandos

- Fundo `surface-input` (`#0E0E11`), borda `border` (`#1E1E22`), raio 8px
- Mono (`Geist Mono`), 12.5px
- Usado no `.pen` pra comando de instalação e snippet de configuração — implementado na Sprint 6 como `components/code-block.tsx` (`CodeBlock`): `<pre>` mono 12.5px, `line-height` 1.6, `text-muted` (`text-text-muted`, `#A1A1A9`), padding `11px 13px`, guardado como veio (indentação e quebras de linha preservadas; linha longa rola na horizontal, não quebra). Altura máxima **280px** (~15 linhas) com rolagem interna
- Copiar opcional (prop `copyLabel`, que vira o `aria-label`), ícone `Copy` 13px. **Várias linhas**: faixa acima do código com borda inferior `border`, "N linhas" 11.5px `text-faint` à esquerda e ícone + "Copiar" 12px `text-dim` à direita, e o código usa a largura toda. **Uma linha**: só o ícone `text-fainter` ao lado, 24×24, raio 6. Hover `chip`/`text`. A faixa não está no `.pen`, que só desenha código curto com o ícone no canto (ver `docs/DECISIONS.md`)
- Copiado: troca por `Check` em `accent` e o rótulo vira "Copiado" por ~2s; falha da área de transferência: "Não foi possível copiar." 12px `danger` abaixo do bloco

### Notas e texto livre

Mesmo tratamento visual do bloco de código, mas fonte normal (não mono), 13px/1.65, cor `text-muted`. Já implementado (campo `notes` do schema).

### Gráficos

- Barra de ranking: trilha `flex:1` 9px `track-dark`, preenchimento `border-radius:99px` — 1º item em `accent`, 2º–4º em `accent-dim`, restante em `accent-dimmer`; número mono `text-faint` à direita (largura fixa 20px)
- Barra empilhada por categoria: 10px, raio 99px, `overflow:hidden`, fatias na ordem `accent` → `accent-dim` → `accent-dimmer` → `purple` → `warn` → `neutral-bar`; legenda com ponto 8px + nome (`text-dim`) + % (`text-secondary`)
- Sem fundo claro na área do gráfico — as barras já têm contraste suficiente sobre o fundo escuro padrão

## Telas — especificação e mapeamento de rotas

`screen`/`drawer` do `.pen` viram **rotas/estados reais do Next.js** aqui, e nomes de fixture (`slug`) viram o `id` (uuid) que a API já usa.

### Login — `/login` (já implementado)

Viewport inteira, flex centralizado, padding 40px, coluna **420px**, gap 26px, **sem** `Card`/borda visível ao redor:

1. Marca: quadrado 26×26, raio 7px, borda 1.5px `accent`, "D" — texto "devlib.dev" 15px/500. Gap 10px.
2. H1 "Seu catálogo de bibliotecas" — 26px/700/`-0.02em`.
3. Parágrafo `text-muted`: "O DevLib guarda toda biblioteca que você usa - versão, categoria, comando de instalação e a nota do porquê você escolheu ela. Um lugar só, por projeto." (`line-height 1.7`).
4. Dois campos **sem label visível** — só `placeholder` ("nome@empresa.com", "••••••••") — altura 44px, gap 12px.
5. Linha: "esqueci minha senha" (13px `text-faint`) à esquerda; Primary Button "entrar" (ícone `Check`) à direita.
6. Divisor 1px `border` (`#1C1C20`); "ainda não tem conta? **criar conta**" (link em `accent`).

Sem mudança pendente nesta subtask — já bate com o `.pen`.

### Cadastro — `/register`

"Create Account Screen" do `.pen`, em duas colunas:

1. **Painel de apresentação** (520px, 420px entre 1024px e 1280px, escondido abaixo de 1024px): bg `surface-subtle`, borda direita `border`, padding 56px. Marca no topo e, centralizados na altura, rótulo mono 11px `accent`, título 32px/700, parágrafo 15px e lista de recursos 13.5px com check de 12px num círculo de 18px `accent-bg`.
2. **Card do formulário** (até 520px, padding 22px, raio 11px, bg `surface`, borda `border`): H1 "Criar conta" 26px/700, descrição 13.5px `text-faint`, campos com label visível, "já tem conta? **entrar**" à esquerda e Primary Button "Criar conta" (ícone `Check`) à direita. Senha e confirmação lado a lado, empilhadas abaixo de 640px. Com o painel escondido, a marca aparece acima do card.

**Adaptação pro nosso escopo**: só e-mail, senha e confirmar senha. Nome, usuário, organização, função, stack, dados iniciais e termos ficam de fora, porque `POST /auth/register` não os aceita. No painel, saem o item da API no CI (Sprint 9) e o quadro de dados sugeridos, e "Alertas de versões" vira "Status de versões", porque não há alertas.

### Header público — landing e blog

`components/public-header.tsx`, a partir do "Presentation Header" do `.pen`; não substitui o `Header` de quem tem sessão. Padding `24px 48px` (20px nas laterais abaixo de 768px), sem borda inferior:

1. Marca (`components/brand.tsx`, a mesma do cadastro): quadrado 28×28, raio 7px, borda 1.5px `accent`, "D" + "devlib.dev" 15px/500. Link pra `/`.
2. Nav: 13px/500 `text-faint`, gap 22px, hover `text`. "Produto" (`/#produto`, cards de features) e "Bibliotecas" (`/#bibliotecas`, painel de exemplo do hero). Escondido abaixo de 768px, sem menu hambúrguer; em telas muito estreitas (320px), os botões descem pra segunda linha.
3. Outline Button "Entrar" (`/login`) e Primary Button "Criar conta" (ícone `Plus`, `/register`), gap 9px.

**Adaptação pro nosso escopo**: "Métricas" e "API" ficam de fora até as telas existirem; "Blog" entra com a tela `/blog`. O "Blog Header" do `.pen` põe "Entrar" no meio do nav; aqui ele é sempre o botão à direita, pra landing e blog usarem o mesmo header.

### Landing — `/` sem sessão

`components/landing-page.tsx`, a partir da "Presentation Screen" do `.pen`. `PublicHeader` + duas seções, laterais de 48px (20px abaixo de 768px):

1. **Hero**: texto à esquerda (até 770px) e painel de exemplo à direita (520px; 440px entre 1024px e 1280px), gap 54px. Selo em pílula mono 11px `accent` sobre `accent-bg`; H1 58px/700/`-0.035em` (46px abaixo de 1280px, 36px abaixo de 768px); descrição 16px/1.7; Primary Button "Começar agora" (ícone `Check`) e Outline Button "Já tenho conta". Abaixo de 1024px o painel desce pra baixo do texto.
2. **Painel de exemplo** (`#bibliotecas`): bg `surface`, borda `border-strong`, raio 16px; cabeçalho com rota e selo "EXEMPLO"; linhas em `surface-input`, raio 10px, com nome 13.5px/600, versão mono 11.5px e `LibraryStatusBadge`.
3. **Cards de features** (`#produto`): grid de 3 colunas, gap 18px (1 coluna abaixo de 1024px); card `surface`, raio 12px, padding 20px, ícone 17px `accent` numa caixa 34×34 `accent-bg`.

**Adaptação pro nosso escopo**: saem os números do hero (fictícios), "para times" (pós-MVP) e o selo "SYNC" (não há sincronização, vira "EXEMPLO"). O `zod` do painel é `4.1.0`, porque o app marcaria a versão 3 como desatualizada.

### App shell (header + tab bar) — layout compartilhado

**Header** `18px 40px`, sem borda inferior: marca 22×22 + "D" + badge `BETA` — "/" (`checkbox-border`) — quando dentro de um projeto, marca do projeto (avatar iniciais) + nome + `ChevronDown`; em uma área do app, como o painel, só o nome ("Administração", prop `sectionLabel`). Direita: Outline Button "Blog" (`/blog`, não está no `.pen`; pedido do usuário em 2026-12-31), nome + e-mail do usuário autenticado, avatar circular com a foto ou as iniciais, `ChevronDown` (abre o Profile Dropdown).

**Avatar do usuário**: sempre `components/user-avatar.tsx` (`UserAvatar`), nunca iniciais montadas à mão — foto recortada em círculo ou, sem foto ou com falha ao carregar, iniciais `text-dim` 600 sobre `track`; anel `checkbox-border`. Tamanho pelo `className`: header 34px, dropdown 38px, `/profile` 104px, rodapé do card de projeto 18px. `alt` só quando o nome não está escrito ao lado.

> **Fora de escopo**: grupo de organização (avatar roxo + nome + badge PRO) entre a marca e o breadcrumb do projeto — depende de multiusuário/billing, pós-MVP. Não implementar.

**Tab bar** (só dentro de um projeto): `padding: 0 40px`, `border-bottom: 1px solid border-faint`. Tabs: pílula `padding: 8px 14px`, ícone 15px + label 13.5px/500. Ativa: bg `chip-alt`, borda `border-strong`, texto `text`. Inativa: transparente, `text-faint`.

- **Bibliotecas** (`Menu`) — tabela de bibliotecas do projeto, Sprint 3 (já implementado)
- **Categorias** (`Tag`) — Sprint 4, ver seção própria abaixo
- **Métricas** (`LayoutDashboard`) — Sprint 8 do `BACKLOG.md`, fora de escopo agora
- **Developers** (`Code`) — Sprint 9 do `BACKLOG.md`, fora de escopo agora

O painel `/admin` usa as mesmas pílulas (`components/admin-tabs.tsx`).

### Painel `/admin` (Sprint 7)

Telas do `.pen`: `Admin Articles Screen`, `Admin Articles Empty Screen`, `Admin Article Editor Screen` (mais `Preview` e `Published`) e `Admin Users Screen`. Implementada até agora: a lista.

- **Lista de artigos**: padding `32px 40px 60px`, gap 18; título 21px/700; busca + pílula Status; tabela sem checkbox (não há ação em lote), slug em mono 11.5px `text-fainter` sob o título, categoria em chip neutro, data "hoje" ou "12 set 2026" (`formatArticleDate`), autor pelo nome ou, sem nome, pelo e-mail.
- **Status do artigo**: `Badge` `updated` (publicado) e `neutral` (rascunho: `chip`, borda `border-strong`, `text-muted`).
- **Sem artigos**: card com `FilePenLine`, sem busca nem tabela. **Filtro sem resultado**: mesmo formato da Home, com "Limpar filtros".
- **Ainda fora**: "Novo artigo", link no título e menu "···" entram com o editor; a aba "Usuários", com a tela dela.

### Dashboard de projetos (Home) — `/` (Sprint 3, restilo no Sprint 4)

Grid `1fr 340px` gap 48px, padding `34px 40px 60px`.

**Coluna principal**:

- "Projetos" (h2) + Primary Button "Criar projeto" (ícone `Plus`) — abre o drawer "Criar projeto" (ver abaixo), não mais `/projects/new`.
- Grid 2×2 de cards (hover `border-color: checkbox-border`), corpo com nome 16px/600 + botão "···" 28×28, meta `text-faint` 13px ("N bibliotecas · lib1 · lib2 · lib3"); rodapé `surface-subtle` com avatar + "**quem** fez o quê **quando**" — fora de escopo (depende de tabela de atividade/multiusuário que não existe).
- Seção "Bibliotecas" (Sprint 3, seção existente) — o `.pen` mostra uma versão bem mais rica (cards de resumo Atualizadas/Desatualizadas/Depreciadas, filtros rápidos de status/categoria, coluna "Versão", footer "Mostrando X de Y" + "Abrir lista completa") do que a implementação atual. **Decisão já registrada** (`docs/DECISIONS.md`, 2026-09-09): manter o recorte atual (tabela simples com Biblioteca/Categoria/Status fixo/Usada em) até que staleness de versão (Sprint 6) e os itens de resumo/filtro virem itens de backlog próprios — não expandir esta seção como efeito colateral desta subtask de documentação. **Atualização (Sprint 5, 2026-11-11)**: o `.pen` da seção agora troca os filtros rápidos de status pela barra de busca + filtros Categoria/Uso/Tag e o rodapé "Mostrando X–Y de Z" paginado (ver "Busca, filtros e paginação de listas" acima) — implementação nas subtasks "API: `GET /libraries/catalog`" e "Web: seção "Bibliotecas" da Home usa `GET /libraries/catalog`"; os cards de resumo por status e o filtro "Status" entraram na Sprint 6 (2026-12-27); a coluna "Versão" e o subtítulo da seção seguem fora.
- "Atividade de bibliotecas" (feed abaixo da seção Bibliotecas) — fora de escopo, mesma razão (sem tabela de atividade no schema).

**Coluna direita ("rail")**: "Atividade recente" + card "Plano" — **fora de escopo**, sem tabela de `activity` nem billing no MVP.

### Drawer "Criar projeto" → substitui `/projects/new` (Sprint 4)

Painel 432px, título "Criar projeto" + descrição "Cada projeto tem seu próprio catálogo de bibliotecas e versões.". Campos do `.pen`: "Nome do projeto", "Stack principal" (texto livre tipo "next · fastify · drizzle"), "Quem pode ver" (checkboxes de membros com avatar).

**Adaptação pro nosso escopo**: só **Nome** e **Descrição** (campos reais de `projects` no schema — `description` não existe no `.pen` mas já é usado pelo formulário atual e continua fazendo sentido manter). "Stack principal" fica de fora (não existe no schema, seria dado fictício); "Quem pode ver" fica de fora (multiusuário é pós-MVP). Ações: Outline Button "Cancelar" + Primary Button "Salvar" (ícone `Check`).

### Drawer "Adicionar biblioteca" → substitui `/libraries/new` (Sprint 4)

Painel 432px, título "Adicionar biblioteca" + descrição "Busque no npm ou pypi e o DevLib preenche versão, ecossistema e link da documentação.". Campos completos do `.pen`: busca de pacote (npm/pypi) com dropdown de resultados, Nome, Versão, Ecossistema (select), Categoria (select), Documentação (URL), Instalação (comando, bloco mono), Configuração básica (snippet, bloco mono), Links de documentação (pills "↗ documentação oficial" / "↗ repositório"), Tags, Notas, "Associar ao projeto" (select).

**Adaptação pro nosso escopo**: `libraries` no schema só tem `name`, `categoryId` e `notes` — nenhum campo de versão/ecossistema/docs/instalação/config existe ainda (isso é o provider npm/PyPI do **Sprint 6**). Manter só os campos já implementados (Sprint 3): **Nome**, **Categoria** (via `GET /categories`), **Tags** (input on-the-fly), **Notas** — só migrando o container de página pra `Sheet`. Busca de pacote, versão, ecossistema, documentação, instalação, config e links ficam de fora até o Sprint 6. "Associar ao projeto" já é implícito (a biblioteca nasce a partir da tela de um projeto).

**Busca no catálogo dentro de um projeto (Sprint 5, `Drawer Add Library To Project Screen`)**: resultados vêm do servidor (`GET /libraries/catalog?q=`, debounce de 300ms, "buscando..." na área de resultados enquanto espera). Até 8 linhas; com mais, uma linha final "+N resultados — refine a busca" (12px `text-faint`, borda superior `border-faint`). Biblioteca **já associada ao projeto** aparece na lista (nenhum resultado some) com opacidade 50%, o rótulo "já neste projeto" (11.5px `text-faint`) ao lado do nome, sem hover nem seleção (`aria-disabled`, fora da navegação por teclado). Dica fixa: "Bibliotecas que já estão neste projeto aparecem marcadas e não podem ser associadas de novo."

**Busca no npm (Sprint 6, `Drawer Create Library Screen — Busca npm`)**: bloco "Buscar no npm" no topo do formulário de criação — no modo Home logo abaixo do cabeçalho; no modo projeto logo depois do separador "ou crie uma nova" (a busca no catálogo continua acima dele). Componente `components/npm-package-search.tsx`: só consulta com **2+ caracteres**, debounce de 300ms, até 8 linhas — nome (13px; escolhido em `font-medium text-foreground` + ✓, os outros `text-muted`) e versão mais recente à direita (`v0.44.2`, mono 12px `text-fainter`), com a descrição numa segunda linha truncada (12px `text-faint`; omitida quando o pacote não tem). Estados: "buscando...", "Nenhum pacote encontrado no npm.", e npm fora em `text-destructive` ("Não foi possível consultar o npm agora…" — a criação manual continua). Pacote escolhido: faixa "🔗 Será vinculada ao npm: `pacote` ×" (`surface-raised`, borda `border-faint`, raio 8px; nome em mono) abaixo dos resultados — o "×" desfaz só o vínculo, mantendo os campos preenchidos. Texto de ajuda fixo abaixo (12px `text-muted`). Escolher preenche o **Nome** com o nome do pacote e sugere a descrição em **Notas** só se elas estiverem vazias; a versão do projeto (modo projeto) não é preenchida.

**Configuração (Sprint 6, `Drawer Create Library Screen — Configuração recolhida` / `— Configuração aberta`)**: seção "Configuração" depois de Notas, nos dois modos (no modo projeto faz parte do formulário "ou crie uma nova"; "Associar" uma biblioteca existente não usa). **Recolhida** enquanto não há arquivo: pílula tracejada "+ Configuração" (mesmo estilo do "+ tag") + dica "Opcional: arquivos de configuração (ex: drizzle.config.ts), salvos junto com a biblioteca." em `text-faint` 12px. Clicar abre já com um arquivo vazio; a lista é a mesma do modo edição (`components/library-snippets-fields.tsx`, ver "Modo edição"), com a dica "Um arquivo por bloco, até 10. Remover o último recolhe a seção.". Avisos de falha depois da criação (vínculo npm, arquivos) saem um por linha no mesmo bloco `role="alert"` em `danger` 12px.

### Drawer "Detalhe da biblioteca" → substitui `/libraries/[id]` (Sprint 4)

Painel 432px: nome + chip de categoria + chip de ecossistema + versão (mono, alinhado à direita) no topo; links "↗ documentação"/"↗ repositório"; bloco "Instalação" (comando mono); "Notas" (texto livre); "Usada em" (lista de projetos, cada um com a versão usada — um deles pode aparecer com sufixo `↑` em `warn` quando a versão diverge da mais recente — e, à direita da versão, um botão-ícone `x` de remover: lucide 14px em `text-fainter`, área 24×24 sem borda, raio 6, hover `danger`; acrescentado ao `.pen` no Sprint 5, com o padding da linha passando a `6px 8px 6px 12px` pra manter a altura); "Associar a um projeto" (select de projeto ocupando a largura + `Input Field` de versão com 132px, sem label, placeholder "versão (opcional)"); rodapé numa única linha alinhada à direita, gap 9: Primary Button "Associar" (ícone desligado) + Outline Button "Editar" + Outline Button "Fechar". O campo de versão foi acrescentado ao `.pen` no Sprint 5 — a versão original desenhava só select + botão numa linha, sem onde informar a versão que a API aceita.

**Adaptação pro nosso escopo**: versão mais recente, links de docs/repositório e o vínculo com o npm entraram na Sprint 6 dentro do bloco "Pacote npm" (seção abaixo); chip de ecossistema e "Instalação" ainda não (instalação é a subtask de snippets). Manter: **Nome**, **chip de categoria**, **Notas**, **"Usada em"** (via `GET /libraries/:id/projects`, já implementado). "Associar a um projeto" entrou no **Sprint 5** conforme o layout acima; o select mostra só os projetos do usuário que ainda não usam a biblioteca, com estados vazios em texto (`text-muted-foreground`) quando não há projeto disponível. O `x` de "Usada em" confirma via `AlertDialog` antes de remover (mesmo padrão da exclusão de categoria). O "Associar" do rodapé só aparece quando há projeto disponível no select; "Editar" leva pra `/libraries/[id]/edit`.

### Aba Categorias do projeto — `Sheet`/tela dentro da tab bar (Sprint 4)

Header: "Categorias" (h2) + Primary Button "Criar categoria" (ícone `Plus`) + campo de busca (pílula 220px, ícone `Search`, placeholder "buscar categorias").

Tabela: checkbox 26px · Categoria (nome 13.5px/500 + sub-linha mono do "Slug") · Bibliotecas (contagem, 200px) · "···" 40px. Footer: "Mostrando X de Y categorias" + seletor "Itens por página" — paginação, a API atual não pagina.

**Adaptação pro nosso escopo**: `categories` não tem campo `slug` no schema — mostrar só o nome, sem sub-linha mono. Paginação do footer fica de fora (API retorna a lista inteira); manter só a contagem "Mostrando N categorias".

### Bloco "Pacote npm" do drawer "Detalhe da biblioteca" (Sprint 6)

Desenhado no `.pen` na "Drawer Library Detail Screen" (com vínculo) e em três variantes: "— Pacote depreciado", "— Sem vínculo npm" e "— Nunca verificado". Substitui a versão solta no topo do drawer e os links avulsos — tudo do pacote fica no bloco, logo abaixo do título (antes de "Instalação"/"Notas"). Título de seção "Pacote npm" (12.5px/500 `text-secondary`) + caixa `surface-input`, borda `border`, raio 8:
- **Com vínculo** — corpo `11px 13px`, gap 9: linha 1 = nome do pacote mono 13px `text` à esquerda, "mais recente" 11.5px `text-faint` + versão mono 13px `text` à direita ("—" em `text-fainter` quando nunca verificada); aviso de **depreciada** = faixa `danger-bg` raio 7 (`9px 11px`) com o `Danger Badge` sem fundo próprio + mensagem do npm 12px `danger`; linha 3 = "licença" 12px `text-faint` + valor `text-muted`, "↗ documentação"/"↗ repositório" 12.5px `accent` (linha omitida sem nenhum dos três). Rodapé com borda superior `border-faint`, padding `6px 8px 6px 13px`: "verificado <tempo relativo>" (mesmo formato do `ProjectCard`: "hoje", "3 dias atrás") ou "ainda não verificado", 12px `text-faint`, e Outline Button pequeno "Verificar agora" (ícone `RefreshCw` 13px, 12px, `5px 10px`; "verificando..." enquanto roda). Erro da verificação em `danger` 12px abaixo do rodapé.
- **Sem vínculo** — caixa com padding `11px 13px`, gap 10: texto "Não vinculada a um pacote — sem vínculo, sem versão mais recente nem status." 12px `text-faint`; linha com `Input Field` mono (pré-preenchido com o nome da biblioteca, só sugestão) ocupando a largura + Primary Button "Vincular ao npm" (ícone `Link2`); erro de validação/API em `danger` 12px abaixo. **Escolha do registry** (npm/PyPI; desenhada na "Drawer Library Detail Screen — Escolha do registry"): entre o texto e o campo, `radiogroup` em linha (gap 16) com os radios nativos da importação de bibliotecas (13px, `accent`), rótulo 12.5px `text-secondary`, npm por padrão; o botão vira "Vincular ao PyPI" e trocar de opção limpa o erro da tentativa anterior. O título da seção é "Pacote" sem vínculo, e "Pacote npm"/"Pacote PyPI" com vínculo. Nessa variante, o chip de ecossistema e "Instalação" não aparecem.

### Instalação e Configuração básica no drawer "Detalhe da biblioteca" (Sprint 6)

Desenhado no `.pen` na "Drawer Library Detail Screen — Snippets". Duas seções logo abaixo do bloco "Pacote npm" e antes de "Notas", com o mesmo título de seção (12.5px/500 `text-secondary`, gap 7) e o `CodeBlock` (ver "Blocos de código / comandos"):
- **Instalação** — só com vínculo: `pip install <pacote>` no PyPI (uma linha só, sem complementares); no npm, `npm i <pacote>` (nome do **pacote** vinculado, não o da biblioteca), com copiar ("Copiar comando de instalação"). Sem vínculo, a seção não aparece. **Com pacotes complementares** (Sprint 6, desenhado na "Drawer Library Detail Screen — Instalação com complementares"): a primeira linha vira `npm i <pacote> <complementares>` (na ordem da lista) e, se houver algum marcado como dev, um segundo `CodeBlock` logo abaixo (gap 6) com `npm i -D <complementares dev>` e copiar próprio ("Copiar comando de instalação (dev)"). Peers sugeridos **não** aparecem no detalhe — só no modo edição.
- **Configuração** — sempre visível (ex-"Configuração básica"; desde a task "Vários snippets por arquivo" desenhada na "Drawer Library Detail Screen — Snippets em abas", `components/library-snippets-view.tsx`): **um arquivo por aba**. Abas = `Tabs` em pílula na versão compacta: `px-2.5 py-1`, **mono 12px** normal, inativa com borda `border` e texto `text-faint`, ativa com `chip-alt` + `border-strong` + `text`; a fileira rola na horizontal quando não cabe. Abaixo, o `CodeBlock` do arquivo aberto, com copiar ("Copiar <título>"). Um arquivo só também vira aba (o título é a informação). Sem arquivos, "Nenhuma configuração." em `text-faint` 13px.

### Modo edição do drawer "Detalhe da biblioteca" (Sprint 5)

Substitui a página `/libraries/[id]/edit` (removida). "Editar" (Outline, no rodapé do detalhe) troca o conteúdo do **mesmo** painel de 432px — não abre página nem outro drawer: título "Editar biblioteca" + descrição "Edita <biblioteca> no catálogo: vale pra todos os projetos que usam a biblioteca."; campos no padrão de "Formulários": "Nome da biblioteca" (input), "Categoria no catálogo" (select, só globais), "Notas" (textarea 76px) com a dica em `text-faint` 12px "Ainda não dá pra remover a categoria nem apagar as notas — só trocar." (limite atual da API), "Configuração" (Sprint 6, desenhada na "Drawer Edit Library Screen — Arquivos de configuração": **lista de arquivos** — componente compartilhado com o drawer de criação, `components/library-snippets-fields.tsx`, schema em `lib/library-snippets-form.ts` — um cartão por arquivo — borda `border`, raio 8, padding 8, gap 6 — com input **mono** 12.5px de 32px pro nome (placeholder `drizzle.config.ts`) + botão-ícone `x` ("Remover arquivo N", `text-fainter`, hover `danger`) e textarea **mono** 12.5px/1.6 de 132px, redimensionável na vertical, sem corretor ortográfico; erro de cada campo em `danger` 12px logo abaixo dele; botão "+ Adicionar arquivo" (borda `border-strong`, raio 6, 12.5px `text-faint`, desabilitado com 10 arquivos) e a dica "Um arquivo por bloco, até 10. Código guardado como está — indentação e quebras de linha são mantidas." em `text-faint` 12px), "Pacotes complementares" (Sprint 6, desenhado na "Drawer Edit Library Screen — Pacotes complementares", `components/library-companion-packages-fields.tsx`; só com vínculo npm, entre Configuração e Tags: lista numa caixa só (borda `border`, raio 8), uma linha por pacote separada por `border-faint` (padding `5px 6px 5px 12px`): nome **mono** 12.5px ocupando a largura + pílula "dev" mono 11.5px (toggle `aria-pressed`: ligada com `chip-alt` + `border-strong` + `text`, desligada com borda `border` e `text-faint`) + botão-ícone `x` ("Remover <pacote>", `text-fainter`, hover `danger`); abaixo, a mesma busca do npm do drawer de criação (`NpmPackageSearch` com placeholder "adicionar pacote do npm", sem a dica nem a caixa "Será vinculada"; escolher adiciona no fim da lista e limpa a busca; resultados sem o pacote vinculado nem os já listados) — com 20 pacotes, a busca dá lugar a "Limite de 20 pacotes complementares."; linha "Peers:" (12px `text-faint`) com os peers sugeridos que ainda não estão na lista, cada um uma pílula tracejada (estilo do "+ tag") "+ <peer>" — opcional com o sufixo "opcional" em `text-fainter` — que adiciona com um clique (como produção); peers nunca verificados viram a dica "Verifique o pacote pra ver os peers sugeridos."; dica final em `text-faint` 12px "Instalados junto com <pacote>, na ordem da lista; \"dev\" vai pro npm i -D. Até 20."), "Tags" (`TagInput`, pills + "+ tag", grava na hora); rodapé Outline "Cancelar" (volta pro detalhe) + Primary "Salvar" (ícone `Check`, volta pro detalhe atualizado). Desenhado no `.pen` na Sprint 6 como "Drawer Edit Library Screen — Configuração básica" (antes estava pendente: o MCP do Pencil estava bloqueado na subtask da Sprint 5).

### Drawer "Editar projeto" (Sprint 5)

Substitui a página `/projects/[id]/edit` (removida). Irmão do drawer "Criar projeto": painel 432px, título "Editar projeto" + descrição "Nome e descrição de <projeto>."; campos "Nome do projeto" e "Descrição" (inputs, pré-preenchidos), dica em `text-faint` 12px "Ainda não dá pra apagar a descrição — só trocar." (limite atual da API); rodapé Outline "Cancelar" + Primary "Salvar" (ícone `Check`). Aberto pelo item "Editar" do "···" do `ProjectCard` (sem `preventDefault` no `onSelect`). **Ainda não desenhado no `.pen`** (MCP do Pencil bloqueado pelo limite do plano) — tela "Drawer Edit Project Screen" pendente, seguindo este texto.

### Drawer "Criar categoria" (Sprint 4)

Painel 432px, título "Criar categoria" + descrição "Categorias agrupam bibliotecas com o mesmo papel no projeto.". Campos do `.pen`: Nome, Slug.

**Adaptação pro nosso escopo**: só **Nome** — `categories` não tem `slug` no schema (nem é gerado a partir do nome hoje). Ações: Outline Button "Cancelar" + Primary Button "Salvar" (ícone `Check`).

### Drawer "Editar no projeto" (Sprint 5)

Tela `Drawer Edit Project Library Screen` do `.pen` (desenhada no Sprint 5, copiada do drawer "Criar categoria"): painel 432px, título "Editar no projeto" + descrição "<biblioteca> em <projeto> — categoria e versão valem só para este projeto."; campo **"Categoria neste projeto"** (select com chevron — opções: "Padrão da biblioteca (<categoria global>)", as categorias globais e as do projeto — e hint em `text-faint` 12px: "Lista o padrão da biblioteca, as categorias globais e as deste projeto. Não altera a biblioteca no catálogo."); campo **"Versão"** (input mono); ações Outline "Cancelar" + Primary "Salvar" (ícone `Check`). Aberto pelo "···" de cada linha da tabela da aba Bibliotecas do projeto (ícone isolado 28×28, mesmo padrão do "···" da aba Categorias), item "Editar no projeto" de um `DropdownMenu`. "Salvar" fica desabilitado enquanto nada mudou.

### Drawer "Importar bibliotecas" (Sprint 5, `requirements.txt` na Sprint 6)

Quatro telas no `.pen` (desenhadas no Sprint 5 a partir do `Drawer Add Library To Project Screen`): `Drawer Import Package Json File Screen`, `... Paste Screen`, `... Preview Screen` e `... Report Screen`; e quatro com o `requirements.txt` (Sprint 6): `Drawer Import Requirements File Screen`, `... Paste Screen`, `... Preview Screen` e `... Report Screen`. Painel 432px padrão, rodapé fixo embaixo (`SheetFooter`), aberto pelo Outline Button "Importar bibliotecas" (ícone `Upload`) ao lado de "Adicionar biblioteca" na aba Bibliotecas do projeto.

- **Entrada**: título "Importar bibliotecas" + descrição "Traga para <projeto> as dependências de um package.json ou requirements.txt — você confere cada uma antes de importar."; formato em `radiogroup` em linha (gap 16, mesmos radios da escolha do registry), `package.json` por padrão; abas em pílula (`components/ui/tabs.tsx` — Radix Tabs com o visual de Active/Inactive Tab: ativa `chip-alt` + borda `border-strong`, inativa `text-faint`) "Arquivo" (`Upload`) e "Colar texto" (`ClipboardPaste`). Arquivo: área de 168px (`surface-input`, borda `checkbox-border`, raio 8) "Arraste o <formato> ou clique para escolher" / ".json ou .txt — lido no navegador", que aceita clique e arrastar-e-soltar; o arquivo escolhido aparece numa linha abaixo (`FileCheck` em `accent`, nome mono, tamanho). Colar: textarea mono 12px, 260px de altura. Erro (parser, limite de 500, API) em `destructive` com `CircleAlert`, borda do textarea em `destructive`; sem erro, dica em `text-faint`. Ações: Outline "Cancelar" + Primary "Pré-visualizar" (`Eye`).
- **Prévia**: resumo numa faixa `surface` (contagens em negrito: novas `accent`, associar `text-secondary`, atualizar `warn`, sem mudança `text-faint`) e grupos `dependencies`/`devDependencies` (título mono 12.5px + "N selecionadas" + checkbox do grupo, com estado indeterminado) em lista densa com borda e raio 8. Linha: checkbox · nome 13px/500 (sub-linha mono 11.5px "era <versão>" em `text-fainter` quando atualiza) · versão mono 12px alinhada à direita (66px) · badge de ação 86px. **Badges de ação** (mesmo formato do badge de status, 10px/700 UPPERCASE): `NOVA` `accent-bg`/`accent`, `ASSOCIAR` `chip` + borda `border-strong`/`text-muted`, `ATUALIZAR` `warn-bg`/`warn`, `SEM MUDANÇA` só borda `border-soft`/`text-fainter`. Linha "sem mudança" fica com opacidade 55% e sem checkbox. Linha em conflito: sub-linha "versões diferentes — escolha uma" em `warn` e radios (versão mono + grupo de origem em `text-faint`) recuados sob o nome; aviso "Escolha a versão de N biblioteca(s) para importar." (`TriangleAlert`, `warn`) acima das ações. Ações: Outline "Voltar" + Primary "Importar N" (`Check`), desabilitado com conflito pendente ou nada marcado. A lista rola dentro do painel. **Nome diferente no catálogo**: sub-linha mono 11.5px "como <nome>" em `text-fainter`. **`requirements.txt`**: um grupo só, com o nome do arquivo; abaixo, dentro da mesma área que rola, "N linhas não serão importadas" (`TriangleAlert`, 12px `warn`) e uma lista com borda e raio 8: número da linha mono 11.5px `text-fainter` · texto mono 12px `text-muted` (cortado com reticências) com o motivo embaixo, 11.5px `text-faint`.
- **Relatório**: título "Importação concluída" com `CircleCheck` em `accent`; três cards (raio 9, `surface`, número 22px/700): novas no catálogo (`accent`), associadas, versões atualizadas (`warn`); linha "N já estavam no projeto com a mesma versão." em `text-faint` e, abaixo, "N linhas do requirements.txt não foram importadas." quando houver; lista do que mudou com badges `NOVA`/`ASSOCIADA`/`ATUALIZADA`. Ação única: Outline "Fechar".

### Profile Dropdown (Sprint 4)

Painel 360px, `surface-drawer`, raio 11px, padding 14px, gap 14px, abre a partir do avatar do header.

Seções completas do `.pen`: identidade (avatar + nome + e-mail) + badge PRO; divisor; "Conta" (Organização/Plano/Função/Último acesso); divisor; "Atalhos" (Editar perfil `UserPen`, Preferências `Settings`, Ajuda `LifeBuoy`); divisor; "Sair da conta" (`LogOut`, cor `warn`).

**Adaptação pro nosso escopo** (bate com o texto da subtask no `BACKLOG.md`: "nome/e-mail/avatar, ações 'Editar perfil' e 'Sair'"): identidade (avatar + nome + e-mail, sem badge PRO) + **Editar perfil** (leva a `/profile`) + **Administração** (`Shield`, leva a `/admin/articles`, só pra `author` e `admin`) + **Sair** (chama `POST /auth/logout` + `clearTokens()` + redireciona pra `/login` — resolve também o item de dívida técnica "Web: não existe fluxo de logout"). Seção "Conta" (organização/plano/função) fica de fora — multiusuário/billing pós-MVP. "Preferências" e "Ajuda" ficam de fora — sem tela/dado real por trás ainda.

### Tela de perfil — `/profile` (Sprint 4)

Header da página: "Atualizar perfil" + descrição. Grid: card de foto (360px, preview circular 104px + área de upload 260px + ações Carregar/Remover + resumo de conta Plano/Organização/Função) e coluna de formulários (Informações pessoais, Alterar senha, Preferências com 3 toggles).

**Adaptação pro nosso escopo**: card de foto com preview + upload real (`POST /users/me/photo`); resumo de conta (Plano/Organização/Função) fica de fora, mesma ressalva de multiusuário/billing. "Informações pessoais" cobre nome/e-mail (`PATCH /users/me`); "Alterar senha" cobre a troca de senha (mesma rota). Seção **"Preferências"** (resumo semanal, alertas de depreciação, compartilhar atividade) fica inteiramente de fora — já sinalizado no item do Sprint 4 do `BACKLOG.md`, sem dado real por trás.

### Demais telas (fora de escopo do Sprint 4)

Especificadas no `.pen`, mas não fazem parte deste sprint — consultar o `.pen` diretamente via Pencil quando a subtask correspondente for aberta, não implementar antecipadamente:

- **Métricas** (`Sprint 8`) e **Developers** (`Sprint 9`) — tabs desabilitadas por enquanto.
- **Public Blog** (`Sprint 7`) — página pública em `/blog`, já com botão no `Header` de quem tem sessão, com artigos vindos da API e escritos no painel `/admin` (tela do artigo ainda não desenhada no `.pen`). Ver `docs/DECISIONS.md`, "Landing em `/`..." e "Artigos do blog no banco...".

## Interações e comportamento

- Hover: botão primário → `accent-hover`; card de projeto → borda `checkbox-border`; linha de tabela → bg `surface-raised`; botão secundário → bg `chip`.
- Sem animação além de transições de hover padrão do Tailwind (`Sheet` do shadcn já tem transição própria de entrada/saída do drawer).
- Estados a implementar quando a tela real for construída (não desenhados no `.pen`): loading (skeleton), vazio, erro, toast de sucesso — decidir padrão na subtask que primeiro precisar disso, não adivinhar aqui.
