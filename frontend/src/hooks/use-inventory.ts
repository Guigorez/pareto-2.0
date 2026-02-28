import { useQuery } from "@tanstack/react-query"
import api from "@/services/api"
import { InventoryItem, InventoryAnalytics } from "@/types/inventory"

export function useInventory(limit: number = 100) {
    return useQuery<InventoryItem[]>({
        staleTime: 2 * 60 * 1000,
        queryKey: ['inventory', limit],
        queryFn: async () => {
            const response = await api.get(`/inventory/?limit=${limit}`)
            return response.data
        }
    })
}

export function useInventoryAnalytics() {
    return useQuery<InventoryAnalytics>({
        staleTime: 5 * 60 * 1000,
        queryKey: ['inventory-analytics'],
        queryFn: async () => {
            const response = await api.get('/inventory/analytics')
            return response.data
        }
    })
}
