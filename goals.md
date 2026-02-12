# Plano — Metas de Vendas (`/sales/goals`)

## Visão Geral

A aba de Metas de Vendas é um wizard de 3 etapas que permite ao usuário planejar metas mensais de volume e definir preços semanais por produto.

**Fluxo de negócio:**
- **Início do mês:** Define apenas a meta de volume de itens por produto
- **Semanalmente:** Define o preço de venda dos produtos (apenas semana vigente editável)

---

## Estrutura Atual

### Wizard de 3 Etapas

| Etapa | Rota | Função |
|-------|------|--------|
| **Lista** | `/sales/goals` | Lista ciclos de metas existentes (ver, editar, remover) |
| **1. Volume Mensal** | `/sales/goals/[period]` | Define meta de volume por produto (unidades/mês) |
| **2. Preço Semanal** | `/sales/goals/[period]/weekly` | Define preço de venda por semana (só semana atual editável) |
| **3. Overview** | `/sales/goals/[period]/overview` | Resumo com KPIs e confirmação final |

### Arquivos Envolvidos

**Frontend — Pages:**
- `frontend/src/app/sales/goals/page.tsx` — Lista de metas
- `frontend/src/app/sales/goals/[period]/page.tsx` — Etapa 1 (volume)
- `frontend/src/app/sales/goals/[period]/weekly/page.tsx` — Etapa 2 (preço)
- `frontend/src/app/sales/goals/[period]/overview/page.tsx` — Etapa 3 (confirmação)

**Frontend — Componentes:**
- `frontend/src/components/modules/sales/goals/GoalPriceSimulator.tsx` — Modal simulador DRE

**Frontend — Hooks:**
- `frontend/src/hooks/use-sales.ts` (linhas 114-148) — `useGoalCycles`, `useGoalByPeriod`, `saveGoal`
- `frontend/src/hooks/use-app-config.ts` — `useFinancialConfigs`

**Frontend — Utils:**
- `frontend/src/lib/date-utils.ts` — `getPeriodsForMonth()`, `getCurrentPeriod()`

**Backend — Models:**
- `backend/app/modules/sales/models.py` — `SmartGoal`, `GoalProduct`

**Backend — Service:**
- `backend/app/modules/sales/goals_service.py` — Lógica de negócio

**Backend — Router:**
- `backend/app/modules/sales/router.py` (linhas 309-365) — Endpoints REST

---

## Data Model

### `SmartGoal` (tabela `smart_goals`)

| Campo | Tipo | Descrição |
|-------|------|-----------|
| `id` | `int` | PK |
| `year` | `int` | Ano (ex: 2026) |
| `month` | `int` | Mês (ex: 2) |
| `target_revenue` | `float` | Faturamento alvo (calculado automaticamente) |
| `target_orders` | `int` | Pedidos alvo |
| `target_items` | `int` | Itens alvo (soma dos volumes) |
| `status` | `str` | `"draft"` / `"active"` / `"completed"` |
| `created_at` | `datetime` | Criado em |
| `updated_at` | `datetime` | Atualizado em |

### `GoalProduct` (tabela `goal_products`)

| Campo | Tipo | Descrição |
|-------|------|-----------|
| `id` | `int` | PK |
| `goal_id` | `int` | FK → `smart_goals.id` |
| `product_code` | `str` | SKU do produto |
| `product_name` | `str` | Nome do produto |
| `target_volume` | `int` | Volume mensal total |
| `weekly_config` | `str` (JSON) | Distribuição semanal: `[{"week": 1, "volume": 50, "price": 100.0}, ...]` |
| `created_at` | `datetime` | Criado em |
| `updated_at` | `datetime` | Atualizado em |

---

## API Endpoints

| Método | Rota | Descrição |
|--------|------|-----------|
| `GET` | `/sales/goals/cycles` | Lista todos os ciclos de metas |
| `GET` | `/sales/goals/{year}/{month}` | Retorna meta + produtos com `weekly_config` parseado |
| `POST` | `/sales/goals/{year}/{month}` | Salva/atualiza meta (body: `{products, status}`) |

---

## Lógica de Negócio

- **Volume:** Planejado mensalmente por produto (etapa 1)
- **Distribuição semanal:** Automática — divisão uniforme, resto na última semana
- **Preço:** Tático e semanal, editável apenas para a semana vigente (etapa 2)
- **Faturamento projetado:** `Σ(volume_i × preço_i)` por semana
- **Persistência:** Backend usa delete-and-recreate para `GoalProduct` (não faz upsert)
- **Semanas:** Calculadas com âncora no período 294 = 07/01/2026

### GoalPriceSimulator (Modal DRE)

Simulador de margem com duas colunas:
- **Contexto:** Dados do mês anterior, intel de mercado, sugestão de preços para marketplaces
- **Simulador:** Input de preço → cálculo em tempo real de CMV, impostos, marketing, frete, margem

---

## Problemas / Pontos de Melhoria Identificados

1. **Dados mockados no GoalPriceSimulator:** CMV fixo (R$ 139,20), dados de concorrência e tendência Prophet são mock
2. **Falta de types/interfaces dedicados:** Frontend usa `any` e interfaces inline — não há `types/goals.ts`
3. **Estratégia delete-and-recreate no backend:** Pode causar perda de histórico e problemas de concorrência
4. **Semanas bloqueadas:** Usuário só pode editar preço da semana atual — sem possibilidade de planejar semanas futuras
5. **Sem validação de schema Pydantic dedicado:** Endpoints usam dicts genéricos
6. **Sem testes:** Nenhum teste unitário ou de integração para goals

---

## Próximos Passos (A Definir)

- [ ] Criar `types/goals.ts` com interfaces tipadas
- [ ] Criar schemas Pydantic dedicados em `schemas.py`
- [ ] Substituir dados mockados do GoalPriceSimulator por dados reais
- [ ] Implementar upsert no backend ao invés de delete-and-recreate
- [ ] Adicionar testes para o fluxo completo
- [ ] _Outros refinamentos a discutir..._
