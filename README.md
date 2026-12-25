# Gestão de Insumos — Cozinha Escolar

Aplicação web full-stack para gestão de insumos de uma cozinha escolar: solicitações de compra, cotações com fornecedores, controle de estoque, movimentações e relatórios. Projeto de portfólio (dados fictícios).

## Destaques

- **Fluxo completo de compras**: período de solicitação → preenchimento pelos solicitantes → envio para fornecedores → cotação de preços/disponibilidade → consolidação.
- **Controle de estoque** com lotes, validade, baixas e histórico de movimentações.
- **Perfis de acesso** (RBAC): admin, direção, coordenação, docente, cozinha e fornecedor (portal dedicado).
- **Módulos**: dashboard, produtos/categorias, solicitações, períodos, aquisições, fornecedores, estoque, relatórios e notificações.
- **PDFs** de requisições/relatórios e interface responsiva.

## Stack

| Camada | Tecnologia |
|---|---|
| Frontend | React 18 + TypeScript + Vite + Tailwind CSS |
| Backend | FastAPI + SQLAlchemy 2.0 (Python) |
| Banco de dados | MySQL 8 (compatível com PyMySQL) |
| Auth | JWT (python-jose) + bcrypt |

## Estrutura

```text
.
├── backend/          # API FastAPI
│   ├── app/          # rotas, models, schemas, services, core
│   ├── seed.py       # cria admin inicial + categorias base
│   └── run.py        # servidor de desenvolvimento
└── frontend/         # SPA React
    └── src/          # páginas, componentes, serviços, contexto
```

## Como rodar localmente

### Pré-requisitos
- Python 3.11+
- Node.js 18+
- MySQL 8 em `localhost:3306`

Crie o banco/usuário (ajuste se quiser):

```sql
CREATE DATABASE gestao_insumos CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'gestao'@'localhost' IDENTIFIED BY 'gestao123';
GRANT ALL PRIVILEGES ON gestao_insumos.* TO 'gestao'@'localhost';
FLUSH PRIVILEGES;
```

### 1) Backend

```bash
cd backend
python -m venv .venv
# Linux/macOS
source .venv/bin/activate
# Windows (PowerShell): .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
cp .env.example .env   # ajuste DATABASE_URL/SECRET_KEY se necessário
python seed.py         # cria admin inicial + categorias base
python run.py          # http://localhost:8000 (docs em /api/docs)
```

> As tabelas e migrações são aplicadas automaticamente ao iniciar o backend.

### 2) Frontend

```bash
cd frontend
npm install
npm run dev            # http://localhost:5173
```

O Vite faz proxy de `/api` para `http://localhost:8000` em desenvolvimento.

## Acesso inicial

- **Admin:** `admin@admin.com` / `admin123`

> Troque a senha após o primeiro acesso. O seed só cria o admin se ele ainda não existir.

## Perfis de usuário

| Perfil | Acesso principal |
|---|---|
| admin | Acesso total / configuração |
| direcao | Dashboard, solicitações, produtos, fornecedores, aquisição, relatórios, períodos |
| coordenacao | Dashboard, solicitações, produtos, estoque, relatórios, períodos |
| docente | Preenche solicitações nos períodos abertos |
| cozinha | Movimentação e estoque |
| fornecedor | Portal: responde cotações enviadas (disponibilidade/preço) |

## Configuração

Variáveis principais (backend, via `.env`):

- `DATABASE_URL` — conexão MySQL (padrão: `mysql+pymysql://gestao:gestao123@localhost:3306/gestao_insumos`)
- `SECRET_KEY` — segredo JWT (troque em produção)
- `CORS_ORIGINS` — origens permitidas, separadas por vírgula

Frontend (opcional): `VITE_API_URL` (padrão `/api`, via proxy do Vite).

## Observação

Projeto criado para fins de demonstração em portfólio. Não inclui dados reais.
