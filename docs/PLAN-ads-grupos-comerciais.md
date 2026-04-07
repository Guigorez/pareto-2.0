# PLAN-ads-grupos-comerciais

## Objetivo

Resolver o caso em que multiplos SKUs fisicos compartilham o mesmo anuncio e o mesmo investimento de ADS, sem depender de heuristica fragil por nome, voltagem ou texto.

Exemplo:

- `Air Fryer 4.5L 127V`
- `Air Fryer 4.5L 220V`

Na operacao comercial, esses dois modelos usam o mesmo anuncio.
Logo, o gasto de ADS pertence ao grupo comercial do produto, nao ao SKU individual.

## Problema atual

Hoje o dominio de ADS esta muito centrado em `product_sku`.

Isso gera um conflito:

- vendas e estoque trabalham no nivel do SKU fisico
- ADS pode trabalhar no nivel do anuncio/grupo comercial
- margem consome custo por SKU

Se tentarmos resolver isso por regex, nome parecido ou regra de "127/220", o sistema vai quebrar com frequencia quando:

- entrar um novo modelo
- houver mudanca de nome
- existirem 3 ou mais variacoes
- um grupo nao for apenas voltagem

## Principio de modelagem

Precisamos introduzir um conceito explicito:

- `grupo comercial de ADS`

Esse grupo representa o nivel no qual o investimento e controlado.

SKU continua existindo para:

- venda
- estoque
- margem
- distribuicao final do custo

Mas o gasto bruto de ADS passa a ser registrado no grupo.

## Novo dominio

### 1. AdsProductGroup

Representa um produto comercial/anuncio.

Campos sugeridos:

- `id`
- `company_id`
- `code`
- `name`
- `channel`
- `marketplace`
- `status`
- `allocation_rule`
- `created_at`
- `updated_at`

Exemplo:

- `code = AIR_FRYER_45L`
- `name = Air Fryer 4.5L`
- `allocation_rule = EQUAL_SPLIT`

### 2. AdsProductGroupItem

Relaciona SKUs ao grupo.

Campos sugeridos:

- `id`
- `company_id`
- `group_id`
- `product_sku`
- `allocation_weight`
- `is_primary`
- `created_at`
- `updated_at`

Exemplo:

- grupo `AIR_FRYER_45L`
- SKU `5002` = 127V
- SKU `5003` = 220V

### 3. AdSpend

Evolucao sugerida:

- manter `product_sku` por compatibilidade temporaria
- adicionar `ads_group_id`

Regra:

- no fluxo novo, o planejamento e o gasto diario ficam preferencialmente no `ads_group_id`
- `product_sku` vira legado ou fallback

### 4. AdsDailySnapshot

Tambem deve suportar grupo comercial.

Campos ja existentes podem continuar, mas o snapshot precisa poder ser calculado em dois niveis:

- snapshot do grupo ADS
- snapshot distribuido por SKU

Sugestao:

- manter snapshot operacional principal por grupo
- gerar distribuicao derivada por SKU em uma etapa formal de alocacao

### 5. AdsAllocationAudit

Essa tabela vira essencial.

Ela vai guardar:

- qual grupo originou o gasto
- qual SKU recebeu quanto
- qual regra de distribuicao foi usada
- qual data foi processada

Campos sugeridos:

- `company_id`
- `snapshot_date`
- `ads_group_id`
- `product_sku`
- `allocation_rule`
- `allocation_weight_used`
- `allocated_ads_cost`
- `source_spent`
- `created_at`

## Regras de negocio

### Registro do ADS

O usuario nao deve mais planejar por SKU fisico quando o anuncio e compartilhado.

Ele deve planejar por grupo comercial.

Exemplo:

- Grupo: `Air Fryer 4.5L`
- Orcamento semanal: `R$ 1000`

Esse gasto representa o anuncio conjunto.

### Visualizacao na aba ADS

A aba ADS deve operar no nivel do grupo.

Ou seja:

- a mesa principal mostra o grupo comercial
- o usuario acompanha o gasto diario do grupo
- ACOS/TACOS diario e semanal sao mostrados no grupo

No detalhe expandido, podemos mostrar:

- dias da semana
- gasto
- pedidos ADS
- total
- ACOS
- TACOS

No futuro, opcionalmente:

- lista dos SKUs que compoem o grupo
- distribuicao prevista por SKU

### Alocacao para margem

A margem continua precisando de custo por SKU.

Entao o sistema precisa transformar:

- `gasto do grupo`

em:

- `gasto alocado por SKU`

Isso deve acontecer em uma etapa formal de distribuicao.

## Regras de distribuicao

### Regra inicial recomendada

`EQUAL_SPLIT`

Se um grupo possui 2 SKUs ativos:

- 50% para o SKU A
- 50% para o SKU B

Exemplo:

- gasto do grupo = `R$ 1000`
- 2 SKUs no grupo
- margem recebe:
  - SKU 127V = `R$ 500`
  - SKU 220V = `R$ 500`

### Regras futuras

Nao devemos hardcodar "divide por 2".

Devemos suportar regras configuraveis:

- `EQUAL_SPLIT`
- `BY_REVENUE`
- `BY_ORDERS`
- `BY_UNITS`
- `MANUAL_WEIGHT`

### Manual Weight

Para casos em que a distribuicao nao e simetrica:

- SKU A peso 0.7
- SKU B peso 0.3

Isso e salvo em `AdsProductGroupItem.allocation_weight`.

## Estrategia de integracao com margem

### O que a margem deve consumir

A aba de margem nao deve depender da logica de grupo.

Ela deve receber apenas:

- custo final alocado por SKU por dia

Ou seja:

1. ADS registra gasto no grupo
2. ADS calcula snapshots do grupo
3. ADS executa alocacao para SKUs
4. margem le custo alocado por SKU

### Beneficio

Isso desacopla os modulos:

- ADS pensa em grupo comercial
- margem pensa em SKU final

## Estrategia tecnica

### Fase 1. Modelagem

Criar novas tabelas:

- `ads_product_group`
- `ads_product_group_item`

Adicionar:

- `ads_group_id` em `ad_spend`
- `ads_group_id` em estruturas de audit/alocacao quando aplicavel

### Fase 2. Servico de grupo

Criar um servico dedicado, por exemplo:

- `ads_group_service.py`

Responsabilidades:

- CRUD de grupos
- vinculo de SKUs
- regra de alocacao
- validacoes

Validacoes minimas:

- um SKU nao pode pertencer a 2 grupos ativos iguais no mesmo canal/contexto sem decisao explicita
- pesos devem somar 1.0 em `MANUAL_WEIGHT`

### Fase 3. Evolucao do fluxo semanal

Alterar o planner semanal para trabalhar com grupo comercial.

Em vez de:

- selecionar SKU

Passa a:

- selecionar grupo ADS

Ou, durante transicao:

- permitir selecionar SKU ou grupo
- se SKU pertencer a grupo, o sistema sugere usar o grupo

### Fase 4. Snapshot por grupo

Evoluir `AdsSnapshotService` para:

- consolidar receita/pedidos dos SKUs filhos no nivel do grupo
- calcular ACOS/TACOS do grupo por dia

Importante:

- snapshot do grupo deve somar as vendas dos SKUs membros
- isso evita distorcao de performance quando 127V e 220V vendem em proporcoes diferentes

### Fase 5. Alocacao por SKU

Criar um servico, por exemplo:

- `ads_allocation_service.py`

Responsabilidades:

- receber gasto de um grupo em um dia
- identificar SKUs do grupo
- aplicar regra de distribuicao
- gravar em `AdsAllocationAudit`
- atualizar custo alocado consumivel pela margem

### Fase 6. Integracao com margem

Criar uma camada de leitura por SKU, a partir da alocacao.

Opcoes:

1. atualizar `Sale.real_ads_cost`
2. criar uma view/lookup de custo ADS por SKU-dia
3. manter ambos

Minha recomendacao:

- manter `Sale.real_ads_cost` para compatibilidade
- mas alimentar esse campo a partir da alocacao formal

## Decisoes que precisam ser fechadas

### 1. Nivel da mesa ADS

Minha recomendacao:

- a mesa ADS deve operar por grupo comercial

### 2. Regra inicial de distribuicao

Minha recomendacao:

- `EQUAL_SPLIT`

### 3. Distribuicao para margem

Minha recomendacao:

- custo por SKU calculado automaticamente a partir do grupo

### 4. Fonte da receita para ACOS/TACOS

Minha recomendacao:

- usar receita agregada dos SKUs membros do grupo

## Exemplo completo

Grupo:

- `AIR_FRYER_45L`

SKUs membros:

- `5002` 127V
- `5003` 220V

Semana:

- gasto ADS = `R$ 1000`

Snapshot do grupo:

- receita consolidada = `R$ 10.000`
- TACOS semana = `10%`
- ACOS semana = `10%` na regra simplificada atual

Alocacao:

- regra = `EQUAL_SPLIT`
- SKU 5002 recebe `R$ 500`
- SKU 5003 recebe `R$ 500`

Margem:

- produto 127V consome `R$ 500`
- produto 220V consome `R$ 500`

## Risco principal

O maior risco e tentar resolver isso por nome.

Exemplos que vao quebrar:

- voltagens diferentes
- kits
- bundles
- rebrands
- nomes comerciais inconsistentes

Por isso o agrupamento deve ser explicito e administravel.

## Recomendacao final

O proximo passo ideal e implementar essa ordem:

1. criar `AdsProductGroup` e `AdsProductGroupItem`
2. criar CRUD simples de grupos
3. fazer o planner semanal operar por grupo
4. calcular snapshot do grupo
5. distribuir custo por SKU com `EQUAL_SPLIT`
6. integrar a alocacao com margem

Esse desenho resolve o problema de 127V/220V sem gambiarra e prepara o sistema para qualquer outro caso em que varios SKUs compartilhem um mesmo anuncio.
