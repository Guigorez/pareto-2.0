import { useQuery, keepPreviousData } from "@tanstack/react-query"
import api from "@/services/api"
import { DashboardResponse, Sale, ProductPerformance, BuyerProfileMetrics, ProductTrendItem, ElasticityResponse, ProductChannelStats, StateDifalItem } from "@/types/dashboard"
import { format } from "date-fns"
import { useSandbox } from "@/providers/SandboxProvider"
import { getSandboxDashboard, getSandboxSync } from "@/data/sandbox-data"

interface UseSalesParams {
    startDate?: Date
    endDate?: Date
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
        queryKey: ['sales-sync-status', scenario],
        staleTime: 1000 * 60 * 2, // 2 minutes
        refetchInterval: 1000 * 60 * 2, // Auto refresh every 2 min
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

    return useQuery<DashboardResponse>({
        queryKey: ['sales-dashboard', scenario !== 'off' ? `sandbox-${scenario}` : params],
        enabled: params?.enabled ?? true,
        placeholderData: scenario === 'skeleton' ? undefined : keepPreviousData,
        staleTime: scenario !== 'off' ? Infinity : undefined,
        queryFn: async () => {
            if (scenario === 'skeleton') {
                // Modo esqueleto: Promise que nunca resolve mantém o status de loading puro
                return new Promise<DashboardResponse>(() => {})
            }

            if (scenario !== 'off') {
                return getSandboxDashboard(scenario)
            }

            const queryParams = new URLSearchParams()
            if (params?.startDate) queryParams.append('start_date', format(params.startDate, 'yyyy-MM-dd'))
            if (params?.endDate) queryParams.append('end_date', format(params.endDate, 'yyyy-MM-dd'))

            const response = await api.get(`/sales/dashboard?${queryParams.toString()}`)
            return response.data
        }
    })
}

export function useSalesList(params?: UseSalesParams) {
    return useQuery<Sale[]>({
        queryKey: ['sales-list', params],
        queryFn: async () => {
            const queryParams = new URLSearchParams()
            if (params?.startDate) queryParams.append('start_date', format(params.startDate, 'yyyy-MM-dd'))
            if (params?.endDate) queryParams.append('end_date', format(params.endDate, 'yyyy-MM-dd'))

            const response = await api.get(`/sales/?${queryParams.toString()}`)
            return response.data
        }
    })
}

export function useSalesTopProducts(params?: UseSalesParams) {
    return useQuery<ProductPerformance[]>({
        queryKey: ['sales-top-products', params],
        queryFn: async () => {
            const queryParams = new URLSearchParams()
            if (params?.startDate) queryParams.append('start_date', format(params.startDate, 'yyyy-MM-dd'))
            if (params?.endDate) queryParams.append('end_date', format(params.endDate, 'yyyy-MM-dd'))

            // Add Top N parameter if needed, defaulting to 10 for now
            queryParams.append('top_n', '10')

            const response = await api.get(`/sales/analytics/top-products?${queryParams.toString()}`)
            return response.data
        }
    })
}

export function useDifalByState(startDate?: Date, endDate?: Date) {
    return useQuery<StateDifalItem[]>({
        queryKey: ['difal-by-state', startDate, endDate],
        queryFn: async () => {
            const queryParams = new URLSearchParams()
            if (startDate) queryParams.append('start_date', format(startDate, 'yyyy-MM-dd'))
            if (endDate) queryParams.append('end_date', format(endDate, 'yyyy-MM-dd'))

            const response = await api.get(`/sales/analytics/difal-by-state?${queryParams.toString()}`)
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

export function useGoalProgress(period: string) {
    const [year, month] = (period || "").split("-")

    return useQuery({
        queryKey: ['goal-progress', period],
        enabled: !!period,
        staleTime: 1000 * 60 * 5, // 5 minutes
        queryFn: async () => {
            const response = await api.get(`/sales/goals/progress/${year}/${month}`)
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

export async function saveGoal(period: string, products: any[], status: string = "draft") {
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

export function useBuyerProfile(startDate?: Date, endDate?: Date) {
    return useQuery<BuyerProfileMetrics>({
        queryKey: ['buyer-profile', startDate, endDate],
        queryFn: async () => {
            const queryParams = new URLSearchParams()
            if (startDate) queryParams.append('start_date', format(startDate, 'yyyy-MM-dd'))
            if (endDate) queryParams.append('end_date', format(endDate, 'yyyy-MM-dd'))

            const response = await api.get(`/sales/analytics/buyer-profile?${queryParams.toString()}`)
            return response.data
        }
    })
}

export function useSalesElasticity(endDate?: Date, weeks: number = 8) {
    return useQuery<ElasticityResponse>({
        queryKey: ['sales-elasticity', endDate, weeks],
        queryFn: async () => {
            const queryParams = new URLSearchParams()
            if (endDate) queryParams.append('end_date', format(endDate, 'yyyy-MM-dd'))
            queryParams.append('weeks', weeks.toString())

            const response = await api.get(`/sales/analytics/elasticity?${queryParams.toString()}`)
            return response.data
        }
    })
}

export function useProductTrends(params: { endDate?: Date, top_n?: number }) {
    return useQuery<ProductTrendItem[]>({
        queryKey: ['product-trends', params],
        queryFn: async () => {
            const queryParams = new URLSearchParams()
            if (params.endDate) queryParams.append('end_date', format(params.endDate, 'yyyy-MM-dd'))
            if (params.top_n) queryParams.append('top_n', params.top_n.toString())

            const response = await api.get(`/sales/analytics/product-trends?${queryParams.toString()}`)
            return response.data
        }
    })
}

export function useProductChannelStats(sku?: string, startDate?: Date, endDate?: Date) {
    return useQuery<ProductChannelStats[]>({
        queryKey: ['product-channel-stats', sku, startDate, endDate],
        enabled: !!sku,
        queryFn: async () => {
            const queryParams = new URLSearchParams()
            if (startDate) queryParams.append('start_date', format(startDate, 'yyyy-MM-dd'))
            if (endDate) queryParams.append('end_date', format(endDate, 'yyyy-MM-dd'))

            const response = await api.get(`/sales/analytics/product/${sku}/channels?${queryParams.toString()}`)
            return response.data
        }
    })
}
