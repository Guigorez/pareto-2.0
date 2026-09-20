/**
 * Dados fictícios para o Modo Sandbox / Modo Teste.
 * Valores baseados no design e métricas do dashboard comercial.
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
    DashboardComparison,
} from '@/types/dashboard'
import type {
    MyDayState,
    DailyCommitment,
    ActiveFocus,
    TaskFocusPlan,
} from '@/features/work-management/my-day-types'
import type { WorkItem } from '@/features/work-management/types'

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

// ---------------------------------------------------------------------------
// Cenário 1: Demonstração Normal (~R$ 48k)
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
    net_profit: 7479.52,
    net_margin_percent: 15.4,
}

const SANDBOX_PREVIOUS_KPIS: DashboardKPIs = {
    total_revenue: 43210.00,
    total_orders: 115,
    total_items: 240,
    average_ticket: 61.20,
    average_cost: 36.50,
    gross_margin_percent: 14.8,
    consolidated_revenue: 43210.00,
    coverage_pct: 92.0,
    net_profit: 6395.08,
    net_margin_percent: 14.8,
}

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

const SANDBOX_KPI_SERIES: KPISeries = {
    total_revenue: generateDailySeries(30, 1600, 0.35),
    total_orders: generateDailySeries(30, 4, 0.4),
    average_ticket: generateDailySeries(30, 64, 0.15),
    average_cost: generateDailySeries(30, 38, 0.1),
}

const SANDBOX_PREVIOUS_SERIES: KPISeries = {
    total_revenue: generateDailySeries(30, 1440, 0.3),
    total_orders: generateDailySeries(30, 4, 0.35),
    average_ticket: generateDailySeries(30, 60, 0.12),
    average_cost: generateDailySeries(30, 36, 0.1),
}

const SANDBOX_CITIES: CityPerformance[] = [
    { city_name: 'São Paulo, SP', uf: 'SP', revenue: 14570.49, orders_count: 42 },
    { city_name: 'Rio de Janeiro, RJ', uf: 'RJ', revenue: 7285.25, orders_count: 18 },
    { city_name: 'Belo Horizonte, MG', uf: 'MG', revenue: 4856.83, orders_count: 14 },
    { city_name: 'Curitiba, PR', uf: 'PR', revenue: 3885.46, orders_count: 11 },
    { city_name: 'Porto Alegre, RS', uf: 'RS', revenue: 3399.78, orders_count: 9 },
    { city_name: 'Brasília, DF', uf: 'DF', revenue: 2913.98, orders_count: 8 },
    { city_name: 'Salvador, BA', uf: 'BA', revenue: 2428.42, orders_count: 7 },
    { city_name: 'Florianópolis, SC', uf: 'SC', revenue: 1942.66, orders_count: 6 },
    { city_name: 'Recife, PE', uf: 'PE', revenue: 1457.05, orders_count: 5 },
    { city_name: 'Goiânia, GO', uf: 'GO', revenue: 971.37, orders_count: 4 },
    { city_name: 'Campinas, SP', uf: 'SP', revenue: 728.52, orders_count: 2 },
    { city_name: 'Fortaleza, CE', uf: 'CE', revenue: 485.68, orders_count: 1 },
    { city_name: 'Manaus, AM', uf: 'AM', revenue: 372.81, orders_count: 1 },
]

const SANDBOX_COMPARISON: DashboardComparison = {
    kpis: SANDBOX_PREVIOUS_KPIS,
    kpi_series: SANDBOX_PREVIOUS_SERIES,
    channel_performance: SANDBOX_CHANNELS,
}

export const SANDBOX_DASHBOARD: DashboardResponse = {
    kpis: SANDBOX_KPIS,
    top_products: SANDBOX_TOP_PRODUCTS,
    channel_performance: SANDBOX_CHANNELS,
    kpi_series: SANDBOX_KPI_SERIES,
    city_performance: SANDBOX_CITIES,
    previous: SANDBOX_COMPARISON,
    current_month: SANDBOX_COMPARISON,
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
    net_profit: 0,
    net_margin_percent: 0,
}

const ZEROED_COMPARISON: DashboardComparison = {
    kpis: ZEROED_KPIS,
    kpi_series: {
        total_revenue: generateZeroDailySeries(30),
        total_orders: generateZeroDailySeries(30),
        average_ticket: generateZeroDailySeries(30),
        average_cost: generateZeroDailySeries(30),
    },
    channel_performance: [],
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
    previous: ZEROED_COMPARISON,
    current_month: ZEROED_COMPARISON,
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
    net_profit: 368508.35,
    net_margin_percent: 24.8,
}

const FULL_PREVIOUS_KPIS: DashboardKPIs = {
    total_revenue: 1180000.00,
    total_orders: 7200,
    total_items: 15100,
    average_ticket: 154.50,
    average_cost: 92.10,
    gross_margin_percent: 23.5,
    consolidated_revenue: 1180000.00,
    coverage_pct: 98.0,
    net_profit: 277300.00,
    net_margin_percent: 23.5,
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
    { city_name: 'São Paulo, SP', uf: 'SP', revenue: 490353.86, orders_count: 2950 },
    { city_name: 'Rio de Janeiro, RJ', uf: 'RJ', revenue: 237747.33, orders_count: 1430 },
    { city_name: 'Belo Horizonte, MG', uf: 'MG', revenue: 163451.29, orders_count: 980 },
    { city_name: 'Curitiba, PR', uf: 'PR', revenue: 133732.87, orders_count: 810 },
    { city_name: 'Porto Alegre, RS', uf: 'RS', revenue: 104014.46, orders_count: 620 },
    { city_name: 'Brasília, DF', uf: 'DF', revenue: 89155.25, orders_count: 540 },
    { city_name: 'Campinas, SP', uf: 'SP', revenue: 74296.04, orders_count: 450 },
    { city_name: 'Salvador, BA', uf: 'BA', revenue: 59436.83, orders_count: 360 },
    { city_name: 'Florianópolis, SC', uf: 'SC', revenue: 44577.62, orders_count: 270 },
    { city_name: 'Recife, PE', uf: 'PE', revenue: 37148.02, orders_count: 220 },
    { city_name: 'Goiânia, GO', uf: 'GO', revenue: 29718.42, orders_count: 180 },
    { city_name: 'Fortaleza, CE', uf: 'CE', revenue: 22288.81, orders_count: 130 },
]

const FULL_COMPARISON: DashboardComparison = {
    kpis: FULL_PREVIOUS_KPIS,
    kpi_series: {
        total_revenue: generateDailySeries(30, 39300, 0.4),
        total_orders: generateDailySeries(30, 240, 0.35),
        average_ticket: generateDailySeries(30, 154, 0.12),
        average_cost: generateDailySeries(30, 92, 0.1),
    },
    channel_performance: FULL_CHANNELS,
}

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
    previous: FULL_COMPARISON,
    current_month: FULL_COMPARISON,
}

// ---------------------------------------------------------------------------
// Ads Mock Data
// ---------------------------------------------------------------------------

export const SANDBOX_ADS_DASHBOARD = {
    total_budget: 5000.00,
    total_spent: 3842.50,
    budget_utilization: 76.85,
    roas: 4.75,
    tacos: 7.91,
    acos: 21.06,
    cpa: 24.63,
    margin_with_ads: 15.4,
    margin_without_ads: 23.31,
}

export const SANDBOX_ZEROED_ADS = {
    total_budget: 0,
    total_spent: 0,
    budget_utilization: 0,
    roas: 0,
    tacos: 0,
    acos: 0,
    cpa: 0,
    margin_with_ads: 0,
    margin_without_ads: 0,
}

export const SANDBOX_FULL_ADS = {
    total_budget: 120000.00,
    total_spent: 94850.00,
    budget_utilization: 79.04,
    roas: 6.62,
    tacos: 6.38,
    acos: 15.09,
    cpa: 22.16,
    margin_with_ads: 24.8,
    margin_without_ads: 31.18,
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

// ---------------------------------------------------------------------------
// Work Management / Meu Dia (Mocks)
// ---------------------------------------------------------------------------

const BASE_ITEM_DEFAULTS = {
    version: 1,
    approval_state: 'not_required' as const,
    visibility_scope: 'team' as const,
    assignees: [{ id: 'user-1', name: 'Economista Chefe' }],
    subtasks: [],
    created_at: '2026-09-10T08:00:00Z',
    updated_at: '2026-09-12T09:00:00Z',
}

export function getSandboxMyDay(scenario: string, date: string): MyDayState {
    const serverTime = new Date().toISOString()
    const now = Date.now()

    if (scenario === 'zeroed') {
        return {
            date,
            timezone: 'America/Sao_Paulo',
            plan_id: 990,
            active_session: null,
            next_items: [],
            completed_items: [],
            blocked_items: [],
            server_time: serverTime,
        }
    }

    if (scenario === 'full') {
        const activeTask: WorkItem = {
            ...BASE_ITEM_DEFAULTS,
            id: 201,
            title: 'Mitigar ruptura de estoque SKU-BF-001 (Smart TV 65) pós-pico de vendas',
            status: 'in_progress',
            priority: 'urgent',
            tags: ['Estoque', 'Black Friday', 'Crítico'],
            subtasks: [
                { id: 's-1', title: 'Emitir nota de transferência entre filiais', completed: true },
                { id: 's-2', title: 'Alocar doca de carregamento prioritária', completed: true },
                { id: 's-3', title: 'Atualizar saldo virtual no Mercado Livre para evitar cancelamentos', completed: false },
            ],
            due_date: date,
        }

        const activeSession: ActiveFocus = {
            id: 201,
            task_id: 201,
            started_at: new Date(now - 57 * 60 * 1000).toISOString(),
            elapsed_seconds: 3420,
            source_client: 'web',
            task: activeTask,
            focus_plan: {
                id: 201,
                task_id: 201,
                objective: 'Transferir 300 unidades de estoque do CD secundário em caráter de emergência.',
                next_action: 'Confirmar disponibilidade de frete dedicado com a transportadora Jadlog.',
                completion_criteria: [
                    { id: 'fc-1', title: 'Emitir nota de transferência entre filiais', completed: true, required: true },
                    { id: 'fc-2', title: 'Alocar doca de carregamento prioritária', completed: true, required: true },
                    { id: 'fc-3', title: 'Atualizar saldo virtual no Mercado Livre para evitar cancelamentos', completed: false, required: true },
                ],
                evidence: [],
                source: 'manual',
                version: 1,
                created_by: 'Economista',
                updated_by: 'Economista',
                created_at: new Date(now - 60 * 60 * 1000).toISOString(),
                updated_at: new Date(now - 15 * 60 * 1000).toISOString(),
            },
        }

        const nextItems: DailyCommitment[] = [
            {
                id: 1,
                task_id: 202,
                position: 0,
                commitment_status: 'active',
                source: 'my_day',
                task: {
                    ...BASE_ITEM_DEFAULTS,
                    id: 202,
                    title: 'Investigar rejeição de pagamento via Pix no checkout Shopify',
                    status: 'todo',
                    priority: 'urgent',
                    tags: ['E-commerce', 'Checkout'],
                    due_date: new Date(now - 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
                },
            },
            {
                id: 2,
                task_id: 203,
                position: 1,
                commitment_status: 'queued',
                source: 'my_day',
                scheduled_start_at: `${date}T10:00:00`,
                scheduled_end_at: `${date}T11:00:00`,
                task: {
                    ...BASE_ITEM_DEFAULTS,
                    id: 203,
                    title: 'Ajustar limites de custo diário de Ads nas campanhas Black Friday',
                    status: 'todo',
                    priority: 'urgent',
                    tags: ['Marketing', 'Ads'],
                    due_date: date,
                },
            },
            {
                id: 3,
                task_id: 204,
                position: 2,
                commitment_status: 'queued',
                source: 'my_day',
                task: {
                    ...BASE_ITEM_DEFAULTS,
                    id: 204,
                    title: 'Reunir com fornecedor de gabinetes para novo lote emergencial',
                    status: 'todo',
                    priority: 'high',
                    tags: ['Compras', 'Fornecedor'],
                    due_date: date,
                },
            },
        ]

        const completedItems: DailyCommitment[] = [
            {
                id: 4,
                task_id: 205,
                position: 3,
                commitment_status: 'completed',
                source: 'my_day',
                task: {
                    ...BASE_ITEM_DEFAULTS,
                    id: 205,
                    title: 'Verificação de contingência dos servidores e gateway ERP',
                    status: 'done',
                    priority: 'urgent',
                    tags: ['Infra', 'BIOS'],
                    completed_at: new Date(now - 3 * 60 * 60 * 1000).toISOString(),
                },
            },
            {
                id: 5,
                task_id: 206,
                position: 4,
                commitment_status: 'completed',
                source: 'my_day',
                task: {
                    ...BASE_ITEM_DEFAULTS,
                    id: 206,
                    title: 'Conferência do painel de monitoramento e logs da BIOS',
                    status: 'done',
                    priority: 'medium',
                    tags: ['Observabilidade'],
                    completed_at: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
                },
            },
            {
                id: 6,
                task_id: 207,
                position: 5,
                commitment_status: 'completed',
                source: 'my_day',
                task: {
                    ...BASE_ITEM_DEFAULTS,
                    id: 207,
                    title: 'Disparo de notificações promocionais via WhatsApp',
                    status: 'done',
                    priority: 'high',
                    tags: ['Marketing'],
                    completed_at: new Date(now - 90 * 60 * 1000).toISOString(),
                },
            },
            {
                id: 7,
                task_id: 208,
                position: 6,
                commitment_status: 'completed',
                source: 'my_day',
                task: {
                    ...BASE_ITEM_DEFAULTS,
                    id: 208,
                    title: 'Liberação de lote de expedição de pedidos da madrugada',
                    status: 'done',
                    priority: 'urgent',
                    tags: ['Logística'],
                    completed_at: new Date(now - 45 * 60 * 1000).toISOString(),
                },
            },
        ]

        const blockedItems: WorkItem[] = [
            {
                ...BASE_ITEM_DEFAULTS,
                id: 209,
                title: 'Aprovação de limite emergencial com adquirente Stone',
                status: 'blocked',
                priority: 'urgent',
                tags: ['Financeiro'],
                blocked_reason: 'Aguardando retorno do gerente comercial da adquirente',
                due_date: date,
            },
            {
                ...BASE_ITEM_DEFAULTS,
                id: 210,
                title: 'Revalidação do certificado digital A1 da filial SP',
                status: 'blocked',
                priority: 'high',
                tags: ['Fiscal'],
                blocked_reason: 'Validação presencial em cartório agendada',
                due_date: date,
            },
        ]

        return {
            date,
            timezone: 'America/Sao_Paulo',
            plan_id: 992,
            active_session: activeSession,
            next_items: nextItems,
            completed_items: completedItems,
            blocked_items: blockedItems,
            server_time: serverTime,
        }
    }

    // Default Scenario
    const defaultActiveTask: WorkItem = {
        ...BASE_ITEM_DEFAULTS,
        id: 101,
        title: 'Reconciliação e conferência de repasses Mercado Livre',
        status: 'in_progress',
        priority: 'high',
        tags: ['Financeiro', 'Mercado Livre'],
        subtasks: [
            { id: 'sub-1', title: 'Exportar extrato Mercado Pago das últimas 2 semanas', completed: true },
            { id: 'sub-2', title: 'Identificar divergências de taxas de frete', completed: false },
            { id: 'sub-3', title: 'Lançar ajuste contábil no contas a receber', completed: false },
        ],
        due_date: date,
    }

    const defaultActiveSession: ActiveFocus = {
        id: 101,
        task_id: 101,
        started_at: new Date(now - 19 * 60 * 1000).toISOString(),
        elapsed_seconds: 1140,
        source_client: 'web',
        task: defaultActiveTask,
        focus_plan: {
            id: 101,
            task_id: 101,
            objective: 'Auditar descontos de comissão e taxa fixa das últimas 2 semanas.',
            next_action: 'Cruzar relatório financeiro do Mercado Pago com faturas do Tiny ERP.',
            completion_criteria: [
                { id: 'c-1', title: 'Conferir relatório de faturamento vs conta gráfica', completed: true, required: true },
                { id: 'c-2', title: 'Identificar pedidos com divergência superior a R$ 5,00', completed: false, required: true },
                { id: 'c-3', title: 'Registrar ajuste contábil no módulo financeiro', completed: false, required: false },
            ],
            evidence: [],
            source: 'manual',
            version: 1,
            created_by: 'Economista',
            updated_by: 'Economista',
            created_at: new Date(now - 25 * 60 * 1000).toISOString(),
            updated_at: new Date(now - 5 * 60 * 1000).toISOString(),
        },
    }

    const defaultNextItems: DailyCommitment[] = [
        {
            id: 11,
            task_id: 102,
            position: 0,
            commitment_status: 'active',
            source: 'my_day',
            scheduled_start_at: `${date}T14:00:00`,
            scheduled_end_at: `${date}T15:30:00`,
            task: {
                ...BASE_ITEM_DEFAULTS,
                id: 102,
                title: 'Atualizar alíquotas de DIFAL por estado no Tiny ERP',
                status: 'todo',
                priority: 'high',
                tags: ['Fiscal', 'Tiny ERP'],
                due_date: date,
            },
        },
        {
            id: 12,
            task_id: 103,
            position: 1,
            commitment_status: 'queued',
            source: 'my_day',
            task: {
                ...BASE_ITEM_DEFAULTS,
                id: 103,
                title: 'Revisar curva ABC e estoque mínimo dos 5 maiores produtos',
                status: 'todo',
                priority: 'medium',
                tags: ['Estoque', 'S&OP'],
                due_date: date,
            },
        },
        {
            id: 13,
            task_id: 104,
            position: 2,
            commitment_status: 'queued',
            source: 'my_day',
            task: {
                ...BASE_ITEM_DEFAULTS,
                id: 104,
                title: 'Alinhar orçamento e ROAS da campanha de Ads Black Friday',
                status: 'todo',
                priority: 'urgent',
                tags: ['Marketing', 'Ads'],
                due_date: date,
            },
        },
    ]

    const defaultCompletedItems: DailyCommitment[] = [
        {
            id: 14,
            task_id: 105,
            position: 3,
            commitment_status: 'completed',
            source: 'my_day',
            task: {
                ...BASE_ITEM_DEFAULTS,
                id: 105,
                title: 'Sincronização matinal de pedidos e status de entrega',
                status: 'done',
                priority: 'medium',
                tags: ['Operação'],
                completed_at: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
            },
        },
        {
            id: 15,
            task_id: 106,
            position: 4,
            commitment_status: 'completed',
            source: 'my_day',
            task: {
                ...BASE_ITEM_DEFAULTS,
                id: 106,
                title: 'Checagem de cotação USD/BRL para contratos de importação',
                status: 'done',
                priority: 'high',
                tags: ['Sourcing', 'Câmbio'],
                completed_at: new Date(now - 3 * 60 * 60 * 1000).toISOString(),
            },
        },
    ]

    const defaultBlockedItems: WorkItem[] = [
        {
            ...BASE_ITEM_DEFAULTS,
            id: 107,
            title: 'Aprovação de verba extra para Google Ads',
            status: 'blocked',
            priority: 'high',
            tags: ['Marketing'],
            blocked_reason: 'Aguardando validação da diretoria financeira',
            due_date: date,
        },
    ]

    return {
        date,
        timezone: 'America/Sao_Paulo',
        plan_id: 991,
        active_session: defaultActiveSession,
        next_items: defaultNextItems,
        completed_items: defaultCompletedItems,
        blocked_items: defaultBlockedItems,
        server_time: serverTime,
    }
}

export function getSandboxMyDayCandidates(scenario: string, date: string): WorkItem[] {
    if (scenario === 'zeroed') {
        return [
            {
                ...BASE_ITEM_DEFAULTS,
                id: 120,
                title: 'Configurar integrações iniciais de marketplace',
                status: 'todo',
                priority: 'high',
                tags: ['Setup'],
                due_date: date,
            },
            {
                ...BASE_ITEM_DEFAULTS,
                id: 121,
                title: 'Cadastrar primeiro produto no catálogo',
                status: 'todo',
                priority: 'medium',
                tags: ['Catálogo'],
                due_date: date,
            },
        ]
    }

    if (scenario === 'full') {
        return [
            {
                ...BASE_ITEM_DEFAULTS,
                id: 211,
                title: 'Auditoria de devoluções e estornos da Black Friday',
                status: 'todo',
                priority: 'urgent',
                tags: ['Pós-Venda'],
                due_date: date,
            },
            {
                ...BASE_ITEM_DEFAULTS,
                id: 212,
                title: 'Atualizar preços promocionais na Amazon Brasil',
                status: 'todo',
                priority: 'high',
                tags: ['Pricing', 'Amazon'],
                due_date: date,
            },
            {
                ...BASE_ITEM_DEFAULTS,
                id: 213,
                title: 'Renegociar frete expresso de última milha em SP',
                status: 'todo',
                priority: 'high',
                tags: ['Logística'],
                due_date: date,
            },
            {
                ...BASE_ITEM_DEFAULTS,
                id: 214,
                title: 'Revisar saldo de crédito ICMS e apuração fiscal',
                status: 'todo',
                priority: 'medium',
                tags: ['Fiscal'],
                due_date: date,
            },
            {
                ...BASE_ITEM_DEFAULTS,
                id: 215,
                title: 'Análise de conversão do funil de vendas Shopee',
                status: 'todo',
                priority: 'medium',
                tags: ['Analytics'],
                due_date: date,
            },
            {
                ...BASE_ITEM_DEFAULTS,
                id: 216,
                title: 'Testar novo endpoint de sincronização em tempo real',
                status: 'todo',
                priority: 'low',
                tags: ['Tecnologia'],
                due_date: date,
            },
        ]
    }

    return [
        {
            ...BASE_ITEM_DEFAULTS,
            id: 108,
            title: 'Exportar DRE mensal consolidado para contabilidade externa',
            status: 'todo',
            priority: 'medium',
            tags: ['Financeiro', 'DRE'],
            due_date: date,
        },
        {
            ...BASE_ITEM_DEFAULTS,
            id: 109,
            title: 'Configurar novas tags de decisão no catálogo de produtos',
            status: 'todo',
            priority: 'low',
            tags: ['Catálogo'],
            due_date: date,
        },
        {
            ...BASE_ITEM_DEFAULTS,
            id: 110,
            title: 'Auditoria de frete transportadora Jadlog vs Correios',
            status: 'todo',
            priority: 'high',
            tags: ['Logística'],
            due_date: date,
        },
        {
            ...BASE_ITEM_DEFAULTS,
            id: 111,
            title: 'Testar checkout da loja própria em dispositivos mobile',
            status: 'todo',
            priority: 'medium',
            tags: ['E-commerce'],
            due_date: date,
        },
    ]
}

export function getSandboxWorkItems(scenario: string): WorkItem[] {
    const today = new Date().toISOString().slice(0, 10)
    const myDay = getSandboxMyDay(scenario, today)
    const candidates = getSandboxMyDayCandidates(scenario, today)

    const all = [
        ...(myDay.active_session ? [myDay.active_session.task] : []),
        ...myDay.next_items.map((i) => i.task),
        ...myDay.completed_items.map((i) => i.task),
        ...myDay.blocked_items,
        ...candidates,
    ]
    return all
}
