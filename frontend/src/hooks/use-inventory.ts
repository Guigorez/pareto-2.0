import { useQuery } from "@tanstack/react-query"
import api from "@/services/api"
import { InventoryItem, InventoryAnalytics } from "@/types/inventory"

export function useInventory(limit: number = 100) {
    return useQuery<InventoryItem[]>({
        queryKey: ['inventory', limit],
        staleTime: 1000 * 60 * 5, // 5 minutes
        queryFn: async () => {
            const response = await api.get(`/inventory/?limit=${limit}`)
            return response.data
        }
    })
}

export function useInventoryAnalytics() {
    return useQuery<InventoryAnalytics>({
        queryKey: ['inventory-analytics'],
        queryFn: async () => {
            const response = await api.get('/inventory/analytics')
            return response.data
        }
    })
}
