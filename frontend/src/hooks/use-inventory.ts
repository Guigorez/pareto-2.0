import { useQuery } from "@tanstack/react-query"
import api from "@/services/api"
import { useUserContext } from "@/context/UserContext"
import { InventoryItem, InventoryAnalytics } from "@/types/inventory"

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
