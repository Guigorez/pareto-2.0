import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import api from "@/services/api"
import { AppConfig } from "@/types/config"

export function useAppConfigs() {
    return useQuery<AppConfig[]>({
        staleTime: 10 * 60 * 1000,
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

/**
 * Hook to get purchase/import configurations as a typed object.
 * Falls back to sensible defaults when no config exists in DB.
 */
export function usePurchaseConfigs() {
    const { data: configs, isLoading } = useAppConfigs()

    const purchase = {
        // Container CBM capacity by type
        cbm_20dry: 25.0,
        cbm_40std: 67.5,
        cbm_40hc: 68.0,
        cbm_40nor: 67.5,
        cbm_20reefer: 28.3,
        cbm_40reefer: 59.3,
        // Sales tax rates
        difal_rate: 0.14,
        icms_venda_rate: 0.02,
        pis_cofins_rate: 0.0925,
        shopee_rate: 0.20,
        shopee_coupon_rate: 0.05,
        inland_freight_rate: 0.06,
        other_sales_cost: 5.62,
        isLoading,
    }

    if (configs) {
        configs.forEach(c => {
            if (c.key === 'cbm_20dry') purchase.cbm_20dry = parseFloat(c.value)
            if (c.key === 'cbm_40std') purchase.cbm_40std = parseFloat(c.value)
            if (c.key === 'cbm_40hc') purchase.cbm_40hc = parseFloat(c.value)
            if (c.key === 'cbm_40nor') purchase.cbm_40nor = parseFloat(c.value)
            if (c.key === 'cbm_20reefer') purchase.cbm_20reefer = parseFloat(c.value)
            if (c.key === 'cbm_40reefer') purchase.cbm_40reefer = parseFloat(c.value)
            if (c.key === 'difal_rate') purchase.difal_rate = parseFloat(c.value)
            if (c.key === 'icms_venda_rate') purchase.icms_venda_rate = parseFloat(c.value)
            if (c.key === 'pis_cofins_rate') purchase.pis_cofins_rate = parseFloat(c.value)
            if (c.key === 'shopee_rate') purchase.shopee_rate = parseFloat(c.value)
            if (c.key === 'shopee_coupon_rate') purchase.shopee_coupon_rate = parseFloat(c.value)
            if (c.key === 'inland_freight_rate') purchase.inland_freight_rate = parseFloat(c.value)
            if (c.key === 'other_sales_cost') purchase.other_sales_cost = parseFloat(c.value)
        })
    }

    return purchase
}
