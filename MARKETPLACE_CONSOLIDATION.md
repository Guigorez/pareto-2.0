# Consolidação de Dados de Marketplace com Vendas ERP

## Objetivo

Integrar os dados financeiros **reais** (frete e comissão) provenientes das planilhas de marketplaces — já processadas no módulo `/finance/marketplace` — com a tabela de vendas `/sales` do Pareto ERP, substituindo os valores **estimados** calculados via percentuais do `AppConfig`.

Dois problemas estruturais foram resolvidos em paralelo:

1. **Vendas fantasma** — o sync do SQL Server não detectava cancelamentos pós-sync, pois a query filtrava `NOT LIKE '%Cancel%'` na origem. Solução: job de re-sync quinzenal dos últimos 2 meses sem esse filtro, com cross-check na UI de consolidação e controle total do usuário para decidir quais cancelar.

2. **Falta de granularidade** — os itens do pedido viviam como JSON dentro de `Sale.items`. Solução: nova tabela `sale_items` com frete real no nível do pedido (`sales.real_freight`) e comissão real por item (`sale_items.real_commission`).

---

## Arquitetura da Solução

### Estratégia de dados

| Campo | Nível | Fonte real | Fallback (estimativa) |
|---|---|---|---|
| `sales.real_freight` | Pedido | Planilha marketplace | `total_value * freight_rate_config` |
| `sale_items.real_commission` | Item | Planilha marketplace (distribuída proporcionalmente) | `item_total * commission_rate_config` |
| `sales.marketplace_order_id` | Pedido | ERP (`INTEGRACAO`) | — |

### Dupla escrita

O campo JSON `Sale.items` é mantido para backward compatibility. A cada sync, os itens são escritos simultaneamente na tabela `sale_items`. Rows consolidados (com `real_commission` preenchido pelo usuário) são preservados — o sync só deleta e re-insere rows onde `real_commission IS NULL`.

### Analytics híbrido

```
frete_efetivo   = sale.real_freight    ?? (sale.total_value * freight_rate_config)
comissao_efetiva = item.real_commission ?? (item.price * item.quantity * commission_rate_config)
```

### Motor de matching

Dois modos, em ordem de prioridade:

1. **Match exato** — `Sale.marketplace_order_id == MarketplaceSalesRecord.order_id`  
   Habilitado a partir da Fase 8 (coluna `INTEGRACAO` do ERP).

2. **Fuzzy match** — mesmo canal + mesmo mês/ano + SKU overlap + faturamento dentro de ±10%  
   Score = `1.0 - abs(1.0 - ratio)`. Usado como fallback quando o ID externo não está disponível.

---

## Fases Implementadas

### Fase 1 — Modelos

**`backend/app/modules/sales/models.py`**

Adicionado à classe `Sale`:
- `real_freight: Optional[float]` — frete real do pedido (NULL = usar estimativa)
- `marketplace_order_id: Optional[str]` — ID externo do marketplace (ex: `"5173115256"` para ML)
- `consolidated_at: Optional[datetime]` — timestamp da última consolidação

Nova classe `SaleItem`:
- `id`, `sale_id` (FK → `sales.id`), `company_id`
- `code`, `name`, `quantity`, `price`, `cost`
- `real_commission: Optional[float]` — comissão real por item (NULL = usar estimativa)
- `consolidated_at: Optional[datetime]`
- `consolidation_upload_id: Optional[int]` (FK → `marketplace_sales_uploads.id`)

### Fase 1b — Migrações

**`backend/app/core/database.py`**

- `SaleItem` importado e registrado no metadata SQLModel
- Migrações inline idempotentes para PostgreSQL (`ADD COLUMN IF NOT EXISTS`) e SQLite (`PRAGMA table_info` + `ALTER TABLE`)
- Índices: `ix_sale_items_sale_id`, `ix_sale_items_company_id`
- `_migrate_sale_items_from_json()` — migração de startup, idempotente, processa em batches de 500, verifica `COUNT(DISTINCT sale_id)` antes de rodar

### Fase 2 — Sync com dupla escrita

**`backend/app/core/sync_engine.py`**

- `_build_sales_query(start_str, end_str, include_cancellations)` — query SQL centralizada; o flag `include_cancellations` remove o filtro `NOT LIKE '%Cancel%'` para o job quinzenal
- `_fetch_sales_polars()` — usa `include_cancellations=False` (comportamento original)
- `_fetch_sales_polars_with_cancellations()` — usa `include_cancellations=True` (exclusivo para re-sync)
- `_bulk_upsert_sales()` — dupla escrita JSON + `sale_items`; `marketplace_order_id` atualizado com `COALESCE` para não sobrescrever valor existente
- `_upsert_sale_items()` — deleta apenas rows `WHERE real_commission IS NULL`, re-insere do ERP; preserva valores confirmados pelo usuário

**Bug corrigido:** a expressão ternária inline para detectar PostgreSQL vs SQLite (`if ... if ... else False else`) foi substituída por `if/else` explícito com `db.get_bind().url`.

### Fase 3 — Analytics híbrido

**`backend/app/modules/sales/analytics_service.py`**

- `_get_sale_items_map(session, sale_ids, company_id)` — bulk-fetch de `SaleItem` por lista de sale_ids, retorna `Dict[int, List[SaleItem]]`; um único query para todos os IDs antes de iterar
- `get_top_products_v2` — usa `sale_items_map`, lógica híbrida `real_freight` / `real_commission`, fallback automático para JSON se não houver rows na tabela
- `get_product_channel_breakdown` — mesma lógica híbrida
- `get_product_trends` — bulk-fetch `sale_items_map`, série diária também atualizada
- Frete distribuído proporcionalmente por item: `item_total / sum_order_items * effective_freight`
- `_parse_sale_items` mantido para backward compatibility

### Fase 4 — Motor de matching

**`backend/app/modules/finance/marketplace/services.py`**

Novo método `MarketplaceService.get_consolidation_preview(upload_id, company_id, session)`:
1. Carrega upload e seus `MarketplaceSalesRecord`
2. Determina range de datas (min/max mês+ano dos records via `MES_TO_INT`)
3. Busca Sales do período filtradas por canal + variantes (`"MERCADO LIVRE"`, `"MERCADO LIVRE ANIMO SHOP"`, `"Mercado Livre"`)
4. Bulk-fetch `SaleItems` para todas as sales
5. Carrega `AppConfig` para taxas estimadas de fallback
6. Match exato por `marketplace_order_id` → fuzzy por `(mes, ano, sku_upper)` + faturamento ±10%
7. Distribui comissão real proporcionalmente entre itens: `total_real_commission * (item_revenue / total_order_revenue)`
8. Retorna `ConsolidationPreviewResponse` com `matched`, `unmatched_sales`, `unmatched_records`

Novo método `MarketplaceService.confirm_consolidation(request, company_id, session)`:
1. Re-executa preview para dados frescos
2. Para cada match aceito: atualiza `Sale.real_freight`, `Sale.consolidated_at`, e `SaleItem.real_commission`, `SaleItem.consolidated_at`, `SaleItem.consolidation_upload_id`
3. Para cada sale cancelada selecionada pelo usuário: `Sale.status = "Cancelado"`
4. Retorna `ConsolidationConfirmResponse` com contadores

### Fase 5 — Endpoints

**`backend/app/modules/finance/marketplace/router.py`**

- `GET /uploads/{upload_id}/consolidation-preview` → `ConsolidationPreviewResponse`
- `POST /consolidation-confirm` → `ConsolidationConfirmResponse`

**`backend/app/modules/finance/marketplace/schemas.py`**

Adicionados:
- `MARKETPLACE_TO_CHANNEL` — mapeamento slug → string de canal (`"mercado_livre"` → `"MERCADO LIVRE"`)
- `MES_TO_INT` — meses em português → inteiro (`"Janeiro"` → `1`)
- `ConsolidationMatchItem`, `ConsolidationMatch`, `ConsolidationUnmatchedSale`
- `ConsolidationPreviewResponse`
- `ConsolidationConfirmRequest`, `ConsolidationConfirmResponse`

### Fase 6 — UI de consolidação

**`frontend/src/types/marketplace.ts`**  
Todos os tipos de consolidação adicionados.

**`frontend/src/hooks/use-marketplace.ts`**  
- `marketplaceKeys.consolidationPreview`
- `fetchConsolidationPreview`, `postConsolidationConfirm`
- `useConsolidationPreview(uploadId, enabled?)` — React Query com `enabled` para lazy load
- `useConfirmConsolidation()` — mutation que invalida `["sales"]` e `["marketplace"]` no `onSuccess`

**`frontend/src/components/modules/finance/MarketplaceConsolidationPreview.tsx`** *(novo)*  
Componente completo de preview de consolidação:
- Summary bar com contadores (matched / ghost sales / unmatched records)
- Tabela de matches com checkboxes (aceitar/recusar), badge Exato/Fuzzy, linhas expansíveis por item com diff de comissão estimada vs real
- Header com "Selecionar todos"
- Tabela de ghost sales com checkboxes de cancelamento opcionais
- Seção informacional de records sem match
- Botão "Confirmar N pedidos + cancelar N" com estados de loading/error/success

**`frontend/src/app/finance/marketplace/page.tsx`**  
- State `consolidatingUploadId`
- Botão "Consolidar com ERP" no header do último upload
- `MarketplaceConsolidationPreview` exibido inline (não modal)
- Auto-fecha após confirmação

### Fase 7 — Job quinzenal de re-sync

**`backend/app/core/sync_engine.py`**

`resync_recent_sales(company_id, months=2)`:
- Calcula `start_date` = 1º do mês `N` meses atrás
- Busca ERP com `include_cancellations=True`
- Faz upsert preservando valores reais consolidados
- Retorna contagem de rows processados

**`backend/app/core/scheduler.py`**

`resync_recent_all_companies()` — itera todas as empresas ativas e chama `resync_recent_sales`.

Job registrado:
```python
CronTrigger(day="1,16", hour=2, minute=0)
# Dispara nos dias 1 e 16 de cada mês às 02:00
# ≈ a cada 15 dias
```

### Fase 8 — Coluna `INTEGRACAO` do ERP

**`backend/app/core/sync_engine.py`** — `_build_sales_query()`

Adicionado ao SELECT:
```sql
NULLIF(LTRIM(RTRIM(CAST(p.INTEGRACAO as NVARCHAR(100)))), '') as marketplace_order_id
```

- `INTEGRACAO` é a coluna da tabela `dbo.PEDIDO_MATERIAIS_CLIENTE` que armazena o ID externo do marketplace
- Exemplos de valores reais: ML → `"5173115256"`, Shopee → `"220112JFRKN16Y"`, Amazon → `"701-7604684-9217848"`, Magalu → `"LU-1103070502557445"`
- `COALESCE(:marketplace_order_id, sales.marketplace_order_id)` no ON CONFLICT — preserva valor existente se ERP retornar NULL

---

## Arquivos Modificados

### Backend

| Arquivo | Mudanças |
|---|---|
| `backend/app/modules/sales/models.py` | `Sale` + `SaleItem` |
| `backend/app/core/database.py` | `init_db` + `_migrate_sale_items_from_json` |
| `backend/app/core/sync_engine.py` | `_build_sales_query`, dupla escrita, `resync_recent_sales`, bug fix dialect |
| `backend/app/modules/sales/analytics_service.py` | Analytics híbrido + `_get_sale_items_map` |
| `backend/app/modules/finance/marketplace/services.py` | `get_consolidation_preview` + `confirm_consolidation` |
| `backend/app/modules/finance/marketplace/schemas.py` | Schemas de consolidação + mappings |
| `backend/app/modules/finance/marketplace/router.py` | 2 novos endpoints |
| `backend/app/core/scheduler.py` | Job quinzenal + `resync_recent_all_companies` |

### Frontend

| Arquivo | Mudanças |
|---|---|
| `frontend/src/types/marketplace.ts` | Tipos de consolidação |
| `frontend/src/hooks/use-marketplace.ts` | `useConsolidationPreview` + `useConfirmConsolidation` |
| `frontend/src/app/finance/marketplace/page.tsx` | Botão + painel de consolidação inline |
| `frontend/src/components/modules/finance/MarketplaceConsolidationPreview.tsx` | **Novo** — UI completa |

---

## Descobertas Técnicas

- **`INTEGRACAO`** é a coluna do SQL Server com o ID externo do marketplace em `dbo.PEDIDO_MATERIAIS_CLIENTE`
- **Frete é por pedido** nos marketplaces; **comissão é por item** — arquitetura híbrida necessária
- **ERP filtra cancelamentos** no SQL via `NOT LIKE '%Cancel%'` — uma vez na DB local, o registro nunca era atualizado após cancelamento. Resolvido com o job quinzenal
- **Comissão no marketplace** é reportada por pedido (total), não por item individual — distribuída proporcionalmente pelo valor de cada item
- **`_bulk_upsert_sales`** tinha um bug: expressão ternária Python inline com duplo `if` para detectar dialeto PostgreSQL/SQLite — substituída por `if/else` explícito
- **Erros LSP** nos arquivos são falsos positivos do ambiente Windows com SQLModel — o projeto funciona normalmente
