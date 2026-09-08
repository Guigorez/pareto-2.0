# Pareto 3.0 — Contrato Semântico de Disponibilidade e Projeção Temporal (L1-02)

- **Data:** 07/09/2026.
- **Status:** Entregue para avaliação conjunta (L1-01 e L1-02).
- **Módulos:** `backend/app/modules/inventory/availability/`, `backend/tests/test_availability_projection.py`.
- **Referências:** [Briefing L1-02](PARETO_3_0_L1_02_BRIEFING.md), [Plano Leva 1](PARETO_3_0_LEVA_01.md), Seção 0 e Q01 do [Centro de Operações](../PARETO_3_0_CENTRO_DE_OPERACOES.md).

---

## 1. Objetivo e Escopo

Estabelecer a semântica oficial e determinística da consulta de estoque e projeção de disponibilidade no Pareto 3.0, resolvendo os problemas de integridade **R02** (ausência convertida em zero e inconsistências temporais) e os achados **F07 a F10** (associação por nome, soma antecipada cega e conversão de aduana em estoque vendável).

Este contrato consolida o cálculo puro e os adapters internos sem depender de decisões de compra, quantis sintéticos de LLM ou premissas não aprovadas de Q01.

---

## 2. Contratos Mínimos Implementados

### 2.1. Estados de Leitura (`ReadingState`)
- `SUCCESS`: Dados completos e conciliados; todas as dependências requeridas foram verificadas.
- `EMPTY_VALID`: Consulta executada com sucesso retornando conjunto legítimo vazio (ex: SKU válido sem compras ativas ou demanda zero comprovada).
- `PARTIAL`: Registros existem, mas atributos indispensáveis estão ausentes na fonte (ex: estoque bloqueado não rastreado no schema ou recebimentos parciais não conciliados).
- `UNKNOWN`: Estado de estoque ou demanda não pôde ser determinado.
- `SOURCE_ERROR`: Falha na infraestrutura de consulta (ex: desconexão ou exceção SQL), **nunca mascarada como lista vazia**.

### 2.2. Posição de Estoque (`PhysicalStockPosition`)
- Campos: `physical_quantity`, `reserved_quantity`, `blocked_quantity`, `vendable_quantity`, `state` (`StockLevelState`), `unavailability_reason`.
- **Regra R02 de Integridade:** `vendable_quantity = physical - reserved - blocked`. Como a tabela `inventory` do banco de dados persiste apenas `quantity` e `reserved` (sem coluna de bloqueado), o estoque vendável **não é presumido como physical - reserved** por default; permanece `None` com estado `PARTIAL` e motivo `"BLOCKED_STOCK_NOT_TRACKED_IN_SOURCE"`. Para compatibilidade controlada, a flag `allow_unverified_blocked=True` calcula o vendável acompanhado de advertência explícita.

### 2.3. Entrada de Reabastecimento (`InboundEntry`)
- Campos: `item_id`, `order_id`, `operation_id`, `operation_name`, `sku`, `variant_sku`, `stage`, `ordered_quantity`, `received_quantity`, `remaining_quantity`, `milestone_date`, `milestone_type`, `is_qualified`, `disqualification_reason`, `notes`.
- **Critérios Estritos de Qualificação:**
  1. Operações em `draft`, `in_review` ou `cancelled` recebem `is_qualified = False` com `DisqualificationReason.OPERATION_DRAFT_OR_CANCELLED`.
  2. Operações em `planning` sem pedido/contêiner confirmado recebem `DisqualificationReason.PLANNING_STAGE_UNCONFIRMED`.
  3. Cargas com `date_entregue <= hoje` já foram incorporadas ao armazém; recebem `DisqualificationReason.ALREADY_DELIVERED_PREVENT_DOUBLE_COUNTING` para impedir dupla contagem com o estoque físico.
  4. **Tratamento de Q01:** Cargas que possuem apenas `date_aduana` recebem `DisqualificationReason.Q01_ADUANA_NOT_VENDABLE`. O desembaraço alfandegário não é considerado disponibilidade vendável enquanto a política de recebimento e nacionalização Q01 não for aprovada pelo negócio.

### 2.4. Demanda e Trajetória Temporal (`DemandPeriod` & `TrajectoryPeriod`)
- Cada período possui `period_index`, `start_date`, `end_date`.
- A demanda distingue explicitamente:
  - Demanda conhecida com valor (`expected_quantity >= 0`).
  - Demanda zero comprovada (`is_zero = True`, não gera demanda não atendida).
  - Demanda ausente/desconhecida (`is_known = False`, `expected_quantity = None`, nunca convertida em zero).
- Trajetória calcula: `starting_stock`, `inbound_quantity`, `demand_quantity`, `ending_stock`, `coverage_state` (`COVERED`, `DEFICIT`, `INSUFFICIENT_DATA`, `UNKNOWN`), `unmet_demand` e `deficit_interval`.
- **Convenção de Fluxo:** Para fixtures e projeções diárias, as entradas qualificadas do dia são consideradas disponíveis no **início do dia**, antes do consumo da demanda daquele dia (`available_at_start = starting_stock + inbound_qty`).
- O estoque final é delimitado em zero (`ending_stock >= 0`); o saldo negativo teórico é registrado separadamente como `unmet_demand` (demanda não atendida).

---

## 3. Reuso e Compatibilidade com o Motor Existente

- **Função compartilhada:** `compute_cumulative_availability(current_stock, inbound_by_period)` extraída para uso comum entre o módulo de inventário e o motor de compras/forecast (`decision_engine.py`).
- **Preservação de API:** A função `recommend_purchase` e a suíte completa de testes de `test_forecasting_decision_engine.py` (15 testes) continuam 100% aprovadas sem qualquer quebra de regressão.

---

## 4. Casos de Negócio Cobertos na Suíte de Testes

Os 10 casos obrigatórios do briefing foram implementados e verificados em `backend/tests/test_availability_projection.py`:

| Caso | Cenário Testado | Evidência Aprovada no Teste |
| :--- | :--- | :--- |
| **Caso 1** | 100 un, demanda 10/dia, reposição de 500 no dia 40. | Dias 1–10 cobertos (`COVERED`); dias 11–39 em déficit real (`DEFICIT`, unmet=10/dia); dia 40 recebe lote e atende (`ending_stock=490`). Intervalo `(10, 38)` registrado. Não mascara ruptura por soma antecipada. |
| **Caso 2** | 20 un na segunda, demanda 10/dia, entrada na abertura da quarta. | Segunda e terça atendidas (`ending_stock=0` na terça, unmet=0). Entrada na quarta atende o dia 3. Nenhuma perda inventada na terça. |
| **Caso 3** | Duas entradas em datas distintas; alteração da data da 2ª entrada (dia 15 → dia 25). | Trajetória dos dias 1–14 permanece idêntica. Dia 14 entra em déficit no cenário atrasado e só se recupera no dia 25. |
| **Caso 4** | PO total de 1.000 un com 400 un já recebidas no físico. | Saldo pendente projetado é exatamente 600 un. A quantidade de 400 un incorporada ao estoque físico não é duplicada. |
| **Caso 5** | Bloqueado ou demanda desconhecidos. | Projeção com bloqueado desconhecido marca `INSUFFICIENT_DATA` / `PARTIAL` sem inventar 0. Demanda desconhecida marca `UNKNOWN` e interrompe propagação numérica falsa. |
| **Caso 6** | Consulta vazia legítima vs. Falha de infraestrutura SQL. | Consulta sem registros retorna `EMPTY_VALID`. Falha de conexão/banco retorna `SOURCE_ERROR` e estado `UNKNOWN`, nunca lista vazia. |
| **Caso 7** | Demanda zero comprovada vs. Demanda ausente. | Demanda 0 mantém estoque intacto (`COVERED`, unmet=0). Demanda desconhecida marca `UNKNOWN` sem assumir estabilidade. |
| **Caso 8** | Operação cancelada e operação apenas com data de aduana. | Ambas desqualificadas: `OPERATION_DRAFT_OR_CANCELLED` e `Q01_ADUANA_NOT_VENDABLE`. Rastreabilidade preservada nos logs do item. |
| **Caso 9** | Mesmo SKU em duas empresas diferentes e variantes de voltagem (127V vs 220V). | Empresa 1 (100 un) isolada da Empresa 2 (500 un). Variante 127V consome apenas compras da variante 127V. Sem vazamento entre tenants. |
| **Caso 10** | Horizonte curto e granularidade semanal (4 semanas). | Projeta estritamente 4 semanas em frequência semanal ("W"), sem criar cauda artificial ou interpolação diária não documentada. |

---

## 5. Adapters e Consumidores

- **`LunetaAvailabilityAdapter` ([`luneta_adapter.py`](../backend/app/modules/inventory/availability/luneta_adapter.py))**:
  - Fornece contexto de disponibilidade estruturado para os copilotos (Luneta / Guilhermina / Nala).
  - Substitui a fórmula simplista `estoque / run_rate` por `coverage_days_accurate` e calcula a flag `has_deficit_before_inbound` (identifica se o produto entrará em ruptura antes que a compra em trânsito chegue).
- **Consumidores em modo legado:**
  - O código legado em `luneta_context_builder.py` foi mantido intacto neste pacote para não alterar prematuramente recomendações em produção antes da validação conjunta de L1-01 e L1-02. O novo adapter está pronto e testado para chaveamento controlado.

---

## 6. Pendências de Negócio

- **Q01 (Disponibilidade vendável e marcos de aduana):** Permanece aberta perante o patrocinador e Operações. Enquanto não houver definição de buffers de desembaraço e transporte rodoviário, entradas com marco exclusivo de aduana continuarão desqualificadas como estoque vendável confirmado.
