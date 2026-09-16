# Estudo de Viabilidade Estratégica e Técnica: Ecossistema MCP no Pareto 2.0

**Documento**: `docs/estudos/pareto_mcp_viability/README.md`  
**Título Oficial**: Estudo de Viabilidade Estratégica e Técnica: Ecossistema MCP no Pareto 2.0  
**Subtítulo**: Relatório Consolidado de Engenharia, Arquitetura de Software e Governança de IA  
**Data de Emissão**: 2026-09-11  
**Versão**: 1.0 (Consolidação Executiva Definitiva — Milestone M5)  
**Status**: Aprovado para Engenharia e Liderança  
**Autores**: Pareto MCP Architecture & Engineering Group (Workers M1, M2, M3, M4, consolidado por Worker M5)  
**Classificação**: Documento Técnico Estratégico Interno  

---

## Sumário Executivo

O **Pareto 2.0** é uma plataforma de gestão integrada (ERP/Backoffice) e inteligência analítica desenvolvida para operações de e-commerce multicanal de alto giro, importação marítima direta e comercialização intensiva em marketplaces como o Mercado Livre. Construído sobre uma base técnica moderna em **FastAPI 0.141.1**, **PostgreSQL 16** (com SQLAlchemy assíncrono e SQLModel), rotinas analíticas em **Polars** e **Pandas**, geração de relatórios em **openpyxl** e hospedagem em nuvem sobre **Render**, o sistema suporta decisões financeiras e logísticas em tempo real.

O presente estudo avalia a viabilidade arquitetural, o retorno financeiro (ROI), as salvaguardas de segurança e a estratégia de adoção do protocolo **Model Context Protocol (MCP)** — especificação aberta de interface baseada em JSON-RPC 2.0 padronizada originalmente pela Anthropic — integrado ao ecossistema do Pareto.

### O Dilema da Automação Cognitiva no ERP

A automação assistida por Modelos de Linguagem de Grande Porte (LLMs) apresenta um dilema fundamental no software de gestão:
1. **O Potencial**: Agentes cognitivos conseguem correlacionar variáveis heterogêneas de forma ágil — como cruzar elasticidade-preço, velocidade de giro, atraso na atracação de contêineres e margem bruta — reduzindo o tempo de análise de dias para segundos.
2. **O Risco Letal**: LLMs são preditores estocásticos de texto. Quando submetidas a cálculos matemáticos (DRE, markups, impostos como ICMS/DIFAL/PIS/COFINS), processamento tabular de milhares de linhas ou mutações diretas em APIs externas de faturamento, produzem alucinações numéricas, erros de arredondamento e estouro de custos de tokens que podem paralisar ou desestabilizar o negócio.

### O Papel Estratégico do Model Context Protocol (MCP)

O MCP soluciona o acoplamento desordenado entre IA e sistemas transacionais. Em vez de depender de SDKs proprietários ou expor bancos de dados e APIs REST abertas diretamente ao contexto da LLM, o protocolo define uma camada formal e tipada (*Type-Safe Context Layer*) dividida em:
* **MCP Resources**: Leituras de contexto somente-leitura (read-only) com URIs padronizadas e higienizadas;
* **MCP Tools**: Ferramentas executáveis com validação rígida via Pydantic/JSON Schema, acopladas a serviços de domínio e travadas por *circuit breakers*;
* **MCP Prompts**: Modelos de raciocínio pré-estruturados para tarefas recorrentes de auditoria e diagnóstico.

### O Veredito Conclusivo do Estudo

> **Veredito Conclusivo: SIM, DE FORMA CATEGÓRICA, COM ARQUITETURA FastMCP EMBARCADA E GOVERNANÇA ESTRITA (PARECER POSITIVO QUALIFICADO).**

A introdução de um ecossistema MCP no Pareto 2.0 **compensa expressivamente** nos domínios de **Simulação Econômica Assistida, Auditoria Preditiva de S&OP, Triagem de Casos Operacionais e Diagnóstico Comercial**, desde que alicerçada em duas salvaguardas inegociáveis:
1. **Princípio Zero-Math (Determinismo Absoluto)**: A LLM é estritamente proibida de computar matemática financeira. Os motores em Python do Pareto calculam; a LLM apenas interpreta, contextualiza e redige justificativas.
2. **Protocolo Human-in-the-Loop (HITL) em Dois Estágios**: O agente de IA jamais executa mutações diretas em canais externos (Mercado Livre, Bling, etc.). Ele gera propostas imutáveis com evidência e snapshot técnico; a aprovação e efetivação dependem do clique formal de um supervisor humano na interface web do Pareto ERP.

Por outro lado, o uso de MCP é **CONTRAINDICADO** para conciliação contábil de grandes planilhas (15.000+ linhas), rateio de cubagem (CBM), polling de filas ou sincronização massiva de estoque, tarefas onde os scripts determinísticos em Pandas, Polars e cron jobs já existentes são infinitamente superiores em custo, latência e precisão.

---

## Índice Estruturado dos Documentos da Pesquisa

O estudo foi conduzido por meio de uma cadeia de quatro entregáveis técnicos exaustivos, cada um cobrindo um marco específico da investigação:

```
docs/estudos/pareto_mcp_viability/
├── README.md                                       ◄── [ESTE DOCUMENTO] Consolidação Master & Sumário Executivo
├── 01_pareto_diagnosis_and_mcp_mapping.md          ◄── R1: Diagnóstico de Módulos e Catálogo de Recursos/Tools/Prompts
├── 02_technical_deep_dive_core_use_cases.md        ◄── R2: Deep-Dive: Precificação HITL, Planilhas e Workflow Outbox
├── 03_tradeoff_matrix_and_alternatives.md          ◄── R3: Matriz de Trade-offs: MCP vs REST Nativo vs Background Workers
└── 04_verdict_governance_and_adoption_roadmap.md   ◄── R4: Parecer Conclusivo, Governança RBAC e Roadmap de Adoção
```

### Síntese dos Documentos Componentes

| Documento / Marco | Escopo e Conteúdo Técnico Principal | Referência Direta |
| :--- | :--- | :--- |
| **01 — Diagnóstico Arquitetural e Mapeamento MCP (R1)** | Mapeamento exaustivo dos módulos centrais (`sales`, `mercado_livre`, `inventory`, `finance`, `workflow`, `forecasting`, `rma/refunds`) e de apoio (`purchase`, `tasks`, `reports`, `audit`). Especificação formal de 6 Resources, 6 Tools e 3 Prompts MCP com schemas JSON e classes reais do código. | [Acessar Documento 01](01_pareto_diagnosis_and_mcp_mapping.md) |
| **02 — Análise Técnica dos Casos de Uso Centrais (R2)** | Detalhamento ponta a ponta do fluxo de alteração de preços HITL (proposta via MCP $\to$ aprovação no ERP $\to$ despacho no Outbox), circuit breakers econômicos, comparação empírica entre planilhas determinísticas (Pandas/openpyxl) vs LLM generativa, e orquestração cross-módulo com Transactional Outbox. | [Acessar Documento 02](02_technical_deep_dive_core_use_cases.md) |
| **03 — Matriz de Trade-offs, Riscos e Alternativas (R3)** | Comparativo aprofundado entre três abordagens (Servidor FastMCP Embarcado, REST com Function Calling Direto, Background Workers/Event-Driven Clássico) nos 5 pilares: Segurança, Desacoplamento, Custo de Tokens, Latência e Governança. Demonstra a superioridade da Arquitetura Híbrida. | [Acessar Documento 03](03_tradeoff_matrix_and_alternatives.md) |
| **04 — Veredito, Governança e Roadmap de Adoção (R4)** | Parecer formal de viabilidade, tabela de veredito em 3 faixas, especificação técnica da montagem FastMCP ASGI em FastAPI, modelo de controle de acesso RBAC Dual Actor (`actor_type: agent`), pinning de versão e plano de execução em 3 fases (30, 60 e 90 dias) com SLAs e KPIs. | [Acessar Documento 04](04_verdict_governance_and_adoption_roadmap.md) |

---

## Tabela Síntese do Veredito em 3 Faixas para Todos os Domínios do Pareto

Com base no diagnóstico técnico de código, impacto no negócio e matriz de riscos, todas as capacidades do Pareto 2.0 foram categorizadas em **três faixas de recomendação técnica**:

```
+──────────────────────────────────────────────────────────────────────────────────────────────────────+
|                                    MATRIZ DE ADOÇÃO EM 3 FAIXAS                                      |
+──────────────────────────────────────────────────────────────────────────────────────────────────────+
|  [ FAIXA 1: ALTAMENTE RECOMENDADO PARA MCP ] ──► Alto Valor Estratégico & Raciocínio Cross-Módulo    |
|    • Simulação de Preço Assistida com Human-in-the-Loop (sales.margin_engine)                        |
|    • Auditoria Preditiva de S&OP e Prevenção de Rupturas (forecasting + inventory.availability)      |
|    • Triagem de Casos Operacionais e Despacho de Tarefas (workflow.OperationalCase)                  |
|    • Diagnóstico Qualitativo de Mix Comercial e Matriz BCG (sales.margin_service)                    |
|                                                                                                      |
|  [ FAIXA 2: OPCIONAL / MÉDIO PRAZO ] ─────────► Aguardar Maturidade ou Volume Operacional            |
|    • Copilot de Campanhas Publicitárias / ADS Guilhermina (sales.ads_guidance)                       |
|    • Geração de Cartas de Reclamação e Claims de Garantia RMA (rma + purchase)                       |
|    • Investigação Qualitativa de Variação de DRE Mensal (finance.dre_service)                        |
|                                                                                                      |
|  [ FAIXA 3: CONTRAINDICADO ] ─────────────────► Manter Código Tradicional Determinístico Estrito      |
|    • Conciliação de Extratos de Marketplace em Pandas (finance.marketplace.processors)               |
|    • Cálculo de Cubagem (CBM), Packing Lists e Rateio de Frete (purchase.math_logic)                 |
|    • Worker de Polling e Consumo do Transactional Outbox (workflow.service.process_pending_events)   |
|    • Sincronização Periódica de Estoque ERP via SQL Server (inventory.sync_router)                   |
+──────────────────────────────────────────────────────────────────────────────────────────────────────+
```

### Matriz Comparativa Completa por Domínio

| Domínio / Subsistema | Módulo Interno | Abordagem Técnica Recomendada | Custo Estimado / Mês | Latência Típica | Nível de Risco Operacional | Faixa de Adoção |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Precificação Assistida** | `sales` / `mercado_livre` | Ferramenta MCP (`simulate_price_impact`) + Proposta HITL no ERP | Baixo (\< \$10 tokens) | 1.5s - 3.0s | Crítico (Blindado por HITL e Circuit Breakers) | **Faixa 1: Altamente Recomendado** |
| **Auditoria S&OP / Reposição** | `forecasting` / `inventory` | Recurso MCP (`pareto://inventory/stock-position`) + Prompt S&OP | Baixo (\< \$15 tokens) | 2.0s - 4.0s | Moderado (Apoio à decisão de compras) | **Faixa 1: Altamente Recomendado** |
| **Triagem de Casos Operacionais** | `workflow` / `tasks` | Ferramenta MCP (`workflow_resolve_case`) + Portão de Evidência | Mínimo (\< \$5 tokens) | 1.0s - 2.5s | Baixo (Ação interna com trilha de auditoria) | **Faixa 1: Altamente Recomendado** |
| **Análise de Mix Comercial BCG** | `sales` / `analytics` | Recurso MCP (`pareto://sales/margin-analysis`) + Prompt BCG | Mínimo (\< \$5 tokens) | 1.0s - 2.0s | Mínimo (Consulta estritamente somente-leitura) | **Faixa 1: Altamente Recomendado** |
| **Copilot ADS Guilhermina** | `guilhermina` / `sales` | Ferramenta MCP acoplada a OpenRouter Gemini Flash | Baixo (\< \$20 tokens) | 2.0s - 5.0s | Moderado (Sugestão de readequação de orçamentos) | **Faixa 2: Opcional / Médio Prazo** |
| **Cartas de Reclamação RMA** | `rma` / `refunds` | Prompt MCP (`rma_supplier_quality_claim_letter`) | Mínimo (\< \$2 tokens) | 2.0s - 4.0s | Baixo (Rascunho documental pré-envio humano) | **Faixa 2: Opcional / Médio Prazo** |
| **Diagnóstico de Variação DRE** | `finance` / `dre` | Prompt MCP (`finance_dre_variance_investigation`) | Mínimo (\< \$5 tokens) | 3.0s - 6.0s | Baixo (Relatório de apoio gerencial mensal) | **Faixa 2: Opcional / Médio Prazo** |
| **Conciliação de Extratos** | `finance` / `marketplace` | Processadores Pandas determinísticos (`MercadoLivreProcessor`) | Zero (\$0 tokens) | 200ms - 800ms | Alto se via LLM (Zero via código Python) | **Faixa 3: Contraindicado** |
| **Cubagem (CBM) e Frete Marítimo**| `purchase` / `reports` | Motor de cálculo matemático Python (`math_logic.py`) | Zero (\$0 tokens) | \< 5ms | Alto se via LLM (Zero via código Python) | **Faixa 3: Contraindicado** |
| **Worker do Transactional Outbox**| `workflow` | Polling assíncrono via Render Cron Job + Lease-Locking | Zero (\$0 tokens) | 50ms - 150ms | Crítico (Consistência transacional do banco) | **Faixa 3: Contraindicado** |
| **Sincronização de Estoque ERP** | `inventory` | Polars + `pymssql` com queries diretas no SQL Server | Zero (\$0 tokens) | 400ms - 1.2s | Alto se via LLM (Zero via Polars) | **Faixa 3: Contraindicado** |

---

## Visão Geral da Arquitetura Híbrida Vencedora

A decisão de engenharia unânime do estudo é a implantação da **Arquitetura Híbrida Pareto**: um modelo de dois planos (*Two-Plane Architecture*) que divide estritamente a inteligência contextual e a execução transacional:

```
+──────────────────────────────────────────────────────────────────────────────────────────────────────────+
|                                    ARQUITETURA HÍBRIDA PARETO 2.0                                        |
+──────────────────────────────────────────────────────────────────────────────────────────────────────────+

    PLANO 1: LEITURA E PROPOSIÇÃO INTELIGENTE (Read & Proposal Plane - MCP + LLM)
    Agentes Cognitivos (Claude 3.5 Sonnet / Gemini 3.7 Flash / Cursor / Copiloto)
          │  JSON-RPC 2.0 sobre Server-Sent Events (HTTP/SSE)
          ▼
    FastMCP Server (Embarcado no FastAPI 0.141.1 em `/api/v1/mcp/sse`)
          │  • Session-per-Tool & Pool Sizing (pool_size=20, max_overflow=20 no database.py)
          │  • Multi-tenant Estrito: Header `x-company-slug` obrigatório (HTTP 400 se ausente, sem fallback)
          │  • Higienização de Segredos e OAuth Tokens (audit/sanitizer.py)
          ├──► READ RESOURCE: Inspeciona estoque, DRE, elasticidade e contêineres
          └──► EXECUTE TOOL: Simula impacto de preços e submete Proposta Imutável
                │
                ▼
    PostgreSQL 16 (Transação Atômica ACID)
    ├── INSERT task_approval_requests (Snapshot da Proposta + Hash SHA-256)
    ├── INSERT operational_cases (category="PRICE_MUTATION_PROPOSAL", status="ACTION_PROPOSED")
    └── INSERT operational_events (event_type="price_proposal_created")

────────────────────────────────────────────────────────────────────────────────────────────────────────────

    PLANO 2: GOVERNANÇA HUMANA E EXECUÇÃO DETERMINÍSTICA (Execution & Mutation Plane)
    Supervisor Humano no Pareto ERP UI (React Frontend)
          │  1. Inspeciona a proposta na tela de Tarefas (preço atual vs novo, margem, elasticidade)
          │  2. Clica no botão físico: [ APROVAR ALTERAÇÃO DE PREÇO ]
          ▼
    Pareto Backend Service: `decide_task_approval(decision="approve")`
          │  • Valida segregação de funções: `actor_id != requested_by`
          │  • Valida concorrência otimista: `task.version == submitted_task_version`
          ▼
    PostgreSQL 16: `WorkflowService.emit_event_in_tx("price_change_approved")`
          │
          ▼
    Transactional Outbox Worker (`WorkflowService.process_pending_events`)
          │  • Lease-Locking no PostgreSQL: `locked_until = now() + 60s`, retentativas < 5
          │  • Controle de concorrência com `sync_locks` (sem necessidade de Redis)
          │  • Recupera credencial OAuth criptografada internamente (MercadoLivreAuth)
          ▼
    API Externa Mercado Livre (`PUT https://api.mercadolibre.com/items/{item_id}`)
          │  Payload: {"price": novo_preco} com Bearer Token e backoff exponencial para Rate Limit 429
          ▼
    Finalização e Auditoria Imutável
          ├── Atualiza metas semanais: `GoalProduct.weekly_config`
          ├── Grava trilha de auditoria: `GoalActivityLog` e `audit_events` (source_client="mcp")
          └── Encerra incidente: `WorkflowService.resolve_case(evidence="Aprovado pelo supervisor...")`
```

### Principais Benefícios da Arquitetura Híbrida:
1. **Zero Sobrecarga de Infraestrutura com Pool Estável**: O servidor FastMCP roda no mesmo processo Uvicorn/FastAPI sem containers redundantes ($300/ano economizados). A reconfiguração explícita da engine com `pool_size=20, max_overflow=20, pool_timeout=30.0` no `database.py` previne a exaustão de conexões sob concorrência de IA e ERP.
2. **Imunidade contra Erros da LLM**: Mesmo que a LLM sofra um colapso lógico ou alucinação extrema, nenhuma requisição de alteração de preço ou emissão de ordem de compra chega aos marketplaces ou fornecedores sem passar pelos circuit breakers de código e pelo aval humano.
3. **Resiliência e Idempotência**: O uso do Transactional Outbox assegura que falhas de rede com a API do Mercado Livre sejam reprocessadas automaticamente com *exponential backoff* sem risco de inconsistência entre o ERP e o canal de vendas.
4. **Proteção de Event Loop e Memória**: Processamento de planilhas operacionais volumosas (> 5.000 linhas) é estritamente descarregado para Background Workers dedicados fora de processo (Render Background Worker), blindando o servidor web contra contenção de GIL e quedas por OOM.

---

## Pilares Estratégicos de Segurança, Governança e RBAC

O estudo formalizou salvaguardas de conformidade empresarial para garantir que a introdução de agentes autônomos não viole regras contábeis, requisitos de auditoria ou legislações de privacidade de dados.

### 1. Modelo de Identidade "Dual Actor Model"
Toda mutação ou consulta relevante registra formalmente a natureza do ator na tabela `audit_events` (`backend/app/modules/audit/models.py`):
* `actor_type: "agent"`: Ação disparada pelo runtime da LLM via MCP;
* `actor_type: "user"`: Ação realizada por um usuário humano no ERP;
* Metadados obrigatórios do agente: `actor_id` (ex.: `"agent_pricing_optimizer"`), `agent_run_id` (UUID único da sessão do agente) e `source_client: "mcp"`.

### 2. Isolamento Total de Credenciais (*Zero-Credential Exposure*)
Nenhuma senha de banco de dados (`Company.erp_password`), segredo de faturamento ou token OAuth (`MercadoLivreAuth.access_token`, `refresh_token`) é exposto ao contexto da LLM. O servidor FastMCP utiliza DTOs de leitura dedicados e submete todo retorno ao módulo `backend/app/modules/audit/sanitizer.py`, que substitui recursivamente chaves sensíveis por `"[REDACTED]"`.

### 3. Segregação de Funções (*Separation of Duties*) e Pinning de Versão
No método `decide_task_approval` (`backend/app/modules/tasks/service.py:1570-1650`), o sistema impõe duas regras rígidas de integridade:
* **Proibição de Auto-Aprovação**: O aprovador humano deve ser necessariamente um ator diferente do solicitante (`actor_id != requested_by`). Um agente jamais tem permissão de aprovar suas próprias propostas.
* **Pinning de Versão (Detecção de Concorrência)**: A proposta de alteração vincula a versão exata do registro na data da simulação (`task.version == submitted_task_version`). Se o preço ou custo mudar no ERP enquanto a proposta estiver sob análise, a aprovação é rejeitada por concorrência.

### 4. Circuit Breakers Econômicos e Operacionais
Antes de qualquer proposta de preço ser registrada, o motor determinístico valida quatro barreiras invioláveis:
1. **Markup Mínimo**: Rejeição imediata se $\text{Preço Sugerido} < \text{Custo} \times 1{,}35$.
2. **Margem Líquida Mínima**: Bloqueio se $\text{Margem Projetada} < 15{,}0\%$.
3. **Variação Máxima**: Rejeição de qualquer alteração superior a $\pm 15\%$ em relação ao preço de venda ativo.
4. **Trava de Ruptura de Estoque (*Supply Gap Check*)**: Bloqueio compulsório de reduções de preço se a projeção de estoque indicar ruptura iminente antes da chegada de nova remessa de importação (`dias_para_ruptura < lead_time_importacao`).

### 5. Isolamento Multi-Tenant Estrito e Validação Compulsória de Headers
Diferente do fluxo web convencional onde requisições sem contexto de tenant podem sofrer fallback arbitrário para a primeira empresa do banco (`order_by(Company.name).limit(1)`), os endpoints sob `/api/v1/mcp` **exigem compulsoriamente o cabeçalho `x-company-slug`** (ou chave de API com empresa vinculada). Se ausente, o servidor MCP rejeita a conexão com `HTTP 400 Bad Request`, desativando qualquer fallback e garantindo isolamento absoluto de dados entre inquilinos (*zero cross-tenant leakage*).

---

## Contratos de Dados e Schemas do Padrão HITL

A seguir, apresentam-se os contratos de interface formais (JSON Schemas) que estruturam o ciclo de proposta e aprovação de preços no ecossistema MCP do Pareto:

### Contrato 1: Submissão da Proposta pelo Agente MCP (`submit_price_proposal_for_approval`)

```json
{
  "tool_name": "submit_price_proposal_for_approval",
  "arguments": {
    "sku": "MAT-NOV-001",
    "proposed_price": 149.90,
    "target_channel": "mercado_livre",
    "justification": "Redução técnica de 5.6% para recuperação de BuyBox no Mercado Livre. Elasticidade proxy de -0.42 indica aumento projetado de volume de 18%. Margem líquida permanece confortável em 21.8%, acima do piso de 15%.",
    "economic_simulation": {
      "cost_price": 62.00,
      "current_price": 159.00,
      "current_margin_pct": 24.1,
      "projected_margin_pct": 21.8,
      "projected_markup": 2.41,
      "estimated_weekly_volume_lift_pct": 18.0
    }
  }
}
```

### Resposta Imediata da Ferramenta MCP

```json
{
  "status": "PENDING_HUMAN_APPROVAL",
  "task_id": 1042,
  "case_id": "case:1:PRICE_MUTATION_PROPOSAL:MAT-NOV-001",
  "approval_request_id": "req-88e2-47ba",
  "circuit_breakers_status": "ALL_PASSED",
  "message": "Proposta registrada com sucesso sob snapshot imutável. Aguardando chancela de supervisor humano na interface do Pareto ERP antes de qualquer envio ao Mercado Livre."
}
```

### Contrato 2: Chancela e Aprovação pelo Supervisor Humano no ERP

```json
{
  "endpoint": "POST /api/v1/tasks/1042/approval/decide",
  "headers": {
    "Authorization": "Bearer <jwt_supervisor_erp>",
    "X-Company-Slug": "empresa-matriz"
  },
  "payload": {
    "request_id": "req-88e2-47ba",
    "decision": "approve",
    "notes": "Aprovado em virtude de concorrência agressiva na Black Friday. Margem de 21.8% validada com a controladoria.",
    "submitted_task_version": 3
  }
}
```

---

## Roadmap Executivo em 3 Fases (30, 60 e 90 dias)

O plano de implantação foi arquitetado para entregar valor imediato logo no primeiro mês, mitigando riscos e expandindo o ecossistema de forma progressiva:

```
+──────────────────────────────────────────────────────────────────────────────────────────────────+
|                                    ROADMAP DE ADOÇÃO (90 DIAS)                                   |
+──────────────────────────────────────────────────────────────────────────────────────────────────+

  FASE 1 (DIAS 01 A 30) ──► FUNDAÇÃO SEGURA E PILOTO DE PRECIFICAÇÃO ASSISTIDA
  ├── Setup do runtime FastMCP ASGI montado em /api/v1/mcp/sse no FastAPI com pool tuning (20/20).
  ├── Validação estrita do cabeçalho `x-company-slug` (HTTP 400 se ausente, zero fallback) e Bearer Token.
  ├── Exposição de Recursos: `pareto://inventory/stock-position` e `pareto://sales/elasticity`.
  ├── Criação das Ferramentas: `simulate_price_impact` (com adapter determinístico) e `submit_price_proposal`.
  ├── Desenvolvimento do card de aprovação de preços no módulo de Tarefas do ERP (Frontend React).
  └── MARCO DE ENTREGA: Piloto em homologação com 50 SKUs do Mercado Livre testados via HITL.

  FASE 2 (DIAS 31 A 60) ──► AUDITORIA DE SUPPLY CHAIN E WORKFLOW CROSS-MÓDULO
  ├── Exposição de Recursos de Importação: `pareto://purchase/container-tracking`.
  ├── Exposição de Recursos de Finanças: `pareto://finance/dre/monthly-statement`.
  ├── Criação da Ferramenta de Incidentes: `workflow_open_operational_case`.
  ├── Implementação de Prompts Padronizados: Auditoria S&OP e Diagnóstico de Variação de DRE.
  └── MARCO DE ENTREGA: Detecção autônoma de atrasos de carga com abertura de casos operacionais.

  FASE 3 (DIAS 61 A 90) ──► INVALIDAÇÃO EM CASCATA E EXPANSÃO ANALÍTICA
  ├── Integração total do `DecisionInvalidator` com cancelamento automático de propostas obsoletas.
  ├── Conexão do agente Guilhermina ADS ao ecossistema MCP para controle de campanhas.
  ├── Exposição de ferramenta de relatórios sob demanda via `xlsx_service.py` determinístico.
  ├── Dashboards de observabilidade MCP (latência de tools, contagem de tokens, erros 429).
  └── MARCO DE ENTREGA: Operação plena em produção com auditoria completa e governança institucional.
```

### Métricas de Sucesso Operacional e SLAs

| Indicador Operacional (KPI) | Linha de Base (Operação Atual) | Meta de Sucesso com MCP (90 Dias) | Método de Aferição |
| :--- | :--- | :--- | :--- |
| **Tempo de Ciclo de Precificação** | 48 a 72 horas (planilha manual) | \< 15 minutos (Simulação IA + Aval Humano) | Log de auditoria em `task_approval_requests` |
| **Taxa de Rejeição por Circuit Breaker**| N/A (erros ocorriam na ponta) | \< 5% das propostas geradas | Métrica `circuit_breaker_rejections_total` |
| **Incidentes de Margem Negativa** | 2 a 4 ocorrências por trimestre | **ZERO OCORRÊNCIAS (0%)** | Relatório de auditoria mensal do `sales` |
| **Latência por Chamada de Tool MCP** | N/A | P95 \< 2.500 ms | Métricas Prometheus do endpoint `/api/v1/mcp/sse` |
| **Custo Mensal de Tokens por Empresa** | N/A | \< \$35 USD / mês | Faturamento consolidado via OpenRouter / Gemini |
| **Aderência ao Padrão HITL** | N/A | **100% de conformidade** (zero mutações diretas) | Verificação de auditoria em `audit_events` |

---

## Recomendações Conclusivas para a Liderança Técnica e de Negócios

Para consolidar as diretrizes deste estudo na cultura de engenharia do Pareto, formalizam-se as **Seis Regras de Ouro da Arquitetura**:

### As 6 Regras de Ouro da IA no Pareto 2.0

1. **A IA Nunca Calcula, a IA Interpreta**: Todo cálculo financeiro, fiscal, de margem, frete ou cubagem deve ser implementado como função determinística em Python (`numpy`, `pandas`, `math_logic.py`). A LLM consome o resultado numérico pronto e adiciona contexto analítico.
2. **Aprovação Humana é a Chave de Ignição**: Nenhuma chamada de API de escrita em canais externos (Mercado Livre, Bling, etc.) pode ser vinculada diretamente a uma ferramenta MCP. A IA propõe; o humano no ERP aprova; o Transactional Outbox executa.
3. **Dados Sensíveis Jamais Deixam a Fronteira do ERP**: Senhas de banco, chaves de API e credenciais de marketplaces devem ser interceptadas e expurgadas via DTOs dedicados e sanitizadores antes de qualquer transmissão para a LLM.
4. **Filtro de Volume: LLM (\< 100 linhas), Web Threadpool (\< 1.000 linhas) e Out-of-Process (> 5.000 linhas)**: Se o dado tem mais de 100 linhas, não use contexto de LLM. Planilhas minúsculas (\< 1.000 linhas) podem rodar em `anyio.to_thread.run_sync`. Planilhas volumosas (> 5.000 linhas) devem ser **estritamente descarregadas para workers dedicados fora de processo (Render Background Worker)** para evitar contenção de GIL e risco de OOM no container web.
5. **Multi-Tenancy e Conexões São Sagradas**: Endpoints `/api/v1/mcp` exigem compulsoriamente o cabeçalho `x-company-slug` (HTTP 400 se ausente, sem fallback silencioso). Ferramentas MCP devem adotar *Session-per-Tool* (\< 20ms) e o pool assíncrono em `database.py` deve ser calibrado para `pool_size=20, max_overflow=20, pool_timeout=30.0` para eliminar risco de esgotamento.
6. **Independência de Provedor é Ativo Estratégico**: Todas as ferramentas MCP devem respeitar estritamente o protocolo JSON-RPC 2.0. Nunca utilize extensões proprietárias que impeçam alternar fluidamente entre Google Gemini, Anthropic Claude, OpenAI ou modelos open-weight.

---

### Árvore de Decisão Rápida para Engenheiros

Ao projetar uma nova funcionalidade no Pareto, consulte este fluxo decisório para escolher a abordagem correta:

```
[ Preciso implementar uma nova capacidade operacional no Pareto ]
                       │
                       ▼
            ¿Envolve raciocínio semântico,
          interpretação de texto ou correlação
             qualitativa entre múltiplos domínios?
                       │
             ┌─────────┴─────────┐
            NÃO                 SIM
             │                   │
             ▼                   ▼
    ¿É processamento tabular,   ¿Envolve escrita destrutiva
     cálculo matemático puro     ou mutação em APIs externas
       ou sincronização de dados?  (Mercado Livre, Bling, etc.)?
             │                   │
             │             ┌─────┴─────┐
             │            NÃO         SIM
             │             │           │
             ▼             ▼           ▼
       [ ABORDAGEM C ]   [ MCP TOOL  [ MCP PROPOSAL TOOL
       Manter Código      READ-ONLY    + HUMAN APPROVAL NO ERP
       Python/Pandas/     OU RECURSO   + OUTBOX WORKER ]
       Polars Tradicional] MCP ]
```

---

## Conclusão e Próximos Passos

O **Model Context Protocol (MCP)** não é uma moda passageira de inteligência artificial, mas sim a consolidação de uma camada padronizada de abstração de dados e chamadas de procedimento remoto (RPC) para a era dos agentes cognitivos.

Para o **Pareto 2.0**, a adoção da **Arquitetura Híbrida FastMCP Embarcada** oferece a oportunidade de liderar a eficiência operacional no comércio eletrônico brasileiro, combinando o melhor de dois mundos: **a inteligência contextual ágil da IA generativa e a segurança determinística inabalável do ERP empresarial**.

A liderança de engenharia recomenda formalmente a aprovação do plano de Fase 1 (30 dias), autorizando o início imediato dos trabalhos no branch de homologação do backend.
