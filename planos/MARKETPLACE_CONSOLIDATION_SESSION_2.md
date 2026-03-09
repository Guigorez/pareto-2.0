# Marketplace Consolidation — Sessão 2 (2026-03-08)

## Objetivo da sessão

Continuar a implementação da consolidação financeira de marketplaces iniciada na Sessão 1.
O foco foi: corrigir o matching (eliminar Fuzzy forçado), resolver pedidos fantasma e limpar cancelados incorretamente sincronizados.

---

## 1. Contexto herdado da Sessão 1

Ao iniciar a sessão, o sistema tinha 8 fases implementadas e os seguintes problemas confirmados:

| Problema | Causa raiz |
|----------|-----------|
| Maioria dos matches eram "Fuzzy 70%" | O endpoint `/sales/sync/bulk` usava o **sync legado** que não traz a coluna `INTEGRACAO` do ERP, deixando `marketplace_order_id` NULL |
| Pedidos cancelados incluídos no banco | O filtro de cancelamento só olhava `STATUS`, ignorando a coluna `POSICAO` do ERP |
| Fuzzy match casava pedidos errados | O fallback por data+valor+SKU casava pedidos sem correspondência com registros aleatórios da planilha |

---

## 2. O que foi feito nesta sessão

### 2.1 Endpoint para re-sync com o engine novo

**Arquivo:** `backend/app/modules/sales/sync_router.py`

Criado endpoint `POST /sales/sync/resync-range` que chama `sync_sales_range()` do `sync_engine.py`
(o engine novo, que traz a coluna `INTEGRACAO` e popula `Sale.marketplace_order_id`).

O endpoint existente `POST /sales/sync/bulk` usava o **sync legado** (`sync_service.py` → `erp_repository.py`)
que não busca `INTEGRACAO`. O novo endpoint resolve isso sem quebrar nada existente.

**Parâmetros:**
- `start_date: date` — data inicial (ex: `2024-01-01`)
- `end_date: date` — data final (ex: `2025-12-31`)

**Validações:**
- `start_date <= end_date`
- Máximo de 3 anos de intervalo

**Padrão seguido:** idêntico ao `POST /sync/trigger` existente — `BackgroundTasks` + `company_context` ContextVar.

```
POST /sales/sync/resync-range?start_date=2024-01-01&end_date=2025-12-31
```

---

### 2.2 Correção do filtro de cancelamento no sync (feita pela outra IA)

**Arquivo:** `backend/app/core/sync_engine.py`

O filtro original excluía cancelados apenas via `STATUS LIKE '%Cancel%'`, mas pedidos como o #2619
estavam com `STATUS = NULL` e `POSICAO = 'CANCELADO'` — passando pelo filtro indevidamente.

**Fix:** Filtro expandido para cobrir `STATUS`, `POSICAO` e `POSICAO_API`.

**Resultado:** 99 pedidos cancelados foram removidos do banco local da Novoon (2025 em diante)
que estavam incorretamente sincronizados. Sendo 89 da Shopee e os demais de ML/Magalu.

---

### 2.3 Remoção do fuzzy match forçado

**Arquivo:** `backend/app/modules/finance/marketplace/services.py`

**Problema confirmado com dados reais:**
- Pedido #2619 estava CANCELADO no ERP (`POSICAO: CANCELADO`, `DTCANCELAMENTO: 05/02/2026`)
- O fuzzy match casou esse pedido cancelado com um registro real da planilha
- O pedido #2892 (`marketplace_order_id: 260226QUEKE0FM`) não constava na planilha porque a
  planilha só exporta pedidos **concluídos** — o pedido estava `READY_TO_SHIP`

**Decisão de design:** O ERP é a fonte da verdade (mãe). A planilha valida/complementa.
Pedidos do ERP sem match na planilha ficam como "possivelmente cancelados" — não forçar match.

**Mudanças no `services.py`:**
- Removido índice `records_by_month_sku` (era usado só pelo fuzzy)
- Removido bloco fuzzy completo (~50 linhas): SKU candidates, value candidates, score calculation
- Removidas variáveis `match_type = "fuzzy"` e `match_score = 0.0` do loop
- Match agora é exclusivamente por `marketplace_order_id` (exato)
- Valores hardcoded no `ConsolidationMatch`: `match_type="exact"`, `match_score=1.0`
- Import `Tuple` removido (não era mais usado)

**Lógica resultante:**
```python
# Antes: ~80 linhas com fuzzy
# Depois: 5 linhas limpas
best_record = None
if sale.marketplace_order_id and sale.marketplace_order_id in records_by_order:
    best_record = records_by_order[sale.marketplace_order_id]

if best_record is None:
    continue  # vai para unmatched_sales (possivelmente cancelado)
```

---

### 2.4 Simplificação da UI

**Arquivo:** `frontend/src/components/modules/finance/MarketplaceConsolidationPreview.tsx`

Badge de match simplificado — sempre mostra "Exato" (verde). Removida a lógica condicional
que mostrava "Fuzzy 69%", "Fuzzy 70%", etc.

**Arquivo:** `frontend/src/types/marketplace.ts`

`match_type` simplificado de `"exact" | "fuzzy"` para `"exact"`.

---

## 3. Resultado da validação

Após o re-sync com o endpoint novo + correções:

| Upload | Antes | Depois |
|--------|-------|--------|
| Shopee (Upload #3, 280 registros) | 265 matched (mix Exato/Fuzzy) + 26 ghost | 280/280 Exato |
| Mercado Livre (14 registros) | 100% | 100% |
| Magalu (7 registros) | 71.4% | A validar |

---

## 4. Descobertas importantes sobre o ERP

### Lifecycle dos pedidos Shopee (2025+)

| Estado | Total | Shopee | ML | Amazon | Magalu |
|--------|-------|--------|-----|--------|--------|
| PRONTO_ENVIO (READY_TO_SHIP) | 2506 | 2506 | 0 | 0 | 0 |
| CANCELADO | 99 | 89 | 6 | 0 | 1 |
| Unshipped | 156 | 0 | 0 | 0 | 156 |
| invoice_pending | 117 | 0 | 117 | 0 | 0 |
| approved | 101 | 0 | 0 | 101 | 0 |
| Outros (Buffered/Ready to Print) | 75 | 0 | 69 | 4 | 2 |

**Implicação crítica:** O ERP **nunca atualiza** `POSICAO_API` da Shopee para "SHIPPED" ou "DELIVERED"
após o faturamento. Virtualmente todos os pedidos Shopee ficam eternamente como `READY_TO_SHIP`.
Isso torna inviável usar `POSICAO_API` para distinguir "concluído" de "a enviar" na Shopee.

A fonte de verdade para "pedido concluído Shopee" é o **relatório financeiro da Shopee** —
que só inclui pedidos entregues e pagos.

### Por que a planilha Shopee tinha 280 e o ERP tinha 384 pedidos em fevereiro

A planilha exportada da Shopee só incluía pedidos **concluídos** (entregues + pagos).
Os ~104 pedidos restantes eram `READY_TO_SHIP` — ainda em trânsito ou aguardando postagem.
Não é bug do sistema — é a realidade operacional.

---

## 5. Arquitetura: dois sistemas de sync

O projeto tem dois sync engines completamente diferentes:

| | Sync legado | Sync novo |
|---|---|---|
| **Arquivo** | `sync_service.py` → `erp_repository.py` | `sync_engine.py` |
| **Traz `INTEGRACAO`?** | **NÃO** | **SIM** |
| **Popula `marketplace_order_id`?** | **NÃO** | **SIM** |
| **Endpoints HTTP** | `POST /sales/sync/bulk`, `POST /sales/sync/{year}` | `POST /sales/sync/resync-range` (novo), scheduler automático |
| **Dupla escrita `sale_items`?** | **NÃO** | **SIM** |
| **Trata cancelados?** | Só via `STATUS` | Via `STATUS` + `POSICAO` + `POSICAO_API` |

---

## 6. Arquivos modificados nesta sessão

| Arquivo | Mudança |
|---------|---------|
| `backend/app/modules/sales/sync_router.py` | Novo endpoint `POST /resync-range` |
| `backend/app/core/sync_engine.py` | Filtro de cancelamento expandido (STATUS + POSICAO + POSICAO_API); batching robusto para SQLite |
| `backend/app/modules/finance/marketplace/services.py` | Remoção completa do fuzzy match; matching agora só exato |
| `frontend/src/components/modules/finance/MarketplaceConsolidationPreview.tsx` | Badge simplificado para "Exato" |
| `frontend/src/types/marketplace.ts` | `match_type: "exact"` (sem union com `"fuzzy"`) |

---

## 7. Pendências para próximas sessões

### Alta prioridade

| Item | Descrição |
|------|-----------|
| **Validar Magalu pós-mudanças** | Reprocessar o upload do Magalu e confirmar que o matching continua 100% após remoção do fuzzy |
| **Testar confirm_consolidation end-to-end** | Confirmar que a gravação de `real_freight` e `real_commission` está funcionando corretamente no banco |

### Média prioridade

| Item | Descrição |
|------|-----------|
| **Gap de pedidos Shopee** | Investigar sistematicamente a diferença entre pedidos no ERP e pedidos no relatório financeiro da Shopee. Criar um relatório de reconciliação (ERP vs planilha) dentro do próprio sistema |
| **Dashboard — receita consolidada vs estimada** | O analytics atual soma `total_value` de todos os pedidos sem distinguir dados reais (consolidados) de estimados. Adicionar indicador visual ou filtro por `consolidated_at IS NOT NULL` |
| **Histórico de uploads** | A tela de marketplace não mostra quais períodos já foram consolidados. Adicionar badge/indicador de "já consolidado" por mês/marketplace |

### Baixa prioridade

| Item | Descrição |
|------|-----------|
| **Depreciar sync legado** | Os endpoints `POST /sales/sync/bulk` e `POST /sales/sync/{year}` usam o sync legado que não traz `INTEGRACAO`. Redirecionar para o sync novo ou marcar como deprecated |
| **KPI "Pedidos a enviar"** | Não é viável com os dados atuais (Shopee nunca atualiza `POSICAO_API`). Revisitar se o ERP melhorar os status, ou se for possível cruzar com dados de logística |
| **Normalização de `match_score`** | O campo ainda existe no schema (`match_score: 1.0` hardcoded). Pode ser removido do schema em uma limpeza futura |
