# E2E Test Infra: Pareto Home Cockpit

## Test Philosophy
- Opaque-box, requirement-driven. No dependency on internal module implementations.
- Methodology: Category-Partition + Boundary Value Analysis + Pairwise + Workload Testing.
- Rigorous isolation verification: simulates 403 Forbidden / 500 Internal Server Error in isolated widget queries to assert that adjacent widgets remain fully responsive and functional.

## Feature Inventory Mapping
| # | Feature | Requirement | Tier 1 (Feature) | Tier 2 (Boundary) | Tier 3 (Cross) |
|---|---|---|:---:|:---:|:---:|
| 1 | Personalização de Widgets | AC: Modal de personalização marcar/desmarcar | 5 | 5 | ✓ |
| 2 | Reordenação e Persistência | AC: Reordenar cards e persistir pós-reload | 5 | 5 | ✓ |
| 3 | Widgets Reais (>=4 Setores) | AC: Financeiro, Compras, Vendas, Meu Dia | 5 | 5 | ✓ |
| 4 | Reset para Layout Padrão | AC: Redefinir layout com 1 clique | 5 | 5 | ✓ |
| 5 | Isolamento de Falhas e Retry | AC: Erro em um card não quebra os outros, retry individual | 5 | 5 | ✓ |
| 6 | Skeletons Estruturados | AC: Shimmer estruturado sem tela em branco | 5 | 5 | ✓ |
| 7 | Compatibilidade Backend `/home` | AC: Rotas `/home` retrocompatíveis e íntegras | 5 | 5 | ✓ |

## Test Architecture
- Test runner: `npm run test` / `pytest` / custom verification scripts.
- Typecheck: `npm run typecheck` inside `frontend/` (Must exit code 0).
- Backend tests: `pytest` inside `backend/`.
- Test cases tiers:
  - Tier 1: Feature Coverage (each widget renders, toggle visibility, reorder event).
  - Tier 2: Boundary & Corner Cases (empty data, network error 500, permission 403, corrupted localStorage).
  - Tier 3: Cross-Feature Combinations (reorder then toggle off, toggle off then reset, network failure during save).
  - Tier 4: Real-World Workload Scenarios (executive multi-tenant daily routine, stockout crisis check, quick task capture).

## Real-World Application Scenarios (Tier 4)
| # | Scenario | Features Exercised | Complexity |
|---|---|---|---|
| 1 | Rotina Diária Operador de Compras | Rupturas de estoque + contêineres + tarefas Meu Dia | Alta |
| 2 | Rotina Matinal Diretor Financeiro | DRE + Contas a pagar/receber + Metas MTD de Vendas | Alta |
| 3 | Customização e Restauração de Sessão | Reorganização de grid, logout/login e reset padrão | Média |
| 4 | Degradação Graciosa em Falha Parcial | Queda simulada de endpoint financeiro mantendo vendas e tarefas | Alta |
