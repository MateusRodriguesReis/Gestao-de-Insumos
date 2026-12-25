# Gestão de Insumos — Cozinha Escolar

Aplicação web full-stack para gestão de insumos de uma cozinha escolar. O sistema organiza o ciclo de solicitação de compras, cotação com fornecedores, consolidação, recebimento e controle de estoque (lotes, validade e movimentações), com acesso por perfil.

> Projeto de portfólio com dados fictícios. Não representa uma instituição real.

## Visão geral

O objetivo do projeto é centralizar o fluxo que normalmente fica espalhado em planilhas/mensagens:

- **Solicitações**: docentes/solicitantes registram itens necessários por período.
- **Períodos**: direção/coordenação define janelas de solicitação (diária, semanal, mensal ou avulsa) e categorias permitidas.
- **Cotação com fornecedores**: solicitações enviadas a fornecedores, que informam disponibilidade e preço.
- **Consolidação**: visão por produto para comparar respostas e apoiar a decisão de compra.
- **Estoque**: entrada por lote, validade, baixas, perdas/ajustes e histórico de movimentações.
- **Relatórios/PDF**: exportação de requisições/listas para apoio operacional.

## Funcionalidades

- Autenticação JWT e controle de acesso por perfil (RBAC).
- Dashboard com indicadores operacionais.
- Cadastro de categorias, produtos, apresentações e unidades de medida.
- Períodos de solicitação com recorrência e filtro por categoria.
- Fluxo de solicitações (rascunho → envio/análise/aprovação).
- Portal do fornecedor para resposta de cotações (pode entregar / preço).
- Aquisições/pedidos e registro de entradas no estoque.
- Estoque por lote com status (normal, próximo do vencimento, vencido, etc.).
- Movimentações (entrada/saída/perda/ajuste) e avisos de aula.
- Notificações e relatórios/PDF.

## Perfis de acesso

| Perfil | Responsabilidade principal | Acesso (resumo) |
|---|---|---|
| `admin` | Administração do sistema | Acesso total |
| `direcao` | Gestão e aprovação | Dashboard, solicitações, produtos, fornecedores, aquisição, relatórios, períodos |
| `coordenacao` | Operação pedagógica/planejamento | Dashboard, solicitações, produtos, estoque, relatórios, períodos |
| `docente` | Solicitação de insumos | Dashboard e preenchimento de solicitações em períodos abertos |
| `cozinha` | Operação de estoque | Dashboard, movimentação e estoque |
| `fornecedor` | Cotação | Portal com solicitações enviadas (disponibilidade e preço) |

## Stack

| Camada | Tecnologias |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, React Router, Axios |
| Backend | Python, FastAPI, SQLAlchemy 2.0, Pydantic |
| Banco | MySQL 8 (driver PyMySQL) |
| Auth | JWT (`python-jose`) + hash de senha (`passlib`/bcrypt) |
| PDF | jsPDF + jspdf-autotable (frontend) |

## Estrutura do projeto

```text
.
├── backend/
│   ├── app/
│   │   ├── api/            # Dependências de auth e rotas (endpoints)
│   │   │   └── routes/     # Módulos de rota por domínio
│   │   ├── core/           # Configurações, segurança/JWT, utilitários
│   │   ├── db/             # Engine/sessão SQLAlchemy e migrações simples
│   │   ├── services/       # Regras de negócio reutilizáveis
│   │   ├── main.py         # Criação da app FastAPI e registro de routers
│   │   ├── models.py       # Modelos ORM (tabelas)
│   │   └── schemas.py      # Schemas Pydantic (entrada/saída da API)
│   ├── .env.example
│   ├── requirements.txt
│   ├── run.py              # Execução local (uvicorn)
│   └── seed.py             # Seed inicial (admin + categorias base)
├── frontend/
│   ├── public/             # Ícones/manifest
│   └── src/
│       ├── components/     # Componentes reutilizáveis (layout/ui/modais)
│       ├── config/         # Navegação e mapeamentos
│       ├── context/        # Estado global (autenticação)
│       ├── pages/          # Páginas por domínio
│       ├── services/       # Cliente HTTP/API
│       ├── styles/         # Estilos globais
│       ├── types/          # Tipos TypeScript compartilhados
│       ├── utils/          # Formatadores, PDF, máscaras, helpers
│       ├── App.tsx         # Rotas da aplicação
│       └── main.tsx        # Bootstrap do React
├── docs/                   # Documentação (ex.: modelo SQL)
└── start_backend.ps1       # Atalho Windows para subir backend
```

## Como executar localmente

### Pré-requisitos
- Python 3.11+
- Node.js 18+
- MySQL 8

### 1. Banco de dados

Crie o banco e o usuário (valores padrão do projeto):

```sql
CREATE DATABASE gestao_insumos CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'gestao'@'localhost' IDENTIFIED BY 'gestao123';
GRANT ALL PRIVILEGES ON gestao_insumos.* TO 'gestao'@'localhost';
FLUSH PRIVILEGES;
```

### 2. Backend

```bash
cd backend
python -m venv .venv
# Linux/macOS:
source .venv/bin/activate
# Windows (PowerShell):
# .\.venv\Scripts\Activate.ps1

pip install -r requirements.txt
cp .env.example .env   # ajuste se necessário
python seed.py         # cria admin inicial + categorias base
python run.py          # http://localhost:8000
```

- API: `http://localhost:8000`
- Swagger: `http://localhost:8000/api/docs`
- Health: `http://localhost:8000/api/health`

> As tabelas são criadas automaticamente no startup (`create_all`) e ajustes incrementais são aplicados por `app/db/migrate.py`.

### 3. Frontend

```bash
cd frontend
npm install
npm run dev            # http://localhost:5173
```

O Vite faz proxy de `/api` para `http://localhost:8000` durante o desenvolvimento.

## Configuração

### Backend (`backend/.env`)

| Variável | Descrição | Padrão |
|---|---|---|
| `DATABASE_URL` | String de conexão SQLAlchemy/MySQL | `mysql+pymysql://gestao:gestao123@localhost:3306/gestao_insumos` |
| `SECRET_KEY` | Segredo para assinatura JWT | valor de desenvolvimento (trocar) |
| `ALGORITHM` | Algoritmo JWT | `HS256` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Expiração do token | `480` |
| `DEFAULT_PASSWORD` | Senha padrão usada em fluxos administrativos | `Q!w2e3r4` |
| `CORS_ORIGINS` | Origens permitidas (vírgula) | `http://localhost:5173,http://127.0.0.1:5173` |

### Frontend

| Variável | Descrição | Padrão |
|---|---|---|
| `VITE_API_URL` | Base da API | `/api` |

## Credenciais de demonstração

Após `python seed.py` (e/ou criação dos usuários de demo), você pode usar:

| Perfil | E-mail | Senha |
|---|---|---|
| admin | `admin@admin.com` | `admin123` (seed) / `123456` (demo) |
| direcao | `direcao@demo.com` | `123456` |
| coordenacao | `coordenacao@demo.com` | `123456` |
| docente | `docente@demo.com` | `123456` |
| cozinha | `cozinha@demo.com` | `123456` |
| fornecedor | `fornecedor@demo.com` | `123456` |

> Troque senhas em qualquer ambiente compartilhado.

## Scripts úteis

```bash
# Backend
cd backend && python run.py      # API em modo dev
cd backend && python seed.py     # seed inicial

# Frontend
cd frontend && npm run dev       # dev server
cd frontend && npm run build     # typecheck + build de produção
cd frontend && npm run preview   # preview do build
```

## Notas de implementação

- O backend usa uma estratégia simples de migração incremental (`app/db/migrate.py`) para evoluir bancos existentes sem ferramenta de migration completa.
- Os modelos ORM concentram os relacionamentos do domínio; os schemas Pydantic definem o contrato da API.
- O frontend organiza regras de navegação por perfil em `src/config/navigation.ts` e chamadas HTTP em `src/services/api.ts`.

## Licença

Uso livre para fins de estudo e portfólio.
