import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import api from "@/services/api"
import { AppConfig } from "@/types/config"

export function useAppConfigs() {
    return useQuery<AppConfig[]>({
        queryKey: ['app-configs'],
        queryFn: async () => {
            const response = await api.get('/config/')
            return response.data
        }
    })
}

export function useAppConfig(key: string) {
    const { data: configs } = useAppConfigs()
    return configs?.find(c => c.key === key)
}

export function useUpdateConfig() {
    const queryClient = useQueryClient()
    
    return useMutation({
        mutationFn: async (config: AppConfig) => {
            const response = await api.post('/config/', config)
            return response.data
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['app-configs'] })
        }
    })
}

/**
 * Hook to get multiple specific configurations as a typed object
 */
export function useFinancialConfigs() {
    const { data: configs, isLoading } = useAppConfigs()
    
    const financial = {
        taxes_percent: 0.108,
        fees_percent: 0.15,
        marketing_percent: 0.196,
        fixed_cost_unit: 5.0,
        freight_unit: 8.91,
        isLoading
    }

    if (configs) {
        configs.forEach(c => {
            if (c.key === 'taxes_percent') financial.taxes_percent = parseFloat(c.value)
            if (c.key === 'fees_percent') financial.fees_percent = parseFloat(c.value)
            if (c.key === 'marketing_percent') financial.marketing_percent = parseFloat(c.value)
            if (c.key === 'fixed_cost_unit') financial.fixed_cost_unit = parseFloat(c.value)
            if (c.key === 'freight_unit') financial.freight_unit = parseFloat(c.value)
        })
    }

    return financial
}
