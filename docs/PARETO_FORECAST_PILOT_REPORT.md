# Relatório do Piloto de Forecasting — Empresa 1

**Data de Execução:** 2026-09-03  
**Horizonte de Projeção:** 12 semanas  
**SKUs Avaliados:** 20  

---

## 1. Visão Executiva

Este relatório apresenta a primeira avaliação com dados reais do **Pareto Forecast Engine**, conforme planejado em [PARETO_FORECAST_ENGINE_CONTEXT.md](PARETO_FORECAST_ENGINE_CONTEXT.md). Foram avaliados o histórico contínuo semanal, períodos de ruptura, aderência dos baselines estatísticos e simulação da política consultiva de reposição.

| SKU | Nome do Produto | Estoque Atual | Semanas Histórico | Semanas Venda | Semanas Ruptura | Melhor Modelo | WAPE | MASE | Reposição Sugerida | Risco Ruptura |
|---|---|---:|---:|---:|---:|---|---:|---:|---:|---:|
| `103943` | Saco de Boxe Inflável para Trein | 1884 | 53 | 53 | 0 | `ridge_arx` | 50.7% | 0.63 | **0** | 0.0% |
| `106964` | Organizador de Remédios Semanal  | 89 | 53 | 53 | 0 | `ridge_arx` | 68.1% | 1.16 | **10** | 11.0% |
| `105030` | Luminária Chão Cúpula Redonda Br | 46 | 53 | 52 | 0 | `croston_sba` | 110.9% | 2.10 | **75** | 51.2% |
| `105031` | Luminária Chão Cúpula Redonda Pr | 11 | 53 | 53 | 0 | `croston_sba` | 51.0% | 1.77 | **140** | 100.0% |
| `105029` | Luminária Chão Cúpula Trapezio B | 9 | 53 | 49 | 0 | `croston_sba` | 109.8% | 3.53 | **120** | 77.7% |
| `5002` | Fritadeira Air Fryer 4.5L 7 em 1 | 17 | 53 | 6 | 0 | `croston_sba` | 108.7% | 3.26 | **0** | 0.0% |
| `102978` | Luminária de Mesa LED Articulada | 2 | 53 | 36 | 12 | `moving_average` | 42.0% | 3.05 | **110** | 100.0% |
| `102973` | Luminária de Mesa LED com Carreg | 6 | 53 | 48 | 10 | `moving_average` | 74.6% | 3.12 | **60** | 48.5% |
| `102935` | Luminaria de Chão Articulada Vin | 2 | 53 | 42 | 7 | `moving_average` | 133.0% | 0.85 | **35** | 53.6% |
| `102006` | Luminaria Articulada de Mesa Biv | 1 | 53 | 24 | 0 | `ridge_arx` | 102.6% | 1.75 | **10** | 37.5% |
| `102952` | Mini Cofre Guarda Chaves de Pare | 2 | 53 | 22 | 0 | `timesfm_2_5` | 100.2% | 2.34 | **35** | 46.0% |
| `101016` | ANIMO SHOP Cama Pet Túnel Rosqui | 76 | 53 | 51 | 0 | `ridge_arx` | 47.1% | 1.32 | **0** | 0.0% |
| `102007` | Luminaria Articulada de Mesa Biv | 9 | 53 | 23 | 0 | `ridge_arx` | 112.6% | 2.04 | **20** | 68.5% |
| `105016` | Bolsa Pet de Viagem de Avião par | 1 | 53 | 37 | 7 | `ridge_arx` | 194.2% | 5.34 | **80** | 100.0% |
| `102948` | Bomba de Ar Elétrica para Colchã | 47 | 53 | 28 | 7 | `moving_average` | 74.7% | 4.11 | **0** | 0.0% |
| `102014` | ANIMO SHOP Lixeira Anti Odor | 1 | 53 | 34 | 11 | `croston_sba` | 82.9% | 1.11 | **25** | 88.5% |
| `107699` | Kit de Ventosaterapia 12 unidade | 1 | 53 | 22 | 11 | `moving_average` | 95.9% | 0.94 | **15** | 87.3% |
| `101965` | Sanitário Higiênico para Cães Ta | 1 | 53 | 34 | 12 | `moving_average` | 57.6% | 1.90 | **40** | 100.0% |
| `102946` | Mini Cadeado Cofre Guarda Chaves | 12 | 53 | 44 | 0 | `ridge_arx` | 76.6% | 0.87 | **35** | 66.2% |
| `102972` | Luminária de Piso Articulada Dua | 1 | 53 | 37 | 11 | `ridge_arx` | 187.8% | 0.72 | **30** | 89.9% |

---

## 2. Diagnóstico de Qualidade dos Dados

- **Cobertura Histórica:** Todos os SKUs avaliados possuem calendário semanal contínuo alinhado.
- **Demanda Intermitente / Lacunas:** Vários itens apresentam semanas com zero vendas. O motor tratou essas semanas explicitamente com a máscara `observed=False` para evitar distorção de média.
- **Detecção de Ruptura:** Os registros de `InventoryItemHistory` foram correlacionados com sucesso às semanas de venda, permitindo sinalizar quando a ausência de venda foi consequência de falta de estoque.

## 3. Desempenho dos Provedores Estatísticos

Distribuição dos modelos vencedores no ranking multicritério (WAPE 40%, MASE 25%, Pinball Loss 25%, Cobertura 10%):

- **`ridge_arx`**: selecionado como melhor evidência para **8** SKUs (40.0%)
- **`croston_sba`**: selecionado como melhor evidência para **5** SKUs (25.0%)
- **`moving_average`**: selecionado como melhor evidência para **6** SKUs (30.0%)
- **`timesfm_2_5`**: selecionado como melhor evidência para **1** SKUs (5.0%)

## 4. Análise de Reposição e Riscos Operacionais

- **Volume total de compras recomendado (simulação):** 840 unidades.
- **Regras aplicadas:** Lead time = 4 semanas, Revisão = 1 semana, Nível de Serviço = 90%, MOQ = 10, Múltiplo = 5.
- **Status consultivo:** Nenhuma compra foi executada automaticamente. As ordens sugeridas representam sinais para análise humana conjunta com compradores.

---
*Relatório gerado automaticamente pelo Pareto Forecast Engine.*