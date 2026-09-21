import { useQuery, keepPreviousData } from "@tanstack/react-query"
import api from "@/services/api"
import { DashboardResponse, ProductChannelStats } from "@/types/dashboard"
import { format } from "date-fns"
import { useSandbox } from "@/providers/SandboxProvider"
import { getSandboxDashboard, getSandboxSync } from "@/data/sandbox-data"

interface UseSalesParams {
    startDate?: Date
    endDate?: Date
    includeProducts?: boolean
    enabled?: boolean
}

export interface SyncStatus {
    last_sync: string | null
    next_sync: string | null
    total_cached_sales: number
    status: string
}

export function useSyncStatus() {
    const { scenario } = useSandbox()

    return useQuery<SyncStatus>({
        queryKey: ['sales-sync-status', scenario !== 'off' ? `sandbox-${scenario}` : 'live'],
        staleTime: scenario !== 'off' ? Infinity : 1000 * 60 * 2, // 2 minutes
        refetchInterval: scenario !== 'off' ? false : 1000 * 60 * 2, // Auto refresh every 2 min
        queryFn: async () => {
            if (scenario !== 'off') {
                return getSandboxSync(scenario)
            }

            try {
                const response = await api.get('/sync/status')
                return response.data
            } catch {
                return {
                    last_sync: null,
                    next_sync: null,
                    total_cached_sales: 0,
                    status: "offline"
                }
            }
        }
    })
}

export function useSalesDashboard(params?: UseSalesParams) {
    const { scenario } = useSandbox()

    const serializedParams = params ? {
        startDate: params.startDate ? format(params.startDate, 'yyyy-MM-dd') : undefined,
        endDate: params.endDate ? format(params.endDate, 'yyyy-MM-dd') : undefined,
        includeProducts: params.includeProducts ?? true,
    } : undefined

    return useQuery<DashboardResponse>({
        queryKey: ['sales-dashboard', scenario !== 'off' ? `sandbox-${scenario}` : serializedParams],
        enabled: params?.enabled ?? true,
        placeholderData: scenario === 'skeleton' ? undefined : keepPreviousData,
        staleTime: scenario !== 'off' ? Infinity : 60 * 1000,
        queryFn: async () => {
            if (scenario === 'skeleton') {
                return new Promise<DashboardResponse>(() => {})
            }

            if (scenario !== 'off') {
                return getSandboxDashboard(scenario)
            }

            const queryParams = new URLSearchParams()
            if (params?.startDate) queryParams.append('start_date', format(params.startDate, 'yyyy-MM-dd'))
            if (params?.endDate) queryParams.append('end_date', format(params.endDate, 'yyyy-MM-dd'))
            if (params?.includeProducts !== undefined) queryParams.append('include_products', String(params.includeProducts))

            const response = await api.get(`/sales/dashboard?${queryParams.toString()}`)
            return response.data
        }
    })
}

// --- GOALS HOOKS ---

export function useGoalPeriods(period: string) {
    const [year, month] = (period || "").split("-")

    return useQuery({
        queryKey: ['goal-periods', period],
        enabled: !!period,
        staleTime: 1000 * 60 * 5, // 5 minutes
        queryFn: async () => {
            const response = await api.get(`/sales/goals/periods/${year}/${month}`)
            return response.data
        }
    })
}

export function useGoalCycles() {
    return useQuery({
        queryKey: ['goal-cycles'],
        staleTime: 1000 * 60 * 5, // 5 minutes
        queryFn: async () => {
            const response = await api.get('/sales/goals/cycles')
            return response.data
        }
    })
}

export function useGoalByPeriod(period: string) {
    // period format: "YYYY-MM"
    const [year, month] = (period || "").split("-")

    return useQuery({
        queryKey: ['goal', period],
        enabled: !!period,
        staleTime: 1000 * 60 * 5, // 5 minutes
        queryFn: async () => {
            const response = await api.get(`/sales/goals/${year}/${month}`)
            return response.data
        }
    })
}

export function useGoalContext(period: string) {
    const [year, month] = (period || "").split("-")

    return useQuery({
        queryKey: ['goal-context', period],
        enabled: !!period,
        staleTime: 1000 * 60 * 5, // 5 minutes
        queryFn: async () => {
            const response = await api.get(`/sales/goals/context/${year}/${month}`)
            return response.data
        }
    })
}

export function useGoalPerformance(period: string) {
    const [year, month] = (period || "").split("-")

    return useQuery({
        queryKey: ['goal-performance', period],
        enabled: !!period,
        staleTime: 1000 * 60 * 2, // 2 minutes (performance might change faster)
        queryFn: async () => {
            const response = await api.get(`/sales/goals/performance/${year}/${month}`)
            return response.data
        }
    })
}

export async function saveGoal(period: string, products: unknown[], status: string = "draft") {
    const [year, month] = (period || "").split("-")
    const response = await api.post(`/sales/goals/${year}/${month}`, {
        products,
        status
    })
    return response.data
}

export async function deleteGoal(period: string) {
    const [year, month] = (period || "").split("-")
    const response = await api.delete(`/sales/goals/${year}/${month}`)
    return response.data
}

export function useProductChannelStats(sku?: string, startDate?: Date, endDate?: Date) {
    return useQuery<ProductChannelStats[]>({
        queryKey: ['product-channel-stats', sku, startDate, endDate],
        enabled: Boolean(sku && sku !== 'undefined'),
        staleTime: 5 * 60 * 1000,
        queryFn: async () => {
            const queryParams = new URLSearchParams()
            if (startDate) queryParams.append('start_date', format(startDate, 'yyyy-MM-dd'))
            if (endDate) queryParams.append('end_date', format(endDate, 'yyyy-MM-dd'))

            const response = await api.get(`/sales/analytics/product/${encodeURIComponent(sku || '')}/channels?${queryParams.toString()}`)
            return response.data
        }
    })
}

export interface GoalActivityLogItem {
    id: number
    company_id: number
    goal_id?: number
    period: string
    sku?: string
    product_name?: string
    week_number?: number
    action_type: string
    old_value?: string
    new_value?: string
    author: string
    description?: string
    created_at: string
}

export function useGoalActivityLogs(period: string, sku?: string) {
    const [year, month] = (period || "").split("-")
    const skuParam = sku ? `?sku=${encodeURIComponent(sku)}` : ""

    return useQuery<GoalActivityLogItem[]>({
        queryKey: ['goal-activity-logs', period, sku],
        enabled: !!period && !!year && !!month,
        staleTime: 1000 * 30, // 30 seconds
        queryFn: async () => {
            const response = await api.get(`/sales/goals/logs/${year}/${month}${skuParam}`)
            return response.data
        }
    })
}

export interface GoalAiInsightsData {
    macro: {
        headline: string
        summary: string
        health_score: number
        global_progress_pct?: number
        total_target_vol?: number
        total_real_vol?: number
        top_opportunities: Array<{ sku: string; name: string; pct?: number; action?: string; detail?: string }>
        alerts: Array<{ sku: string; name: string; pct?: number; risk?: string; detail?: string }>
    }
    micro: Record<string, {
        sku: string
        product_name: string
        progress_pct: number
        real_volume: number
        target_volume: number
        latest_price?: number
        recommendation_action: string
        recommendation_detail: string
        recommendation_badge: string
        recommendation_type: "positive" | "neutral" | "warning" | "danger"
        supply_status?: string
        spend_margin_action?: string
    }>
    metadata?: {
        is_cached: boolean
        generated_at: string
        generated_by: string
    }
}

export function useGoalAiInsights(period: string) {
    const [year, month] = (period || "").split("-")

    return useQuery<GoalAiInsightsData>({
        queryKey: ['goal-ai-insights', period],
        enabled: !!period && !!year && !!month,
        staleTime: 1000 * 60 * 30, // 30 minutes in browser cache
        queryFn: async () => {
            const response = await api.get(`/sales/goals/ai-analysis/${year}/${month}`)
            return response.data
        }
    })
}

export async function generateFreshGoalAiInsights(period: string): Promise<GoalAiInsightsData> {
    const [year, month] = (period || "").split("-")
    const response = await api.get(`/sales/goals/ai-analysis/${year}/${month}`, {
        params: { force_refresh: true }
    })
    return response.data
}

export async function createGoalActivityLog(period: string, data: Partial<GoalActivityLogItem>) {
    const [year, month] = (period || "").split("-")
    const response = await api.post(`/sales/goals/logs/${year}/${month}`, data)
    return response.data
}
