# Relatório de Revisão Técnica e Parecer de Homologação (M3 — Reviewer 1)

**Documento Avaliado**: 
1. `docs/estudos/pareto_mcp_viability/01_pareto_diagnosis_and_mcp_mapping.md` (R1)
2. `docs/estudos/pareto_mcp_viability/02_technical_deep_dive_core_use_cases.md` (R2)

**Avaliador**: Reviewer 1 (Reviewer & Adversarial Critic)  
**Data da Avaliação**: 2026-09-11  
**Veredito Final**: **APPROVE**  
**Integrity Status**: **CLEAN (No integrity violations, no facade mocks, no bypassed tasks)**

---

## 1. Observation (Observações Diretas e Empíricas)

Durante a auditoria adversarial dos entregáveis R1 e R2, foram verificadas e confrontadas diretamente com o repositório `backend/app/modules/` as seguintes evidências:

### 1.1 Verificação do Diagnóstico dos 7 Módulos Centrais
- **Módulo `sales`**:
  - `backend/app/modules/sales/margin_engine.py:212-280`: A função `compute_item_economics` implementa exatamente a decomposição descrita: dedução de comissões, frete, impostos (`resolve_taxes`), logística 3PL e ads, retornando a margem percentual e unitária líquida.
  - `backend/app/modules/sales/margin_engine.py:283-325`: O solver `estimate_marketplace_target_price` executa o laço de ponto fixo convergente em até 8 iterações (`for _ in range(8):`), encerrando quando `abs(next_guess - guess) < 0.01` ou abortando se `total_var_rates >= 1.0`.
  - `backend/app/modules/sales/analytics_service.py:1464-1542`: O método `get_price_elasticity_proxy` apura a correlação linear de Pearson de 8 semanas e classifica a sensibilidade de demanda estritamente nos limiares documentados: $\le -0{,}3$ ("Sensível a preço"), $\ge +0{,}3$ ("Demanda premium") e entre ambos ("Neutro").
- **Módulo `mercado_livre`**:
  - `backend/app/modules/mercado_livre/services.py:99-112`: O método `get_valid_access_token` implementa renovação proativa com buffer de segurança de 5 minutos (`utcnow() + timedelta(minutes=5) >= auth.expires_at`).
  - O estudo apontou corretamente a **ausência** de método de mutação de preço (`update_item_price`) em `services.py` e forneceu a implementação exata recomendada para o worker do Outbox.
- **Módulo `inventory`**:
  - `backend/app/modules/inventory/abc_xyz_service.py:104-155`: Implementa a matriz 3x3 dinâmica sobre os últimos 6 meses, com cortes de faturamento em 80% (A), 95% (B) e cauda restante (C), e desvio padrão semanal com Coeficiente de Variação ($CV < 50\%$ para X, $50\text{-}100\%$ para Y, $\ge 100\%$ para Z).
  - `backend/app/modules/inventory/availability/engine.py`: O motor temporal `project_availability` computa `first_stockout_date` e `deficit_intervals`.
- **Módulo `finance`**:
  - `backend/app/modules/finance/dre_service.py`: Estruturação da DRE em 5 blocos (Receita, CPV/CMV, Despesas Variáveis, Despesas Fixas e Resultado Financeiro).
  - `backend/app/modules/finance/marketplace/processors/mercado_livre.py:42`: `_read_excel_bytes(file_bytes, header=5)` lida com as 4 linhas de metadados antes dos dados reais, além de aplicar `STATUS_CANCELADOS` e regex monetário BRL.
- **Módulo `workflow`**:
  - `backend/app/modules/workflow/models.py:19-80`: As tabelas `operational_events` (outbox com lease lock) e `operational_cases` (com URN único e deduplicação por hash SHA-256) existem exatamente conforme especificadas.
  - `backend/app/modules/workflow/service.py:410-418`: O método `resolve_case` impõe rejeição formal se `len(resolution_evidence.strip()) < 5` ("Encerramento rejeitado: leitura/ack não fecha caso operacional. Resolução exige evidência factual auditável comprovando a ação corretiva.").
  - `backend/app/modules/workflow/invalidation.py`: `DecisionInvalidator` grava na tabela `decision_invalidations` e bloqueia decisões ativas sobre SKUs em risco.
- **Módulo `forecasting`**:
  - `backend/app/modules/forecasting/decision_engine.py:32-42`: O dicionário canônico `ABC_XYZ_SERVICE_LEVEL_MAP` mapeia explicitamente os níveis de serviço: `AX`: 0.98, `AY`: 0.95, `AZ`: 0.95, `BX`: 0.93, `BY`: 0.90, `BZ`: 0.88, `CX`: 0.88, `CY`: 0.85, `CZ`: 0.80.
- **Módulos `rma` e `refunds`**:
  - `backend/app/modules/rma/models.py:RmaTicket` e `backend/app/modules/refunds/models.py:Refund` integram o cálculo de avarias por lote.
- **Módulos Transversais (`purchase`, `tasks`, `reports`, `audit`)**:
  - `backend/app/modules/purchase/math_logic.py:231-238`: Cálculo de CBM unitário: `(carton_length * carton_width * carton_height) / 1_000_000.0`.
  - `backend/app/modules/purchase/math_logic.py:348-353`: Rateio do frete marítimo internacional: `cbm_ratio = item.total_cbm / global_cbm_sum` e `item.freight_cost = total_freight_brl * cbm_ratio`.
  - `backend/app/modules/tasks/service.py:1613-1618`: Governança no `decide_task_approval`: segregação de funções (`approval_request.requested_by == actor_id` gera `PermissionError`) e pinning de versão (`task.version != approval_request.submitted_task_version` gera `TaskVersionConflict`).
  - `backend/app/modules/audit/sanitizer.py:17-22`: Sanitização regex recursiva através de `_SENSITIVE_KEY` substituindo segredos e tokens por `"[REDACTED]"`.
  - `backend/app/modules/reports/xlsx_service.py:10-14`: Identidade visual oficial em openpyxl com `PRIMARY_COLOR = "1E293B"` (Slate-800) e `ACCENT_COLOR = "10B981"` (Emerald-500).

### 1.2 Verificação Automatizada dos Testes
Executados diretamente no ambiente Python 3.14 via pytest:
1. `backend/tests/test_workflow_cases_and_events.py`: **10 de 10 testes aprovados** (emissão atômica, rollback, idempotência, deduplicação SHA-256, lease expiry, dead-letter queue, isolamento multi-tenant).
2. `backend/tests/test_l1_integration_scenarios.py -k "deterministic_core or guidance or stockout"`: **4 de 4 testes aprovados** (núcleo determinístico independente de LLM, detecção de gap de fornecimento, isolamento de tenant).
3. `backend/tests/test_focus_copilot.py`: **3 de 3 testes aprovados** (rejeição de evidências forjadas, contexto determinístico, auditoria de capabilities).

### 1.3 Verificação Sintática dos Esquemas Draft-07
- Script de validação executado sobre todos os 38 blocos JSON com `$schema` em R1 e R2:
  - 12 MCP Resources Schemas: **100% em conformidade com Draft-07**.
  - 12 MCP Tools Input Schemas: **100% em conformidade com Draft-07**.
  - 12 MCP Tools Output Schemas: **100% em conformidade com Draft-07**.
  - 2 HITL Payload Schemas (`PriceProposalPayload` e `PriceApprovalPayload`): **100% em conformidade com Draft-07**.
  - Erros de parsing: **0**.

---

## 2. Logic Chain (Cadeia de Raciocínio Analítico)

1. **Premissa de Integridade**: Se um estudo técnico alega suporte e compatibilidade com uma arquitetura existente, todas as menções a tabelas, funções, limiares e regras de negócio devem existir no código real e não em abstrações fictícias.
   - *Verificação*: As referências foram comprovadas linha a linha contra `backend/app/modules/`. Não foram encontradas entidades inventadas ou mocks disfarçados.
2. **Premissa Zero-Math**: Modelos de linguagem não devem computar valores fiscais, DRE ou margens operacionais devido ao risco intrínseco de alucinação e erro de arredondamento.
   - *Verificação*: R1 e R2 estabelecem a separação estrita onde 100% das contas são executadas em Python (`margin_engine`, `math_logic`, `abc_xyz_service`, `processors/base.py`), restringindo a LLM à redação qualitativa e interpretação estratégica.
3. **Premissa de Governança HITL em Preços**: Mutações em canais externos (Mercado Livre) não podem ser autônomas nem destrutivas.
   - *Verificação*: O modelo em 2 estágios divide perfeitamente a proposição (via `task_approval_requests` e `operational_cases` com status `ACTION_PROPOSED`) da aprovação (feita exclusivamente por supervisor humano no ERP). O disparo final é desacoplado via Transactional Outbox.
4. **Premissa de Resiliência Transacional**: A coordenação cross-módulos não pode depender de conexões síncronas vulneráveis a falhas de rede.
   - *Verificação*: A integração com `OperationalEvent` assegura atomicidade com rollback, lease-locking de 60s contra concorrência distribuída, e reavaliação de decisões via `DecisionInvalidator`.

---

## 3. Findings e Análise Adversarial de Riscos (Constructive Challenges)

Embora o trabalho esteja em nível exemplar de engenharia e completamente aprovado, identificam-se 4 cenários de borda que devem ser considerados na implementação física:

### [Major] Finding 1: Throttling do Outbox Worker em Aprovações Humanas em Lote
- **Onde**: `02_technical_deep_dive_core_use_cases.md` (Seção 2.5.2) e Outbox Worker.
- **Risco**: Caso um supervisor selecione 300 produtos na tela de Metas e clique em "Aprovar Todos", o backend emitirá 300 eventos `price_change_approved`. Se os workers do outbox processarem esses eventos em paralelo sem um limitador de vazão local (*leaky bucket* ou semáforo assíncrono), dispararão uma rajada de requisições `PUT /items/{id}` no Mercado Livre, estourando a cota de 180-300 req/min e gerando tempestade de `HTTP 429`.
- **Mitigação Recomendada**: Implementar um `TokenBucketThrottler` (ex.: máximo de 3 requisições por segundo por `company_id`) acoplado ao manipulador de despacho da API externa no Outbox Worker.

### [Major] Finding 2: Descontinuidade de Degrau Tarifário no Solver de Ponto Fixo (R$ 79,00)
- **Onde**: `01_pareto_diagnosis_and_mcp_mapping.md` (Seção 1.1) e `02_technical_deep_dive_core_use_cases.md` (Seção 2.2.1).
- **Risco**: No Mercado Livre, a regra tarifária possui um degrau descontínuo em R$ 79,00 (abaixo de R$ 79,00 incide tarifa fixa de R$ 6,00/6,50 e comissão sem frete; a partir de R$ 79,00 o frete passa a ser compulsoriamente pago pelo vendedor). Em SKUs cujo custo de reposição gere um preço ótimo na fronteira de R$ 78,00 a R$ 81,00, o solver de ponto fixo pode oscilar entre as duas faixas ao longo dos 8 ciclos sem convergir para $|\text{next} - \text{guess}| < 0{,}01$.
- **Mitigação Recomendada**: Adicionar detecção de oscilação limítrofe no `margin_engine.py`: se houver alternância entre faixas $< 79$ e $\ge 79$, arbitrar a favor do preço maior ($\ge 79,00$) para garantir a margem líquida alvo sem risco de déficit.

### [Minor] Finding 3: Transporte de Grandes Extratos Financeiros via Base64
- **Onde**: `01_pareto_diagnosis_and_mcp_mapping.md` (Ferramenta 7: `finance_reconcile_marketplace_statement`).
- **Risco**: Planilhas de conciliação de marketplaces com 40.000 linhas atingem 15-25 MB em disco. A conversão para `file_base64` dentro do envelope JSON-RPC da ferramenta MCP pode estourar limites de payload HTTP ou causar pico excessivo de consumo de memória no processo FastMCP.
- **Mitigação Recomendada**: Permitir, como alternativa ao `file_base64`, o parâmetro `file_storage_path` ou `upload_id` gerado via upload multipart direto no FastAPI, mantendo a ferramenta MCP leve.

### [Minor] Finding 4: Política de Concorrência em Propostas Concorrentes de Preço
- **Onde**: `02_technical_deep_dive_core_use_cases.md` (Seção 2.3).
- **Risco**: Se dois agentes MCP ou um agente e um operador submeterem propostas de preço simultâneas para o mesmo SKU antes da aprovação humana, uma das propostas pode sobrescrever silenciosamente a outra.
- **Mitigação Recomendada**: Exigir na ferramenta `submit_price_proposal_for_approval` verificação de existência de proposta pendente: rejeitar com `409 Conflict` se já houver um `ApprovalRequest` com `state="pending"`, solicitando cancelamento ou aprovação prévia.

---

## 4. Caveats

- A presente revisão concentrou-se nos entregáveis **R1** (`01_pareto_diagnosis_and_mcp_mapping.md`) e **R2** (`02_technical_deep_dive_core_use_cases.md`), bem como em sua aderência aos módulos de domínio do backend. Aspectos comparativos de mercado e arquitetura de infraestrutura externa (R3 e R4) são de escopo complementar e tratados pelo Reviewer 2.
- A mutação de preços em produção depende da implementação do método `update_item_price` em `MercadoLivreService`, que foi corretamente diagnosticado como pendente no estudo.

---

## 5. Conclusion (Conclusão e Veredito)

**Veredito: APPROVE**

Os documentos R1 e R2 cumprem com excelência todos os requisitos do `ORIGINAL_REQUEST.md`:
1. **Completude Total**: Os 7 módulos centrais (`sales`, `mercado_livre`, `inventory`, `finance`, `workflow`, `rma`, `forecasting`) foram profundamente diagnosticados com referências verificáveis a classes, funções e esquemas de dados reais do Pareto.
2. **Catálogo MCP Rigoroso**: 12 Recursos, 12 Ferramentas e 6 Prompts formalmente descritos com contratos JSON Schema Draft-07 válidos, bindings de backend e anotações de efeitos colaterais.
3. **Arquitetura HITL Blindada**: Modelagem em 2 etapas que impede qualquer mutação externa desgovernada, com contratos completos de proposta e aprovação, 4 circuit breakers econômicos e auditoria imutável.
4. **Princípio Zero-Math**: Separação irrestrita entre cálculo determinístico em Python/Pandas/openpyxl e raciocínio qualitativo por LLM, eliminando riscos de alucinação contábil ou fiscal.
5. **Integração com o Transactional Outbox**: Alinhamento robusto com `OperationalEvent`, deduplicação SHA-256 em `OperationalCase`, gate de evidência factual mandatória e invalidação de decisões via `DecisionInvalidator`.
6. **Integridade Absoluta**: Nenhuma violação de integridade, código de fachada ou teste fictício foi detectado.

---

## 6. Verification Method (Método de Verificação Independente)

Para reproduzir e atestar os resultados desta auditoria:
1. **Executar Testes Unitários e de Integração**:
   ```powershell
   backend/.venv/Scripts/pytest.exe backend/tests/test_workflow_cases_and_events.py -v
   backend/.venv/Scripts/pytest.exe backend/tests/test_l1_integration_scenarios.py -k "deterministic_core or guidance or stockout" -v
   backend/.venv/Scripts/pytest.exe backend/tests/test_focus_copilot.py -v
   ```
2. **Conferência de Schemas JSON**:
   Extrair e validar todos os blocos ````json```` dos documentos R1 e R2 garantindo a presença do cabeçalho Draft-07 e sintaxe RFC 8259.
3. **Inspeção de Código-Fonte**:
   - `backend/app/modules/sales/margin_engine.py:283-325` (Ponto fixo)
   - `backend/app/modules/sales/analytics_service.py:1464-1542` (Elasticidade Pearson)
   - `backend/app/modules/tasks/workflow_models.py:12-56` (ApprovalRequest / ApprovalDecision)
   - `backend/app/modules/workflow/service.py:410-418` (Portão de evidência $\ge 5$)
   - `backend/app/modules/purchase/math_logic.py:231-238` e `348-353` (CBM e rateio de frete)
   - `backend/app/modules/inventory/abc_xyz_service.py:104-155` (Matriz ABC/XYZ)
   - `backend/app/modules/forecasting/decision_engine.py:32-42` (Service level map)
