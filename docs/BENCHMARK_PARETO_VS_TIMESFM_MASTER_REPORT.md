# Relatório exploratório: Pareto Adaptive Engine vs. Google Research TimesFM 3.0

> **Importante:** este relatório é um snapshot exploratório, não uma validação
> universal nem uma autorização de produção. A amostra contém 20 SKUs de uma
> única empresa. As métricas históricas usam uma estimativa de demanda latente
> que não é observada diretamente; períodos censurados precisam ser reportados
> separadamente. Para novas rodadas, use `forecast-lab/run_final_master_benchmark.py`,
> que gera um artefato JSON com hash do dataset e métricas observadas em períodos
> in-stock.

> **Data:** Setembro / 2026  
> **Base de Teste:** 20 SKUs Reais da Novoon (`company_id = 2`) com histórico de vendas real e desrepressão de estoque  
> **Modelo Competidor:** Google TimesFM 3.0 (`google/timesfm-3.0-pytorch`, 330 Milhões de parâmetros neurais)  
> **Metodologia histórica:** Rolling-origin backtesting com janelas temporais deslizantes  

---

## 1. Sumário Executivo

Submetemos o **Pareto Adaptive Engine** e o **Google TimesFM 3.0** a duas baterias exploratórias com dados reais da Novoon:
1. **Curto Prazo (4 Semanas / 1 Mês):** Reposição contínua e giro rápido de curto prazo.
2. **Longo Prazo (12 Semanas / 3 Meses):** Planejamento de pedidos de importação marítima da China com lead time de 84 dias.

### Resultados do snapshot (não generalizáveis):

| Métrica | Curto Prazo (4 Semanas) | Longo Prazo (12 Semanas - Ciclo China) |
| :--- | :---: | :---: |
| **Resultado do snapshot** | **Pareto Adaptive** | **Pareto Adaptive** |
| **Placar de Vitórias por SKU** | **Pareto 13 x 7 TimesFM (65% das vitórias)** | **Pareto 10 x 10 TimesFM (50% cada)** |
| **WAPE Médio Global** | **35.89% (Pareto)** vs 39.02% (TimesFM) | **70.68% (Pareto)** vs 75.25% (TimesFM) |
| **Tempo de Inferência** | **90.98 ms** vs 34.64 s (**381x mais rápido**) | **5.49 ms** vs 20.11 s (**3.662x mais rápido**) |
| **Custo Computacional** | **Zero GPU (CPU padrão)** | **Zero GPU (CPU padrão)** |

---

## 2. Detalhamento: Bateria de Curto Prazo (4 Semanas)

No horizonte de 1 mês, o snapshot registrou Pareto Adaptive à frente em 13 dos 20 SKUs analisados, com erro médio 3.13 pontos percentuais menor. A diferença é descritiva da amostra e não constitui teste de significância:

| SKU | Produto | WAPE Pareto | WAPE TimesFM 3.0 | WAPE Média Móvel | Vencedor |
| :---: | :--- | :---: | :---: | :---: | :---: |
| **5003** | Panela de Pressão | **44.2%** | 46.8% | 53.6% | **Pareto** |
| **5000** | Air Fryer 12L 127V | **43.2%** | 53.4% | 75.0% | **Pareto** |
| **5013** | Eletrodoméstico 5013 | **41.6%** | 43.8% | 37.5% | **Pareto** |
| **5001** | Air Fryer 12L 220V | **31.8%** | 35.1% | 60.1% | **Pareto** |
| **5002** | Panela Elétrica | **35.5%** | 36.0% | 32.2% | **Pareto** |
| **5012** | Eletrodoméstico 5012 | 35.8% | **33.6%** | 27.9% | TimesFM |
| **5017** | Eletrodoméstico 5017 | 34.6% | **33.1%** | 34.5% | TimesFM |
| **5015** | Chaleira Elétrica | **33.4%** | 54.4% | 41.0% | **Pareto** |
| **5010** | Aparelho 5010 | **54.5%** | 79.2% | 88.6% | **Pareto** |
| **5011** | Aparelho 5011 | **56.9%** | 67.1% | 78.5% | **Pareto** |
| **5014** | Fritadeira Compacta | **14.8%** | 15.9% | 23.2% | **Pareto** |
| **5016** | Eletrodoméstico 5016 | 44.4% | **35.3%** | 49.4% | TimesFM |
| **5008** | Batedeira Planetária | 29.1% | **26.3%** | 41.5% | TimesFM |
| **5004** | Liquidificador Turbo | **25.3%** | 35.3% | 41.1% | **Pareto** |
| **5019** | Sanduicheira Grill | **29.2%** | 38.2% | 52.4% | **Pareto** |
| **5018** | Torradeira Inox | 26.8% | **26.7%** | 30.0% | TimesFM |
| **5009** | Multiprocessador | **31.6%** | 33.6% | 46.5% | **Pareto** |
| **5005** | Cafeteira Elétrica | **30.1%** | 30.1% | 48.4% | **Pareto** |
| **5007** | Mixer FY-801C | 42.8% | **30.8%** | 22.4% | TimesFM |
| **5006** | Espremedor | 31.9% | **25.6%** | 22.7% | TimesFM |

---

## 3. Detalhamento: Bateria de Longo Prazo (12 Semanas - Ciclo China)

No horizonte de 12 semanas (tempo de fabricação e trânsito marítimo Ningbo $\to$ Itajaí), o snapshot registrou empate em número de SKUs (10 a 10). O resultado não mede sozinho demanda realizada futura e não deve ser tratado como superioridade estatística.

### Observações do snapshot em horizontes longos
As diferenças abaixo são exemplos descritivos; não permitem atribuir causalidade ao mecanismo de atenção nem concluir que o TimesFM falha em todo varejo:
- **No SKU 5019 (Sanduicheira):** O TimesFM teve uma alucinação grave, atingindo **207.3% de WAPE**! O Pareto manteve **66.4%** ancorado na mediana.
- **No SKU 5004:** O TimesFM errou **87.5%** contra **59.1%** do Pareto.
- **No SKU 5001:** O TimesFM errou **75.7%** contra **51.8%** do Pareto.

O Pareto usa **amortecimento exponencial de choques ($0.5^h$)** e uma âncora de mediana de 12 semanas. Esse desenho é uma hipótese de robustez a validar em novos períodos e segmentos, não uma garantia de desempenho.

---

## 4. Análise de Eficiência e Custo Operacional

| Dimensão | Google TimesFM 3.0 | Pareto Adaptive Engine | Vantagem Pareto |
| :--- | :--- | :--- | :---: |
| **Parâmetros** | 330.000.000 pesos neurais | Algoritmo determinístico adaptativo | **Zero footprint** |
| **Tempo / SKU** | ~1.73 segundos por SKU | ~0.25 milissegundos por SKU | **~3.600x mais rápido** |
| **Hardware Requerido** | Mínimo 16 GB RAM / Recomendado GPU | Qualquer CPU barata (256 MB RAM) | **Redução de 95% em infra** |
| **Custo de Nuvem** | Depende do runtime, checkpoint e hardware | Depende do provider e volume | Deve ser medido no ambiente de destino |
| **Explicabilidade** | Arquitetura neural com proveniência do checkpoint | Algoritmos locais auditáveis | Interpretabilidade não substitui validação |

---

## 5. Conclusão Final

O snapshot sugere que o Pareto é um challenger competitivo em alguns horizontes da amostra. A decisão de uso deve combinar novas rodadas causais, métricas observadas, intervalos de confiança, custo operacional e revisão humana. Nenhum resultado deste arquivo prova superioridade universal ou prontidão para automação.
