export type ChartType =
    | 'bar'
    | 'line'
    | 'pie'
    | 'area'
    | 'kpi'
    | 'table'
    | 'horizontal_bar'
    | 'composed';

export type MetricCategory = 'sales' | 'finance' | 'inventory';

export type TimePeriod =
    | 'current_month'
    | 'last_month'
    | 'last_3_months'
    | 'last_6_months'
    | 'ytd';

export interface MetricDefinition {
    key: string;
    label: string;
    category: MetricCategory;
    availableCharts: ChartType[];
    description?: string;
}

export interface WidgetConfig {
    id: string;
    metricKey: string;
    chartType: ChartType;
    period: TimePeriod;
    title: string;
    // Layout properties for a future grid system (optional but good to have)
    w?: number;
    h?: number;
    x?: number;
    y?: number;
}

export interface ChartDataPoint {
    name: string;
    value?: number;
    [key: string]: any; // For multi-series charts
}

export interface KPIData {
    value: number | string;
    label: string;
    prefix?: string;
    suffix?: string;
    trend?: number;
    status?: 'good' | 'bad' | 'neutral';
}

export interface StandardizedChartData {
    type: 'chart' | 'kpi' | 'table';
    data: ChartDataPoint[] | KPIData | any[];
    seriesKeys?: string[]; // e.g., ['Receitas', 'Despesas']
    colors?: string[];
    valueFormatter?: 'currency' | 'number' | 'percent' | 'default';
}
