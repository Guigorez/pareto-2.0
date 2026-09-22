# Project: Pareto Home Cockpit Modular Reforma

## Architecture
- **Overview**: Transformação da Home do Pareto em um cockpit operacional inteligente, modular e totalmente customizável pelo usuário, combinando uma camada superior de produtividade diária ("Meu Dia") com widgets analíticos e operacionais por setor (Financeiro, Compras, Vendas, Operações e Visão Executiva).
- **Backend Architecture**:
  - Módulo `backend/app/modules/home/`:
    - Preservação estrita do endpoint existente `GET /api/v1/home/hub` (retrocompatibilidade assegurada).
    - Modelo `UserDashboardPreference` em `backend/app/modules/home/models.py` (chave única `user_id`, `company_id`, `dashboard_key`).
    - Endpoints de preferências em `backend/app/modules/home/router.py`:
      - `GET /api/v1/home/preferences`: retorna layout salvo ou padrão recomendado por role.
      - `PUT /api/v1/home/preferences`: salva customização de ordem, visibilidade e tamanho.
      - `POST /api/v1/home/preferences/reset`: redefine para o padrão recomendado pelo sistema.
    - Endpoints de domínio mantidos como fonte da verdade (`/finance/dre`, `/finance/postings`, `/inventory`, `/purchase/operations`, `/sales/dashboard`, `/tasks/my-day`, `/notifications`, `/rma/tickets`).
- **Frontend Architecture**:
  - Diretório de componentes modulares: `frontend/src/components/modules/home/`
    - `types.ts`: contratos de tipagem dos widgets, layout, estado e preferências.
    - `WidgetShell.tsx`: casca visual padronizada com header, badge do setor, menu de ações, status, Error Boundary contextual e botão de retry individual.
    - `WidgetSkeleton.tsx`: skeletons estruturados com animação shimmer correspondentes ao layout de cada widget.
    - `useHomeLayout.ts`: hook de gerenciamento de layout com persistência dupla (`localStorage` síncrono com SSR safety + sincronização assíncrona com a API `/home/preferences`).
    - `PersonalizeHomeModal.tsx`: modal intuitivo para marcar/desmarcar visibilidade dos widgets e filtrar por setor.
    - `CockpitGrid.tsx`: grid reordenável via `@dnd-kit/core` e `@dnd-kit/sortable`.
    - Widgets concretos com dados reais:
      - `MyDayWidget.tsx`: camada de produtividade com foco diário, tarefas atribuídas com prazo/prioridade, notificações não lidas e atalhos rápidos.
      - `SalesWidget.tsx`: ritmo diário MTD, faturamento consolidado, margem e gráfico de tendência.
      - `FinanceWidget.tsx`: DRE/faturamento, margem de contribuição e contas a pagar/receber críticas.
      - `PurchasesWidget.tsx`: alertas de ruptura de estoque (DOI crítico) e importações/contêineres ativos.
      - `OperationsWidget.tsx`: tickets de RMA em bancada e pedidos do dia em expedição.
      - `ExecutiveWidget.tsx`: visão executiva consolidada (faturamento, margem, metas e saúde operacional).
  - Página Home: `frontend/src/app/home/page.tsx` integrando o cockpit modular, botão de personalização, reset para padrão e alternância rápida.

## Feature Inventory
| # | Feature | Description | Milestone | Source |
|---|---|---|---|---|
| 1 | Preservação Retrocompatível de `/home/hub` | Manter intacto o endpoint legado consumido por clientes existentes | M1 | Backend Survey |
| 2 | Modelo e Migração de Preferências de Layout | Tabela `user_dashboard_preferences` com unicidade tenant/user | M1 | Backend Survey |
| 3 | Endpoint `GET /home/preferences` | Obter layout ativo ou preset padrão por role do usuário | M1 | Backend Survey |
| 4 | Endpoint `PUT /home/preferences` | Persistir configuração customizada de widgets (ordem, visibilidade) | M1 | Backend Survey |
| 5 | Endpoint `POST /home/preferences/reset` | Redefinir preferências para o layout padrão recomendado | M1 | Backend Survey |
| 6 | Tipagem e Contratos Frontend dos Widgets | Definições TypeScript em `components/modules/home/types.ts` | M2 | Specs Survey |
| 7 | Casca de Widget Resiliente (`WidgetShell`) | Header padrão, badge de setor, container responsivo | M2 | Specs Survey |
| 8 | Error Boundary e Retry Individual por Card | Falha no widget exibe erro isolado com botão de recarregar | M2 | Specs Survey |
| 9 | Skeletons Estruturados Shimmer | Carregamento suave sem saltos de layout (Zero CLS) | M2 | Frontend Survey |
| 10 | Hook de Gerenciamento de Layout (`useHomeLayout`) | Persistência síncrona em localStorage + sync com backend | M2 | Frontend Survey |
| 11 | Grid Reordenável `@dnd-kit` | Arrastar e soltar para reorganizar ordem dos cards | M2 | Frontend Survey |
| 12 | Widget "Meu Dia" & Ação Rápida | Foco diário, tarefas com prazo/prioridade, notificações, atalhos | M3 | Specs Survey |
| 13 | Widget Financeiro | Faturamento DRE, margem e contas a pagar/receber próximas | M3 | Specs Survey |
| 14 | Widget Compras & COMEX | Itens em ruptura crítica e contêineres marítimos em trânsito | M3 | Specs Survey |
| 15 | Widget Vendas MTD | Faturamento acumulado no mês, pedidos, ticket médio e curva diária | M3 | Specs Survey |
| 16 | Widget Operações & Logística | Chamados de RMA em bancada e expedição de pedidos | M3 | Specs Survey |
| 17 | Widget Visão Executiva | KPIs consolidados de performance para diretoria | M3 | Specs Survey |
| 18 | Modal de Personalização da Home | Interface para marcar/desmarcar widgets e buscar por setor | M4 | Specs Survey |
| 19 | Ação de Reset com 1 Clique | Restaurar layout padrão recomendado com confirmação suave | M4 | Specs Survey |
| 20 | Integração na Página Principal `src/app/home/page.tsx` | Substituir esqueleto minimalista pelo Cockpit Operacional completo | M4 | Frontend Survey |
| 21 | Testes Automatizados E2E e Resiliência | Validação de erro isolado, retry, persistência e fallback | M5 | Quality Gates |
| 22 | Verificação de Tipos TypeScript (`typecheck`) | Garantir `npm run typecheck` 100% limpo com zero erros | M5 | Quality Gates |
| 23 | Auditoria Forense de Integridade | Validação estrita contra hardcoding, facades ou mocks artificiais | M5 | Audit Gate |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|---|---|---|---|
| M1 | Backend Cockpit APIs & Preferences Persistence | Modelo `UserDashboardPreference`, migração, rotas de preferências e preservação de `/home/hub` | none | PLANNED |
| M2 | Frontend Cockpit Infrastructure & Resilient Harness | `WidgetShell`, Error Boundary com retry isolado, Skeletons estruturados, hook `useHomeLayout` com `@dnd-kit` | M1 | PLANNED |
| M3 | Concrete Sector Widgets Implementation | Widgets reais para Meu Dia, Financeiro, Compras, Vendas, Operações e Visão Executiva | M2 | PLANNED |
| M4 | Personalization Engine & Page Integration | Modal de personalização, reset com 1 clique, montagem na `src/app/home/page.tsx` | M3 | PLANNED |
| M5 | E2E Testing, Typecheck, Hardening & Forensic Audit | Testes de resiliência, validação de `npm run typecheck`, auditoria forense independente | M4 | PLANNED |

## Interface Contracts

### Backend ↔ Frontend Preferences Contract
- `GET /api/v1/home/preferences`
  - Response:
    ```json
    {
      "version": 1,
      "widgets": [
        { "id": "my_day", "visible": true, "order": 0, "size": "full" },
        { "id": "sales_mtd", "visible": true, "order": 1, "size": "half" },
        { "id": "finance_dre", "visible": true, "order": 2, "size": "half" },
        { "id": "purchase_rupture", "visible": true, "order": 3, "size": "half" },
        { "id": "operations", "visible": true, "order": 4, "size": "half" },
        { "id": "executive", "visible": false, "order": 5, "size": "full" }
      ],
      "preset": "default"
    }
    ```
- `PUT /api/v1/home/preferences`
  - Request body:
    ```json
    {
      "widgets": [
        { "id": "my_day", "visible": true, "order": 0, "size": "full" }
      ]
    }
    ```
  - Response: `{ "status": "ok", "updated_at": "ISO-8601" }`
- `POST /api/v1/home/preferences/reset`
  - Response: Layout padrão retornado com status 200.

### Widget Error & Resilience Contract
- Cada componente de widget deve implementar:
  - `isLoading`: renderizar `<WidgetSkeleton type="..." />`
  - `isError`: renderizar `<WidgetErrorState onRetry={refetch} error={error} />` sem propagar exceção para o React Tree global.
  - `data`: renderizar interface de dados ou `<EmptyState />` contextual caso a lista de itens seja vazia.

## Code Layout
- Backend:
  - `backend/app/modules/home/models.py`
  - `backend/app/modules/home/schemas.py`
  - `backend/app/modules/home/router.py`
  - `backend/alembic/versions/` (migração de preferências)
- Frontend:
  - `frontend/src/components/modules/home/types.ts`
  - `frontend/src/components/modules/home/WidgetShell.tsx`
  - `frontend/src/components/modules/home/WidgetSkeleton.tsx`
  - `frontend/src/components/modules/home/WidgetErrorCard.tsx`
  - `frontend/src/components/modules/home/useHomeLayout.ts`
  - `frontend/src/components/modules/home/CockpitGrid.tsx`
  - `frontend/src/components/modules/home/PersonalizeHomeModal.tsx`
  - `frontend/src/components/modules/home/widgets/MyDayWidget.tsx`
  - `frontend/src/components/modules/home/widgets/SalesWidget.tsx`
  - `frontend/src/components/modules/home/widgets/FinanceWidget.tsx`
  - `frontend/src/components/modules/home/widgets/PurchasesWidget.tsx`
  - `frontend/src/components/modules/home/widgets/OperationsWidget.tsx`
  - `frontend/src/components/modules/home/widgets/ExecutiveWidget.tsx`
  - `frontend/src/app/home/page.tsx`
