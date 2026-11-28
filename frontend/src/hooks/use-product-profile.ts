import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useUserContext } from '@/context/UserContext'
import api from '@/services/api'

export interface ProductGroup {
    id: number
    code: string
    name: string
    channel: string
    marketplace?: string | null
    allocation_rule: 'equal_split' | 'by_revenue' | 'by_orders' | 'by_units' | 'manual_weight'
    status: string
    notes?: string | null
    shopee_product_id?: string | null
    tiktok_product_id?: string | null
    ml_product_id?: string | null
    created_at: string
    updated_at: string
}

export interface ProductGroupItem {
    id: number
    group_id: number
    product_sku: string
    allocation_weight?: number | null
    is_primary: boolean
    created_at: string
    updated_at: string
}

export interface ProductProfileCatalogItem {
    product_sku: string
    erp_name: string
    display_name?: string | null
    image_url?: string | null
    weight_kg?: number | null
    height_cm?: number | null
    width_cm?: number | null
    length_cm?: number | null
    storage_cost_m2?: number | null
    units_per_pallet?: number | null
    supplier_name?: string | null
    supplier_moq?: number | null
    supplier_lead_time?: number | null
    ncm?: string | null
    ean?: string | null
    qc_score?: number | null
    qc_problems?: string | null
    notes?: string | null
    is_hidden: boolean
    is_virtual_kit?: boolean
    quantity: number
    reserved: number
    cost_price: number
    shopee_product_id: string | null
    tiktok_product_id?: string | null
    ml_product_id?: string | null
    tax_credit: number
    product_group_id?: number | null
    product_group_name?: string | null
    product_group_code?: string | null
}

export interface ProductProfilePayload {
    display_name?: string | null
    image_url?: string | null
    weight_kg?: number | null
    height_cm?: number | null
    width_cm?: number | null
    length_cm?: number | null
    
    storage_cost_m2?: number | null
    units_per_pallet?: number | null
    supplier_name?: string | null
    supplier_moq?: number | null
    supplier_lead_time?: number | null
    ncm?: string | null
    ean?: string | null
    qc_score?: number | null
    qc_problems?: string | null

    notes?: string | null
    tax_credit?: number | null
    is_hidden?: boolean | null
    is_virtual_kit?: boolean | null
    cost_price?: number | null
    shopee_product_id?: string | null
    tiktok_product_id?: string | null
    ml_product_id?: string | null
    tags?: string | null
}

export type ProductProfileUpsert = {
    display_name?: string | null
    image_url?: string | null
    weight_kg?: number | null
    height_cm?: number | null
    width_cm?: number | null
    length_cm?: number | null
    notes?: string | null
    is_hidden?: boolean | null
    is_virtual_kit?: boolean | null
    tax_credit?: number | null
    cost_price?: number | null
    shopee_product_id?: string | null
    tiktok_product_id?: string | null
    ml_product_id?: string | null
    tags?: string | null
}

export function useProductProfileCatalog(
    search?: string, 
    includeHidden: boolean = true, 
    limit = 2000,
    companySlug?: string
) {
    const { activeCompanySlug } = useUserContext()
    const slug = companySlug ?? activeCompanySlug

    const params = new URLSearchParams()
    if (search?.trim()) params.append('search', search.trim())
    params.append('limit', String(limit))
    if (includeHidden) params.append('include_hidden', 'true')

    return useQuery({
        queryKey: ['product-profile-catalog', slug, search, includeHidden, limit],
        staleTime: 10 * 60 * 1000,
        queryFn: async () => {
            const { data } = await api.get<ProductProfileCatalogItem[]>(`/inventory/product-profiles/catalog?${params.toString()}`)
            return data
        },
    })
}

export function useProductDetail(sku: string, companySlug?: string) {
    const { activeCompanySlug } = useUserContext()
    const slug = companySlug ?? activeCompanySlug

    return useQuery({
        queryKey: ['product-detail', slug, sku],
        enabled: Boolean(sku),
        staleTime: 2 * 60 * 1000,
        queryFn: async () => {
            const { data } = await api.get<ProductProfileCatalogItem>(`/inventory/product-profiles/${encodeURIComponent(sku)}/detail`)
            return data
        },
    })
}

export interface InventoryHistorySnapshot {
    id: number;
    company_id: number;
    material_id: number;
    snapshot_date: string;
    quantity: number;
    reserved: number;
    cost_price: number;
    synced_at: string;
}

export function useInventoryHistory(sku: string, companySlug?: string) {
    const { activeCompanySlug } = useUserContext()
    const slug = companySlug ?? activeCompanySlug

    return useQuery({
        queryKey: ['inventory-history', slug, sku],
        enabled: Boolean(sku),
        queryFn: async () => {
            const { data } = await api.get<InventoryHistorySnapshot[]>(`/inventory/product-profiles/${encodeURIComponent(sku)}/history`)
            return data
        },
    })
}

export function useProductGroups(companySlug?: string) {
    const { activeCompanySlug } = useUserContext()
    const slug = companySlug ?? activeCompanySlug

    return useQuery({
        queryKey: ['product-groups', slug],
        queryFn: async () => {
            const { data } = await api.get<ProductGroup[]>('/inventory/product-groups')
            return data
        },
    })
}

export function useProductGroupItems(groupId?: number | null, companySlug?: string) {
    const { activeCompanySlug } = useUserContext()
    const slug = companySlug ?? activeCompanySlug

    return useQuery({
        queryKey: ['product-group-items', slug, groupId],
        enabled: Boolean(groupId),
        queryFn: async () => {
            const { data } = await api.get<ProductGroupItem[]>(`/inventory/product-groups/${groupId}/items`)
            return data
        },
    })
}

export function useUpsertProductProfile() {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async (params: { productSku: string; payload: ProductProfilePayload }) => {
            const { data } = await api.put(`/inventory/product-profiles/${encodeURIComponent(params.productSku)}`, params.payload)
            return data
        },
        onSuccess: (_data, variables) => {
            queryClient.invalidateQueries({ queryKey: ['product-profile-catalog'] })
            queryClient.invalidateQueries({ queryKey: ['product-detail', variables.productSku] })
            queryClient.invalidateQueries({ queryKey: ['inventory'] })
        },
    })
}

export function useCreateInventoryEntry() {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async (params: { productSku: string; quantity: number; unitCost: number }) => {
            const { data } = await api.post(
                `/inventory/product-profiles/${encodeURIComponent(params.productSku)}/movements`,
                { quantity: params.quantity, unit_cost: params.unitCost },
            )
            return data
        },
        onSuccess: (_data, variables) => {
            queryClient.invalidateQueries({ queryKey: ['product-profile-catalog'] })
            queryClient.invalidateQueries({ queryKey: ['product-detail', variables.productSku] })
            queryClient.invalidateQueries({ queryKey: ['inventory'] })
            queryClient.invalidateQueries({ queryKey: ['inventory-history', variables.productSku] })
        },
    })
}

export function useCreateProductGroup() {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async (payload: { code: string; name: string; channel?: string; allocation_rule?: ProductGroup['allocation_rule']; status?: string }) => {
            const { data } = await api.post<ProductGroup>('/inventory/product-groups', payload)
            return data
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['product-groups'] })
            queryClient.invalidateQueries({ queryKey: ['product-profile-catalog'] })
            queryClient.invalidateQueries({ queryKey: ['ads-weekly-grid'] })
            queryClient.invalidateQueries({ queryKey: ['ads-range-grid'] })
        },
    })
}

export function useAddProductGroupItem() {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async (params: { groupId: number; payload: { product_sku: string; is_primary?: boolean; allocation_weight?: number | null } }) => {
            const { data } = await api.post<ProductGroupItem>(`/inventory/product-groups/${params.groupId}/items`, params.payload)
            return data
        },
        onSuccess: (_data, variables) => {
            queryClient.invalidateQueries({ queryKey: ['product-group-items', variables.groupId] })
            queryClient.invalidateQueries({ queryKey: ['product-groups'] })
            queryClient.invalidateQueries({ queryKey: ['product-profile-catalog'] })
            queryClient.invalidateQueries({ queryKey: ['ads-weekly-grid'] })
        },
    })
}

export function useUpdateProductGroup() {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async ({ groupId, payload }: { groupId: number; payload: Partial<ProductGroup> }) => {
            const { data } = await api.patch<ProductGroup>(`/ads/groups/${groupId}`, payload)
            return data
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['product-groups'] })
            queryClient.invalidateQueries({ queryKey: ['product-profile-catalog'] })
            queryClient.invalidateQueries({ queryKey: ['ads-weekly-grid'] })
            queryClient.invalidateQueries({ queryKey: ['ads-range-grid'] })
        },
    })
}

export function useUpdateProductGroupItem() {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async (params: { groupId: number; itemId: number; payload: { is_primary?: boolean; allocation_weight?: number | null } }) => {
            const { data } = await api.patch<ProductGroupItem>(`/inventory/product-groups/items/${params.itemId}`, params.payload)
            return data
        },
        onSuccess: (_data, variables) => {
            queryClient.invalidateQueries({ queryKey: ['product-group-items', variables.groupId] })
            queryClient.invalidateQueries({ queryKey: ['product-profile-catalog'] })
            queryClient.invalidateQueries({ queryKey: ['ads-weekly-grid'] })
        },
    })
}

export function useDeleteProductGroupItem() {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async (params: { groupId: number; itemId: number }) => {
            await api.delete(`/inventory/product-groups/items/${params.itemId}`)
        },
        onSuccess: (_data, variables) => {
            queryClient.invalidateQueries({ queryKey: ['product-group-items', variables.groupId] })
            queryClient.invalidateQueries({ queryKey: ['product-profile-catalog'] })
            queryClient.invalidateQueries({ queryKey: ['ads-weekly-grid'] })
        },
    })
}

export function useToggleProductVisibility() {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async (params: { productSku: string; isHidden: boolean }) => {
            const { data } = await api.put(`/inventory/product-profiles/${encodeURIComponent(params.productSku)}`, {
                is_hidden: params.isHidden,
            })
            return data
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['product-profile-catalog'] })
            queryClient.invalidateQueries({ queryKey: ['product-detail'] })
        },
    })
}

export function useDeleteProductGroup() {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async (groupId: number) => {
            await api.delete(`/inventory/product-groups/${groupId}`)
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['product-groups'] })
            queryClient.invalidateQueries({ queryKey: ['product-profile-catalog'] })
            queryClient.invalidateQueries({ queryKey: ['ads-weekly-grid'] })
        },
    })
}

export interface ProductWeightBatchItem {
    product_sku: string
    weight_kg: number | null
    height_cm: number | null
    width_cm: number | null
    length_cm: number | null
}

function invalidateWeightDependentQueries(queryClient: ReturnType<typeof useQueryClient>) {
    const keys = [
        ['product-profile-catalog'],
        ['product-detail'],
        ['sales-dashboard-unified'],
        ['sales-dashboard'],
        ['product-channel-stats'],
        ['ads-dashboard'],
        ['ads-by-product'],
        ['goal-progress'],
        ['goal-performance'],
    ]
    keys.forEach((queryKey) => queryClient.invalidateQueries({ queryKey }))
}

export function useBulkUpdateProductWeights() {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async (items: ProductWeightBatchItem[]) => {
            const { data } = await api.post<{ ok: boolean; updated: number }>(
                '/inventory/product-profiles/weights-batch',
                { items }
            )
            return data
        },
        onSuccess: () => {
            invalidateWeightDependentQueries(queryClient)
        },
    })
}

export function useSyncProductWeightsFromErp() {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async (overwrite: boolean = false) => {
            const { data } = await api.post<{
                ok: boolean
                scanned: number
                created: number
                updated: number
            }>(`/inventory/product-profiles/sync-weights-from-erp?overwrite=${overwrite}`)
            return data
        },
        onSuccess: () => {
            invalidateWeightDependentQueries(queryClient)
        },
    })
}
