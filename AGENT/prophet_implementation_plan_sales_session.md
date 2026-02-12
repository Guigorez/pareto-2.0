# Prophet Forecasting Implementation Plan

## Overview

Implementar Facebook Prophet como engine principal de previsão de vendas, com arquitetura modular para reutilização em múltiplos casos de uso (estoque, fluxo de caixa, etc.).

```mermaid
graph LR
    ERP["SQL Server (ERP)"] --> Cache["Local Cache (SQLite)"]
    Cache --> ProphetService["Prophet Service"]
    ProphetService --> ForecastCache["Forecast Cache"]
    ForecastCache --> API["FastAPI Endpoints"]
    API --> Frontend["Dashboard"]
```

---

## Fase 1: Instalação do Prophet

### Status Atual
- ❌ Prophet **NÃO está instalado**
- ⚠️ Fallback naive atualmente em uso

### Ação
```bash
pip install prophet
```

### Arquivo a Modificar
#### [MODIFY] [requirements.txt](file:///c:/Users/MatheusSampaio/Documents/Pareto%202.0/backend/requirements.txt)
Adicionar `prophet>=1.1.0`

---

## Fase 2: Configurar Prophet para Receber Dados

### Estrutura de Entrada Esperada
Prophet espera um DataFrame com exatamente 2 colunas:
- `ds`: Data (datetime)
- `y`: Valor numérico (vendas)

### Função Existente
O código atual em `forecasting.py` já faz essa conversão (linhas 187-193):
```python
df = df_polars.to_pandas()
df.columns = ["ds", "y"]
df["ds"] = pd.to_datetime(df["ds"])
```

### Validação Necessária
- Verificar se `get_daily_sales_for_forecast()` retorna dados corretos
- Confirmar formato de data (YYYY-MM-DD)
- Verificar se há valores nulos ou negativos

---

## Fase 3: Validar Histórico de Dados

### Requisitos Mínimos do Prophet
| Requisito | Mínimo | Ideal |
|-----------|--------|-------|
| Dias de histórico | 14 | 90+ |
| Frequência | Diária | Diária |
| Gaps | Nenhum | Nenhum |

### Verificações a Implementar
1. Contar dias de histórico disponíveis
2. Detectar gaps (dias sem vendas)
3. Validar valores (não-nulos, positivos)

### Arquivo a Modificar
#### [MODIFY] [forecasting.py](file:///c:/Users/MatheusSampaio/Documents/Pareto%202.0/backend/app/modules/sales/forecasting.py)
Adicionar validação robusta antes de chamar Prophet.

---

## Fase 4: Módulo Dedicado de Forecasting

### Problema Atual
O forecasting está acoplado ao módulo de vendas. Para reutilização (estoque, fluxo de caixa), precisamos de um serviço genérico.

### Nova Estrutura Proposta
```
app/core/
├── forecasting/
│   ├── __init__.py
│   ├── prophet_service.py    # Engine Prophet
│   ├── cache_service.py      # Cache de previsões
│   └── models.py             # ForecastResult, etc.
```

### Arquivos a Criar
#### [NEW] `app/core/forecasting/prophet_service.py`
```python
class ProphetService:
    """Serviço genérico de forecasting com Prophet."""
    
    def __init__(self, cache_ttl_minutes: int = 60):
        self.cache_ttl = cache_ttl_minutes
        self._forecast_cache = {}
    
    def generate_forecast(
        self,
        df: pd.DataFrame,
        periods: int,
        frequency: str = "D"
    ) -> ForecastResult:
        """
        Gera forecast para qualquer série temporal.
        
        Args:
            df: DataFrame com colunas 'ds' e 'y'
            periods: Número de períodos futuros
            frequency: 'D' (diário), 'W' (semanal), 'M' (mensal)
        """
        # 1. Validar dados
        # 2. Verificar cache
        # 3. Treinar/Prever
        # 4. Retornar resultado
```

#### [NEW] `app/core/forecasting/cache_service.py`
Cache em memória para evitar múltiplas consultas ao Prophet.

---

## Fase 5: Alimentar Gráfico com Prophet

### Endpoint Atual
`GET /sales/forecast` → `generate_current_month_forecast()`

### Mudanças Necessárias
1. Integrar `ProphetService` no endpoint
2. Estruturar resposta para o frontend
3. Adicionar metadados (método usado, confiança, etc.)

### Resposta Esperada
```json
{
  "history": [...],
  "forecast": [...],
  "summary": {
    "realized_month": 26891.95,
    "predicted_remainder": 66832.24,
    "month_total_projected": 93724.19,
    "target_month": 100000,
    "confidence_interval": 0.95
  },
  "method": "prophet",
  "model_quality": {
    "mape": 8.5,
    "rmse": 1200
  }
}
```

---

## Fase 6: Issues, Bugs e Otimização

### Performance
| Issue | Impacto | Solução |
|-------|---------|---------|
| Prophet lento no primeiro fit | Alto | Cache de modelo treinado |
| Múltiplas consultas ERP | Médio | Usar cache local (já implementado) |
| Re-treino a cada request | Alto | TTL cache de 1h |

### Bugs Conhecidos
1. ~~`realized_feb` hardcoded~~ ✅ Corrigido
2. Prophet não instalado → Fallback silencioso

### Otimizações Propostas
1. **Cache de Modelo**: Salvar modelo treinado por 1 hora
2. **Warm-up**: Treinar modelo no startup do servidor
3. **Async Training**: Treinar em background, servir último cache

---

## Verificação

### Testes Automatizados
```bash
# Verificar instalação
python -c "from prophet import Prophet; print('OK')"

# Testar endpoint
curl http://localhost:8000/api/v1/sales/forecast | jq '.method'
# Esperado: "prophet"
```

### Métricas de Sucesso
- [ ] Prophet instalado e funcionando
- [ ] Método retornado = "prophet" (não "naive")
- [ ] Latência < 2s no primeiro request
- [ ] Latência < 200ms em requests subsequentes (cache)

---

## Ordem de Execução

1. ✅ **Instalar Prophet** (`pip install prophet`)
2. 🔄 **Validar dados históricos** (verificar `get_daily_sales_for_forecast`)
3. 🔄 **Testar endpoint** (`/sales/forecast`)
4. 🔄 **Criar módulo dedicado** (`app/core/forecasting/`)
5. 🔄 **Implementar cache** (TTL 1 hora)
6. 🔄 **Otimizar** (warm-up, async)
