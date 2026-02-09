import unittest
import numpy as np
from datetime import date, timedelta
from app.core.forecasting.engine import HoltWinters

class TestHoltWinters(unittest.TestCase):
    def setUp(self):
        self.hw = HoltWinters(seasonal_periods=7)
        self.start_date = date(2023, 1, 1)

    def test_fit_predict_perfect_seasonality(self):
        """Testa se o modelo aprende uma sazonalidade perfeita + tendência linear"""
        # Criar dados sintéticos: Tendência (10 por dia) + Sazonalidade Semanal
        # [10, 20, 30, ... 70] + [0, 5, -5, 10, -10, 2, -2] repetido
        base = np.arange(1, 30) * 10
        season = np.array([0, 5, -5, 10, -10, 2, -2] * 5)[:29]
        data = (base + season).tolist()

        # Prever 7 dias
        result = self.hw.fit_predict(data, steps=7, start_date=self.start_date)
        
        self.assertEqual(len(result.values), 7)
        self.assertEqual(len(result.dates), 7)
        
        # Verificar se a previsão segue a tendência de crescimento
        # O valor ~300 deve ser excedido
        self.assertTrue(result.values[0] > 280)
        
        # Verificar método retornado
        self.assertEqual(result.method, "holt_winters_numpy")

    def test_short_series_fallback(self):
        """Testa o fallback para média simples com poucos dados"""
        data = [100, 102, 98, 105] # < 14 pontos
        result = self.hw.fit_predict(data, steps=3, start_date=self.start_date)
        
        self.assertEqual(result.method, "naive_mean_limited_data")
        self.assertAlmostEqual(result.values[0], 101.25)

    def test_dates_alignment(self):
        """Testa se as datas futuras estão alinhadas corretamente"""
        # Se temos 20 dias de histórico
        data = [10] * 20
        # Prever 1 dia
        # Start date passado é o dia ONDE COMEÇA a previsão
        forecast_start = self.start_date + timedelta(days=20)
        
        result = self.hw.fit_predict(data, steps=1, start_date=forecast_start)
        
        self.assertEqual(result.dates[0], forecast_start)

if __name__ == '__main__':
    unittest.main()
