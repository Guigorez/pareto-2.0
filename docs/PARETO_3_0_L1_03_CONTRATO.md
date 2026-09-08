# Pareto 3.0 — Contrato Semântico de Forecast Consultivo e Hardening (L1-03)

- **Data:** 07/09/2026.
- **Status:** Entregue para avaliação da coordenação (Gemini 3.8 Flash, execução direta).
- **Módulos:** `backend/app/modules/forecasting/consultative/`, `backend/app/modules/forecasting/providers/timesfm.py`, `backend/tests/test_forecasting_consultative_contract.py`.
- **Referências:** Cartão L1-03 de [Plano Leva 1](PARETO_3_0_LEVA_01.md), Seção 3.3 e 5.4 de [Baseline L1-00](PARETO_3_0_L1_BASELINE.md), [Centro de Operações](../PARETO_3_0_CENTRO_DE_OPERACOES.md).

---

## 1. Objetivo e Escopo

Entregar o contrato consultável de previsão de demanda com origem comprovada, validade temporal e incerteza honesta, eliminando dados sintéticos (resolução do **Achado F11** e diretriz **R04**) e conectando formalmente a demanda ao motor de projeção de disponibilidade de **L1-02**.

---

## 2. Resolução do Achado F11 (Hardening de TimesFM)

No arquivo `backend/app/modules/forecasting/providers/timesfm.py`, quando `quantiles_raw is None`, o código anterior executava:
```python
# CÓDIGO ANTERIOR (F11 - PROIBIDO):
q_matrix = np.column_stack([point_arr * q for q in quantile_levels])
```
Essa multiplicação artificial por `0.1..0.9` fabricava uma distribuição estatística unicamente para preencher a matriz exigida pela classe legada `ForecastResult`.

### Correção Implementada:
1. O provedor `TimesFMProvider` agora verifica a presença de quantis brutos reais: se `quantiles_raw is None`, recusa a fabricação sintética e levanta:
   ```python
   raise ForecastProviderUnavailable(
       "TimesFM checkpoint raw quantiles not available; refusing to "
       "manufacture synthetic distribution."
   )
   ```
2. O contrato `QuantileDistribution` valida e proíbe estritamente a flag `is_synthetic_fallback=True` (dispara `ValueError` em tempo de instanciação).
3. A incerteza probabilística só é reportada quando apurada e verificada; caso contrário, `distribution` é mantido como `None` de forma transparente.

---

## 3. Contratos Semânticos Implementados (`forecasting/consultative/contracts.py`)

### 3.1. Estados de Prontidão (`ForecastReadinessStatus`)
- `QUALIFIED`: Previsão gerada por modelo treinado e homologado com backtesting causal fora da amostra (mínimo de 2 folds com WAPE $\le 0.50$).
- `BENCHMARK_EXPLORATORY`: Piloto experimental ou histórico curto sob avaliação técnica; utilizável com cautela.
- `EXPIRED`: Previsão expirada cujo timestamp de execução excedeu o limite máximo configurado (default: 14 dias).
- `UNAVAILABLE`: Provedor indisponível, ausência de dados de venda no ERP ou sem checkpoint homologado. **Nunca inventa previsão pontual (ponto é `None`).**

### 3.2. Natureza da Demanda (`DemandObservationType`)
- `OBSERVED_SALES`: Demanda real faturada comprovada em vendas.
- `LATENT_DEMAND_ESTIMATED`: Demanda latente desreprimida calculada durante períodos de ruptura de estoque.
- `REAL_ZERO`: Estoque disponível mas com zero vendas reais comprovadas (não gera demanda não atendida).
- `MISSING_OBSERVATION`: Ausência de registro ou falha de leitura no ERP.
- `STOCKOUT`: Período de ruptura comprovada.

### 3.3. Contrato Principal (`DemandForecastContract`)
- Campos: `company_id`, `canonical_sku`, `run_id`, `provider`, `model_version`, `execution_timestamp`, `readiness`, `frequency` ("D", "W", "M"), `horizon`, `point_forecast`, `distribution`, `backtest_quality`, `limitations_notes`, `demand_type`.
- Invariantes: Se `readiness == UNAVAILABLE`, `point_forecast` e `distribution` são obrigatoriamente `None`.

---

## 4. Adapter e Integração com L1-02 (`ForecastingConsultativeAdapter`)

O adapter [`ForecastingConsultativeAdapter`](../backend/app/modules/forecasting/consultative/adapter.py) converte o forecast consultivo diretamente em uma sequência de `DemandPeriod` compatível com o motor puro de disponibilidade de L1-02 (`project_availability`):

- **Previsão Indisponível ou Expirada (`UNAVAILABLE` / `EXPIRED`):**  
  Gera `DemandPeriod.unknown(...)` com `is_known=False` e `expected_quantity=None`.  
  O motor de L1-02 recebe essa ausência e marca `ReadingState.PARTIAL` e `CoverageState.UNKNOWN`, alertando os copilotos de que a ruptura não pode ser atestada com certeza.
- **Demanda Zero Comprovada:**  
  Gera `DemandPeriod.known(..., quantity=0.0, is_zero=True)`, mantendo o estoque intacto sem inventar perda de venda.
- **Previsão Qualificada:**  
  Gera intervalos de datas precisos de acordo com a frequência ("D" para dias, "W" para blocos de 7 dias, "M" para blocos de 30 dias), sem fabricar ruído diário artificial quando a frequência for semanal.

---

## 5. Declaração Formal do Gate GF (Forecasting Produtivo)

Conforme determinado em `docs/PARETO_3_0_LEVA_01.md`:
- **Estado de GF:** **PENDENTE DE HOMOLOGAÇÃO DE PRODUÇÃO**.
- Os contratos e adapters estão 100% implementados e testados com fixtures controladas e mocks de modelo.
- Nenhuma validação em ambiente de produção ou melhoria universal de acurácia é alegada sem a execução de benchmark reproduzível com dados reais autorizados.

---

## 6. Cobertura da Suíte de Testes

Os 10 testes implementados em [`backend/tests/test_forecasting_consultative_contract.py`](../backend/tests/test_forecasting_consultative_contract.py) cobrem:
1. `test_timesfm_refuses_synthetic_quantiles_when_raw_are_missing`: TimesFM recusa quantis sintéticos quando ausentes (F11).
2. `test_timesfm_accepts_verified_raw_quantiles`: TimesFM aceita quantis reais quando fornecidos pelo modelo.
3. `test_quantile_distribution_rejects_synthetic_flag`: Bloqueio estrito de flag sintética no contrato.
4. `test_quantile_distribution_validates_monotonicity_and_bounds`: Validação de monotonia estrita e limites (0, 1).
5. `test_consultative_adapter_unavailable_when_no_run`: Geração de contrato UNAVAILABLE honesto.
6. `test_consultative_adapter_detects_expired_forecast`: Detecção automática de forecast defasado no tempo.
7. `test_consultative_adapter_qualifies_with_validated_backtest`: Qualificação automática com base em métricas de backtest.
8. `test_to_demand_periods_for_unavailable_contract`: Conversão para períodos desconhecidos (R02).
9. `test_to_demand_periods_for_qualified_daily_and_weekly`: Conversão temporal exata diária e semanal com zero comprovado.
10. `test_l1_02_availability_projection_with_consultative_forecast_demand`: Integração ponta a ponta com o motor de disponibilidade de L1-02.
