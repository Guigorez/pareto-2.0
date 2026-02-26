import api from '@/services/api';

export interface ForecastPoint {
    date: string;
    predicted: number;
    lower: number;
    upper: number;
}

export interface HistoricalPoint {
    date: string;
    qty: number;
}

export interface StockoutInfo {
    days_until_stockout: number | null;
    stockout_date: string | null;
    risk_level: 'critical' | 'warning' | 'safe';
}

export interface SkuForecast {
    sku: string;
    product_name: string;
    current_stock: number;
    data_points: number;
    model_type: string;
    mape: number | null;
    historical: HistoricalPoint[];
    forecast: ForecastPoint[];
    totals: {
        forecast_30d: number;
        forecast_60d: number;
        forecast_90d: number;
    };
    stockout: StockoutInfo;
    interpretation: string;
}

export interface RiskItem {
    sku: string;
    product_name: string;
    current_stock: number;
    forecast_30d: number;
    days_until_stockout: number | null;
    stockout_date: string | null;
    risk_level: 'critical' | 'warning' | 'safe';
    mape: number | null;
}

export const forecastApi = {
    getSku: (sku: string) =>
        api.get<SkuForecast>(`/forecast/${sku}`).then(r => r.data),

    getTopRisk: (limit = 10) =>
        api.get<{ risks: RiskItem[]; total: number }>(`/forecast/top-risk?limit=${limit}`).then(r => r.data),

    generateAlerts: () =>
        api.post<{ alerts_created: number }>('/forecast/alerts').then(r => r.data),
};
