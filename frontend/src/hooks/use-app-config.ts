import { useMemo as ReactUseMemo } from "react"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import api from "@/services/api"
import { AppConfig } from "@/types/config"
import {
    DEFAULT_MARKETPLACE_DIFAL,
    DEFAULT_STATE_PE_DIFAL,
    DEFAULT_TAX_PERCENT,
    MarketplaceConfig,
    parseMarketplaceCommissionRules,
    parseMarketplaceFreightRules,
} from "@/lib/marketplace-rules"

export function useAppConfigs() {
    return useQuery<AppConfig[]>({
        queryKey: ['app-configs'],
        staleTime: 1000 * 60 * 10, // 10 minutes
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

function invalidateConfigDependentQueries(queryClient: ReturnType<typeof useQueryClient>) {
    const keys = [
        ['app-configs'],
        ['sales-dashboard-unified'],
        ['sales-dashboard'],
        ['product-channel-stats'],
        ['ads-dashboard'],
        ['ads-by-product'],
        ['ads-sales-summary'],
        ['home-overview'],
        ['dre-comparative'],
        ['dre'],
        ['goal-progress'],
        ['goal-performance'],
        ['sop-matrix'],
    ]
    keys.forEach((queryKey) => {
        queryClient.invalidateQueries({ queryKey })
    })
}

export function useUpdateConfig() {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async (config: AppConfig) => {
            const response = await api.post('/config/', config)
            return response.data
        },
        onSuccess: () => {
            invalidateConfigDependentQueries(queryClient)
        }
    })
}

export function useUpdateConfigsBatch() {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async (configs: AppConfig[]) => {
            const response = await api.post('/config/batch', configs)
            return response.data
        },
        onSuccess: () => {
            invalidateConfigDependentQueries(queryClient)
        }
    })
}

/**
 * Hook to get multiple specific configurations for marketplaces
 * Extracts configs prefixed with "marketplace_"
 */
export function useMarketplaceConfigs() {
    const { data: configs, isLoading } = useAppConfigs()

    return ReactUseMemo(() => {
        const marketplaceConfigs: Record<string, MarketplaceConfig> = {}

        Object.entries(DEFAULT_MARKETPLACE_DIFAL).forEach(([marketplace, difal]) => {
            marketplaceConfigs[marketplace] = { difal }
        })

        if (configs) {
            configs.forEach(c => {
                if (c.key.startsWith('marketplace_')) {
                    // Example key: marketplace_SHOPEE_commission
                    const parts = c.key.split('_')
                    if (parts.length >= 3) {
                        const marketplace = parts[1]
                        const type = parts.slice(2).join('_')

                        if (!marketplaceConfigs[marketplace]) {
                            marketplaceConfigs[marketplace] = {}
                        }

                        if (type === 'commission') {
                            marketplaceConfigs[marketplace].commission = parseFloat(c.value)
                        } else if (type === 'freight') {
                            marketplaceConfigs[marketplace].freight = parseFloat(c.value)
                        } else if (type === 'difal') {
                            marketplaceConfigs[marketplace].difal = parseFloat(c.value)
                        } else if (type === 'erp_subsidy') {
                            marketplaceConfigs[marketplace].erpSubsidy = parseFloat(c.value)
                        } else if (type === 'multiplier') {
                            marketplaceConfigs[marketplace].multiplier = parseFloat(c.value)
                        } else if (type === 'commission_rules') {
                            marketplaceConfigs[marketplace].commissionRules = parseMarketplaceCommissionRules(c.value)
                        } else if (type === 'freight_rules') {
                            marketplaceConfigs[marketplace].freightRules = parseMarketplaceFreightRules(c.value)
                        }
                    }
                }
            })
        }

        return { marketplaceConfigs, isLoading }
    }, [configs, isLoading])
}

/**
 * Hook to get multiple specific configurations as a typed object
 */
export function useFinancialConfigs() {
    const { data: configs, isLoading } = useAppConfigs()

    return ReactUseMemo(() => {
        const financial = {
            tax_percent: DEFAULT_TAX_PERCENT,
            state_PE_difal: DEFAULT_STATE_PE_DIFAL,
            commission_percent: 0.0,
            ads_percent: 0.0,
            logistics_fixed_per_order: 0.0,
            logistics_fixed_per_item: 0.0,
            freight_percent: 0.0,
            isLoading
        }

        if (configs) {
            configs.forEach(c => {
                if (c.key === 'tax_percent') financial.tax_percent = parseFloat(c.value)
                if (c.key === 'state_PE_difal') financial.state_PE_difal = parseFloat(c.value)
                if (c.key === 'commission_percent') financial.commission_percent = parseFloat(c.value)
                if (c.key === 'ads_percent') financial.ads_percent = parseFloat(c.value)
                if (c.key === 'logistics_fixed_per_order') financial.logistics_fixed_per_order = parseFloat(c.value)
                if (c.key === 'logistics_fixed_per_item') financial.logistics_fixed_per_item = parseFloat(c.value)
                if (c.key === 'freight_percent') financial.freight_percent = parseFloat(c.value)
            })
        }

        return financial
    }, [configs, isLoading])
}

/**
 * Hook to get purchase/import configurations as a typed object.
 * Falls back to sensible defaults when no config exists in DB.
 */
export function usePurchaseConfigs() {
    const { data: configs, isLoading } = useAppConfigs()

    return ReactUseMemo(() => {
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
            other_sales_cost: 0.0,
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
    }, [configs, isLoading])
}
