import { useQuery } from "@tanstack/react-query"
import api from "@/services/api"
import { InventoryItem } from "@/types/inventory"

export function useInventory(limit: number = 100) {
    return useQuery<InventoryItem[]>({
        queryKey: ['inventory', limit],
        queryFn: async () => {
            const response = await api.get(`/inventory/?limit=${limit}`)
            return response.data
        }
    })
}
