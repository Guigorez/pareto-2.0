# Batch Sync Implementation

## Phase 1: Infrastructure
- [x] Create sync scheduler module
- [x] Define sync job configuration
- [x] Create sales cache model for local DB

## Phase 2: Data Layer
- [x] Create `SalesCache` model (SQLite/Postgres)
- [x] Implement sync service functions
- [x] Update dashboard to read from cache (Refactored to direct aggregation)

## Phase 3: Scheduler Setup
- [x] Implement APScheduler jobs
- [x] Implement "Team Schedule" view (Gantt-like)
    - [x] Create `TeamSchedule` component
    - [x] Integrate with Task data
    - [x] Add "Escala" tab to `SecondaryHeader`
    - [x] Switch to Hourly View (Day View)
    - [x] Add Navigation Controls (Prev/Next/Today)
- [x] Remove deprecated "Tarefa" tab and set "Agenda" (formerly Escala) as default and first view
- [x] Configure 4 daily sync times
- [x] Add manual sync endpoint

## Phase 4: Performance Analysis
- [ ] Audit current libraries
- [ ] Identify optimization opportunities
- [ ] Document recommendations

## Phase 5: Inventory Sync
- [x] Create `Inventory` and `InventoryHistory` models
- [x] Implement `sync_inventory_from_erp` in `sync_engine.py`
- [x] Update `scheduler.py` with inventory jobs
- [x] Refactor Inventory API to read from local cache
- [x] Verify Inventory Sync

## Phase 6: Bug Fixes & Sync Recovery
- [x] Fix Sales Forecast Widget (realized value mismatch)
- [x] Restaurar Sincronia de Dados (Manual Sync 2026 + Schema Patch `synced_at`)
- [x] Validar dados reais (R$ 27k+ encontrados em Fev/26)
- [x] Fix API Connection Refused (Port 8001 -> 8000)
- [x] Fix Dialog Accessibility Warning
- [x] Fix CORS/500 Error: Added missing columns to `tasks` table (`visibility_scope`, `owner_id`, etc.)

## Phase 7: Forecasting Setup (Holt-Winters)
- [x] Tentativa: Instalar Prophet (Falha: Dependências C++)
- [x] Tentativa: Instalar StatsForecast (Falha: Python 3.14 incompatível)
- [x] Implementar Engine Holt-Winters (Pure Numpy)
- [x] Validar dados históricos
- [x] Testar endpoint /sales/forecast
- [x] Criar módulo dedicado de forecasting
- [x] Implementar Damping (Amortecimento de Tendência)
- [x] Otimizar performance (Filtro de Outliers + Predictive Error)

## Phase 8: Forecasting Refinement
- [x] Trocar fonte de dados: SQL Server -> Local DB Aggregation (Sale)
- [x] Criar modelo `SmartGoal` para remover hardcoded meta (Fallback implementado)
- [x] Implementar previsão de Pedidos (Orders)
- [x] Adicionar Insights Avançados (Tendência, Melhor Dia, Alerta de Meta)
- [x] Excluir dados parciais do dia de hoje do treinamento do modelo
- [x] Validar estabilidade (Projetado: R$ 82.6k estável)
- [x] Corrigir renderização de HTML nos Insights (UI Polish)
- [x] Implementar visualização de Escala de Equipe (Gantt/Timeline)

## Phase 9: UI Bug Fixes
- [x] Fix: Select positioning in Modals (CreateTaskModal, TaskModal, CalendarEventModal)
- [x] Fix: Select alignment and width in Modals (align="start" and trigger width)
- [x] Fix: Duplicate close button in Modals (disable default Dialog close button)
- [x] Customize: Move scope toggles to right in SecondaryHeader (swap with filter buttons)
- [ ] Fix: Sales Dashboard date off by one day (Timezone UTC vs Local)

## Phase 10: Git Operations & Session Support
- [x] Import commit c179973 (Merge + Conflict Resolution)
- [x] Start Backend & Frontend Servers
- [x] Implement Manual Sync Button (One-click update)
- [x] Fix Dashboard Data Source (Local Cache)
- [x] Monitoring Server Stability

## Phase 11: Navigation Updates
- [x] Add Competition and Refunds to Sidebar (Vendas category)

## Phase 12: Home Page Refactor
- [x] Rename Dashboard to Home in Sidebar
- [x] Create /home route (alias for /)
- [x] Analyze project context and provide suggestions
- [x] Implement HomeWidgets with real data
- [x] Update /home/page.tsx to fetch real data
- [x] Clear buttons from SecondaryHeader on Home page (keep bar)
- [x] Clear buttons from SecondaryHeader on Goals page (and sub-routes)
- [x] Fix Runtime Error in WeeklyGoalsPage (missing material_id check)
- [x] Fix Runtime Error in GoalsPage (missing material_id check)
- [x] Standardize Goals List Page UI (match ProductRankingTable style)
- [x] Commit and push changes to git

- [x] Pull git commit 3636baa
