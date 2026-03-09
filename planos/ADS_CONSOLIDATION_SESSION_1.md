# ADS Consolidation — Sessão 1

## Estado atual do projeto (2026-03-08)

### O que foi feito nesta sessão

| # | O que | Arquivo(s) |
|---|---|---|
| 1 | **Correção bugs críticos**: ads_service.py agora passa company_id em todas as queries e chamadas | `ads_service.py` |
| 2 | **Correção bugs críticos**: ads_router.py adiciona request para obter company_id | `ads_router.py` |
| 3 | **Correção bugs críticos**: get_product_trends() agora usa ads_lookup real em vez de ads_percent | `analytics_service.py` |
| 4 | **Schema atualizado**: AdSpend com orders_with_ads, total_orders, marketplace | `models.py`, `schemas.py` |
| 5 | **Modelo Sale atualizado**: campos real_ads_cost e ads_consolidated_at | `models.py` |
| 6 | **Migrations criadas**: 2 novas migrações para AdSpend e Sale | `alembic/versions/20260308160855_*.py`, `20260308160957_*.py` |
| 7 | **apply_ads_to_sales() implementado**: distribui custo de ads igualmente entre pedidos com ads | `ads_service.py` |
| 8 | **Endpoints atualizados**: novo schema com orders_with_ads, total_orders no retorno | `ads_service.py`, `schemas.py` |

---

## Entendimento do projeto

### O que o usuário quer

- **Ads por produto × dia** (não global)
- Usuário digita: orçamento, valor gasto, pedidos com ads, pedidos totais
- ACOS e TACOS calculados automaticamente
- **real_ads_cost gravado em Sale** = spent / orders_with_ads
- **Apenas pedidos gerados por ads** recebem o custo (não orgânicos)
- Campo `marketplace` no schema (nullable por ora)

### Rateio implementado

```python
cost_per_order = spent / orders_with_ads
# Aplica cost_per_order em cada Sale do produto no dia
```

---

## Arquivos alterados

### Backend
- `backend/app/modules/sales/ads_router.py` — request: Request para company_id
- `backend/app/modules/sales/ads_service.py` — company_id em todos os métodos, apply_ads_to_sales()
- `backend/app/modules/sales/models.py` — AdSpend com novos campos, Sale com real_ads_cost
- `backend/app/modules/sales/schemas.py` — AdSpendCreate, AdSpendResponse, AdSpendDailyGrid, etc.
- `backend/app/modules/sales/analytics_service.py` — get_product_trends usa ads_lookup
- `backend/alembic/versions/20260308160855_add_ads_orders_and_marketplace.py` — migration AdSpend
- `backend/alembic/versions/20260308160957_add_sale_ads_cost.py` — migration Sale

### Pendente (não implementado nesta sessão)
- Frontend: atualização de tipos, hooks, componentes
- ACOS/TACOS cálculo em tempo real no grid

---

## Regras do projeto
- multi-tenancy: company_id = request.state.company["id"]
- padrão de sessão: session: Session = Depends(get_tenant_db_sync)
- serviços com métodos estáticos
- React Query no frontend, Shadcn/UI
- proibido any e hex hardcoded
- company_id de dev = 2

---

## Próximas tarefas

### Fase 2 — Frontend
1. Atualizar tipos TypeScript em `frontend/src/types/ads.ts` (ou marketplace.ts)
2. Atualizar hooks em `frontend/src/hooks/use-ads.ts`
3. Refatorar componente de grid semanal para incluir orders_with_ads, total_orders, ACOS, TACOS
4. Adicionar seletor de produto (SKU)

### Fase 3 — Otimização (futuro)
1. Usar real_ads_cost do Sale diretamente no cálculo de margem (em vez de ads_lookup)
2. Calcular ACOS/TACOS por dia no backend usando dados de revenue

---

## Prompt para próxima sessão

```
Você está trabalhando no projeto Pareto ERP — sistema de gestão para e-commerce
com backend FastAPI (Python) + frontend React/TypeScript + banco PostgreSQL (prod) /
SQLite (dev).

## Regras do projeto
- multi-tenancy: company_id = request.state.company["id"]
- padrão de sessão: session: Session = Depends(get_tenant_db_sync)
- serviços com métodos estáticos
- React Query no frontend, Shadcn/UI
- proibido any e hex hardcoded
- company_id de dev = 2
- banco dev: backend/pareto_app.db (SQLite)

## O que foi feito até agora

### Backend
1. ads_router.py: todos os endpoints agora obtêm company_id do request
2. ads_service.py: todos os métodos filtram por company_id
3. analytics_service.py: get_product_trends() usa ads_lookup real em vez de ads_percent
4. AdSpend model atualizado: orders_with_ads, total_orders, marketplace
5. Sale model atualizado: real_ads_cost, ads_consolidated_at
6. apply_ads_to_sales() implementado: distribui custo de ads igualmente entre pedidos com ads
7. Schemas atualizados: AdSpendCreate, AdSpendResponse, AdSpendDailyGrid, AdSpendWeeklyGrid

### Migrations criadas
- 20260308160855_add_ads_orders_and_marketplace.py
- 20260308160957_add_sale_ads_cost.py

## O que precisa ser feito

###Frontend
1. Atualizar tipos TypeScript (se necessário)
2. Atualizar hooks de ads (se necessário)
3. Refatorar componente de grid para incluir novas colunas: pedidos com ads, pedidos totais
4. Adicionar seletor de produto (SKU)
```
