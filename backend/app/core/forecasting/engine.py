import numpy as np
from typing import List, Tuple, Dict, Any
from datetime import date, timedelta

class ForecastResult:
    def __init__(
        self,
        dates: List[date],
        values: List[float],
        lower: List[float],
        upper: List[float],
        method: str,
        metrics: Dict[str, float]
    ):
        self.dates = dates
        self.values = values
        self.lower = lower
        self.upper = upper
        self.method = method
        self.metrics = metrics

class HoltWinters:
    """
    Implementação robusta de Holt-Winters (Triple Exponential Smoothing)
    usando apenas Numpy. Otimizado para Python 3.14+ onde scipy pode falhar.
    
    Modelo Aditivo: Y[t] = Level[t] + Trend[t] + Season[t-p]
    """
    
    def __init__(
        self,
        seasonal_periods: int = 7,  # 7 para semanal
        alpha: float = 0.5,        # Level smoothing
        beta: float = 0.1,         # Trend smoothing
        gamma: float = 0.1,        # Seasonal smoothing
        phi: float = 0.9           # Dampening factor (0.9 to prevent runaway trends)
    ):
        self.slen = seasonal_periods
        self.alpha = alpha
        self.beta = beta
        self.gamma = gamma
        self.phi = phi
        self.params = {}
        
    def _initial_trend(self, series: np.ndarray, slen: int) -> float:
        sum_trend = 0.0
        for i in range(slen):
            sum_trend += float(series[slen + i] - series[i]) / slen
        return sum_trend / slen

    def _initial_seasonal_components(self, series: np.ndarray, slen: int) -> List[float]:
        seasonals = {}
        season_averages = []
        n_seasons = int(len(series) / slen)
        
        # Calcular médias de cada estação
        for j in range(n_seasons):
            season_sum = np.sum(series[slen * j : slen * j + slen])
            season_averages.append(season_sum / slen)
            
        # Calcular índices sazonais
        for i in range(slen):
            sum_over_avg = 0.0
            for j in range(n_seasons):
                sum_over_avg += series[slen * j + i] - season_averages[j]
            seasonals[i] = sum_over_avg / n_seasons
            
        return [seasonals[i] for i in range(slen)]

    def fit_predict(
        self, 
        series: List[float], 
        steps: int, 
        start_date: date
    ) -> ForecastResult:
        """
        Ajusta e prevê.
        Se a série for muito curta (< 2 * seasonal_periods), usa fallback para média.
        """
        if not series:
             return self._empty_result(start_date, steps, "no_data")

        y = np.array(series, dtype=float)
        n = len(y)
        
        # Fallback para séries curtas
        if n < self.slen * 2:
            return self._naive_forecast(y, steps, start_date)

        # 1. Otimização simples de parâmetros (Grid Search)
        # Em produção real, usaria scipy.optimize, mas aqui queremos Pure Python/Numpy
        best_mae = float('inf')
        best_params = (0.5, 0.1, 0.1)
        best_result = None
        
        # Grid pequeno mas efetivo
        alphas = [0.2, 0.5, 0.8]
        betas = [0.05, 0.1, 0.2]
        gammas = [0.05, 0.2, 0.5]
        
        for a in alphas:
            for b in betas:
                for g in gammas:
                    try:
                        forecast, mae = self._triple_exponential_smoothing(y, self.slen, a, b, g, steps)
                        if mae < best_mae:
                            best_mae = mae
                            best_params = (a, b, g)
                            best_result = forecast
                    except Exception:
                        continue
        
        if best_result is None:
             return self._naive_forecast(y, steps, start_date)

        # Gerar datas e intervalos
        future_dates = [start_date + timedelta(days=i) for i in range(steps)]
        
        # Intervalo de confiança simples baseado no MAE histórico
        # Assumindo distribuição normal dos erros: +/- 1.96 * MAE (aprox)
        margin = best_mae * 1.5
        lower = [max(0.0, v - margin) for v in best_result]
        upper = [v + margin for v in best_result]
        
        return ForecastResult(
            dates=future_dates,
            values=[round(v, 2) for v in best_result],
            lower=[round(l, 2) for l in lower],
            upper=[round(u, 2) for u in upper],
            method=f"holt_winters_numpy",
            metrics={"mae": round(best_mae, 2)}
        )

    def _triple_exponential_smoothing(
        self, 
        series: np.ndarray, 
        slen: int, 
        alpha: float, 
        beta: float, 
        gamma: float, 
        n_preds: int
    ) -> Tuple[List[float], float]:
        
        seasonals = self._initial_seasonal_components(series, slen)
        result = []
        errors = []
        
        # Estado inicial mais robusto: média da primeira estação
        smooth = np.mean(series[:slen])
        trend = self._initial_trend(series, slen)
        
        # Iterar sobre a série para "treinar" e calcular erro preditivo
        for i in range(len(series)):
            val = series[i]
            
            # 1. Calcular PREDIÇÃO para o ponto atual ANTES de atualizar os pesos
            # Isso é o erro real que queremos minimizar
            predicted_current = smooth + trend + seasonals[i % slen]
            errors.append(abs(predicted_current - val))
            
            # 2. Filtro de Outliers Pós-Erro: Se o erro for bizarro, suavizamos a entrada
            # para não contaminar o nível futuro de forma permanente.
            if i > slen:
                avg_recent = np.mean(series[max(0, i-slen):i])
                if val > avg_recent * 4: # Outlier detectado
                    val = avg_recent
            
            last_smooth = smooth
            
            # Sazonalidade atual
            season = seasonals[i % slen]
            
            # 3. Atualizar Nível (Level)
            smooth = alpha * (val - season) + (1 - alpha) * (smooth + trend)
            
            # 4. Atualizar Tendência
            trend = beta * (smooth - last_smooth) + (1 - beta) * trend
            
            # 5. Atualizar Sazonalidade
            seasonals[i % slen] = gamma * (val - smooth) + (1 - gamma) * season
            
        # Previsão Futura com Damping (phi)
        preds = []
        damped_trend_sum = 0.0
        for i in range(n_preds):
            m = i + 1
            damped_trend_sum += (self.phi ** m)
            idx = (len(series) + i) % slen
            
            # Predição = Smooth + Trend Acumulada Amortecida + Sazonalidade
            pred = smooth + (damped_trend_sum * trend) + seasonals[idx]
            preds.append(max(0.0, pred)) 
            
        mae = np.mean(errors) if errors else 0.0
        return preds, mae
        
    def _naive_forecast(self, y: np.ndarray, steps: int, start_date: date) -> ForecastResult:
        mean_val = float(np.mean(y))
        future_dates = [start_date + timedelta(days=i) for i in range(steps)]
        values = [mean_val] * steps
        
        return ForecastResult(
            dates=future_dates,
            values=[round(v, 2) for v in values],
            lower=[round(v * 0.8, 2) for v in values],
            upper=[round(v * 1.2, 2) for v in values],
            method="naive_mean_limited_data",
            metrics={"mae": 0.0}
        )

    def _empty_result(self, start_date: date, steps: int, msg: str) -> ForecastResult:
        return ForecastResult(
             dates=[start_date + timedelta(days=i) for i in range(steps)],
             values=[0.0] * steps,
             lower=[0.0] * steps,
             upper=[0.0] * steps,
             method=msg,
             metrics={}
        )
