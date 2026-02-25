# 📊 PLAN: Análise ABC/XYZ de Estoque

> **Objetivo:** Classificar automaticamente todos os SKUs com vendas usando a metodologia **ABC** (Pareto de receita) e **XYZ** (variabilidade de demanda), gerando uma **Matriz 3×3** com recomendações estratégicas de gestão de estoque.

---

## Contexto do Problema

Hoje a classificação ABC existe no frontend (`/sales/inventory`, aba "Analytics") mas apresenta dois problemas:
1. **ABC baseado em valor de estoque** (stock × cost) — o correto é baseado em **receita de vendas**
2. **Não existe o eixo XYZ** — não há cálculo de variabilidade/previsibilidade da demanda
3. **Sem matriz cruzada** — não há recomendação estratégica por quadrante (AX, BY, CZ, etc.)

A solução entrega uma análise completa que responde: *"Quais produtos são vitais e previsíveis (AX = estoque alto, recompra automática), quais são erráticos e irrelevantes (CZ = avaliar descontinuar)?"*

---

## Fontes de Dados Disponíveis

| Dado | Fonte | Campo |
|------|-------|-------|
| Receita por produto | `Sale.items` (JSON) | `item.total`, `item.name`, `item.code` |
| Data da venda | `Sale.issue_date` | Para calcular séries semanais |
| Estoque atual | `Inventory` | `quantity`, `reserved`, `sku`, `product_name` |
| Custo | `Inventory.cost_price` | Para valor de estoque |
| Custo CIF real | `PurchaseItem.unit_final_cost` | Para margem real (já temos no margin_service) |

> **Tudo já existe no banco.** Zero migrations necessárias.

---

## Lógica de Cálculo

### ABC (Pareto de Receita)
```
1. Agregar receita total por produto nos últimos 6 meses
2. Ordenar do maior para o menor
3. Calcular % acumulada
4. Classificar:
   - A = top 80% da receita acumulada (~20% dos SKUs)
   - B = próximos 15% da receita acumulada (~30% dos SKUs)
   - C = restante 5% da receita (~50% dos SKUs)
```

### XYZ (Coeficiente de Variação — CV)
```
1. Para cada produto, calcular vendas semanais nos últimos 6 meses
2. Calcular o CV = (desvio_padrão / média) × 100
3. Classificar:
   - X = CV < 50%  (demanda estável, previsível)
   - Y = 50% ≤ CV < 100% (demanda moderada)
   - Z = CV ≥ 100% (demanda errática, imprevisível)
```

### Matriz 3×3 (Estratégia)
```
           X (Estável)              Y (Moderada)             Z (Errática)
  A   ⭐ Estoque alto,           📊 Estoque médio,          ⚡ Estoque sob
      recompra automática       monitorar quinzenal        demanda com buffer

  B   📦 Estoque médio,         🔄 Revisar quinzenal       📉 Sob demanda
      recompra periódica

  C   📋 Estoque mínimo         🗑️ Sob demanda             ❌ Avaliar
                                                           descontinuar
```

---

## Arquitetura de Arquivos

### Backend

#### [NEW] `backend/app/modules/inventory/abc_xyz_service.py`
Serviço que:
- Agrega vendas por produto dos últimos 6 meses (reutiliza `_parse_sale_items` do `analytics_service.py`)
- Calcula a curva ABC por receita acumulada
- Calcula vendas semanais por produto e o CV (coeficiente de variação) para XYZ
- Cruza ABC × XYZ para gerar a classificação final
- Retorna lista de `ABCXYZClassification`

#### [NEW] `backend/app/modules/inventory/abc_xyz_router.py`
- `GET /api/v1/inventory/abc-xyz-analysis`
- Query params: `months` (default 6), `abc_a_threshold` (default 80), `abc_b_threshold` (default 95)
- Registrar no `main.py`

### Frontend

#### [NEW] `frontend/src/api/abc-xyz.ts`
- Interface `ABCXYZProduct` tipada
- Função `fetchABCXYZAnalysis(months?: number)`

#### [NEW] `frontend/src/components/modules/inventory/ABCXYZMatrix.tsx`
- Grid visual 3×3 colorido mostrando a contagem de SKUs por quadrante
- Clique num quadrante filtra a tabela abaixo

#### [NEW] `frontend/src/components/modules/inventory/ABCXYZTable.tsx`
- Tabela com colunas: Produto, SKU, Receita 6M, Vol. Semanal Médio, CV%, Classe ABC, Classe XYZ, Estratégia
- Badges coloridos (A=verde, B=amarelo, C=cinza / X=azul, Y=laranja, Z=vermelho)
- Filtro por quadrante vindo da matriz

#### [MODIFY] `frontend/src/app/sales/inventory/page.tsx`
- Adicionar nova aba "ABC/XYZ" ao componente de Tabs (junto com "Catálogo" e "Analytics")
- Renderizar os componentes `ABCXYZMatrix` e `ABCXYZTable` dentro dessa aba

#### [MODIFY] `frontend/src/components/layout/SecondaryHeader.tsx`
- Adicionar aba "ABC/XYZ" no toggle do módulo de Inventário (junto a Catálogo e Analytics)

---

## Task Breakdown

### T1 — Backend: Serviço ABC/XYZ (`abc_xyz_service.py`)
- Agregar receita por produto (6 meses, reutilizando `AnalyticsService._parse_sale_items`)
- Calcular vendas semanais → média e desvio padrão → CV
- Classificar ABC e XYZ
- Gerar recomendação estratégica por quadrante
- **Output:** Lista de `ABCXYZProduct`

### T2 — Backend: Endpoint (`abc_xyz_router.py`)
- `GET /api/v1/inventory/abc-xyz-analysis`
- Registrar no `main.py`
- **Depends:** T1

### T3 — Frontend: API Client + Tipos (`abc-xyz.ts`)
- Interface TypeScript para `ABCXYZProduct`
- Função `fetchABCXYZAnalysis()`
- **Depends:** T2

### T4 — Frontend: Matriz Visual 3×3 (`ABCXYZMatrix.tsx`)
- Grid de cards coloridos por quadrante
- Contagem de SKUs e valor de estoque por quadrante
- Clique para filtrar tabela
- **Depends:** T3

### T5 — Frontend: Tabela Detalhada (`ABCXYZTable.tsx`)
- Tabela com todas as classificações e métricas
- Badges de urgência e estratégia
- **Depends:** T3

### T6 — Frontend: Integração na Página de Inventário
- Nova aba "ABC/XYZ" no componente de Tabs EM `/sales/inventory`
- Adicionar aba no `SecondaryHeader.tsx`
- **Depends:** T4, T5

---

## Dependency Graph

```mermaid
graph LR
    T1[T1: Service] --> T2[T2: Router]
    T2 --> T3[T3: API Client]
    T3 --> T4[T4: Matriz 3x3]
    T3 --> T5[T5: Tabela]
    T4 --> T6[T6: Página]
    T5 --> T6
```

---

## Phase X: Verificação

- [ ] Endpoint retorna classificação ABC/XYZ com dados reais
- [ ] ABC está correto (top 80% receita = classe A)
- [ ] CV calculado corretamente (desvio_padrão / média × 100)
- [ ] Matriz 3×3 exibe contagem correta por quadrante
- [ ] Tabela mostra todos os SKUs com classificação
- [ ] Aba "ABC/XYZ" acessível na página de Inventário
- [ ] `npx tsc --noEmit` passa sem erros

---

## Estimativa

| Fase | Tempo |
|------|-------|
| Backend (T1 + T2) | ~2h |
| Frontend (T3-T6) | ~2h |
| **Total** | **~4h** |
