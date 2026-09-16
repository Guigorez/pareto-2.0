# Estudo de Viabilidade MCP no Pareto — Diagnóstico Arquitetural e Mapeamento de Recursos, Ferramentas e Prompts

**Documento**: `docs/estudos/pareto_mcp_viability/01_pareto_diagnosis_and_mcp_mapping.md`  
**Milestone**: M1 (R1 — Diagnóstico do Pareto e Mapeamento de Capacidades MCP)  
**Data de Emissão**: 2026-09-11  
**Status**: Produção / Revisado  
**Público-Alvo**: Engenharia de Software, Arquitetura de Sistemas, Liderança Técnica e Governança de IA  

---

## Sumário Executivo

Este documento estabelece o diagnóstico arquitetural exaustivo do sistema **Pareto 2.0** e formaliza a especificação de um ecossistema **Model Context Protocol (MCP)** integrado. O objetivo central é dotar modelos de linguagem (LLMs) da capacidade de interagir de forma contextualizada, auditável e segura com as operações do Pareto — abrangendo precificação assistida com *Human-in-the-loop*, conciliação financeira determinística, conferência de volumetria de importação (CBM) e orquestração de casos operacionais via *Transactional Outbox*.

### Diretrizes Centrais do Design:
1. **Fidelidade Estrita ao Código Existente**: Todas as definições de recursos, ferramentas e entidades referenciam classes, tabelas, colunas e arquivos reais em `backend/app/modules/`.
2. **Separação Rígida entre Matemática Determinística e Raciocínio Qualitativo (*Zero-Math Principle*)**: Toda e qualquer computação numérica (DRE, markups, margens, rateios de frete por CBM, curvas ABC/XYZ, tributos e solvers iterativos) é executada por funções determinísticas em Python (Pandas/NumPy/SQLAlchemy). A LLM é estritamente proibida de realizar operações aritméticas fundamentais.
3. **Salvaguarda *Human-in-the-Loop* (HITL) para Mutações de Estado**: Nenhuma ferramenta MCP concedida a agentes pode realizar mutações diretas destrutivas ou de impacto financeiro (ex.: alterar preço ativo no Mercado Livre ou emitir pedido de compra a fornecedor). O agente é restrito à proposição de uma entidade intermediária auditável (`OperationalCase` / `ApprovalRequest`), cuja efetivação depende de chancela humana no ERP.
4. **Isolamento de Credenciais e Higienização de Dados**: O servidor MCP atua como um *firewall* de dados. Tokens de autenticação de marketplaces (`access_token`, `refresh_token`), senhas de bancos de dados ERP e segredos de infraestrutura jamais transitam no contexto da LLM, sendo higienizados via DTOs dedicados e sanitizadores nativos.

---

## 1. Diagnóstico Arquitetural Profundo dos Módulos Centrais

O Pareto é estruturado como um monólito modular sobre **FastAPI** (`0.141.1`), **SQLAlchemy** assíncrono com **SQLModel** sobre PostgreSQL 16 Alpine, e **Polars** (`1.44.1`) para consultas analíticas de alta performance sobre o legado SQL Server. A seguir, analisa-se cada subsistema de domínio.

```
+-------------------------------------------------------------------------------------------------------+
|                                        PARETO MONOLITH (FastAPI)                                      |
+-------------------------------------------------------------------------------------------------------+
|                                                   │                                                   |
|   ┌───────────────────────────────────────────────┴───────────────────────────────────────────────┐   |
|   │                                   EMBEDDED FastMCP SERVER                                     │   |
|   │                           (/api/v1/mcp/sse - Streamable HTTP/SSE)                             │   |
|   └───────┬───────────────────────┬───────────────────────┬───────────────────────┬───────────────┘   |
|           │                       │                       │                       │                   |
|           ▼                       ▼                       ▼                       ▼                   |
|   ┌───────────────┐       ┌───────────────┐       ┌───────────────┐       ┌───────────────┐           |
|   │     SALES     │       │   INVENTORY   │       │    FINANCE    │       │   WORKFLOW    │           |
|   │ margin_engine │       │  abc_xyz_svc  │       │  dre_service  │       │ Transactional │           |
|   │ analytics_svc │       │  availability │       │  processors   │       │    Outbox     │           |
|   └───────┬───────┘       └───────┬───────┘       └───────┬───────┘       └───────┬───────┘           |
|           │                       │                       │                       │                   |
|           ▼                       ▼                       ▼                       ▼                   |
|   ┌───────────────┐       ┌───────────────┐       ┌───────────────┐       ┌───────────────┐           |
|   │ MERCADO LIVRE │       │   PURCHASE    │       │  FORECASTING  │       │  RMA/REFUNDS  │           |
|   │  OAuth Tokens │       │ CBM Container │       │ TimesFM / ETS │       │ Defect Rates  │           |
|   │  Orders Sync  │       │ Landed Cost   │       │ S&OP Policies │       │  Work Orders  │           |
|   └───────────────┘       └───────────────┘       └───────────────┘       └───────────────┘           |
+-------------------------------------------------------------------------------------------------------+
```

---

### 1.1 Módulo `sales` (Vendas, Precificação e Motor de Margens)

O módulo `sales` centraliza o faturamento histórico, metas comerciais e a engenharia de lucratividade unitária.

* **Arquivos-Chave**:
  * `backend/app/modules/sales/models.py`: Entidades `Sale`, `SaleItem`, `GoalActivityLog`, `SmartGoal`, `GoalProduct`, `AdSpend`, `AdsDailySnapshot`.
  * `backend/app/modules/sales/margin_engine.py`: Motor determinístico de cálculo econômico e precificação.
  * `backend/app/modules/sales/margin_service.py`: Agrupamento de lucratividade de produtos e Matriz BCG.
  * `backend/app/modules/sales/analytics_service.py`: Avaliação de proxy de elasticidade-preço da demanda.
  * `backend/app/modules/sales/ads_guidance/service.py`: Governança de campanhas publicitárias correlacionadas com disponibilidade de estoque.

* **Estrutura de Modelos e Tabelas**:
  * `Sale` (`sales`): Contém o cabeçalho do pedido com `erp_order_id`, `issue_date`, `total_value`, `total_cost`, `channel`, `status`, `freight_value`, `difal_amount`, `real_freight`, `real_ads_cost`, `marketplace_order_id`.
  * `SaleItem` (`sale_items`): Itens vendidos detalhando `sale_id`, `code` (código de material / SKU), `name`, `quantity`, `price`, `cost`, `real_commission`, `consolidated_at`.
  * `GoalActivityLog` (`goal_activity_logs`): Trilha de auditoria comercial com `goal_id`, `period`, `sku`, `product_name`, `week_number`, `action_type` (`price_change`, `margin_change`, `volume_change`, `ai_suggestion`), `old_value`, `new_value`, `author`, `description`.

* **Regras de Negócio e Algoritmos Determinísticos**:
  1. **Cálculo Econômico Unitário (`margin_engine.compute_item_economics`)**:
     Dada uma receita unitária $P$ e custo de reposição $C$, decompõe a margem líquida por dedução escalonada:
     $$\text{Receita Líquida} = P - \text{Comissão}(P, \text{canal}) - \text{Frete}(P) - \text{Impostos}(P) - \text{Logística 3PL} - \text{ADS}$$
     $$\text{Lucro Líquido} = \text{Receita Líquida} - C + \text{Crédito Tributário}$$
     $$\text{Margem \%} = \frac{\text{Lucro Líquido}}{P} \times 100$$
  2. **Solver Iterativo de Ponto Fixo (`estimate_marketplace_target_price`)**:
     Para descobrir o preço de venda necessário para atingir uma margem alvo $M_{\text{alvo}}$, o Pareto utiliza um solver de ponto fixo convergente em até 8 iterações, lidando com não-linearidades em tarifas fixas de marketplaces (ex.: taxas de R$ 6,00 para itens abaixo de R$ 79,00):
     $$P_{k+1} = \frac{C_{\text{fixo}} + \text{TarifaFixa}(P_k)}{1.0 - (\% \text{Comissão} + \% \text{SubsidioPix} + \% \text{Frete} + \% \text{Imposto} + \% \text{ADS} + M_{\text{alvo}})}$$
  3. **Proxy de Elasticidade-Preço (`analytics_service.get_price_elasticity_proxy`)**:
     Calcula a correlação de Pearson ($r$) entre o ticket médio semanal e o volume de unidades vendidas em uma janela de 8 semanas. Classificação automática:
     * $r \le -0.3$: Demanda elástica ("Sensível a preço" — redução de preço eleva volume expressivamente).
     * $r \ge +0.3$: Demanda inelástica ("Demanda premium" — elevação de preço não deprime volume).
     * $-0.3 < r < +0.3$: Demanda neutra.
  4. **Bloqueio por Ruptura Iminente (*Supply Gap Check*)**:
     `AdsGuidanceService.get_guidance_for_sku_async` projeta a velocidade de vendas contra o estoque vendável. Se `dias_para_ruptura < dias_para_chegada_importação`, ativa `has_supply_gap = True`, forçando o bloqueio de quaisquer descontos ou incentivos promocionais.

---

### 1.2 Módulo `mercado_livre` (Marketplace e Comissões)

Gerencia a conexão com a API do Mercado Livre, autenticação OAuth2, sincronização de pedidos e reconciliação de tarifas.

* **Arquivos-Chave**:
  * `backend/app/modules/mercado_livre/models.py`: `MercadoLivreAuth`, `MercadoLivreOrder`, `MercadoLivreOrderItem`.
  * `backend/app/modules/mercado_livre/services.py`: `MercadoLivreService`.
  * `backend/app/modules/mercado_livre/sync.py`: `MercadoLivreSyncService`.

* **Estrutura de Modelos e Tabelas**:
  * `MercadoLivreAuth` (`mercado_livre_auth`): Armazena credenciais por empresa com `company_id` (FK única), `ml_user_id`, `access_token`, `refresh_token`, `expires_at`.
  * `MercadoLivreOrder` (`mercado_livre_orders`): `ml_order_id`, `date_created`, `status`, `total_amount`, `total_shipping_cost`, `buyer_shipping_cost`, `raw_data` (JSON bruto do webhook/polling).
  * `MercadoLivreOrderItem` (`mercado_livre_order_items`): `order_id`, `ml_item_id` (ex.: `MLB123456789`), `title`, `quantity`, `unit_price`, `sale_fee`.

* **Diagnóstico de Mutações Externas**:
  * O módulo possui métodos maduros de leitura (`get_sales_orders`, `get_product_ads_campaigns`, renovação de token com margem de segurança de 5 minutos via `get_valid_access_token`).
  * **Ausência Crítica**: Não existe um endpoint ou método direto de mutação de preço (`update_item_price`). A execução no Mercado Livre requer chamada `PUT https://api.mercadolibre.com/items/{item_id}` com payload `{"price": <float>}` autenticado via Bearer Token.
  * **Rate Limiting**: Mercado Livre impõe cotas estritas de 180 a 300 requisições por minuto por conta, retornando `HTTP 429 Too Many Requests` com cabeçalho `X-RateLimit-Reset`. O envio em lote desgovernado por agentes causaria bloqueio temporário da conta do vendedor.

---

### 1.3 Módulo `inventory` (Estoque Físico, Matriz ABC/XYZ e Projeção de Ruptura)

Módulo responsável pela visibilidade da posição física em depósito, custo médio de reposição e saúde da carteira de SKUs.

* **Arquivos-Chave**:
  * `backend/app/modules/inventory/models.py`: `Inventory`, `InventoryHistory`, `InventoryItemHistory`, `ProductProfile`.
  * `backend/app/modules/inventory/abc_xyz_service.py`: Matriz dinâmica 3x3 ABC/XYZ.
  * `backend/app/modules/inventory/availability/engine.py` e `contracts.py`: Motor determinístico temporal de disponibilidade (L1-02).
  * `backend/app/modules/inventory/router.py`: Registro de entradas, recálculo de custo médio e KPIs de varejo.

* **Estrutura de Modelos e Tabelas**:
  * `Inventory` (`inventory`): Espelho sincronizado do ERP com `company_id`, `material_id`, `product_name`, `sku`, `barcode`, `quantity` (saldo físico), `reserved` (pedidos em separação), `cost_price` (custo médio contábil), `synced_at`.
  * `ProductProfile` (`product_profiles`): Metadados logísticos avançados: `weight_kg`, `height_cm`, `width_cm`, `length_cm`, `storage_cost_m2`, `units_per_pallet`, `supplier_moq`, `supplier_lead_time`, `qc_score`, `qc_problems`.

* **Algoritmos e Lógica Operacional**:
  1. **Classificação ABC/XYZ sob Demanda (`calculate_abc_xyz`)**:
     Não é persistida de forma estática no banco de dados, sendo recalculada em tempo real com base no faturamento acumulado dos últimos 180 dias:
     * **ABC (Faturamento)**:
       * **Classe A**: Até 80% do faturamento acumulado.
       * **Classe B**: De 80% a 95% do faturamento acumulado.
       * **Classe C**: Os 5% restantes da cauda longa.
     * **XYZ (Previsibilidade de Demanda via Coeficiente de Variação Semanal)**:
       $$CV = \frac{\sigma_{\text{semanal}}}{\mu_{\text{semanal}}} \times 100\%$$
       * **Classe X**: $CV < 50\%$ (Demanda constante e altamente previsível).
       * **Classe Y**: $50\% \le CV < 100\%$ (Demanda sujeita a sazonalidade e tendências).
       * **Classe Z**: $CV \ge 100\%$ (Demanda errática, esporádica e intermitente).
  2. **Motor de Projeção Temporal de Disponibilidade (`project_availability`)**:
     Algoritmo discreto e determinístico que integra saldo físico atual, ordens de compra em trânsito com data prevista de entrega (*Inbound Entries*) e taxa de consumo projetada (*Demand Periods*). Identifica a data exata da primeira ruptura de estoque (`first_stockout_date`) e os intervalos de déficit projetados (`deficit_intervals`).

---

### 1.4 Módulo `finance` (DRE Gerencial, Conciliações e Tesouraria)

Controla o plano de contas gerencial, lançamentos financeiros de contas a pagar/receber e o fechamento formal de resultados contábeis.

* **Arquivos-Chave**:
  * `backend/app/modules/finance/models.py`: `FinancialCategory`, `FinancialPosting`, `DRESubcategoryDefinition`, `DREPeriodClosing`.
  * `backend/app/modules/finance/dre_service.py`: Estruturação da DRE em 5 blocos padronizados.
  * `backend/app/modules/finance/marketplace/processors/`: Processadores Pandas especializados (`MercadoLivreProcessor`, `ShopeeProcessor`, `AmazonProcessor`).
  * `backend/app/modules/finance/lisalog/`: Conciliação de custos de armazenagem e manuseio de operador logístico 3PL.

* **Estrutura de Modelos e Tabelas**:
  * `FinancialPosting` (`financial_postings`): Lançamentos da tesouraria com `posting_type` (`payable`/`receivable`), `due_date`, `competence_date`, `payment_date`, `amount`, `fines`, `interest`, `status`, `dre_subcategory`.
  * `DRESubcategoryDefinition` (`dre_subcategory_definitions`): Mapeamento dinâmico de códigos de despesa (`cogs`, `variable`, `fixed`, `financial`).
  * `DREPeriodClosing` (`dre_period_closings`): Ciclo de governança contábil do mês (`draft`, `in_review`, `changes_requested`, `approved`, `presented`).

* **Estrutura da DRE em 5 Blocos (`dre_service.py`)**:
  * **Bloco 1 (Receita)**: Faturamento Bruto (E-commerce próprio + Marketplaces) deduzido de Impostos (Simples Nacional / ICMS) e Devoluções.
  * **Bloco 2 (CPV / CMV)**: Custo das Mercadorias Vendidas (custo de estoque `Sale.total_cost`) adicionado de custos variáveis de operação logística.
  * **Bloco 3 (Despesas Variáveis)**: Comissões reais apuradas nos extratos de marketplaces, fretes suportados pela empresa e gastos com mídia paga (`AdSpend`).
  * **Bloco 4 (Despesas Fixas)**: Folha de pagamento (`salarios`), honorários de terceiros (`pagamento_terceiros`), tecnologia/sistemas (`tecnologia_sistemas`), armazenagem fixa 3PL (`lisa_fixo`).
  * **Bloco 5 (Resultado Financeiro)**: Juros de financiamentos (Pronampe, BNDES) e despesas bancárias.
  * **Margens Derivadas**: Margem Bruta (%), Margem de Contribuição (%), EBITDA e Margem Líquida (%).

* **Processamento Determinístico de Extratos (`processors/`)**:
  * Processamento de planilhas complexas com offsets arbitrários (ex.: Mercado Livre inicia dados na linha 6 com `header=5`), limpeza de moeda brasileira em strings (`"R$ 1.250,50"` $\to 1250.50$), remoção de transações canceladas e segregação de marcas próprias por expressões regulares (ex.: itens `Novoon` vs `AnimoShop`).

---

### 1.5 Módulo `workflow` (Transactional Outbox, Operational Cases e Invalidação)

Núcleo de consistência transacional assíncrona, orquestração de incidentes operacionais e invalidação cruzada de decisões automatizadas.

* **Arquivos-Chave**:
  * `backend/app/modules/workflow/models.py`: `OperationalEvent`, `OperationalCase`, `DecisionInvalidation`.
  * `backend/app/modules/workflow/contracts.py`: Contratos de eventos de domínio, enums e hashing de unicidade.
  * `backend/app/modules/workflow/service.py`: `WorkflowService` (emissão atômica, worker com lease-lock e resolução de casos).
  * `backend/app/modules/workflow/invalidation.py`: `DecisionInvalidator`.

* **Estrutura de Modelos e Tabelas**:
  * `OperationalEvent` (`operational_events`): Registro canônico do Transactional Outbox:
    * Colunas: `id`, `event_id` (UUID), `company_id`, `event_type`, `aggregate_type`, `aggregate_id`, `aggregate_version`, `idempotency_key` (chave única de idempotência), `payload` (JSON), `processing_state` (`PENDING`, `CLAIMED`, `PROCESSED`, `FAILED`, `DEAD_LETTER`), `retry_count`, `locked_until` (timestamp do lease-lock), `last_error`.
  * `OperationalCase` (`operational_cases`): Incidente operacional estruturado e deduplicado:
    * Colunas: `id`, `case_id` (URN único: `case:{company_id}:{category}:{cause_identifier}`), `company_id`, `deduplication_hash` (SHA-256 de `{company_id}:{category}:{cause_identifier}`), `category` (`IMPORT_DELAY`, `STOCKOUT_RISK`, `HIGH_REFUND_SURGE`, `ADS_OVERSPEND`), `severity` (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`), `status` (`OPEN`, `IN_ANALYSIS`, `ACTION_PROPOSED`, `WAITING_EVIDENCE`, `RESOLVED`, `DISMISSED`), `affected_entities` (JSON list), `task_id` (FK para o Kanban de tarefas), `resolution_evidence` (texto mandatório de evidência).
  * `DecisionInvalidation` (`decision_invalidations`): Tabela que invalida recomendações analíticas prévias:
    * Colunas: `id`, `company_id`, `decision_type` (`forecasting_recommendation`, `ads_budget_allocation`, `purchase_reorder_suggestion`), `sku`, `cause_case_id`, `invalidation_reason`, `invalidated_at`.

* **Mecanismos Críticos de Integridade**:
  1. **Atomicidade Transacional (`emit_event_in_tx`)**: O evento de domínio é inserido na mesma transação de banco de dados do estado alterado. Se a transação falha, nenhum evento é emitido.
  2. **Worker Resiliente com Lease Lock (`process_pending_events`)**:
     Busca eventos `PENDING` ou `FAILED` onde `locked_until < now()` e `retry_count < 5`. Aplica lease lock marcando estado `CLAIMED` e `locked_until = now() + 60s`. Falhas consecutivas elevam `retry_count`; na 5ª falha, o evento é segregado em `DEAD_LETTER`.
  3. **Portão Mandatório de Evidência para Resolução (`resolve_case`)**:
     A resolução de qualquer caso operacional exige evidência textual formal: `len(resolution_evidence.strip()) >= 5`. Confirmações vazias, pings de robôs ou meras leituras são estritamente rejeitados pela validação de domínio.

---

### 1.6 Módulo `forecasting` (Previsão de Demanda e Políticas de Reposição)

Fornece estimativas de vendas futuras através de uma arquitetura modular multi-provedor conectada a motores estatísticos e modelos de fundação.

* **Arquivos-Chave**:
  * `backend/app/modules/forecasting/models.py`: `ForecastRunRecord`, `ForecastPointRecord`, `ForecastMetricRecord`, `ForecastDecisionRecord`, `ForecastAlertRecord`.
  * `backend/app/modules/forecasting/engine.py`: Orquestrador `ForecastEngine`.
  * `backend/app/modules/forecasting/decision_engine.py`: `InventoryPolicy` e conversor de quantis em ordens de compra.

* **Provedores Suportados e Modelos**:
  * `TimesFMProvider`: Modelo de fundação temporal do Google (`google/timesfm-2.5-200m-pytorch`) gerando distribuições probabilísticas completas.
  * `ETSProvider`: Alisamento exponencial para tendências lineares e sazonais bem comportadas.
  * `CrostonSBAProvider`: Otimizado para itens Classe Z (demanda intermitente com longos períodos de venda zero).
  * `RidgeARXProvider` e `AdaptiveMeanReversionProvider`: Modelos autoregressivos lineares.

* **Conversão de Quantis em Decisões de Compra (`decision_engine.py`)**:
  Utiliza a classificação ABC/XYZ obtida do módulo `inventory` para estipular o nível de serviço exigido ($SL$):
  $$\text{SL}(\text{AX}) = 98\% \implies Z \approx 2.05 \quad | \quad \text{SL}(\text{CZ}) = 80\% \implies Z \approx 0.84$$
  A quantidade sugerida de reposição incorpora o estoque de segurança:
  $$Q_{\text{sugerida}} = (\mu_{\text{demanda}} \times \text{LeadTime}) + (Z \times \sigma_{\text{demanda}} \times \sqrt{\text{LeadTime}}) - \text{EstoqueDisponível} - \text{EmTrânsito}$$
  O valor final é ajustado deterministicamente aos múltiplos de caixas master (*master box*) e lote mínimo de compra do fornecedor (MOQ).

---

### 1.7 Módulo `rma` e `refunds` (Assistência Técnica, Devoluções e Qualidade)

Monitora os fluxos de pós-venda, laudos periciais de devolução e o ciclo de vida de itens danificados.

* **Arquivos-Chave**:
  * `backend/app/modules/rma/models.py`: `RmaTicket` com status de bancada (`estoque`, `bancada`, `aguardando_envio`, `finalizado`, `sucata`), notas técnicas e cliente.
  * `backend/app/modules/refunds/models.py`: `Refund` com vínculo a pedidos de marketplace, valor do ressarcimento e motivações cadastradas ("Defeito", "Arrependimento").

* **Interconexão de Domínio**:
  A taxa percentual de defeitos de um SKU é consolidada cruzando os chamados de `RmaTicket` e devoluções de `Refund` contra o faturamento total em `SaleItem`. Quando um lote ou produto atinge taxas anômalas de avaria (> 3.5%), um evento no outbox é disparado para abertura automática de um `OperationalCase(HIGH_REFUND_SURGE)`.

---

### 1.8 Motores de Apoio Transversais (`purchase`, `tasks`, `reports`, `audit`)

1. **`purchase` (Importação e Logística Internacional)**:
   * `backend/app/modules/purchase/models.py`: `ImportOperation`, `PurchaseItem`.
   * **Cálculo de Volumetria e Ocupação de Contêineres (CBM)**:
     O sistema armazena as dimensões das caixas em centímetros (`carton_length`, `carton_width`, `carton_height`) e calcula o metro cúbico unitário:
     $$\text{carton\_cbm} = \frac{L \times W \times H}{1.000.000} \implies \text{total\_cbm} = \text{carton\_cbm} \times \text{quantidade\_caixas}$$
     O frete internacional (FOB $\to$ CIF) é rateado na proporção cúbica exata:
     $$\text{cbm\_ratio} = \frac{\text{item.total\_cbm}}{\sum \text{total\_cbm}} \implies \text{FreteRateado} = \text{FreteTotal} \times \text{cbm\_ratio}$$
     A taxa de ocupação é confrontada contra a cubagem nominal de contêineres padrão: 40HC ($68{,}0\text{ m}^3$), 20 Dry ($33{,}0\text{ m}^3$), 40 Dry ($67{,}0\text{ m}^3$).

2. **`tasks` (Governança e Fluxo de Aprovações)**:
   * `backend/app/modules/tasks/workflow_models.py`: `ApprovalRequest`, `ApprovalDecision`.
   * **Segregação de Funções e Pinning de Versão (`service.py:1570-1650`)**:
     O método `decide_task_approval` impõe duas barreiras invioláveis de governança:
     * O autor da requisição de aprovação jamais pode ser o seu próprio aprovador (`requested_by != actor_id`).
     * O estado da tarefa não pode sofrer alteração concorrente durante a análise (`task.version == request.submitted_task_version`).

3. **`reports` (Geração Determinística de Planilhas Excel)**:
   * `backend/app/modules/reports/xlsx_service.py`: 1.485 linhas de manipulação determinística em `openpyxl`.
   * Formatação corporativa padronizada com paleta de cores institucional (Slate-800 `#1E293B` e Emerald-500 `#10B981`), fórmulas embutidas e relatórios de Invoice Comercial, Proforma, Packing List e Resumo de Custos de Importação.

4. **`audit` (Trilha Imutável e Higienização de Segredos)**:
   * `backend/app/modules/audit/models.py`: Tabela `audit_events` com `actor_type` (`system`, `user`, `agent`), `actor_id`, `action`, `changes_json`, `metadata_json`, `source_client` (`"mcp"`), e `agent_run_id`.
   * `backend/app/modules/audit/sanitizer.py`: Sanitizador regex recursivo (`_SENSITIVE_KEY`) que detecta e substitui por `"[REDACTED]"` valores associados a chaves como `authorization`, `password`, `token`, `secret`, `access_token`, `refresh_token`, `erp_password`.

---

## 2. O Paradigma de Integração MCP no Pareto

A introdução de um servidor MCP no Pareto adota três princípios inegociáveis para garantir robustez empresarial:

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
|                               MCP GOVERNANCE PARADIGM                                  |
+────────────────────────────────────────────────────────────────────────────────────────+
|  1. ZERO-MATH CONSTRAINT                                                               |
|     LLMs do not calculate. Python engines compute deterministically; LLMs interpret.   |
|                                                                                        |
|  2. HUMAN-IN-THE-LOOP (HITL) PRICE MUTATION                                            |
|     Stage 1: Tool simulates economics & submits proposal snapshot (ACTION_PROPOSED)    |
|     Stage 2: Human supervisor clicks 'Approve' in ERP UI -> Outbox calls External API  |
|                                                                                        |
|  3. TOTAL CREDENTIAL ISOLATION                                                         |
|     Raw database passwords & OAuth tokens are stripped via DTOs before MCP emission.  |
|                                                                                        |
|  4. EMBEDDED FastMCP RUNTIME                                                           |
|     Mounted directly into FastAPI (/api/v1/mcp/sse), sharing SQLAlchemy AsyncSession.  |
└────────────────────────────────────────────────────────────────────────────────────────┘
```

### 2.1 Princípio "Zero-Math" (Determinismo Absoluto)
Modelos de linguagem são preditores estocásticos de tokens; quando submetidos a cálculos de margem líquida com impostos complexos ou soma de faturamentos em milhares de linhas, produzem alucinações e erros de arredondamento inaceitáveis para a contabilidade.
* **Regra**: As ferramentas MCP expõem serviços determinísticos que realizam 100% da álgebra em Python. O retorno à LLM consiste em números consolidados e auditados. A função da LLM é restrita à **análise estratégica qualitativa**, interpretação de tendências de mercado e formulação de justificativas comerciais.

### 2.2 Protocolo *Human-in-the-Loop* (HITL) para Mutações Externas
A escrita em canais externos (Mercado Livre, Bling, ERP legado) possui implicações jurídicas imediatas perante clientes e código de defesa do consumidor.
* Nenhuma ferramenta MCP de escrita executa chamadas de mutação para APIs externas diretamente.
* O fluxo é fracionado em dois estágios:
  1. **Proposição Automatizada**: A ferramenta `submit_price_proposal_for_approval` valida circuit breakers de segurança (margem mínima, variação percentual máxima, gap de suprimentos), gera um snapshot imutável em `task_approval_requests`, vincula a um `OperationalCase` com status `ACTION_PROPOSED` e registra um evento no `Transactional Outbox`.
  2. **Chancela Humana e Efetivação**: O supervisor humano analisa a proposta no Pareto ERP e clica em "Aprovar". O método `decide_task_approval` valida a versão e emite o evento `price_change_approved`. O worker do outbox recupera o token criptografado internamente e despacha a requisição `PUT /items/{item_id}` para o Mercado Livre.

---

## 3. Catálogo Estruturado de Recursos MCP (MCP Resources)

Os recursos MCP representam interfaces de **leitura contextualizada e streaming de dados** (read-only), permitindo que agentes LLM inspecionem o estado operacional do Pareto sob demanda de forma cacheável e padronizada.

---

### Recurso 1: `pareto://inventory/stock-position`
* **Descrição**: Posição consolidada de estoque físico em depósito, unidades reservadas em expedição, saldo disponível vendável, custo médio contábil de reposição e vendas dos últimos 30 dias.
* **Tipo MIME**: `application/json`
* **Origem no Backend**: `backend/app/modules/inventory/router.py:get_inventory` e `repository.py:get_legacy_inventory`.
* **JSON Schema (Draft-07)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "InventoryStockPositionResource",
  "description": "Lista de posições atuais de estoque por SKU no Pareto ERP",
  "type": "array",
  "items": {
    "type": "object",
    "properties": {
      "material_id": { "type": "integer", "description": "Identificador interno do material no ERP legado" },
      "sku": { "type": ["string", "null"], "description": "Código SKU padronizado do produto" },
      "product_name": { "type": "string", "description": "Descrição cadastral do produto" },
      "physical_quantity": { "type": "number", "description": "Quantidade física no depósito" },
      "reserved_quantity": { "type": "number", "description": "Quantidade alocada em pedidos pendentes de faturamento" },
      "available_quantity": { "type": "number", "description": "Saldo disponível para venda (físico - reservado)" },
      "cost_price": { "type": "number", "description": "Custo médio unitário de reposição em BRL" },
      "transit_quantity": { "type": "number", "description": "Quantidade em trânsito de importação/compras confirmadas" },
      "sales_30d_velocity": { "type": "number", "description": "Média diária de vendas apurada nos últimos 30 dias" },
      "synced_at": { "type": "string", "format": "date-time", "description": "Timestamp da última sincronização com o banco do ERP" }
    },
    "required": ["material_id", "product_name", "physical_quantity", "reserved_quantity", "available_quantity", "cost_price", "synced_at"]
  }
}
```
* **Exemplo de Retorno**:
```json
[
  {
    "material_id": 1042,
    "sku": "NOV-AF-5L-BLK",
    "product_name": "Fritadeira Air Fryer Novoon 5L Digital Preto 127V",
    "physical_quantity": 420.0,
    "reserved_quantity": 35.0,
    "available_quantity": 385.0,
    "cost_price": 142.50,
    "transit_quantity": 600.0,
    "sales_30d_velocity": 14.2,
    "synced_at": "2026-09-11T13:45:00Z"
  }
]
```

---

### Recurso 2: `pareto://inventory/abc-xyz-matrix`
* **Descrição**: Matriz estratégica 3x3 de classificação de portfólio, integrando relevância no faturamento acumulado (Curva ABC) e regularidade estatística de demanda (Coeficiente de Variação Semanal XYZ).
* **Tipo MIME**: `application/json`
* **Origem no Backend**: `backend/app/modules/inventory/abc_xyz_service.py:calculate_abc_xyz`.
* **JSON Schema (Draft-07)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "InventoryAbcXyzMatrixResource",
  "description": "Classificação ABC/XYZ e políticas de estoque de segurança",
  "type": "object",
  "properties": {
    "company_id": { "type": "integer" },
    "analysis_window_months": { "type": "integer", "default": 6 },
    "total_revenue_evaluated": { "type": "number" },
    "matrix": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "sku": { "type": "string" },
          "product_name": { "type": "string" },
          "revenue_6m": { "type": "number" },
          "cumulative_revenue_pct": { "type": "number" },
          "abc_class": { "type": "string", "enum": ["A", "B", "C"] },
          "weekly_coefficient_of_variation": { "type": "number" },
          "xyz_class": { "type": "string", "enum": ["X", "Y", "Z"] },
          "classification": { "type": "string", "enum": ["AX", "AY", "AZ", "BX", "BY", "BZ", "CX", "CY", "CZ"] },
          "suggested_service_level": { "type": "number", "description": "Nível de serviço alvo para cálculo de estoque de segurança" }
        },
        "required": ["sku", "product_name", "abc_class", "xyz_class", "classification", "suggested_service_level"]
      }
    }
  },
  "required": ["company_id", "total_revenue_evaluated", "matrix"]
}
```

---

### Recurso 3: `pareto://inventory/analytics/retail-kpis`
* **Descrição**: Métricas avançadas de desempenho de varejo e eficiência de capital: GMROI, Giro de Estoque, Sell-Through Rate %, Custo de Oportunidade por Ruptura e Envelhecimento de Estoque (*Days of Inventory*).
* **Tipo MIME**: `application/json`
* **Origem no Backend**: `backend/app/modules/inventory/router.py:get_inventory_analytics`.
* **JSON Schema (Draft-07)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "InventoryRetailKpisResource",
  "type": "object",
  "properties": {
    "company_id": { "type": "integer" },
    "gmroi": { "type": "number", "description": "Gross Margin Return on Investment (Margem Bruta Anualizada / Custo do Estoque)" },
    "sell_through_rate_pct": { "type": "number", "description": "Taxa de vendas sobre o estoque disponível" },
    "stockout_opportunity_cost_brl": { "type": "number", "description": "Receita estimada perdida por desabastecimento no período" },
    "aging_distribution": {
      "type": "object",
      "properties": {
        "days_0_30": { "type": "number" },
        "days_31_90": { "type": "number" },
        "days_91_180": { "type": "number" },
        "days_180_plus": { "type": "number" }
      },
      "required": ["days_0_30", "days_31_90", "days_91_180", "days_180_plus"]
    }
  },
  "required": ["company_id", "gmroi", "sell_through_rate_pct", "stockout_opportunity_cost_brl", "aging_distribution"]
}
```

---

### Recurso 4: `pareto://sales/elasticity/{company_id}/{sku}`
* **Descrição**: Proxy econométrico de elasticidade-preço da demanda derivado da correlação de Pearson entre ticket médio e unidades transacionadas semanalmente.
* **Tipo MIME**: `application/json`
* **Origem no Backend**: `backend/app/modules/sales/analytics_service.py:get_price_elasticity_proxy`.
* **JSON Schema (Draft-07)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "SalesPriceElasticityResource",
  "type": "object",
  "properties": {
    "company_id": { "type": "integer" },
    "sku": { "type": "string" },
    "weeks_analyzed": { "type": "integer", "default": 8 },
    "correlation_coefficient": { "type": "number", "minimum": -1.0, "maximum": 1.0 },
    "interpretation": { "type": "string", "enum": ["Sensivel a preco", "Demanda premium", "Neutro"] },
    "ticket_variation_pct": { "type": "number" },
    "volume_variation_pct": { "type": "number" },
    "weekly_history": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "week_start": { "type": "string", "format": "date" },
          "avg_ticket": { "type": "number" },
          "volume_sold": { "type": "integer" },
          "total_revenue": { "type": "number" }
        },
        "required": ["week_start", "avg_ticket", "volume_sold", "total_revenue"]
      }
    }
  },
  "required": ["company_id", "sku", "correlation_coefficient", "interpretation", "weekly_history"]
}
```

---

### Recurso 5: `pareto://sales/margin-analysis/{company_id}`
* **Descrição**: Desempenho econômico consolidado de produtos, comparando custo de reposição, preço médio de faturamento, margem de contribuição em reais e percentual, e enquadramento nos quadrantes da Matriz BCG.
* **Tipo MIME**: `application/json`
* **Origem no Backend**: `backend/app/modules/sales/margin_service.py:calculate_margin_analysis`.
* **JSON Schema (Draft-07)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "SalesMarginAnalysisResource",
  "type": "object",
  "properties": {
    "company_id": { "type": "integer" },
    "period_analyzed": { "type": "string" },
    "products": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "sku": { "type": ["string", "null"] },
          "product_name": { "type": "string" },
          "replacement_unit_cost": { "type": "number" },
          "avg_sale_price": { "type": "number" },
          "total_volume_sold": { "type": "integer" },
          "total_revenue_brl": { "type": "number" },
          "net_margin_brl": { "type": "number" },
          "margin_percent": { "type": "number" },
          "bcg_quadrant": { "type": "string", "enum": ["Stars", "Cash Cows", "Question Marks", "Dogs"] }
        },
        "required": ["product_name", "replacement_unit_cost", "avg_sale_price", "margin_percent", "bcg_quadrant"]
      }
    }
  },
  "required": ["company_id", "products"]
}
```

---

### Recurso 6: `pareto://finance/dre/monthly-statement?year={year}&month={month}`
* **Descrição**: Demonstração do Resultado do Exercício (DRE) estruturada nos 5 blocos padronizados do Pareto, detalhando faturamento bruto, deduções, CPV, despesas variáveis (comissões e fretes de marketplaces), despesas fixas e EBITDA.
* **Tipo MIME**: `application/json`
* **Origem no Backend**: `backend/app/modules/finance/dre_service.py:DREService.get_dre_data`.
* **JSON Schema (Draft-07)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "FinanceMonthlyDREStatementResource",
  "type": "object",
  "properties": {
    "company_id": { "type": "integer" },
    "competence_year": { "type": "integer" },
    "competence_month": { "type": "integer" },
    "closing_status": { "type": "string", "enum": ["draft", "in_review", "changes_requested", "approved", "presented"] },
    "block_1_gross_revenue": {
      "type": "object",
      "properties": {
        "ecommerce_own": { "type": "number" },
        "marketplaces": { "type": "number" },
        "taxes": { "type": "number" },
        "returns": { "type": "number" },
        "net_revenue": { "type": "number" }
      },
      "required": ["net_revenue"]
    },
    "block_2_cogs": {
      "type": "object",
      "properties": {
        "inventory_consumption_cmv": { "type": "number" },
        "logistic_handling_3pl": { "type": "number" },
        "gross_profit": { "type": "number" }
      },
      "required": ["gross_profit"]
    },
    "block_3_variable_expenses": {
      "type": "object",
      "properties": {
        "marketplace_commissions": { "type": "number" },
        "shipping_subsidies": { "type": "number" },
        "ads_spend": { "type": "number" },
        "contribution_margin": { "type": "number" }
      },
      "required": ["contribution_margin"]
    },
    "block_4_fixed_expenses": {
      "type": "object",
      "properties": {
        "payroll": { "type": "number" },
        "third_party_services": { "type": "number" },
        "software_it": { "type": "number" },
        "fixed_warehousing": { "type": "number" },
        "ebitda": { "type": "number" }
      },
      "required": ["ebitda"]
    },
    "block_5_financial_result": {
      "type": "object",
      "properties": {
        "loan_interest": { "type": "number" },
        "bank_charges": { "type": "number" },
        "net_income": { "type": "number" }
      },
      "required": ["net_income"]
    },
    "kpi_margins": {
      "type": "object",
      "properties": {
        "gross_margin_pct": { "type": "number" },
        "contribution_margin_pct": { "type": "number" },
        "ebitda_margin_pct": { "type": "number" },
        "net_margin_pct": { "type": "number" }
      },
      "required": ["gross_margin_pct", "contribution_margin_pct", "ebitda_margin_pct", "net_margin_pct"]
    }
  },
  "required": ["company_id", "competence_year", "competence_month", "closing_status", "kpi_margins"]
}
```

---

### Recurso 7: `pareto://finance/cash-flow/summary`
* **Descrição**: Panorama de liquidez e compromissos financeiros: saldo em contas correntes, contas a pagar e receber vencidas, e projeção de descasamento financeiro para os próximos 30 dias.
* **Tipo MIME**: `application/json`
* **Origem no Backend**: `backend/app/modules/finance/router.py:get_finance_summary`.
* **JSON Schema (Draft-07)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "FinanceCashFlowSummaryResource",
  "type": "object",
  "properties": {
    "company_id": { "type": "integer" },
    "overdue_receivables_brl": { "type": "number" },
    "overdue_payables_brl": { "type": "number" },
    "projected_30d_inflows_brl": { "type": "number" },
    "projected_30d_outflows_brl": { "type": "number" },
    "net_projected_working_capital_brl": { "type": "number" }
  },
  "required": ["company_id", "overdue_receivables_brl", "overdue_payables_brl", "net_projected_working_capital_brl"]
}
```

---

### Recurso 8: `pareto://workflow/cases/{company_id}`
* **Descrição**: Fila de incidentes operacionais deduplicados ativos (`IMPORT_DELAY`, `STOCKOUT_RISK`, `HIGH_REFUND_SURGE`, `ADS_OVERSPEND`), detalhando severidade, entidades afetadas e tarefas Kanban associadas.
* **Tipo MIME**: `application/json`
* **Origem no Backend**: `backend/app/modules/workflow/models.py:OperationalCase` e `service.py`.
* **JSON Schema (Draft-07)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "WorkflowOperationalCasesResource",
  "type": "object",
  "properties": {
    "company_id": { "type": "integer" },
    "active_cases": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "case_id": { "type": "string" },
          "deduplication_hash": { "type": "string" },
          "category": { "type": "string", "enum": ["IMPORT_DELAY", "STOCKOUT_RISK", "HIGH_REFUND_SURGE", "ADS_OVERSPEND"] },
          "title": { "type": "string" },
          "description": { "type": "string" },
          "severity": { "type": "string", "enum": ["LOW", "MEDIUM", "HIGH", "CRITICAL"] },
          "status": { "type": "string", "enum": ["OPEN", "IN_ANALYSIS", "ACTION_PROPOSED", "WAITING_EVIDENCE", "RESOLVED", "DISMISSED"] },
          "affected_entities": { "type": "array", "items": { "type": "object" } },
          "task_id": { "type": ["integer", "null"] },
          "created_at": { "type": "string", "format": "date-time" }
        },
        "required": ["case_id", "category", "title", "severity", "status", "affected_entities"]
      }
    }
  },
  "required": ["company_id", "active_cases"]
}
```

---

### Recurso 9: `pareto://forecasting/predictions/{sku}`
* **Descrição**: Projeção probabilística de vendas de um produto ao longo de um horizonte futuro (dias/semanas), fornecendo os intervalos quantílicos P10, P50 (mediana) e P90 com rastreabilidade do modelo gerador.
* **Tipo MIME**: `application/json`
* **Origem no Backend**: `backend/app/modules/forecasting/models.py:ForecastPointRecord` e `engine.py`.
* **JSON Schema (Draft-07)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "ForecastingPredictionsResource",
  "type": "object",
  "properties": {
    "sku": { "type": "string" },
    "run_id": { "type": "string" },
    "provider_used": { "type": "string", "enum": ["timesfm_2_5", "ets", "croston_sba", "ridge_arx", "seasonal_naive"] },
    "frequency": { "type": "string", "enum": ["D", "W", "M"] },
    "forecast_points": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "period_start": { "type": "string", "format": "date" },
          "p10_conservative": { "type": "number" },
          "p50_median": { "type": "number" },
          "p90_optimistic": { "type": "number" }
        },
        "required": ["period_start", "p10_conservative", "p50_median", "p90_optimistic"]
      }
    }
  },
  "required": ["sku", "provider_used", "forecast_points"]
}
```

---

### Recurso 10: `pareto://forecasting/health-alerts`
* **Descrição**: Alertas proativos de desequilíbrio na cadeia de suprimentos gerados pelo motor analítico: SKUs sob risco iminente de desabastecimento, capital empatado em estoque morto e receita em risco.
* **Tipo MIME**: `application/json`
* **Origem no Backend**: `backend/app/modules/forecasting/health_monitor.py` e `models.py:ForecastAlertRecord`.
* **JSON Schema (Draft-07)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "ForecastingHealthAlertsResource",
  "type": "object",
  "properties": {
    "company_id": { "type": "integer" },
    "alerts": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "sku": { "type": "string" },
          "alert_type": { "type": "string", "enum": ["STOCKOUT_RISK", "DEAD_STOCK_SURPLUS", "VOLATILITY_SPIKE"] },
          "severity": { "type": "string", "enum": ["LOW", "MEDIUM", "HIGH", "CRITICAL"] },
          "days_of_coverage_remaining": { "type": "number" },
          "estimated_revenue_at_risk_brl": { "type": "number" },
          "recommended_action": { "type": "string" }
        },
        "required": ["sku", "alert_type", "severity", "days_of_coverage_remaining", "estimated_revenue_at_risk_brl"]
      }
    }
  },
  "required": ["company_id", "alerts"]
}
```

---

### Recurso 11: `pareto://rma/tickets/active`
* **Descrição**: Fila operacional em tempo real de chamados de assistência técnica, lotes em bancada de testes periciais e produtos condenados à sucata.
* **Tipo MIME**: `application/json`
* **Origem no Backend**: `backend/app/modules/rma/router.py:get_tickets` e `models.py:RmaTicket`.
* **JSON Schema (Draft-07)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "RmaActiveTicketsResource",
  "type": "object",
  "properties": {
    "company_id": { "type": "integer" },
    "open_tickets": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "ticket_id": { "type": "integer" },
          "product_sku": { "type": "string" },
          "product_name": { "type": "string" },
          "quantity": { "type": "integer" },
          "status": { "type": "string", "enum": ["estoque", "bancada", "aguardando_envio", "finalizado", "sucata"] },
          "technician_assigned": { "type": ["string", "null"] },
          "notes": { "type": ["string", "null"] },
          "created_at": { "type": "string", "format": "date-time" }
        },
        "required": ["ticket_id", "product_sku", "quantity", "status"]
      }
    }
  },
  "required": ["company_id", "open_tickets"]
}
```

---

### Recurso 12: `pareto://purchase/container-tracking/{operation_id}`
* **Descrição**: Acompanhamento de importações marítimas: status aduaneiro, cubagem total alocada (CBM), taxa de preenchimento do contêiner (40HC/20Dry) e data de chegada prevista (ETA).
* **Tipo MIME**: `application/json`
* **Origem no Backend**: `backend/app/modules/purchase/models.py:ImportOperation` e `math_logic.py`.
* **JSON Schema (Draft-07)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "PurchaseContainerTrackingResource",
  "type": "object",
  "properties": {
    "operation_id": { "type": "integer" },
    "container_type": { "type": "string", "enum": ["40_hc", "20_dry", "40_dry"] },
    "container_standard_capacity_cbm": { "type": "number" },
    "total_occupied_cbm": { "type": "number" },
    "occupancy_rate_pct": { "type": "number" },
    "eta_date": { "type": "string", "format": "date" },
    "declared_ocean_freight_usd": { "type": "number" },
    "effective_exchange_rate": { "type": "number" },
    "item_count": { "type": "integer" }
  },
  "required": ["operation_id", "container_type", "total_occupied_cbm", "occupancy_rate_pct", "eta_date"]
}
```

---

## 4. Catálogo Estruturado de Ferramentas MCP (MCP Tools)

As ferramentas MCP são funções estritamente executáveis, tipadas e auditáveis. Cada ferramenta possui um contrato JSON Schema estrito, anotações formais de efeitos colaterais e binding direto com os serviços do backend.

---

### Ferramenta 1: `simulate_price_impact`
* **Descrição**: Simula deterministicamente o impacto econômico unitário de um novo preço de venda proposto para um SKU em um determinado canal comercial (ex.: Mercado Livre). Calcula comissões exatas por faixas de preço, frete suportado pelo vendedor, alíquota de impostos com créditos tributários, custos 3PL e a margem de contribuição líquida resultante, avaliando circuit breakers sem persistir alterações.
* **Anotações de Efeitos Colaterais**:
  * `readOnlyHint`: `true`
  * `destructiveHint`: `false`
  * `idempotentHint`: `true`
  * `openWorldHint`: `false`
* **Binding no Backend**: `backend/app/modules/sales/margin_engine.py:compute_item_economics` e `backend/app/modules/sales/ads_guidance/service.py`.
* **Schema de Entrada (Input JSON Schema)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "SimulatePriceImpactInput",
  "type": "object",
  "properties": {
    "company_id": { "type": "integer", "description": "ID da empresa locatária no Pareto" },
    "sku": { "type": "string", "description": "Código SKU único do produto" },
    "channel": { "type": "string", "enum": ["MERCADO LIVRE", "SHOPEE", "AMAZON", "ECOMMERCE_PROPRIO"], "default": "MERCADO LIVRE" },
    "proposed_price": { "type": "number", "exclusiveMinimum": 0, "description": "Preço de venda unitário proposto em BRL" },
    "projected_monthly_volume": { "type": "integer", "default": 30, "minimum": 1, "description": "Volume mensal estimado de unidades vendidas" },
    "ads_spend_budget_brl": { "type": "number", "default": 0.0, "minimum": 0, "description": "Investimento mensal projetado em campanhas de publicidade" }
  },
  "required": ["company_id", "sku", "proposed_price"]
}
```
* **Schema de Saída (Output JSON Schema)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "SimulatePriceImpactOutput",
  "type": "object",
  "properties": {
    "sku": { "type": "string" },
    "proposed_unit_price": { "type": "number" },
    "unit_cost_cmv": { "type": "number" },
    "commission_amount": { "type": "number" },
    "freight_amount": { "type": "number" },
    "taxes_amount": { "type": "number" },
    "logistics_3pl_amount": { "type": "number" },
    "ads_spend_per_unit": { "type": "number" },
    "net_profit_per_unit": { "type": "number" },
    "net_margin_percent": { "type": "number" },
    "circuit_breaker_triggered": { "type": "boolean", "description": "Verdadeiro se violar as travas de margem mínima ou variação de preço" },
    "circuit_breaker_reason": { "type": ["string", "null"] },
    "supply_gap_active": { "type": "boolean", "description": "Indica se o produto possui risco de ruptura iminente" }
  },
  "required": ["sku", "proposed_unit_price", "unit_cost_cmv", "net_profit_per_unit", "net_margin_percent", "circuit_breaker_triggered", "supply_gap_active"]
}
```

---

### Ferramenta 2: `submit_price_proposal_for_approval`
* **Descrição**: Cria e submete formalmente uma proposta de alteração de preço no fluxo *Human-in-the-Loop*. Executa a validação final de salvaguardas (margem mínima $\ge 15.0\%$, variação de preço $\le \pm 15.0\%$, bloqueio por ruptura ativa), gera um registro de proposta com snapshot imutável em `task_approval_requests`, vincula ao Kanban e emite o evento no Transactional Outbox.
* **Anotações de Efeitos Colaterais**:
  * `readOnlyHint`: `false`
  * `destructiveHint`: `false`
  * `idempotentHint`: `true`
  * `openWorldHint`: `false`
* **Binding no Backend**: `backend/app/modules/tasks/service.py:create_task_approval_request`, `backend/app/modules/workflow/service.py:WorkflowService.emit_event_in_tx` e `backend/app/modules/sales/models.py:GoalActivityLog`.
* **Schema de Entrada (Input JSON Schema)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "SubmitPriceProposalInput",
  "type": "object",
  "properties": {
    "company_id": { "type": "integer" },
    "sku": { "type": "string" },
    "marketplace": { "type": "string", "enum": ["MERCADO LIVRE", "SHOPEE", "AMAZON"], "default": "MERCADO LIVRE" },
    "current_price": { "type": "number", "exclusiveMinimum": 0 },
    "proposed_price": { "type": "number", "exclusiveMinimum": 0 },
    "economic_justification": { "type": "string", "minLength": 15, "description": "Justificativa analítica detalhando elasticidade, margem simulada e estratégia comercial" },
    "agent_identity": { "type": "string", "default": "Pareto AI Pricing Agent" }
  },
  "required": ["company_id", "sku", "current_price", "proposed_price", "economic_justification"]
}
```
* **Schema de Saída (Output JSON Schema)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "SubmitPriceProposalOutput",
  "type": "object",
  "properties": {
    "success": { "type": "boolean" },
    "proposal_status": { "type": "string", "enum": ["PENDING_HUMAN_APPROVAL", "REJECTED_BY_CIRCUIT_BREAKER"] },
    "proposal_id": { "type": ["string", "null"] },
    "task_id": { "type": ["integer", "null"] },
    "outbox_event_id": { "type": ["string", "null"] },
    "rejection_reason": { "type": ["string", "null"] },
    "message": { "type": "string" }
  },
  "required": ["success", "proposal_status", "message"]
}
```

---

### Ferramenta 3: `workflow_emit_outbox_event`
* **Descrição**: Emite um evento de domínio canônico na tabela do Transactional Outbox (`operational_events`) com garantia de atomicidade transacional e chave única de idempotência.
* **Anotações de Efeitos Colaterais**:
  * `readOnlyHint`: `false`
  * `destructiveHint`: `false`
  * `idempotentHint`: `true`
  * `openWorldHint`: `false`
* **Binding no Backend**: `backend/app/modules/workflow/service.py:WorkflowService.emit_event_in_tx`.
* **Schema de Entrada (Input JSON Schema)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "WorkflowEmitOutboxEventInput",
  "type": "object",
  "properties": {
    "company_id": { "type": "integer" },
    "event_type": { "type": "string", "description": "Tipo do evento de domínio (ex: price_proposal_created, stockout_detected)" },
    "aggregate_type": { "type": "string", "description": "Tipo do agregado de domínio (ex: product, order, import_operation)" },
    "aggregate_id": { "type": "string", "description": "Identificador único do agregado" },
    "aggregate_version": { "type": "integer", "default": 1 },
    "idempotency_key": { "type": "string", "description": "Chave única SHA-256 para evitar duplicidade de emissão" },
    "payload": { "type": "object", "description": "Payload JSON tipado do evento" }
  },
  "required": ["company_id", "event_type", "aggregate_type", "aggregate_id", "idempotency_key", "payload"]
}
```
* **Schema de Saída (Output JSON Schema)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "WorkflowEmitOutboxEventOutput",
  "type": "object",
  "properties": {
    "event_id": { "type": "string" },
    "status": { "type": "string", "enum": ["PENDING", "EXISTING_IGNORED"] },
    "occurred_at": { "type": "string", "format": "date-time" }
  },
  "required": ["event_id", "status", "occurred_at"]
}
```

---

### Ferramenta 4: `workflow_resolve_case`
* **Descrição**: Finaliza um incidente operacional ativo no Pareto ERP (`OperationalCase`). Exige estritamente o fornecimento de uma evidência factual auditável (`len(resolution_evidence) >= 5`), rejeitando qualquer tentativa de encerramento por simples confirmação de leitura.
* **Anotações de Efeitos Colaterais**:
  * `readOnlyHint`: `false`
  * `destructiveHint`: `false`
  * `idempotentHint`: `true`
  * `openWorldHint`: `false`
* **Binding no Backend**: `backend/app/modules/workflow/service.py:WorkflowService.resolve_case`.
* **Schema de Entrada (Input JSON Schema)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "WorkflowResolveCaseInput",
  "type": "object",
  "properties": {
    "company_id": { "type": "integer" },
    "case_id": { "type": "string", "description": "URN do caso operacional (ex: case:1:import_delay:op_104)" },
    "resolved_by": { "type": "string", "description": "Identificador do agente ou usuário responsável" },
    "resolution_evidence": { "type": "string", "minLength": 5, "description": "Descrição factual auditável da ação executada que solucionou a causa raiz" }
  },
  "required": ["company_id", "case_id", "resolved_by", "resolution_evidence"]
}
```
* **Schema de Saída (Output JSON Schema)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "WorkflowResolveCaseOutput",
  "type": "object",
  "properties": {
    "case_id": { "type": "string" },
    "status": { "type": "string", "enum": ["RESOLVED"] },
    "resolved_at": { "type": "string", "format": "date-time" },
    "linked_task_id": { "type": ["integer", "null"] },
    "task_state": { "type": "string", "enum": ["done", "not_linked"] }
  },
  "required": ["case_id", "status", "resolved_at"]
}
```

---

### Ferramenta 5: `inventory_simulate_availability_trajectory`
* **Descrição**: Executa a simulação temporal determinística de disponibilidade física de estoque para um SKU ao longo de um horizonte projetado, integrando saldo atual, pedidos de compra em trânsito com previsão aduaneira e taxa diária de consumo.
* **Anotações de Efeitos Colaterais**:
  * `readOnlyHint`: `true`
  * `destructiveHint`: `false`
  * `idempotentHint`: `true`
  * `openWorldHint`: `false`
* **Binding no Backend**: `backend/app/modules/inventory/availability/engine.py:project_availability`.
* **Schema de Entrada (Input JSON Schema)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "InventorySimulateAvailabilityInput",
  "type": "object",
  "properties": {
    "sku": { "type": "string" },
    "horizon_weeks": { "type": "integer", "default": 12, "minimum": 1, "maximum": 52 },
    "target_service_level": { "type": "number", "default": 0.95, "minimum": 0.50, "maximum": 0.99 }
  },
  "required": ["sku"]
}
```
* **Schema de Saída (Output JSON Schema)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "InventorySimulateAvailabilityOutput",
  "type": "object",
  "properties": {
    "sku": { "type": "string" },
    "stockout_projected": { "type": "boolean" },
    "first_stockout_date": { "type": ["string", "null"], "format": "date" },
    "minimum_projected_stock": { "type": "number" },
    "deficit_periods": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "period_date": { "type": "string", "format": "date" },
          "projected_deficit_units": { "type": "number" }
        },
        "required": ["period_date", "projected_deficit_units"]
      }
    }
  },
  "required": ["sku", "stockout_projected", "deficit_periods"]
}
```

---

### Ferramenta 6: `inventory_generate_container_packing_list`
* **Descrição**: Compila deterministicamente via `openpyxl` uma planilha Excel formatada de Packing List de importação, calculando cubagem por caixa, total de CBM por item, peso líquido/bruto e ocupação volumétrica percentual do contêiner marítimo (40HC/20Dry).
* **Anotações de Efeitos Colaterais**:
  * `readOnlyHint`: `false`
  * `destructiveHint`: `false`
  * `idempotentHint`: `true`
  * `openWorldHint`: `false`
* **Binding no Backend**: `backend/app/modules/reports/xlsx_service.py:generate_packing_list_xlsx` e `backend/app/modules/purchase/math_logic.py`.
* **Schema de Entrada (Input JSON Schema)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "InventoryGeneratePackingListInput",
  "type": "object",
  "properties": {
    "operation_id": { "type": "integer", "description": "ID do processo de importação" },
    "target_container_type": { "type": "string", "enum": ["40_hc", "20_dry", "40_dry"], "default": "40_hc" }
  },
  "required": ["operation_id"]
}
```
* **Schema de Saída (Output JSON Schema)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "InventoryGeneratePackingListOutput",
  "type": "object",
  "properties": {
    "operation_id": { "type": "integer" },
    "filename": { "type": "string" },
    "file_download_uri": { "type": "string" },
    "total_cartons": { "type": "integer" },
    "total_cbm": { "type": "number" },
    "occupancy_rate_pct": { "type": "number" },
    "total_gross_weight_kg": { "type": "number" }
  },
  "required": ["operation_id", "filename", "file_download_uri", "total_cbm", "occupancy_rate_pct"]
}
```

---

### Ferramenta 7: `finance_reconcile_marketplace_statement`
* **Descrição**: Ingere e processa deterministicamente planilhas de extrato de liquidação de marketplace (Mercado Livre, Shopee, Amazon), aplicando normalização de cabeçalhos, tratamento de moedas em string brasileira e cruzamento com as vendas registradas no ERP, apontando divergências de taxas e comissões.
* **Anotações de Efeitos Colaterais**:
  * `readOnlyHint`: `false`
  * `destructiveHint`: `false`
  * `idempotentHint`: `true`
  * `openWorldHint`: `false`
* **Binding no Backend**: `backend/app/modules/finance/marketplace/services.py:MarketplaceSalesService.process_upload` e `processors/base.py`.
* **Schema de Entrada (Input JSON Schema)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "FinanceReconcileMarketplaceStatementInput",
  "type": "object",
  "properties": {
    "marketplace": { "type": "string", "enum": ["mercado_livre", "shopee", "amazon", "magalu", "olist"] },
    "file_base64": { "type": "string", "description": "Conteúdo da planilha codificado em Base64" },
    "filename": { "type": "string" }
  },
  "required": ["marketplace", "file_base64", "filename"]
}
```
* **Schema de Saída (Output JSON Schema)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "FinanceReconcileMarketplaceStatementOutput",
  "type": "object",
  "properties": {
    "marketplace": { "type": "string" },
    "total_rows_parsed": { "type": "integer" },
    "total_gross_revenue_brl": { "type": "number" },
    "total_commissions_brl": { "type": "number" },
    "total_shipping_fees_brl": { "type": "number" },
    "net_settlement_brl": { "type": "number" },
    "unmatched_orders_count": { "type": "integer" },
    "divergent_orders": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "order_id": { "type": "string" },
          "erp_expected_commission": { "type": "number" },
          "settlement_charged_commission": { "type": "number" },
          "difference_brl": { "type": "number" }
        },
        "required": ["order_id", "difference_brl"]
      }
    }
  },
  "required": ["marketplace", "total_rows_parsed", "total_gross_revenue_brl", "net_settlement_brl", "unmatched_orders_count"]
}
```

---

### Ferramenta 8: `finance_simulate_landed_cost`
* **Descrição**: Simula a cascata completa de custos de nacionalização (*Landed Cost*) de uma importação marítima: FOB, Frete Internacional (rateado por CBM), Seguro, Impostos Federais (II, IPI, PIS, COFINS, Taxa Siscomex), ICMS com benefícios estaduais, THC e despesas aduaneiras, apurando o custo final unitário por item.
* **Anotações de Efeitos Colaterais**:
  * `readOnlyHint`: `true`
  * `destructiveHint`: `false`
  * `idempotentHint`: `true`
  * `openWorldHint`: `false`
* **Binding no Backend**: `backend/app/modules/purchase/math_logic.py:calculate_operation_math`.
* **Schema de Entrada (Input JSON Schema)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "FinanceSimulateLandedCostInput",
  "type": "object",
  "properties": {
    "operation_id": { "type": "integer" },
    "simulated_usd_brl_rate": { "type": "number", "description": "Taxa de câmbio USD/BRL simulada para estresse" },
    "simulated_ocean_freight_usd": { "type": "number", "description": "Cotação do frete internacional do contêiner em USD" }
  },
  "required": ["operation_id"]
}
```
* **Schema de Saída (Output JSON Schema)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "FinanceSimulateLandedCostOutput",
  "type": "object",
  "properties": {
    "operation_id": { "type": "integer" },
    "total_fob_usd": { "type": "number" },
    "total_cif_brl": { "type": "number" },
    "total_taxes_brl": { "type": "number" },
    "total_landed_cost_brl": { "type": "number" },
    "items_breakdown": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "sku": { "type": "string" },
          "unit_fob_usd": { "type": "number" },
          "unit_cbm": { "type": "number" },
          "allocated_freight_brl": { "type": "number" },
          "allocated_taxes_brl": { "type": "number" },
          "unit_final_landed_cost_brl": { "type": "number" }
        },
        "required": ["sku", "unit_final_landed_cost_brl"]
      }
    }
  },
  "required": ["operation_id", "total_cif_brl", "total_landed_cost_brl", "items_breakdown"]
}
```

---

### Ferramenta 9: `finance_submit_dre_period_review`
* **Descrição**: Transiciona o fechamento formal de um mês de DRE de `draft` para `in_review`, congelando o snapshot de receitas, custos e despesas e submetendo à diretoria financeira para aprovação final.
* **Anotações de Efeitos Colaterais**:
  * `readOnlyHint`: `false`
  * `destructiveHint`: `false`
  * `idempotentHint`: `true`
  * `openWorldHint`: `false`
* **Binding no Backend**: `backend/app/modules/finance/router.py:submit_dre_for_review` e `models.py:DREPeriodClosing`.
* **Schema de Entrada (Input JSON Schema)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "FinanceSubmitDREReviewInput",
  "type": "object",
  "properties": {
    "year": { "type": "integer" },
    "month": { "type": "integer", "minimum": 1, "maximum": 12 },
    "executive_notes": { "type": "string" }
  },
  "required": ["year", "month"]
}
```
* **Schema de Saída (Output JSON Schema)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "FinanceSubmitDREReviewOutput",
  "type": "object",
  "properties": {
    "closing_id": { "type": "integer" },
    "year": { "type": "integer" },
    "month": { "type": "integer" },
    "new_status": { "type": "string", "enum": ["in_review"] },
    "submitted_at": { "type": "string", "format": "date-time" }
  },
  "required": ["closing_id", "new_status", "submitted_at"]
}
```

---

### Ferramenta 10: `forecasting_run_demand_prediction`
* **Descrição**: Aciona o motor estatístico/fundacional de previsão de demanda para um produto, parametrizando modelo (`timesfm_2_5`, `ets`, `croston_sba`, `ridge_arx`), granularidade temporal e horizonte de cálculo, persistindo os pontos e quantis resultantes no banco de dados.
* **Anotações de Efeitos Colaterais**:
  * `readOnlyHint`: `false`
  * `destructiveHint`: `false`
  * `idempotentHint`: `true`
  * `openWorldHint`: `false`
* **Binding no Backend**: `backend/app/modules/forecasting/service.py:ForecastingService.run_forecast` e `engine.py`.
* **Schema de Entrada (Input JSON Schema)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "ForecastingRunDemandPredictionInput",
  "type": "object",
  "properties": {
    "sku": { "type": "string" },
    "provider": { "type": "string", "enum": ["timesfm_2_5", "ets", "croston_sba", "ridge_arx", "seasonal_naive"], "default": "timesfm_2_5" },
    "horizon_periods": { "type": "integer", "default": 12 },
    "frequency": { "type": "string", "enum": ["D", "W", "M"], "default": "W" }
  },
  "required": ["sku"]
}
```
* **Schema de Saída (Output JSON Schema)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "ForecastingRunDemandPredictionOutput",
  "type": "object",
  "properties": {
    "run_id": { "type": "string" },
    "sku": { "type": "string" },
    "points_generated_count": { "type": "integer" },
    "execution_time_seconds": { "type": "number" },
    "wape_backtest_error": { "type": ["number", "null"] }
  },
  "required": ["run_id", "sku", "points_generated_count", "execution_time_seconds"]
}
```

---

### Ferramenta 11: `forecasting_calculate_replenishment_order`
* **Descrição**: Converte deterministicamente as projeções de quantis de vendas de um SKU em sugestão de pedido de compras ideal, ponderando o nível de serviço derivado da matriz ABC/XYZ, lead time de fornecimento internacional, restrição de lote mínimo (MOQ) e caixas master fechadas.
* **Anotações de Efeitos Colaterais**:
  * `readOnlyHint`: `true`
  * `destructiveHint`: `false`
  * `idempotentHint`: `true`
  * `openWorldHint`: `false`
* **Binding no Backend**: `backend/app/modules/forecasting/decision_engine.py:InventoryPolicy.recommend_order`.
* **Schema de Entrada (Input JSON Schema)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "ForecastingCalculateReplenishmentInput",
  "type": "object",
  "properties": {
    "sku": { "type": "string" },
    "lead_time_weeks": { "type": "integer" },
    "supplier_moq": { "type": "integer", "default": 100 },
    "master_box_units": { "type": "integer", "default": 10 }
  },
  "required": ["sku", "lead_time_weeks"]
}
```
* **Schema de Saída (Output JSON Schema)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "ForecastingCalculateReplenishmentOutput",
  "type": "object",
  "properties": {
    "sku": { "type": "string" },
    "recommended_units": { "type": "integer" },
    "master_boxes_count": { "type": "integer" },
    "safety_stock_units": { "type": "number" },
    "estimated_cost_brl": { "type": "number" },
    "stockout_risk_if_not_ordered": { "type": "boolean" }
  },
  "required": ["sku", "recommended_units", "master_boxes_count", "safety_stock_units", "estimated_cost_brl"]
}
```

---

### Ferramenta 12: `rma_create_warranty_ticket`
* **Descrição**: Registra a abertura de um chamado de garantia técnica de pós-venda no módulo RMA, atribuindo laudo pericial inicial, técnico responsável e vinculando o chamado ao histórico do cliente e pedido.
* **Anotações de Efeitos Colaterais**:
  * `readOnlyHint`: `false`
  * `destructiveHint`: `false`
  * `idempotentHint`: `false`
  * `openWorldHint`: `false`
* **Binding no Backend**: `backend/app/modules/rma/router.py:create_ticket`.
* **Schema de Entrada (Input JSON Schema)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "RmaCreateWarrantyTicketInput",
  "type": "object",
  "properties": {
    "product_sku": { "type": "string" },
    "product_name": { "type": "string" },
    "quantity": { "type": "integer", "default": 1 },
    "order_id": { "type": "string" },
    "customer_info": { "type": "string" },
    "status": { "type": "string", "enum": ["estoque", "bancada", "aguardando_envio"], "default": "bancada" },
    "notes": { "type": "string" }
  },
  "required": ["product_sku", "product_name"]
}
```
* **Schema de Saída (Output JSON Schema)**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "RmaCreateWarrantyTicketOutput",
  "type": "object",
  "properties": {
    "ticket_id": { "type": "integer" },
    "status": { "type": "string" },
    "created_at": { "type": "string", "format": "date-time" },
    "message": { "type": "string" }
  },
  "required": ["ticket_id", "status", "created_at"]
}
```

---

## 5. Catálogo Estruturado de Prompts Padronizados (MCP Prompts)

Os prompts MCP atuam como gabaritos analíticos parametrizados que padronizam a atuação das LLMs nas rotinas recorrentes de governança, auditoria e redação técnica.

---

### Prompt 1: `financial_pricing_audit`
* **Descrição**: Conduz uma auditoria rigorosa sobre uma sugestão de precificação, confrontando a elasticidade de demanda, margem de contribuição simulada e salvaguardas de estoque contra regras estritas de não-alucinação aritmética.
* **Parâmetros**: `sku`, `current_price`, `proposed_price`, `channel`
* **Template Padronizado**:
```markdown
Você é o Auditor Financeiro de Precificação do Pareto ERP.
Sua missão é emitir um parecer analítico e qualitativo sobre a alteração de preço do produto SKU: {{sku}} no canal {{channel}}.

DADOS ECONÔMICOS DETERMINÍSTICOS CARREGADOS PELO MCP:
- Preço Atual Praticado: R$ {{current_price}}
- Preço Proposto para Avaliação: R$ {{proposed_price}}
- Custo Unitário de Reposição (CMV/CIF): R$ {{unit_cost}}
- Margem de Contribuição Simulada: {{simulated_margin_percent}}%
- Lucro Líquido Unitário: R$ {{simulated_net_profit}}
- Elasticidade-Preço Histórica: {{elasticity_interpretation}} (Coeficiente r: {{elasticity_correlation}})
- Status de Suprimentos: {{supply_gap_status}} (Dias de Cobertura: {{coverage_days}})
- Enquadramento BCG: {{bcg_quadrant}}

DIRETRIZES DE AUDITORIA E RESTRIÇÃO ZERO-MATH:
1. RESTRIÇÃO ARITMÉTICA ZERO: Não recalcule comissões, margens ou impostos utilizando raciocínio mental. Confie e cite estritamente os valores apurados pela ferramenta `simulate_price_impact`.
2. VERIFICAÇÃO DE SALVAGUARDAS EMPRESARIAIS:
   - Margem Mínima: A margem líquida simulada é maior ou igual a 15,0%? Se for inferior, a proposta DEVE ser rejeitada.
   - Banda de Volatilidade: A variação de preço entre o valor atual e o proposto excede +/- 15,0%? Variações bruscas devem ser rejeitadas para evitar desbalanceamento no algoritmo do marketplace.
   - Gap de Suprimentos: Se o produto estiver sob risco de ruptura iminente (`supply_gap_status = ATIVO`), é expressamente PROIBIDO conceder reduções de preço que acelerem o esgotamento do estoque.
3. PARECER CONCLUSIVO ESTRUTURADO:
   - Forneça uma avaliação concisa do impacto comercial (estimativa de volume x rentabilidade).
   - Conclua com recomendação formal: `RECOMENDADO_PARA_APROVACAO_HUMANA` ou `REJEITADO_POR_INCONSISTENCIA`.
```

---

### Prompt 2: `operational_case_triage`
* **Descrição**: Guia a análise de um incidente operacional detectado pelo outbox (`OperationalCase`), diagnosticando a causa raiz, avaliando SKUs afetados e redigindo um plano de mitigação com evidências verificáveis.
* **Parâmetros**: `case_id`, `category`, `severity`
* **Template Padronizado**:
```markdown
Você é o Especialista de Triagem Operacional do Pareto ERP.
Analise o incidente operacional formalizado sob o URN: {{case_id}}.

CONTEXTO DO INCIDENTE:
- Categoria: {{category}}
- Severidade: {{severity}}
- Descrição da Anomalia: {{case_description}}
- Entidades Afetadas: {{affected_entities}}
- Registro de Invalidação de Decisões: {{decision_invalidations}}

INSTRUÇÕES DE TRABALHO:
1. Isole a causa raiz primária entre falha de fornecedor (atraso de navio), descolamento de demanda (pico repentino de vendas) ou falha logística 3PL.
2. Identifique os impactos cruzados:
   - Verifique se as campanhas de publicidade (ADS) para os SKUs afetados devem ser pausadas imediatamente para estancar queima de capital.
   - Verifique se as previsões de reposição ativas foram invalidadas pelo `DecisionInvalidator`.
3. Elabore um plano de contingência operacional objetivo com 3 etapas claras.
4. Formule o critério documental de resolução: Lembre-se de que nenhum caso pode ser encerrado sem evidência factual comprovável (`len >= 5`).
```

---

### Prompt 3: `finance_dre_variance_investigation`
* **Descrição**: Conduz a investigação contábil de variações na DRE entre períodos fiscais, apontando os vetores de perda ou ganho de EBITDA entre custos de produto, comissões de marketplace ou despesas fixas.
* **Parâmetros**: `year`, `month`, `comparison_month`
* **Template Padronizado**:
```markdown
Você é o Perito de Controladoria Financeira do Pareto ERP.
Examine a Demonstração do Resultado do Exercício (DRE) da competência {{month}}/{{year}} em comparação direta com {{comparison_month}}.

DADOS CONSOLIDADOS DA DRE (CARREGADOS DO RECURSO `pareto://finance/dre/monthly-statement`):
- Faturamento Líquido: R$ {{net_revenue}} (Variação: {{net_revenue_delta_pct}}%)
- CPV / CMV: R$ {{cogs}} (Variação: {{cogs_delta_pct}}%)
- Despesas Variáveis com Marketplaces: R$ {{variable_expenses}} (Comissões: R$ {{commissions}}, Fretes: R$ {{shipping}})
- Margem de Contribuição: R$ {{contribution_margin}} ({{contribution_margin_pct}}%)
- Despesas Fixas: R$ {{fixed_expenses}}
- EBITDA: R$ {{ebitda}} ({{ebitda_margin_pct}}%)

OBJETIVO DA ANÁLISE:
1. Decompor detalhadamente a variação percentual do EBITDA.
2. Isolar o impacto da política de fretes de marketplaces: houve aumento abusivo de taxas fixas ou subsídios de frete?
3. Analisar se a margem bruta encolheu por pressão de custos de nacionalização de importações (dólar/frete marítimo) ou por descontos comerciais excessivos.
4. Redigir uma nota executiva de fechamento contábil para o Diretor Financeiro (CFO).
```

---

### Prompt 4: `forecasting_s_and_op_audit_briefing`
* **Descrição**: Prepara o briefing executivo para a reunião de Planejamento Integrado de Vendas e Operações (S&OP), confrontando projeções de vendas, níveis de estoque e restrições de compras internacionais.
* **Parâmetros**: `horizon_weeks`, `category_focus`
* **Template Padronizado**:
```markdown
Você é o Coordenador de Planejamento de Demanda e S&OP do Pareto ERP.
Prepare o dossiê analítico para a reunião de compras e suprimentos para o horizonte de {{horizon_weeks}} semanas.

DADOS DE ENTRADA CONSOLIDADOS:
- Produtos Classe A com Risco de Ruptura: {{stockout_risk_skus}}
- Ocupação Média dos Próximos Contêineres: {{container_occupancies}}
- Alertas de Excesso de Capital em Estoque Morto (Classe C/Z): {{dead_stock_alerts}}

CHECKLIST DE APRESENTAÇÃO EXECUTIVA:
1. Liste os 3 principais SKUs críticos cuja ruptura de estoque ocorrerá antes da chegada da próxima remessa de importação.
2. Recomende ajustes de lote econômico para SKUs com capacidade volumétrica ociosa em contêineres marítimos.
3. Sugira campanhas promocionais de liquidação para os produtos com estoque envelhecido (> 180 dias de giro).
```

---

### Prompt 5: `rma_supplier_quality_claim_letter`
* **Descrição**: Sintetiza métricas de laudos técnicos de assistência técnica e devoluções para minutar uma notificação formal de garantia de qualidade para fornecedores e indústrias internacionais.
* **Parâmetros**: `supplier_name`, `product_sku`, `import_batch_id`
* **Template Padronizado**:
```markdown
Você é o Gerente de Garantia da Qualidade e Relações com Fornecedores do Pareto ERP.
Redija uma Notificação Formal de Reivindicação de Garantia (*Warranty Claim Notification*) direcionada ao fornecedor: {{supplier_name}}.

BASE FACTUAL DE AUDITORIA:
- Produto SKU: {{product_sku}}
- Processo de Origem / Batch: {{import_batch_id}}
- Unidades Faturadas: {{total_sold_units}}
- Chamados de RMA Abertos por Vício Técnico: {{rma_tickets_count}}
- Unidades Condenadas à Sucata / Laudo Pericial: {{scrap_units_count}}
- Taxa Apurada de Avaria Técnica: {{defect_rate_pct}}% (Limite Contratual Tolerado: 2.0%)
- Principais Falhas Constatadas em Bancada: {{technical_failure_symptoms}}
- Prejuízo Financeiro Líquido Estimado: US$ {{total_claim_amount_usd}}

REQUISITOS DA CARTA:
1. Tom formal, técnico, diplomático e incontestável em conformidade com as práticas de comércio internacional.
2. Citar expressamente os números de lote e o descolamento da taxa real de falhas perante a tolerância contratual.
3. Reivindicar formally uma das seguintes reparações: emissão de *Credit Note* financeira para a próxima fatura comercial ou envio imediato de peças de reposição adicionais sem ônus.
```

---

### Prompt 6: `import_container_utilization_review`
* **Descrição**: Avalia o aproveitamento cúbico e a eficiência de frete de um contêiner marítimo em processo de consolidação de pedidos de importação.
* **Parâmetros**: `operation_id`
* **Template Padronizado**:
```markdown
Você é o Especialista de Logística Internacional e COMEX do Pareto ERP.
Analise a consolidação de cubagem (CBM) da Operação de Importação ID: {{operation_id}}.

DADOS DE VOLUMETRIA:
- Tipo de Contêiner: {{container_type}} (Capacidade Nominal: {{nominal_cbm}} m³)
- Cubagem Total Ocupada pelos Itens: {{occupied_cbm}} m³
- Taxa de Ocupação Volumétrica: {{occupancy_rate_pct}}%
- Frete Internacional Declarado: US$ {{ocean_freight_usd}}

DIRETRIZES DE OTIMIZAÇÃO:
1. Se a taxa de ocupação estiver abaixo de 85%, identifique quais produtos Classe AX/BX possuem giro acelerado e podem ter suas caixas master expandidas para atingir ocupação próxima a 95%.
2. Avalie o custo do metro cúbico transportado (US$ / m³): demonstrar como o frete unitário dos produtos encolhe à medida que o contêiner se aproxima do limite de 68 m³ em contêineres 40HC.
```

---

## 6. Matriz de Governança, RBAC e Segurança de Agentes

Para proteger a integridade corporativa, cada ferramenta e recurso MCP é associado às capacidades do catálogo `AccessCapability` do Pareto (`backend/app/modules/organization/capabilities.py`), definindo a autonomia de execução.

| Recurso / Ferramenta MCP | Capacidade Exigida (`AccessCapability`) | Nível de Autonomia | Requer Chancela Humana (HITL)? | Risco Operacional |
| :--- | :--- | :--- | :--- | :--- |
| `pareto://inventory/*` | `inventory.view` | Autônomo | Não | Baixo (Leitura) |
| `pareto://sales/*` | `sales.view` | Autônomo | Não | Baixo (Leitura) |
| `pareto://finance/*` | `finance.view` | Autônomo | Não | Baixo (Leitura) |
| `pareto://workflow/*` | `workflow.view` | Autônomo | Não | Baixo (Leitura) |
| `simulate_price_impact` | `sales.view` | Autônomo | Não | Baixo (Simulação) |
| `submit_price_proposal_for_approval` | `pricing.propose` | Autônomo (Criação de Proposta) | **Sim (Aprovação no ERP)** | **Alto (Financeiro)** |
| `workflow_emit_outbox_event` | `workflow.emit` | Autônomo | Não | Médio (Evento Interno) |
| `workflow_resolve_case` | `workflow.resolve` | Autônomo (com evidência) | Não | Médio (Operacional) |
| `inventory_simulate_availability` | `inventory.view` | Autônomo | Não | Baixo (Simulação) |
| `inventory_generate_packing_list` | `inventory.export` | Autônomo | Não | Baixo (Exportação) |
| `finance_reconcile_statement` | `finance.reconcile` | Autônomo | Não | Médio (Conciliação) |
| `finance_simulate_landed_cost` | `finance.view` | Autônomo | Não | Baixo (Simulação) |
| `finance_submit_dre_period_review`| `finance.close_period` | Autônomo (Submissão) | **Sim (Aprovação Diretoria)** | **Alto (Contábil)** |
| `forecasting_run_prediction` | `ai.execute_analysis` | Autônomo | Não | Médio (CPU/Custo) |
| `forecasting_calculate_order` | `procurement.simulate` | Autônomo | Não | Baixo (Cálculo) |
| `rma_create_warranty_ticket` | `rma.create` | Autônomo | Não | Baixo (Cadastro) |

---

## 7. Verificação Independente e Reprodutibilidade

Para auditar e verificar de forma independente todas as dependências, modelos, regras de domínio e cálculos abordados neste diagnóstico:

### 7.1 Execução da Suíte de Testes Automatizados
```bash
# 1. Executar testes de integração do Transactional Outbox, casos operacionais e lease-lock
backend/.venv/Scripts/pytest.exe backend/tests/test_workflow_cases_and_events.py -v

# 2. Executar testes de cenários de integração L1 e independência determinística do núcleo
backend/.venv/Scripts/pytest.exe backend/tests/test_l1_integration_scenarios.py -k "deterministic_core or guidance" -v

# 3. Executar validação de governança, copilots e integridade de prompts
backend/.venv/Scripts/pytest.exe backend/tests/test_focus_copilot.py -v
```

### 7.2 Arquivos-Chave no Repositório para Inspeção Visual
* **Transactional Outbox e Casos**: `backend/app/modules/workflow/models.py:19-80` e `service.py:44-165`.
* **Motor de Margem e Solver de Preço**: `backend/app/modules/sales/margin_engine.py:212-325`.
* **Cálculo Dinâmico ABC/XYZ**: `backend/app/modules/inventory/abc_xyz_service.py:12-173`.
* **Cubagem de Contêineres (CBM)**: `backend/app/modules/purchase/math_logic.py:216-368` e `models.py:178-300`.
* **Processadores de Extratos**: `backend/app/modules/finance/marketplace/processors/base.py` e `mercado_livre.py`.
* **Geração de Planilhas openpyxl**: `backend/app/modules/reports/xlsx_service.py:1-100` e `1392-1450`.
* **Auditoria e Sanitização**: `backend/app/modules/audit/models.py:17-50` e `sanitizer.py:17-73`.
