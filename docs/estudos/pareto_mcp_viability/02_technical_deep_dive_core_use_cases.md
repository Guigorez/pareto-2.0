# Estudo de Viabilidade MCP no Pareto 2.0 — Análise Técnica Aprofundada dos Casos de Uso Centrais

**Documento**: `docs/estudos/pareto_mcp_viability/02_technical_deep_dive_core_use_cases.md`  
**Milestone**: M2 (Requisito R2 — Análise Técnica dos Casos de Uso Fundamentais)  
**Data de Referência**: 2026-09-11  
**Status**: Produção / Definitivo  
**Autor**: Worker M2 (Pareto MCP Engineering Group)  
**Dependências e Contratos**: R1 (`01_pareto_diagnosis_and_mcp_mapping.md`), R3 (`03_tradeoff_matrix_and_alternatives.md`)

---

## Sumário Executivo do M2

Este documento estabelece o detalhamento técnico e aprofundado dos três casos de uso centrais avaliados para a integração do **Model Context Protocol (MCP)** ao ecossistema do **Pareto 2.0**:

1. **Alteração de Preços com Governança Human-in-the-Loop (HITL)**: Arquitetura de dois estágios para precificação dinâmica assistida por IA, blindada por salvaguardas econômicas de margem, limites percentuais de variação, gates de ruptura de cadeia de suprimentos e execução transacional estrita via Transactional Outbox e aprovação humana no ERP.
2. **Manipulação e Consolidação de Planilhas e Relatórios**: Confronto técnico rigoroso entre processamento determinístico em Python/Pandas/openpyxl encapsulado em Ferramentas MCP versus processamento puramente generativo em LLMs, analisado em três cenários reais do Pareto (cubagem e frete marítimo de contêineres, conciliação financeira de extratos de marketplace e curvas dinâmicas ABC/XYZ).
3. **Orquestração de Workflows Autônomos e Cross-Módulos**: Integração com o motor transacional de eventos (`operational_events`), gestão de casos operacionais deduplicados (`operational_cases`), portões de evidência factual mandatória, cascata automática de invalidação de decisões (`DecisionInvalidator`) e diretrizes para independência total de provedores de LLM.

Todas as especificações aqui contidas baseiam-se estritamente nas implementações reais dos módulos em `backend/app/modules/`, rejeitando abstrações hipotéticas e garantindo viabilidade de engenharia imediata.

---

## 1. Introdução e Contexto Arquitetural

O **Pareto 2.0** é uma plataforma de gestão operacional, financeira e de supply chain para e-commerce multicanal, cujo backend foi construído sob o framework **FastAPI 0.141.1** com banco de dados relacional **PostgreSQL 16** via **SQLAlchemy AsyncSession**, integrando Polars e Pandas para analytics e relatórios em openpyxl.

A motivação para introduzir o protocolo MCP não reside em substituir as regras de negócio determinísticas por modelos probabilísticos, mas em **instituir uma interface padronizada, contextual e com validação rígida de tipos** entre agentes inteligentes (como Guilhermina em marketing, Nala em comércio exterior e Copilotos operacionais) e os serviços do ERP.

### Princípios Arquiteturais Inegociáveis do M2:
1. **Determinismo no Núcleo de Negócio**: Nenhuma operação aritmética, cálculo de impostos (DIFAL, ICMS, PIS, COFINS, II, IPI), margem líquida, rateio de cubagem ou conciliação contábil pode ser executada probabilisticamente por LLMs. O cálculo é 100% responsabilidade do código Python nos módulos de domínio.
2. **Separação Estrita de Privilégios (HITL)**: Agentes autônomos possuem autorização para leitura de contexto (MCP Resources) e execução de simulações ou submissão de propostas (MCP Tools). **Nenhuma mutação em canais externos (Mercado Livre, Bling, etc.) pode ser disparada diretamente por uma chamada de ferramenta autônoma da IA**. A mutação externa exige aprovação física de um supervisor humano via interface web do Pareto ERP.
3. **Transacionalidade e Idempotência**: Toda intenção de escrita gerada pelo ecossistema MCP deve transitar pelo motor de **Transactional Outbox** (`operational_events`) e vincular-se a um **Caso Operacional** (`operational_cases`), assegurando consistência atômica, tolerância a falhas e trilha de auditoria indelével.

---

## 2. Caso de Uso 1: Alteração de Preços com Human-in-the-Loop (HITL)

O reajuste de preços de venda em canais de marketplace é uma das operações de maior alavancagem de rentabilidade, mas também de maior risco operacional no e-commerce. Uma precificação incorreta decorrente de alucinação de LLM, erro de escala decimal ou perda de sincronismo com o custo de reposição pode provocar prejuízos financeiros devastadores em minutos ou quebrar acordos de competitividade na plataforma.

Para mitigar esse risco, o ecossistema MCP do Pareto adota o padrão **2-Stage Human-in-the-Loop Workflow**.

### 2.1 Visão Geral e Diagrama de Fluxo Ponta a Ponta

```
+──────────────────────────────────────────────────────────────────────────────────────────────────+
| FASE 1: GERAÇÃO E AUDITORIA DA PROPOSTA (IA / AGENTE MCP)                                        |
+──────────────────────────────────────────────────────────────────────────────────────────────────+
   Agente Inteligente / Copilot (OpenRouter / Gemini / Claude)
         │
         │ 1. Consulta Recursos MCP (Contexto Read-Only)
         │    - pareto://sales/elasticity/{company_id}/{sku} (Histórico de sensibilidade)
         │    - pareto://inventory/stock-position (Estoque atual e pedidos em trânsito)
         ▼
   Ferramenta MCP: `simulate_price_impact`
         │
         │ 2. Executa cálculo determinístico:
         │    - margin_engine.py:estimate_marketplace_target_price(...)
         │    - analytics_service.py:get_price_elasticity_proxy(...)
         │    - Valida Salvaguardas (Markup, Margem Líquida >= 15%, Variação <= 15%)
         ▼
   Ferramenta MCP: `submit_price_proposal_for_approval`
         │
         │ 3. Grava Snapshot Imutável e Cria Caso Operacional:
         │    - INSERT task_approval_requests (snapshot JSON serializado)
         │    - INSERT/UPDATE operational_cases (category="PRICE_MUTATION_PROPOSAL", hash SHA-256)
         │    - WorkflowService.emit_event_in_tx(event_type="price_proposal_created")
         ▼
   Banco de Dados PostgreSQL (Transação Atômica)
         │
         ▼
+──────────────────────────────────────────────────────────────────────────────────────────────────+
| FASE 2: GOVERNANÇA HUMANA E EXECUÇÃO EXTERNA (PARETO ERP + OUTBOX)                               |
+──────────────────────────────────────────────────────────────────────────────────────────────────+
   Supervisor Humano no Pareto ERP UI (Frontend React)
         │
         │ 4. Analisa Proposta na tela de Tarefas / Gestão de Metas
         │    - Inspeciona Preço Atual vs Sugerido, Margem Projetada, Elasticidade e Justificativa
         ▼
   Pareto Backend Service: `decide_task_approval(decision="approve")`
         │
         │ 5. Validação de Governança:
         │    - Verifica permissão de supervisor (RequirePermission("pricing", "approve"))
         │    - Valida que o aprovador é diferente do solicitante (actor_id != requested_by)
         │    - Grava ApprovalDecision em `task_approval_decisions`
         │    - WorkflowService.emit_event_in_tx(event_type="price_change_approved")
         ▼
   Transactional Outbox Worker (`WorkflowService.process_pending_events`)
         │
         │ 6. Processamento Assíncrono com Lease-Locking:
         │    - Obtém lock de execução em `operational_events` (locked_until = now + 60s)
         │    - Consulta `MercadoLivreService.get_valid_access_token(company_id)` (refresh com 5 min de buffer)
         │    - Executa PUT https://api.mercadolibre.com/items/{item_id} {"price": novo_preco}
         │    - Tratamento de HTTP 429 com backoff exponencial
         ▼
   Pós-Execução e Conciliação Interna:
         │
         │ 7. Finalização Atômica:
         │    - Atualiza metas semanais: `GoalProduct.weekly_config`
         │    - Registra log imutável de auditoria: `GoalActivityLog` e `audit_events`
         │    - Encerra caso com evidência: `WorkflowService.resolve_case(...)`
         ▼
   Conclusão com Sucesso
```

#### Diagrama de Sequência em Notação Mermaid:

```mermaid
sequenceDiagram
    autonumber
    actor Agente as Agente MCP (LLM)
    participant MCP as Servidor FastMCP
    participant Domain as Pareto Domain Services
    participant DB as PostgreSQL 16
    actor Humano as Supervisor Humano
    participant UI as Pareto ERP Frontend
    participant Worker as Outbox Worker
    participant Meli as API Mercado Livre

    Note over Agente,MCP: FASE 1: Simulação e Proposta
    Agente->>MCP: call_tool("simulate_price_impact", {sku, proposed_price})
    MCP->>Domain: compute_item_economics & check_circuit_breakers
    Domain-->>MCP: {margin_pct: 22.4, valid: true}
    MCP-->>Agente: Retorna impacto e viabilidade
    Agente->>MCP: call_tool("submit_price_proposal_for_approval", {sku, proposed_price, justification})
    MCP->>Domain: Criar ApprovalRequest e OperationalCase
    Domain->>DB: INSERT task_approval_requests & operational_events
    DB-->>MCP: Commit da proposta (outbox event_id)
    MCP-->>Agente: {status: "PENDING_HUMAN_APPROVAL", task_id: 1042}

    Note over Humano,Meli: FASE 2: Revisão e Execução Externa
    UI->>Humano: Exibe proposta com diff de margem e elasticidade
    Humano->>UI: Clica em "Aprovar Alteração de Preço"
    UI->>Domain: POST /tasks/{id}/approval/decide {decision: "approve"}
    Domain->>DB: INSERT task_approval_decisions & operational_events("price_change_approved")
    Domain-->>UI: 200 OK (Aprovado)
    Worker->>DB: process_pending_events() [CLAIMED lease]
    Worker->>Domain: MercadoLivreService.get_valid_access_token()
    Worker->>Meli: PUT /items/{item_id} {"price": proposed_price}
    Meli-->>Worker: HTTP 200 OK {"status": "active", "price": proposed_price}
    Worker->>DB: UPDATE GoalProduct, INSERT GoalActivityLog, resolve_case()
    Worker->>DB: UPDATE operational_events (status: "PROCESSED")
```

---

### 2.2 Modelagem Matemática e Motores de Cálculo

Toda recomendação de preço elaborada no âmbito do MCP apoia-se em dois motores de cálculo já implementados e validados no backend do Pareto: o motor de ponto fixo de margem em `backend/app/modules/sales/margin_engine.py` e o estimador de elasticidade de demanda em `backend/app/modules/sales/analytics_service.py`.

#### 2.2.1 Ponto Fixo Iterativo do Preço Alvo (`estimate_marketplace_target_price`)
Nos marketplaces (notadamente Mercado Livre e Shopee), a comissão incide sobre o preço de venda bruto praticado, enquanto os custos fixos operacionais, fretes tabelados e custos unitários de aquisição (CMV/CIF) são valores absolutos ou variáveis em cascata. Para determinar o preço de equilíbrio que atinge exatamente a margem líquida desejada ($\text{target\_margin\_pct}$), o Pareto implementa um solver de ponto fixo iterativo:

$$\text{guess}_{k+1} = \frac{\text{fixed\_unit\_costs} + \text{fixed\_fee}}{1.0 - \left(\frac{\text{commission\_pct}}{100} + \frac{\text{pix\_subsidy\_pct}}{100} + \text{freight\_rate} + \text{tax\_rate} + \text{logistics\_rate} + \text{ads\_rate} + \text{target\_margin\_pct}\right)}$$

Onde:
- $\text{fixed\_unit\_costs}$: Custo unitário de reposição do produto, extraído de `PurchaseItem.unit_final_cost` ou `Inventory.cost_price`.
- $\text{fixed\_fee}$: Tarifa fixa por transação cobrada pelo marketplace para itens abaixo do teto de isenção (ex.: R$ 6,00 ou R$ 6,50 para produtos com preço $< \text{R\$\ } 79,00$ no Mercado Livre).
- $\text{commission\_pct}$: Percentual dinâmico da categoria no marketplace, resolvido via `resolve_commission_rule(guess_k, channel, configs)` que lida com degraus tarifários.
- $\text{pix\_subsidy\_pct}$: Subsídio de intermediação financeira por meio de pagamento à vista.
- $\text{freight\_rate}, \text{tax\_rate}, \text{logistics\_rate}, \text{ads\_rate}$: Alíquotas normalizadas de frete médio, impostos da empresa (Simples Nacional ou Lucro Presumido/Real via `resolve_taxes`), custo 3PL (LisaLog) e taxa de ACOS alvo.
- **Critério de Convergência**: O algoritmo itera até no máximo 8 ciclos (`range(8)`), encerrando antecipadamente quando $|\text{guess}_{k+1} - \text{guess}_k| < 0{,}01$ (precisão ao centavo). Se as alíquotas somadas ultrapassarem $100\%$ ($\text{total\_var\_rates} \ge 1{,}0$), o solver aborta para evitar singularidade matemática por divisão por zero ou valor negativo.

#### 2.2.2 Decomposição Econômica Unitária (`compute_item_economics`)
A margem líquida simulada é auditada pela função analítica:

$$\text{profit} = \text{revenue} - \text{total\_cost} - (\text{commission} + \text{freight} + \text{taxes} + \text{logistics}) - \text{ads} + \text{tax\_credit}$$

$$\text{margin\_percent} = \left(\frac{\text{profit}}{\text{revenue}}\right) \times 100$$

#### 2.2.3 Proxy de Elasticidade de Preço (`get_price_elasticity_proxy`)
Localizado em `backend/app/modules/sales/analytics_service.py:1464-1540`, este serviço avalia uma janela retrospectiva de 8 semanas de vendas reais daquele SKU na tabela `sales`:

1. Calcula a série semanal de pares ordenados: Ticket Médio do Item ($P_w$) e Volume de Itens Faturados ($Q_w$).
2. Computa o coeficiente de correlação linear de Pearson ($\rho$):
   $$\rho = \frac{\sum_{w=1}^N (P_w - \bar{P})(Q_w - \bar{Q})}{\sqrt{\sum_{w=1}^N (P_w - \bar{P})^2} \sqrt{\sum_{w=1}^N (Q_w - \bar{Q})^2}}$$
3. Interpretação formal de domínio:
   - $\rho \le -0{,}30$: **Sensível a preço** (Demanda Elástica). Reduções no preço geram incrementos expressivos no volume; aumentos de preço reduzem severamente o giro.
   - $\rho \ge +0{,}30$: **Demanda premium** (Comportamento Inelástico / Veblen / Baixa concorrência). Aumentos de preço preservam ou aumentam o volume; descontos depreciam a percepção de valor.
   - $-0{,}30 < \rho < +0{,}30$: **Neutro**. Flutuações de volume decorrem prioritariamente de sazonalidade, visibilidade de anúncios ou fatores exógenos.

---

### 2.3 Contratos Formais de Schema JSON

Para assegurar interoperabilidade formal entre agentes MCP, o backend Pareto e o supervisor humano, definem-se os contratos de payload padronizados:

#### 2.3.1 Contrato da Proposta (`PriceProposalPayload`)
Gravado no campo `snapshot` de `task_approval_requests` e associado ao `OperationalCase`:

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "PriceProposalPayload",
  "type": "object",
  "properties": {
    "proposal_id": { "type": "string", "format": "uuid" },
    "company_id": { "type": "integer" },
    "sku": { "type": "string" },
    "marketplace": { "type": "string", "enum": ["MERCADO LIVRE", "SHOPEE", "AMAZON", "BLING"] },
    "external_item_id": { "type": "string" },
    "pricing_data": {
      "type": "object",
      "properties": {
        "current_price": { "type": "number", "minimum": 0.01 },
        "proposed_price": { "type": "number", "minimum": 0.01 },
        "price_delta_absolute": { "type": "number" },
        "price_delta_percent": { "type": "number" },
        "unit_cost_cif": { "type": "number", "minimum": 0.01 },
        "markup_rate": { "type": "number" }
      },
      "required": ["current_price", "proposed_price", "price_delta_percent", "unit_cost_cif", "markup_rate"]
    },
    "projected_economics": {
      "type": "object",
      "properties": {
        "current_margin_percent": { "type": "number" },
        "projected_margin_percent": { "type": "number" },
        "projected_contribution_margin_brl": { "type": "number" },
        "estimated_weekly_volume": { "type": "integer" },
        "commission_rate_percent": { "type": "number" },
        "fixed_fee_brl": { "type": "number" },
        "freight_cost_brl": { "type": "number" },
        "taxes_rate_percent": { "type": "number" }
      },
      "required": ["current_margin_percent", "projected_margin_percent", "projected_contribution_margin_brl"]
    },
    "market_context": {
      "type": "object",
      "properties": {
        "elasticity_correlation": { "type": "number" },
        "elasticity_category": { "type": "string", "enum": ["Sensivel a preco", "Demanda premium", "Neutro"] },
        "bcg_quadrant": { "type": "string", "enum": ["Stars", "Cash Cows", "Question Marks", "Dogs"] },
        "physical_stock_available": { "type": "number" },
        "supply_gap_active": { "type": "boolean" },
        "days_until_stockout": { "type": "number" },
        "days_until_inbound_arrival": { "type": ["number", "null"] }
      },
      "required": ["elasticity_correlation", "elasticity_category", "supply_gap_active"]
    },
    "governance": {
      "type": "object",
      "properties": {
        "requested_by": { "type": "string" },
        "agent_model": { "type": "string" },
        "justification": { "type": "string", "minLength": 15 },
        "circuit_breaker_evaluation": {
          "type": "object",
          "properties": {
            "passed_margin_circuit_breaker": { "type": "boolean" },
            "passed_variation_limit": { "type": "boolean" },
            "passed_supply_gap_gate": { "type": "boolean" }
          },
          "required": ["passed_margin_circuit_breaker", "passed_variation_limit", "passed_supply_gap_gate"]
        },
        "created_at": { "type": "string", "format": "date-time" }
      },
      "required": ["requested_by", "justification", "circuit_breaker_evaluation", "created_at"]
    }
  },
  "required": ["proposal_id", "company_id", "sku", "marketplace", "external_item_id", "pricing_data", "projected_economics", "market_context", "governance"]
}
```

#### 2.3.2 Contrato da Decisão Humana (`PriceApprovalPayload`)
Registrado em `task_approval_decisions` e despachado para o Transactional Outbox:

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "PriceApprovalPayload",
  "type": "object",
  "properties": {
    "decision_id": { "type": "string", "format": "uuid" },
    "proposal_id": { "type": "string", "format": "uuid" },
    "task_id": { "type": "integer" },
    "case_id": { "type": "string" },
    "company_id": { "type": "integer" },
    "decision": { "type": "string", "enum": ["approve", "changes_requested", "reject"] },
    "supervisor_user_id": { "type": "string" },
    "supervisor_user_name": { "type": "string" },
    "evaluated_task_version": { "type": "integer" },
    "effective_price": { "type": "number", "minimum": 0.01 },
    "decision_notes": { "type": "string" },
    "authorized_at": { "type": "string", "format": "date-time" },
    "outbox_dispatch_key": { "type": "string" }
  },
  "required": ["decision_id", "proposal_id", "task_id", "case_id", "company_id", "decision", "supervisor_user_id", "effective_price", "authorized_at"]
}
```

---

### 2.4 Salvaguardas, Circuit Breakers e Portais de Invalidação

Para impedir que agentes MCP causem avarias comerciais ou proponham preços inviáveis, o Pareto implementa 4 camadas consecutivas de Circuit Breakers:

```
[Simulação de Preço] 
       │
       ▼
[CB 1: Margem Líquida >= 15% & Markup Positivo] ──(Falhou)──► Bloqueio Imediato: BLOCKED_BY_SAFEGUARD
       │ (Passou)
       ▼
[CB 2: Variação Máxima ±15% no Ciclo] ───────────(Falhou)──► Bloqueio Imediato: EXCEEDED_VARIATION_LIMIT
       │ (Passou)
       ▼
[CB 3: Balizadores Floor/Ceiling (0.5x - 2.0x)] ───(Falhou)──► Bloqueio Imediato: OUT_OF_BOUNDS_HALLUCINATION
       │ (Passou)
       ▼
[CB 4: Supply Gap Gate (Atraso de Inbound)] ─────(Falhou)──► Desconto Rejeitado: SUPPLY_GAP_PREVENTS_DISCOUNT
       │ (Passou)
       ▼
[Gera Proposta HITL para o Supervisor]
```

1. **Circuit Breaker 1 — Margem Líquida Mínima e Markup de Proteção**:
   - Critério: $\text{projected\_margin\_percent} \ge 15{,}0\%$ e $\text{proposed\_price} \ge \text{cost\_price} \times 1{,}25$.
   - Racional: Nenhum produto no canal de marketplace pode ser ofertado abaixo de 15% de margem líquida sem uma deliberação estratégica de liquidação de estoque obsoleto (Classe CZ). O agente inteligente não possui autoridade para sugerir margens deficitárias.
2. **Circuit Breaker 2 — Banda de Variação Percentual Máxima ($\pm 15\%$ por Ciclo)**:
   - Critério: $\left|\frac{\text{proposed\_price} - \text{current\_price}}{\text{current\_price}}\right| \le 0{,}15$.
   - Racional: Protege contra choques abruptos de conversão e penalizações algorítmicas de relevância no Mercado Livre. Se um produto custa R$ 100,00, a IA só pode propor valores na faixa de R$ 85,00 a R$ 115,00 em uma única rodada.
3. **Circuit Breaker 3 — Balizadores Absolutos de Piso e Teto (Floor / Ceiling Guardrails)**:
   - Critério: $\text{proposed\_price} \in [0{,}50 \times \bar{P}_{30\text{d}}, 2{,}00 \times \bar{P}_{30\text{d}}]$.
   - Racional: Barreira definitiva contra alucinações de ponto flutuante ou erros de vírgula/tokenização da LLM (ex.: transformar um item de R$ 150,00 em R$ 15,00 ou R$ 1.500,00).
4. **Circuit Breaker 4 — Gate de Ruptura de Cadeia / Supply Gap (`AdsGuidanceService`)**:
   - Critério: Se `has_supply_gap = True` (ou seja, $\text{days\_until\_inbound} > \text{days\_until\_stockout}$) ou se `DecisionInvalidator.is_sku_invalidated_since(sku)` retornar ativo, **é terminantemente proibida qualquer redução de preço**.
   - Racional: Reduzir preço em um produto cuja reposição internacional está atrasada apenas acelera a ruptura física de estoque (*stockout*), degradando o posicionamento do anúncio e incorrendo em custos desnecessários de aceleração de demanda. Nessa circunstância, a recomendação correta é a manutenção ou ligeira elevação de preço para preservar estoque até o desembarque do contêiner.
5. **Trilha de Auditoria Imutável**:
   - Toda proposta criada grava evento em `operational_events` e no histórico de metas `GoalActivityLog` com `action_type="ai_suggestion"`, `old_value`, `new_value`, identificador do modelo (`author="Guilhermina Megatron / MCP"`).
   - Toda aprovação humana grava `GoalActivityLog` com `action_type="price_change"` e em `audit_events` com `actor_type="user"`, garantindo conformidade jurídica e rastreabilidade total.

---

### 2.5 Interação com API Externa (Mercado Livre) e Análise de Gaps

A execução externa da alteração de preço ocorre estritamente após a decisão favorável do supervisor humano, acionada pelo trabalhador do Outbox.

#### 2.5.1 Gerenciamento de Autenticação OAuth e Buffer de 5 Minutos
A tabela `mercado_livre_auth` armazena `access_token`, `refresh_token` e `expires_at` por empresa. O método `MercadoLivreService.get_valid_access_token(company_id)` em `backend/app/modules/mercado_livre/services.py:99-112` implementa renovação proativa:

```python
# Verificação proativa com buffer de segurança de 300 segundos (5 minutos)
if auth.expires_at and auth.expires_at <= datetime.utcnow() + timedelta(minutes=5):
    return await self.refresh_token(company_id)
return auth.access_token
```
Essa abordagem garante que nenhuma requisição de mutação externa falhe por expiração de token em trânsito.

#### 2.5.2 Gerenciamento de Rate Limits (HTTP 429) e Backoff
A API do Mercado Livre impõe limites estritos de taxa por aplicação e vendedor (~180 a 300 chamadas por minuto).
Quando a resposta retorna `HTTP 429 Too Many Requests`:
- O worker extrai o cabeçalho `X-RateLimit-Reset` ou aplica recuo exponencial com jitter:
  $$t_{\text{wait}} = 2^{\text{retry\_count}} + \text{random}(0, 1) \quad (\text{segundos})$$
- O evento no Outbox tem seu `locked_until` reagendado e seu `retry_count` incrementado. Em caso de 5 falhas consecutivas, transita para `DEAD_LETTER` sem travar a fila geral de eventos.

#### 2.5.3 Análise de Gaps na Codebase Atual do Pareto
Durante a inspeção minuciosa de `backend/app/modules/mercado_livre/`, identificou-se o seguinte gap arquitetural:
- **Diagnóstico**: O módulo possui métodos para obter dados do usuário (`get_user_info`), sincronizar pedidos (`get_sales_orders`), consultar anúncios patrocinados (`get_product_ads_campaigns`) e taxas de envio (`sync_orders_and_commissions`). No entanto, **não existe método de mutação de preço em `services.py` nem rota correspondente em `router.py`**.
- **Solução Mandatória**: Para habilitar o fluxo HITL proposto, é necessário estender `MercadoLivreService` com o método determinístico `update_item_price`:

```python
async def update_item_price(
    self, company_id: int, ml_item_id: str, new_price: float
) -> dict[str, Any]:
    """Atualiza o preço de venda de um anúncio no Mercado Livre."""
    token = await self.get_valid_access_token(company_id)
    url = f"{self.BASE_URL}/items/{ml_item_id}"
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }
    payload = {"price": round(float(new_price), 2)}
    
    async with httpx.AsyncClient(timeout=15.0) as client:
        response = await client.put(url, json=payload, headers=headers)
        if response.status_code == 429:
            retry_after = response.headers.get("X-RateLimit-Reset", 5)
            raise RateLimitException(f"Rate limited by Meli. Reset in {retry_after}s")
        if not response.is_success:
            raise ExternalApiException(
                f"Meli price update failed: {response.status_code} - {response.text}"
            )
        return response.json()
```

---

## 3. Caso de Uso 2: Manipulação e Consolidação de Planilhas e Relatórios

O cotidiano operacional de um e-commerce envolve arquivos volumosos: declarações de importação com centenas de SKUs, relatórios de cubagem de contêineres marítimos, extratos de fechamento financeiro do Mercado Livre com 15.000 a 40.000 linhas e matrizes de demanda ABC/XYZ.

Avalia-se a seguir a escolha entre **processamento determinístico em Python/Pandas/openpyxl encapsulado em Ferramentas MCP** versus **ingestão e análise puramente generativa em LLMs**.

### 3.1 Confronto Conceitual e Arquitetural: Determinístico vs Generativo

| Dimensão Crítica | Processamento Determinístico (Python / Pandas / openpyxl em MCP Tools) | Processamento Generativo (LLM recebendo texto/tabelas no Prompt) | Veredito Arquitetural para o Pareto |
| :--- | :--- | :--- | :--- |
| **Precisão Aritmética e Arredondamento** | **100% Exato e Reprodutível**. Cálculos executados em ponto flutuante IEEE 754 ou módulo `Decimal`. Zero desvio acumulado em 50.000 somas. | **Inaceitável para Finanças**. LLMs não operam lógica aritmética; realizam previsão de próximo token. Ao somar milhares de linhas, ocorrem erros sistemáticos de arredondamento e alucinações de totais. | **Exclusivamente Determinístico**. Erros em DRE e comissões violam regras contábeis e fiscais. |
| **Escala, Janela de Contexto e Latência** | **O(N) em memória RAM**. Pandas consome ~25MB de RAM e processa 20.000 linhas em menos de 300 ms. | **Exaustão de Contexto e Latência Proibitiva**. Um extrato de 15.000 linhas consome entre 1,5M e 3,0M tokens. O envio desse payload trava a janela de contexto ou gera latência de inferência superior a 60-120 segundos. | **Exclusivamente Determinístico**. Planilhas brutas jamais devem entrar no prompt da LLM. |
| **Custo de Inferência / Tokens** | **Custo Zero de Tokens**. Processamento local na CPU do servidor existente. | **Custo Financeiro Extremo**. Ingerir planilhas de 20MB em modelos como Claude 3.5 Sonnet ou GPT-4o custaria entre US$ 4,50 e US$ 25,00 **por arquivo analisado**, inviabilizando a operação. | **Exclusivamente Determinístico**. Economia direta de milhares de dólares por mês. |
| **Quirks de Formatação e Idiossincrasias Brasileiras** | **Robusto via Código Específico**. Tratamento de cabeçalhos na linha 5 (`header=5`), exclusão de pedidos cancelados, regex para moeda `R$ 1.234,56` e datas por extenso em português. | **Frágil e Imprevisível**. Sensível a quebras de linha irregulares, encoding não-UTF8, células mescladas e formatos regionais variados. | **Determinístico via Processadores Existentes** (`MercadoLivreProcessor`, `ShopeeProcessor`). |
| **Conformidade Regulatória e Auditoria** | **Totalmente Auditável**. Mesmo arquivo de entrada sempre produz o mesmo DRE ou Rateio de CBM. Logs gravados em `audit_events`. | **Não-Determinístico**. Variações na temperatura do modelo ou atualizações de versão geram números divergentes entre execuções consecutivas. | **Exclusivamente Determinístico**. |
| **Ponto Forte da LLM Generativa** | Inapropriado para gerar sínteses semânticas ou hipóteses causais qualitativas. | **Excelente em Síntese Qualitativa**. A LLM brilha ao responder: *"Por que a margem de contribuição caiu 4,2% em julho?"* ou *"Identifique o padrão dos 3 produtos com maior índice de devolução no extrato"*. | **Divisão Sinérgica de Trabalho**. |

#### O Padrão de Divisão de Trabalho Sinérgico (Work Division Pattern):
```
[Arquivo .XLSX / .CSV Bruto] 
       │
       ▼
[Ferramenta MCP Determinística (Pandas / openpyxl)]
   - Lê, sanitiza, normaliza formatos BRL
   - Calcula somatórios, médias ponderadas, rateios e CBM exatos
   - Identifica anomalias e desvios estatísticos
       │
       ▼
[Payload JSON Condensado de Diagnóstico (1-2 KB / ~500 tokens)]
       │
       ▼
[LLM / Agente Inteligente]
   - Interpreta o cenário comercial
   - Redige justificativas executivas e hipóteses de causa-raiz
   - Estrutura recomendações acionáveis para o operador
```

---

### 3.2 Cenário Real 1: Cálculo de CBM de Contêineres e Rateio de Frete Marítimo

No comércio exterior do Pareto, a importação de produtos físicos exige o aproveitamento ótimo do espaço tridimensional de contêineres e a correta apropriação dos custos de transporte no custo unitário desembarcado (*landed cost*).

#### 3.2.1 Fórmulas e Regras de Domínio (`purchase/math_logic.py`)
Cada produto em `PurchaseItem` possui medidas de caixa de despacho (master carton) registradas em centímetros: comprimento (`carton_length`), largura (`carton_width`) e altura (`carton_height`), além de unidades por caixa (`quantity_per_carton`):

1. **Volume Cúbico por Caixa Master ($\text{CBM}$)**:
   $$\text{carton\_cbm} = \frac{\text{carton\_length} \times \text{carton\_width} \times \text{carton\_height}}{1.000.000} \quad (\text{em metros cúbicos, } \text{m}^3)$$

2. **Volume Cúbico Total do Item e da Operação**:
   $$\text{carton\_quantity} = \frac{\text{item.quantity}}{\text{item.quantity\_per\_carton}}$$
   $$\text{item.total\_cbm} = \text{carton\_cbm} \times \text{carton\_quantity}$$
   $$\text{global\_cbm\_sum} = \sum_{i=1}^M \text{item}_i\text{.total\_cbm}$$

3. **Capacidades Padronizadas de Contêiner**:
   - Contêiner 40HC (High Cube): $68{,}0\text{ m}^3$
   - Contêiner 40 Dry (Standard): $67{,}0\text{ m}^3$
   - Contêiner 20 Dry: $33{,}0\text{ m}^3$
   - Taxa de Ocupação: $\text{occupancy\_pct} = \left(\frac{\text{global\_cbm\_sum}}{68{,}0}\right) \times 100\%$

4. **Rateio de Frete Marítimo por Volume (CBM Ratio)**:
   Diferente dos impostos de importação que incidem sobre o valor aduaneiro/peso líquido, o frete marítimo internacional é cobrado por contêiner fechado ou por metro cúbico. A matemática do Pareto em `purchase/math_logic.py:348-351` apropria o frete com base estrita no volume:
   $$\text{cbm\_ratio}_i = \frac{\text{item}_i\text{.total\_cbm}}{\text{global\_cbm\_sum}}$$
   $$\text{item}_i\text{.freight\_cost} = \text{total\_freight\_brl} \times \text{cbm\_ratio}_i$$

#### 3.2.2 Geração de Packing List com `openpyxl`
O serviço `backend/app/modules/reports/xlsx_service.py:1392-1442` (`generate_packing_list_xlsx`) compila o manifesto de embarque aplicando estilos corporativos do Pareto (Slate-800 `#1E293B` para cabeçalhos e Emerald-500 `#10B981` para destaques de cubagem e totais).

#### 3.2.3 Exposição MCP
- **MCP Tool**: `purchase_simulate_container_consolidation` (recebe lista de SKUs e quantidades; retorna ocupação de CBM em 40HC, sobra cúbica e rateio de frete projetado).
- **MCP Resource**: `pareto://purchase/operations/{operation_id}/cbm-manifest` (retorna o sumário de cubagem e pesos em JSON para que o agente Nala redija o briefing de estufagem).

---

### 3.3 Cenário Real 2: Conciliação Financeira de Extratos de Marketplace

A conciliação de faturamento e tarifas de marketplace é processada por pipelines dedicados baseados em Pandas em `backend/app/modules/finance/marketplace/processors/`.

#### 3.3.1 Pipeline do Processador Mercado Livre (`MercadoLivreProcessor`)
1. **Offset de Cabeçalho**: Identifica que o arquivo Excel oficial do Mercado Livre possui 4 linhas de metadados antes da tabela real de transações, exigindo `header=5` (`_read_excel_bytes`).
2. **Filtragem de Cancelamentos**: Exclui pedidos cujo status contenha os termos de `STATUS_CANCELADOS` ("Cancelada pelo comprador", "Pacote cancelado pelo Mercado Livre", "Você cancelou a venda").
3. **Limpeza de Moeda e Formatação BRL**: Converte strings monetárias brasileiras (ex: `"R$ 1.450,80"` ou `"-12,50"`) para floats puros, preenchendo ausências com `0.0`.
4. **Segregação de Marcas**: Aplica regex para separar a linha Novoon (Air Fryers e Mixers) do catálogo geral da AnimoShop, permitindo conciliação segregada por centro de custo.

#### 3.3.2 Alimentação da Demonstração do Resultado do Exercício (DRE)
Os dados normalizados alimentam `backend/app/modules/finance/dre_service.py:DREService._compute_single`:
- **Bloco 1 (Receita)**: Faturamento bruto conciliado menos impostos e devoluções.
- **Bloco 2 (COGS / CMV)**: Custo da mercadoria vendida, comparando o CMV projetado com o custo de reposição do inventário.
- **Bloco 3 (Despesas Variáveis)**: Comissões reais faturadas pelo Mercado Livre versus provisão estimada na venda, fretes cobrados e investimento real em publicidade (Product Ads).
- **Blocos 4 e 5 (Despesas Fixas e Financeiras)**: Alocações do LisaLog (armazenagem fixa vs manuseio variável) e juros bancários.
- **Fechamento de Período**: O fechamento formal é snapshotado em `DREPeriodClosing` com os estados `draft` $\to$ `in_review` $\to$ `approved`.

#### 3.3.3 Exposição MCP
- **MCP Tool**: `finance_reconcile_marketplace_statement` (recebe bytes do extrato base64, executa o processador Pandas determinístico e retorna relatório de discrepâncias de comissões e fretes em JSON).
- **MCP Resource**: `pareto://finance/dre/monthly-statement?year={y}&month={m}` (fornece a árvore consolidada da DRE para auditoria da LLM).

---

### 3.4 Cenário Real 3: Curvas Dinâmicas ABC/XYZ e S&OP com Forecasting

Diferente de sistemas legados que persistem curvas ABC estáticas e desatualizadas, o Pareto calcula a classificação ABC/XYZ **dinamicamente on-the-fly** sobre os dados transacionais dos últimos 6 meses em `backend/app/modules/inventory/abc_xyz_service.py`.

#### 3.4.1 Fórmulas e Critérios de Classificação
1. **Curva ABC (Participação na Receita Acumulada)**:
   - Ordena os produtos por faturamento decrescente no período.
   - $\text{Share Acumulado} \le 80\% \implies \textbf{Classe A}$ (Alta relevância financeira, ~20% do catálogo).
   - $80\% < \text{Share Acumulado} \le 95\% \implies \textbf{Classe B}$ (Relevância intermediária, ~30% do catálogo).
   - $\text{Share Acumulado} > 95\% \implies \textbf{Classe C}$ (Cauda longa, ~50% do catálogo, baixo impacto).

2. **Curva XYZ (Previsibilidade e Variabilidade da Demanda Semanal)**:
   - Constrói a série temporal de vendas agregada em semanas $w \in \{1, \dots, N\}$.
   - Calcula a média semanal ($\mu$) e o desvio padrão amostral ($\sigma$):
     $$\mu = \frac{1}{N} \sum_{w=1}^N Q_w, \quad \sigma = \sqrt{\frac{1}{N} \sum_{w=1}^N (Q_w - \mu)^2}$$
   - Calcula o Coeficiente de Variação ($CV$):
     $$CV = \left(\frac{\sigma}{\mu}\right) \times 100\%$$
   - Enquadramento:
     - $CV < 50\% \implies \textbf{Classe X}$ (Demanda estável, previsão altamente confiável).
     - $50\% \le CV < 100\% \implies \textbf{Classe Y}$ (Demanda com volatilidade moderada ou sazonalidade).
     - $CV \ge 100\% \implies \textbf{Classe Z}$ (Demanda errática, intermitente ou lumpy demand).

#### 3.4.2 Matriz de 9 Quadrantes e Estratégia de Abastecimento
A combinação resulta em 9 estratégias operacionais (`AX` a `CZ`):
- `AX`: Estoque alto, giro contínuo, recompra automática.
- `AY`: Estoque médio, monitoramento quinzenal.
- `AZ`: Estoque sob demanda com pulmão de segurança ampliado.
- `BX`: Estoque regular, reposição periódica.
- `BY`: Revisão quinzenal de parâmetros.
- `BZ`: Reposição estrita sob pedido de compra.
- `CX`: Estoque mínimo de conveniência.
- `CY`: Baixo estoque, compra sob demanda.
- `CZ`: Candidato a descontinuação / liquidação (baixo giro e alta volatilidade).

#### 3.4.3 Sinergia Direta com o Motor de Previsão (`forecasting/decision_engine.py`)
A classificação dinâmica ABC/XYZ alimenta a política de inventário (`InventoryPolicy`), que calibra automaticamente o **Nível de Serviço Alvo** e, consequentemente, o fator de segurança estatístico ($Z$-score) para o cálculo de estoque de segurança e ponto de pedido:

```python
# backend/app/modules/forecasting/decision_engine.py:32-42
ABC_XYZ_SERVICE_LEVEL_MAP: dict[str, float] = {
    "AX": 0.98,  # 98% de nível de serviço -> Z ~ 2.05 (tolerância mínima a ruptura)
    "AY": 0.95,  # 95% de nível de serviço -> Z ~ 1.65
    "AZ": 0.95,  # 95% de nível de serviço -> Z ~ 1.65
    "BX": 0.93,  # 93% de nível de serviço -> Z ~ 1.48
    "BY": 0.90,  # 90% de nível de serviço -> Z ~ 1.28
    "BZ": 0.88,  # 88% de nível de serviço -> Z ~ 1.17
    "CX": 0.88,  # 88% de nível de serviço -> Z ~ 1.17
    "CY": 0.85,  # 85% de nível de serviço -> Z ~ 1.04
    "CZ": 0.80,  # 80% de nível de serviço -> Z ~ 0.84 (prioriza não imobilizar capital)
}
```

Essa parametrização é consumida na fórmula de Estoque de Segurança ($\text{SS}$):
$$\text{SS} = Z(\text{service\_level}) \times \sqrt{L \times \sigma_D^2 + \mu_D^2 \times \sigma_L^2}$$
Onde $L$ é o lead time do fornecedor, $\sigma_D$ é a variância da demanda e $\sigma_L$ é a incerteza de entrega do fornecedor.

---

## 4. Caso de Uso 3: Orquestração de Workflows Autônomos e Cross-Módulos

A coordenação entre módulos heterogêneos (vendas, suprimentos, marketing e financeiro) não deve ocorrer via chamadas síncronas bloqueantes nem via acoplamento frouxo sem garantias de entrega. O Pareto possui um motor nativo de **Transactional Outbox** e **Casos Operacionais** em `backend/app/modules/workflow/`, ao qual o ecossistema MCP deve se integrar organicamente.

### 4.1 Integração com o Transactional Outbox do Pareto

#### 4.1.1 Modelo de Dados da Tabela `operational_events`
Definido em `backend/app/modules/workflow/models.py:19-44`:
- `id` (PK), `event_id` (UUID indexado único).
- `company_id`: Isolamento multi-tenant estrito por empresa.
- `event_type`: Identificador semântico do evento (ex.: `price_proposal_created`, `import_eta_changed`, `price_change_approved`).
- `aggregate_type` e `aggregate_id`: Identificação da entidade raiz (ex.: `sku:NOV-AF-01`, `import_operation:104`).
- `aggregate_version`: Controle de concorrência otimista.
- `idempotency_key`: Chave única por empresa para prevenir publicação duplicada de eventos idênticos.
- `payload`: Conteúdo estruturado em JSON.
- `processing_state`: Máquina de estados do evento (`PENDING` $\to$ `CLAIMED` $\to$ `PROCESSED` | `FAILED` $\to$ `DEAD_LETTER`).
- `retry_count`, `locked_until`, `last_error`: Mecânica de lease-locking e tolerância a falhas.

#### 4.1.2 Garantia Atômica via `WorkflowService.emit_event_in_tx()`
Quando uma ferramenta MCP gera uma proposta de preço ou registra uma ação, ela não publica diretamente em mensagerias externas. Em vez disso, invoca `WorkflowService.emit_event_in_tx()` compartilhando a mesma `AsyncSession` do SQLAlchemy:

```python
# backend/app/modules/workflow/service.py:44-91
event = await WorkflowService.emit_event_in_tx(
    db=session,
    company_id=company_id,
    event_type="price_proposal_created",
    aggregate_type="pricing_proposal",
    aggregate_id=proposal_id,
    aggregate_version=1,
    payload=proposal_snapshot,
    idempotency_key=f"prop:{company_id}:{sku}:{current_week}",
)
```
**Garantia de Resiliência**: Se qualquer validação subsequente falhar antes do commit da transação, o evento de outbox é revertido junto com as entidades de domínio, eliminando de forma definitiva eventos órfãos ou inconsistências entre o estado do ERP e as filas de automação.

#### 4.1.3 Processamento Resumível com Lease-Locking e Dead-Letter Queue
O trabalhador assíncrono em `WorkflowService.process_pending_events()` executa com controle de concorrência distribuído baseado no banco de dados (sem necessidade de Redis ou Celery):
1. **Seleção e Claiming**: Seleciona lotes de eventos elegíveis (`processing_state in (PENDING, FAILED)` e `(locked_until is null or locked_until < now)` e `retry_count < 5`).
2. **Lease Lock**: Altera o estado para `CLAIMED` e define `locked_until = now + lease_seconds` (padrão 60s) em uma operação atômica de banco. Se o nó do worker sofrer crash súbito durante o processamento, o lock expira automaticamente e outro worker retoma o evento.
3. **Manejo de Erros e Dead-Letter**: Se a execução do manipulador levantar exceção, o `retry_count` é incrementado. Ao atingir 5 tentativas frustradas, o evento é marcado como `DEAD_LETTER`, emitindo alerta operacional e liberando a esteira.

---

### 4.2 Casos Operacionais e Vinculação ao Kanban com Portão de Evidência

#### 4.2.1 Deduplicação Determinística de Casos por Hash SHA-256
Incidentes operacionais na cadeia de suprimentos (ex.: atraso na atracação de um navio no Porto de Santos) afetam dezenas de SKUs e ordens de compra simultaneamente. Criar um ticket individual para cada SKU inundaria o time de compras com ruído operacional.

O Pareto resolve isso por meio do cálculo de hash determinístico em `OperationalCaseContract.compute_deduplication_hash`:
$$\text{hash} = \text{SHA-256}\left(\text{company\_id} \,\|\, \text{category.upper()} \,\|\, \text{cause\_identifier}\right)$$

Exemplo: `SHA-256("1:IMPORT_DELAY:operation_104")`.
Quando o evento de atraso é processado, o serviço verifica a existência de um caso ativo com o mesmo hash:
- Se existir, **anexa os novos SKUs e atualiza a descrição** (`affected_entities`), preservando o histórico.
- Se não existir, **cria um novo `OperationalCase`** e o vincula a um cartão no Kanban operacional (`Task`).

#### 4.2.2 Portão de Evidência Factual Mandatória (`requires_evidence=True`)
Em muitas ferramentas de gestão de tarefas, incidentes operacionais são "resolvidos" por operadores clicando superficialmente em "Marcar como lido" ou por bots que disparam respostas automáticas sem solução concreta.

O método `WorkflowService.resolve_case()` bloqueia categoricamente esse comportamento:

```python
# backend/app/modules/workflow/service.py:405-418
if not resolution_evidence or not resolution_evidence.strip():
    raise ValueError(
        "Encerramento rejeitado: leitura/ack não fecha caso operacional. "
        "Resolução exige evidência factual auditável comprovando a ação corretiva."
    )
clean_evidence = resolution_evidence.strip()
if len(clean_evidence) < 5:
    raise ValueError("Evidência de resolução insuficiente. Detalhe as ações tomadas.")
```

Para encerrar um caso operacional ou a tarefa Kanban correspondente, o operador humano (ou agente autorizado) deve obrigatoriamente registrar um texto descritivo e auditável com no mínimo 5 caracteres comprovando o desfecho (ex: `"BL emitido e reserva confirmada para 18/10 sob protocolo MSC-49102"`). A tarefa vinculada transita para `status="done"`, registrando `evidence_text`, `evidence_registered_by` e timestamp imutável.

---

### 4.3 Invalidação Automática de Decisões em Cascata (`DecisionInvalidator`)

Quando ocorrem alterações em fatos primários da operação (como a mudança de ETA de um contêiner ou uma alta repentina na taxa de devoluções por defeito técnico em um lote), decisões analíticas previamente calculadas tornam-se imediatamente obsoletas ou perigosas.

O componente `DecisionInvalidator` (`backend/app/modules/workflow/invalidation.py`) implementa o padrão de invalidação em cascata:

```
[Evento: Atraso de Navio - Novo ETA +21 dias]
                      │
                      ▼
        WorkflowService._dispatch_event
                      │
                      ▼
  DecisionInvalidator.invalidate_for_case(...)
                      │
   ┌──────────────────┼──────────────────┐
   ▼                  ▼                  ▼
Invalida:          Invalida:          Invalida:
forecasting_       ads_budget_        purchase_reorder_
recommendation     allocation         suggestion
```

Ao invalidar o SKU afetado, o sistema grava linhas na tabela `decision_invalidations`:
- `company_id`: ID da empresa.
- `decision_type`: `forecasting_recommendation`, `ads_budget_allocation`, `purchase_reorder_suggestion`.
- `sku`: Código do produto impactado.
- `cause_case_id`: URN do caso que causou a invalidação (ex: `case:1:import_delay:op_104`).
- `invalidation_reason`: Descrição clara do motivo (ex: `"ETA adiado em 21 dias para Navio Santos Star"`).
- `invalidated_at`: Timestamp do registro.

**Efeito no Ecossistema MCP**: Quando um agente solicita a ferramenta de criação de proposta de preço ou alocação de orçamento de ads, o serviço consulta `DecisionInvalidator.is_sku_invalidated_since(sku, timestamp)`. Se houver invalidação recente ativa, a recomendação analítica é recusada com a mensagem de que o SKU está sob reavaliação de fornecimento.

---

### 4.4 Independência de Provedor de LLM e Neutralidade Arquitetural

Um dos riscos mais críticos ao projetar sistemas baseados em inteligência artificial é o **Vendor Lock-in** — a dependência de bibliotecas proprietárias, SDKs engessados ou formatos específicos de um único provedor (como OpenAI Assistants API ou Google Vertex Extensions).

O ecossistema MCP do Pareto adota uma arquitetura rigorosamente agnóstica a provedor:

```
┌────────────────────────────────────────────────────────────────────────┐
│                        CAMADA DE PROVEDORES LLM                        │
├─────────────────┬──────────────────┬─────────────────┬─────────────────┤
│ OpenRouter API  │ Google Gemini    │ Anthropic SDK   │ Modelos Locais/ │
│ (Múltiplos)     │ (Flash / Pro)    │ (Claude Sonnet) │ vLLM / Hermes   │
└────────┬────────┴─────────┬────────┴────────┬────────┴────────┬────────┘
         │                  │                 │                 │
         └──────────────────┼─────────────────┴─────────────────┘
                            ▼
┌────────────────────────────────────────────────────────────────────────┐
│               CAMADA DE PROTOCOLO E TRANSPORTE PADRONIZADO             │
│   Model Context Protocol (MCP) — JSON-RPC 2.0 sobre SSE / HTTP        │
└───────────────────────────┬────────────────────────────────────────────┘
                            ▼
┌────────────────────────────────────────────────────────────────────────┐
│               ADAPTADOR FASTMCP EMBUTIDO NO FASTAPI                    │
│   - Validação de Esquemas via Pydantic v2 (DTOs desacoplados de LLM)   │
│   - Autenticação de Tenant via ContextVar (`CompanyMiddleware`)        │
│   - Isolamento de Credenciais via `audit/sanitizer.py`                 │
└───────────────────────────┬────────────────────────────────────────────┘
                            ▼
┌────────────────────────────────────────────────────────────────────────┐
│                     NÚCLEO DE NEGÓCIO DETERMINÍSTICO                   │
│   - margin_engine.py      - WorkflowService         - ABCXYZService   │
│   - math_logic.py         - DecisionInvalidator     - dre_service.py  │
└────────────────────────────────────────────────────────────────────────┘
```

#### Pilares da Neutralidade Arquitetural:
1. **Padronização JSON-RPC 2.0**: Toda comunicação de Tools e Resources utiliza o protocolo aberto MCP. Nenhum prompt do sistema assume sintaxes específicas de function calling fechadas de um provedor específico.
2. **DTOs Puros em Pydantic v2**: Os contratos de entrada e saída são declarados usando tipagem nativa do Python e Pydantic. A conversão para esquemas JSON compatíveis com OpenAI, Anthropic ou Gemini é realizada de forma transparente pelo servidor MCP.
3. **Cliente de Conectividade Baseado em `httpx.AsyncClient`**: A arquitetura do backend já utiliza clientes assíncronos desacoplados (`OpenRouterClient` em `ai_agent/` e `GuilherminaLLMClient` em `guilhermina/core/llm_client.py`), suportando fallback automático (OpenRouter $\to$ Google Gemini direto $\to$ OpenAI).
4. **Resiliência a Modelos Menores**: Como toda a lógica matemática pesada é executada dentro das ferramentas determinísticas, não é obrigatório utilizar os modelos mais caros (como Claude 3.5 Opus ou GPT-4o completo). Modelos rápidos, eficientes e de baixo custo (como **Gemini 3.7 Flash**, **Claude 3.5 Haiku** ou **Llama 3.3 70B**) desempenham as funções de coordenação e raciocínio qualitativo com precisão absoluta, reduzindo o custo operacional por consulta para frações de centavo de dólar.

---

## 5. Matriz de Síntese dos Casos de Uso Centrais

A tabela a seguir consolida as especificações técnicas, garantias operacionais e integrações de cada caso de uso no ecossistema MCP do Pareto:

| Caso de Uso Central | Módulos Envolvidos | Capacidades MCP Expostas | Salvaguardas & Circuit Breakers | Mecanismo de Execução & Garantia |
| :--- | :--- | :--- | :--- | :--- |
| **1. Alteração de Preços com HITL** | `sales`, `mercado_livre`, `workflow`, `tasks` | **Tool**: `simulate_price_impact`, `submit_price_proposal_for_approval`<br>**Resource**: `pareto://sales/elasticity/{cid}/{sku}` | - Margem Líquida Piso $\ge 15\%$<br>- Variação Máxima $\le \pm 15\%$<br>- Balizadores 0.5x - 2.0x<br>- Supply Gap Gate (`AdsGuidance`) | 2 Estágios: Snapshot em `task_approval_requests` $\to$ Aprovação física por supervisor humano $\to$ Disparo via Outbox worker com token OAuth renovado. |
| **2. CBM e Rateio de Frete de Contêineres** | `purchase`, `inventory`, `reports` | **Tool**: `purchase_simulate_container_consolidation`<br>**Resource**: `pareto://purchase/operations/{id}/cbm-manifest` | - Limite de estufagem 40HC ($68{,}0\text{ m}^3$)<br>- Rateio proporcional por volume cúbico unitário | Determinístico em Python (`math_logic.py`). Exportação visual em openpyxl com paleta Pareto Slate/Emerald. Zero alucinação em frete. |
| **3. Conciliação Financeira de Marketplace** | `finance`, `mercado_livre` | **Tool**: `finance_reconcile_marketplace_statement`<br>**Resource**: `pareto://finance/dre/monthly-statement` | - Offset estrito na linha 5 (`header=5`)<br>- Regex de limpeza BRL<br>- Exclusão de cancelamentos | Processador Pandas determinístico (`MercadoLivreProcessor`). Alimenta os 5 blocos da DRE e o fechamento `DREPeriodClosing`. |
| **4. Curvas ABC/XYZ e Calibração de S&OP** | `inventory`, `forecasting` | **Tool**: `forecasting_calculate_replenishment_order`<br>**Resource**: `pareto://inventory/abc-xyz-matrix` | - Pareto 80/15/5% de receita<br>- Variabilidade de demanda ($CV < 50\%, 50\text{-}100\%, \ge 100\%$) | Cálculo dinâmico on-the-fly em `abc_xyz_service.py`. Calibra nível de serviço de 98% (AX) até 80% (CZ) no cálculo de estoque de segurança. |
| **5. Orquestração Cross-Módulos & Outbox** | `workflow`, `organization` | **Tool**: `workflow_emit_outbox_event`, `workflow_resolve_case`<br>**Resource**: `pareto://workflow/cases/{cid}` | - Deduplicação SHA-256 de casos<br>- Portão de evidência factual ($\ge 5$ caracteres)<br>- Invalidação em cascata | Eventos atômicos via `WorkflowService.emit_event_in_tx` com lease-locking assíncrono e Dead-Letter Queue para tolerância total a falhas. |

---

## 6. Métodos de Verificação Independente

Para assegurar a validade empírica e a integridade de todas as conclusões expostas neste relatório, qualquer auditor pode verificar diretamente os seguintes comandos no ambiente de desenvolvimento do Pareto:

### 6.1 Execução de Testes Automatizados no Repositório

1. **Validação do Motor de Outbox, Deduplicação de Casos e Evidência Mandatória**:
   ```bash
   backend/.venv/Scripts/pytest.exe backend/tests/test_workflow_cases_and_events.py -v
   ```
   *Resultado Esperado*: 10 testes aprovados, comprovando emissão atômica em transação, recuperação de lease lock expirado, descarte de casos sem evidência e deduplicação de incidentes por hash SHA-256.

2. **Validação do Núcleo Determinístico e Detecção de Supply Gap**:
   ```bash
   backend/.venv/Scripts/pytest.exe backend/tests/test_l1_integration_scenarios.py -k "deterministic_core or guidance or stockout" -v
   ```
   *Resultado Esperado*: Testes de integração aprovados, comprovando que o núcleo transacional independe de chamadas externas de LLM e que rupturas de cadeia bloqueiam promoções ativamente.

### 6.2 Roteiro de Inspeção de Código-Fonte

1. **Solver de Ponto Fixo de Preço Alvo**: Inspecionar `backend/app/modules/sales/margin_engine.py:283-325` para verificar o laço de convergência de até 8 iterações e a fórmula de ponto fixo.
2. **Proxy de Elasticidade de Preço**: Inspecionar `backend/app/modules/sales/analytics_service.py:1464-1540` para atestar o cálculo de correlação de Pearson sobre 8 semanas e os limiares $\pm 0{,}30$.
3. **Contratos de Aprovação Imutável**: Inspecionar `backend/app/modules/tasks/workflow_models.py:12-56` para checar as tabelas `task_approval_requests` e `task_approval_decisions`.
4. **Portão de Evidência Factual**: Inspecionar `backend/app/modules/workflow/service.py:410-418` para atestar a rejeição de encerramento de casos com evidência $< 5$ caracteres.
5. **Cálculo de CBM e Rateio de Frete**: Inspecionar `backend/app/modules/purchase/math_logic.py:230-238` e `348-353` para confirmar a divisão por $1.000.000$ e a apropriação de frete por `cbm_ratio`.
6. **Classificador Dinâmico ABC/XYZ**: Inspecionar `backend/app/modules/inventory/abc_xyz_service.py:104-155` para auditar as faixas de faturamento de 80%/15%/5% e o desvio padrão semanal.
7. **Mapeamento de Nível de Serviço no Forecasting**: Inspecionar `backend/app/modules/forecasting/decision_engine.py:32-42` e linhas `138-142` para auditar a tabela `ABC_XYZ_SERVICE_LEVEL_MAP` ligando o quadrante `AX` a `CZ` ao nível de serviço de 98% a 80%.

---

*Fim do Relatório Técnico M2 — Pareto MCP Viability Study*
