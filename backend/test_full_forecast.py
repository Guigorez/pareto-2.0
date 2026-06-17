import asyncio
from app.core.database import async_session_factory
from app.modules.forecasting.service import _get_sku_sales_series, _fit_forecast
import sys

async def test_full_forecast():
    async with async_session_factory() as db:
        test_sku = "418"
        print(f"Calling _get_sku_sales_series for sku '{test_sku}'...")
        try:
            series = await _get_sku_sales_series(test_sku, db)
            print(f"Series returned! Length: {len(series)}")
            print(f"Is Empty: {series.empty}")
            if not series.empty:
                print(series.head())
                print(series.tail())
                
                print("\nCalling _fit_forecast...")
                forecast = _fit_forecast(series, horizon=30)
                print(f"Forecast returned! Type: {forecast.get('model')}")
                print(f"Predictions length: {len(forecast.get('predictions', []))}")
            else:
                print("Series is EMPTY! This means no_data will be returned.")
        except Exception as e:
            print(f"Exception occurred: {e}")

if __name__ == "__main__":
    asyncio.run(test_full_forecast())
