# Pareto Forecast Engine — contexto completo e handoff

**Status:** fundação implementada, validada e disponível em modo consultivo<br>
**Última atualização:** 2 de setembro de 2026<br>
**Commit desta etapa:** `1a0b888 feat(forecasting): add consultative decision layer`<br>
**Documento relacionado:** [PARETO_FORECAST_ENGINE_VISION.md](PARETO_FORECAST_ENGINE_VISION.md)

Este documento é o registro operacional do projeto. Ele explica por que o engine
existe, qual problema de negócio ele precisa resolver, o que já foi construído,
como o código funciona hoje, quais decisões foram tomadas, o que ainda não deve
ser considerado pronto e qual sequência deve ser seguida para chegar a produção.

---

## 1. Origem e contexto do projeto

O Pareto trabalha com vendas e com um cenário comercial bastante imprevisível.
Ao mesmo tempo, existe um planejamento forte sendo construído e uma quantidade
grande de dados disponíveis: histórico de vendas, produtos, compras, estoque,
marketplaces, canais, metas, anúncios, calendário e contexto operacional.

Também estamos criando agentes de IA para operar sobre o código do Pareto. Esses
agentes recebem muito contexto e conseguem consultar e combinar informações, mas
faltava um componente especializado em responder perguntas temporais, por exemplo:

- quanto provavelmente venderemos nas próximas semanas;
- quando um SKU ficará sem estoque;
- quanto comprar e quando comprar;
- quanto da meta é sustentado pelo histórico e quanto é uma ambição comercial;
- quanto de mídia pode ser ativada sem provocar ruptura ou destruir margem;
- quais cenários de venda, compra e caixa precisam de aprovação humana.

O objetivo não é adicionar mais um gráfico ao sistema. O objetivo é criar um motor
de previsão e decisão que transforme histórico e contexto operacional em evidência
reproduzível para vendas, compras, estoque, S&OP, financeiro, metas, ADS e agentes.

### 1.1 Tentativas anteriores

O Prophet e outros modelos foram testados, mas não produziram uma solução
satisfatória. Isso não significa que forecasting não seja viável. Indica que um
modelo isolado não resolve o problema completo quando faltam:

- histórico reconstruído em um calendário contínuo;
- distinção entre venda zero, período sem dado e período censurado por ruptura;
- tratamento de cancelamentos, devoluções, lançamentos e descontinuações;
- covariáveis de preço, promoção, calendário, estoque e mídia;
- backtesting temporal sem vazamento;
- intervalos de incerteza, e não apenas um número pontual;
- métricas de negócio, além de erro estatístico;
- integração com aprovação, auditoria e execução.

Por isso o projeto foi desenhado como um sistema de forecasting, e não como uma
troca de biblioteca.

---

## 2. O que aprendemos com TimesFM-3

Foram estudados:

- [repositório oficial do TimesFM](https://github.com/google-research/timesfm);
- [artigo do Google Research sobre TimesFM-3](https://research.google/blog/timesfm-3-a-zero-shot-foundation-model-for-multivariate-forecasting/).

O TimesFM-3 é uma referência arquitetural importante: um foundation model para
séries temporais, com suporte a previsão zero-shot, múltiplas séries e covariáveis,
incluindo quantis. Ele pode ser muito útil como benchmark para descobrir se um
modelo pré-treinado captura padrões que os baselines locais não capturam.

### 2.1 Decisão sobre copiar ou clonar

Não clonamos o TimesFM para dentro do engine produtivo e não usamos seus pesos no
Pareto. O que foi criado é uma implementação própria, com contrato de provider
substituível. Isso permite estudar e comparar TimesFM depois sem acoplar a aplicação
ao checkpoint ou às dependências de GPU.

A separação é intencional:

```text
Pareto Forecast Engine
├── contratos próprios
├── dados e regras do Pareto
├── baselines estatísticos
├── backtesting e métricas
├── política de estoque
└── adapters futuros de modelos externos
```

### 2.2 Licença e uso comercial

O código-fonte do repositório do Google e os pesos pré-treinados são objetos
diferentes. O código pode ter uma licença permissiva, enquanto o checkpoint pode
ter restrições próprias. O entendimento registrado para esta etapa é que os pesos
públicos do TimesFM-3 estão destinados a uso não comercial/não produtivo.

O fato de o Pareto ser um sistema fechado e não publicar o código não remove uma
restrição de uso dos pesos. Se um resultado do checkpoint alimentar uma decisão
comercial, de compra, venda, meta ou orçamento, isso pode continuar sendo uso
produtivo/comercial.

Portanto:

- o TimesFM-3 pode ser instalado em um laboratório de pesquisa separado;
- seus resultados podem ser comparados com os baselines sob a licença permitida;
- ele não deve ser promovido para decisões reais sem confirmação da licença e/ou
  autorização comercial adequada;
- o Pareto pode usar o mesmo padrão de arquitetura, contratos e avaliação para um
  modelo próprio ou para outro modelo com licença produtiva.

O arquivo de licença deve ser revalidado no momento de qualquer instalação,
download de checkpoint ou decisão de produção. Este documento não substitui uma
revisão jurídica.

### 2.3 Por que não começar pelo TimesFM

Um foundation model não corrige dados ruins. Antes de medir ganho de um transformer,
precisamos responder:

1. a série de demanda está correta;
2. os períodos sem venda são realmente zeros ou são lacunas;
3. as rupturas estão identificadas;
4. o horizonte é útil para compras e S&OP;
5. o baseline atual é difícil de superar;
6. o resultado melhora uma decisão mensurável.

A estratégia atual é amadurecer o motor próprio, gerar um benchmark real e só então
adicionar TimesFM como provider de pesquisa.

---

## 3. Objetivo do Pareto Forecast Engine

### 3.1 Objetivo técnico

Construir uma camada de previsão desacoplada do FastAPI, do banco e de qualquer
biblioteca de modelo específica, capaz de:

- receber uma série histórica validada;
- produzir previsão pontual e distribuição por quantis;
- comparar providers sob as mesmas janelas temporais;
- medir erro fora da amostra sem vazamento;
- carregar séries reais de uma empresa/tenant;
- transformar a distribuição em recomendações consultivas;
- manter versão, origem, parâmetros e evidências para auditoria;
- permitir que agentes consultem o resultado com contratos estáveis.

### 3.2 Objetivo de negócio

O engine deve ajudar o Pareto a tomar melhores decisões em quatro camadas:

```text
dados históricos + contexto operacional
                ↓
previsão probabilística
                ↓
cenários e impactos
                ↓
recomendação consultiva
                ↓
aprovação humana e execução auditada
```

Casos prioritários:

1. **Compras e reposição:** prever consumo, cobertura, risco de ruptura e quantidade
   sugerida.
2. **S&OP:** combinar demanda, estoque, compras em trânsito, capacidade e caixa.
3. **Vendas:** gerar uma linha de base realista para metas e alertar desvios.
4. **Financeiro:** simular impacto de excesso, ruptura, capital parado e caixa.
5. **ADS:** limitar campanhas por estoque, margem e capacidade; a parte causal ainda
   não está implementada.
6. **Agentes:** permitir que a IA consulte previsão, compare modelos, explique risco
   e prepare uma decisão para aprovação.

### 3.3 O que o engine não deve fazer sozinho

Na fase atual, o engine não deve:

- criar pedido de compra;
- alterar estoque;
- alterar meta de vendedor;
- aumentar orçamento de ADS;
- escolher automaticamente um modelo para produção;
- mascarar falhas de dados ou provider;
- tratar uma previsão como verdade determinística;
- executar uma decisão financeira sem autoridade e aprovação.

O sistema deve apresentar evidência, incerteza, contexto e recomendação. A execução
é uma camada posterior, com regras de autorização e auditoria.

---

## 4. Estado atual em uma frase

O Pareto já possui um **núcleo consultivo executável e tenant-scoped**, com quatro
providers estatísticos, backtesting, ranking de providers e uma primeira política de
reposição sem efeitos colaterais; ainda não possui persistência de forecasts,
worker, dados reais validados em escala, covariáveis futuras, TimesFM integrado ou
execução automática de compras.

Esse é um protótipo técnico maduro para iniciar piloto e avaliação com dados reais,
mas ainda não é o motor produtivo final.

---

## 5. O que foi implementado

### 5.1 Localização

O código está em:

```text
backend/app/modules/forecasting/
```

Os testes estão em:

```text
backend/tests/test_forecasting_engine.py
backend/tests/test_forecasting_providers.py
backend/tests/test_forecasting_selection.py
backend/tests/test_forecasting_decision_engine.py
backend/tests/test_forecasting_api.py
```

O router foi registrado em:

```text
backend/app/main.py
```

### 5.2 Contratos de domínio

#### `schemas.py`

`ForecastRequest` é o contrato comum que qualquer provider recebe. Ele contém:

- `target`: vetor histórico unidimensional;
- `horizon`: quantidade de períodos futuros;
- `quantiles`: níveis solicitados, por padrão P10 a P90;
- `series_id`: SKU ou identificador da série;
- `frequency`: `D`, `W` ou `M` em termos de uso do engine;
- `as_of`: data de referência opcional;
- `past_covariates`: covariáveis históricas opcionais;
- `future_covariates`: covariáveis conhecidas para histórico + horizonte;
- `metadata`: proveniência e contexto livre.

O contrato rejeita horizonte inválido, série vazia, infinitos, quantis fora de
`(0, 1)`, quantis não crescentes e covariáveis com tamanho incorreto. Valores
ausentes finitos/não infinitos podem permanecer no alvo para que cada provider
aplique sua própria política de imputação.

`ForecastResult` valida e devolve:

- provider e versão do modelo;
- horizonte;
- previsão pontual;
- níveis de quantil;
- matriz de previsão por quantil;
- `series_id`;
- metadados de execução.

Os quantis são obrigatoriamente não decrescentes por período. Isso impede que um
provider retorne P90 abaixo de P50 sem que o problema apareça no contrato.

### 5.3 Providers disponíveis

O `ForecastEngine` registra providers por nome e não conhece detalhes do modelo.
Os providers atuais são:

| Provider | Função atual | Limite conhecido |
|---|---|---|
| `seasonal_naive` | Repete o último ciclo sazonal | O período sazonal precisa ser calibrado por granularidade/SKU |
| `moving_average` | Repete a média da janela recente | Reage mal a mudanças estruturais e promoções |
| `ets` | Exponential smoothing/Holt via statsmodels | Não usa covariáveis; fallback em históricos/ajustes instáveis |
| `croston_sba` | Baseline para demanda intermitente | Não modela calendário, promoções ou dependência entre SKUs |

Detalhes da implementação:

- os baselines interpolam lacunas com política explícita;
- previsões negativas são protegidas;
- intervalos são derivados de resíduos históricos ou escala de fallback;
- ETS pode desabilitar sazonalidade quando não há dois ciclos completos;
- Croston-SBA separa tamanho de demanda positiva e intervalo entre eventos;
- uma falha de provider não precisa derrubar a comparação inteira.

O default atual do engine é:

```text
seasonal_naive → moving_average → ets → croston_sba
```

Observação importante: `SeasonalNaiveProvider` usa período padrão 7, adequado como
default de uma série diária. Para uma série semanal de vendas, o piloto precisa
testar explicitamente períodos como 4, 13 ou 52, conforme o negócio. A API ainda
não expõe parâmetros específicos do provider; isso é uma pendência antes de
produção.

### 5.4 Séries e calendário

#### `series.py`

`DemandSeries` representa uma série contínua e preserva:

- datas em ordem crescente;
- valores agregados;
- máscara `observed`;
- flags de `stockout` (`True`, `False` ou `None`);
- frequência;
- metadados.

`aggregate_demand_series` agrega `SalesDemandRecord` por SKU e suporta calendários
diário, semanal e mensal. Períodos sem registro podem ser emitidos como zero com
`observed=False`. Um registro que realmente informa quantidade zero permanece com
`observed=True`.

Essa diferença é necessária: uma semana sem venda pode ser uma demanda zero, uma
falha de integração ou uma ruptura que censurou a demanda.

Também foi implementada `future_periods`, que calcula as datas futuras imediatamente
após o último período histórico para alimentar recomendações e visualizações.

### 5.5 Acesso aos dados

#### `repository.py`

O repositório é assíncrono e recebe `AsyncSession` e `company_id`. Ele aplica
isolamento por tenant e:

- prioriza `SaleItem` normalizado;
- usa o JSON legado de vendas apenas como fallback para registros antigos;
- normaliza status, quantidade, SKU, canal e datas;
- exclui status terminais por padrão;
- lê `InventoryItemHistory` para enriquecer a série com disponibilidade/ruptura;
- retorna apenas a empresa solicitada.

O repositório hoje lê a base local existente. Ainda não existe uma tabela de
snapshot temporal que permita reproduzir exatamente “o que o sistema sabia” em uma
data passada.

### 5.6 Métricas

#### `metrics.py`

O engine calcula:

- **WAPE:** erro absoluto ponderado pela demanda;
- **MASE:** erro escalado contra um baseline ingênuo;
- **viés normalizado:** tendência sistemática de subestimar ou superestimar;
- **pinball loss:** qualidade dos quantis;
- **cobertura P10–P90:** frequência em que o observado fica dentro do intervalo.

Essas métricas são evidência estatística. Ainda precisamos associá-las a custos de
ruptura, excesso, margem, caixa e nível de serviço para decidir se um modelo é bom
para o negócio.

### 5.7 Backtesting

#### `backtesting.py`

`rolling_backtest` usa janelas rolling-origin com janela expansiva. Em cada fold,
o provider recebe somente `values[:origin]` e precisa prever os próximos períodos.
O observado posterior só é usado para avaliação.

Isso cria a primeira proteção formal contra vazamento temporal. O backtest ainda
precisa ser executado com dados reais, snapshots “as of” e regras de promoções/
rupturas para ter valor de decisão.

### 5.8 Comparação e seleção

#### `selection.py`

`compare_providers` executa os candidatos nos mesmos folds e devolve:

- avaliação por provider;
- status `completed` ou `failed`;
- erro textual de candidatos que falharam;
- métricas agregadas;
- score e rank;
- provider selecionado como melhor evidência disponível.

O ranking pondera, por padrão:

| Métrica | Peso |
|---|---:|
| WAPE | 0,40 |
| MASE | 0,25 |
| Pinball loss | 0,25 |
| Viés absoluto | 0,10 |
| Erro de cobertura | 0,15 |

Os pesos são normalizados entre as métricas válidas. Um provider que falha não é
silenciosamente removido do relatório. O campo `selected_provider` é uma indicação
consultiva, não uma promoção automática para produção.

### 5.9 Serviço de aplicação

#### `service.py`

`ForecastService` combina série, engine e backtest em `ForecastRun`. Também oferece:

- `forecast_series` para uma série já preparada;
- `forecast_from_repository` para carregar um SKU do tenant;
- `compare_series` para comparar providers;
- `compare_from_repository` para comparar usando a base;
- `recommend_purchase` para gerar recomendação sem persistir nada.

`ForecastRun` contém série, resultado, backtest opcional e metadados de cobertura.
`ForecastComparisonRun` contém série, ranking e metadados.

### 5.10 Motor de decisão consultivo

#### `decision_engine.py`

`InventoryPolicy` recebe:

- `current_stock`;
- `lead_time_periods`;
- `review_periods`;
- `service_level`;
- `min_order_quantity`;
- `order_multiple`;
- `inbound_by_period`.

`recommend_purchase` calcula:

1. janela de proteção = lead time + período de revisão;
2. estoque disponível acumulando entradas em trânsito;
3. demanda esperada usando previsão pontual;
4. demanda de serviço usando o quantil correspondente ao nível de serviço;
5. estoque de segurança;
6. posição de estoque;
7. quantidade bruta faltante;
8. arredondamento por MOQ e múltiplo logístico;
9. probabilidade aproximada de ruptura;
10. primeiro período e data provável de ruptura.

Status possíveis:

- `covered`: cobertura suficiente, quantidade sugerida zero;
- `order_recommended`: há quantidade sugerida e aprovação requerida;
- `insufficient_horizon`: o horizonte é menor que a janela de proteção.

Se o horizonte não cobrir o lead time + revisão, o motor não inventa a cauda: ele
marca a recomendação como insuficiente. Se a entrada em trânsito tiver mais valores
que o horizonte, a requisição é rejeitada.

A recomendação é um objeto de leitura. Nenhum pedido, estoque, meta ou orçamento é
gravado.

Limitações atuais da decisão:

- o lead time é determinístico em número de períodos;
- entradas em trânsito são informadas manualmente na requisição;
- o risco de ruptura é uma aproximação interpolada dos quantis;
- não há otimização conjunta de vários SKUs;
- não há restrição de caixa, capacidade, fornecedor ou lote econômico;
- não há custo de ruptura/excesso parametrizado;
- não há aprovação ou criação de pedido nesta camada.

---

## 6. API atual

O router foi incluído em `app.main` com o prefixo configurado em
`settings.API_V1_STR`. No deployment atual, o contrato é:

```text
POST /api/v1/forecasting/forecast
POST /api/v1/forecasting/compare
POST /api/v1/forecasting/recommendation
GET  /api/v1/forecasting/providers
```

### 6.1 Segurança e tenant

O `company_id` não vem no corpo. A rota extrai a empresa ativa do contexto de
autenticação e usa `get_tenant_db` para abrir a sessão no schema correto.

Isso evita que um agente ou usuário tente consultar outra empresa apenas trocando um
campo do JSON. A rota falha com HTTP 400 quando não há empresa ativa e converte
erros de validação do provider/repositório em respostas corrigíveis.

### 6.2 `POST /forecasting/forecast`

Recebe:

```json
{
  "sku": "SKU-001",
  "start_date": "2026-01-01",
  "end_date": "2026-06-30",
  "horizon": 12,
  "provider": "ets",
  "frequency": "W",
  "channel": "Loja",
  "quantiles": [0.1, 0.5, 0.9],
  "run_backtest": true,
  "min_train_size": 12,
  "step": 1
}
```

Devolve a série carregada, o forecast, o backtest quando houver histórico
suficiente e os metadados de cobertura/proveniência.

### 6.3 `POST /forecasting/compare`

Recebe a mesma janela histórica e uma lista de providers:

```json
{
  "sku": "SKU-001",
  "start_date": "2026-01-01",
  "end_date": "2026-06-30",
  "horizon": 12,
  "providers": ["seasonal_naive", "moving_average", "ets", "croston_sba"],
  "frequency": "W",
  "target_coverage": 0.8
}
```

Devolve ranking, score, métricas, status e erros dos candidatos. O endpoint é
evidência para o agente/planner; não muda o provider default global.

### 6.4 `POST /forecasting/recommendation`

Combina o forecast com uma política de estoque:

```json
{
  "sku": "SKU-001",
  "start_date": "2026-01-01",
  "end_date": "2026-06-30",
  "horizon": 12,
  "provider": "ets",
  "frequency": "W",
  "current_stock": 18,
  "lead_time_periods": 4,
  "review_periods": 1,
  "service_level": 0.9,
  "min_order_quantity": 10,
  "order_multiple": 5,
  "inbound_by_period": [0, 0, 10, 0, 0]
}
```

O agente/planner verá, entre outros campos:

- `status`;
- `suggested_quantity`;
- `stock_position`;
- `expected_demand`;
- `service_level_demand`;
- `safety_stock`;
- `stockout_probability`;
- `likely_stockout_period` e `likely_stockout_date`;
- `requires_approval`;
- metadados da política usada.

### 6.5 `GET /forecasting/providers`

Retorna os providers habilitados e suas versões para que a interface e os agentes
descubram capacidades sem manter uma lista hard-coded.

### 6.6 O que um usuário veria

No piloto de compras/S&OP, a experiência esperada é uma tela ou resposta de agente
com:

```text
SKU: SKU-001
Modelo: ETS 1.0.0
Histórico: 52 semanas
Previsão: P50 por semana
Faixa: P10–P90
Backtest: WAPE, MASE, viés e cobertura
Estoque atual: 18
Estoque em trânsito: 10
Risco de ruptura: 37%
Data provável: semana de 12/07/2026
Recomendação: comprar 25 unidades
Estado: requer aprovação humana
```

Os números acima são apenas uma ilustração de interface; não são uma previsão real
nem devem ser usados como dados de negócio.

---

## 7. Exemplos de uso futuro

### 7.1 Compras

O agente consulta um SKU, compara os providers e solicita uma recomendação. O
planner recebe uma quantidade arredondada, cobertura, risco e explicação dos dados
usados. Se aprovar, uma camada de compras — ainda não implementada — poderá criar ou
atualizar o pedido.

### 7.2 S&OP

O usuário compara cenário base, aumento de promoção e atraso de fornecedor. Cada
cenário deve gerar um forecast versionado e mostrar impacto em estoque, ruptura,
receita e caixa. A camada de cenários ainda não está implementada.

### 7.3 Construção de metas de vendas

O forecast pode servir como base estatística da meta. A meta final deve separar:

- baseline esperado;
- crescimento deliberado;
- capacidade comercial;
- estoque disponível;
- campanhas e lançamentos;
- grau de confiança.

Essa funcionalidade ainda não está conectada ao módulo de metas. Não se deve
transformar P50 automaticamente em meta.

### 7.4 ADS

O forecast pode informar quanto de demanda e estoque estão disponíveis para uma
campanha. Porém, previsão de venda não é prova de causalidade da mídia. Para
recomendar orçamento, o Pareto precisará de curvas de resposta, experimentos,
holdout ou métodos causais. O motor atual não recomenda orçamento de ADS.

### 7.5 Agentes de IA

Os agentes poderão:

1. identificar o SKU e a janela corretos;
2. chamar `/forecast`;
3. chamar `/compare` quando houver dúvida sobre o provider;
4. chamar `/recommendation` com política aprovada;
5. explicar risco, cobertura e incerteza;
6. pedir aprovação humana;
7. registrar a decisão e o override em uma camada futura.

O agente não deve inferir que “recomendação” significa “executar compra”. Esse limite
precisa permanecer explícito no contrato e nas permissões.

---

## 8. O que ainda falta

### 8.1 Dados e qualidade

- selecionar aproximadamente 20 SKUs representativos para o piloto;
- validar quantidade líquida por SKU no ERP e na base local;
- reconciliar venda, item, cancelamento, devolução e status terminal;
- medir cobertura de histórico por SKU/canal;
- definir calendário oficial de dia/semana/mês;
- validar flags de ruptura e indisponibilidade;
- identificar lançamentos, descontinuações e mudanças de sortimento;
- incluir compras em trânsito e recebimentos com data prevista;
- incluir preço, desconto, promoção, feriado e eventos futuros conhecidos;
- definir o tratamento de marketplace, canal, região e estoque compartilhado;
- criar snapshots temporais “as of” para evitar reconstrução retrospectiva enganosa.

### 8.2 Avaliação real

- executar backtest com dados reais dos SKUs piloto;
- comparar contra o processo de planejamento atual;
- calcular erro por horizonte, canal, categoria e regime de demanda;
- medir cobertura dos intervalos, não apenas P50;
- medir custo de ruptura, excesso, obsolescência, margem e caixa;
- definir limiares mínimos de qualidade;
- criar relatório de promoção, fallback e ausência de histórico;
- decidir quando um resultado é “insuficiente” e deve ser encaminhado ao humano.

### 8.3 Maturidade do engine

- permitir parâmetros de provider por série/segmento, principalmente sazonalidade;
- suportar múltiplos SKUs em lote;
- adicionar covariáveis históricas e futuras ao fluxo real;
- incorporar calendário de promoções e eventos;
- tratar lead time probabilístico;
- simular distribuições, em vez de aproximar risco apenas por quantis;
- criar ensemble ou seleção por segmento quando comprovadamente melhor;
- persistir versão de código, parâmetros e origem de dados;
- definir um model registry com status de pesquisa, piloto e produção.

### 8.4 Persistência e operação

Ainda faltam entidades e worker para persistir:

```text
forecast_run
forecast_series
forecast_point
forecast_model
forecast_metric
forecast_scenario
forecast_decision
forecast_override
forecast_data_snapshot
```

Também faltam:

- job agendado por frequência e tenant;
- cache de resultado para a API;
- retentativa e observabilidade do worker;
- alerta quando o dado está atrasado ou o provider falha;
- comparação entre forecast anterior e realizado posterior;
- trilha de auditoria de quem aprovou, alterou ou rejeitou.

### 8.5 Decisão comercial

O motor de recomendação ainda não conhece:

- orçamento disponível;
- capacidade de armazenagem;
- capacidade de fornecedor;
- lead time probabilístico;
- lote econômico;
- margem e prioridade de produto;
- substitutos e produtos complementares;
- restrições de caixa;
- política de aprovação por valor/risco.

Sem essas regras, `suggested_quantity` é uma sinalização estatística, não um pedido
de compra ótimo.

### 8.6 TimesFM e modelos avançados

- criar ambiente de pesquisa isolado;
- fixar versão do repositório e dependências;
- confirmar licença atual do código e do checkpoint;
- baixar checkpoint apenas no ambiente autorizado;
- implementar `TimesFM3ResearchProvider` atrás de feature flag;
- mapear o contrato Pareto para o formato do TimesFM;
- testar série univariada, multivariada e covariáveis;
- comparar com baselines nos mesmos folds;
- medir custo/latência/infraestrutura;
- decidir entre provider licenciado, modelo próprio ou não adoção.

---

## 9. Roadmap recomendado

### Fase 0 — piloto e alinhamento

1. Escolher os 20 SKUs e os usuários responsáveis.
2. Definir horizonte inicial, recomendado em 26 semanas para compras/S&OP.
3. Definir granularidade inicial, recomendada em semanas.
4. Documentar custo de ruptura, excesso e caixa.
5. Definir aprovação e o que os agentes podem apenas consultar.

### Fase 1 — dados reproduzíveis

1. Criar dataset “as of” por execução.
2. Reconciliar `SaleItem`, vendas legadas e status.
3. Validar estoque e rupturas.
4. Adicionar compras em trânsito.
5. Adicionar preço, promoções e calendário.
6. Produzir relatório de qualidade por SKU.

### Fase 2 — benchmark estatístico

1. Rodar seasonal naive com parâmetros por frequência.
2. Rodar média móvel, ETS e Croston-SBA.
3. Executar rolling backtest.
4. Medir métricas estatísticas e de negócio.
5. Comparar contra o planejamento atual.
6. Definir um champion por segmento, se a evidência justificar.

### Fase 3 — decisão consultiva

1. Persistir forecasts e snapshots.
2. Exibir P10/P50/P90 e risco de ruptura.
3. Exibir recomendação de reposição.
4. Adicionar override humano com justificativa.
5. Coletar feedback do planner.
6. Medir forecast realizado versus previsão.

### Fase 4 — laboratório TimesFM/modelos avançados

1. Instalar TimesFM apenas no laboratório permitido.
2. Implementar adapter sem alterar contratos do Pareto.
3. Rodar comparação nos mesmos folds e datasets.
4. Avaliar covariáveis e multivariado.
5. Verificar licença, custo e latência.
6. Não promover automaticamente o resultado.

### Fase 5 — execução controlada

1. Incorporar caixa, fornecedor, capacidade e margem.
2. Definir políticas de aprovação por risco/valor.
3. Permitir geração de pedido somente após aprovação.
4. Auditar a decisão e o resultado realizado.
5. Liberar gradualmente por empresa, categoria e provider.

### Fase 6 — metas e ADS

1. Usar forecast como baseline de metas, sem substituir julgamento comercial.
2. Separar crescimento intencional da demanda esperada.
3. Adicionar camada causal/experimental para ADS.
4. Limitar mídia por estoque, margem e capacidade.
5. Medir incrementalidade após as campanhas.

---

## 10. Critérios para considerar o engine maduro

O motor só deve ser promovido para produção quando conseguir, por decisão relevante:

1. reconstruir os dados usados com snapshot e timestamp;
2. mostrar a previsão e a faixa de incerteza;
3. informar provider, versão, parâmetros e cobertura do histórico;
4. comparar contra um baseline simples;
5. medir desempenho fora da amostra;
6. mostrar impacto em ruptura, excesso, caixa ou margem;
7. explicar quando o horizonte/dado é insuficiente;
8. registrar recomendação, aprovação, override e responsável;
9. comparar previsto versus realizado depois do período;
10. bloquear automaticamente decisões fora da política autorizada.

Uma métrica estatística melhor não é suficiente se a decisão comercial piorar.

---

## 11. Validação realizada nesta etapa

Foram executados:

```text
34 testes focados de forecasting: aprovados
114 testes da suíte completa do backend: aprovados
Ruff format --check: aprovado
Ruff check: aprovado
compileall do módulo forecasting: aprovado
OpenAPI: quatro rotas de forecasting confirmadas
```

Os warnings da suíte são avisos de depreciação já existentes em outras áreas do
backend; não impediram a execução e não foram alterados nesta etapa.

### 11.1 Commit

O commit contém somente:

- documentação raiz do engine;
- integração do router em `backend/app/main.py`;
- módulo `backend/app/modules/forecasting/`;
- testes específicos do forecasting.

Commit:

```text
1a0b888 feat(forecasting): add consultative decision layer
```

As outras alterações que estavam no worktree foram preservadas e não entraram no
commit. Nenhum push foi feito.

---

## 12. Próxima ação recomendada

A próxima ação de maior valor não é instalar um transformer. É executar o engine com
dados reais dos 20 SKUs piloto e produzir um relatório com:

- histórico semanal;
- períodos observados e lacunas;
- rupturas identificadas;
- baseline de cada provider;
- P10/P50/P90;
- erro por horizonte;
- cobertura dos intervalos;
- estoque projetado;
- risco de ruptura;
- recomendação de compra simulada;
- impacto de excesso e ruptura;
- comparação com a decisão humana atual.

Esse relatório dirá se o problema restante é qualidade de dados, política de
estoque, provider estatístico ou necessidade real de um modelo avançado. Só depois
dele devemos decidir se TimesFM-3, outro foundation model ou um
`ParetoMultivariateProvider` próprio é a melhor próxima peça.
