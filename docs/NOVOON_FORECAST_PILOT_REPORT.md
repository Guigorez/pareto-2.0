# Relatório do Piloto de Forecasting — Empresa 2

**Data de Execução:** 2026-09-03  
**Horizonte de Projeção:** 12 semanas  
**SKUs Avaliados:** 20  

---

## 1. Visão Executiva

Este relatório apresenta a primeira avaliação com dados reais do **Pareto Forecast Engine**, conforme planejado em [PARETO_FORECAST_ENGINE_CONTEXT.md](PARETO_FORECAST_ENGINE_CONTEXT.md). Foram avaliados o histórico contínuo semanal, períodos de ruptura, aderência dos baselines estatísticos e simulação da política consultiva de reposição.

| SKU | Nome do Produto | Estoque Atual | Semanas Histórico | Semanas Venda | Semanas Ruptura | Melhor Modelo | WAPE | MASE | Reposição Sugerida | Risco Ruptura |
|---|---|---:|---:|---:|---:|---|---:|---:|---:|---:|
| `5003` | Air Fryer 4.5L Digital RA430DV - | 724 | 53 | 53 | 0 | `ets` | 43.9% | 2.09 | **0** | 0.0% |
| `5000` | Air Fryer 12L RC008 - 127V | 97 | 53 | 53 | 0 | `ridge_arx` | 54.9% | 2.34 | **45** | 31.8% |
| `5013` | Air Fryer 2.5L RA311M 1000W - 22 | 650 | 53 | 25 | 0 | `timesfm_2_5` | 84.5% | 31.42 | **0** | 0.0% |
| `5001` | Air Fryer 12L RC008  - 220V | 589 | 53 | 52 | 0 | `ridge_arx` | 52.9% | 1.63 | **0** | 0.0% |
| `5002` | Air Fryer 4.5L Digital RA430DV - | 768 | 53 | 48 | 0 | `ridge_arx` | 40.4% | 1.47 | **0** | 0.0% |
| `5012` | Air Fryer 2.5L RA311M 1000W - 12 | 771 | 53 | 26 | 0 | `moving_average` | 71.7% | 62.35 | **0** | 0.0% |
| `5017` | Air Fryer 4.5L Analógica RA430M  | 201 | 53 | 23 | 0 | `moving_average` | 81.8% | 126.65 | **25** | 15.5% |
| `5015` | Air Fryer 8L RA861D 1800W - 220V | 140 | 53 | 23 | 0 | `moving_average` | 70.7% | 27.85 | **0** | 0.0% |
| `5010` | Kit Mixer FY-7019A 250W - 127V | 44 | 53 | 37 | 0 | `ridge_arx` | 95.9% | 3.72 | **55** | 49.1% |
| `5011` | Kit Mixer FY-7019A 400W - 220V  | 59 | 53 | 37 | 0 | `ridge_arx` | 73.9% | 3.29 | **30** | 28.5% |
| `5014` | Air Fryer 8L RA861D 1800W - 127V | 45 | 53 | 25 | 0 | `moving_average` | 89.3% | 59.19 | **25** | 19.3% |
| `5016` | Air Fryer 4.5L Analógica RA430M  | 323 | 53 | 24 | 0 | `moving_average` | 80.0% | 56.59 | **0** | 0.0% |
| `5008` | Mixer FY-7019A 250W - 127V | 793 | 53 | 37 | 0 | `adaptive_mean_reversion` | 77.1% | 2.46 | **0** | 0.0% |
| `5004` | Mixer Inox FY-801C 400W - 127V | 715 | 53 | 36 | 0 | `adaptive_mean_reversion` | 73.9% | 3.56 | **0** | 0.0% |
| `5019` | Mini Air Fryer 2L RA220M 800W -  | 636 | 53 | 25 | 0 | `timesfm_2_5` | 83.1% | 11.43 | **0** | 0.0% |
| `5018` | Mini Air Fryer 2L RA220M 800W -  | 429 | 53 | 26 | 0 | `moving_average` | 67.3% | 36.63 | **0** | 0.0% |
| `5009` | Mixer FY-7019A 400W - 220V | 939 | 53 | 36 | 0 | `ridge_arx` | 50.4% | 1.52 | **0** | 0.0% |
| `5005` | Mixer Inox FY-801C 600W - 220V | 818 | 53 | 34 | 0 | `timesfm_2_5` | 79.6% | 1.71 | **0** | 0.0% |
| `5007` | Kit Mixer Inox FY-801C 600W - 22 | 330 | 53 | 23 | 0 | `adaptive_mean_reversion` | 88.3% | 0.65 | **0** | 0.0% |
| `5006` | Kit Mixer Inox FY-801C 400W - 12 | 334 | 53 | 26 | 0 | `ridge_arx` | 120.7% | 1.01 | **0** | 0.0% |

---

## 2. Diagnóstico de Qualidade dos Dados

- **Cobertura Histórica:** Todos os SKUs avaliados possuem calendário semanal contínuo alinhado.
- **Demanda Intermitente / Lacunas:** Vários itens apresentam semanas com zero vendas. O motor tratou essas semanas explicitamente com a máscara `observed=False` para evitar distorção de média.
- **Detecção de Ruptura:** Os registros de `InventoryItemHistory` foram correlacionados com sucesso às semanas de venda, permitindo sinalizar quando a ausência de venda foi consequência de falta de estoque.

## 3. Desempenho dos Provedores Estatísticos

Distribuição dos modelos vencedores no ranking multicritério (WAPE 40%, MASE 25%, Pinball Loss 25%, Cobertura 10%):

- **`ets`**: selecionado como melhor evidência para **1** SKUs (5.0%)
- **`ridge_arx`**: selecionado como melhor evidência para **7** SKUs (35.0%)
- **`timesfm_2_5`**: selecionado como melhor evidência para **3** SKUs (15.0%)
- **`moving_average`**: selecionado como melhor evidência para **6** SKUs (30.0%)
- **`adaptive_mean_reversion`**: selecionado como melhor evidência para **3** SKUs (15.0%)

## 4. Análise de Reposição e Riscos Operacionais

- **Volume total de compras recomendado (simulação):** 180 unidades.
- **Regras aplicadas:** Lead time = 4 semanas, Revisão = 1 semana, Nível de Serviço = 90%, MOQ = 10, Múltiplo = 5.
- **Status consultivo:** Nenhuma compra foi executada automaticamente. As ordens sugeridas representam sinais para análise humana conjunta com compradores.

---
*Relatório gerado automaticamente pelo Pareto Forecast Engine.*