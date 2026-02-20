# PLAN: Reestruturação da Aba Goals

## Contexto
A aba de metas mensais precisa de 3 melhorias específicas na tela **Meta Mensal** (`/sales/goals/[period]`).

---

## Mudanças Solicitadas

### 1. Seletor de Mês ao criar a meta
**Problema atual:** O mês é hardcoded a partir da URL (`period`). O botão "Nova Meta" na listagem sempre navega para o próximo mês automaticamente, sem permitir escolha.

**Solução:**
- Adicionar um **select/dropdown de mês** no header da página de Meta Mensal, ao lado do badge atual `2026/03 • 4 semanas`.
- Quando o usuário trocar o mês, redirecionar para `/sales/goals/{novo-periodo}`.
- O select deve listar os próximos 6 meses a partir do atual.

**Arquivo:** [page.tsx](file:///c:/Users/MatheusSampaio/Documents/Pareto%202.0/frontend/src/app/sales/goals/%5Bperiod%5D/page.tsx) (linhas 180-188)

---

### 2. Duas Novas Colunas na Tabela

#### Coluna "Vendas Mês Passado"
- Mostrar a **quantidade total de itens vendidos** do produto no mês anterior ao selecionado.
- **NÃO** é quantidade de pedidos — é a soma de `quantity` dos itens de venda.
- Fonte dos dados: tabela `sales`, campo `items` (JSON), filtrando pelo mês anterior e agrupando por `product_code`/SKU.

#### Coluna "Taxa de Sucesso"
- Mostrar o **percentual de atingimento** da meta do mês anterior.
- Fórmula: `(itens_vendidos_mes_anterior / meta_mes_anterior) × 100`
- Se não houver meta anterior para aquele produto, mostrar "—" (traço).

**Impacto Backend:**
- Criar um **novo endpoint** `GET /sales/goals/context/{year}/{month}` que retorna, para cada SKU:
  - `last_month_sales: int` (total de itens vendidos no mês anterior)
  - `last_month_goal: int | null` (meta do mês anterior, se existir)
  - `success_rate: float | null` (percentual de atingimento)

**Impacto Frontend:**
- Adicionar 2 colunas novas entre "Estoque" e "Meta mensal (itens)".
- Fazer fetch do novo endpoint ao montar a página.

**Arquivo Backend:** [goals_service.py](file:///c:/Users/MatheusSampaio/Documents/Pareto%202.0/backend/app/modules/sales/goals_service.py) — novo método
**Arquivo Backend:** [router.py](file:///c:/Users/MatheusSampaio/Documents/Pareto%202.0/backend/app/modules/sales/router.py) — novo endpoint
**Arquivo Frontend:** [page.tsx](file:///c:/Users/MatheusSampaio/Documents/Pareto%202.0/frontend/src/app/sales/goals/%5Bperiod%5D/page.tsx) — tabela (linhas 221-259)
**Arquivo Frontend:** [use-sales.ts](file:///c:/Users/MatheusSampaio/Documents/Pareto%202.0/frontend/src/hooks/use-sales.ts) — novo hook

---

### 3. Ao Finalizar Metas Mensais → Ir Direto para Semanal
**Problema atual:** Já faz isso! O botão "Continuar para Meta Semanal" salva draft e redireciona para `/sales/goals/${period}/weekly`. Porém: se não houver meta salva ainda (draft vazio), a tela semanal mostra "Nenhuma meta mensal encontrada".

**Solução:** Isso já está implementado no `handleContinue` (linha 107-137). O problema da screenshot é que a meta não foi salva com sucesso. Vamos garantir que:
- O save aconteça ANTES do redirect.
- Se o save falhar, mostrar um toast de erro ao invés de redirecionar para a tela semanal vazia.

**Arquivo:** [page.tsx](file:///c:/Users/MatheusSampaio/Documents/Pareto%202.0/frontend/src/app/sales/goals/%5Bperiod%5D/page.tsx) (linha 130-133)

---

## Ordem de Implementação

| # | Tarefa | Tipo |
|---|--------|------|
| 1 | Backend: Criar endpoint `GET /sales/goals/context/{year}/{month}` | Backend |
| 2 | Frontend: Hook `useGoalContext(period)` | Frontend |
| 3 | Frontend: Seletor de Mês | Frontend |
| 4 | Frontend: 2 Novas Colunas (Vendas + Taxa) | Frontend |
| 5 | Frontend: Corrigir fluxo de redirect (não redirecionar se save falhar) | Frontend |

---

## Verificação

1. Criar meta para **Março 2026**: verificar se posso trocar para outro mês via dropdown.
2. Verificar se a coluna "Vendas Mês Passado" mostra dados reais de Fevereiro 2026.
3. Verificar se a coluna "Taxa de Sucesso" mostra "—" para meses sem meta anterior, e % correto para meses com meta.
4. Após salvar meta mensal, verificar se redireciona corretamente para a tela semanal COM os dados carregados.
