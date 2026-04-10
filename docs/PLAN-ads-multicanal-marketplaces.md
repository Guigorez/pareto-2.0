# Plano Técnico: ADS Multicanal por Marketplace

## Objetivo

Evoluir a aba ADS do modelo atual:

- `produto/grupo -> semana -> dias`

para o modelo operacional real:

- `produto/grupo -> marketplace -> dias`

sem transformar a mesa em uma grade poluída ou difícil de operar.

---

## Princípio de UX

Marketplace não deve virar coluna fixa da grade principal.

O fluxo visual recomendado é hierárquico:

1. linha principal do `produto/grupo comercial`
2. sublinhas de `marketplaces`
3. detalhe diário de cada marketplace

### Estrutura visual

- Linha principal:
  - produto/grupo
  - orçamento total da semana
  - gasto total da semana
  - uso
  - pedidos ads
  - pedidos totais
  - ACOS semana
  - TACOS semana

- Ao expandir o produto:
  - Mercado Livre
  - Amazon
  - Shopee
  - Site

- Cada marketplace mostra consolidado semanal:
  - orçamento
  - gasto
  - uso
  - pedidos ads
  - pedidos totais
  - ACOS
  - TACOS

- Ao expandir o marketplace:
  - dias da semana com gasto, pedidos, total, ACOS e TACOS

Isso preserva clareza e evita “explodir” a tabela horizontalmente.

---

## Modelo de negócio

ADS deve passar a operar por:

- `grupo comercial`
- `marketplace`
- `data`

### Regra central

Planejamento e execução não são mais apenas por produto/semana.
Passam a ser por:

- `grupo comercial + marketplace + semana`

e o detalhe diário por:

- `grupo comercial + marketplace + dia`

### Exemplo

Produto comercial:

- `Air Fryer 4.5L`

Planejamento semanal:

- Mercado Livre: `R$ 700`
- Amazon: `R$ 300`

Execução diária:

- Mercado Livre / quinta: `R$ 120`
- Amazon / quinta: `R$ 45`

Consolidado da linha principal:

- orçamento total: `R$ 1.000`
- gasto total: `R$ 165`

---

## Banco de dados

## Estado atual

Hoje existe campo `marketplace` em parte da estrutura, mas a regra de negócio ainda colapsa quase tudo em `GLOBAL`.

Também existe uso histórico de `channel`, porém o comportamento real ainda não é multicanal.

## Decisão recomendada

Padronizar `marketplace` como eixo operacional da ADS.

`channel` pode continuar existindo por compatibilidade, mas a lógica de UI e consolidação deve usar `marketplace`.

## Mudanças necessárias

### 1. `ad_spend`

Passar a garantir unicidade por:

- `company_id`
- `ads_group_id` ou `product_sku`
- `marketplace`
- `spend_date`

Hoje a unicidade ainda está centrada em:

- `product_sku`
- `channel`
- `spend_date`

Isso precisa ser revisto para não colidir gasto de marketplaces diferentes no mesmo dia.

### 2. `ads_daily_snapshots`

Persistir snapshot por:

- `snapshot_date`
- `ads_group_id`
- `marketplace`

e não apenas por SKU/canal agregado.

### 3. `ads_safety_profile`

O buffer pode existir em dois níveis:

- por SKU/grupo geral
- por SKU/grupo + marketplace

### Recomendação

Começar com:

- `grupo + marketplace`

porque taxa de cancelamento e comportamento comercial podem variar bastante por marketplace.

---

## Backend

## Fase 1: parar de forçar `GLOBAL`

Hoje `AdsService.upsert_batch()` ainda força:

- `channel = "GLOBAL"`

Essa é a primeira limitação a ser removida.

Precisamos:

- aceitar `marketplace` real no payload
- manter `channel` apenas como fallback legado

## Fase 2: weekly grid hierárquico

Criar uma nova resposta para a mesa semanal, algo como:

```ts
type AdsWeeklyMarketplaceDay = {
  date: string
  budget: number
  spent: number
  orders_with_ads: number
  total_orders: number
  acos?: number
  tacos?: number
}

type AdsWeeklyMarketplaceRow = {
  marketplace: string
  weekly_budget: number
  weekly_spent: number
  weekly_acos?: number
  weekly_tacos?: number
  total_orders_with_ads: number
  total_orders: number
  days: AdsWeeklyMarketplaceDay[]
}

type AdsWeeklyProductRow = {
  ads_group_id?: number
  product_sku: string
  product_name?: string
  member_skus: string[]
  weekly_budget: number
  weekly_spent: number
  weekly_acos?: number
  weekly_tacos?: number
  total_orders_with_ads: number
  total_orders: number
  marketplaces: AdsWeeklyMarketplaceRow[]
}
```

Ou seja:

- a API deixa de entregar uma lista plana de dias por produto
- passa a entregar marketplaces dentro do produto

## Fase 3: cálculo de receita por marketplace

Boa notícia:

o sistema já separa pedidos e faturamento por marketplace na aba sales.

Então a lógica deve cruzar:

- `Sale.channel` / campo derivado do marketplace
- `items`
- `grupo comercial`
- `spend marketplace`

para calcular:

- receita total do grupo naquele marketplace
- receita atribuída a ads naquele marketplace

### Fórmulas

- `TACOS = gasto_ads_marketplace / receita_total_marketplace`
- `ACOS = gasto_ads_marketplace / receita_com_ads_marketplace`

Se a receita com ads ainda for estimada:

- usar proporção de `orders_with_ads / total_orders`

mas agora sempre dentro do recorte do marketplace.

## Fase 4: exportação Excel

Atualizar a exportação já criada para refletir a nova hierarquia:

- Produto
  - resumo semanal total
- Marketplace
  - subtotal semanal
- Dias
  - detalhe diário

Isso mantém a planilha próxima da reunião com superiores e da operação do time.

---

## Frontend

## Estrutura recomendada

### Linha principal

Permanece com:

- produto
- orçamento total
- gasto total
- uso
- ads
- total
- ACOS semana
- TACOS semana

### Primeiro expandido

Mostra marketplaces como linhas:

- Mercado Livre
- Amazon
- Shopee

Cada uma com:

- orçamento
- gasto
- uso
- ads
- total
- ACOS
- TACOS

### Segundo expandido

Mostra os dias daquele marketplace.

## Filtros úteis

Adicionar no topo:

- filtro por marketplace
- filtro por produto
- filtro “somente marketplaces com gasto”

---

## Integração com margem

Essa parte é crítica.

### Regra recomendada

O custo de ads deve continuar sendo alocado por SKU para margem, mas agora com origem explícita:

- grupo comercial
- marketplace
- dia

### Exemplo

Grupo:

- Air Fryer 4.5L

Marketplace:

- Mercado Livre

Gasto:

- R$ 1.000

SKUs do grupo:

- 5002
- 5003

Regra de alocação:

- `equal_split`

Margem recebe:

- SKU 5002 / Mercado Livre / dia: R$ 500
- SKU 5003 / Mercado Livre / dia: R$ 500

Isso permite no futuro:

- margem por SKU
- margem por marketplace
- margem consolidada real

---

## Ordem ideal de implementação

### Etapa 1

Refatorar persistência ADS para parar de colapsar em `GLOBAL`.

### Etapa 2

Salvar e consultar planejamento semanal por `grupo + marketplace`.

### Etapa 3

Refatorar `weekly-grid` para resposta hierárquica por marketplace.

### Etapa 4

Refazer a UI expandida em dois níveis:

- produto
- marketplace
- dias

### Etapa 5

Atualizar exportação Excel com a nova estrutura.

### Etapa 6

Atualizar distribuição para margem considerando marketplace.

---

## Riscos

### 1. Duplicidade de gasto

Se a unicidade continuar por SKU/dia sem marketplace, um gasto pode sobrescrever outro.

### 2. Receita mal atribuída

Se o mapeamento de marketplace em `sales` não estiver consistente, ACOS/TACOS por marketplace ficam distorcidos.

### 3. Poluição visual

Se marketplace virar coluna fixa, a mesa perde legibilidade.

### 4. Exportação divergente

Se o Excel continuar no modelo antigo, a equipe perde confiança na aba.

---

## Decisão final recomendada

Implementar ADS multicanal com esta hierarquia:

- `grupo comercial`
- `marketplace`
- `dia`

e com esta UX:

- produto consolidado na linha principal
- marketplaces no primeiro expandido
- dias no segundo expandido

Esse é o desenho mais fiel à operação, escalável para vários canais e compatível com margem, exportação e analytics.
