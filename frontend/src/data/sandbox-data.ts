/**
 * Dados fictícios para o Modo Sandbox / Modo Teste.
 * Valores baseados no design "Depois" do dashboard.
 *
 * Estes dados são retornados pelos hooks quando o modo sandbox está ativo,
 * em vez de fazer chamadas reais à API.
 */

import type {
    DashboardResponse,
    DashboardKPIs,
    ProductPerformance,
    ChannelPerformance,
    KPISeries,
    CityPerformance,
} from '@/types/dashboard'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Gera uma série de pontos diários para os últimos N dias */
function generateDailySeries(days: number, baseValue: number, variance: number = 0.3) {
    const points = []
    const today = new Date()
    for (let i = days - 1; i >= 0; i--) {
        const date = new Date(today)
        date.setDate(date.getDate() - i)
        const dateStr = date.toISOString().split('T')[0]
        // Gera variação realista com tendência de crescimento
        const dayFactor = 1 + (Math.sin(i * 0.5) * variance) + (i < days / 2 ? -0.1 : 0.1)
        const weekendFactor = [0, 6].includes(date.getDay()) ? 0.6 : 1
        const value = Math.round(baseValue * dayFactor * weekendFactor)
        points.push({ date: dateStr, value: Math.max(0, value) })
    }
    return points
}

// ---------------------------------------------------------------------------
// KPIs
// ---------------------------------------------------------------------------

const SANDBOX_KPIS: DashboardKPIs = {
    total_revenue: 48568.30,
    total_orders: 128,
    total_items: 267,
    average_ticket: 64.50,
    average_cost: 38.20,
    gross_margin_percent: 15.4,
    consolidated_revenue: 48568.30,
    coverage_pct: 94.2,
}

// ---------------------------------------------------------------------------
// Top Products
// ---------------------------------------------------------------------------

const SANDBOX_TOP_PRODUCTS: ProductPerformance[] = [
    {
        product_sku: 'SKU-001',
        product_name: 'Cadeira Ergonômica Office Pro',
        orders_count: 34,
        items_sold: 42,
        total_revenue: 12580.00,
        margin_percent: 22.5,
        acos: 8.3,
        tacos: 5.1,
    },
    {
        product_sku: 'SKU-002',
        product_name: 'Monitor UltraWide 34" 144Hz',
        orders_count: 18,
        items_sold: 20,
        total_revenue: 9840.00,
        margin_percent: 18.7,
        acos: 6.2,
        tacos: 4.8,
    },
    {
        product_sku: 'SKU-003',
        product_name: 'Teclado Mecânico RGB Switch Brown',
        orders_count: 26,
        items_sold: 45,
        total_revenue: 7650.00,
        margin_percent: 28.3,
        acos: 12.1,
        tacos: 7.4,
    },
    {
        product_sku: 'SKU-004',
        product_name: 'Mouse Wireless Precision 2.4GHz',
        orders_count: 22,
        items_sold: 55,
        total_revenue: 5945.00,
        margin_percent: 32.1,
        acos: 9.8,
        tacos: 6.2,
    },
    {
        product_sku: 'SKU-005',
        product_name: 'Webcam Full HD 1080p Autofoco',
        orders_count: 15,
        items_sold: 30,
        total_revenue: 4190.00,
        margin_percent: 25.4,
        acos: 7.5,
        tacos: 5.3,
    },
    {
        product_sku: 'SKU-006',
        product_name: 'Hub USB-C 7 Portas Alumínio',
        orders_count: 13,
        items_sold: 40,
        total_revenue: 3963.30,
        margin_percent: 30.2,
        acos: 5.9,
        tacos: 3.7,
    },
    {
        product_sku: 'SKU-007',
        product_name: 'Suporte para Notebook Ajustável',
        orders_count: 10,
        items_sold: 20,
        total_revenue: 2400.00,
        margin_percent: 35.8,
        acos: 11.2,
        tacos: 8.1,
    },
    {
        product_sku: 'SKU-008',
        product_name: 'Luminária LED Desk Smart',
        orders_count: 8,
        items_sold: 15,
        total_revenue: 2000.00,
        margin_percent: 27.6,
        acos: 4.1,
        tacos: 2.9,
    },
]

// ---------------------------------------------------------------------------
// Channel Performance
// ---------------------------------------------------------------------------

const SANDBOX_CHANNELS: ChannelPerformance[] = [
    {
        channel_name: 'Mercado Livre',
        revenue: 19427.20,
        volume: 58,
        share_percent: 40.0,
        acos: 7.2,
        tacos: 4.8,
        margin_percent: 14.2,
        margin_amount: 2758.66,
    },
    {
        channel_name: 'Amazon',
        revenue: 13599.12,
        volume: 36,
        share_percent: 28.0,
        acos: 9.1,
        tacos: 6.3,
        margin_percent: 16.8,
        margin_amount: 2284.65,
    },
    {
        channel_name: 'Shopee',
        revenue: 7285.24,
        volume: 22,
        share_percent: 15.0,
        acos: 11.5,
        tacos: 8.2,
        margin_percent: 12.1,
        margin_amount: 881.51,
    },
    {
        channel_name: 'Loja Própria',
        revenue: 4856.83,
        volume: 8,
        share_percent: 10.0,
        acos: 3.2,
        tacos: 2.1,
        margin_percent: 28.5,
        margin_amount: 1384.20,
    },
    {
        channel_name: 'Magazine Luiza',
        revenue: 3399.91,
        volume: 4,
        share_percent: 7.0,
        acos: 5.8,
        tacos: 4.0,
        margin_percent: 10.3,
        margin_amount: 350.19,
    },
]

// ---------------------------------------------------------------------------
// KPI Series (30 dias)
// ---------------------------------------------------------------------------

const SANDBOX_KPI_SERIES: KPISeries = {
    total_revenue: generateDailySeries(30, 1600, 0.35),
    total_orders: generateDailySeries(30, 4, 0.4),
    average_ticket: generateDailySeries(30, 64, 0.15),
    average_cost: generateDailySeries(30, 38, 0.1),
}

// ---------------------------------------------------------------------------
// City Performance
// ---------------------------------------------------------------------------

const SANDBOX_CITIES: CityPerformance[] = [
    { city_name: 'São Paulo, SP', revenue: 14570.49, orders_count: 42 },
    { city_name: 'Rio de Janeiro, RJ', revenue: 7285.25, orders_count: 18 },
    { city_name: 'Belo Horizonte, MG', revenue: 4856.83, orders_count: 14 },
    { city_name: 'Curitiba, PR', revenue: 3885.46, orders_count: 11 },
    { city_name: 'Porto Alegre, RS', revenue: 3399.78, orders_count: 9 },
    { city_name: 'Brasília, DF', revenue: 2913.98, orders_count: 8 },
    { city_name: 'Salvador, BA', revenue: 2428.42, orders_count: 7 },
    { city_name: 'Florianópolis, SC', revenue: 1942.66, orders_count: 6 },
    { city_name: 'Recife, PE', revenue: 1457.05, orders_count: 5 },
    { city_name: 'Goiânia, GO', revenue: 971.37, orders_count: 4 },
    { city_name: 'Campinas, SP', revenue: 728.52, orders_count: 2 },
    { city_name: 'Fortaleza, CE', revenue: 485.68, orders_count: 1 },
    { city_name: 'Manaus, AM', revenue: 372.81, orders_count: 1 },
]

// ---------------------------------------------------------------------------
// Ads Dashboard (mock)
// ---------------------------------------------------------------------------

export const SANDBOX_ADS_DASHBOARD = {
    total_spend: 3842.50,
    total_revenue_attributed: 18240.00,
    roas: 4.75,
    acos: 21.1,
    impressions: 284500,
    clicks: 8920,
    ctr: 3.14,
    cpc: 0.43,
    conversions: 156,
    conversion_rate: 1.75,
    campaigns: [
        {
            campaign_name: 'ML - Cadeira Ergonômica',
            spend: 1240.00,
            revenue: 6800.00,
            roas: 5.48,
            impressions: 95000,
            clicks: 3200,
        },
        {
            campaign_name: 'AMZ - Monitor UltraWide',
            spend: 890.00,
            revenue: 4920.00,
            roas: 5.53,
            impressions: 72000,
            clicks: 2100,
        },
        {
            campaign_name: 'Shopee - Teclado Mecânico',
            spend: 650.00,
            revenue: 2850.00,
            roas: 4.38,
            impressions: 58000,
            clicks: 1800,
        },
        {
            campaign_name: 'ML - Mouse Wireless',
            spend: 420.00,
            revenue: 1890.00,
            roas: 4.5,
            impressions: 34000,
            clicks: 1020,
        },
        {
            campaign_name: 'Google Ads - Brand',
            spend: 642.50,
            revenue: 1780.00,
            roas: 2.77,
            impressions: 25500,
            clicks: 800,
        },
    ],
}

// ---------------------------------------------------------------------------
// Resposta Consolidada do Dashboard (Default)
// ---------------------------------------------------------------------------

export const SANDBOX_DASHBOARD: DashboardResponse = {
    kpis: SANDBOX_KPIS,
    top_products: SANDBOX_TOP_PRODUCTS,
    channel_performance: SANDBOX_CHANNELS,
    kpi_series: SANDBOX_KPI_SERIES,
    city_performance: SANDBOX_CITIES,
}

// ---------------------------------------------------------------------------
// Cenário 2: Zeroed (Tudo Zerado / Loja Nova)
// ---------------------------------------------------------------------------

const ZEROED_KPIS: DashboardKPIs = {
    total_revenue: 0,
    total_orders: 0,
    total_items: 0,
    average_ticket: 0,
    average_cost: 0,
    gross_margin_percent: 0,
    consolidated_revenue: 0,
    coverage_pct: 0,
}

function generateZeroDailySeries(days: number) {
    const points = []
    const today = new Date()
    for (let i = days - 1; i >= 0; i--) {
        const date = new Date(today)
        date.setDate(date.getDate() - i)
        const dateStr = date.toISOString().split('T')[0]
        points.push({ date: dateStr, value: 0 })
    }
    return points
}

export const SANDBOX_ZEROED_DASHBOARD: DashboardResponse = {
    kpis: ZEROED_KPIS,
    top_products: [],
    channel_performance: [],
    kpi_series: {
        total_revenue: generateZeroDailySeries(30),
        total_orders: generateZeroDailySeries(30),
        average_ticket: generateZeroDailySeries(30),
        average_cost: generateZeroDailySeries(30),
    },
    city_performance: [],
}

export const SANDBOX_ZEROED_ADS = {
    total_spend: 0,
    total_revenue_attributed: 0,
    roas: 0,
    acos: 0,
    impressions: 0,
    clicks: 0,
    ctr: 0,
    cpc: 0,
    conversions: 0,
    conversion_rate: 0,
    campaigns: [],
}

// ---------------------------------------------------------------------------
// Cenário 3: High Volume (Pico de Vendas / Black Friday)
// ---------------------------------------------------------------------------

const FULL_KPIS: DashboardKPIs = {
    total_revenue: 1485920.80,
    total_orders: 8940,
    total_items: 18450,
    average_ticket: 166.21,
    average_cost: 98.40,
    gross_margin_percent: 24.8,
    consolidated_revenue: 1485920.80,
    coverage_pct: 99.1,
}

const FULL_TOP_PRODUCTS: ProductPerformance[] = [
    {
        product_sku: 'SKU-BF-001',
        product_name: 'Smart TV 65" 4K OLED Ultra HDR 120Hz Pro Gaming Edition',
        orders_count: 840,
        items_sold: 890,
        total_revenue: 428900.00,
        margin_percent: 26.4,
        acos: 6.8,
        tacos: 4.2,
    },
    {
        product_sku: 'SKU-BF-002',
        product_name: 'Notebook Gamer RTX 4080 32GB DDR5 1TB SSD NVMe',
        orders_count: 512,
        items_sold: 520,
        total_revenue: 312500.00,
        margin_percent: 21.8,
        acos: 7.4,
        tacos: 5.1,
    },
    {
        product_sku: 'SKU-BF-003',
        product_name: 'Smartphone Pro Max Titanium 256GB 5G',
        orders_count: 620,
        items_sold: 635,
        total_revenue: 248000.00,
        margin_percent: 18.5,
        acos: 5.2,
        tacos: 3.8,
    },
    {
        product_sku: 'SKU-BF-004',
        product_name: 'Cadeira Gamer Ergonomic Titan Mesh Black/Gold',
        orders_count: 980,
        items_sold: 1120,
        total_revenue: 142600.00,
        margin_percent: 34.2,
        acos: 8.9,
        tacos: 6.0,
    },
    {
        product_sku: 'SKU-BF-005',
        product_name: 'Monitor Curvo 49" Odyssey DQHD 240Hz 0.03ms',
        orders_count: 240,
        items_sold: 245,
        total_revenue: 118400.00,
        margin_percent: 23.1,
        acos: 9.1,
        tacos: 5.8,
    },
    {
        product_sku: 'SKU-BF-006',
        product_name: 'Headset Wireless Pro 7.1 Surround Noise Cancelling',
        orders_count: 850,
        items_sold: 1040,
        total_revenue: 72800.00,
        margin_percent: 38.5,
        acos: 11.2,
        tacos: 7.1,
    },
    {
        product_sku: 'SKU-BF-007',
        product_name: 'Teclado Mecânico Custom Gasket Hot-Swap RGB',
        orders_count: 730,
        items_sold: 860,
        total_revenue: 54900.00,
        margin_percent: 36.0,
        acos: 10.4,
        tacos: 6.9,
    },
    {
        product_sku: 'SKU-BF-008',
        product_name: 'Mouse Sem Fio Ultraleve 4K Polling Rate 49g',
        orders_count: 920,
        items_sold: 1150,
        total_revenue: 41400.00,
        margin_percent: 41.2,
        acos: 8.1,
        tacos: 5.2,
    },
    {
        product_sku: 'SKU-BF-009',
        product_name: 'Microfone Condensador Podcast USB-C + Braço Articulado',
        orders_count: 480,
        items_sold: 520,
        total_revenue: 33800.00,
        margin_percent: 29.5,
        acos: 12.0,
        tacos: 7.8,
    },
    {
        product_sku: 'SKU-BF-010',
        product_name: 'Webcam 4K 60FPS com Anel de Luz e HDR',
        orders_count: 410,
        items_sold: 440,
        total_revenue: 32620.80,
        margin_percent: 31.0,
        acos: 9.6,
        tacos: 6.4,
    },
]

const FULL_CHANNELS: ChannelPerformance[] = [
    {
        channel_name: 'Mercado Livre',
        revenue: 624086.74,
        volume: 3840,
        share_percent: 42.0,
        acos: 7.1,
        tacos: 4.6,
        margin_percent: 25.1,
        margin_amount: 156645.77,
    },
    {
        channel_name: 'Amazon',
        revenue: 445776.24,
        volume: 2680,
        share_percent: 30.0,
        acos: 8.4,
        tacos: 5.8,
        margin_percent: 23.4,
        margin_amount: 104311.64,
    },
    {
        channel_name: 'Loja Própria (Shopify)',
        revenue: 222888.12,
        volume: 1240,
        share_percent: 15.0,
        acos: 4.2,
        tacos: 2.8,
        margin_percent: 36.8,
        margin_amount: 82022.83,
    },
    {
        channel_name: 'Shopee',
        revenue: 118873.66,
        volume: 820,
        share_percent: 8.0,
        acos: 11.8,
        tacos: 8.4,
        margin_percent: 17.5,
        margin_amount: 20802.89,
    },
    {
        channel_name: 'Magazine Luiza',
        revenue: 74296.04,
        volume: 360,
        share_percent: 5.0,
        acos: 6.5,
        tacos: 4.3,
        margin_percent: 18.2,
        margin_amount: 13521.88,
    },
]

const FULL_CITIES: CityPerformance[] = [
    { city_name: 'São Paulo, SP', revenue: 490353.86, orders_count: 2950 },
    { city_name: 'Rio de Janeiro, RJ', revenue: 237747.33, orders_count: 1430 },
    { city_name: 'Belo Horizonte, MG', revenue: 163451.29, orders_count: 980 },
    { city_name: 'Curitiba, PR', revenue: 133732.87, orders_count: 810 },
    { city_name: 'Porto Alegre, RS', revenue: 104014.46, orders_count: 620 },
    { city_name: 'Brasília, DF', revenue: 89155.25, orders_count: 540 },
    { city_name: 'Campinas, SP', revenue: 74296.04, orders_count: 450 },
    { city_name: 'Salvador, BA', revenue: 59436.83, orders_count: 360 },
    { city_name: 'Florianópolis, SC', revenue: 44577.62, orders_count: 270 },
    { city_name: 'Recife, PE', revenue: 37148.02, orders_count: 220 },
    { city_name: 'Goiânia, GO', revenue: 29718.42, orders_count: 180 },
    { city_name: 'Fortaleza, CE', revenue: 22288.81, orders_count: 130 },
]

export const SANDBOX_FULL_DASHBOARD: DashboardResponse = {
    kpis: FULL_KPIS,
    top_products: FULL_TOP_PRODUCTS,
    channel_performance: FULL_CHANNELS,
    kpi_series: {
        total_revenue: generateDailySeries(30, 49500, 0.45),
        total_orders: generateDailySeries(30, 298, 0.4),
        average_ticket: generateDailySeries(30, 166, 0.15),
        average_cost: generateDailySeries(30, 98, 0.1),
    },
    city_performance: FULL_CITIES,
}

export const SANDBOX_FULL_ADS = {
    total_spend: 94850.00,
    total_revenue_attributed: 628400.00,
    roas: 6.62,
    acos: 15.09,
    impressions: 4850000,
    clicks: 198400,
    ctr: 4.09,
    cpc: 0.48,
    conversions: 4280,
    conversion_rate: 2.16,
    campaigns: [
        {
            campaign_name: 'BF2024 - Smart TVs OLED & Displays',
            spend: 34200.00,
            revenue: 248000.00,
            roas: 7.25,
            impressions: 1850000,
            clicks: 74200,
        },
        {
            campaign_name: 'BF2024 - Notebooks RTX & Workstations',
            spend: 28900.00,
            revenue: 198500.00,
            roas: 6.87,
            impressions: 1420000,
            clicks: 58900,
        },
        {
            campaign_name: 'BF2024 - Cadeiras e Setup Ergonômico',
            spend: 18400.00,
            revenue: 112400.00,
            roas: 6.11,
            impressions: 890000,
            clicks: 39800,
        },
        {
            campaign_name: 'BF2024 - Periféricos Gamer & Áudio Pro',
            spend: 13350.00,
            revenue: 69500.00,
            roas: 5.21,
            impressions: 690000,
            clicks: 25500,
        },
    ],
}

// ---------------------------------------------------------------------------
// Helpers de Resolução por Cenário
// ---------------------------------------------------------------------------

export function getSandboxDashboard(scenario: string): DashboardResponse {
    if (scenario === 'zeroed') return SANDBOX_ZEROED_DASHBOARD
    if (scenario === 'full') return SANDBOX_FULL_DASHBOARD
    return SANDBOX_DASHBOARD
}

export function getSandboxAds(scenario: string) {
    if (scenario === 'zeroed') return SANDBOX_ZEROED_ADS
    if (scenario === 'full') return SANDBOX_FULL_ADS
    return SANDBOX_ADS_DASHBOARD
}

export function getSandboxSync(scenario: string) {
    if (scenario === 'zeroed') {
        return {
            last_sync: null,
            next_sync: new Date(Date.now() + 1000 * 60 * 60).toISOString(),
            total_cached_sales: 0,
            status: "idle"
        }
    }
    if (scenario === 'full') {
        return {
            last_sync: new Date(Date.now() - 1000 * 60 * 2).toISOString(),
            next_sync: new Date(Date.now() + 1000 * 60 * 10).toISOString(),
            total_cached_sales: 142850,
            status: "healthy"
        }
    }
    return {
        last_sync: new Date(Date.now() - 1000 * 60 * 12).toISOString(),
        next_sync: new Date(Date.now() + 1000 * 60 * 48).toISOString(),
        total_cached_sales: 5420,
        status: "healthy"
    }
}
