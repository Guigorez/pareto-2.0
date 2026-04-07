# PLAN-ads-reforma-estrutural

## Objetivo

Transformar a aba ADS de um controle manual em formato de planilha para um sistema operacional de apuracao, reconciliacao e acompanhamento de investimento por SKU, com recálculo historico e integracao automatica com margem.

## Problema atual

Hoje a aba ADS resolve apenas uma parte do fluxo:

- registra orcamento semanal por SKU
- permite editar gasto diario
- registra pedidos com ads manualmente
- tenta inferir pedidos totais a partir das vendas

Isso ainda carrega limitacoes de um processo de Excel:

- o calculo diario nao lida bem com cancelamentos e alteracoes tardias
- o usuario precisa transportar numeros de ADS para outras analises como margem
- a tela atual funciona como apontamento manual, nao como fonte oficial de verdade
- o historico nao e reprocessado automaticamente
- o modelo de dados ainda mistura planejamento, apuracao e consolidacao

## Visao da nova arquitetura

A nova aba ADS deve operar em 4 camadas:

1. Planejamento
- o time define metas/orcamentos por SKU, periodo e eventualmente marketplace/canal

2. Captura / Execucao
- o sistema registra gasto real informado ou importado
- o sistema apura automaticamente pedidos, receita e margem relacionadas ao SKU

3. Reconciliacao
- cancelamentos, devolucoes e mudancas de status alteram os numeros historicos
- o sistema reprocessa ultimos dias/meses para corrigir ACOS, TACOS e custos alocados

4. Decisao
- a interface mostra indicador bruto, indicador ajustado e risco operacional
- margem, metas e relatorios passam a consumir os dados de ADS sem copia manual

## Principios de modelagem

- ADS nao deve mais ser tratado como uma planilha diaria isolada
- numeros do dia devem existir em versoes distintas: bruto, valido e ajustado
- o sistema precisa suportar recalc historico idempotente
- custo de ads deve continuar integravel com `Sale.real_ads_cost`, mas a apuracao nao pode depender apenas desse campo
- o frontend deve consumir snapshots agregados e nao recalcular regra critica localmente
- o scheduler de ADS deve seguir o mesmo padrao do modulo de sync existente em `backend/app/core/scheduler.py`

## Novo dominio funcional

### Conceitos principais

#### 1. ADS Plan
Configuracao de planejamento.

Campos sugeridos:

- `company_id`
- `product_sku`
- `channel`
- `marketplace`
- `period_type` (`daily`, `weekly`, `monthly`)
- `period_start`
- `period_end`
- `budget_amount`
- `target_acos`
- `target_tacos`
- `status`
- `created_at`
- `updated_at`

#### 2. ADS Daily Snapshot
Snapshot operacional de um SKU em um dia especifico.

Campos sugeridos:

- `company_id`
- `snapshot_date`
- `product_sku`
- `channel`
- `marketplace`
- `budget_amount`
- `spent_amount`
- `gross_orders`
- `gross_orders_with_ads`
- `gross_revenue`
- `valid_orders`
- `valid_orders_with_ads`
- `valid_revenue`
- `cancelled_orders`
- `cancelled_revenue`
- `acos_gross`
- `acos_valid`
- `tacos_gross`
- `tacos_valid`
- `safety_buffer_percent`
- `acos_adjusted`
- `tacos_adjusted`
- `status` (`partial`, `reprocessed`, `closed`)
- `calc_version`
- `last_reprocessed_at`
- `created_at`
- `updated_at`

#### 3. ADS Allocation Audit
Trilha de distribuicao de custo de ads em vendas.

Campos sugeridos:

- `company_id`
- `snapshot_date`
- `product_sku`
- `sale_id`
- `allocation_method`
- `allocated_ads_cost`
- `source_spent`
- `created_at`

#### 4. ADS Safety Profile
Perfil historico de risco por SKU/canal.

Campos sugeridos:

- `company_id`
- `product_sku`
- `channel`
- `marketplace`
- `window_days`
- `cancel_rate_orders`
- `cancel_rate_revenue`
- `suggested_buffer_percent`
- `last_calculated_at`

## Regras de negocio

### Planejamento

- permitir planejamento semanal e mensal
- manter divisao automatica em dias apenas como conveniencia de exibicao
- o registro original de planejamento nao deve ser destruido quando houver ajuste manual no dia

### Apuracao do dia

- `spent_amount` pode vir manualmente ou de futura importacao
- `gross_orders` = pedidos do SKU no dia antes da validacao final
- `valid_orders` = pedidos nao cancelados, nao devolvidos e considerados validos para receita
- `gross_revenue` = receita total do SKU no dia
- `valid_revenue` = receita excluindo efeitos de cancelamento/devolucao conforme regra da operacao

### Indicadores

- `ACOS gross = spent_amount / gross_revenue`
- `ACOS valid = spent_amount / valid_revenue`
- `TACOS gross = spent_amount / gross_revenue_total_relacionada`
- `TACOS valid = spent_amount / valid_revenue_total_relacionada`

Observacao:
- no desenho atual, TACOS esta sendo aproximado de forma simplificada
- na reforma, precisamos deixar explicito qual e o denominador do TACOS: receita do SKU ou receita total da cesta/conta/periodo
- recomendo manter inicialmente TACOS no contexto do SKU dentro da aba ADS e expor um consolidado global separado

### Margem de seguranca

O sistema deve calcular um buffer baseado no historico dos ultimos 90 dias.

Exemplo:

- `cancel_rate_revenue_90d = 2.0%`
- `tacos_valid = 7.0%`
- `tacos_adjusted = 9.0%`

Regra inicial sugerida:

- `safety_buffer_percent = max(cancel_rate_revenue_90d, cancel_rate_orders_90d equivalente)`
- `acos_adjusted = acos_valid + safety_buffer_percent`
- `tacos_adjusted = tacos_valid + safety_buffer_percent`

Versao futura:

- buffer por SKU
- fallback por canal
- fallback global da empresa quando SKU tiver pouca amostra

### Reprocessamento

O snapshot diario nao deve ser assumido como definitivo no mesmo dia.

Estados:

- `partial`: dia aberto, vendas ainda sofrendo alteracao
- `reprocessed`: historico recalculado apos sync/resync
- `closed`: janela operacional encerrada, alteracoes posteriores viram excecao ou reabertura

Sugestao inicial:

- D0 ate 23:59 = `partial`
- D+1 apos ultimo sync do dia = `reprocessed`
- D+7 = `closed`, mas ainda reprocessavel em job extraordinario

## Integracao com vendas e margem

### O que permanece

- `Sale.real_ads_cost`
- `Sale.ads_consolidated_at`

### O que muda

- `real_ads_cost` passa a ser resultado de uma etapa formal de alocacao
- a alocacao deve vir do snapshot diario validado, nao de um input avulso
- margem e dashboards devem poder consumir:
  - custo alocado por venda
  - metricas agregadas por SKU
  - diferenca entre bruto, valido e ajustado

### Estrategia de alocacao

Fase inicial:

- manter alocacao uniforme por `orders_with_ads`

Fase futura:

- distribuir proporcionalmente por receita do pedido ou por peso do item no pedido
- suportar multiplos SKUs no mesmo pedido com rastreabilidade

## Mudancas de backend

### 1. Separar o modulo ADS por responsabilidade

Estrutura sugerida:

- `ads_router.py`
- `ads_planning_service.py`
- `ads_snapshot_service.py`
- `ads_allocation_service.py`
- `ads_reprocessing_service.py`
- `ads_safety_service.py`
- `ads_queries.py`

Hoje `ads_service.py` concentra tudo. A reforma deve quebrar esse arquivo em servicos menores.

### 2. Novos endpoints

#### Planejamento

- `GET /ads/plans`
- `POST /ads/plans`
- `PATCH /ads/plans/{id}`
- `DELETE /ads/plans/{id}`

#### Snapshots

- `GET /ads/snapshots/daily`
- `GET /ads/snapshots/summary`
- `GET /ads/snapshots/{date}/products/{sku}`

#### Reprocessamento

- `POST /ads/reprocess/day`
- `POST /ads/reprocess/range`
- `POST /ads/reprocess/recent`

#### Safety / risco

- `GET /ads/safety-profile`
- `GET /ads/safety-profile/{sku}`

#### Alocacao

- `POST /ads/allocation/rebuild`
- `GET /ads/allocation/audit`

### 3. Adaptacoes no modulo atual

- depreciar gradualmente `/ads/spend/weekly`
- manter compatibilidade temporaria com `/ads/spend/weekly-grid`
- substituir o grid atual por consulta de snapshots diarios
- remover regras de negocio sensiveis do frontend

### 4. Mudancas de schema

Adicionar novos schemas em `backend/app/modules/sales/schemas.py` ou mover ADS para schemas dedicados.

### 5. Mudancas de modelo

Criar novas tabelas com migrations dedicadas em vez de continuar expandindo `ad_spend` indefinidamente.

Tambem vale corrigir divergencias atuais:

- migration cria `ads_consolidated_at` em `ad_spend`, mas o model `AdSpend` nao possui o campo
- isso deve ser alinhado antes da nova fase para evitar drift entre ORM e banco

## Scheduler e jobs

## Reaproveitar o padrao existente

O projeto ja usa:

- `backend/app/core/scheduler.py`
- `backend/app/modules/cron/router.py`

A reforma deve seguir esse mesmo padrao.

### Jobs sugeridos

#### 1. ADS Daily Check
Horario sugerido:

- 11:30 BRT
- 16:30 BRT
- 21:30 BRT

Objetivo:

- recalcular snapshots dos ultimos 7 dias
- atualizar pedidos validos, cancelados e receita
- recalcular ACOS/TACOS do dia e da semana

#### 2. ADS Safety Rebuild
Horario sugerido:

- 05:00 BRT

Objetivo:

- recalcular buffer de seguranca dos ultimos 90 dias
- atualizar perfil por SKU/canal/global

#### 3. ADS Historical Reconciliation
Horario sugerido:

- 02:30 BRT

Objetivo:

- reprocessar ultimos 90 dias
- reconstruir snapshots afetados por cancelamentos tardios
- recalcular alocacao em `Sale.real_ads_cost`

### Observacao operacional

Como ja existem 3 schedules de check de vendas, o job de ADS deve rodar depois dos syncs principais para consumir base atualizada.

## Nova experiencia da aba ADS

### Estrutura recomendada da tela

#### 1. Header executivo

- gasto do dia
- orcamento do dia
- TACOS real
- TACOS ajustado
- ACOS real
- ACOS ajustado
- margem com ads
- variacao vs ontem / vs media 30d

#### 2. Painel de risco

- taxa de cancelamento 30d
- taxa de cancelamento 90d
- buffer aplicado
- SKUs em risco

#### 3. Tabela operacional diaria

Colunas recomendadas:

- SKU
- produto
- orcamento
- gasto
- pedidos brutos
- pedidos validos
- pedidos com ads
- receita bruta
- receita valida
- ACOS real
- ACOS ajustado
- TACOS real
- TACOS ajustado
- margem com ads
- status do dia

#### 4. Aba de reconciliacao

- mostrar impacto de cancelamentos
- mostrar quais dias mudaram apos reprocessamento
- mostrar diferenca entre snapshot original e atual

#### 5. Aba de integracao com margem

- botao para atualizar custo de ads em margem
- auditoria da ultima consolidacao
- visao por SKU dos custos ja propagados para vendas

### UX

- sair do paradigma de card com mini-planilha por produto
- usar tabela principal com filtros fortes e drill-down lateral
- manter edicao inline apenas para campos realmente manuais
- destacar numero calculado versus numero informado

## Fases de implementacao

### Fase 1 - Fundacao de dados

- alinhar model e migrations atuais
- criar novas tabelas ADS de snapshot, safety e audit
- adicionar schemas e repositorios

### Fase 2 - Motor de apuracao

- criar servico de snapshot diario
- consolidar vendas brutas, validas e canceladas
- recalcular ACOS/TACOS

### Fase 3 - Motor de seguranca

- criar regra de buffer 90d
- expor `acos_adjusted` e `tacos_adjusted`

### Fase 4 - Reprocessamento e scheduler

- implementar jobs cron seguros
- reprocessar ultimos 7/30/90 dias
- reconstruir `real_ads_cost`

### Fase 5 - Nova interface

- substituir o planner atual por dashboard operacional
- criar tabela diaria, reconciliacao e integracao com margem

### Fase 6 - Desligamento gradual do fluxo antigo

- manter endpoints antigos em compatibilidade temporaria
- migrar frontend para snapshots
- remover dependencias do grid semanal quando a nova UI estiver estavel

## Riscos principais

- definicao incorreta de `orders_with_ads` se a origem continuar manual e sem lastro
- ambiguidade do denominador de TACOS
- alocacao simplificada demais para pedidos com mais de um SKU
- diferencas entre venda bruta, valida e liquidada nao formalizadas
- drift entre migration, model e frontend se a reforma for parcial

## Decisoes que precisam ser confirmadas

1. O que exatamente conta como `pedido com ads` no negocio?
- pedido vindo de campanha?
- pedido manualmente atribuido?
- pedido do SKU no dia em que houve gasto?

2. Qual e o denominador oficial de TACOS desejado?
- receita do SKU
- receita total da conta/canal no dia
- receita do conjunto de produtos anunciados

3. Qual regra operacional define `venda valida`?
- exclui apenas cancelado?
- exclui devolvido?
- exclui chargeback?

4. Ate que ponto o gasto real continuara sendo digitado manualmente?
- por SKU
- por canal
- por campanha

## Recomendacao final

Implementar a reforma começando pelo backend e pelo modelo de apuracao, e nao pela interface.

Se a UI vier antes, corremos o risco de construir um Excel mais bonito.
Se o motor vier primeiro, a aba ADS passa a ser uma fonte confiavel de decisao, reconciliacao e impacto real na margem.
