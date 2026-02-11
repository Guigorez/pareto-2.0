import { useQuery } from "@tanstack/react-query"
import api from "@/services/api"
import { DashboardResponse, Sale, ForecastResponse, ProductPerformance, ProductTrendItem, ElasticityResponse } from "@/types/dashboard"
import { format } from "date-fns"

interface UseSalesParams {
    startDate?: Date
    endDate?: Date
    enabled?: boolean
}

export function useSalesDashboard(params?: UseSalesParams) {
    return useQuery<DashboardResponse>({
        queryKey: ['sales-dashboard', params],
        enabled: params?.enabled ?? true,
        queryFn: async () => {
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

export function useSalesForecast() {
    return useQuery<ForecastResponse>({
        queryKey: ['sales-forecast'],
        queryFn: async () => {
            const response = await api.get('/sales/forecast')
            return response.data
        }
    })
}

export function useForecastAccuracy() {
    return useQuery<any[]>({
        queryKey: ['forecast-accuracy'],
        queryFn: async () => {
            const response = await api.get('/sales/forecast/accuracy')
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

export function useSalesProductTrends(params?: UseSalesParams) {
    return useQuery<ProductTrendItem[]>({
        queryKey: ['sales-product-trends', params],
        queryFn: async () => {
            const queryParams = new URLSearchParams()
            if (params?.startDate) queryParams.append('start_date', format(params.startDate, 'yyyy-MM-dd'))
            if (params?.endDate) queryParams.append('end_date', format(params.endDate, 'yyyy-MM-dd'))
            queryParams.append('top_n', '8')

            const response = await api.get(`/sales/analytics/product-trends?${queryParams.toString()}`)
            return response.data
        }
    })
}

export function useSalesElasticity() {
    return useQuery<ElasticityResponse>({
        queryKey: ['sales-elasticity'],
        queryFn: async () => {
            const response = await api.get('/sales/analytics/elasticity?weeks=8')
            return response.data
        }
    })
}

export function useSalesElasticityByWeeks(weeks: number) {
    return useQuery<ElasticityResponse>({
        queryKey: ['sales-elasticity', weeks],
        queryFn: async () => {
            const response = await api.get(`/sales/analytics/elasticity?weeks=${weeks}`)
            return response.data
        }
    })
}

// --- GOALS HOOKS ---

export function useGoalCycles() {
    return useQuery({
        queryKey: ['goal-cycles'],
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
        queryFn: async () => {
            const response = await api.get(`/sales/goals/${year}/${month}`)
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
