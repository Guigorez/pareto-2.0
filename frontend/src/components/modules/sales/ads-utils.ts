import type { AdSpendWeeklyGrid } from '@/hooks/use-ads'

export const DAYS_SHORT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sab', 'Dom']

export const MARKETPLACE_OPTIONS = [
  { value: 'ML', label: 'Mercado Livre' },
  { value: 'AMAZON', label: 'Amazon' },
  { value: 'SHOPEE', label: 'Shopee' },
  { value: 'MAGALU', label: 'Magalu' },
  { value: 'SITE', label: 'Site' },
]

export type GroupedProductRow = {
  id: string
  product_name: string
  product_sku: string
  member_skus: string[]
  weekly_budget: number
  weekly_spent: number
  total_orders_with_ads: number
  total_orders: number
  marketplaces: AdSpendWeeklyGrid[]
  _adsRevenue: number
  _totalRevenue: number | null
  weekly_acos?: number
  weekly_tacos?: number
}

export const formatCurrency = (value: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)

export const formatPct = (value: number) =>
  `${new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 1 }).format(value)}%`

export const formatOptionalPct = (value?: number | null) =>
  value === undefined || value === null ? '--' : formatPct(value)

export const getAcosDisplay = (acos: number | null | undefined) => formatOptionalPct(acos)

export const getMonday = (date: Date) => {
  const d = new Date(date)
  const day = d.getDay()
  d.setDate(d.getDate() - day + (day === 0 ? -6 : 1))
  d.setHours(0, 0, 0, 0)
  return d
}

export const formatDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

export const getRowId = (row: AdSpendWeeklyGrid) =>
  row.ads_group_id
    ? `group-${row.ads_group_id}-sku-${row.product_sku.trim()}-${row.marketplace ?? row.channel}`
    : `sku-${row.product_sku.trim()}-${row.marketplace ?? row.channel}`

export const getProductGroupKey = (row: AdSpendWeeklyGrid) =>
  row.ads_group_id
    ? `group-${row.ads_group_id}-sku-${row.product_sku.trim()}`
    : `sku-${row.product_sku.trim()}`

export const getDailyKey = (row: AdSpendWeeklyGrid, day: string) =>
  `${row.ads_group_id ?? row.product_sku.trim()}-${row.marketplace ?? row.channel}-${day}`

export const formatDateLabel = (value: string) =>
  new Date(`${value}T00:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })

export const formatMarketplaceLabel = (value?: string | null) =>
  MARKETPLACE_OPTIONS.find((option) => option.value === (value || '').trim().toUpperCase())?.label || (value || 'Global')

/** Voltage SKUs are already consolidated by the backend; add disjoint channel bases. */
export function groupAdsProducts(
  rows: AdSpendWeeklyGrid[],
  productName: (row: AdSpendWeeklyGrid) => string = row => row.product_name || row.product_sku,
): GroupedProductRow[] {
  const groups = new Map<string, GroupedProductRow>()
  for (const row of rows) {
    const key = getProductGroupKey(row)
    const current = groups.get(key)
    if (current) {
      current.weekly_budget += row.weekly_budget
      current.weekly_spent += row.weekly_spent
      current.total_orders_with_ads += row.total_orders_with_ads
      current.total_orders += row.total_orders
      current._adsRevenue += row.weekly_revenue
      current._totalRevenue = current._totalRevenue != null && row.weekly_total_sales_revenue != null
        ? current._totalRevenue + row.weekly_total_sales_revenue : null
      current.marketplaces.push(row)
      current.member_skus = Array.from(new Set([...current.member_skus, ...row.member_skus]))
    } else {
      groups.set(key, {
        id: key, product_name: productName(row), product_sku: row.product_sku,
        member_skus: [...row.member_skus], weekly_budget: row.weekly_budget,
        weekly_spent: row.weekly_spent, total_orders_with_ads: row.total_orders_with_ads,
        total_orders: row.total_orders, marketplaces: [row],
        _adsRevenue: row.weekly_revenue, _totalRevenue: row.weekly_total_sales_revenue ?? null,
      })
    }
  }
  return Array.from(groups.values(), group => ({
    ...group,
    marketplaces: [...group.marketplaces].sort((a,b) =>
      formatMarketplaceLabel(a.marketplace ?? a.channel).localeCompare(formatMarketplaceLabel(b.marketplace ?? b.channel), 'pt-BR')),
    weekly_acos: group._adsRevenue > 0 ? group.weekly_spent / group._adsRevenue * 100 : undefined,
    weekly_tacos: group._totalRevenue != null && group._totalRevenue > 0
      ? group.weekly_spent / group._totalRevenue * 100 : undefined,
  }))
}
