export function calculateAverageTicket(
    revenue: number | null | undefined,
    ordersCount: number | null | undefined,
): number {
    const safeRevenue = Number.isFinite(revenue) ? revenue ?? 0 : 0
    const safeOrders = Number.isFinite(ordersCount) ? ordersCount ?? 0 : 0
    return safeOrders > 0 ? safeRevenue / safeOrders : 0
}

export function calculateAveragePricePerItem(
    revenue: number | null | undefined,
    itemsSold: number | null | undefined,
): number {
    return calculateAverageTicket(revenue, itemsSold)
}
