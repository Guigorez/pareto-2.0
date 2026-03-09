import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '@/services/api'

export interface AdSpendEntry {
    id?: number
    product_sku: string
    channel: string
    spend_date: string
    budget?: number | null
    spent?: number | null
    orders_with_ads?: number | null
    total_orders?: number | null
    marketplace?: string
}

export interface AdsDashboardKPIs {
    total_budget: number
    total_spent: number
    budget_utilization: number
    roas: number
    tacos: number
    acos: number
    cpa: number
    margin_with_ads: number
    margin_without_ads: number
}

export interface AdSpendByProduct {
    product_sku: string
    product_name: string
    channel: string
    total_budget: number
    total_spent: number
    revenue: number
    orders_count: number
    roas: number
    acos: number
    margin_percent: number
}

export interface AdSpendDailyGrid {
    date: string
    budget: number
    spent: number
    orders_with_ads: number
    total_orders: number
    acos?: number
    tacos?: number
}

export interface AdSpendWeeklyGrid {
    product_sku: string
    product_name?: string
    channel: string
    week_start_date: string
    weekly_budget: number
    weekly_spent: number
    total_orders_with_ads: number
    total_orders: number
    days: AdSpendDailyGrid[]
}

export interface AdSpendWeeklyCreate {
    product_sku: string
    channel: string
    week_start_date: string
    weekly_budget: number
    orders_with_ads?: number
    total_orders?: number
}

interface AdsFilters {
    start_date?: string
    end_date?: string
    product_sku?: string
    channel?: string
}

export function useAdsSpend(filters: AdsFilters = {}) {
    const params = new URLSearchParams()
    if (filters.start_date) params.append('start_date', filters.start_date)
    if (filters.end_date) params.append('end_date', filters.end_date)
    if (filters.product_sku) params.append('product_sku', filters.product_sku)
    if (filters.channel) params.append('channel', filters.channel)

    return useQuery({
        queryKey: ['ads-spend', filters],
        queryFn: async () => {
            const { data } = await api.get<AdSpendEntry[]>(`/ads/spend?${params.toString()}`)
            return data
        },
    })
}

export function useAdsDashboard(filters: { start_date?: string; end_date?: string } = {}) {
    const params = new URLSearchParams()
    if (filters.start_date) params.append('start_date', filters.start_date)
    if (filters.end_date) params.append('end_date', filters.end_date)

    return useQuery({
        queryKey: ['ads-dashboard', filters],
        queryFn: async () => {
            const { data } = await api.get<AdsDashboardKPIs>(`/ads/dashboard?${params.toString()}`)
            return data
        },
    })
}

export function useAdsByProduct(filters: { start_date?: string; end_date?: string } = {}) {
    const params = new URLSearchParams()
    if (filters.start_date) params.append('start_date', filters.start_date)
    if (filters.end_date) params.append('end_date', filters.end_date)

    return useQuery({
        queryKey: ['ads-by-product', filters],
        queryFn: async () => {
            const { data } = await api.get<AdSpendByProduct[]>(`/ads/by-product?${params.toString()}`)
            return data
        },
    })
}

export function useUpsertAdsSpend() {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async (entries: Omit<AdSpendEntry, 'id'>[]) => {
            const { data } = await api.post<AdSpendEntry[]>('/ads/spend/batch', { entries })
            return data
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['ads-spend'] })
            queryClient.invalidateQueries({ queryKey: ['ads-dashboard'] })
            queryClient.invalidateQueries({ queryKey: ['ads-by-product'] })
            queryClient.invalidateQueries({ queryKey: ['ads-weekly-grid'] })
        },
    })
}

export function useDeleteAdSpend() {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async (id: number) => {
            await api.delete(`/ads/spend/${id}`)
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['ads-spend'] })
            queryClient.invalidateQueries({ queryKey: ['ads-dashboard'] })
            queryClient.invalidateQueries({ queryKey: ['ads-by-product'] })
            queryClient.invalidateQueries({ queryKey: ['ads-weekly-grid'] })
        },
    })
}

export function useAdsWeeklyGrid(weekStartDate: string, productSku?: string) {
    return useQuery({
        queryKey: ['ads-weekly-grid', weekStartDate, productSku],
        queryFn: async () => {
            const params = new URLSearchParams({ week_start_date: weekStartDate })
            if (productSku) params.append('product_sku', productSku)
            const { data } = await api.get<AdSpendWeeklyGrid[]>(`/ads/spend/weekly-grid?${params.toString()}`)
            return data
        },
    })
}

export function useUpsertAdsWeekly() {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async (payload: AdSpendWeeklyCreate) => {
            const { data } = await api.post<AdSpendEntry[]>('/ads/spend/weekly', payload)
            return data
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['ads-spend'] })
            queryClient.invalidateQueries({ queryKey: ['ads-dashboard'] })
            queryClient.invalidateQueries({ queryKey: ['ads-by-product'] })
            queryClient.invalidateQueries({ queryKey: ['ads-weekly-grid'] })
        },
    })
}

export function useDeleteAdsWeekly() {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async (params: { product_sku: string; channel: string; week_start_date: string }) => {
            const cleanParams = {
                ...params,
                product_sku: params.product_sku.trim(),
            }
            const query = new URLSearchParams(cleanParams).toString()
            await api.delete(`/ads/spend/weekly?${query}`)
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['ads-spend'] })
            queryClient.invalidateQueries({ queryKey: ['ads-dashboard'] })
            queryClient.invalidateQueries({ queryKey: ['ads-by-product'] })
            queryClient.invalidateQueries({ queryKey: ['ads-weekly-grid'] })
        },
    })
}
