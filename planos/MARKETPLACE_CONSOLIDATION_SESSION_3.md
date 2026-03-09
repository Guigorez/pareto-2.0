# Marketplace Consolidation — Sessão 3 (próxima)

## Estado atual do projeto (2026-03-08, pós-sessão 2)

### O que está funcionando

| Funcionalidade | Status |
|---|---|
| Sync novo com `INTEGRACAO` / `marketplace_order_id` | ✅ Endpoint `POST /sales/sync/resync-range` |
| Filtro de cancelados (STATUS + POSICAO + POSICAO_API) | ✅ Em `sync_engine.py` |
| Matching exato por `marketplace_order_id` (sem fuzzy) | ✅ Em `marketplace/services.py` |
| Bug de `sale_items` duplicados corrigido | ✅ Migration `b3c4d5e6f7a8` + upsert `ON CONFLICT` |
| Shopee fevereiro 280/280 matched | ✅ Validado |
| Mercado Livre 14/14 matched | ✅ Validado |
| `sale_items` analytics = `Sale.total_value` (R$971.236,85) | ✅ Verificado após migration |

### Arquivos-chave

| Arquivo | Papel |
|---|---|
| `backend/app/core/sync_engine.py` | Sync novo (traz INTEGRACAO, popula marketplace_order_id, upsert sale_items) |
| `backend/app/modules/sales/sync_router.py` | Endpoints de sync incluindo `/resync-range` |
| `backend/app/modules/finance/marketplace/services.py` | Matching exato + consolidação |
| `backend/app/modules/sales/analytics_service.py` | Dashboard analytics (usa sale_items) |
| `backend/alembic/versions/b3c4d5e6f7a8_upsert_sale_items_by_code.py` | Migration: dedup + unique index (sale_id, code) |
| `frontend/src/components/modules/finance/MarketplaceConsolidationPreview.tsx` | Tela de preview da consolidação |
| `frontend/src/types/marketplace.ts` | Tipos TypeScript do marketplace |

### Regras do projeto
- `company_id = request.state.company["id"]` (multi-tenancy)
- `session: AsyncSession = Depends(get_tenant_db)`
- Serviços com métodos estáticos
- React Query no frontend, Shadcn/UI
- Proibido `any` e hex hardcoded
- Erros LSP no Windows são falsos positivos — ignorar
- Company ID de dev: **2**
- Banco: PostgreSQL (prod) + SQLite dev em `backend/pareto_app.db`

---

## Pendências por prioridade

### ALTA — Validação funcional do fluxo de consolidação

#### 1. Validar Magalu pós-remoção do fuzzy match
A planilha do Magalu tinha 7 registros com 71.4% de match antes. Após a remoção do fuzzy e o re-sync com `marketplace_order_id`, precisa verificar se chegou a 100%.

**O que fazer:**
- Verificar no banco se os pedidos Magalu têm `marketplace_order_id` populado
- Reprocessar o upload do Magalu via `POST /finance/marketplace/preview`
- Confirmar que os 7 registros chegam a 100% de match exato

#### 2. Testar `confirm_consolidation` end-to-end
O fluxo de confirmação escreve `real_freight` na `Sale` e `real_commission` no `SaleItem`. Nunca foi validado com dados reais após as mudanças das últimas duas sessões.

**O que fazer:**
- Subir o servidor local
- Fazer upload de uma planilha (Shopee ou ML)
- Ir até o preview → confirmar consolidação
- Verificar no banco:
  ```sql
  SELECT s.marketplace_order_id, s.real_freight, s.consolidated_at,
         si.real_commission, si.consolidated_at
  FROM sales s
  JOIN sale_items si ON si.sale_id = s.id
  WHERE s.consolidated_at IS NOT NULL
  ORDER BY s.consolidated_at DESC
  LIMIT 10;
  ```
- Confirmar que o analytics passa a usar `real_commission` em vez de estimado para esses pedidos

---

### MÉDIA — Melhorias de produto

#### 3. Dashboard: indicador de cobertura de consolidação
O analytics atual soma `total_value` / `real_commission` de TODOS os pedidos sem distinguir consolidados de estimados. O usuário não sabe que % da receita tem dados reais vs estimados.

**O que adicionar:**
- No endpoint `GET /sales/dashboard` (ou em endpoint separado): retornar dois agregados:
  - `consolidated_revenue`: soma de pedidos onde `Sale.consolidated_at IS NOT NULL`
  - `total_revenue`: soma total
  - `coverage_pct`: `consolidated_revenue / total_revenue * 100`
- No frontend (`dashboard` ou tela de marketplace): badge/chip mostrando ex: "68% consolidado"

#### 4. Histórico de uploads — badge "já consolidado"
A tela de uploads do marketplace não indica quais períodos já foram confirmados. O usuário pode re-fazer upload do mesmo mês sem saber.

**O que adicionar:**
- Na listagem de uploads (`GET /finance/marketplace/uploads`): incluir campo `confirmed_count` (quantos sales desse upload têm `consolidated_at IS NOT NULL`)
- No frontend: mostrar badge verde "Confirmado" quando `confirmed_count == total_matched`, amarelo "Parcial" quando parcial

#### 5. Reconciliação ERP vs planilha (gap report)
Para a Shopee em fevereiro: 384 pedidos no ERP, 280 na planilha. Os 104 restantes estão "READY_TO_SHIP" — em trânsito. Não há forma de saber quais já foram entregues e pagos sem outra planilha mais atualizada.

**O que adicionar:**
- Endpoint `GET /finance/marketplace/gap-report?marketplace=shopee&month=2026-02`: retorna lista de pedidos no ERP sem match na planilha, agrupados por `POSICAO_API`
- Frontend: tela simples ou modal mostrando esse gap, com explicação ("estes pedidos ainda não aparecem no relatório financeiro da Shopee")

---

### BAIXA — Limpeza técnica

#### 6. Depreciar sync legado
`POST /sales/sync/bulk` e `POST /sales/sync/{year}` usam `sync_service.py` → `erp_repository.py`, que não traz `INTEGRACAO` e não popula `marketplace_order_id`. Isso significa que qualquer sync feito por esses endpoints vai criar pedidos sem `marketplace_order_id`, impossibilitando o match.

**O que fazer:**
- Opção A: redirecionar esses endpoints para o `sync_engine.py` (mais trabalhoso, risco de regressão)
- Opção B: adicionar header de aviso na resposta e documentar como deprecated
- Opção C: remover os endpoints completamente (breaking change — verificar se o scheduler ou frontend os usa)

#### 7. Remover `match_score` do schema
O campo `match_score` ainda existe em `ConsolidationMatch` e é sempre `1.0` (hardcoded desde a remoção do fuzzy). Pode ser removido do schema TypeScript e do modelo Python em uma limpeza futura.

**Arquivos afetados:**
- `frontend/src/types/marketplace.ts` — remover `match_score` do tipo
- `backend/app/modules/finance/marketplace/services.py` — remover do `ConsolidationMatch`
- `backend/app/modules/finance/marketplace/router.py` — verificar se é retornado na resposta

---

## Prompt para nova sessão de IA

Cole o texto abaixo no início de uma nova conversa:

---

```
Você está trabalhando no projeto Pareto ERP — sistema de gestão para e-commerce
com backend FastAPI (Python) + frontend React/TypeScript + banco PostgreSQL (prod) /
SQLite (dev).

## Regras do projeto
- multi-tenancy: company_id = request.state.company["id"]
- padrão de sessão: session: AsyncSession = Depends(get_tenant_db)
- serviços com métodos estáticos
- React Query no frontend, Shadcn/UI
- proibido `any` e hex hardcoded no frontend
- erros LSP no Windows são falsos positivos (SQLModel/pandas) — ignorar
- company_id de dev = 2
- banco dev: backend/pareto_app.db (SQLite)

## O que foi feito até agora

Implementamos a consolidação financeira de marketplaces: cruzar dados de vendas do
ERP com relatórios financeiros de frete e comissão das planilhas dos marketplaces
(Shopee, Mercado Livre, Magalu).

### Fluxo implementado
1. Upload de planilha → POST /finance/marketplace/upload
2. Preview do matching → POST /finance/marketplace/preview (match exato por marketplace_order_id)
3. Confirmação → POST /finance/marketplace/confirm
   - Grava real_freight em Sale
   - Grava real_commission em SaleItem

### Correções feitas nesta e na sessão anterior
- Remoção do fuzzy match: matching agora 100% exato por marketplace_order_id
- Filtro de cancelados expandido: STATUS + POSICAO + POSICAO_API no sync_engine.py
- Novo endpoint POST /sales/sync/resync-range (sync engine novo, traz INTEGRACAO/marketplace_order_id)
- Bug crítico corrigido: sale_items duplicados inflavam analytics em ~R$53k
  - Migration b3c4d5e6f7a8: limpou duplicatas + criou UNIQUE INDEX (sale_id, code)
  - sync_engine._upsert_sale_items: substituído DELETE+INSERT por INSERT ON CONFLICT DO UPDATE
    - Campos de consolidação (real_commission, consolidated_at, consolidation_upload_id)
      NUNCA são tocados pelo sync — pertencem ao fluxo de consolidação
  - Dois tipos de duplicata foram encontrados e limpos:
    a) consolidado + não-consolidado (bug do re-sync)
    b) dois não-consolidados (bug do sync legado rodando múltiplas vezes)

### Estado atual do banco dev
- Analytics total = Sale.total_value = R$971.236,85 (sem divergência)
- UNIQUE INDEX uq_sale_items_sale_code criado em (sale_id, code)
- Shopee fev: 280/280 matched; ML: 14/14 matched; Magalu: pendente validação

## Arquivos-chave
- backend/app/core/sync_engine.py — sync engine (_upsert_sale_items usa ON CONFLICT)
- backend/app/modules/sales/sync_router.py — endpoints de sync
- backend/app/modules/finance/marketplace/services.py — matching + consolidação
- backend/app/modules/sales/analytics_service.py — dashboard (get_top_products_v2)
- backend/alembic/versions/b3c4d5e6f7a8_upsert_sale_items_by_code.py — última migration
- frontend/src/components/modules/finance/MarketplaceConsolidationPreview.tsx
- frontend/src/types/marketplace.ts

## Próximas tarefas (por prioridade)

### ALTA
1. Validar Magalu: verificar se pedidos Magalu têm marketplace_order_id no banco,
   reprocessar upload e confirmar 100% match exato (estava em 71.4% com fuzzy).

2. Testar confirm_consolidation end-to-end: subir servidor, fazer upload de planilha
   Shopee ou ML, confirmar consolidação e verificar no banco que real_freight (em sales)
   e real_commission (em sale_items) foram gravados corretamente. Confirmar que analytics
   usa real_commission real para pedidos consolidados (não mais a estimativa).

### MÉDIA
3. Dashboard — cobertura de consolidação: adicionar ao GET /sales/dashboard os campos
   consolidated_revenue, total_revenue e coverage_pct (% receita com dados reais).
   Mostrar no frontend como badge ou chip.

4. Histórico de uploads — badge confirmado: na listagem de uploads incluir confirmed_count
   (sales com consolidated_at IS NOT NULL). Badge verde "Confirmado" / amarelo "Parcial".

5. Gap report Shopee: endpoint GET /finance/marketplace/gap-report?marketplace=shopee&month=2026-02
   retornando pedidos no ERP sem match na planilha, agrupados por POSICAO_API.

### BAIXA
6. Depreciar sync legado (POST /sales/sync/bulk e /sync/{year}): não trazem INTEGRACAO,
   deixam marketplace_order_id NULL. Decidir: redirect, deprecated header ou remoção.

7. Remover match_score do schema (sempre 1.0 hardcoded). Limpar de marketplace.ts,
   services.py e router.py do marketplace.
```
