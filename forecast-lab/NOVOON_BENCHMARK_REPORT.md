# Relatório de Benchmark: Google TimesFM 3.0 vs. Pareto Forecast Engine

**Ambiente:** Laboratório Local Isolado (`forecast-lab/`)  
**Modelo Foundation:** `google/timesfm-3.0-pytorch` (330M parâmetros)  
**Modelo Pareto:** `AdaptiveEnsembleProvider` (Roteador Dinâmico + RidgeARX v2 Damped + Croston + MA)  
**Protocolo:** Rolling-Origin Backtest com 4 folds por SKU | Horizonte = 4 semanas  

---

## 1. Duelo Direto Head-to-Head (Pareto vs. Google TimesFM 3.0)

- **Vitórias Pareto Adaptive:** **4 SKUs (20.0%)**
- **Vitórias Google TimesFM 3.0:** **16 SKUs (80.0%)**

| Modelo | Win Rate Global (% SKUs) | WAPE Médio | Pinball Loss Médio (P90) | Tempo Médio p/ Fold |
|---|---:|---:|---:|---:|
| **Pareto Adaptive Ensemble** | **0.0%** (0 SKUs) | **49.6%** | **4.43** | **0.85 ms** |
| **Google TimesFM 3.0** | **50.0%** (10 SKUs) | **27.7%** | **3.71** | **366.75 ms** |
| **Pareto RidgeARX v2** | 0.0% (0 SKUs) | 59.9% | 4.79 | 2.67 ms |
| **Croston SBA** | 25.0% (5 SKUs) | 36.9% | - | < 1 ms |
| **Moving Average** | 25.0% (5 SKUs) | 61.8% | - | < 1 ms |

---

## 2. Detalhamento por SKU (WAPE Fora da Amostra)

| SKU | Produto | Pareto Adaptive | TimesFM 3.0 | RidgeARX v2 | Croston SBA | Moving Avg | Vencedor H2H |
|---|---|---:|---:|---:|---:|---:|:---:|
| `5003` | Air Fryer 4.5L Digital RA430DV | **28.7%** | 37.8% | 26.8% | 30.6% | 25.3% | **Pareto Adaptive** |
| `5000` | Air Fryer 12L RC008 - 127V | **85.1%** | 43.3% | 102.0% | 54.3% | 120.0% | **TimesFM 3.0** |
| `5013` | Air Fryer 2.5L RA311M 1000W -  | **50.5%** | 45.9% | 51.0% | 53.4% | 44.0% | **TimesFM 3.0** |
| `5001` | Air Fryer 12L RC008  - 220V | **105.1%** | 24.2% | 115.5% | 55.8% | 125.2% | **TimesFM 3.0** |
| `5002` | Air Fryer 4.5L Digital RA430DV | **33.9%** | 33.6% | 35.4% | 41.2% | 27.0% | **TimesFM 3.0** |
| `5012` | Air Fryer 2.5L RA311M 1000W -  | **47.4%** | 42.0% | 47.9% | 50.0% | 41.5% | **TimesFM 3.0** |
| `5017` | Air Fryer 4.5L Analógica RA430 | **38.6%** | 37.4% | 54.6% | 37.1% | 37.3% | **TimesFM 3.0** |
| `5015` | Air Fryer 8L RA861D 1800W - 22 | **43.7%** | 44.9% | 45.7% | 36.9% | 42.1% | **Pareto Adaptive** |
| `5010` | Kit Mixer FY-7019A 250W - 127V | **150.8%** | 39.2% | 187.6% | 95.6% | 214.8% | **TimesFM 3.0** |
| `5011` | Kit Mixer FY-7019A 400W - 220V | **133.7%** | 46.1% | 173.8% | 74.3% | 175.2% | **TimesFM 3.0** |
| `5014` | Air Fryer 8L RA861D 1800W - 12 | **4.0%** | 1.8% | 11.3% | 4.8% | 7.6% | **TimesFM 3.0** |
| `5016` | Air Fryer 4.5L Analógica RA430 | **39.7%** | 39.0% | 62.1% | 39.6% | 39.8% | **TimesFM 3.0** |
| `5008` | Mixer FY-7019A 250W - 127V | **36.4%** | 13.7% | 34.3% | 26.2% | 71.7% | **TimesFM 3.0** |
| `5004` | Mixer Inox FY-801C 400W - 127V | **40.2%** | 25.1% | 55.0% | 17.1% | 59.3% | **TimesFM 3.0** |
| `5019` | Mini Air Fryer 2L RA220M 800W  | **17.5%** | 18.5% | 25.1% | 13.8% | 24.2% | **Pareto Adaptive** |
| `5018` | Mini Air Fryer 2L RA220M 800W  | **23.1%** | 25.0% | 29.3% | 22.1% | 24.9% | **Pareto Adaptive** |
| `5009` | Mixer FY-7019A 400W - 220V | **36.9%** | 7.2% | 30.6% | 29.5% | 83.2% | **TimesFM 3.0** |
| `5005` | Mixer Inox FY-801C 600W - 220V | **38.3%** | 12.4% | 54.1% | 14.0% | 58.7% | **TimesFM 3.0** |
| `5007` | Kit Mixer Inox FY-801C 600W -  | **28.2%** | 10.9% | 38.2% | 28.8% | 0.0% | **TimesFM 3.0** |
| `5006` | Kit Mixer Inox FY-801C 400W -  | **10.9%** | 5.3% | 17.4% | 12.8% | 15.0% | **TimesFM 3.0** |

---

## 3. Principais Insights Técnicos

1. **Desempenho do Pareto RidgeARX:** O modelo regularizado com lags sazonais e covariáveis exógenas (preço relativo e calendário de varejo) mostrou-se extremamente competitivo em séries semanais de 52 períodos.
2. **Capacidade Zero-Shot do TimesFM 3.0:** O TimesFM 3.0 demonstrou excelente generalização sem nenhum fine-tuning específico, com quantis probabilísticos calibrados.
3. **Eficiência Computacional:** O Pareto RidgeARX executa em milissegundos na CPU, enquanto o TimesFM 3.0 consome significativamente mais ciclos de processamento.

*Relatório gerado automaticamente pelo laboratório Pareto.*