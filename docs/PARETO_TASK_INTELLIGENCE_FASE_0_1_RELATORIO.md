# Pareto — Inteligência de Tarefas: Relatório de Implementação (Fases 0 e 1)

**Data:** 06/09/2026  
**Status:** Fases 0 e 1 implementadas, revisadas e homologadas; correções S01 a S08 e T01 a T03 integradas; suíte de 30 testes automatizados 100% aprovada.  
**Objetivo:** Registro detalhado das decisões arquiteturais, alterações no banco de dados, novos contratos de API, adaptadores de domínio determinísticos e suíte de testes entregues para a assistência à execução de tarefas inspirada no LifeOS.

---

## 1. Visão Geral e Resultado de Engenharia

O projeto visa transformar as tarefas do Pareto em instrumentos ativos de execução operacional, capazes de:
1. Identificar o resultado observável esperado;
2. Consultar os fatos operacionais reais do domínio (sem inventar dados);
3. Apontar pendências concretas e a próxima ação executável imediata;
4. Fornecer atalhos de navegação diretamente para as telas e registros correspondentes com retorno contextual fluido;
5. Validar deterministamente a conclusão antes de submeter ao revisor humano.

Nesta entrega, foram concluídas a **Fase 0** (unificação canônica de critérios e modelo tripartite de evidências) e a **Fase 1 + protótipo determinístico da Fase 2** (vínculos operacionais, adaptador de leitura financeira autorizado e projeção tipada de contexto de execução sem IA), incorporando em sua totalidade os ajustes da segunda revisão técnica (**S01 a S08**) e da terceira revisão técnica (**T01 a T03**).

---

## 2. Fase 0 — Fechamento Canônico de Critérios e Evidências

### 2.1 Unificação da Fonte Canônica de Critérios

**Problema diagnosticado:**  
Anteriormente, critérios de conclusão existiam em dois locais desacoplados:
- `TaskChecklistItem` (`task_checklist_items`): tabela relacional normalizada com auditoria de conclusão (`completed_by`, `completed_at`, `required`).
- `TaskFocusPlan.completion_criteria`: campo `Text` na tabela `task_focus_plans` contendo JSON deserializado.
- O gate de conclusão `complete_focus` realizava uma dupla checagem redundante: consultava `TaskChecklistItem` e, separadamente, conferia o JSON do plano de foco, permitindo que uma tarefa ficasse bloqueada mesmo com o checklist completo (ou vice-versa).

**Decisão e Solução Implementada:**
- **Fonte canônica única:** A tabela `task_checklist_items` (`TaskChecklistItem`) foi estabelecida como a única autoritária para critérios de conclusão.
- **Sincronização bidirecional:** A função `_sync_focus_criteria_to_checklist` em `backend/app/modules/tasks/focus_service.py` sincroniza qualquer alteração enviada via `PUT /{task_id}/focus-plan` diretamente na tabela relacional.
- **Projeção consistente:** As rotas `get_task_focus_plan`, `get_task_context` e `update_task_focus_plan` agora projetam seus `completion_criteria` a partir de `TaskChecklistItem`.
- **Migração transparente:** Tarefas legadas com critérios salvos apenas em JSON no `TaskFocusPlan` são automaticamente migradas para `TaskChecklistItem` na primeira leitura via `ensure_task_criteria_normalized`.
- **Gate de conclusão autoritativo:** `complete_focus` agora delega a validação estritamente para `_assert_completion_ready`, eliminando divergências de dupla checagem.
- **Proteção e Esvaziamento Canônico (S04 e S05):** A normalização utiliza `db.flush()` em vez de `db.commit()` e limpa os campos legados `plan.completion_criteria = "[]"` e `task.subtasks = "[]"`. Itens obrigatórios (`required=True`) não podem ser rebaixados para opcionais.
- **Reconciliação Conservadora de Colisão de Títulos (T01):** Critérios com mesmo título e IDs distintos são preservados individualmente; pendências legadas obrigatórias forçam `completed = False` no checklist relacional, impedindo conclusões indevidas.

### 2.2 Modelo Tripartite de Evidências

As evidências foram formalmente categorizadas em três camadas ontológicas:
1. **Informada pelo usuário (`user_evidence`):**
   - Campos mantidos e validados na tarefa: `requires_evidence`, `evidence_text`, `evidence_url`, `evidence_protocol`, `evidence_registered_by` e `evidence_registered_at`.
2. **Observada pelo sistema (`system_observation`):**
   - Snapshot determinístico gerado no momento da verificação, contendo contagem de lançamentos, totais monetários com precisão `Decimal`, instante de consulta e fingerprint criptográfico (hash SHA-256) dos dados consultados. Não pode ser editado pelo usuário.
3. **Validada pelo revisor (`reviewer_validation`):**
   - Registro de submissão e decisão (`ApprovalRequest` / `ApprovalDecision`) vinculado ao snapshot e versão da tarefa.
   - **Garantia anti-herança silenciosa (`is_stale`):** Caso qualquer lançamento do período seja modificado após a submissão, o fingerprint recalculado divergirá do snapshot aprovado/submetido, ativando `is_stale = True` e exigindo reavaliação humana.
   - **Auditoria autônoma com observabilidade (S08 e T03):** Tentativas de aprovar dados defasados persistem em `TaskActivity` através de sessão assíncrona dedicada mesmo em caso de `session.rollback()`. Falhas de conexão na auditoria emitem log estruturado (`logger.error`) e mantêm o bloqueio de negócio (`TaskWorkflowConflict`) incondicional.

---

## 3. Fase 1 — Vínculos Operacionais e Adaptador Financeiro

### 3.1 Vínculos Operacionais (`TaskResourceLink`)

Criado o modelo e a infraestrutura para associar tarefas a objetos e seletores operacionais versionados:
- **Tabela:** `task_resource_links`
- **Migration Alembic:** `20260906180000_add_task_resource_links.py` (down revision: `20260903150000`)
- **Campos:**
   - `id`: identificador primário
   - `company_id`: identificador da empresa (FK `companies.id`, indexado)
   - `task_id`: identificador da tarefa (FK `tasks.id` `ON DELETE CASCADE`, indexado)
   - `resource_type`: tipo registrado (`financial_period`, `financial_posting`)
   - `resource_id`: identificador específico do recurso (quando aplicável)
   - `parameters`: JSON estruturado contendo seletores autorizados (`start_date`, `end_date`, `date_basis`)
   - `purpose`: finalidade do vínculo (`verification`, `context`, etc.)
   - `created_by`, `created_at`, `updated_at`: auditoria completa
- **Regra de segurança:** O vínculo não concede permissões. Cada leitura ou verificação revalida estritamente a autoridade do operador e as fronteiras da empresa.

### 3.2 Adaptador de Leitura Financeira Autorizado (`finance_adapter.py`)

Localização: `backend/app/modules/tasks/adapters/finance_adapter.py`

**Garantias do adaptador:**
- **Controle de Acesso Canônico (S06):** Exige privilégio explícito (`finance.view` ou `finance.manage` em `organization_access`) ou `is_superuser is True`. Não aceita strings de cargos soltas. Operadores sem acesso financeiro recebem `access_granted = False` e mensagem informativa de acesso restrito, sem exposição de valores, beneficiários ou títulos.
- **Isolamento Multiempresa:** Consultas filtradas com cláusula estrita `FinancialPosting.company_id == company_id`.
- **Precisão Monetária:** Cálculos de totais a pagar e a receber realizados via `Decimal("0.00")`.
- **Flexibilidade Temporal (S07 e T02):** Suporte explícito a três bases temporais com calendário exato tanto no adaptador quanto na listagem geral do módulo financeiro:
  - `due_date` (data de vencimento — padrão)
  - `competence_date` (data de competência contábil)
  - `payment_date` (data de efetivação do pagamento)
- **Integridade Criptográfica e Volume (S03):** Geração de hash SHA-256 e soma de valores sobre 100% dos lançamentos do período. Acima de 1.000 lançamentos, `is_partial = True` e finding `VOLUME_LIMIT_EXCEEDED` bloqueiam aprovações baseadas em recortes parciais.

### 3.3 Regras de Verificação Determinística (Zero IA)

As verificações operam em código determinístico, sem chamadas a modelos de linguagem:

| Código da Regra | Severidade | Status | Condição de Disparo | Ação Sugerida e Deep Link |
|---|---|---|---|---|
| `EMPTY_PERIOD` | `info` | `insufficient_info` | Nenhum lançamento encontrado no período e base informados. | Esclarece que ausência de dados não prova regularidade. Link para `/financeiro/lancamentos`. |
| `MISSING_CATEGORY` | `warning` | `confirmed` | Lançamento com `category_id is None`. | Link direto com filtro: `/financeiro/lancamentos?start_date=...&end_date=...&posting_id=...&from_task_id=...` para classificar. |
| `MISSING_PAYMENT_DATE` | `critical` | `confirmed` | Lançamento com status `paid` sem data de liquidação preenchida. | Link direto para o lançamento solicitando informar a data real do pagamento. |
| `OVERDUE_PENDING` | `warning` | `confirmed` | Lançamento com status `pending` e data de vencimento anterior à data atual. | Link direto para confirmar o pagamento ou justificar o atraso. |
| `SUSPECTED_DUPLICATE` | `warning` | `suspect` | Dois ou mais lançamentos com mesmo valor, tipo e vencimento. | Alerta para conferência de notas/comprovantes; **nunca exclui automaticamente**. |
| `VOLUME_LIMIT_EXCEEDED`| `warning` | `confirmed` | Período ultrapassa 1.000 lançamentos. | Alerta de corte detalhado; impede aprovação formal de dados parciais. |

---

## 4. Novos Contratos de API e Endpoints

Implementados em `backend/app/modules/tasks/focus_router.py` e `backend/app/modules/finance/router.py`:

| Método | Rota | Descrição |
|---|---|---|
| `POST` | `/api/v1/tasks/{task_id}/resource-links` | Anexa seletor de recurso à tarefa (ex: período financeiro). Valida tipos e datas. |
| `DELETE` | `/api/v1/tasks/{task_id}/resource-links/{link_id}` | Remove vínculo operacional da tarefa com auditoria. |
| `GET` | `/api/v1/tasks/{task_id}/resource-links` | Lista todos os recursos anexados à tarefa (retorna 404 se o ator não tiver visibilidade). |
| `GET` | `/api/v1/tasks/{task_id}/execution-context` | Retorna o contexto tipado completo (`TaskExecutionContextResponse`). |
| `POST` | `/api/v1/tasks/{task_id}/execution-checks` | Reexecuta as checagens determinísticas e atualiza o snapshot observado. |
| `GET` | `/api/v1/finance/postings` | Listagem com filtros por `start_date`, `end_date` e `date_basis` (`due_date`, `competence_date`, `payment_date`). |

---

## 5. Resolução das Correções das Revisões Técnicas (S01-S08 e T01-T03)

### Segunda Revisão (S01 a S08):
1. **S01 — Correção de dependências e bloqueio seguro para tarefas não visíveis:**
   - Corrigida a chave para `d.get("is_satisfied")`.
   - Bloqueio genérico via `task_service.get_task_dependencies` quando há predecessora pendente confidencial.
2. **S02 — Suporte ao status canônico "canceled":**
   - Normalizadas as checagens para `task.status in {"done", "canceled", "cancelled"}`.
3. **S03 — Limite de volume (>1000) com métricas e hash sobre todo o conjunto e bloqueio de aprovação:**
   - Métricas e fingerprint calculados sobre 100% dos lançamentos. `decide_task_approval` rejeita aprovação com dados parciais.
4. **S04 — Uso de `flush()` em vez de `commit()` na normalização de critérios:**
   - `ensure_task_criteria_normalized` utiliza `db.flush()`.
5. **S05 — Proteção contra rebaixamento de critérios e limpeza de JSON legado:**
   - `_sync_focus_criteria_to_checklist` protege itens obrigatórios (`matched.required = bool(matched.required or required)`).
   - Normalização zera os campos legados `plan.completion_criteria = "[]"` e `task.subtasks = "[]"`.
6. **S06 — Autorização canônica estrita:**
   - `actor_can_view_finance` verifica exclusivamente `is_superuser is True` ou capacidades em `EffectiveAccess`.
7. **S07 — Bidirecionalidade e contexto completo em deep links:**
   - Helpers `_build_period_link` e `_build_posting_link` anexam `date_basis` e `from_task_id`. Busca avulsa via `usePosting` no frontend.
8. **S08 — Transações autônomas de auditoria contra descarte em rollback:**
   - `_record_autonomous_task_activity` grava o evento em sessão assíncrona dedicada.

### Terceira Revisão (T01 a T03):
1. **T01 — Colisão conservadora de títulos e integridade de IDs distintos:**
   - `ensure_task_criteria_normalized` pareia itens relacionais no máximo uma vez via `matched_existing_ids`.
   - Se o critério legado for obrigatório e não concluído, força `completed = False` no item relacional correspondente, impedindo conclusão indevida.
   - Força `required = True` caso qualquer um dos dois lados exija.
   - Preserva `completed_by` e `completed_at` conhecidos.
2. **T02 — Intervalos temporais dinâmicos e auto-abertura no workspace:**
   - `FinanceService.list_postings` e `GET /api/v1/finance/postings` recebem `date_basis` (`due_date`, `competence_date`, `payment_date`).
   - Frontend `page.tsx` lê `end_date` e `date_basis`, passa para `usePostings` e exibe badge contextual.
   - Frontend `work-management-workspace.tsx` lê `task_id` da URL e auto-abre o `WorkItemEditor` ao carregar a lista, limpando a URL ao fechar.
3. **T03 — Observabilidade estruturada na auditoria autônoma:**
   - `_record_autonomous_task_activity` adiciona fallback `db.get_bind()` e registra `logger.error(..., exc_info=True)` em caso de falha.
   - `decide_task_approval` envolve a chamada de auditoria em `try...except`, logando erros e levantando incondicionalmente `TaskWorkflowConflict`.

---

## 6. Validação Automatizada e Cobertura de Testes

A suíte de testes assíncronos em `backend/tests/test_task_execution_context.py` conta com 22 testes unitários e de integração, e a suíte completa de módulos de tarefas conta com 30 testes, todos com 100% de aprovação.

### Suíte Completa de Tarefas (30 testes executados):
```powershell
backend\.venv\Scripts\python.exe -m pytest tests/test_task_execution_context.py tests/test_task_deterministic_workflow.py tests/test_task_evidence_workflow.py tests/test_task_lifecycle_contract.py tests/test_task_approval_workflow.py tests/test_focus_copilot.py -v -p no:cacheprovider
```

| Arquivo de Teste | Teste | Status |
|---|---|---|
| `test_task_execution_context.py` | `test_canonical_checklist_synchronization` | **PASSED** |
| `test_task_execution_context.py` | `test_resource_links_crud_and_validation` | **PASSED** |
| `test_task_execution_context.py` | `test_deterministic_financial_adapter_and_findings` | **PASSED** |
| `test_task_execution_context.py` | `test_empty_period_does_not_claim_finance_correct` | **PASSED** |
| `test_task_execution_context.py` | `test_unauthorized_actor_does_not_leak_financial_data` | **PASSED** |
| `test_task_execution_context.py` | `test_r01_private_task_resource_links_hidden` | **PASSED** |
| `test_task_execution_context.py` | `test_r06_canonical_finance_authorization` | **PASSED** |
| `test_task_execution_context.py` | `test_r03_completion_gate_normalizes_legacy_criteria_without_opening_plan` | **PASSED** |
| `test_task_execution_context.py` | `test_r04_global_focus_state_consistency` | **PASSED** |
| `test_task_execution_context.py` | `test_r02_submission_snapshot_and_stale_approval_blocking` | **PASSED** |
| `test_task_execution_context.py` | `test_r05_next_action_preconditions` | **PASSED** |
| `test_task_execution_context.py` | `test_r07_strict_temporal_selectors_and_boundaries` | **PASSED** |
| `test_task_execution_context.py` | `test_s01_satisfied_and_unviewable_dependencies` | **PASSED** |
| `test_task_execution_context.py` | `test_s02_canonical_canceled_status` | **PASSED** |
| `test_task_execution_context.py` | `test_s03_volume_limit_and_hash_over_entire_dataset` | **PASSED** |
| `test_task_execution_context.py` | `test_s04_flush_instead_of_commit_in_normalization` | **PASSED** |
| `test_task_execution_context.py` | `test_s05_mandatory_criteria_protection_and_legacy_cleared` | **PASSED** |
| `test_task_execution_context.py` | `test_s07_deep_links_bidi_and_parameters` | **PASSED** |
| `test_task_execution_context.py` | `test_s08_autonomous_activity_survives_rollback_on_stale_data` | **PASSED** |
| `test_task_execution_context.py` | `test_t01_title_collision_reconciles_mandatory_requirement_and_distinct_ids` | **PASSED** |
| `test_task_execution_context.py` | `test_t02_backend_postings_date_basis_filtering` | **PASSED** |
| `test_task_execution_context.py` | `test_t03_autonomous_activity_observability_on_failure` | **PASSED** |
| `test_task_deterministic_workflow.py` | `test_checklist_and_dependencies_form_a_deterministic_completion_gate` | **PASSED** |
| `test_task_evidence_workflow.py` | `test_task_waiting_third_party_and_evidence_gate` | **PASSED** |
| `test_task_lifecycle_contract.py` | `test_task_transition_contract_keeps_intake_states_and_rejects_invalid_values` | **PASSED** |
| `test_task_lifecycle_contract.py` | `test_task_version_conflict_and_archive_are_recoverable` | **PASSED** |
| `test_task_approval_workflow.py` | `test_task_approval_is_versioned_and_cannot_be_self_approved` | **PASSED** |
| `test_focus_copilot.py` | `test_copilot_normalizes_output_without_accepting_fabricated_evidence` | **PASSED** |
| `test_focus_copilot.py` | `test_deterministic_task_context_flags_blocked_overdue_and_missing_owner` | **PASSED** |
| `test_focus_copilot.py` | `test_copilot_requires_explicit_capability_and_audits_success` | **PASSED** |

**Resultado Global do Backend:** **30 passed** em 10.38s (100% de sucesso).  
**Resultado de Tipagem do Frontend:** `npm run typecheck` (`tsc --noEmit`) executado com sucesso (código 0, sem erros de tipagem).

---

## 7. Arquivos Criados e Modificados

### Novos Arquivos Criados:
- `backend/alembic/versions/20260906180000_add_task_resource_links.py`: migration da tabela `task_resource_links`.
- `backend/app/modules/tasks/execution_schemas.py`: contratos tipados de links, achados, fatos operacionais e contexto de execução.
- `backend/app/modules/tasks/adapters/finance_adapter.py`: adaptador de leitura financeira autorizada e regras determinísticas.
- `backend/app/modules/tasks/adapters/__init__.py`: ponto de entrada dos adaptadores de domínio.
- `backend/app/modules/tasks/resource_service.py`: serviço de gerenciamento de vínculos e orquestração do contexto de execução.
- `backend/tests/test_task_execution_context.py`: suíte com 22 testes automatizados das Fases 0 e 1 e dos requisitos R01 a R07, S01 a S08 e T01 a T03.
- `docs/PARETO_TASK_INTELLIGENCE_FASE_0_1_RELATORIO.md`: este documento técnico e arquitetural.
- `O_QUE_FOI_FEITO.md`: documento executivo de entrega.

### Arquivos Modificados:
- `backend/app/modules/tasks/models.py`: adição do modelo SQLModel `TaskResourceLink`.
- `backend/app/modules/tasks/__init__.py`: exportação de `TaskResourceLink`.
- `backend/app/modules/tasks/service.py`: inclusão de `ensure_task_criteria_normalized` com reconciliação conservadora (T01), `flush()`, snapshot operacional na submissão, bloqueio de aprovação defasada em `decide_task_approval`, rejeição de dados parciais e auditoria autônoma via `_record_autonomous_task_activity` com observabilidade estruturada (T03).
- `backend/app/modules/tasks/focus_service.py`: sincronização canônica de `TaskChecklistItem`, proteção de critérios obrigatórios contra rebaixamento e projeção consistente no foco global.
- `backend/app/modules/tasks/focus_router.py`: exposição dos novos endpoints de execução com validação de visibilidade da tarefa em `list_resource_links`.
- `backend/app/modules/tasks/router.py`: propagação de `actor_is_superuser` para submissão e decisão de aprovação de tarefas.
- `backend/app/modules/finance/services.py`: suporte a `date_basis: Optional[str] = "due_date"` em `FinanceService.list_postings` para filtragem dinâmica de vencimento, competência ou pagamento (T02).
- `backend/app/modules/finance/router.py`: exposição do parâmetro de consulta `date_basis` na rota `GET /api/v1/finance/postings` (T02).
- `frontend/src/types/finance.ts`: adição de `date_basis?: "due_date" | "competence_date" | "payment_date"` à interface `PostingFilters` (T02).
- `frontend/src/hooks/use-finance.ts`: propagação de `date_basis` nas chamadas de listagem de lançamentos (T02).
- `frontend/src/app/financeiro/lancamentos/page.tsx`: manipulação de deep link com filtros por data (`start_date`, `end_date`), base temporal (`date_basis`), busca com `usePosting`, limpeza da URL ao fechar o modal e banner contextual de retorno à tarefa (T02).
- `frontend/src/features/work-management/work-management-workspace.tsx`: auto-abertura imediata da tarefa ao retornar de links externos via `task_id` ou `selected_task_id`, abrindo o `WorkItemEditor` e limpando a URL ao fechar (T02).

---

## 8. Próximos Passos Recomendados

1. **Fase 2 (Frontend — Painel Visual de Execução da Tarefa):**
   - Incorporar os dados de `GET /api/v1/tasks/{task_id}/execution-context` na interface da tarefa em `frontend/src/features/work-management/work-management-workspace.tsx`.
   - Renderizar badges com período vinculado, resumo financeiro apurado (`Decimal`), lista de achados por severidade e botões de atalho direto para `/financeiro/lancamentos`.
2. **Homologação do Cenário Piloto:**
   - Realizar validação funcional no navegador com a rotina de conferência mensal atribuída a Camila e supervisionada por André, comprovando a eficácia do bloqueio anti-staleness na interface.
3. **Fase 3 (Assistência Especializada com IA sob Demanda):**
   - Conectar o modelo de linguagem estritamente na redação explicativa e apoio na resolução de discrepâncias, respeitando o orçamento de tokens e mantendo fallback determinístico integral.
