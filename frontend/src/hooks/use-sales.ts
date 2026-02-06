import { useQuery } from "@tanstack/react-query"
import api from "@/services/api"
import { DashboardResponse, Sale, ForecastResponse, ProductPerformance } from "@/types/dashboard"
import { format } from "date-fns"

interface UseSalesParams {
    startDate?: Date
    endDate?: Date
}

export function useSalesDashboard(params?: UseSalesParams) {
    return useQuery<DashboardResponse>({
        queryKey: ['sales-dashboard', params],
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
