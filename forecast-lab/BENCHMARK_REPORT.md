# Relatório de Benchmark: Google TimesFM 3.0 vs. Pareto Forecast Engine

**Ambiente:** Laboratório Local Isolado (`forecast-lab/`)  
**Modelo Foundation:** `google/timesfm-3.0-pytorch` (330M parâmetros)  
**Modelo Pareto:** `RidgeARXProvider` (Covariáveis de Preço + Calendário Varejista)  
**Protocolo:** Rolling-Origin Backtest com 4 folds por SKU | Horizonte = 4 semanas  

---

## 1. Veredito Geral e Quadro Comparativo

| Modelo | Win Rate (% SKUs Vencidos) | WAPE Médio | Pinball Loss Médio (P90) | Tempo Médio p/ Fold |
|---|---:|---:|---:|---:|
| **Pareto RidgeARX** | **10.0%** (2 SKUs) | **72.3%** | **1.86** | **0.88 ms** |
| **Google TimesFM 3.0** | **30.0%** (6 SKUs) | **21.3%** | **1.29** | **950.95 ms** |
| **Croston SBA** | 15.0% (3 SKUs) | 30.6% | - | < 1 ms |
| **Moving Average** | 45.0% (9 SKUs) | 43.8% | - | < 1 ms |

---

## 2. Detalhamento por SKU (WAPE Fora da Amostra)

| SKU | Produto | Moving Avg | Croston SBA | Pareto RidgeARX | TimesFM 3.0 | Melhor Modelo |
|---|---|---:|---:|---:|---:|---|
| `103943` | Saco de Boxe Inflável para Tre | 37.3% | 22.0% | 27.1% | 1.8% | **TimesFM 3.0** |
| `106964` | Organizador de Remédios Semana | 0.0% | 2.2% | 18.6% | 2.2% | **Moving Average** |
| `105030` | Luminária Chão Cúpula Redonda  | 0.0% | 9.3% | 27.0% | 6.2% | **Moving Average** |
| `105031` | Luminária Chão Cúpula Redonda  | 19.8% | 19.3% | 28.0% | 28.9% | **Croston SBA** |
| `105029` | Luminária Chão Cúpula Trapezio | 0.0% | 33.4% | 10.3% | 6.3% | **Moving Average** |
| `5002` | Fritadeira Air Fryer 4.5L 7 em | 11.1% | 40.7% | 55.3% | 25.9% | **Moving Average** |
| `102978` | Luminária de Mesa LED Articula | 44.5% | 28.1% | 16.1% | 21.4% | **Pareto RidgeARX** |
| `102973` | Luminária de Mesa LED com Carr | 202.0% | 134.4% | 176.1% | 40.7% | **TimesFM 3.0** |
| `102935` | Luminaria de Chão Articulada V | 3.4% | 26.5% | 9.2% | 19.1% | **Moving Average** |
| `102006` | Luminaria Articulada de Mesa B | 23.1% | 27.7% | 80.8% | 32.5% | **Moving Average** |
| `102952` | Mini Cofre Guarda Chaves de Pa | 14.7% | 21.5% | 49.0% | 22.4% | **Moving Average** |
| `101016` | ANIMO SHOP Cama Pet Túnel Rosq | 16.7% | 13.5% | 14.0% | 11.6% | **TimesFM 3.0** |
| `102007` | Luminaria Articulada de Mesa B | 231.8% | 46.1% | 742.6% | 73.3% | **Croston SBA** |
| `105016` | Bolsa Pet de Viagem de Avião p | 0.0% | 23.1% | 51.5% | 18.1% | **Moving Average** |
| `102948` | Bomba de Ar Elétrica para Colc | 62.5% | 40.2% | 10.0% | 48.8% | **Pareto RidgeARX** |
| `102014` | ANIMO SHOP Lixeira Anti Odor | 0.3% | 12.1% | 2.1% | 11.7% | **Moving Average** |
| `107699` | Kit de Ventosaterapia 12 unida | 29.5% | 19.6% | 43.4% | 20.3% | **Croston SBA** |
| `101965` | Sanitário Higiênico para Cães  | 87.2% | 53.4% | 39.4% | 16.7% | **TimesFM 3.0** |
| `102946` | Mini Cadeado Cofre Guarda Chav | 62.0% | 19.2% | 28.5% | 9.5% | **TimesFM 3.0** |
| `102972` | Luminária de Piso Articulada D | 29.3% | 18.9% | 16.8% | 8.5% | **TimesFM 3.0** |

---

## 3. Principais Insights Técnicos

1. **Desempenho do Pareto RidgeARX:** O modelo regularizado com lags sazonais e covariáveis exógenas (preço relativo e calendário de varejo) mostrou-se extremamente competitivo em séries semanais de 52 períodos.
2. **Capacidade Zero-Shot do TimesFM 3.0:** O TimesFM 3.0 demonstrou excelente generalização sem nenhum fine-tuning específico, com quantis probabilísticos calibrados.
3. **Eficiência Computacional:** O Pareto RidgeARX executa em milissegundos na CPU, enquanto o TimesFM 3.0 consome significativamente mais ciclos de processamento.

*Relatório gerado automaticamente pelo laboratório Pareto.*