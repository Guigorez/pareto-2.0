import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import api from "@/services/api"
import { useUserContext } from "@/context/UserContext"
import { InventoryItem, InventoryAnalytics, InventorySyncStatusResponse } from "@/types/inventory"

export function useInventory(limit: number = 100, companySlug?: string) {
    const { activeCompanySlug } = useUserContext()
    const slug = companySlug ?? activeCompanySlug

    return useQuery<InventoryItem[]>({
        queryKey: ['inventory', slug, limit],
        staleTime: 1000 * 60 * 5, // 5 minutes
        queryFn: async () => {
            const response = await api.get(`/inventory/?limit=${limit}`)
            return response.data
        }
    })
}

export function useInventoryAnalytics(companySlug?: string) {
    const { activeCompanySlug } = useUserContext()
    const slug = companySlug ?? activeCompanySlug

    return useQuery<InventoryAnalytics>({
        queryKey: ['inventory-analytics', slug],
        queryFn: async () => {
            const response = await api.get('/inventory/analytics')
            return response.data
        }
    })
}

export function useInventorySyncStatus(companySlug?: string) {
    const { activeCompanySlug } = useUserContext()
    const slug = companySlug ?? activeCompanySlug

    return useQuery<InventorySyncStatusResponse>({
        queryKey: ['inventory-sync-status', slug],
        queryFn: async () => {
            const response = await api.get('/inventory/sync/status')
            return response.data
        },
        staleTime: 1000 * 60 * 5, // 5 minutes
    })
}

export function useTriggerInventorySync() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: async () => {
            const response = await api.post('/inventory/sync/trigger')
            return response.data
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['inventory-sync-status'] })
            queryClient.invalidateQueries({ queryKey: ['inventory'] })
            queryClient.invalidateQueries({ queryKey: ['inventory-analytics'] })
        }
    })
}
