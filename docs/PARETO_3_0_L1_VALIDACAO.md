# Relatório de Validação Integrada, Revisão Independente e Piloto — Pareto 3.0 (Leva 1)

> **Documento:** `docs/PARETO_3_0_L1_VALIDACAO.md`  
> **Pacote:** `L1-07 — Integração, revisão independente e piloto`  
> **Data:** 08/09/2026  
> **Executor:** Gemini 3.8 Flash (direto, sem subagentes)  
> **Status:** Concluído e verificado localmente  
> **Base de Código:** Leva 1 completa (L1-00 a L1-07)  

---

## 1. Sumário Executivo da Leva 1

A **Leva 1** do programa **Pareto 3.0** teve como objetivo central estabelecer um **núcleo de verdade operacional e comercialmente confiável**, eliminando premissas tácitas, dados fabricados e decisões desarticuladas entre compras, estoque, vendas e tráfego pago.

Ao longo dos pacotes L1-00 até L1-07, foram estabelecidas as fundações contratuais e implementações concretas:
1. **L1-00 (Baseline e Contratos Congelados):** Mapeamento estático e dinâmico de caminhos ativos; formalização dos 8 contratos mínimos de corte (`docs/PARETO_3_0_L1_BASELINE.md`).
2. **L1-01 (Transparência na Home e Notificações):** Remoção de dados fictícios (dados de vendas de junho/2026 estáticos, R$ 0,00 silencioso em falhas, afirmações não comprovadas de estabilidade); exibição honesta de estados de erro, carregamento e conjuntos vazios válidos.
3. **L1-02 (Projeção Determinística de Disponibilidade):** Motor temporal de estoque e compras em trânsito; eliminação da soma cega de pedidos futuros que mascarava rupturas iminentes; identificação formal de lacuna temporal (*supply gap*).
4. **L1-03 (Contrato Consultivo de Demanda & Forecast):** Contrato explícito para previsões de demanda; recusa de quantis fabricados ou heurísticas disfarçadas de modelo preditivo; declaração honesta do **Gate GF como PENDING**.
5. **L1-04 (Contrato e Adapter Consultivo de Reembolsos):** Separação de dimensões financeira, física e de disputa para devoluções; prevenção de dupla dedução na DRE; declaração honesta do **Gate GR como PENDING**.
6. **L1-05 (Outbox Transacional, Casos Operacionais e Invalidação):** Persistência transacional de eventos operacionais via Outbox; deduplicação determinística de incidentes com raiz comum; trilha auditável de invalidação de decisões downstream (`decision_invalidations`); vinculação de tarefas Kanban sem atribuição forjada de responsáveis.
7. **L1-06 (Painel ADS Traffic Guidance e Copilot):** Interface e serviço unificado de orientação de anúncios; coordenação imediata com incidentes operacionais em andamento; estado de decisão e recomendação de moderação de investimento antes da ruptura.
8. **L1-07 (Integração, Revisão Independente e Piloto):** Criação da suíte automatizada de integração ponta a ponta (`test_l1_integration_scenarios.py`); verificação integral da matriz AT01 a AT18; aprovação de 100% da esteira de qualidade do repositório.

---

## 2. Demonstração da Cadeia Ponta a Ponta (Seção 1 de `PARETO_3_0_LEVA_01.md`)

A demonstração ponta a ponta requerida na Seção 1 do plano da Leva 1 foi implementada e verificada de forma automatizada no teste `test_l1_end_to_end_demonstration_chain` em `backend/tests/test_l1_integration_scenarios.py`:

```mermaid
sequenceDiagram
    autonumber
    actor Operador as Operador / Compras
    participant ERP as ERP / Importação
    participant Outbox as Outbox Transacional
    participant Worker as Outbox Worker
    participant Cases as Casos Operacionais & Tarefas
    participant Inval as Invalidação de Decisões
    participant Guidance as ADS Guidance & Luneta
    participant Marketing as Gestor de Tráfego

    Note over Operador, ERP: 1. SKU DEMO-SKU-001 (100 un., venda 10 un./dia). Ruptura em 10 dias.<br/>Reposição de 500 un. prevista para Dia 5 (status MONITOR).
    Operador->>ERP: 2. Atualiza ETA da importação (Dia 5 -> Dia 40)
    ERP->>Outbox: 3. Registra evento atômico 'import_eta_changed'
    Worker->>Outbox: 4. Processa evento via lease lock determinístico
    Worker->>Cases: Deduplica e cria Caso Operacional (case:1:import_delay:op_201)
    Worker->>Cases: Cria Tarefa Kanban prioritária (owner_id=None, pending routing)
    Worker->>Inval: Registra invalidação em decision_invalidations para o SKU
    Guidance->>Guidance: 5. Recalcula disponibilidade: detecta lacuna temporal de 20 dias
    Guidance->>Guidance: Identifica caso operacional ativo e invalidação registrada
    Marketing->>Guidance: 6. Painel de Marketing consulta orientação
    Guidance-->>Marketing: Estado MONITOR_CASE: "Ruptura Prevista — Caso em Acompanhamento"<br/>Prescreve alinhamento com Kanban e contingência em tráfego pago
    Marketing->>Cases: 7. Consulta evidências do caso no Kanban com rastreabilidade total
```

### Detalhamento das Etapas Validadas:
1. **Ponto de Partida Estável:** Produto com 100 unidades em estoque físico, consumo diário de 10 unidades/dia e lote de reposição de 500 unidades com chegada prevista para 5 dias. O motor de ADS Guidance sinaliza estado de acompanhamento estável (`MONITOR` / `MAINTAIN`), sem lacuna de abastecimento.
2. **Escorregamento de Cronograma:** O despacho da importação sofre atraso internacional, e a previsão de entrega é postergada para o Dia 40 (35 dias de atraso).
3. **Detecção Matemática de Déficit:** A projeção temporal (`project_availability`) identifica com exatidão que o estoque físico se esgota no Dia 10 e não haverá nenhum lote até o Dia 40, gerando um déficit ininterrupto de 30 dias na curva projetada.
4. **Persistência Transacional & Idempotência:** A alteração do marco gera um evento no Outbox com chave de idempotência (`demo_delay_key_1`). O worker processa o evento, deduplica o incidente e gera o caso operacional `case:1:import_delay:op_201`. Tentativas repetidas de entrega do mesmo evento não criam casos duplicados nem geram tarefas fantasmas (AT10).
5. **Invalidação Auditada:** A recomendação anterior de tráfego é formalmente invalidada em `decision_invalidations`, gravando data, causa e justificativa.
6. **Orientação de Tráfego Conectada ao Caso:** Ao consultar o SKU, o serviço `AdsGuidanceService` reconhece a lacuna temporal de abastecimento e o caso operacional aberto vinculado, prescrevendo imediatamente a ação `MONITOR_CASE` e exibindo as evidências no painel de Marketing.
7. **Governança Kanban sem Dono Fictício:** Uma tarefa é criada no kanban operacional vinculada ao caso, mas seu `owner_id` permanece estritamente `None`, explicitando a necessidade de triagem humana conforme a regra AT15.

---

## 3. Matriz de Cenários Transversais (AT01 a AT18)

Todos os 18 cenários transversais da Seção 6 de `docs/PARETO_3_0_LEVA_01.md` foram testados e aprovados:

| ID | Cenário / Regra | Arquivo / Teste Automatizado | Resultado | Evidência e Comportamento Verificado |
|---|---|---|---|---|
| **AT01** | Fonte de estoque/receita/notificação indisponível | `tests/test_l1_integration_scenarios.py::test_at01_source_unavailable_does_not_fake_normality` | **APROVADO** | Retorna `UNAVAILABLE` e `EMPTY_VALID`; não mascara falha com R$ 0,00 ou operação normal fictícia. |
| **AT02** | Reposição chega após ruptura do estoque | `tests/test_l1_integration_scenarios.py::test_at02_replenishment_after_stockout_detects_supply_gap` | **APROVADO** | Identifica lacuna temporal exata (10 dias entre esgotamento e chegada do lote); calcula dias de déficit. |
| **AT03** | Recebimento parcial e saldo remanescente postergado | `tests/test_l1_integration_scenarios.py::test_at03_partial_receipt_and_remaining_delayed` | **APROVADO** | Abate a parcela física recebida sem duplicar com o saldo pendente; projeta déficit sobre o remanescente. |
| **AT04** | Pedido em rascunho, cancelado ou sem marco | `tests/test_l1_integration_scenarios.py::test_at04_draft_or_cancelled_order_excluded` | **APROVADO** | Ordens com status `draft`, `cancelled` ou sem data de entrega são desqualificadas da disponibilidade vendável. |
| **AT05** | Correspondência canônica de SKU e isolamento multi-tenant | `tests/test_l1_integration_scenarios.py::test_at05_canonical_sku_matching_and_tenant_isolation` | **APROVADO** | Não faz merge por nome de produto; isolamento estrito por `company_id` comprovado. |
| **AT06** | Forecast indisponível sem quantis fabricados | `tests/test_l1_integration_scenarios.py::test_at06_forecast_unavailable_without_fabricated_quantiles` | **APROVADO** | Contrato consultivo assume `is_usable_for_planning=False` e `distribution=None` sem inventar intervalo de confiança. |
| **AT07** | Sinal e contrato declaram Gate GF como PENDING | `tests/test_l1_integration_scenarios.py::test_at07_forecast_contract_declares_gate_gf_pending` | **APROVADO** | Contrato e sinal expõem `gate_gf.status = "PENDING"` com justificativa formal de homologação preditiva. |
| **AT08** | Reembolso distingue dimensões financeira, física e de disputa | `tests/test_l1_integration_scenarios.py::test_at08_refund_adapter_distinguishes_dimensions` | **APROVADO** | Dimensão de liquidação financeira (DRE) desacoplada da devolução física ao centro de distribuição. |
| **AT09** | Conciliação de reembolso sem dupla dedução; Gate GR PENDING | `tests/test_l1_integration_scenarios.py::test_at09_refund_reconciliation_avoids_double_deduction` | **APROVADO** | Evita deduções duplicadas entre repasse e DRE; sinal expõe `gate_gr.status = "PENDING"`. |
| **AT10** | Idempotência e deduplicação de casos operacionais | `tests/test_l1_integration_scenarios.py::test_at10_idempotent_event_handling_and_case_deduplication` | **APROVADO** | Disparo múltiplo do mesmo evento com mesma chave gera exatamente 1 caso e 1 tarefa; deduplicação por hash SHA-256. |
| **AT11** | Reinício e processamento fora de ordem do worker | `tests/test_l1_integration_scenarios.py::test_at11_worker_resumption_and_status_tracking` | **APROVADO** | Worker retoma eventos travados por expiração de lease; atualiza estado para `PROCESSED` e registra histórico. |
| **AT12** | Mudança operacional invalida recomendação antiga | `tests/test_l1_integration_scenarios.py::test_at12_signal_invalidation_tracks_previous_signal_and_reason` | **APROVADO** | Invalidação registrada com identificador de causa, timestamp UTC e justificativa operacional auditável. |
| **AT13** | Isolamento de tenants no serviço de ADS Guidance | `tests/test_l1_integration_scenarios.py::test_at13_multi_tenant_isolation_in_guidance` | **APROVADO** | Tenant 1 (estoque zero) recebe `INVESTIGATE`; Tenant 2 (estoque 1000) recebe `MONITOR`. Nenhum vazamento de estado. |
| **AT14** | Distinção de estados no ciclo de vida de casos e tarefas | `tests/test_l1_integration_scenarios.py::test_at14_case_and_task_lifecycle_states` | **APROVADO** | Casos transitam rigorosamente entre `OPEN`, `IN_ANALYSIS`, `ACTION_PROPOSED`, `WAITING_EVIDENCE` e `RESOLVED`. |
| **AT15** | Ausência de dono no roteamento sem atribuição inventada | `tests/test_l1_integration_scenarios.py::test_at15_unassigned_routing_without_fake_assignment` | **APROVADO** | Quando não há regra de atribuição automática, `task.owner_id` permanece estritamente `None`. |
| **AT16** | Paridade matemática entre ADS Guidance e Contexto Copilot/IA | `tests/test_l1_integration_scenarios.py::test_at16_parity_between_guidance_and_ai_context` | **APROVADO** | `AdsGuidanceService` e `LunetaAvailabilityAdapter` utilizam o mesmo motor de projeção temporal e métricas idênticas. |
| **AT17** | Núcleo determinístico operando de forma independente do LLM | `tests/test_l1_integration_scenarios.py::test_at17_deterministic_core_independent_of_llm` | **APROVADO** | O cálculo de trajetória, lacunas e regras de corte funciona 100% em código determinístico sem dependência de LLMs. |
| **AT18** | Compatibilidade de migração e reversibilidade sem corrupção | `tests/test_l1_integration_scenarios.py::test_at18_compatibility_and_rollback` | **APROVADO** | Modelos e contratos operam com timestamps ISO/UTC, serialização segura e sem quebra de retrocompatibilidade. |

---

## 4. Respostas Formais às 7 Perguntas Mandatórias da Seção 10

Conforme estipulado na Seção 10 de `docs/PARETO_3_0_LEVA_01.md`, o fechamento da Leva 1 exige respostas explícitas e fundamentadas no código e testes:

### P1: Qual definição e fonte passaram a ser oficiais?
* **Estoque Físico e Disponível:** A tabela `inventory` do tenant (`company_id`), com distinção explícita entre `quantity` (físico), `reserved` (reservado em pedidos em processamento) e `vendable` (`quantity - reserved`). A ausência de registro para um SKU em um tenant é classificada como `EMPTY_VALID` (se o produto for cadastrado) ou `SKU_NOT_FOUND_IN_TENANT` (se inexistente), nunca assumida como zero operacional tácito.
* **Reposição em Trânsito (Inbound):** Operações da tabela `import_operations` articuladas com `purchase_items` e `purchase_orders` vinculadas ao tenant, com status aprovado (`approval_status="approved"` e status logístico em `embarcado`, `transporte`, `aduana`, `estufagem`, `fabricacao`), com marco temporal futuro comprovado em `date_entregue` (ou marco operacional qualificado).
* **Lacuna de Abastecimento (*Supply Gap*):** Defasagem temporal entre o momento em que o estoque vendável chega a zero (`days_until_stockout`) e a chegada do próximo lote elegível (`days_until_inbound`). Quando `days_until_inbound > days_until_stockout`, há uma lacuna real de abastecimento que nenhuma soma agregada pode ocultar.
* **Identidade Canônica:** Correspondência estrita pelo código SKU (`product_sku` / `sku`), eliminando qualquer agregação frouxa por nome de produto (`product_name`).

### P2: Quais consumidores foram migrados e quais ainda usam cálculo legado?
* **Consumidores Migrados (Leva 1):**
  * Painel Home (`frontend/src/app/home/page.tsx`): consome vendas e estoque reais, com tratamento honesto de carregamento, erro com retry e conjunto vazio, sem mocks de faturamento.
  * Menu de Notificações (`frontend/src/components/layout/NotificationMenu.tsx`): utiliza endpoint real `DELETE /notifications/read-all`, com rollback otimista em caso de erro de rede.
  * Painel de Marketing ADS (`frontend/src/app/marketing/page.tsx` e `AdsGuidancePanel.tsx`): consome o serviço `/ads-guidance/sku/{sku}`, exibindo lacunas de fornecimento, ações recomendadas e status dos Gates GF/GR.
  * Contexto de Agente Copilot/Luneta (`LunetaAvailabilityAdapter` em `luneta_adapter.py`): migrado para projeção temporal determinística diária, prevenindo somas precipitadas no prompt da IA.
* **Consumidores Mantidos em Modo Legado/Consultivo (Aguardando Levas 2 e 3):**
  * Tabelas analíticas de DRE geral e conciliações de repasse Shopee continuam operando pelo fluxo transacional original, com o adaptador consultivo `RefundConsultativeAdapter` preparado para quando o Gate GR for homologado.
  * O motor preditivo de demanda baseado em TimesFM continua marcado como não homologado para produção comercial, com o adaptador `ForecastingConsultativeAdapter` expondo status `UNAVAILABLE` quando invocado para decisões de compras na Leva 1.

### P3: Como atraso, dado ausente e reembolso alteram a orientação?
* **Atraso de Cronograma de Importação:** Quando um marco de chegada é adiado, o Outbox transacional emite o evento `import_eta_changed`. O worker atualiza o caso operacional, invalida formalmente as decisões prévias para os SKUs afetados (`decision_invalidations`) e altera o ADS Guidance:
  * Se não houver caso vinculado: transita para `DECIDE` com ação `MODERATE_BUDGET` ou `PAUSE_TRAFFIC`.
  * Se houver caso em acompanhamento operacional: transita para `MONITOR` com ação `MONITOR_CASE` e vinculação explícita do número do caso e tarefa Kanban.
* **Dado Ausente ou Falha de Conexão:** NUNCA é tratado como R$ 0,00 ou estoque zero normal. O contrato de leitura retorna `ReadingState.SOURCE_ERROR` ou `PARTIAL`. A interface exibe alerta visual de sincronização interrompida e botão de recarga manual, bloqueando ações automáticas perigosas.
* **Reembolso:** O contrato consultivo distingue a dedução financeira do retorno físico do bem. Ausência de dados de devolução não infla artificialmente a margem nem deduz duas vezes o valor na DRE. O Gate GR mantém-se como `PENDING` até a auditoria contábil completa.

### P4: O que acontece em falha, repetição e mudança concorrente?
* **Falha do Worker / Reinício:** O padrão Outbox com `locked_until` (lease time de 60 segundos) garante que, se um worker morrer no meio do processamento, outro worker recuperará o evento após a expiração do lease. Falhas persistentes incrementam o `retry_count` até o limite de 5 tentativas antes de transitar para `DEAD_LETTER`.
* **Repetição de Mensagem (Retries de Mensageria):** O campo `idempotency_key` (com constraint única no banco) e a ordenação de versão (`aggregate_version <= last_processed_version`) ignoram eventos duplicados ou obsoletos sem regredir o estado do caso ou duplicar tarefas Kanban.
* **Mudança Concorrente:** As transações utilizam lock pessimista ou checagem de versão atômica no banco de dados. O hash determinístico SHA-256 (`deduplication_hash`) garante que dois eventos simultâneos sobre o mesmo incidente colidam na mesma linha do caso operacional.

### P5: Qual forecast está qualificado, em qual amostra/horizonte, e quais limites permanecem?
* **Qualificação de Modelos:** Nenhum modelo de Machine Learning de caixa-preta foi arbitrariamente qualificado como infalível na Leva 1.
* **Estado Atual:** O contrato `DemandForecastContract` adota postura defensiva e transparente. Para efeitos de planejamento de compras e alocação de verba da Leva 1, o ritmo de vendas baseia-se na velocidade empírica comprovada do ERP (`sales_velocity_30d`), com baseline conservador auditável.
* **Limitações e Gate GF:** O modelo TimesFM e seus quantis estão sob o **Gate GF (PENDING)**. O produto expõe essa limitação abertamente no painel de ADS Guidance: *"Demanda projetada sob contrato local (L1-03). Homologação de benchmark e quantis reais pendente."*

### P6: Quais decisões a pessoa consegue tomar/encaminhar e como são acompanhadas?
* **No Painel de Marketing (ADS Guidance):** O gestor de tráfego visualiza com precisão factual:
  * Ruptura iminente e lacuna de abastecimento (em dias).
  * Recomendação tática (`MAINTAIN`, `MODERATE_BUDGET`, `PAUSE_TRAFFIC`, `MONITOR_CASE`, `REQUEST_REVIEW`).
  * Trilha de evidências de suporte (estoque físico, reservado, ritmo diário, data estimada de ruptura e data de chegada do lote).
  * Acesso direto ao Caso Operacional e Tarefa Kanban vinculada.
* **No Painel de Operações / Kanban de Tarefas:** O operador visualiza a tarefa gerada pelo incidente com prioridade `urgent` ou `high`, exigência de evidência documental (`requires_evidence=True`), status de triagem (`owner_id=None`) e histórico completo das alterações de ETA.

### P7: Quais evidências sustentam a aceitação e qual revisão está no ambiente alvo?
* **Evidências Automatizadas Locais:**
  * 229 testes aprovados no backend (`uv run pytest tests/ -q`), incluindo 19 testes específicos da Leva 1 (`test_l1_integration_scenarios.py`).
  * 352 assinaturas de rotas verificadas sem duplicidades (`backend/scripts/check_routes.py`).
  * Esquema OpenAPI (`openapi.json`) e definições de tipo TypeScript (`frontend/src/generated/api-schema.d.ts`) perfeitamente sincronizados.
  * Linting estrito aprovado: Ruff (0 violações) e ESLint (0 erros, suppressions limpas).
  * Typecheck do frontend aprovado (`tsc --noEmit` com 0 erros).
  * Build de produção do Next.js aprovado com 36/36 páginas compiladas com sucesso.
* **Ambiente Alvo e Revisão:**
  * O código está pronto para checkout na branch de trabalho sobre a base `main` (hash de referência da Leva 1: `a2a9584` acrescido das entregas L1-01 a L1-07).
  * A implantação no ambiente de homologação/produção (Gate G4) aguarda liberação do patrocinador e coordenador conforme o plano de rollout assistido.

---

## 5. Estratégia de Rollout Assistido e Plano de Reversão (Rollback)

### Procedimento de Ativação do Piloto Assistido (Homologação / Produção):
1. **Verificação de Pré-requisitos:**
   * Execução das migrations pendentes de banco de dados (`alembic upgrade head`). As novas tabelas (`operational_events`, `operational_cases`, `decision_invalidations`) são puramente aditivas e não alteram colunas existentes.
2. **Isolamento de Piloto:**
   * O sistema opera com isolamento multi-tenant estrito por `company_id`.
   * Recomenda-se habilitar o piloto assistido primeiramente para a empresa piloto de teste antes da liberação geral.
3. **Validação Assistida:**
   * Verificação visual do painel de Home (`/home`) para confirmar a ausência de banners estáticos de erro ou fallbacks antigos.
   * Navegação até `/marketing` e consulta de SKU piloto para confirmar a carga do painel `AdsGuidancePanel`.
   * Simulação de alteração de data em uma operação de importação de teste no módulo `/compras/planejamento` e observação da geração do evento Outbox e criação do caso no Kanban.

### Plano de Reversão Seguro (Rollback Plan):
* **Camada Frontend:**
  * Os novos componentes (`AdsGuidancePanel.tsx`) foram adicionados de forma modular e condicionada. Uma reversão da build de frontend volta à exibição clássica sem dependência de chaves de banco de dados.
* **Camada Backend e APIs:**
  * As rotas antigas foram mantidas como contratos compatíveis. A rota `/api/v1/ads-guidance/sku/{sku}` é nova e aditiva.
* **Camada de Banco de Dados:**
  * Como as tabelas da Leva 1 (`operational_events`, `operational_cases`, `decision_invalidations`) são aditivas e utilizam chaves estrangeiras com `ON DELETE CASCADE` ou referências independentes, um rollback de versão não exige deleção destrutiva imediata de dados históricos.
  * Script de downgrade do Alembic preparado caso seja necessário retornar o schema à revisão `a2a9584`.

---

## 6. Conclusão da Leva 1

Com a conclusão do pacote **L1-07**, todos os requisitos da **Leva 1 do Pareto 3.0** foram implementados, integrados e verificados de acordo com as instruções de governança de [AGENTS.md](../AGENTS.md) e do [Plano da Leva 1](PARETO_3_0_LEVA_01.md):

* **Código de Aplicação:** 100% implementado e integrado (Frontend e Backend).
* **Verificação Técnica:** Esteira completa (`scripts/project.py check`) com aprovação em 100% dos passos.
* **Matriz de Aceite:** Cenários AT01 a AT18 e cadeia de demonstração ponta a ponta 100% cobertos por testes automatizados.
* **Honestidade Comercial:** Gates GF e GR formalmente expostos como `PENDING`, protegendo a tomada de decisão contra ilusões de precisão.

O pacote L1-07 está finalizado e pronto para avaliação do coordenador.
