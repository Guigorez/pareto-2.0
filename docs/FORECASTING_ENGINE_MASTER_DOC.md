# 📐 Pareto Forecast & Supply Chain Engine — Master Documentation

> **Status:** Piloto avançado, consultivo e em hardening (ações financeiras desligadas por padrão)  
> **Cobertura de Testes:** suíte de forecasting e migrações coberta; a suíte completa deve ser executada na CI  
> **Tenant Oficial de Validação:** Novoon (`company_id = 2`)  
> **Linting:** `ruff check` aprovado no escopo atual; resultados dependem do commit e do ambiente

Este documento descreve a implementação atual. Não é uma autorização para automatizar compras
nem uma declaração de produção. O caminho de gates, critérios de aceite e pendências está em
[`FORECASTING_ENGINE_HARDENING_PLAN.md`](FORECASTING_ENGINE_HARDENING_PLAN.md).

---

## 1. Visão Geral da Arquitetura

O **Pareto Forecast & Supply Chain Engine** é um sistema enterprise de previsão de demanda e gestão autônoma de reposição internacional voltado para varejo e importação no Brasil.

O motor atua desde a ingestão contínua de pedidos no ERP e nos marketplaces até a estufagem de contêineres marítimos (40HC e 20DRY) e o monitoramento proativo de riscos de estoque.

```
┌────────────────────────┐      ┌─────────────────────────┐      ┌───────────────────────────┐
│   Vendas ERP / Mktp    │ ───► │ Pipeline Séries & Covs │ ───► │ Modelos Quantitativos     │
│   (Vendas + Estoque)   │      │ (Desrepressão + Feriados)│     │ (Adaptive, RidgeARX, etc) │
└────────────────────────┘      └─────────────────────────┘      └─────────────┬─────────────┘
                                                                               │
┌────────────────────────┐      ┌─────────────────────────┐                    ▼
│  Compras & Contêineres │ ◄─── │ Motor de Decisão / Supr.│ ◄──────────────────┘
│  (Importação 40HC CBM) │      │ (ROP, EOQ, ABC/XYZ, SS) │
└────────────────────────┘      └─────────────────────────┘
                                             │
                                             ▼
                                ┌─────────────────────────┐
                                │ Health Monitor & Alertas│
                                │ (Rupturas & Overstock)  │
                                └─────────────────────────┘
```

---

## 2. Pipeline de Séries Temporais e Dados

### 2.1. Agregação Semanal Contínua sem Lacunas (`series.py`)
- Agrega as vendas em semanas ISO padrão de segunda a domingo.
- Preenche automaticamente buracos no calendário com zeros onde não houve vendas, evitando deformação do horizonte.

### 2.2. Desrepressão de Demanda Censurada (*Un-censoring*)
- Quando um produto fica sem estoque físico no estoque, as vendas registradas caem para zero, induzindo modelos comuns ao erro de subestimar a demanda futura.
- O motor mantém vendas observadas, máscara de censura e demanda latente estimada separadas. A desrepressão causal usa somente períodos anteriores; a série estimada não é venda realizada.

### 2.3. Covariáveis Exógenas embutidas
- **Calendário Varejista Nacional:** Feriados móveis nacionais (Carnaval, Páscoa, Corpus Christi) e datas comerciais do varejo eletrônico (Dia das Mães, Dia dos Pais, Dia dos Namorados, Black Friday, Cyber Monday, Double-Days como 8.8 e 11.11).
- **Preço Praticado & Desconto:** Preço médio unitário ponderado por semana e taxa de desconto relativo em relação à mediana histórica.

---

## 3. Modelos Quantitativos & Benchmark

O sistema registra provedores estatísticos e dois adapters TimesFM no [`ForecastEngine`](../backend/app/modules/forecasting/engine.py). TimesFM só aparece como `ready` quando uma instância do modelo foi carregada; sem checkpoint, fica `unavailable` e não há fallback silencioso.

| Provedor | Regime / Aplicação | Características |
| :--- | :--- | :--- |
| **`AdaptiveMeanReversionProvider`** | **Carro-chefe Varejista** | Âncora de mediana móvel (12 sem.) + decaimento exponencial de choques pós-promocionais ($0.5^h$) + roteamento automático para Croston SBA se zeros $\ge 35\%$. |
| **`RidgeARXProvider`** | **Multivariado** | Autorregressivo com regularização Ridge L2, defasagens móveis (1, 2, 4) e covariáveis de preço e calendário. |
| **`CrostonSBAProvider`** | **Demanda Intermitente** | Decomposição de intervalo de chegadas e volume médio com fator corretivo Syntetos-Boylan. |
| **`ETSProvider`** | **Sazonal / Suave** | Suavização exponencial com componentes aditivos/multiplicativos. |
| **`MovingAverageProvider`** | **Giro Rápido** | Média móvel ponderada de curto prazo. |
| **`SeasonalNaiveProvider`** | **Sazonalidade Estrita** | Repetição do ciclo sazonal de períodos homólogos. |

### Leitura correta do benchmark TimesFM
Os números históricos do relatório Novoon são um experimento exploratório em 20 SKUs e não uma validação universal. As primeiras versões avaliavam uma estimativa de demanda latente também no período de teste e não devem ser lidas como verdade observada. O laboratório agora exporta os dois alvos, exclui períodos censurados da métrica observada e grava hash do dataset, ambiente, parâmetros e checkpoint em artefato JSON. Portanto, não há vencedor permanente: cada segmento e horizonte precisa ser reavaliado.

---

## 4. Motor de Decisão de Suprimentos & Compras (`decision_engine.py`)

### 4.1. Ponto de Pedido ($ROP$) e Lote Econômico ($EOQ$)
- **Ponto de Pedido Probabilístico:** Baseado na demanda acumulada no período de proteção ($L + R$, lead time + revisão).
- **Lote Econômico ($EOQ$):**
  $$EOQ = \sqrt{\frac{2 \cdot D \cdot S}{H}}$$
  Onde $D$ é a demanda anual projetada, $S$ o custo fixo de emissão do pedido e $H$ a taxa anual de posse de estoque.

### 4.2. Matriz Dinâmica ABC / XYZ
Adaptação em tempo real do nível de serviço alvo para cálculo de estoque de segurança:
- **AX:** Nível de serviço alvo de **98%** (campeões de faturamento com alta previsibilidade).
- **AY / AZ:** Nível de serviço **95%**.
- **BX / BY / BZ:** Nível de serviço de **93%** a **88%**.
- **CX / CY / CZ:** Nível de serviço de **88%** a **80%** (impede o acúmulo de capital parado em itens erráticos de baixo giro).

### 4.3. Incerteza Composta de Lead Time (Frete Marítimo China $\to$ Brasil)
Para amortizar atrasos portuários e atracação de navios, aplica a fórmula clássica de Silver-Pyke-Peterson:
$$\sigma_{DL} = \sqrt{L \cdot \sigma_D^2 + D^2 \cdot \sigma_L^2}$$
Gera margem de segurança estocástica proporcional ao desvio padrão do lead time ($\sigma_L$).

### 4.4. Cubagem CBM e Ocupação de Contêiner 40HC / 20DRY
- Calcula o volume cúbico unitário (`cbm_per_unit`) e peso unitário (`weight_kg_per_unit`).
- Reporta ocupação percentual do 40HC ($68\text{ m}^3$) e produz sugestões de *Smart Top-Up*. A sugestão ainda precisa respeitar limites de caixa, peso, cobertura máxima e MOQ antes de virar pedido oficial.

---

## 5. Auditoria Proativa de Saúde de Estoque (`health_monitor.py`)

Varre o catálogo completo da empresa e detecta anomalias de capital de giro:
1. **Ruptura Iminente (`imminent_stockout`):** Cobertura atual menor que o lead time marítimo de 84 dias.
2. **Excesso de Estoque (`overstock_excess`):** Mais de 180 dias de cobertura com capital ocioso preso $> \text{R\$ } 2.000$.
3. **Estoque Morto (`dead_stock`):** Estoque parado com zero vendas nos últimos 12 meses.

**Diagnóstico na Novoon (165 SKUs):**
- **4 SKUs Críticos:** **R$ 101.800,41** em vendas sob risco iminente de ruptura.
- **15 SKUs de Atenção:** **R$ 606.127,46** em capital de giro imobilizado em excesso.

---

## 6. Curva de Elasticidade-Preço & Simulador Promocional

### 6.1. Elasticidade-Preço da Demanda (`elasticity.py`)
Modelo econométrico log-log:
$$\ln(Q_t) = \alpha + \beta \ln(P_t) + \epsilon_t$$
O resultado atual é uma associação exploratória. O beta não identifica causalidade porque preço pode estar correlacionado com sazonalidade, canal, mídia, sortimento e rupturas. O endpoint não recomenda desconto automaticamente; qualquer ação deve ser um cenário com margem e experimento controlado.

### 6.2. Simulador de Cenários Promocionais What-If
Permite submeter eventos programados (ex: 8.8, Black Friday) e retorna a comparação da linha de base contra a promoção em unidades, faturamento, pedidos de reposição e cubagem CBM adicional de contêiner.

---

## 7. Matriz de Endpoints da API REST (`router.py`)

| Método | Endpoint | Finalidade |
| :--- | :--- | :--- |
| `POST` | `/api/v1/forecasting/forecast` | Gera a previsão consultiva de um SKU com quantis (P10, P50, P90). |
| `POST` | `/api/v1/forecasting/compare` | Executa backtest competitivo entre modelos e retorna o vencedor. |
| `POST` | `/api/v1/forecasting/recommendation` | Calcula o pedido de compra considerando lead time e estoque atual. |
| `POST` | `/api/v1/forecasting/supplier-orders/consolidate` | Consolida pedidos de múltiplos SKUs para a fábrica com cubagem CBM. |
| `POST` | `/api/v1/forecasting/purchase-orders/create-from-recommendation` | Persiste a Operação de Importação somente após feature flag, permissão, decisão aprovada e chave idempotente. |
| `POST` | `/api/v1/forecasting/alerts/scan` | Dispara auditoria de saúde e detecta rupturas e excessos. |
| `GET` | `/api/v1/forecasting/alerts` | Lista alertas ativos de estoque filtrados por severidade e SKU. |
| `POST` | `/api/v1/forecasting/alerts/{id}/acknowledge` | Registra a ciência do comprador sobre o alerta de estoque. |
| `POST` | `/api/v1/forecasting/scenarios/simulate-promo` | Simulação What-If de campanhas comerciais (8.8, Black Friday). |
| `GET` | `/api/v1/forecasting/analytics/elasticity/{sku}` | Retorna associação exploratória de elasticidade-preço, sem desconto automático. |
| `POST` | `/api/v1/cron/forecast/inventory-health-audit` | Endpoint protegido para o Cron Job automático em segundo plano. |
