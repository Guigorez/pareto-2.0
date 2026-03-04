# Guia de Rotas do Sistema - Pareto ERP

Este documento lista todas as rotas disponíveis no sistema, divididas entre Frontend (Interface do Usuário) e Backend (API).

## 🖥️ Rotas do Frontend (Next.js)

As rotas do frontend são baseadas na estrutura de diretórios em `src/app`.

| Rota | Descrição |
| :--- | :--- |
| `/` | Dashboard Principal / Landing Page |
| `/home` | Dashboard de Visão Geral |
| `/finance/postings` | Gestão de Lançamentos Financeiros |
| `/sales` | Dashboard de Vendas (KPIs e Gráficos) |
| `/sales/analytics` | Análise de Pareto e Tendências de Produtos |
| `/sales/competition` | Monitoramento de Concorrência |
| `/sales/inventory` | Gestão de Estoque e Compras Baseadas em Venda |
| `/sales/refunds` | Dashboard de Devoluções e Reembolsos |
| `/sales/goals` | Configuração de Metas Mensais |
| `/sales/goals/[period]` | Detalhes das Metas por Período |
| `/purchases` | Lista de Pedidos de Compra (Importação) |
| `/purchases/new` | Criar Novo Pedido de Compra |
| `/purchases/operations` | Gestão de Operações e Containers |
| `/purchases/taxes` | Configuração de Impostos e NCMs |
| `/tasks` | Kanban de Tarefas e Gestão de Calendário |
| `/config/explorer` | Explorador de Metadados do ERP |
| `/settings` | Configurações do Sistema |

---

## ⚙️ Rotas do Backend (API FastAPI)

Todos os endpoints da API possuem o prefixo base: `/api/v1`.

### 🔐 Autenticação
- `POST /login/access-token`: Login e geração de token OAuth2.

### 💰 Financeiro (`/finance`)
- `GET /postings`: Listar lançamentos com filtros.
- `POST /postings`: Criar novo lançamento.
- `GET /postings/{id}`: Detalhes de um lançamento.
- `PUT /postings/{id}`: Atualizar lançamento.
- `DELETE /postings/{id}`: Excluir lançamento.
- `GET /categories`: Listar categorias financeiras.
- `POST /categories`: Criar categoria.

### 📈 Vendas (`/sales`)
- `GET /`: Listar vendas sincronizadas.
- `GET /dashboard`: KPIs globais (Receita, Margem, Ticket Médio).
- `GET /forecast`: Previsão de vendas para o mês atual.
- `GET /forecast/accuracy`: Histórico de precisão da previsão.
- `GET /analytics/top-products`: Ranking de produtos (Curva ABC).
- `GET /analytics/product-trends`: Tendências de volume diário.
- `GET /analytics/elasticity`: Análise de elasticidade preço/demanda.
- `GET /goals/cycles`: Listar períodos com metas.
- `GET /goals/{year}/{month}`: Obter metas do período.
- `POST /goals/{year}/{month}`: Salvar/Atualizar metas.

### 📦 Inventário (`/inventory`)
- `GET /`: Listar estoque atual sincronizado.
- `GET /analytics`: Métricas de giro, GMROI e Aging de estoque.
- `POST /sync/trigger`: Disparar sincronização manual com ERP.

### 🛒 Compras e Importação (`/purchase`)
- `GET /orders`: Listar pedidos de compra.
- `POST /orders`: Criar pedido de compra.
- `GET /orders/{id}`: Detalhes do pedido.
- `POST /orders/{id}/recalculate`: Recalcular custos de importação.
- `GET /ncms`: Listar NCMs e impostos configurados.
- `POST /ncms`: Cadastrar Novo NCM.
- `GET /costs`: Listar custos fixos de importação (Siscomex, etc).

### ✅ Tarefas e Calendário (`/tasks`)
- `GET /tasks`: Listar tarefas do Kanban.
- `POST /tasks`: Criar nova tarefa.
- `PUT /tasks/{id}`: Atualizar tarefa.
- `POST /tasks/{id}/lock`: Bloquear tarefa para edição.
- `GET /events`: Listar eventos do calendário.
- `GET /columns`: Listar colunas do quadro Kanban.

### 🔄 Reembolsos (`/refunds`)
- `GET /`: Listar solicitações de reembolso.
- `POST /`: Criar novo pedido de reembolso.
- `GET /stats`: KPIs de volume e motivos de devolução.
- `GET /analytics/offenders`: Ranking de produtos com mais devoluções.

### 🛠️ Configuração (`/config`)
- `GET /erp-meta`: Metadados recuperados dinamicamente do ERP.
- `POST /`: Salvar configurações globais.

---

## 🏥 Saúde do Sistema
- `GET /health`: Verifica status da API e conexão com o banco de dados.
