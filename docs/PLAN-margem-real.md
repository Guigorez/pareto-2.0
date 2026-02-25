# 📊 PLAN: Dashboard de Margem Real por Produto

> **Objetivo:** Cruzar o custo real de importação (CIF + impostos + handling) com o preço de venda praticado para calcular a margem _real_ por SKU — não a teórica, mas a que realmente aconteceu.

---

## Overview

Hoje o ERP possui dois conjuntos de dados ricos, mas **desconectados**:

| Fonte | Tabela | Campo-chave | O que tem |
|-------|--------|-------------|-----------|
| **Compras** | `purchase_item` | `product_name`, `unit_final_cost` | Custo CIF real, impostos, handling, `sale_price`, `margin_contribution` |
| **Vendas** | `sales` | `items` (JSON) | SKU, preço unitário de venda real, canal |
| **Estoque** | `inventory` | `sku`, `quantity` | Estoque atual, custo cadastral |

**O problema:** Ninguém sabe qual produto realmente _dá dinheiro_ depois de todos os custos de importação. O `cost_price` do inventário é genérico; o `unit_final_cost` do purchase_item é o real.

**A solução:** Um endpoint que cruza esses dados e um dashboard visual que classifica os produtos numa **Matriz de Oportunidades** (Volume × Margem).

---

## Project Type

**WEB** — Nova aba dentro do módulo Sales existente.

---

## Success Criteria

- [ ] Endpoint retorna lista de produtos com: custo CIF médio, preço venda médio, margem R$, margem %, volume vendido
- [ ] Tabela ordenável no frontend com todas as colunas acima
- [ ] Scatter Plot (Recharts) com quadrantes Stars / Dogs / Question Marks
- [ ] Nova aba "Margem Real" visível no `SalesNav.tsx`
- [ ] Dados reais do banco (não mockados)

---

## Tech Stack

| Camada | Tecnologia | Já existe? |
|--------|-----------|------------|
| Backend | FastAPI + SQLAlchemy async | ✅ |
| Frontend | Next.js + Tailwind + Recharts | ✅ |
| DB | SQLite (pareto_app.db) | ✅ |

**Zero dependências novas. Zero migrations.**

---

## Estratégia de Cruzamento de Dados

### Fonte 1: Custo Real (purchase_item)

```python
# Campos relevantes por item importado:
product_name        # Nome do produto
unit_final_cost     # Custo unitário FINAL (FOB + frete + impostos + handling) em BRL
sale_price          # Preço de venda cadastrado na planilha de importação
quantity            # Qtd importada
margin_contribution # Margem de contribuição já calculada pela planilha
margin_contribution_percent  # % MC
```

### Fonte 2: Vendas Reais (sales.items)

```python
# Campo `items` é um JSON string com array:
# [{"sku": "ABC123", "name": "Saco Boxe", "quantity": 2, "unit_price": 89.90, "total": 179.80}, ...]
```

### Lógica do Cruzamento

```
1. Agrupar purchase_items por product_name
   → custo_medio = AVG(unit_final_cost)
   → qtd_importada = SUM(quantity)

2. Parsear sales.items JSON, agrupar por product_name
   → preco_venda_medio = AVG(unit_price)
   → volume_vendido = SUM(quantity)
   → receita_total = SUM(total)

3. JOIN por product_name (fuzzy match se necessário, exact match primeiro)
   → margem_real = preco_venda_medio - custo_medio
   → margem_pct = (margem_real / preco_venda_medio) * 100

4. Classificar nos quadrantes:
   → Stars:          volume > mediana AND margem% > mediana
   → Cash Cows:      volume < mediana AND margem% > mediana
   → Question Marks: volume > mediana AND margem% < mediana
   → Dogs:           volume < mediana AND margem% < mediana
```

> **⚠️ Risco:** O match entre `purchase_item.product_name` e o nome dentro do JSON de `sales.items` pode não ser exato. Fallback: match parcial por LIKE ou Levenshtein distance. Para V1, usar match exato e exibir "não cruzado" para os que não casarem.

---

## File Structure

```
backend/
  app/modules/sales/
    margin_router.py          [NEW] — Endpoint GET /api/v1/sales/margin-analysis
    margin_service.py         [NEW] — Lógica de cruzamento e cálculo

frontend/
  src/app/sales/margin/
    page.tsx                  [NEW] — Página do dashboard de margem
  src/components/modules/sales/
    MarginTable.tsx            [NEW] — Tabela ordenável
    MarginScatterPlot.tsx      [NEW] — Gráfico de bolhas (Recharts)
    SalesNav.tsx               [MODIFY] — Adicionar aba "Margem Real"
  src/api/
    margin.ts                  [NEW] — Client API
```

---

## Task Breakdown

### T1 — Backend: Service de cruzamento de dados
**Agent:** `backend-specialist` | **Skill:** `api-patterns`
- **INPUT:** Tabelas `purchase_item`, `sales`, `inventory`
- **OUTPUT:** Função `calculate_margin_analysis()` retornando lista de produtos com margem
- **VERIFY:** Unit test com dados mockados retorna cálculos corretos

### T2 — Backend: Endpoint GET /sales/margin-analysis
**Agent:** `backend-specialist` | **Skill:** `api-patterns`
- **INPUT:** Service do T1
- **OUTPUT:** Router com endpoint retornando JSON paginado
- **VERIFY:** `curl /api/v1/sales/margin-analysis` retorna dados reais
- **Depends:** T1

### T3 — Frontend: API client + tipos TypeScript
**Agent:** `frontend-specialist` | **Skill:** `clean-code`
- **INPUT:** Contrato do endpoint T2
- **OUTPUT:** `margin.ts` com `fetchMarginAnalysis()` e interfaces tipadas
- **VERIFY:** Compilação TypeScript sem erros
- **Depends:** T2

### T4 — Frontend: Tabela ordenável de margem
**Agent:** `frontend-specialist` | **Skill:** `frontend-design`
- **INPUT:** Dados do T3
- **OUTPUT:** `MarginTable.tsx` com colunas: Produto, Custo CIF, Preço Venda, Margem R$, Margem %, Volume, Quadrante
- **VERIFY:** Tabela renderiza com dados reais, sorting funciona
- **Depends:** T3

### T5 — Frontend: Scatter Plot (Matriz de Oportunidades)
**Agent:** `frontend-specialist` | **Skill:** `frontend-design`
- **INPUT:** Dados do T3
- **OUTPUT:** `MarginScatterPlot.tsx` com Recharts ScatterChart, quadrantes coloridos, tooltips
- **VERIFY:** Gráfico renderiza com pontos posicionados corretamente
- **Depends:** T3

### T6 — Frontend: Página e navegação
**Agent:** `frontend-specialist` | **Skill:** `clean-code`
- **INPUT:** Componentes T4 + T5
- **OUTPUT:** `page.tsx` montando a tela + aba "Margem Real" no `SalesNav.tsx`
- **VERIFY:** Navegar para `/sales/margin` exibe o dashboard completo
- **Depends:** T4, T5

---

## Dependency Graph

```mermaid
graph LR
    T1[T1: Service] --> T2[T2: Endpoint]
    T2 --> T3[T3: API Client]
    T3 --> T4[T4: Tabela]
    T3 --> T5[T5: Scatter Plot]
    T4 --> T6[T6: Página + Nav]
    T5 --> T6
```

---

## Phase X: Verificação Final

- [ ] Endpoint retorna dados reais (não mockados)
- [ ] Tabela exibe todos os produtos cruzados
- [ ] Scatter Plot renderiza com quadrantes visuais
- [ ] Aba "Margem Real" aparece no SalesNav
- [ ] `npx tsc --noEmit` passa sem erros
- [ ] Margem calculada bate com cálculo manual de 2-3 produtos

---

## Estimativa

| Fase | Tempo |
|------|-------|
| Backend (T1 + T2) | ~1.5h |
| Frontend (T3-T6) | ~2.5h |
| **Total** | **~4h** |
