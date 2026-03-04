# PARETO 2.0 - MANUAL DE CONTEXTO E ARQUITETURA

## 1. Visão do Projeto
O **Pareto 2.0** não é apenas um ERP. É o "Sistema Operacional do Economista" para as empresas **Novoon** e **Animoshop**.
* **Filosofia:** "Moneyball". Decisões baseadas em dados, margem de contribuição real e eficiência operacional.
* **Prioridade:** Performance matemática (Backend) e Fluidez visual (Frontend).
* **Abordagem:** Vertical Slicing (Módulos independentes).

---

## 2. Tech Stack (O Arsenal)

### 🧠 Backend (Lógica & Dados)
* **Linguagem:** Python 3.12+ (Tipagem Estrita Obrigatória).
* **Framework:** FastAPI (Async).
* **Banco de Dados:**
    * *Transacional (OLTP):* PostgreSQL 16 (via Docker).
    * *ORM:* SQLAlchemy 2.0 (Async) + Alembic (Migrations).
    * *Analítico (OLAP):* **DuckDB** + **Polars** (para cálculos pesados de CMV, Curva ABC, Previsão).
* **Validação:** Pydantic v2 (Schemas rigorosos).
* **Logs:** Structlog (JSON format).

### 🎨 Frontend (Interface)
* **Framework:** Next.js 15 (App Router).
* **Linguagem:** TypeScript 5.0+ (Strict Mode - Proibido `any`).
* **Estilização:** Tailwind CSS + **Shadcn/UI**.
* **Design System:** Cores e Tokens definidos em `globals.css` (Tema "Animo Shop").
* **State Management:** TanStack Query (React Query) v5.
* **Forms:** React Hook Form + Zod.
* **Utils:** Lucide React (Ícones), date-fns.

---

## 3. Estrutura de Diretórios (Arquitetura Modular)

O sistema deve ser organizado por **Domínio de Negócio**, não por tipo de arquivo.

### Backend (`/backend/app`)
```text
modules/
  ├── finance/          # O "Cofre" (Ledger, Contas a Pagar/Receber)
  │   ├── router.py     # Endpoints (Burro, só repassa)
  │   ├── services.py   # Lógica de Negócio (Inteligente, usa Polars)
  │   ├── schemas.py    # Contratos Pydantic (Entrada/Saída)
  │   └── models.py     # Tabelas do Banco
  ├── sales/            # O "Balcão" (Pedidos, Margem, KPIs)
  └── procurement/      # O "Estoque" (Compras, Custos, Fornecedores)
core/                   # Configurações globais (DB, Security, Envs)

```

### Frontend (`/frontend/src`)

```text
app/
  ├── sales/            # Página (Layout + Page)
  ├── finance/          # Página
components/
  ├── ui/               # Componentes Shadcn (Button, Card, Input)
  ├── modules/          # Componentes de Negócio
  │   ├── sales/        # SalesTable, KPICards
  │   └── finance/      # LedgerList, CashFlowChart
services/               # Chamadas API (Axios) tipadas
types/                  # Interfaces TypeScript (Espelho dos Schemas Pydantic)

```

---

## 4. Workflow de Desenvolvimento (Regra de Ouro)

Para evitar retrabalho, seguimos estritamente a ordem **BACK-TO-FRONT**:

1. **Schema (Contrato):** Defina o Pydantic Model em `schemas.py`. O que entra e o que sai?
2. **Model (Banco):** Crie a tabela em `models.py`.
3. **Service (Lógica):** Implemente a regra em `services.py`.
* *Nota:* Se envolver cálculo pesado (ex: rateio de frete), use **Polars**.


4. **Router (API):** Exponha o endpoint em `router.py`.
5. **Types (Front):** Atualize `types/{module}.ts` no Frontend.
6. **UI (Tela):** Só agora crie a tela usando componentes Shadcn.

---

## 5. Diretrizes de Código (Comportamento da IA)

### 🐍 Backend (Python)

* **Tipagem:** Use Type Hints em tudo. `def calcular_margem(venda: Sale) -> Decimal:`.
* **Polars:** Prefira Polars a Pandas para manipulação de dados.
* **Service Layer:** Nunca coloque lógica de negócio dentro do `router.py`. O Router só valida e chama o Service.
* **SQLAlchemy:** Use a sintaxe nova 2.0 (`await session.execute(select(Model))`).

### ⚛️ Frontend (React/Next.js)

* **Design:** Nunca use cores HEX hardcoded (ex: `#0070F3`). Use as variáveis do tema: `bg-primary`, `text-money`, `bg-muted`.
* **Componentes:** Prefira compor componentes Shadcn (`<Card>`, `<Table>`) a criar `divs` com classes manuais.
* **Fetching:** Use sempre `useQuery` ou `useMutation`. Nunca faça `useEffect` com `fetch` manual.

### 💰 Regras de Negócio (Economist Mindset)

* **Dinheiro:** Trate valores monetários sempre como `Decimal` no Python e formate corretamente no Front.
* **Margem:** O sistema deve ser obsessivo por mostrar Margem de Contribuição.
* **Terminologia:** Use termos corretos: CMV, Markup, Margem Líquida, Ledger, SKU.

---

## 6. Identidade Visual (Animo Shop)

* **Primary Color:** Azul (`bg-primary`). Usado em botões de ação principal.
* **Success/Money:** Verde (`text-money` / `bg-money`). Usado para Receita, Lucro e Badges de "Sincronizado".
* **Layout:** Sidebar fixa à esquerda, Header fixo no topo. Fundo da página `bg-slate-50`. Cards brancos com sombra suave.