# Pareto 3.0 — Contrato de Orientação Operacional e Sinais de Decisão em ADS (L1-06)

- **Data:** 07/09/2026.
- **Status:** Entregue para avaliação da coordenação (Gemini 3.8 Flash, execução direta).
- **Módulos:** `backend/app/modules/sales/ads_guidance/`, `backend/app/modules/sales/ads_router.py`, `backend/app/modules/guilhermina/context/luneta_context_builder.py`, `frontend/src/components/modules/marketing/AdsGuidancePanel.tsx`, `frontend/src/hooks/use-ads-guidance.ts`, `backend/tests/test_ads_guidance_contract.py`.
- **Referências:** Cartão L1-06 de [Plano Leva 1](PARETO_3_0_LEVA_01.md), Seções 3.3 e 5.6 de [Baseline L1-00](PARETO_3_0_L1_BASELINE.md), [Centro de Operações](../PARETO_3_0_CENTRO_DE_OPERACOES.md).

---

## 1. Objetivo e Escopo

Consolidar o primeiro ciclo de orientação determinística em ADS, conectando de ponta a ponta:
1. **Projeção de disponibilidade e estoque físico (L1-02):** Detecção real de **Lacuna de Abastecimento (Cenário AT02)**, eliminando a soma cega de estoque futuro.
2. **Previsão de demanda sob contrato consultivo (L1-03):** Transparência do **Portão GF (Pendente de Homologação)**, sem quantis sintéticos fabricados.
3. **Exposição a reembolsos e retenções em repasse (L1-04):** Transparência do **Portão GR (Pendente de Conciliação)**, alertando que a margem oficial não está fechada.
4. **Casos operacionais, tarefas e invalidações (L1-05):** Vínculo bidirecional com o Kanban de tarefas (`tasks`) e sinalização visual imediata caso o cronograma de compras tenha sido adiado.
5. **Paridade absoluta entre Frontend e Copilotos IA:** O mesmo cálculo de lacuna de ruptura é injetado no `LunetaContextBuilder`, garantindo que o agente e a tela apresentem as mesmas restrições.

---

## 2. Regras de Negócio e Governança Implementadas

1. **Cálculo da Lacuna de Abastecimento (Supply Gap - AT02):**
   - Se o estoque disponível esgotar em $D + X$ (com base no run rate diário) e a próxima importação elegível chegar apenas em $D + Y$ ($Y > X$), há uma lacuna crítica de $Y - X$ dias desabastecidos.
   - A orientação prescreve **moderar investimento em campanhas de topo de funil** para o SKU, evitando queimar orçamento para acelerar uma ruptura inevitável.
2. **Correção do Chaveamento de SKU na Luneta (F08):**
   - O `LunetaContextBuilder` buscava compras pelo nome do produto (`item.product_name`), quebrando a correspondência. A busca foi corrigida para utilizar `product_sku` canônico, com fallback auditado.
3. **Ciclo dos Três Estados (`AdsGuidanceState`):**
   - `INVESTIGATE`: Dados ausentes (ex: produto esgotado sem pedido de compras) ou incerteza nos portões GF/GR.
   - `DECIDE`: Lacuna de abastecimento confirmada; exige ação do operador de tráfego.
   - `MONITOR`: Caso operacional já em andamento com tarefa vinculada ou estoque em níveis seguros.
4. **Invalidação Determinística Visível:**
   - Se a data de entrega de uma importação foi postergada, o `DecisionInvalidator` marca o sinal como invalidado, exibindo badge visual de alerta e o motivo auditável do atraso.
5. **Declaração Transparente dos Portões GF e GR:**
   - O painel exibe explicitamente que o benchmark de forecast (GF) e a reconciliação bancária de devoluções (GR) estão pendentes, sem inventar certezas estatísticas ou contábeis inexistentes.

---

## 3. Contratos e Schemas Semânticos (`ads_guidance/contracts.py`)

- `AdsGuidanceState`: `INVESTIGATE`, `DECIDE`, `MONITOR`.
- `ActionType`: `MODERATE_BUDGET`, `MAINTAIN`, `REQUEST_REVIEW`, `MONITOR_CASE`.
- `SupplyGapDetail`: Detalhamento de estoque, dias até ruptura, data de chegada do lote e dias de lacuna.
- `GateInfo`: Registro auditável dos estados de GF e GR.
- `AdsGuidanceSignal`: Contrato principal contendo URN determinística (`signal_id`), ação recomendada, evidências auditáveis, vínculo a caso/tarefa e indicador de invalidação.

---

## 4. Endpoints e Componentes

### Backend
- `GET /sales/ads/guidance`: Lista orientações para os SKUs da empresa, ordenadas por prioridade (`DECIDE` primeiro).
- `GET /sales/ads/guidance/{sku}`: Detalhe aprofundado da orientação para um produto específico.

### Frontend
- Hook: `frontend/src/hooks/use-ads-guidance.ts` integrado ao TanStack React Query.
- Componente: `frontend/src/components/modules/marketing/AdsGuidancePanel.tsx` integrado à tela principal de Marketing (`frontend/src/app/marketing/page.tsx`).
  - Apresenta badges dinâmicos de estado, caixa de ação prescritiva, grid de lacuna de ruptura e gaveta expansível de evidências e governança de dados.

---

## 5. Casos de Aceite Verificados (`test_ads_guidance_contract.py`)

| # | Teste | Critério Validado |
|---|---|---|
| 1 | `test_supply_gap_triggers_decide_and_moderate_budget` | Ruptura antes do lote aciona `DECIDE` e prescreve moderação de orçamento |
| 2 | `test_timely_replenishment_maintains_budget` | Reposição oportuna antes do esgotamento aciona `MONITOR / MAINTAIN` |
| 3 | `test_active_case_binds_and_sets_monitor_state` | Caso operacional ativo vincula `linked_case_id` e `linked_task_id` |
| 4 | `test_recent_invalidation_reflection` | Invalidação recente por atraso em compras é refletida com motivo |
| 5 | `test_zero_stock_without_inbound_requests_review` | Estoque zerado sem compra no pipeline aciona `INVESTIGATE / REQUEST_REVIEW` |
| 6 | `test_tenant_isolation_in_ads_guidance` | Segregação estrita entre empresas (Alpha vs Beta) |
| 7 | `test_data_governance_gates_gf_and_gr` | Portões GF e GR reportados transparentemente como `PENDING` |
| 8 | `test_luneta_context_builder_parity` | Contexto do copiloto IA (`LunetaContextBuilder`) reflete a mesma lacuna de ruptura |