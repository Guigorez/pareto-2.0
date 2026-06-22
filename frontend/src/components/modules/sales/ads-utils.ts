import { AdSpendWeeklyGrid } from '@/hooks/use-ads'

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
  _totalRevenue: number
  weekly_acos?: number
  weekly_tacos?: number
}

export const formatCurrency = (value: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)

export const formatPct = (value: number) =>
  `${new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 1 }).format(value)}%`

export const formatOptionalPct = (value?: number | null) =>
  value === undefined || value === null ? '--' : formatPct(value)

export const getAcosDisplay = (acos: number | null | undefined, spent: number, orders: number) => {
  if (acos != null) return formatOptionalPct(acos)
  if (spent > 0 && orders === 0) return '0%'
  return '--'
}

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
    ? `group-${row.ads_group_id}-${row.marketplace ?? row.channel}`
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
