# DevLib

Catálogo pessoal de bibliotecas, frameworks e ferramentas usadas em projetos de desenvolvimento — rastreia qual versão de qual lib foi usada em qual projeto, com snippets de instalação/configuração e notas.

Para o que a aplicação já faz hoje, ver [`docs/APP.md`](./docs/APP.md). Para o plano de sprints, ver [`BACKLOG.md`](./BACKLOG.md). Para como o Claude Code deve trabalhar neste repo, ver [`CLAUDE.md`](./CLAUDE.md).

## Stack

- **Monorepo**: Turborepo + npm workspaces
- **Frontend** (`apps/web`): Next.js
- **Backend** (`apps/api`): Node.js + Fastify (API REST desacoplada)
- **ORM**: Drizzle ORM
- **Banco**: PostgreSQL
- **Testes**: Vitest, specs co-localizadas
- **CI**: GitHub Actions (valida cada PR)
- **Deploy**: adiado até a finalização do projeto — tudo roda localmente por enquanto (ver `docs/DECISIONS.md`)

## Rodando localmente

Pré-requisitos: Docker e Docker Compose. (Node 20 + npm são úteis localmente também, para lint, testes e type-check no editor, mas não obrigatórios para rodar a aplicação.)

```bash
# copiar as variáveis de ambiente e trocar JWT_SECRET e JWT_REFRESH_SECRET
# por valores aleatórios (um `openssl rand -hex 48` para cada)
cp .env.example .env

# subir banco, api e web juntos
docker compose up -d --build

# criar as tabelas e inserir as categorias predefinidas
docker compose exec api npm run db:migrate -w @devlib/db
docker compose exec api npm run db:seed -w @devlib/db
```

- Web: http://localhost:3000
- API: http://localhost:3333
- Postgres: localhost:5432

O banco começa sem usuários: crie a conta pela tela de cadastro. Rode o `db:migrate` de novo sempre que uma atualização trouxer migration nova; os dois comandos podem ser repetidos sem duplicar nada.

No dia a dia:

```bash
docker compose up -d      # subir (com --build se as dependências mudaram)
docker compose logs -f    # acompanhar logs
docker compose stop       # parar, mantendo os dados
```

### Problemas comuns

- **`permission denied while trying to connect to the docker API`** (Linux): seu usuário não está no grupo `docker`. Rode `sudo usermod -aG docker $USER` e reinicie o computador; só sair da sessão e entrar de novo pode não bastar. Esse grupo equivale, na prática, a acesso root na máquina.

## Comandos úteis

Rodam fora do Docker, com Node 20 (`nvm install`, que lê o `.nvmrc`) e depois de um `npm ci`:

```bash
npx turbo run lint                    # lint em tudo
npx turbo run build --filter=api      # build só do backend
npx turbo run test --filter=web...    # testes só do que afeta o frontend
npm run test:integration -w api       # integração da API (precisa do Postgres de pé)
```

## Contribuindo

Ver [`CONTRIBUTING.md`](./CONTRIBUTING.md) para o fluxo de branches e o checklist de aprovação de PR.
