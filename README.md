# Gestão de Insumos — Cozinha Escolar

[![CI](https://github.com/MateusRodriguesReis/Gestao-de-Insumos/actions/workflows/ci.yml/badge.svg)](https://github.com/MateusRodriguesReis/Gestao-de-Insumos/actions/workflows/ci.yml)

Aplicação web full-stack para gestão de insumos de uma cozinha escolar. Organiza o ciclo completo de solicitação de compras, cotação com fornecedores, consolidação, recebimento e controle de estoque (lotes, validade e movimentações), com acesso por perfil.

> Projeto de portfólio com **dados fictícios**. Não representa uma instituição real.

---

## Demo

- **Local (1 comando):** `docker compose up --build` → http://localhost:8080
- **Deploy público (1 clique no Render):** [![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/MateusRodriguesReis/Gestao-de-Insumos) *(cria Postgres 16 + API + Web já com dados fictícios via `render.yaml`)*

### Credenciais da demonstração

| Perfil | E-mail | Senha |
|---|---|---|
| Admin | `admin@admin.com` | `admin123` |
| Direção | `direcao@escola.demo` | `demo123` |
| Coordenação | `coordenacao@escola.demo` | `demo123` |
| Docente | `ana@escola.demo` | `demo123` |
| Cozinha | `cozinha@escola.demo` | `demo123` |
| Fornecedor | `cota1@fornecedor.demo` | `demo123` |

> As senhas acima são apenas para o ambiente de demonstração. Em produção defina `SEED_DEMO=0` e configure `SECRET_KEY` e `SEED_ADMIN_PASSWORD` via variáveis de ambiente.

### Prints

| Login | Dashboard |
|---|---|
| ![Login](docs/screenshots/01-login.png) | ![Dashboard](docs/screenshots/02-dashboard.png) |

| Solicitações e consolidação | Estoque por lote |
|---|---|
| ![Solicitações](docs/screenshots/03-solicitacoes.png) | ![Estoque](docs/screenshots/04-estoque.png) |

| Portal do fornecedor |
|---|
| ![Portal do fornecedor](docs/screenshots/05-portal-fornecedor.png) |

---

## Como rodar em 1 comando

Pré-requisito: **Docker** com Compose v2.

```bash
docker compose up --build
```

Aguarde os healthchecks (`db` → `api` → `web`) e abra **http://localhost:8080**.
O banco é criado do zero, o schema é aplicado automaticamente e os dados fictícios são carregados (`SEED_DEMO=1`).

Para parar e apagar os dados: `docker compose down -v`.
Para subir sem dados demo: `SEED_DEMO=0 docker compose up --build`.

---

## Arquitetura

```mermaid
flowchart LR
  Browser["Navegador"] --> Web["web · React/Vite build + nginx<br/>proxy /api"]
  Web -->|"/api (mesma origem)"| Api["api · FastAPI + SQLAlchemy"]
  Api --> Db[("db · PostgreSQL 16")]
  Api -.->|"seed.py / seed_demo.py"| Db
```

- **web** (`frontend/Dockerfile`): build estático do React servido por nginx; faz proxy reverso de `/api` para a API (sem CORS em produção).
- **api** (`backend/Dockerfile`): FastAPI + SQLAlchemy 2, conexão via `DATABASE_URL`, criação de schema e seed idempotente no boot; expõe `/api/health`.
- **db**: `postgres:16-alpine` com volume persistente e healthcheck `pg_isready`.
- **Configuração 12-factor**: nenhuma credencial real no código — banco, JWT e CORS vêm de variáveis de ambiente (ver `.env.example`).

### Fluxo principal

```mermaid
flowchart TD
  A[Docente cria solicitação] --> B[Adiciona itens do catálogo]
  B --> C[Envia para análise]
  C --> D[Direção aprova]
  D --> E[Consolidação por período<br/>desconta estoque disponível]
  E --> F[Pedido de compra + envio a fornecedores]
  F --> G[Fornecedor responde cotação]
  G --> H[Recebimento e entradas no estoque]
```

---

## Stack

| Camada | Tecnologias |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, React Router, Axios |
| Backend | Python 3.12, FastAPI, SQLAlchemy 2.0, Pydantic, JWT (`python-jose`) + `bcrypt` |
| Banco | PostgreSQL 16 (`psycopg` 3) |
| Web server | nginx (proxy reverso + SPA) |
| Testes | pytest + FastAPI TestClient |
| CI | GitHub Actions |
| Deploy | Docker Compose / Render Blueprint (`render.yaml`) |

## Funcionalidades

- Autenticação JWT e controle de acesso por perfil (RBAC).
- Dashboard com indicadores operacionais.
- Cadastro de categorias, produtos, apresentações e unidades de medida.
- Períodos de solicitação com recorrência e filtro por categoria.
- Fluxo de solicitações (rascunho → envio/análise/aprovação), incluindo itens provisórios.
- Consolidação por período com desconto de estoque e envio unificado a fornecedores.
- Portal do fornecedor para resposta de cotações (disponibilidade e preço).
- Estoque por lote com validade e status; movimentações (entrada/saída/perda/ajuste).
- Notificações e relatórios/PDF.

## Perfis de acesso

| Perfil | Responsabilidade principal |
|---|---|
| `admin` | Administração do sistema |
| `direcao` | Gestão, aprovação, consolidação e compras |
| `coordenacao` | Operação pedagógica / consulta |
| `docente` | Solicitação de insumos |
| `cozinha` | Operação de estoque e recebimentos |
| `fornecedor` | Portal de cotações |

## Estrutura do projeto

```text
.
├── backend/
│   ├── app/
│   │   ├── api/            # Dependências de auth e rotas por domínio
│   │   ├── core/           # Configurações (env), segurança/JWT
│   │   ├── db/             # Engine/sessão SQLAlchemy e migrações legadas
│   │   ├── services/       # Regras de negócio reutilizáveis
│   │   ├── main.py         # Factory create_app() e registro de routers
│   │   ├── models.py       # Modelos ORM
│   │   └── schemas.py      # Contratos Pydantic
│   ├── tests/              # pytest (auth, solicitações, consolidação)
│   ├── Dockerfile / entrypoint.sh
│   ├── requirements.txt / requirements-dev.txt
│   ├── run.py              # Execução local (uvicorn)
│   ├── seed.py             # Admin inicial + categorias base
│   └── seed_demo.py        # Dados fictícios de demonstração
├── frontend/
│   ├── src/                # App React/TS
│   ├── Dockerfile / nginx.conf.template
│   └── package.json
├── docs/screenshots/       # Prints da aplicação
├── .github/workflows/ci.yml
├── docker-compose.yml      # db + api + web
├── render.yaml             # Blueprint de deploy público
└── .env.example            # Variáveis de ambiente do compose
```

## Variáveis de ambiente

| Variável | Onde | Descrição |
|---|---|---|
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | `db` | Credenciais do Postgres (compose) |
| `DATABASE_URL` | `api` | URL SQLAlchemy (aceita `postgresql://` ou `postgresql+psycopg://`) |
| `SECRET_KEY` | `api` | Chave de assinatura do JWT |
| `CORS_ORIGINS` | `api` | Origens extras separadas por vírgula |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | `api` | Admin criado no seed |
| `SEED_DEMO`, `SEED_DEMO_PASSWORD` | `api` | `1` carrega dados fictícios; senha dos perfis demo |
| `API_HOST` | `web` | Host da API para o proxy nginx (padrão `api`) |

## Testes e CI

```bash
cd backend
pip install -r requirements.txt -r requirements-dev.txt
pytest -q
```

Os 11 testes cobrem o fluxo crítico: **login** (sucesso, falha, `/me` protegido), **criação/edição de solicitações**, **envio e aprovação** (incluindo RBAC), **consolidação do período** e **envio a fornecedores**.

O GitHub Actions (`.github/workflows/ci.yml`) roda `pytest` e `npm run build` a cada push/PR — selo no topo deste README.

## Execução local sem Docker (desenvolvimento)

```bash
# Banco: PostgreSQL 16 (ou ajuste DATABASE_URL)
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt
cp .env.example .env
python seed.py && python seed_demo.py
python run.py                 # http://localhost:8000

# Outro terminal
cd frontend
npm ci && npm run dev         # http://localhost:5173 (proxy /api -> 8000)
```
