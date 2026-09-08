# Pareto 3.0 — Contrato de Evento de Atraso, Caso Persistente e Vínculo com Tarefa (L1-05)

- **Data:** 07/09/2026.
- **Status:** Entregue para avaliação da coordenação (Gemini 3.8 Flash, execução direta).
- **Módulos:** `backend/app/modules/workflow/`, `backend/app/modules/purchase/router_operation.py`, `backend/app/core/database.py`, `backend/tests/test_workflow_cases_and_events.py`.
- **Referências:** Cartão L1-05 de [Plano Leva 1](PARETO_3_0_LEVA_01.md), Seções 3.2 e 5.7/5.8 de [Baseline L1-00](PARETO_3_0_L1_BASELINE.md), [Centro de Operações](../PARETO_3_0_CENTRO_DE_OPERACOES.md).

---

## 1. Objetivo e Escopo

Garantir reação recuperável e determinística à mudança de disponibilidade de importações, agrupando os impactos de um mesmo incidente sob um caso operacional persistente e vinculando-o diretamente ao módulo de tarefas (`tasks`).

O pacote soluciona:
1. **Perda de eventos em background:** Implementação do **Padrão Outbox Transacional**, gravando eventos de domínio atomicamente na mesma transação SQLAlchemy que modifica os marcos temporais de compras.
2. **Deduplicação de incidentes:** Agrupamento de múltiplos produtos e sucessivas alterações de cronograma em um único `OperationalCase`, calculado via hash SHA-256 (`company_id + category + cause_identifier`).
3. **Respeito à ordenação e rejeição de eventos obsoletos:** Eventos antigos recebidos fora de ordem são descartados sem regredir o estado ou a versão do caso operacional.
4. **Vínculo oficial a tarefas com portão de evidência:** Cada caso gera/associa uma `Task` com `requires_evidence = True`. O encerramento exige comprovação factual auditável (**leitura/ack não fecha caso operacional**).
5. **Invalidação determinística de decisões dependentes:** Mudanças em cronogramas de entrega registram invalidação explícita de previsões de reposição e alocações de ADS para os SKUs impactados.
6. **Ausência de usuário inventado:** Incidentes sem responsável configurado permanecem explicitamente desatribuídos (`assignee = None`).
7. **Isolamento de tenant estrito:** Segregação rígida por `company_id` em eventos, casos, tarefas e invalidações.

---

## 2. Padrão Arquitetural: Outbox Transacional e Worker Resumível

### 2.1 Emissão Atômica (`emit_event_in_tx`)
- O evento de domínio é inserido na tabela `operational_events` dentro da **mesma transação** de banco (`AsyncSession`) em que a operação de importação é recalculada e auditada (`backend/app/modules/purchase/router_operation.py`).
- Se a transação abortar ou falhar, nenhum evento órfão é emitido.
- Se a transação for confirmada (`await db.commit()`), o evento fica gravado com status `PENDING`, garantindo durabilidade mesmo em caso de reinício imediato da aplicação.

### 2.2 Processador com Lease Lock e Fila de Mensagens Mortas (Dead-Letter)
- O worker (`process_pending_events`) busca eventos `PENDING` ou `FAILED` com lock expirado e `retry_count < 5`.
- Bloqueia os registros via lease temporário (`CLAIMED`, `locked_until = now + lease_seconds`).
- Se o processamento falhar, incrementa `retry_count` e retorna a `FAILED`.
- Ao atingir 5 falhas, o evento é transferido para `DEAD_LETTER` com `last_error` registrado para auditoria e suporte, sem travar o processamento dos demais eventos.

---

## 3. Contratos e Modelos Semânticos

### 3.1 `OperationalEvent` (`operational_events`)
- `event_id`: UUID único.
- `company_id`: Identificador da empresa proprietária.
- `event_type`: Ex: `"import_eta_changed"`.
- `aggregate_type`: `"import_operation"`.
- `aggregate_id`: ID da operação.
- `aggregate_version`: Versão sequencial baseada na data de modificação da entidade.
- `idempotency_key`: Chave determinística de idempotência (evita duplicação).
- `payload`: JSON com dados do evento (`old_eta`, `new_eta`, `delay_days`, itens e SKUs afetados).
- `processing_state`: `PENDING`, `CLAIMED`, `PROCESSED`, `FAILED`, `DEAD_LETTER`.
- `retry_count`: Contagem de tentativas (máx 5).
- `locked_until`: Expiração do lease de processamento.

### 3.2 `OperationalCase` (`operational_cases`)
- `case_id`: URN determinística (ex: `"case:1:import_delay:op_104"`).
- `company_id`: Identificador da empresa.
- `deduplication_hash`: SHA-256 (`company_id:IMPORT_DELAY:operation_id:104:delay`).
- `cause_identifier`: `"operation_id:104:delay"`.
- `category`: `IMPORT_DELAY`.
- `title`: Título descritivo do incidente.
- `description`: Histórico acumulado de adiamentos e impactos.
- `severity`: `"HIGH"` (atraso >= 15 dias) ou `"MEDIUM"`.
- `status`: `OPEN`, `IN_ANALYSIS`, `ACTION_PROPOSED`, `WAITING_EVIDENCE`, `RESOLVED`, `DISMISSED`.
- `affected_entities`: Lista de SKUs e lotes impactados com estimativa de risco.
- `assignee_user_id`: Nulo se não houver responsável atribuído (nunca fabrica usuário).
- `task_id`: Vínculo com a tabela Kanban `tasks`.
- `last_processed_version`: Versão do último evento processado.
- `resolution_evidence`: Texto auditável obrigatório para encerramento.

### 3.3 `DecisionInvalidation` (`decision_invalidations`)
- Registra a invalidação auditável de decisões dependentes quando a data de chegada é postergada:
  - `forecasting_recommendation`: Recomendações de compra/forecast obsoletas.
  - `ads_budget_allocation`: Alocações de orçamento de tráfego para produtos em risco de ruptura.
- Armazena data, motivo, SKU e identificador do caso de causa raiz.

---

## 4. Integração com o Módulo de Tarefas (`tasks`)

- Reutiliza integralmente o modelo `Task` existente em `app/modules/tasks/models.py`.
- Define `requires_evidence = True` para a tarefa gerada.
- Quando o caso é encerrado via `resolve_case`, a tarefa correspondente é automaticamente atualizada para `status = "done"`, registrando `evidence_text`, `evidence_registered_by` e timestamp.
- Tentativas de encerramento sem evidência (`""` ou apenas espaços) são rejeitadas com erro explícito (`ValueError`).

---

## 5. Casos de Aceite Verificados (`test_workflow_cases_and_events.py`)

| # | Caso de Teste | Critério Validado |
|---|---|---|
| 1 | `test_atomic_emission_and_rollback` | Emissão atômica na transação de negócio; rollback descarta evento órfão |
| 2 | `test_emission_idempotency` | Idempotência de emissão via `idempotency_key` |
| 3 | `test_resumable_processing_across_restarts` | Retomada e processamento de eventos pendentes após reinício |
| 4 | `test_case_creation_and_multi_sku_aggregation` | Agrupamento de múltiplos SKUs sob uma única causa raiz e caso operacional |
| 5 | `test_successive_delays_update_existing_case` | Múltiplas alterações da mesma operação atualizam o mesmo caso |
| 6 | `test_stale_or_out_of_order_event_rejection` | Evento com versão defasada é ignorado sem regredir o caso |
| 7 | `test_task_binding_and_evidence_gate` | Vínculo com `Task`, `requires_evidence=True` e rejeição de encerramento sem prova |
| 8 | `test_decision_invalidation_records` | Invalidação determinística de decisões de forecast e ADS |
| 9 | `test_lease_expiry_recovery_and_dead_letter_queue` | Recuperação de lease expirado e transição para `DEAD_LETTER` após 5 falhas |
| 10 | `test_tenant_isolation` | Isolamento estrito entre empresas (eventos, casos e tarefas) |