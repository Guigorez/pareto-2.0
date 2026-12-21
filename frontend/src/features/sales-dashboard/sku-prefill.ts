export interface SkuLookupItem {
    material_id: number | string
    sku?: string | null
    product_name?: string | null
    cost_price?: number | null
}

/**
 * Resolve o produto do inventário a partir do parâmetro `sku` usado nos
 * atalhos de Vendas. Aceita SKU textual (sem diferenciar caixa/espaços) e,
 * como compatibilidade, o identificador do material.
 */
export function findInventoryItemBySku<T extends SkuLookupItem>(
    items: readonly T[],
    requestedSku: string | null | undefined,
): T | null {
    const target = (requestedSku || "").trim()
    if (!target || items.length === 0) return null

    const normalizedTarget = target.toUpperCase()
    return items.find((item) => {
        const sku = (item.sku || "").trim()
        if (sku && sku.toUpperCase() === normalizedTarget) return true
        return String(item.material_id) === target
    }) ?? null
}
