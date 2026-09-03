# Pareto Forecast Engine — visão, contexto e plano de execução

**Status:** documento de visão, contexto e acompanhamento da implementação
**Data:** 2 de setembro de 2026
**Nome de trabalho:** Pareto Forecast Engine ("Pareto Time" pode ser avaliado como nome de produto)  
**Escopo:** previsão para vendas, compras, S&OP, estoque, financeiro, metas, ADS e agentes de IA

---

## 1. Resumo executivo

O Pareto possui dados operacionais abundantes e está construindo uma camada forte de planejamento e agentes de IA. A lacuna central é um motor probabilístico de previsão que transforme o histórico e o contexto operacional em futuros possíveis, mensuráveis e auditáveis.

O objetivo não é adicionar apenas um gráfico de forecast. O objetivo é criar o **sistema nervoso preditivo do Pareto**:

- prever demanda por SKU, família, canal e período;
- calcular faixas de incerteza, e não somente um valor único;
- projetar estoque, ruptura, receita, margem e caixa;
- apoiar quantidade e momento de compras;
- construir metas comerciais coerentes com demanda e alavancas disponíveis;
- simular o impacto de preço, promoções e orçamento de ADS;
- fornecer aos agentes um contexto numérico confiável sobre o futuro;
- registrar a origem, versão, confiança e qualidade de cada previsão.

A recomendação é construir agora a infraestrutura de dados, backtesting, armazenamento e integração, mantendo o modelo desacoplado. O primeiro caso de uso deve ser **previsão semanal de demanda para compras e S&OP**, inicialmente em modo consultivo.

O TimesFM-3, do Google Research, é uma referência arquitetural muito relevante e deve ser usado como benchmark de pesquisa. Entretanto, os pesos pré-treinados públicos do TimesFM-3 possuem licença não comercial e não devem alimentar decisões reais do Pareto sem licença comercial. O código-fonte Apache-2.0 pode ser estudado, adaptado e utilizado para criar uma implementação e pesos próprios.

---

## 2. Por que este projeto existe

O cenário comercial do Pareto é inerentemente imprevisível e multivariado. As vendas não são explicadas somente pelo próprio histórico:

- indisponibilidade de estoque reduz vendas observadas sem necessariamente reduzir demanda;
- preço e promoções alteram conversão e volume;
- investimento em ADS muda exposição e aquisição;
- produtos relacionados podem competir, substituir-se ou vender em conjunto;
- marketplace, canal e calendário comercial mudam o comportamento;
- compras e importações possuem lead times longos e incertos;
- metas comerciais podem influenciar ações, mas não representam demanda real;
- devoluções, cancelamentos e rupturas contaminam o sinal histórico;
- muitos SKUs podem apresentar demanda intermitente, com grande quantidade de períodos zerados.

Modelos univariados simples tentam prolongar a curva histórica. O problema do Pareto exige compreender o **estado operacional que produziu essa curva** e os eventos futuros que podem modificá-la.

O Prophet e outras tentativas anteriores não invalidam o projeto de forecasting. Eles mostram que um modelo isolado, sem reconstrução histórica, covariáveis, detecção de ruptura, backtesting adequado e integração com as decisões do negócio não é suficiente.

---

## 3. Estado atual do Pareto

### 3.1 Forecast atual no S&OP

Hoje a lógica encontrada em `backend/app/modules/sales/sop_router.py` é determinística:

- meses passados usam a quantidade consolidada;
- o mês atual é projetado pelo ritmo médio diário observado até hoje;
- meses futuros usam a meta manual (`target_qty`);
- estoque projetado é derivado de estoque inicial, vendas/metas e compras planejadas.

Isso é útil operacionalmente, mas ainda não constitui um motor de previsão de demanda. Especialmente para meses futuros, a meta é tratada como previsão, misturando intenção gerencial com estimativa estatística.

### 3.2 Extração histórica existente

Existe `get_daily_sales_for_forecast()` em `backend/app/modules/sales/integrations/erp_repository.py`. Atualmente essa função agrega **valor total vendido por dia**, somando todos os produtos.

Para planejamento de estoque e compras, isso é insuficiente. A série-alvo principal deve ser quantidade por SKU, possivelmente segmentada por canal e agregada semanalmente. Receita, preço e canal devem entrar como sinais complementares.

### 3.3 Histórico de tentativas

O histórico Git mostra que o Pareto já experimentou ou planejou:

- previsão de vendas inicial;
- Holt-Winters implementado com NumPy;
- ETS/Holt-Winters via `statsmodels`;
- fallback por média móvel/naive;
- plano de implantação do Prophet;
- endpoints e interfaces de forecast;
- cálculo de risco de ruptura;
- interpretação dos resultados por IA.

Esses módulos foram removidos em diferentes ciclos de reorganização. O aprendizado importante é não reconstruir uma página isolada de previsão. A nova versão deve nascer como plataforma model-agnostic, com dados reproduzíveis e critérios objetivos de promoção para produção.

### 3.4 Infraestrutura atual

- Backend FastAPI executado com Uvicorn.
- Deploy principal no Render.
- Sincronizações de ERP executadas por cron/workflows.
- Dados de vendas, itens, inventário, compras, ADS, financeiro, produtos e planejamento já existem em diferentes módulos.
- `statsmodels`, `scipy`, Pandas e Polars já fazem parte do backend.
- PyTorch não faz parte atualmente das dependências do backend.

Um modelo pesado não deve ser carregado dentro de uma requisição web. A inferência deverá ser executada em lote por um worker separado e os resultados deverão ser persistidos para leitura rápida pela API.

### 3.5 Primeiro núcleo implementado e rota consultiva

Em 2 de setembro de 2026 foi criada a primeira fatia executável do engine, ligada à
base local multiempresa e exposta por uma rota HTTP consultiva:

- `backend/app/modules/forecasting/schemas.py` define `ForecastRequest` e
  `ForecastResult`, com horizonte, frequência, quantis, covariáveis, série, versão e
  metadados de proveniência;
- `backend/app/modules/forecasting/providers/base.py` define o contrato substituível
  `ForecastProvider`;
- `providers/statistical.py` implementa os baselines determinísticos
  `SeasonalNaiveProvider` e `MovingAverageProvider`, incluindo interpolação explícita
  de lacunas, quantis residuais e proteção contra previsões negativas;
- `providers/ets.py` implementa ETS/Holt com sazonalidade opcional e fallback
  determinístico para históricos curtos ou ajustes instáveis;
- `providers/intermittent.py` implementa Croston-SBA para demanda esparsa, sem
  confundir longos intervalos sem venda com falha do provider;
- `engine.py` registra e roteia provedores por nome, mantendo a origem do resultado;
- `metrics.py` implementa WAPE, MASE, viés normalizado, pinball loss e cobertura
  P10--P90;
- `backtesting.py` implementa backtesting rolling-origin com janela expansiva e passa
  somente `values[:origin]` ao provedor, criando a primeira garantia contra vazamento
  temporal;
- `selection.py` compara providers nos mesmos folds, calcula ranking ponderado por
  WAPE, MASE, pinball loss, viés e calibração dos intervalos e mantém falhas visíveis;
- `series.py` transforma observações de itens em calendários diários, semanais ou
  mensais, preservando a máscara de períodos observados e distinguindo lacuna de
  demanda zero; também incorpora snapshots de estoque e marca períodos censurados
  por ruptura;
- `repository.py` lê a base local multiempresa, prioriza `SaleItem` e usa o JSON
  legado apenas para vendas antigas sem normalização; lê ainda o histórico
  `InventoryItemHistory` para sinalizar disponibilidade por material;
- `service.py` orquestra carregamento, provider e backtesting em um `ForecastRun`
  único, pronto para ser usado por worker, API e ferramentas dos agentes;
- `decision_engine.py` transforma o forecast em uma recomendação consultiva de
  reposição, considerando estoque atual, trânsito, lead time, período de revisão,
  nível de serviço, MOQ e múltiplos logísticos, sem criar uma compra;
- `api_schemas.py` define o contrato Pydantic de entrada/saída, incluindo validação de
  quantis, horizonte e intervalo de datas;
- `router.py` expõe `POST /api/v1/forecasting/forecast`, resolve a empresa ativa pelo
  middleware de autenticação, carrega somente dados do tenant e devolve série,
  forecast, intervalos, metadados e backtest;
- `router.py` também expõe `POST /api/v1/forecasting/compare`, que retorna o ranking
  consultivo de providers para o mesmo SKU e janela histórica;
- `router.py` expõe `POST /api/v1/forecasting/recommendation`, que calcula uma
  recomendação de reposição auditável a partir de um forecast e de uma política de
  estoque enviada pelo chamador;
- `backend/tests/test_forecasting_engine.py` cobre contratos, provedores, métricas,
  roteamento, backtesting, agregação e leitura do repositório.
- `backend/tests/test_forecasting_api.py` cobre validação do contrato, contexto de
  empresa, resposta auditável e conversão de erros de provider.

Verificação realizada no ambiente disponível:

- 34 testes específicos do engine, séries, repositório, serviço, providers, seleção,
  decisão e API: aprovados;
- suíte completa do backend: 114 testes aprovados;
- Ruff (lint e formatação) nos arquivos novos: aprovado;
- compilação Python do módulo: aprovada.

Este núcleo é uma fundação de pesquisa e não é ainda o motor produtivo: não persiste
forecasts, não cria compras e não carrega TimesFM. As rotas calculam previsão,
comparação e recomendação sob demanda, em modo consultivo, para validar dados,
backtests e políticas com usuários internos antes de criar worker, snapshots
versionados e decisões de compra.

---

## 4. O que aprendemos sobre o TimesFM-3

### 4.1 Capacidades

O TimesFM-3 é um foundation model de séries temporais com aproximadamente 330 milhões de parâmetros, pré-treinado em mais de 1 trilhão de pontos temporais. Ele suporta, sem ajuste específico por tarefa:

- previsão univariada;
- múltiplas séries-alvo previstas conjuntamente;
- covariáveis conhecidas somente no passado;
- covariáveis conhecidas no passado e no futuro;
- previsão pontual;
- nove quantis, de P10 a P90.

### 4.2 Arquitetura relevante para o Pareto

O modelo:

1. agrupa pontos temporais em patches;
2. normaliza cada série;
3. aplica atenção temporal causal dentro de cada variável;
4. aplica atenção entre variáveis no mesmo período;
5. alterna os dois tipos de atenção;
6. mascara o horizonte futuro desconhecido;
7. mantém visíveis as covariáveis futuras conhecidas;
8. prevê todo o horizonte de forma não autorregressiva.

Essa combinação é especialmente interessante para o Pareto porque preço, promoção, calendário, ADS planejado e outros eventos podem estar disponíveis para períodos futuros.

### 4.3 Formato conceitual de entrada e saída

```text
alvos históricos:            (número de alvos, contexto)
covariáveis somente passadas:(número de sinais, contexto)
covariáveis passado+futuro:  (número de sinais, contexto + horizonte)

previsão central:            (número de alvos, horizonte)
previsões por quantil:       (número de alvos, horizonte, 9)
```

### 4.4 Limites práticos observados

- Contexto máximo no código público: aproximadamente 15.360 pontos por série.
- Patch de entrada: 32 períodos.
- Patch de saída: 64 períodos.
- Limite do modelo: 32 variáveis totais por passagem.
- O avaliador divide muitos alvos em blocos; covariáveis em excesso podem ser amostradas para caber no limite.
- Datas e frequências não possuem semântica própria na API; alinhamento, resampling e calendário são responsabilidade do pipeline.
- Valores ausentes são interpolados pela API, mas o Pareto deve tratar semanticamente as ausências antes da inferência.

O limite de 32 variáveis reforça que SKUs devem ser agrupados por família, relação comercial ou comportamento, em vez de enviar todo o portfólio numa única chamada.

### 4.5 Resultados divulgados

Segundo o Google Research, o TimesFM-3 obteve o melhor ranking entre foundation models pré-treinados nos benchmarks GIFT-Eval, FEV-Bench e TIME, em métricas pontuais e probabilísticas. Esses resultados são fortes, mas foram divulgados pelos próprios autores e não substituem o backtesting específico do Pareto.

---

## 5. Licença: código aberto versus pesos treinados

Existe uma distinção entre o código-fonte e o checkpoint pré-treinado:

| Componente | Licença divulgada | Uso pretendido no Pareto |
|---|---|---|
| Código-fonte do repositório TimesFM | Apache-2.0 | Estudo, adaptação, integração e treinamento próprio |
| Pesos TimesFM até 2.5 | Apache-2.0 | Candidato a uso produtivo, após validação técnica e jurídica |
| Pesos pré-treinados TimesFM-3 | TimesFM Non-Commercial License v1.0 | Benchmark e pesquisa; não usar em decisões produtivas sem licença comercial |

O Pareto ser fechado e não distribuir seu código elimina o problema de distribuição, mas não elimina a restrição de uso. A licença do checkpoint 3.0 exclui produção, geração de receita e resultados utilizados em decisões comerciais.

### 5.1 Uso permitido no laboratório

- executar o checkpoint sobre dados históricos;
- medir desempenho;
- comparar com outros modelos;
- experimentar interfaces sem uso operacional;
- entender arquitetura e comportamento.

### 5.2 Uso que exige outra licença

- alimentar S&OP real;
- recomendar compras reais;
- definir metas comerciais;
- recomendar orçamento de ADS;
- usar previsões 3.0 em produção;
- fazer fine-tuning ou derivar o checkpoint 3.0 para uso comercial;
- destilar suas previsões em um modelo comercial.

### 5.3 Caminhos disponíveis

1. Solicitar licença comercial ao Google.
2. Usar pesos até 2.5, sujeitos à validação jurídica habitual.
3. Usar outro modelo com licença produtiva compatível.
4. Treinar pesos próprios com código Apache e dados próprios, sem usar o checkpoint 3.0.
5. Manter um adaptador para TimesFM-3 pronto, mas desabilitado em produção.

Este documento não substitui parecer jurídico. Antes de promover qualquer checkpoint externo, a licença exata daquela versão deve ser arquivada e revisada.

---

## 6. Definição correta do produto

Não construiremos uma cópia monolítica chamada “TimesFM-3 do Pareto”. Construiremos um **Pareto Forecast Engine**, inspirado por boas ideias do TimesFM e capaz de operar com vários provedores.

### 6.1 Separação de responsabilidades

**Motor de previsão**

- produz distribuição futura;
- entrega P10, P50 e P90;
- registra modelo, dados, versão e métricas;
- não decide sozinho o que comprar ou quanto investir.

**Motor de decisão**

- combina previsão com estoque, trânsito, lead time, lote mínimo, margem, caixa e nível de serviço;
- calcula quantidade sugerida, data limite e risco;
- cria cenários conservador, base e agressivo.

**Agentes de IA**

- consultam previsões versionadas;
- investigam mudanças e desvios;
- explicam fatores e incerteza;
- simulam cenários;
- propõem ações;
- não inventam valores de forecast em linguagem natural;
- não executam decisões irreversíveis sem autoridade e aprovação.

```mermaid
flowchart LR
    D["Vendas · Estoque · Compras · ADS · Preço · Calendário"] --> T["Base temporal reproduzível"]
    T --> F["Pareto Forecast Engine"]
    F --> P["P10 · P50 · P90"]
    P --> O["Motor de decisão"]
    O --> S["S&OP e Compras"]
    O --> M["Metas e Vendas"]
    O --> A["ADS"]
    O --> C["Financeiro e Caixa"]
    S --> G["Agentes do Pareto"]
    M --> G
    A --> G
    C --> G
```

---

## 7. Primeiro caso de uso: compras e reposição no S&OP

### 7.1 Pergunta de negócio

> Qual será a demanda semanal de cada SKU nos próximos 3 a 6 meses e quanto precisamos comprar, até quando, para equilibrar ruptura, excesso de estoque e caixa?

### 7.2 Por que começar aqui

- Os dados centrais já existem.
- A decisão tem consequência financeira mensurável.
- Ruptura e excesso podem ser simulados historicamente.
- O lead time de importação exige horizonte mais longo.
- A saída é reutilizável pelo financeiro, metas e ADS.
- É menos dependente de inferência causal que otimização de mídia.

### 7.3 Granularidade inicial

- Série principal: quantidade vendida.
- Unidade: SKU.
- Frequência inicial recomendada: semanal.
- Horizonte inicial: 26 semanas.
- Segmentação opcional: canal, quando houver volume suficiente.
- Piloto: aproximadamente 20 SKUs representativos.

O piloto deve incluir produtos:

- de alto volume;
- regulares;
- sazonais;
- intermitentes;
- influenciados por ADS;
- com histórico de ruptura;
- com lead time ou lote mínimo relevante.

### 7.4 Saída esperada

```json
{
  "sku": "5008",
  "as_of_date": "2026-09-01",
  "frequency": "weekly",
  "horizon": 26,
  "forecast": {
    "p10": [18, 17, 19],
    "p50": [24, 23, 27],
    "p90": [32, 31, 37]
  },
  "inventory_projection": {
    "stockout_probability": 0.68,
    "likely_stockout_week": "2026-10-19"
  },
  "recommendation": {
    "latest_order_date": "2026-09-08",
    "suggested_quantity": 480,
    "requires_approval": true
  },
  "provenance": {
    "provider": "pareto_multivariate_v1",
    "model_version": "1.0.0",
    "dataset_snapshot": "2026-09-01T05:30:00-03:00"
  }
}
```

Os valores acima são apenas ilustrativos e definem o contrato, não uma previsão real.

---

## 8. Casos de uso posteriores

### 8.1 Financeiro e caixa

- previsão probabilística de faturamento;
- projeção de CMV e margem;
- datas e valores prováveis de compras e nacionalização;
- cenários de capital de giro;
- probabilidade de saldo negativo por semana;
- impacto financeiro de atraso de contêiner.

### 8.2 Construção de metas de vendas

Metas não devem ser cópias diretas da previsão. Devem representar cenários:

- P50 como base provável;
- percentil superior como referência de desafio;
- cenário agressivo condicionado a preço, promoção, estoque e ADS;
- explicação das alavancas necessárias para alcançar a meta;
- alerta quando uma meta não possui suporte operacional.

Exemplo conceitual:

> A demanda-base é de 320 unidades. A meta de 410 depende de aumento de ADS, manutenção do preço e reposição disponível antes de 10 de outubro.

### 8.3 ADS

- prever demanda sob planos futuros de mídia;
- impedir escalada quando o estoque não suporta a demanda;
- comparar cenários de orçamento;
- estimar consequência em faturamento, margem e ruptura;
- recomendar liberação gradual condicionada à chegada de estoque.

ADS deve entrar depois porque correlação histórica não prova causalidade. O forecast deverá ser combinado com curvas de resposta, testes controlados ou métodos causais para separar demanda orgânica de demanda incremental.

### 8.4 Agentes de IA

Os agentes poderão responder perguntas como:

- “Quais produtos provavelmente romperão antes da próxima importação?”
- “Por que a previsão do SKU 5008 subiu esta semana?”
- “A meta de outubro é alcançável com o estoque atual?”
- “Qual seria o impacto de aumentar ADS em 30%?”
- “Quais compras podemos adiar sem aumentar o risco?”
- “Quanto caixa precisamos reservar para o cenário P90?”

O agente deverá citar o snapshot da previsão, o horizonte, o modelo, a confiança e os sinais relevantes.

---

## 9. O que o usuário verá no Pareto

O usuário não deverá ver detalhes técnicos do TimesFM. Ele verá informações acionáveis:

- realizado versus meta versus previsão;
- faixa provável P10–P90;
- estoque e cobertura projetados;
- probabilidade e data provável de ruptura;
- efeito de promoções futuras;
- efeito de diferentes planos de ADS;
- chegada de compras em trânsito;
- data limite para decidir;
- cenários conservador, base e agressivo;
- explicação da mudança em relação à previsão anterior;
- qualidade e confiança do forecast;
- recomendação sujeita a aprovação humana.

Situações ilustrativas já discutidas:

1. **Promoção agendada:** a previsão sobe antes dos dias promocionais e revela ruptura anterior à chegada do lote.
2. **Ruptura escondida:** o sistema identifica que vendas zero coincidiram com estoque zero e não interpreta o período como perda de interesse.
3. **Escala de ADS:** o cenário prevê vendas adicionais, mas limita a recomendação de mídia por estoque e margem.
4. **Planejamento de importação:** a faixa de demanda é projetada através do lead time, conectando quantidade, data de chegada e caixa.

---

## 10. Dados e contrato temporal

### 10.1 Série-alvo

- quantidade líquida vendida por SKU e período;
- possibilidade futura de decompor por canal;
- cancelamentos e devoluções tratados explicitamente;
- receita não deve substituir quantidade no planejamento de estoque.

### 10.2 Covariáveis históricas

- preço realizado;
- desconto;
- investimento, impressões, cliques e pedidos de ADS;
- canal e marketplace;
- estoque disponível;
- indicador de ruptura;
- devoluções e cancelamentos;
- exposição/visibilidade do produto;
- status e disponibilidade do anúncio;
- produtos relacionados;
- lead time observado;
- atraso de fornecedor e transporte.

### 10.3 Covariáveis futuras conhecidas

- calendário e feriados;
- eventos comerciais;
- promoções programadas;
- preço planejado;
- orçamento planejado de ADS;
- compras e contêineres confirmados;
- datas estimadas de chegada;
- indisponibilidades programadas;
- metas, apenas como cenário e não como verdade.

### 10.4 Regra “as of”

Todo conjunto de treino e backtest precisa reconstruir o que era conhecido na data de corte. Informações registradas posteriormente não podem aparecer no passado.

Exemplo: ao simular uma previsão feita em 1º de março, o pipeline não pode usar a data real de chegada de um contêiner que só se tornou conhecida em abril.

Essa regra evita vazamento temporal e é pré-requisito para resultados confiáveis.

### 10.5 Qualidade e semântica de zeros

Um zero pode significar:

- demanda realmente zero;
- falta de estoque;
- anúncio indisponível;
- falha de integração;
- produto ainda não lançado;
- produto descontinuado;
- ausência de venda em demanda intermitente.

O pipeline deverá classificar essas situações. Preencher tudo com zero ou interpolar automaticamente cria previsões enganosas.

---

## 11. Estratégia de modelos

O Pareto não deve depender de um único modelo. O engine deverá escolher ou combinar provedores de acordo com SKU, família e horizonte.

### 11.1 Provedores iniciais

```text
SeasonalNaiveProvider
MovingAverageProvider
ETSProvider
IntermittentDemandProvider
TimesFM25Provider
ParetoMultivariateProvider
TimesFM3ResearchProvider
EnsembleProvider
```

### 11.2 Interface conceitual

```python
class ForecastProvider(ABC):
    def forecast(self, request: ForecastRequest) -> ForecastResult:
        ...
```

Essa interface já está materializada no primeiro núcleo. O request encapsula alvo,
horizonte, quantis, covariáveis e metadados; uma futura camada de serviço poderá
adicionar execução em lote sem alterar o contrato do provider.

### 11.3 Política de seleção

- Toda série deve possuir um baseline simples.
- Modelos complexos somente são promovidos se vencerem o melhor baseline fora da amostra.
- O campeão pode variar por segmento.
- Um ensemble pode combinar modelos quando melhorar estabilidade e calibração.
- Previsões com dados insuficientes devem declarar baixa confiança e usar fallback explícito.

### 11.4 Modelo próprio inspirado no TimesFM

Se o Pareto treinar seu próprio modelo, não é necessário reproduzir os 330 milhões de parâmetros do Google. Um modelo especializado entre aproximadamente 5 e 50 milhões de parâmetros pode ser investigado, com tamanho decidido por evidência.

Componentes arquiteturais candidatos:

- patching temporal;
- normalização por série;
- atenção temporal causal;
- atenção entre variáveis;
- mascaramento contíguo do horizonte;
- previsão não autorregressiva;
- cabeça de quantis;
- agrupamento de SKUs relacionados.

O modelo deve ser treinado do zero com dados próprios ou com pesos cuja licença permita uso produtivo. Os pesos TimesFM-3 não devem ser usados para inicialização, fine-tuning ou destilação comercial.

---

## 12. Backtesting e métricas

### 12.1 Backtesting de origem móvel

O sistema deve simular previsões históricas:

1. selecionar uma data de corte;
2. disponibilizar apenas dados conhecidos até aquela data;
3. gerar a previsão para as semanas seguintes;
4. comparar com o realizado;
5. mover a data de corte;
6. repetir em diferentes épocas e condições.

### 12.2 Métricas estatísticas

- WAPE;
- MASE;
- MAE/RMSE como apoio;
- viés acumulado;
- pinball loss por quantil;
- cobertura empírica de P10–P90;
- estabilidade entre execuções;
- desempenho por horizonte.

MAPE não deve ser a métrica principal porque se comporta mal com vendas zero ou próximas de zero.

### 12.3 Métricas de negócio

- unidades e margem perdidas por ruptura;
- custo de excesso de estoque;
- capital imobilizado;
- cobertura média;
- compras emergenciais evitadas;
- nível de serviço;
- aderência entre compra recomendada e necessidade realizada;
- erro de projeção de caixa.

O melhor modelo estatístico pode não ser o melhor modelo operacional. A promoção para produção deve considerar o custo total das decisões simuladas.

### 12.4 Gates de promoção

Antes de produzir recomendações reais, o candidato deve:

- superar consistentemente o melhor baseline em períodos fora da amostra;
- reduzir o custo simulado de ruptura e excesso;
- apresentar viés conhecido e controlado;
- possuir intervalos razoavelmente calibrados;
- manter desempenho aceitável em períodos promocionais e de ruptura;
- passar por análise de sensibilidade;
- ter licença produtiva compatível;
- registrar versão e permitir rollback.

Os limiares numéricos devem ser definidos depois da primeira rodada de baseline, evitando metas arbitrárias antes de conhecer a dificuldade real dos dados.

---

## 13. Arquitetura técnica proposta

### 13.1 Componentes

```text
ERP / banco local / integrações
            ↓
Pipeline de snapshots temporais
            ↓
Feature store ou tabelas versionadas
            ↓
Forecast worker / laboratório
            ↓
Registro de modelos e previsões
            ↓
API FastAPI de leitura e cenários
            ↓
S&OP · Compras · Financeiro · ADS · Agentes
```

### 13.2 Execução

- inferência em lote diária ou semanal;
- worker separado do servidor web;
- previsões persistidas no banco;
- API serve a última previsão válida rapidamente;
- reprocessamento idempotente;
- fallback para última previsão em caso de falha;
- observabilidade de duração, memória, erros e dados faltantes;
- feature flag por organização, família ou SKU;
- nenhuma dependência obrigatória de GPU no backend web.

### 13.3 Persistência sugerida

Entidades conceituais:

- `forecast_run` — uma execução identificável;
- `forecast_series` — alvo, granularidade e recorte;
- `forecast_point` — data, P10, P50, P90 e valor observado posterior;
- `forecast_model` — provedor, versão, licença e parâmetros;
- `forecast_metric` — métricas por janela, SKU e horizonte;
- `forecast_scenario` — alterações futuras propostas;
- `forecast_decision` — recomendação e aprovação;
- `forecast_override` — ajuste humano com justificativa;
- `forecast_data_snapshot` — versão dos dados usados.

### 13.4 Estrutura de código sugerida

```text
backend/app/modules/forecasting/
├── schemas.py
├── engine.py
├── metrics.py
├── backtesting.py
├── selection.py
├── api_schemas.py
├── router.py
├── providers/
│   ├── base.py
│   ├── statistical.py
│   ├── ets.py
│   ├── intermittent.py
│   ├── timesfm_2_5.py (futuro)
│   ├── timesfm_3_research.py (futuro)
│   ├── pareto_multivariate.py (futuro)
│   └── ensemble.py (futuro)
├── models.py
├── repository.py
├── service.py
├── scenarios.py
└── decision_engine.py

forecast-lab/
├── datasets/
├── experiments/
├── training/
├── evaluation/
├── configs/
└── reports/
```

O laboratório pode começar dentro do repositório e migrar para serviço/repositório separado caso dependências e infraestrutura de GPU justifiquem.

### 13.5 Rota consultiva inicial

O primeiro contrato HTTP é deliberadamente pequeno e sem efeitos colaterais:

```text
POST /api/v1/forecasting/forecast
GET  /api/v1/forecasting/providers
POST /api/v1/forecasting/compare
POST /api/v1/forecasting/recommendation
```

O corpo recebe `sku`, `start_date`, `end_date`, `horizon`, `provider`, `frequency`,
filtros opcionais de canal/status e parâmetros de backtest. A resposta devolve:

- a série temporal usada, incluindo datas, valores, períodos observados e flags de
  ruptura;
- previsão pontual e quantis P10--P90;
- métricas agregadas do backtest quando houver histórico suficiente;
- metadados de cobertura, provider e status da validação.

A empresa não é aceita no corpo da requisição: ela vem do contexto autenticado e a
dependência `get_tenant_db` abre a sessão no schema correto. A rota não grava
forecast, compra, meta ou orçamento; serve para inspeção e para os agentes consultarem
um resultado reproduzível enquanto o worker persistente ainda não existe.

O endpoint `GET /providers` informa os nomes e versões habilitados no deployment para
que os agentes descubram capacidades sem manter uma lista hard-coded.

O endpoint `POST /compare` executa backtesting rolling-origin com os providers
solicitados, devolve o ranking e preserva candidatos que falharam. O ranking é uma
evidência para investigação; não promove automaticamente um modelo para produção.

O endpoint `POST /recommendation` recebe, além do contrato do forecast, a política
de estoque (posição atual, trânsito, lead time, revisão, nível de serviço, MOQ e
múltiplos). Ele devolve cobertura projetada, estoque de segurança, risco aproximado
de ruptura, data provável de ruptura e quantidade sugerida arredondada. A resposta é
consultiva e não grava pedido, compra ou alteração de estoque.

---

## 14. Roadmap recomendado

### Fase 0 — alinhamento do produto

**Objetivo:** definir a decisão que será melhorada.

Entregas:

- contrato do forecast semanal por SKU;
- horizonte inicial de 26 semanas;
- definição do primeiro grupo de SKUs;
- mapa de usuários e aprovações;
- descrição do custo de ruptura e excesso;
- definição do modo consultivo.

### Fase 1 — auditoria e base temporal

**Objetivo:** construir dados reproduzíveis e sem vazamento.

Entregas:

- inventário das fontes;
- extração de quantidade por SKU e período;
- calendário contínuo;
- flags de ruptura, lançamento e descontinuação;
- tratamento de cancelamentos/devoluções;
- snapshots “as of”;
- relatório de cobertura e qualidade.

### Fase 2 — baselines e backtesting

**Objetivo:** estabelecer o nível mínimo que qualquer modelo deve superar.

Entregas:

- seasonal naive;
- ETS;
- método para demanda intermitente;
- rolling backtest;
- métricas estatísticas e de negócio;
- relatório por SKU, segmento e horizonte.

### Fase 3 — laboratório multivariado

**Objetivo:** medir o ganho de contexto adicional.

Entregas:

- provider de pesquisa do TimesFM-3;
- provider TimesFM-2.5, se tecnicamente aplicável;
- seleção de covariáveis;
- agrupamento de SKUs;
- comparação univariado versus multivariado;
- análise de ablação: preço, ADS, estoque, promoções e calendário;
- decisão documentada sobre construir modelo próprio.

### Fase 4 — piloto consultivo no S&OP

**Objetivo:** colocar previsões auditáveis diante dos usuários sem automatizar decisões.

Entregas:

- realizado versus meta versus previsão;
- faixa P10–P90;
- estoque projetado;
- risco de ruptura;
- data limite de compra;
- comparação com previsão anterior;
- override humano com justificativa;
- feedback do usuário.

### Fase 5 — motor de decisão de compras

**Objetivo:** transformar distribuição de demanda em plano de reposição.

```text
previsão
+ estoque atual
+ mercadoria em trânsito
+ lead time probabilístico
+ lote mínimo / múltiplos logísticos
+ nível de serviço
+ capacidade e caixa
= recomendação de compra
```

Entregas:

- quantidade sugerida;
- data limite;
- cenários de atraso;
- impacto de caixa;
- aprovação humana;
- auditoria da decisão.

### Fase 6 — expansão

Ordem recomendada:

1. compras e reposição;
2. S&OP e caixa;
3. construção de metas;
4. cenários de preço e promoção;
5. ADS com camada causal/experimental;
6. atuação ampliada dos agentes.

---

## 15. Próximos passos imediatos

### Concluído na primeira fatia

- criar o módulo `forecasting` sem dependência de modelo de foundation;
- definir `ForecastProvider`, `ForecastRequest` e `ForecastResult`;
- implementar seasonal naive e média móvel como baselines;
- implementar rolling backtest;
- calcular WAPE, MASE, viés, pinball loss e cobertura P10--P90.
- agregar demanda por SKU em calendário contínuo e ler `SaleItem` com fallback para
  JSON legado.
- incorporar `InventoryItemHistory` e marcar períodos com estoque disponível,
  ruptura ou estoque desconhecido.
- orquestrar série, provider e backtesting em um `ForecastRun` por meio de
  `ForecastService`.
- implementar ETS/Holt e Croston-SBA como baselines adicionais, ambos com
  intervalos probabilísticos e fallback explícito.
- comparar providers nos mesmos folds e expor o ranking consultivo para a aplicação e
  os agentes.
- expor rotas consultivas tenant-scoped para forecast, comparação de providers e
  recomendação de reposição.
- separar a política de estoque do provider e calcular uma primeira recomendação de
  compra sem efeitos colaterais.

### Backlog seguinte

1. Escolher 20 SKUs representativos para o piloto.
2. Validar a cobertura da consulta de quantidade líquida por SKU no ERP e na base
   local sincronizada.
3. Validar a cobertura das flags de ruptura e indisponibilidade por SKU.
4. Criar tabela de snapshots temporais.
5. Calcular custo operacional simulado de excesso e ruptura.
6. Criar relatório de baseline com dados reais antes de introduzir transformers.
7. Clonar/fixar o TimesFM em ambiente de pesquisa separado.
8. Implementar `TimesFM3ResearchProvider` protegido contra uso produtivo.
9. Comparar TimesFM-3 com baselines sem usar seus resultados em decisões reais.
10. Avaliar TimesFM-2.5 e sua licença como candidato produtivo.
11. Decidir se vale treinar `ParetoMultivariateProvider` próprio.
12. Integrar o campeão licenciado ao S&OP em modo consultivo.

### Primeira entrega útil

A primeira entrega não deve ser um transformer. Deve ser um relatório reproduzível contendo:

- histórico semanal de cada SKU piloto;
- qualidade dos dados;
- períodos de ruptura identificados;
- baseline por SKU;
- previsão P10/P50/P90;
- erro por horizonte;
- impacto simulado em estoque e compras;
- comparação entre modelos.

---

## 16. Decisões já tomadas

- O Pareto precisa de um motor de previsão central, não de páginas isoladas.
- O engine será desacoplado de qualquer modelo específico.
- Compras e S&OP serão o primeiro caso de uso.
- A frequência inicial recomendada é semanal.
- O primeiro horizonte recomendado é de 26 semanas.
- O piloto deverá usar um conjunto representativo de SKUs.
- Previsões serão probabilísticas e versionadas.
- Agentes consumirão resultados estruturados; não gerarão números livremente.
- Decisões continuarão sujeitas a autoridade e aprovação humana.
- TimesFM-3 será referência arquitetural e challenger de pesquisa.
- O checkpoint público TimesFM-3 não será marcado como produtivamente licenciado.
- Código Apache pode ser usado para uma implementação própria.
- Infraestrutura pesada ficará separada do backend web.

---

## 17. Pontos ainda em aberto

- Nome definitivo do produto: Pareto Forecast Engine, Pareto Time ou outro.
- Quantidade e seleção dos SKUs piloto.
- Profundidade histórica realmente disponível por SKU.
- Qualidade histórica de estoque e identificação de rupturas.
- Granularidade por canal desde o primeiro piloto ou somente em fase posterior.
- Política de nível de serviço por categoria.
- Custo financeiro adotado para excesso e ruptura.
- Infraestrutura do worker de inferência.
- Estratégia de licença comercial ou modelo alternativo.
- Necessidade real de modelo próprio após os primeiros benchmarks.
- Responsáveis pelas aprovações de compras, metas e ADS.

---

## 18. Riscos e mitigação

| Risco | Consequência | Mitigação |
|---|---|---|
| Vazamento temporal | Métricas artificialmente excelentes | Snapshots “as of” e backtesting reproduzível |
| Ruptura interpretada como baixa demanda | Subcompra recorrente | Flags de indisponibilidade e demanda censurada |
| MAPE em séries com zeros | Avaliação enganosa | WAPE, MASE, viés e métricas de negócio |
| Modelo único para todo o portfólio | Desempenho irregular | Seleção por segmento e ensemble |
| Meta usada como verdade | Circularidade | Meta somente como cenário/covariável identificada |
| Correlação de ADS tratada como causalidade | Orçamento mal alocado | Experimentos, curvas de resposta e camada causal |
| Modelo pesado no FastAPI | Lentidão e indisponibilidade | Worker assíncrono e forecasts persistidos |
| Dependência de licença externa | Bloqueio produtivo | Providers intercambiáveis e registro de licença |
| Agente inventar previsões | Decisão sem rastreabilidade | Dados estruturados, provenance e ferramentas dedicadas |
| Automação precoce | Compra ou gasto inadequado | Piloto consultivo e aprovação humana |

---

## 19. Critério de sucesso do programa

O projeto terá sucesso quando o Pareto conseguir, para cada decisão relevante:

1. mostrar o que provavelmente acontecerá;
2. mostrar a faixa de incerteza;
3. explicar quais sinais mudaram;
4. calcular as consequências operacionais e financeiras;
5. propor ações comparáveis;
6. registrar quem aprovou ou alterou a recomendação;
7. medir posteriormente se a previsão e a decisão foram boas;
8. melhorar continuamente sem ficar preso a um fornecedor ou modelo.

A visão final é que cada produto possua um **gêmeo preditivo** dentro do Pareto: demanda esperada, incerteza, estoque futuro, risco, eventos relevantes, necessidade de caixa e ações possíveis.

---

## 20. Fontes principais

- [Repositório oficial TimesFM](https://github.com/google-research/timesfm)
- [TimesFM-3: A zero-shot foundation model for multivariate forecasting](https://research.google/blog/timesfm-3-a-zero-shot-foundation-model-for-multivariate-forecasting/)
- [Checkpoint oficial TimesFM-3 no Hugging Face](https://huggingface.co/google/timesfm-3.0-pytorch)
- [Licença dos pesos TimesFM-3](https://huggingface.co/google/timesfm-3.0-pytorch/blob/main/LICENSE)
- [Artigo original TimesFM](https://arxiv.org/abs/2310.10688)

---

## 21. Glossário curto

- **Forecast:** estimativa de valores futuros.
- **Horizonte:** quantidade de períodos previstos.
- **Covariável:** sinal adicional que ajuda a explicar ou modificar o alvo.
- **P10/P50/P90:** percentis da distribuição prevista; P50 é a mediana.
- **Zero-shot:** uso sem ajuste específico para aquela tarefa ou série.
- **Backtesting:** simulação histórica de previsões feitas em datas passadas.
- **Baseline:** método simples que estabelece o mínimo a ser superado.
- **Viés:** tendência sistemática de prever acima ou abaixo do realizado.
- **Demanda censurada:** demanda não observada integralmente por falta de estoque ou indisponibilidade.
- **Model-agnostic:** arquitetura que permite trocar o modelo sem reescrever o produto.
- **Challenger:** modelo candidato comparado ao modelo produtivo atual.
- **Provenance:** registro dos dados, versão, modelo e configuração que produziram um resultado.
