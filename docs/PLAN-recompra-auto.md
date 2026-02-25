# 🔄 PLAN: Recomendação Automática de Recompra

> **Objetivo:** Cruzar a Previsão de Demanda (Forecast 30/60/90d) com o Estoque Atual para gerar automaticamente uma lista de produtos que precisam ser recomprados, com estimativa de quantidade, custo e urgência.

---

## Contexto do Problema

Hoje o gestor precisa:
1. Abrir o módulo de Forecast e verificar SKU por SKU
2. Lembrar de cabeça ou numa planilha quais estão críticos
3. Calcular manualmente quanto comprar e quanto vai custar

**A solução fecha esse ciclo:** O sistema analisa todos os SKUs de uma vez e apresenta uma "Lista de Compras Inteligente" prontas para ação.

---

## Fontes de Dados Existentes

| Fonte | Módulo | Dados Disponíveis |
|-------|--------|-------------------|
| **Forecast** | `forecasting/service.py` | `forecast_30d/60d/90d`, `days_until_stockout`, `risk_level`, `current_stock` |
| **Inventário** | `inventory/models.py` | `quantity`, `reserved`, `sku`, `product_name`, `cost_price` |
| **Compras** | `purchase/models.py` | `unit_final_cost` (CIF real), `product_name`, lead times na timeline da operação |
| **Margem** | `sales/margin_service.py` | `margin_percent`, `category_quadrant` (Stars, Dogs, etc.) |

**Vantagem:** Tudo já existe no banco. Zero integrações externas.

---

## Lógica de Cálculo

```
Para cada SKU com vendas:
  1. forecast_30d    = demanda prevista em 30 dias
  2. estoque_disp    = inventory.quantity - inventory.reserved
  3. gap             = forecast_30d - estoque_disp
  4. Se gap > 0:
     → qtd_sugerida  = gap * 1.2 (margem de segurança 20%)
     → custo_estimado = qtd_sugerida * avg(purchase_item.unit_final_cost)
     → urgencia       = "Crítico" se days_until_stockout < 15
                        "Atenção" se days_until_stockout < 30
                        "Planejável" se days_until_stockout >= 30
  5. Classificar por urgência + volume de receita (Stars primeiro)
```

---

## Arquitetura de Arquivos

```
backend/
  app/modules/purchases/
    repurchase_service.py       [NEW] — Lógica de cruzamento Forecast × Estoque
    repurchase_router.py        [NEW] — GET /api/v1/purchase/repurchase-suggestions

frontend/
  src/api/
    repurchase.ts               [NEW] — Client API
  src/app/purchases/
    repurchase/page.tsx          [NEW] — Página da Lista de Recompra
  src/components/modules/purchases/
    RepurchaseTable.tsx          [NEW] — Tabela com ações
    RepurchaseKPIs.tsx           [NEW] — Cards de resumo (Total Itens, Custo Estimado, Críticos)
```

---

## Task Breakdown

### T1 — Backend: Serviço de Recomendação (`repurchase_service.py`)
- Varrer todos os SKUs com vendas (reusar `_list_skus_with_sales`)
- Para cada SKU: buscar forecast 30d, estoque atual, custo CIF médio
- Calcular gap, quantidade sugerida e custo estimado
- Classificar urgência e ordenar por prioridade
- **Output:** Lista de `RepurchaseSuggestion`

### T2 — Backend: Endpoint (`repurchase_router.py`)
- `GET /api/v1/purchase/repurchase-suggestions`
- Query params opcionais: `horizon` (30/60/90), `min_urgency` (filter)
- Registrar no `main.py`
- **Depends:** T1

### T3 — Frontend: API Client + Tipos (`repurchase.ts`)
- Interface `RepurchaseSuggestion` tipada
- Função `fetchRepurchaseSuggestions()`
- **Depends:** T2

### T4 — Frontend: KPIs de Resumo (`RepurchaseKPIs.tsx`)
- Cards: Total de SKUs para Recompra | Custo Total Estimado | Itens Críticos (< 15d)
- **Depends:** T3

### T5 — Frontend: Tabela com Ações (`RepurchaseTable.tsx`)
- Colunas: Produto, SKU, Estoque Atual, Demanda 30d, Gap, Qtd Sugerida, Custo Estimado, Urgência
- Badge colorido por urgência (🔴 Crítico, 🟡 Atenção, 🟢 Planejável)
- Botão "Adicionar ao Carrinho de Compra" (futuro)
- **Depends:** T3

### T6 — Frontend: Página e Navegação (`page.tsx`)
- Montar KPIs + Tabela na página `/purchases/repurchase`
- Adicionar link na navegação de Purchases
- **Depends:** T4, T5

---

## Dependency Graph

```mermaid
graph LR
    T1[T1: Service] --> T2[T2: Endpoint]
    T2 --> T3[T3: API Client]
    T3 --> T4[T4: KPIs]
    T3 --> T5[T5: Tabela]
    T4 --> T6[T6: Página]
    T5 --> T6
```

---

## Phase X: Verificação

- [ ] Endpoint retorna lista de sugestões com dados reais
- [ ] KPIs calculam corretamente Total / Custo / Críticos
- [ ] Tabela exibe todos os SKUs que precisam de recompra
- [ ] Urgência está corretamente classificada (Crítico/Atenção/Planejável)
- [ ] Página acessível via navegação de Purchases
- [ ] `npx tsc --noEmit` passa sem erros

---

## Estimativa

| Fase | Tempo |
|------|-------|
| Backend (T1 + T2) | ~2h |
| Frontend (T3-T6) | ~2h |
| **Total** | **~4h** |
