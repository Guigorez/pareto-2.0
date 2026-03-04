# Multi-Tenant Data Isolation — Sales & Inventory Sync

## Goal
Adicionar `company_id` em todas as tabelas de cache local (sales, inventory) para que cada empresa tenha seus dados isolados. O sync engine deve iterar sobre todas as empresas ativas e tagear registros. O dashboard deve filtrar por empresa.

## Project Type
**BACKEND** — Modelos, Sync Engine, Query Layer, Scheduler

## Problema Atual
| Tabela | Unique Constraint | Problema |
|--------|-------------------|----------|
| `sales` | `erp_order_id` (global) | Pedido #100 da AnimoShop e Pedido #100 da Novoon colidem |
| `daily_summary` | `summary_date` (global) | Agregação mistura dados de empresas diferentes |
| `inventory` | `material_id` (global) | Produto #500 da AnimoShop e #500 da Novoon colidem |
| `inventory_history` | `snapshot_date` (global) | Snapshot sobrescreve dados entre empresas |

## Success Criteria
- [ ] Cada empresa vê **apenas** seus dados no dashboard de vendas
- [ ] Sync automático (scheduler) sincroniza **todas** as empresas ativas
- [ ] Botão "Sincronizar" na UI sincroniza dados da empresa **ativa**
- [ ] Nenhuma colisão de `erp_order_id` ou `material_id` entre empresas

---

## Tasks

### Task 1: Migrar modelos — adicionar `company_id`
**Arquivos:** `sales/models.py`, `inventory/models.py`
**Ação:**
- Adicionar `company_id: int = Field(index=True)` nas 4 tabelas (`Sale`, `DailySummary`, `Inventory`, `InventoryHistory`)
- Alterar unique constraints para compostos: `(company_id, erp_order_id)`, `(company_id, summary_date)`, `(company_id, material_id)`, `(company_id, snapshot_date)`
- Usar `__table_args__` do SQLModel para definir `UniqueConstraint`

**Verificação:** `python -c "from app.modules.sales.models import Sale; print(Sale.__table__.columns.keys())"` mostra `company_id`

---

### Task 2: Migration script — popular `company_id` nos dados existentes
**Arquivo:** Script temporário (inline ou `/tmp/migrate_company_id.py`)
**Ação:**
- Dropar e recriar as tabelas com a nova estrutura (dados atuais são cache, podem ser re-sincronizados)
- Alternativa: `ALTER TABLE sales ADD COLUMN company_id INTEGER DEFAULT 1` se quiser preservar dados existentes (AnimoShop = id 1)

**Verificação:** `SELECT company_id, COUNT(*) FROM sales GROUP BY company_id` retorna resultados

---

### Task 3: Atualizar `sync_engine.py` — tagear com `company_id`
**Arquivo:** `core/sync_engine.py`
**Ação:**
- `sync_sales_from_erp()` recebe `company_id: int` como parâmetro
- `_bulk_upsert_sales()` inclui `company_id` no INSERT e no ON CONFLICT
- `_update_daily_summary()` filtra por `company_id` e insere com `company_id`
- `sync_inventory_from_erp()` recebe `company_id: int` como parâmetro
- `_bulk_upsert_inventory()` inclui `company_id` no INSERT e ON CONFLICT `(company_id, material_id)`
- `_create_inventory_snapshot()` insere com `company_id`
- Antes de cada sync, setar `company_context` no ContextVar para que `read_erp_polars()` use as credenciais corretas

**Verificação:** Rodar sync manualmente para animoshop e novoon → `SELECT company_id, COUNT(*) FROM sales GROUP BY company_id` mostra 2 linhas

---

### Task 4: Atualizar `scheduler.py` — loop multi-tenant
**Arquivo:** `core/scheduler.py`
**Ação:**
- Criar wrapper `sync_all_companies()` que:
  1. Busca todas as empresas ativas no SQLite (`SELECT * FROM companies WHERE is_active = true`)
  2. Para cada empresa, seta `company_context` e chama `sync_sales_from_erp(company_id=company.id)`
  3. Mesma lógica para `sync_inventory_from_erp(company_id=company.id)`
- Scheduler chama `sync_all_companies()` em vez de `sync_sales_from_erp()`

**Verificação:** Logs do scheduler mostram `[SYNC] AnimoShop (1)...` e `[SYNC] Novoon (2)...`

---

### Task 5: Atualizar queries de leitura — filtrar por `company_id`
**Arquivos:** `sales/analytics_service.py`, `sales/services.py`, `sales/goals_service.py`, `sales/router.py`, `inventory/repository.py`
**Ação:**
- `AnalyticsService.get_sales_by_period()` → receber `company_id` e filtrar `Sale.company_id == company_id`
- `AnalyticsService.get_top_products_v2()` → mesmo
- `AnalyticsService._get_inventory_costs()` → filtrar `Inventory.company_id == company_id`
- `router.py` endpoints → extrair `company_id` do `request.state.company["id"]`
- `GoalsService` queries → filtrar por `company_id`
- `inventory/repository.py` → filtrar por `company_id`

**Verificação:** Dashboard com Novoon mostra dados diferentes de AnimoShop

---

### Task 6: Atualizar `sync_router.py` — sync manual por empresa
**Arquivo:** `sales/sync_router.py`
**Ação:**
- O endpoint `POST /sync/trigger` deve usar o `company_id` da empresa ativa do request
- Passar `company_id` para `sync_sales_from_erp()`

**Verificação:** Botão "Sincronizar" no frontend sincroniza apenas a empresa ativa

---

### Task 7: Trigger sync inicial da Novoon
**Ação:**
- Após implementação, rodar sync manual para company_id=2 (Novoon) via API ou script
- Verificar que dados aparecem no dashboard ao selecionar Novoon

**Verificação:** Dashboard da Novoon mostra vendas diferentes da AnimoShop

---

## Done When
- [ ] Tabelas `sales`, `daily_summary`, `inventory`, `inventory_history` têm coluna `company_id`
- [ ] Sync engine tageia cada registro com `company_id`
- [ ] Scheduler sincroniza todas as empresas ativas
- [ ] Dashboard filtra por empresa ativa
- [ ] Novoon exibe dados próprios (diferentes da AnimoShop)

## Notes
- SQLite não suporta ALTER TABLE DROP CONSTRAINT — se precisar mudar unique constraints, recriamos as tabelas
- Os dados nas tabelas de cache podem ser perdidos sem problema (são recriados pelo sync)
- O scheduler roda em série por empresa (sem paralelismo) para evitar contenção no SQLite
