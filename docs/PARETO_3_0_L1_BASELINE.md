# Pareto 3.0 — Baseline de Arquitetura, Mapa de Caminhos Ativos e Contratos Técnicos (L1-00)

> **Documento Oficial de Engenharia — Reforma Pareto 3.0**  
> Subordinado ao [Centro de Operações](../PARETO_3_0_CENTRO_DE_OPERACOES.md) e ao [Plano da Primeira Leva](PARETO_3_0_LEVA_01.md).  
> **Pacote:** L1-00 — Baseline, contratos e plano técnico fechado  
> **Data de Revisão:** 07/09/2026 | Fuso: `America/Sao_Paulo`  
> **Agente:** Agente de Diagnóstico e Arquitetura  
> **Revisão de Base:** `4db068e` (main)  
> **Referência da Devolução:** Parecer de Retrabalho LOG-008 em [PARETO_3_0_L1_00_AVALIACAO.md](PARETO_3_0_L1_00_AVALIACAO.md)  
> **Estado:** ENTREGUE PARA REAVALIAÇÃO DA COORDENAÇÃO (RETRABALHO DOCUMENTAL)  

---

## 1. Identificação, Propósito e Limites do Pacote

### 1.1. Contexto e Mandato de Governança
Conforme estabelecido em `AGENTS.md` e na Seção 7 de `docs/PARETO_3_0_LEVA_01.md`, o assistente principal coordena, delega e avalia, enquanto agentes implementadores atuam em escopo estritamente delimitado.  
O pacote **L1-00** tem caráter puramente investigativo, diagnóstico e arquitetural. Este documento estabelece o **marco zero verificável** do Pareto 3.0, transformando achados estáticos em constatações comprovadas linha a linha no código-fonte, especificando os **8 contratos semânticos fundamentais** da Leva 1 e delimitando as decisões bloqueantes que precedem as implementações de L1-01 a L1-07.

### 1.2. Regras de Conduta e Limitações Rigorosas
- **Código de aplicação inalterado:** Nenhuma linha de backend, frontend ou migrations foi ou será alterada neste pacote.
- **Centro de operações preservado:** O arquivo `PARETO_3_0_CENTRO_DE_OPERACOES.md` permanece sob redação exclusiva do coordenador; este pacote entrega relatório formal para consolidação.
- **Sem falsas certezas e sem parâmetros inventados:** Ausência de dados em produção, falta de integração externa ou políticas comerciais não homologadas são tratadas formalmente como estados desconhecidos, pendentes ou indisponíveis, com abstenção explícita de recomendação, nunca como zero ou normalidade presumida.
- **Estado de Governança:** O documento permanece em estado `ENTREGUE PARA REAVALIAÇÃO DA COORDENAÇÃO`. Nenhuma esteira ou pacote subsequente é declarado liberado ou concluído neste texto sem o aceite formal do coordenador.

---

## 2. Matriz de Resposta ao Retrabalho (R01 a R07)

A tabela abaixo correlaciona as determinações da avaliação formal (`docs/PARETO_3_0_L1_00_AVALIACAO.md`) com as correções implementadas nesta versão:

| ID | Determinação do Retrabalho | Correção Implementada no Baseline | Seção / Evidência no Documento | Pendência Residual / Decisão Externa |
|---|---|---|---|---|
| **R01** | Separar propostas de políticas aprovadas; remover números fixados (expiração 7d, preço 5%-10%, validade 24h-48h, D+2, aduana +10d, ACOS 8%, TACOS 4.5%, margem 13%, maturação 3d); manter empresa piloto em aberto em Q04. | Removidos todos os parâmetros operacionais fixos. Contratos agora modelam políticas como parâmetros configuráveis opcionais (`null`), associados a fonte, versão e dono. Definido comportamento de abstenção determinística (`ABSTAIN_PENDING_POLICY`) enquanto pendentes. Q04 mantém a empresa do piloto estritamente aberta, estabelecendo critérios de elegibilidade em vez de presunção de catálogo completo. | Seções 4, 5.6 e 7. | Depende de homologação comercial das políticas pelo patrocinador (Matheus) em Q01, Q02 e Q04. |
| **R02** | Representabilidade de ausência e precisão temporal nos 8 contratos; separar físico, reservado, bloqueado e vendável; diferenciar previsto vs realizado; ordem de fluxos; convenção intra-período; recebimento histórico desconhecido não pode virar zero; SKU canônico e colisões; incluir os 7 exemplos documentais. | Unidades, fontes e transformações especificadas para cada quantidade. Contratos diferenciam `AVAILABLE`, `PARTIAL`, `EMPTY_VALID`, `MISSING` e `SOURCE_UNAVAILABLE`. Convenção intra-período formalizada. Mapeamento de SKU canônico e colisões documentado. Adicionada subseção com os 7 exemplos documentais completos. | Seções 3.2, 5.1 a 5.8 e 5.9 (Exemplos). | Homologação de regras de negócio para convenção de quebra diária de demanda semanal. |
| **R03** | Corrigir contrato consultivo de reembolso e fonte real em `marketplace_sales_uploads`; comprovar que models/services não persistem campos brutos; matriz campo → fonte persistida; separar dimensões; não prescrever competência contábil nem escrita em estoque/DRE; não inferir perda financeira total sem conciliação. | Inspecionados `models.py:11-65` e `services.py:288-327` de marketplace. Comprovado que campos brutos são descartados na ingestão. Apresentada matriz campo → fonte real. Contrato reestruturado em 4 dimensões segregadas (solicitação, movimento financeiro, retorno físico e recuperação) com suporte a `UNKNOWN`. Removidas prescrições contábeis e mutações em estoque/DRE. | Seções 3.1 e 5.5. | Decisão Q03 sobre preservação de colunas em novas ingestões e conciliação com extrato bancário. |
| **R04** | Reconciliar hardening e forecast; corrigir numeração dos Gates (Gate 2 = estoque/compras, Gate 3 = backtesting, Gate 4 = providers); tratar os 20 SKUs do benchmark como dados históricos reais de uma empresa com demanda latente estimada; provider indisponível sem quantis sintéticos e compatibilidade com schema. | Numeração de Gates corrigida conforme `FORECASTING_ENGINE_HARDENING_PLAN.md`. Esclarecida a natureza dos 20 SKUs (dados reais da AnimoShop com censura estimada). Contrato explicita provider indisponível e suporte a quantis nulos, documentando o erro controlado `ForecastProviderUnavailable` como alternativa à multiplicação sintética. | Seções 3.3 e 5.4. | Execução de benchmark reprodutível e qualificação GF sob dados reais autorizados. |
| **R05** | Completar rastreabilidade e invalidação; versão do snapshot em `ReadingContext`; fingerprint de decisão com todas as dependências; caso com causa ligada a múltiplos itens; demonstrar idempotência contra repetição e proteção contra sobrescrita de causas distintas. | `ReadingContext` agora inclui `snapshot_version` propagado. Fingerprint de decisão cobre estoque, compras, política, forecast, reembolso e métricas. Caso operacional modela `cause_id` vinculando array de itens afetados (`affected_entities`). Demonstração conceitual de idempotência e isolamento entre causas distintas. | Seções 5.1, 5.6, 5.7 e 6.2. | Nenhuma pendência técnica no contrato; implementação em L1-05. |
| **R06** | Especificar recuperação e isolamento sem ampliar L1-05; limitar ao evento de disponibilidade e efeitos previstos; claims/lease no worker, deduplicação atômica, descarte de versão obsoleta; mapear sessão/tenant e autorização com fontes reais. | Evento persistente enriquecido com `aggregate_version` e `causality`. Worker especificado com transições de claim com timeout/lease, retomada de jobs órfãos e rejeição de eventos com versão defasada. Mapeamento de autorização para leitor, mutação e worker assíncrono (injeção explícita de tenant). Escopo estritamente delimitado à disponibilidade. | Seção 6. | Homologação da infraestrutura de polling no PostgreSQL em Q07. |
| **R07** | Entregar mapa utilizável e corrigir estados de governança; manter documento como entregue para revisão; matriz compacta do exemplo da leva (dado, fonte, dono, cálculo, consumidor, ausência, pacote, dependência Q). | Cabeçalho e conclusões ajustados para `ENTREGUE PARA REAVALIAÇÃO`. Inserida matriz compacta completa mapeando o exemplo de demonstração ponta a ponta da Seção 1 de `docs/PARETO_3_0_LEVA_01.md`. | Seções 1.2, 4 e 8. | Avaliação e deliberação formal pelo coordenador. |

---

## 3. Diagnóstico dos Caminhos Ativos e Comprovação de Fatos (Código Real)

Esta seção consolida a inspeção minuciosa dos arquivos-fonte do projeto, confrontando os achados estáticos com a realidade comprovada linha a linha no código.

### 3.1. Reembolsos, Marketplace e Efeito na DRE

#### Achado F14 — Ausência de Rota do Módulo Refunds vs. Registro no Banco e DRE
- **No arquivo `backend/app/main.py` (linhas 190 a 258):**  
  O roteador de reembolsos (`from app.modules.refunds.router import router as refunds_router`) **não é importado nem montado** em `app.include_router`. O módulo de refunds não possui ponto de entrada HTTP exposto na API v1.
- **No arquivo `backend/app/core/database.py` (linha 189) e `backend/alembic/env.py` (linha 30):**  
  Na função `register_sqlmodel_metadata()`, há a importação explícita:  
  `import app.modules.refunds.models  # noqa: F401`  
  Portanto, a tabela `refunds` é registrada nos metadados do SQLAlchemy/SQLModel e criada na inicialização do banco (`init_db`).
- **No arquivo `backend/app/modules/finance/dre_service.py` (linhas 334 a 344):**  
  A DRE consome ativamente a tabela `refunds`:
  ```python
  if await DREService._table_exists(session, "refunds"):
      ref_stmt = select(func.coalesce(func.sum(Refund.amount), 0.0)).where(
          Refund.company_id == company_id,
          Refund.status == "APPROVED",
          Refund.request_date >= first_day,
          Refund.request_date <= last_day,
      )
      devolucoes = float((await session.execute(ref_stmt)).scalar())
  else:
      devolucoes = 0.0
  ```
- **Achado F13 — Semântica Frágil e Competência Incorreta:**  
  1. A DRE filtra por `request_date` (data em que o cliente solicitou o reembolso), e não pela data de aprovação, liquidação ou desconto no repasse bancário.
  2. No modelo `backend/app/modules/refunds/models.py:19`, o valor é armazenado como `Float` primitivo (`amount = Column(Float, nullable=False)`), sem informação de moeda, taxas de intermediação retidas ou indicação de devolução de mercadoria física.
  3. No router inativo `backend/app/modules/refunds/router.py:145-152`, o endpoint de estatísticas (`/stats`) agrega volume com `func.sum(Refund.amount)` **sem filtrar status**, somando solicitações pendentes, aprovadas e rejeitadas no mesmo total financeiro.

#### Achado F15 — Ingestão Shopee e Realidade dos Dados Persistidos
- **No arquivo `CUIDADOCOMREEMBOLSO.md` (linhas 1 a 5):**  
  Orientação operacional deixada no repositório:  
  *"Usar a coluna 'Status da Devolução / Reembolso' como tratamento de reembolso."*
- **No processador `backend/app/modules/finance/marketplace/processors/shopee.py`:**  
  1. Linhas 12 a 20 (`COLUNAS_REMOVER`): A coluna `"Status da Devolução / Reembolso"` é declarada na lista de remoção e descartada em `self._remove_columns(self.COLUNAS_REMOVER)` (linha 37).
  2. Linha 60 (`colunas_numericas`): A coluna `'Reembolso Shopee'` é submetida à limpeza numérica (`_clean_numeric_col`).
  3. Linhas 85 a 93 (`_calculate_metrics`): A coluna `'Reembolso Shopee'` **nunca é utilizada** na composição das métricas (`faturamento`, `comissoes`, `frete` ou `lucro_liquido`).
- **Inspeção de Persistência Real (`models.py:11-65` e `services.py:288-327`):**  
  A inspeção em `backend/app/modules/finance/marketplace/models.py` comprova que `MarketplaceSalesRecord` armazena apenas `order_id`, `product_name`, `sku`, `faturamento`, `frete`, `comissoes`, `lucro_liquido`, `contagem_pedidos`, `dia`, `mes`, `ano`, `empresa_tag`.  
  **O arquivo bruto original não é retido no banco nem no disco**. As colunas descartadas durante o processamento do dataframe em memória estão **permanentemente ausentes** nos registros históricos já salvos.
- **Ressalva de Conciliação Financeira:**  
  A perda da coluna `"Status da Devolução / Reembolso"` e o descarte da coluna `'Reembolso Shopee'` são fatos comprovados no código. Todavia, **não se pode deduzir perda financeira líquida total** sem verificar se o campo `'Total global'` / `'Valor Total'` da planilha bruta já reflete o desconto de devolução. Essa conciliação depende da análise de arquivos brutos representativos em GR.

#### Matriz de Rastreabilidade de Campos de Reembolso:
| Campo Conceitual | Fonte Realmente Persistida no Banco | Disponibilidade / Limite Técnico |
|---|---|---|
| Identificador do Pedido | `marketplace_sales_records.order_id` / `refunds.order_id` | Disponível quando informado na planilha ou formulário. |
| SKU do Produto | `marketplace_sales_records.sku` / `refunds.sku` | Parcialmente disponível; pode ser nulo ou texto não padronizado. |
| Valor Solicitado | `refunds.amount` | Disponível na tabela `refunds` (Float); **inexistente** em `marketplace_sales_records`. |
| Status de Devolução / Reembolso | **Nenhuma** | **Ausente**: descartado por `shopee.py:13, 37` antes de persistir no banco. |
| Reembolso Shopee (Valor Retido) | **Nenhuma** | **Ausente**: limpo no dataframe mas descartado em `services.py:311-327`. |
| Data da Solicitação | `refunds.request_date` | Disponível em `refunds` (default `utcnow`); ausente em `marketplace_sales_records`. |
| Data do Desconto no Repasse | **Nenhuma** | **Ausente**: `marketplace_sales_records` grava apenas dia/mês/ano da venda. |
| Retorno Físico de Mercadoria | **Nenhuma** | **Ausente**: nenhum modelo atual do Pareto 2.0 rastreia recebimento físico de devolução. |

---

### 3.2. Compras, Importações e Inconsistências de Chaves/Unidades

#### Achado F07 — Inconsistências Críticas no Context Builder de Luneta
No arquivo `backend/app/modules/guilhermina/context/luneta_context_builder.py`:
1. **Consulta sobre Base Abstrata (Linhas 241-246):**
   ```python
   stmt = (
       select(PurchaseItem, PurchaseOrder, ImportOperationBase)
       .join(PurchaseOrder, PurchaseItem.order_id == PurchaseOrder.id)
       .join(ImportOperationBase, PurchaseOrder.operation_id == ImportOperationBase.id)
       .where(ImportOperationBase.company_id == company_id)
       .where(ImportOperationBase.status.in_(["planning", "active", "embarcado", "transporte", "aduana"]))
   )
   ```
   O código executa consulta na classe abstrata `ImportOperationBase` em vez da classe mapeada `ImportOperation` (`__tablename__ = "purchase_import_operation"`).
2. **Chaveamento por Nome e não por SKU (Linha 249):**
   `sku = str(item.product_name or "").strip() # item match`  
   O builder ignora `item.product_sku` e utiliza o nome do produto como chave do mapa, quebrando correspondências com o inventário.
3. **Bug `qty` vs. `quantity` (Linhas 257 vs. 101):**  
   Na linha 257 grava `"qty": int(item.quantity or 0)`. Na linha 101 lê `sum(s.get("quantity", 0) for s in incoming_shipments)`. Como a chave gravada foi `"qty"`, o resultado é invariavelmente `0`, e `"has_incoming"` resulta sempre em `False`.
4. **Supressão Total de Exceções:**  
   Blocos `try...except Exception: pass` silenciam falhas em `_fetch_sop_targets` (linha 230), `_fetch_purchase_pipeline` (linha 261), `_fetch_inventory` (linha 280) e `_fetch_recent_logs` (linha 309), devolvendo dicionários vazios que mascaram erros de infraestrutura como dados normais zerados.

#### Achado F08 — Data de Aduana Utilizada como ETA de Disponibilidade
Na linha 258 de `luneta_context_builder.py`:
`"eta": op.date_aduana.strftime("%d/%m/%Y") if op.date_aduana else "Em trânsito"`  
A data de aduana é tratada como disponibilidade física imediata, desconsiderando prazos de desembaraço, transporte rodoviário interno e conferência no CD.

#### Elegibilidade de Compras e Inexistência de Recebimento Parcial
- No modelo `backend/app/modules/purchase/models.py:179-260` (`PurchaseItemBase`):
  Existe apenas `quantity: int = Field(description="QTT")`.
  **Não existe campo de quantidade recebida (`received_quantity`)**.
- Caso 400 unidades de um pedido de 1.000 unidades deem entrada no CD, o ERP registra +400 no estoque físico, enquanto o módulo de compras continua apontando 1.000 unidades em trânsito se o pedido não for manualmente encerrado, gerando **dupla contagem de 400 unidades** na projeção de suprimentos.

#### Mapeamento de SKU Canônico e Tratamento de Colisões
No Pareto 2.0 coexistem três formas de identificação de itens:
1. `Inventory`: possui `material_id: int` (código ERP), `sku: Optional[str]`, `product_name: str` e `barcode: Optional[str]`. O campo `sku` pode ser nulo ou conter `"N/A"`.
2. `SaleItem`: possui `code: Optional[str]` (espelho do `material_id`), `name: Optional[str]`. Não possui campo `sku`.
3. `PurchaseItem`: possui `product_sku: Optional[str]`, `product_code: Optional[str]`, `product_name: str`.
- **Definição de SKU Canônico:** O SKU canônico é uma string normalizada (letras maiúsculas, sem espaços nas extremidades). A resolução de equivalência deve ser estabelecida pela cadeia:  
  `SKU Canônico informado` $\rightarrow$ `material_id (ERP)` $\rightarrow$ `product_code (Compras)`.
- **Tratamento de Colisão:** Se múltiplos registros no ERP compartilharem o mesmo SKU com descrições divergentes, ou se um produto possuir `material_id` vinculado a dois SKUs distintos, o sistema deve registrar estado `CANONICAL_COLLISION` e abster-se de somar estoques e vendas até desambiguação manual, nunca elegendo um item aleatoriamente.

---

### 3.3. Previsão (Forecasting), Reuso e Reconciliação de Hardening

#### Achado F21 — Motor Temporal em `decision_engine.py`
No arquivo `backend/app/modules/forecasting/decision_engine.py`:
- Linha 74 (`InventoryPolicy`): `inbound_by_period: tuple[float, ...] = ()`.
- Linhas 353 a 360 (`recommend_purchase`):
  ```python
  requested_protection = policy.lead_time_periods + policy.review_periods
  protection_periods = min(requested_protection, result.horizon)
  insufficient_horizon = protection_periods < requested_protection
  inbound = np.zeros(result.horizon, dtype=float)
  if policy.inbound_by_period:
      inbound[: len(policy.inbound_by_period)] = policy.inbound_by_period
  available = policy.current_stock + np.cumsum(inbound)
  ```
  O motor matemático existente já é capaz de acumular entradas discretas por período via `np.cumsum`. O router (`forecasting/router.py:218-236`) já aceita essa tupla via payload; falta apenas a integração oficial com as compras cadastradas.

#### Achado F11 — Quantis Artificiais em TimesFM para Cumprimento de Schema
No arquivo `backend/app/modules/forecasting/providers/timesfm.py` (linhas 123 a 136):
Quando `quantiles_raw is None`, a linha 135 executa:  
`q_matrix = np.column_stack([point_arr * q for q in quantile_levels])`  
Multiplica o ponto por `0.1..0.9` unicamente para preencher a matriz exigida pela classe `ForecastResult` (`schemas.py:177, 193-198`).  
**Compatibilidade com o Schema Atual:** Para eliminar essa adulteração sem quebrar consumidores legados, o provedor deve retornar erro explícito `ForecastProviderUnavailable("Quantis brutos não disponíveis para o modelo")` em vez de gerar dados fabricados, enquanto o novo contrato de leitura (L1-03) passa a aceitar distribuição probabilística como opcional (`distribution: null`).

#### Reconciliação dos Gates de Hardening (`FORECASTING_ENGINE_HARDENING_PLAN.md`)
O plano histórico de hardening estabelece a seguinte estrutura formal:
- **Gate 0 — Congelamento seguro e higiene:** Feature flag `FORECAST_WRITE_ACTIONS_ENABLED = False` presente em `config.py:45`.
- **Gate 1 — Segurança e aprovação de compras:** `require_procurement_capability` implementado em `forecasting/router.py:347, 543, 699, 774`.
- **Gate 2 — Verdade operacional de estoque e compras em trânsito:** Substituição de `Inventory.quantity` por `InventoryPosition` com trânsito e bloqueios; **não concluído**.
- **Gate 3 — Backtesting causal e benchmark reproduzível:** Folds temporais sem contaminação futura e avaliação contra vendas reais; **não concluído**.
- **Gate 4 — Contrato confiável de providers e TimesFM:** Estados explícitos de provider (`ready`, `unavailable`), eliminação de fallbacks silenciosos e fixação de checkpoints; **não concluído** (evidenciado por F11).
- **Gate 5 a Gate 8:** Matemática de reposição, Ads/elasticidade, observabilidade e produção assistida; **não iniciados**.

#### Retificação do Benchmark Histórico (`BENCHMARK_PARETO_VS_TIMESFM_MASTER_REPORT.md`)
O relatório histórico de benchmark avaliou **20 SKUs reais da empresa AnimoShop** com histórico transacional observado. Contudo, nas semanas finais de ruptura, foi aplicada uma **demanda latente estimada** por algoritmo de desrepressão. O benchmark mede a concordância dos modelos com essa estimativa de demanda desreprimida, e não com vendas observadas em caixa. Portanto, os números históricos não configuram homologação científica para produção e não constituem o gate **GF** da Leva 1.

---

### 3.4. Gestão do Trabalho (Tarefas e Workflow)

#### Achado F20 — Ausência de Chaves Estruturadas de Domínio em Tasks
No arquivo `backend/app/modules/tasks/models.py` (linhas 45 a 117):
- O modelo `Task` contém: `company_id`, `status`, `priority`, `approval_state`, `approval_requested_by`, `approval_decided_by`, `version: int` (bloqueio otimista), `responsibility_id`, `requires_evidence`, `evidence_text`, `evidence_url`, `evidence_protocol`.
- **Lacuna Comprovada:** Não possui colunas relacionais para `sku`, `purchase_order_id`, `operation_id`, `refund_id` ou `case_id`. As informações de negócio são armazenadas de forma desestruturada nas colunas de texto `project` e `tags`.

---

### 3.5. Cron e Execução em Background

#### Achado F19 — Volatilidade de BackgroundTasks
No arquivo `backend/app/modules/cron/router.py` (linhas 59 e 80):
As rotinas de sincronização são disparadas através de `background_tasks.add_task(sync_sales_all_companies)`.  
O mecanismo roda em memória volátil. Reinícios de pod, deploy ou encerramento do processo pelo Render eliminam tarefas agendadas sem registro de falha ou mecanismo de retomada.

---

### 3.6. Interface do Usuário (Home, Notificações e Insights)

#### Achados F01 e F02 — Falsa Normalidade na Home Dashboard
No arquivo `frontend/src/app/home/page.tsx`:
- Linhas 67 a 73: Injeta série de faturamento estática de junho de 2026 (`{ date: '2026-06-20', value: 1200 }...`) caso a resposta da API venha nula ou vazia.
- Linhas 86 a 88 e 95: Exibe texto fixo `"O sistema operou nominalmente durante a madrugada..."` com badge verde pulsante `"Sistema Operacional"`, sem consultar o status real das sincronizações.
- Linhas 66 e 156 a 166: Se a consulta de inventário falhar e retornar lista vazia, o código assume `stockAlerts = []` e exibe: `"O motor de logística reporta operação normal. Não há rupturas registradas no momento..."`.

#### Achado F03 — Notificações Frágeis
No arquivo `frontend/src/components/layout/NotificationMenu.tsx`:
- Linhas 57-59: `api.get('/notifications').catch(() => setNotifications([]))`. Erro HTTP 500 do backend esvazia a lista e renderiza: `"Tudo limpo por aqui."` (linha 126).
- Linha 47: Snooze ("Modo Não Perturbe") mantido exclusivamente em `useState` local do React, perdido no refresh da página.
- Linha 75: "Limpar" executa `setNotifications([])` sem mutação no backend.
- Linhas 70-73: "Marcar lidas" dispara `void api.delete('/notifications/read-all')` sem tratamento de erro.
- Linhas 107-109: Botão de configurações (`Settings2`) não possui `onClick`.

#### Achado F04 — Conflito Formal de Políticas de ADS
- Backend (`backend/app/modules/sales/ads_agent/system_prompt.py:30-31`): ACOS máx = 5%, TACOS máx = 3%, Margem mín = 13%.
- Frontend (`frontend/src/components/modules/marketing/GuilherminaExecutiveInsights.tsx:55-63, 90-95`): Alerta apenas com TACOS > 7% ou ACOS > 12%; classifica ACOS até 6% como "Oportunidade" e candidato a acelerar com ACOS até 6.5%.
- Backend Luneta (`backend/app/modules/guilhermina/agents/luneta_agent.py:36-38`): Presença de contêiner em trânsito é interpretada como permissão para queimar estoque e acelerar vendas (Achado F05).

---

## 4. Matriz de Dados do Exemplo da Leva 1 (Demonstração Ponta a Ponta)

Mapeamento exaustivo do fluxo demonstrativo da Seção 1 de `docs/PARETO_3_0_LEVA_01.md` (produto com 100 un vendáveis, demanda 10 un/dia, reposição de 500 un postergada em 40 dias):

| Passo do Exemplo | Dado | Fonte Ativa / Campo Real | Dono do Domínio | Cálculo / Derivação | Consumidor Downstream | Tratamento de Ausência | Pacote Responsável | Dependência Bloqueante |
|---|---|---|---|---|---|---|---|---|
| **1. Posição Inicial** | 100 unidades físicas vendáveis | `inventory.quantity` menos `inventory.reserved` | Estoque / ERP | $\max(0, \text{qtd} - \text{res})$. Físico comprovado no ERP. | Projeção de disponibilidade | Se falhar: `SOURCE_UNAVAILABLE`. Não presumir zero. | L1-02 | Nenhuma (usa tabela ativa `inventory`) |
| **1. Ritmo de Saída** | 10 unidades / dia | Histórico ERP `sales` / `sale_items` ou forecast qualificado | Vendas / Forecasting | Média móvel observada ou ponto de previsão aprovado. | Projeção de disponibilidade | Se ausente: `DEMAND_UNKNOWN`. Projeção congela e alerta. | L1-02 / L1-03 | GF (se forecast qualificado for usado) |
| **1. Reposição Programada** | 500 unidades em importação | `purchase_order.items` (`purchase_item.quantity`) | Compras / Comex | Saldo remanescente (`quantity - received_quantity`). | Projeção de disponibilidade | Se sem compras ativas: `EMPTY_VALID` (0 entradas). | L1-02 | Q01 (definição de `received_quantity`) |
| **2. Alteração de Data** | Adiantamento/Atraso de ETA (+40 dias) | `purchase_import_operation.date_aduana` / `date_entregue` | Compras / Comex | Mutação de data pelo operador de comércio exterior. | Motor de Eventos | Se data for nula: `UNSCHEDULED_INBOUND` (não entra na linha). | L1-02 / L1-05 | Q01 (definição de disponibilidade vendável) |
| **2. Emissão do Evento** | Evento `import_eta_changed` | Nova tabela outbox `operational_events` [PROPOSTO] | Plataforma / Eventos | Gravação atômica na mesma transação da alteração de data. | Worker de casos operacionais | Se falhar gravação: rollback total da data de compra. | L1-05 | Nenhuma (usa PostgreSQL local) |
| **3. Projeção Recalculada** | Ruptura do dia 11 ao 40 (gap de 30 dias) | Motor `decision_engine.py:353-360` com entradas datadas | Suprimentos / Projeção | Saldo diário = Estoque Inicial + Entradas Datadas - Saídas. | Contexto ADS e Caso Operacional | Se horizonte insuficiente: flag `INSUFFICIENT_HORIZON`. | L1-02 | Q01 |
| **4. Agrupamento do Caso** | Caso único de risco de ruptura | Nova tabela `operational_cases` [PROPOSTO] | Gestão Operacional | Hash SHA-256 (`company_id + 'STOCKOUT_RISK' + sku`). | Home Dashboard e Notificações | Repetição do evento atualiza versão; não cria novo caso. | L1-05 | Nenhuma |
| **5. Revisão da Decisão ADS** | Alerta de freio / desaceleração de campanha | Serviço de contexto ADS / Novo `DecisionSignal` [PROPOSTO] | Marketing / ADS | Se `gap_dias > 0`, ação `SCALE_CAMPAIGN` é bloqueada. | Painel ADS (`GuilherminaInsights`) | Se política ausente: `ABSTAIN_PENDING_POLICY`. | L1-06 | Q02 (política de tráfego aprovada) |
| **6. Vínculo com Tarefa** | Tarefa de follow-up operacional | `tasks` existente via `OperationalCase.task_id` [PROPOSTO] | Gestão do Trabalho | `Task` existente com checklist, prazo e evidência obrigatória. | Painel Kanban de Tarefas | Se sem responsável: status `PENDING_ASSIGNMENT`. | L1-05 | Nenhuma (reutiliza `tasks` ativa) |
| **7. Sinal de Reembolso** | Taxa de reembolso observada no SKU | Adapter consultivo sobre `marketplace_sales_records` [PROPOSTO] | Pós-venda / Financeiro | Leitura de histórico sem mutação em DRE ou estoque. | Contexto ADS (auditoria de margem) | Se sem registros: status `SEM_DADOS_DE_REEMBOLSO`. | L1-04 | Q03 e GR |

---

## 5. Especificação Semântica dos 8 Contratos Mínimos do Pareto 3.0

### Princípios Gerais de Integridade e Níveis de Certeza
Todo contrato do Pareto 3.0 adota tipagem estrita com os seguintes estados de proveniência:
1. `AVAILABLE`: Dado apurado e verificado na fonte oficial.
2. `PARTIAL`: Dado disponível parcialmente (ex: entradas com datas estimadas sem confirmação portuária).
3. `EMPTY_VALID`: Consulta concluída com sucesso confirmando a inexistência de registros (ex: zero devoluções registradas).
4. `MISSING`: Informação não preenchida ou pendente de cadastro (representada como `null`, **nunca** convertida silenciosamente em zero).
5. `SOURCE_UNAVAILABLE`: Fonte de dados offline, com falha de conexão ou inacessível (impede cálculos dependentes).

---

### 5.1. Contrato 1 — Contexto de Leitura (`ReadingContext`)
Fornece metadados obrigatórios de proveniência, fuso horário e snapshot de versão para qualquer leitura analítica.

```typescript
export type DataIntegrityStatus = "AVAILABLE" | "PARTIAL" | "EMPTY_VALID" | "MISSING" | "SOURCE_UNAVAILABLE";

export interface SourceSyncProvenance {
  source_name: "erp_sales" | "erp_inventory" | "compras_db" | "shopee_sheet" | "ml_api" | "forecast_engine";
  last_successful_sync: string | null; // ISO 8601 UTC ou null se nunca sincronizado
  sync_latency_minutes: number | null; // null se last_successful_sync for null
  integrity: DataIntegrityStatus;
  error_detail?: string | null;
}

export interface ReadingContext {
  company_id: number;
  company_name: string;
  reference_timestamp: string; // ISO 8601 UTC (momento do cálculo)
  timezone: "America/Sao_Paulo";
  snapshot_version: string; // Hash SHA-256 ou versão sequencial dos dados de leitura
  query_period: {
    start_date: string; // "YYYY-MM-DD"
    end_date: string;   // "YYYY-MM-DD"
  };
  sources: SourceSyncProvenance[];
  is_stale: boolean;
  stale_threshold_hours: number | null; // null se política de staleness não configurada
}
```

---

### 5.2. Contrato 2 — Entrada de Estoque (`InboundStockItem`)
Normaliza compras em andamento, separando quantidade total de quantidade já recebida e explicitando o estágio do marco físico.

```typescript
export type ImportMilestoneStage = 
  | "planning"       // Planejamento (não elegível para disponibilidade física)
  | "negotiation"    // Negociação comercial
  | "production"     // Fabricação externa
  | "stuffing"       // Estufagem de contêiner
  | "on_vessel"      // Transporte marítimo internacional
  | "customs"        // Porto / Desembaraço aduaneiro
  | "inland_transit" // Transporte rodoviário Porto -> CD
  | "delivered_cd"   // Descarregado no CD, em conferência física
  | "available";     // Conferido, etiquetado e integrado ao estoque vendável

export interface InboundStockItem {
  id: string; // URN única (ex: "inbound:compra:104:item:42")
  company_id: number;
  canonical_sku: string;
  product_name: string;
  operation_id: number;
  operation_name: string;
  container_id?: number | null;
  container_code?: string | null;
  supplier_name: string | null;
  
  // Quantidades rastreáveis (unidades inteiras)
  ordered_quantity: number;
  received_quantity: number | null; // null se recebimento físico não for rastreado na fonte
  remaining_quantity: number; // ordered_quantity - (received_quantity ?? 0)
  
  // Estágio e elegibilidade
  current_stage: ImportMilestoneStage;
  is_vendable_eligible: boolean; // true APENAS quando current_stage === "available"
  
  milestone_dates: {
    estimated_departure?: string | null; // ETD
    estimated_port_arrival?: string | null; // ETA Porto
    estimated_customs_clearance?: string | null;
    estimated_warehouse_arrival: string | null; // ETA Centro de Distribuição
    estimated_vendable_availability: string | null; // Data efetiva de venda (com buffer de conferência)
    actual_vendable_availability?: string | null; // Data real realizada (quando atingido)
  };
  
  provenance: {
    source_operation_status: string;
    source_approval_status: "draft" | "in_review" | "approved" | "changes_requested" | "unknown";
    last_updated_at: string;
    data_version: string;
  };
}
```

---

### 5.3. Contrato 3 — Projeção de Disponibilidade (`StockAvailabilityProjection`)
Substitui coberturas lineares por uma linha do tempo discreta. Modela fluxos ordenados por período:  
`Estoque Inicial Vendável + Entradas Qualificadas - Saídas Previstas = Estoque Final Vendável`.

```typescript
export type TimelineGranularity = "daily" | "weekly" | "monthly";

export interface StockTimelineStep {
  period_index: number;
  date_start: string; // "YYYY-MM-DD" (limite inclusivo)
  date_end: string;   // "YYYY-MM-DD" (limite inclusivo)
  opening_vendable_stock: number;
  expected_inflow: number; // Entradas qualificadas cuja disponibilidade caia no período
  expected_outflow: number; // Demanda estimada para o período
  closing_vendable_stock: number;
  is_in_stockout: boolean; // closing_vendable_stock <= 0
  stockout_days_in_period: number | null; // null se granularidade for maior que diária sem convenção intra-período
}

export interface StockAvailabilityProjection {
  company_id: number;
  canonical_sku: string;
  generated_at: string;
  reading_context_version: string;
  granularity: TimelineGranularity;
  projection_horizon_days: number;
  
  // Decomposição de Estoque Atual Comprovado
  stock_breakdown: {
    physical_stock: number; // inventory.quantity
    reserved_stock: number; // inventory.reserved
    blocked_stock: number | null; // null se ERP não suportar segregação de bloqueio
    vendable_stock: number; // max(0, physical - reserved - (blocked ?? 0))
  };
  
  // Demanda de referência
  demand_reference: {
    type: "observed_run_rate" | "qualified_forecast" | "scenario_manual" | "unknown";
    daily_rate: number | null; // null se demanda desconhecida
    integrity: DataIntegrityStatus;
  };
  
  timeline: StockTimelineStep[];
  
  // Diagnóstico determinístico de desabastecimento
  rupture_assessment: {
    status: "SUFFICIENT_COVERAGE" | "RUPTURE_PREDICTED" | "DEMAND_UNKNOWN" | "INSUFFICIENT_HORIZON";
    first_rupture_date: string | null;
    replenishment_arrival_date: string | null;
    stockout_gap_days: number | null; // null se demanda for desconhecida ou não houver ruptura
    estimated_lost_sales_units: number | null;
  };
}
```

---

### 5.4. Contrato 4 — Previsão de Demanda (`DemandForecastContract`)
Estrutura de consumo consultivo que explicita o método, incerteza honesta e ausência de modelo.

```typescript
export type ForecastReadinessStatus = 
  | "QUALIFIED"             // Aprovado com testes de backtest reproduzíveis
  | "BENCHMARK_EXPLORATORY" // Piloto experimental sob avaliação
  | "EXPIRED"               // Execução desatualizada
  | "UNAVAILABLE";          // Modelo indisponível ou histórico insuficiente

export interface QuantileDistribution {
  levels: number[];
  forecast_matrix: number[][]; // [horizon_steps][quantiles_count]
  is_synthetic_fallback: false; // É PROIBIDO trafegar true; se fabricado, distribution DEVE ser null
}

export interface DemandForecastContract {
  company_id: number;
  canonical_sku: string;
  run_id: string | null;
  provider: "timesfm" | "statistical_ensemble" | "moving_average_reference" | "none";
  model_version: string | null;
  execution_timestamp: string | null;
  readiness: ForecastReadinessStatus;
  
  frequency: "D" | "W" | "M";
  horizon: number;
  point_forecast: number[] | null; // null se readiness === "UNAVAILABLE"
  
  distribution: QuantileDistribution | null; // null se quantis reais não foram apurados
  
  backtest_quality?: {
    wape: number;
    mase: number;
    bias_pct: number;
    test_periods_count: number;
  } | null;
  
  limitations_notes: string[];
}
```

---

### 5.5. Contrato 5 — Reembolso e Pós-Venda (`RefundSignalContract`)
Normalização consultiva segregada em quatro dimensões independentes, admitindo valores desconhecidos e prevenindo dupla dedução contábil.

```typescript
export type RefundRequestStatus = "REQUESTED" | "MERCHANT_APPROVED" | "MERCHANT_REJECTED" | "DISPUTED" | "UNKNOWN";
export type RefundFinancialSettlement = "PENDING_SETTLEMENT" | "DEDUCTED_BY_MARKETPLACE" | "DIRECT_REVERSAL" | "UNKNOWN";
export type PhysicalReturnStatus = "NO_RETURN_REQUIRED" | "AWAITING_RETURN" | "RECEIVED_IN_CD" | "UNKNOWN";
export type ProductTriageOutcome = "RESTOCKED_VENDABLE" | "SCRAPPED_LOSS" | "PENDING_TRIAGE" | "NOT_APPLICABLE";

export interface RefundSignalContract {
  signal_id: string;
  company_id: number;
  marketplace: "shopee" | "mercado_livre" | "amazon" | "outros";
  order_id: string;
  canonical_sku: string | null;
  
  // Dimensão 1: Solicitação e Decisão Comercial
  request_dimension: {
    status: RefundRequestStatus;
    request_date: string | null;
    reason_code: string | null;
  };
  
  // Dimensão 2: Movimento Financeiro Realizado
  financial_dimension: {
    settlement_status: RefundFinancialSettlement;
    settlement_date: string | null;
    amount_deducted_gross: number | null;
    marketplace_commission_refunded: number | null;
    net_amount_retained: number | null; // Precisão monetária decimal
    currency: "BRL";
    already_deducted_in_payout: boolean; // Prevenção de dupla dedução na DRE
  };
  
  // Dimensão 3: Movimento Físico de Mercadoria
  physical_dimension: {
    return_status: PhysicalReturnStatus;
    tracking_code: string | null;
    receipt_date: string | null;
  };
  
  // Dimensão 4: Recuperação e Destinação
  recovery_dimension: {
    triage_outcome: ProductTriageOutcome;
    quantity_restocked: number;
    quantity_scrapped: number;
  };
  
  provenance: {
    source_record_id?: number | null;
    source_table: "marketplace_sales_records" | "refunds" | "none";
    has_raw_status_evidence: boolean;
  };
}
```

---

### 5.6. Contrato 6 — Sinal e Decisão Comercial (`DecisionSignalContract`)
Gera recomendações auditáveis para ADS e suprimentos, condicionadas à existência de políticas homologadas.

```typescript
export type DecisionActionType = 
  | "HOLD_INVESTMENT"          // Manter orçamento em observação
  | "THROTTLE_SPEND"           // Desacelerar tráfego pago (risco de ruptura iminente)
  | "SCALE_CAMPAIGN"           // Aumentar investimento (demanda e estoque consistentes)
  | "RAISE_PRICE_PROTECTION"   // Proteger estoque elevando preço
  | "ABSTAIN_PENDING_POLICY"   // Abster-se: política comercial não configurada
  | "ABSTAIN_STALE_DATA";      // Abster-se: dados de entrada desatualizados

export interface DecisionSignalContract {
  signal_id: string;
  company_id: number;
  canonical_sku: string;
  generated_at: string;
  
  action: DecisionActionType;
  primary_rationale: string;
  
  // Evidências auditáveis
  evidence: {
    current_vendable_stock: number;
    stockout_gap_days: number | null;
    days_of_coverage: number | null;
    observed_acos: number | null;
    observed_tacos: number | null;
    target_acos_limit: number | null; // null se política pendente
    target_tacos_limit: number | null; // null se política pendente
  };
  
  // Matriz de Dependências e Fingerprint Causal Completo
  dependency_fingerprint: {
    reading_context_version: string;
    stock_version: string;
    inbound_pipeline_version: string;
    policy_version: string | null; // null se não configurada
    forecast_run_id: string | null;
    refund_signal_version: string | null;
    ads_metric_date: string;
  };
  
  is_invalidated: boolean;
  invalidation_reason?: string | null;
}
```

---

### 5.7. Contrato 7 — Caso Operacional (`OperationalCaseContract`)
Estrutura para incidentes persistentes que vinculam uma causa a múltiplos itens afetados e integram-se ao módulo de tarefas.

```typescript
export type CaseCategory = "IMPORT_DELAY" | "STOCKOUT_RISK" | "HIGH_REFUND_SURGE" | "ADS_OVERSPEND";
export type CaseStatus = "OPEN" | "IN_ANALYSIS" | "ACTION_PROPOSED" | "WAITING_EVIDENCE" | "RESOLVED" | "DISMISSED";

export interface AffectedEntity {
  entity_type: "sku" | "container" | "campaign" | "order";
  entity_id: string;
  canonical_sku?: string | null;
  impact_description: string;
  estimated_units_at_risk: number | null;
}

export interface OperationalCaseContract {
  case_id: string; // URN (ex: "case:company:1:import_delay:op_104")
  company_id: number;
  deduplication_hash: string; // SHA-256 (company_id + category + cause_identifier)
  
  cause_identifier: string; // ex: "operation_id:104:delay"
  category: CaseCategory;
  title: string;
  description: string;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  status: CaseStatus;
  
  // Itens afetados pela mesma causa (relação 1 causa -> N entidades)
  affected_entities: AffectedEntity[];
  
  assignee?: {
    user_id: string;
    user_name: string;
    role: string;
  } | null;
  
  // Vínculo oficial com tasks existente
  task_binding?: {
    task_id: number;
    task_status: string;
    task_version: number;
  } | null;
  
  created_at: string;
  updated_at: string;
  resolved_at?: string | null;
  resolution_evidence?: string | null;
}
```

---

### 5.8. Contrato 8 — Evento Persistente (`PersistentDomainEvent`)
Garante durabilidade e processamento idempotente via Padrão Outbox transacional.

```typescript
export interface PersistentDomainEvent {
  event_id: string; // UUID v4
  company_id: number;
  event_type: 
    | "import_eta_changed"
    | "inbound_received_partial"
    | "stockout_detected"
    | "refund_recorded";
  
  aggregate_type: "import_operation" | "inventory_item" | "refund";
  aggregate_id: string;
  aggregate_version: number; // Sequencial de versão da entidade para descarte de eventos obsoletos
  
  causality: {
    correlation_id: string;
    caused_by_event_id?: string | null;
  };
  
  idempotency_key: string; // Chave única para descarte de duplicidades na ingestão
  
  occurred_at: string; // ISO 8601 UTC
  recorded_at: string; // ISO 8601 UTC
  
  payload: {
    previous_state: Record<string, any>;
    new_state: Record<string, any>;
    diff_fields: string[];
  };
  
  processing_state: "PENDING" | "CLAIMED" | "PROCESSED" | "FAILED" | "DEAD_LETTER";
  retry_count: number;
  locked_until?: string | null; // Timestamp de lease para worker assíncrono
  last_error?: string | null;
}
```

---

### 5.9. Casos Documentais Obrigatórios (R02)

Para comprovar a representabilidade e expressividade dos contratos, os 7 cenários exigidos são formalizados a seguir:

#### Exemplo 1: Falha de Fonte (ERP de Estoque Indisponível)
- `ReadingContext`: `sources[0].source_name = "erp_inventory"`, `integrity = "SOURCE_UNAVAILABLE"`, `last_successful_sync = "2026-09-06T18:00:00Z"`, `is_stale = true`.
- `StockAvailabilityProjection`: `stock_breakdown.vendable_stock = 0`, `demand_reference.integrity = "SOURCE_UNAVAILABLE"`, `rupture_assessment.status = "INSUFFICIENT_HORIZON"`, `rupture_assessment.first_rupture_date = null`.  
  *Efeito:* A interface **não** exibe normalidade nem acusa ruptura; exibe alerta de comunicação com o ERP.

#### Exemplo 2: Nenhum Recebimento Informado (Compra em Trânsito sem Dados de Conferência)
- `InboundStockItem`: `ordered_quantity = 500`, `received_quantity = null`, `remaining_quantity = 500`, `current_stage = "on_vessel"`, `is_vendable_eligible = false`.  
  *Efeito:* O sistema não converte `received_quantity` em 0 na fonte; assume o valor total como pendente sem duplicar registros no CD.

#### Exemplo 3: Consulta Vazia Válida (Nenhuma Ocorrência de Reembolso no Período)
- `ReadingContext`: `integrity = "EMPTY_VALID"`.
- `RefundSignalContract`: Lista vazia `[]`.
- `DecisionSignalContract`: `evidence.observed_acos = 0.04`, `evidence.refund_rate_30d_pct = 0.0`.  
  *Efeito:* Distingue formalmente a ausência de devoluções de uma falha de leitura da planilha.

#### Exemplo 4: Demanda Zero (Produto Estagnado)
- `StockAvailabilityProjection`: `stock_breakdown.vendable_stock = 150`, `demand_reference.type = "observed_run_rate"`, `demand_reference.daily_rate = 0.0`.
- `timeline`: `opening_vendable_stock = 150`, `expected_outflow = 0`, `closing_vendable_stock = 150` em todos os passos.
- `rupture_assessment.status = "SUFFICIENT_COVERAGE"`, `stockout_gap_days = 0`, `first_rupture_date = null`.  
  *Efeito:* Não acusa ruptura infinita; atesta estabilidade com demanda nula.

#### Exemplo 5: Demanda Desconhecida (SKU Novo sem Histórico ou Previsão)
- `StockAvailabilityProjection`: `stock_breakdown.vendable_stock = 50`, `demand_reference.type = "unknown"`, `demand_reference.daily_rate = null`.
- `timeline`: `expected_outflow = 0` (marcado como não projetável).
- `rupture_assessment.status = "DEMAND_UNKNOWN"`, `stockout_gap_days = null`.  
  *Efeito:* Impede cálculo de dias de cobertura; sinaliza ao operador a necessidade de plano comercial manual.

#### Exemplo 6: Recebimento Parcial (1.000 un Compradas, 400 un Recebidas no CD)
- `InboundStockItem`: `ordered_quantity = 1000`, `received_quantity = 400`, `remaining_quantity = 600`.
- `StockAvailabilityProjection`: `stock_breakdown.physical_stock` incorpora as 400 unidades físicas; a linha do tempo soma apenas as 600 unidades restantes na data de chegada do contêiner.  
  *Efeito:* Elimina rigorosamente a dupla contagem de 400 unidades.

#### Exemplo 7: Entrada no Meio de Período Semanal
- Projeção com granularidade semanal (`TimelineGranularity = "weekly"`).
- Semana 38 inicia em `2026-09-14` e termina em `2026-09-20`. Demanda semanal = 70 unidades (10 un/dia). Estoque inicial = 20 unidades.
- Carga de 100 unidades com chegada na quarta-feira `2026-09-16`.
- **Convenção intra-período formalizada:** Na granularidade semanal, se o estoque inicial for menor que a demanda proporcional até o dia do evento, a linha registra o evento no passo semanal correspondente, mas sinaliza `stockout_days_in_period = 1` (ruptura na terça-feira antes da chegada na quarta-feira).  
  *Efeito:* Impede que a agregação semanal mascare 24h a 48h de desabastecimento real na prateleira.

---

## 6. Decisões Técnicas de Plataforma e Infraestrutura (Escopo Restrito à Leva 1)

### 6.1. Persistência de Eventos e Casos (Padrão Outbox via PostgreSQL)
- **Decisão:** Não introduzir message brokers externos (RabbitMQ, Kafka) nem frameworks pesados na Leva 1.
- **Implementação:** Duas tabelas relacionais dedicadas no banco PostgreSQL existente:
  1. `operational_events`: Tabela de outbox com `(id, company_id, aggregate_type, aggregate_id, aggregate_version, idempotency_key, payload, processing_state, locked_until, created_at)`.
  2. `operational_cases`: Tabela de incidentes agregados com índice único em `(company_id, deduplication_hash)`.
- **Atomicidade Transacional:** A mutação de datas de importação (`purchase_import_operation`) e a inserção do evento correspondente em `operational_events` ocorrem na **mesma transação SQLAlchemy** (`AsyncSession`). Se a atualização de compra falhar, o evento não é gerado; se o evento falhar, a compra não é alterada.

### 6.2. Worker Assíncrono com Lease, Claims e Proteção contra Concorrência
- **Mecanismo de Claim Seguro:** O processamento em background consulta eventos pendentes utilizando:
  ```sql
  SELECT id FROM operational_events 
  WHERE (processing_state = 'PENDING' OR (processing_state = 'CLAIMED' AND locked_until < NOW()))
  ORDER BY id ASC 
  LIMIT 10 
  FOR UPDATE SKIP LOCKED;
  ```
- **Ciclo de Vida:**
  1. O worker faz o claim do lote e define `processing_state = 'CLAIMED'` com `locked_until = NOW() + INTERVAL '2 minutes'`.
  2. Executa a projeção de disponibilidade e atualização do caso operacional.
  3. Sucesso: `processing_state = 'PROCESSED'`.
  4. Falha: `processing_state = 'FAILED'`, incrementa `retry_count`. Ao atingir 5 tentativas, move para `'DEAD_LETTER'`.
  5. Jobs órfãos (crash do pod durante o processamento): O lease expira (`locked_until < NOW()`), permitindo que outro worker recupere o evento com segurança.
- **Deduplicação e Descarte de Versão Obsoleta:**
  Se um evento chegar com `aggregate_version <=` a versão já processada no caso operacional, o worker marca o evento como `'PROCESSED'` com nota `'STALE_EVENT_IGNORED'`, impedindo que eventos fora de ordem revertam a posição mais recente de estoque.

### 6.3. Tenancy, Sessão e Autorização
- **Rotas de Leitura e Mutação HTTP:** O tenant é validado por `CompanyMiddleware` e injetado em `request.state.company["id"]`. Ações de compras exigem alçada explícita (`require_procurement_capability`).
- **Worker Assíncrono:** O worker opera fora do ciclo de vida de requisição HTTP. Para cada evento processado, o worker **injeta explicitamente o tenant** na sessão:  
  `session.execute(text(f"SET search_path TO {tenant_schema}, public"))`  
  Garante isolamento absoluto de dados entre empresas, impedindo vazamento de inventário ou compras no processamento em lote.

### 6.4. Coexistência 2.0 -> 3.0 (Zero Breaking Changes)
- Nenhuma coluna ou tabela do Pareto 2.0 será alterada ou renomeada na Leva 1.
- Novos endpoints de projeção e casos operacionais residirão sob o namespace `/api/v1/availability` e `/api/v1/cases`.
- As telas antigas continuam consumindo seus serviços habituais sem interrupção.

---

## 7. Perguntas Bloqueantes e Decisões de Negócio (Q01 a Q04)

As decisões abaixo dependem de validação do patrocinador (Matheus) e do coordenador. Elas permanecem **estritamente abertas**, com regras de abstenção definidas para que a falta de parâmetros não interrompa a modelagem técnica:

### Decisão Q01 — Bloqueante para L1-02 (Disponibilidade Futura)
- **Problema em Aberto:** Qual a fórmula oficial para considerar uma compra em trânsito como "disponível para venda", e como tratar etapas sem data de entrega no CD preenchida?
- **Comportamento do Sistema Enquanto Pendente:**
  O sistema **abstém-se** de calcular a data final de disponibilidade vendável. A data de chegada é marcada como `"DISPONIBILIDADE_INDEFINIDA"` e o item entra na linha do tempo como entrada não qualificada, alertando o operador para preenchimento de marco logístico.
- **Proposta Técnica Recomendada para Avaliação:**  
  Disponibilidade Vendável = `ETA Centro de Distribuição (date_entregue) + Buffer de Conferência Física (D+2 dias úteis)`. Se `date_entregue` estiver vazia, adotar `date_aduana + 10 dias úteis` classificado explicitamente como `"ESTIMATIVA_INCOMPLETA"`. Na tabela `PurchaseItem`, adicionar a coluna `received_quantity` (default 0).

### Decisão Q02 — Bloqueante para L1-06 (Orientação em ADS)
- **Problema em Aberto:** Quais são os limites oficiais e vigentes de ACOS, TACOS, margem mínima e tempo de maturação de campanhas da empresa?
- **Comportamento do Sistema Enquanto Pendente:**
  O sinal de decisão retorna `action = "ABSTAIN_PENDING_POLICY"`. O painel exibe as métricas observadas de tráfego, mas não sugere aumento ou corte de orçamento nem alteração de preço, informando que os parâmetros comerciais corporativos não foram homologados.
- **Proposta Técnica Recomendada para Avaliação:**  
  Criação da tabela `company_ads_policies` com parâmetros configuráveis por tenant (ACOS alvo, TACOS alvo, margem mínima e dias de maturação). Ambos os consumidores (painel visual e prompt de IA) leem os mesmos registros oficiais.

### Decisão Q03 — Bloqueante para L1-04 (Contrato de Reembolso)
- **Problema em Aberto:** Qual fonte deve ser considerada oficial para reconciliação de reembolsos e como segregar despesas de repasse de devoluções físicas?
- **Comportamento do Sistema Enquanto Pendente:**
  O adapter L1-04 opera em modo puramente consultivo. Itens sem correspondência exata retornam `"SEM_DADOS_DE_REEMBOLSO"`. Nenhuma dedução na DRE nem ajuste de estoque físico é realizado a partir deste adapter.
- **Proposta Técnica Recomendada para Avaliação:**  
  Manter o módulo legado `/refunds` inativo para mutações financeiras. Implementar o adapter de leitura L1-04 sobre as planilhas já integradas, capturando os registros existentes de `marketplace_sales_records`. Em ingestões futuras da Leva 2, alterar o parser Shopee para preservar as colunas de devolução brutas.

### Decisão Q04 — Bloqueante para L1-07 (Piloto Integrado)
- **Problema em Aberto:** Qual empresa e quais SKUs devem ser selecionados para o piloto de homologação da primeira cadeia ponta a ponta?
- **Comportamento do Sistema Enquanto Pendente:**
  A empresa do piloto permanece **estritamente em aberto**. Nenhuma empresa é declarada pré-selecionada.
- **Critérios Técnicos de Elegibilidade para Seleção:**  
  Para que uma empresa seja selecionada pelo patrocinador para o piloto, ela deve atender obrigatoriamente a:
  1. Ter vendas ativas comprovadas e sincronizadas no ERP nos últimos 30 dias.
  2. Ter estoque físico positivo rastreado em `inventory`.
  3. Possuir ao menos uma operação de importação com contêiner em trânsito marítimo ou aduana cadastrada em `/purchase`.
  4. Amostra recomendada de 5 a 10 SKUs ativos para teste de atraso simulado de 10 dias.

---

## 8. Conclusão e Estado de Governança do L1-00

O pacote **L1-00** encerra sua etapa de revisão documental com este baseline e entrega o resultado à coordenação para deliberação formal.

- **Estado Atual:** `ENTREGUE PARA REAVALIAÇÃO DA COORDENAÇÃO`.
- **Compromisso de Preservação:** Nenhum código de aplicação foi alterado. O Centro de Operações permanece preservado sob a responsabilidade exclusiva do coordenador.
- **Próximos Passos Subordinados à Decisão:**
  1. Após homologação do coordenador, a esteira de implementação pode iniciar por **L1-01 (Estados Honestos na Home e Notificações)**, que é independente de decisões de compras e focado na higienização da interface.
  2. O pacote **L1-02 (Disponibilidade Futura e Projeção Temporal)** iniciará seu desenvolvimento com base nas fixtures documentadas na Seção 5.9, aguardando a decisão de Q01 para conectar a fonte real de disponibilidade.

---
*Fim do documento técnico docs/PARETO_3_0_L1_BASELINE.md.*
