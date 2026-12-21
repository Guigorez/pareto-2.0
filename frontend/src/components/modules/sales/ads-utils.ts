import type { AdSpendDailyGrid, AdSpendWeeklyGrid } from '@/hooks/use-ads'

export const DAYS_SHORT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sab', 'Dom']

const WEEKDAY_SHORT_BY_JS_DAY = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sab']
const WEEKDAY_FULL_BY_JS_DAY = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
]

export function getWeekdayShort(dateStr: string): string {
  const parsed = new Date(`${dateStr}T12:00:00`)
  return Number.isNaN(parsed.getTime()) ? '' : WEEKDAY_SHORT_BY_JS_DAY[parsed.getDay()]
}

export function getWeekdayFull(dateStr: string): string {
  const parsed = new Date(`${dateStr}T12:00:00`)
  return Number.isNaN(parsed.getTime()) ? '' : WEEKDAY_FULL_BY_JS_DAY[parsed.getDay()]
}

export function enumerateDatesInRange(startDate: string, endDate: string): string[] {
  if (!startDate || !endDate || startDate > endDate) return []
  const result: string[] = []
  const cursor = new Date(`${startDate}T12:00:00`)
  const limit = new Date(`${endDate}T12:00:00`)
  let guard = 0
  while (cursor <= limit && guard < 370) {
    result.push(formatDate(cursor))
    cursor.setDate(cursor.getDate() + 1)
    guard += 1
  }
  return result
}

export function buildExcelColumnName(colNumber: number): string {
  let n = Math.max(1, Math.floor(colNumber))
  let label = ''
  while (n > 0) {
    const rem = (n - 1) % 26
    label = String.fromCharCode(65 + rem) + label
    n = Math.floor((n - 1) / 26)
  }
  return label
}

export function isSingleMonSunWeek(startDate: string, endDate: string): boolean {
  if (!startDate || !endDate) return false
  const start = new Date(`${startDate}T12:00:00`)
  const end = new Date(`${endDate}T12:00:00`)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return false
  if (start.getDay() !== 1) return false
  const expectedEnd = new Date(start)
  expectedEnd.setDate(expectedEnd.getDate() + 6)
  return formatDate(expectedEnd) === formatDate(end)
}

export interface AdsRangeSummary {
  /** Rótulo do intervalo selecionado no topo (dd/mm ou dd/mm – dd/mm). */
  label: string
  badgeLabel: string
  isCurrentWeek: boolean
  /** O filtro cobre exatamente uma semana de segunda a domingo. */
  isWeek: boolean
  isSingleDay: boolean
  /** Semana em que o planejamento grava quando o filtro não é uma semana. */
  weekStart: string
  weekEnd: string
  weekLabel: string
}

/**
 * Traduz o filtro de data do topo em um resumo legível. O planejamento grava na
 * semana de `weekStart`–`weekEnd`; por isso o intervalo e a semana de destino
 * precisam aparecer juntos quando o filtro é de 1 dia ou de vários dias.
 */
export function summarizeAdsRange(
  dateRange: { start?: string; end?: string } | undefined,
  referenceDate: Date = new Date(),
): AdsRangeSummary {
  const todayMonday = getMonday(referenceDate)
  const startStr = dateRange?.start ?? formatDate(todayMonday)
  const fallbackEnd = new Date(`${startStr}T12:00:00`)
  fallbackEnd.setDate(fallbackEnd.getDate() + 6)
  const endStr = dateRange?.end ?? formatDate(fallbackEnd)

  const startDt = new Date(`${startStr}T12:00:00`)
  const endDt = new Date(`${endStr}T12:00:00`)
  const isSingleDay = startStr === endStr
  const label = isSingleDay
    ? startDt.toLocaleDateString('pt-BR')
    : `${startDt.toLocaleDateString('pt-BR')} – ${endDt.toLocaleDateString('pt-BR')}`

  const isWeek = isSingleMonSunWeek(startStr, endStr)
  const isCurrentWeek = isWeek && startStr === formatDate(todayMonday)
  const diffDays = Math.max(
    1,
    Math.round((endDt.getTime() - startDt.getTime()) / (24 * 60 * 60 * 1000)) + 1,
  )
  const badgeLabel = isCurrentWeek
    ? 'Semana atual'
    : isWeek
      ? 'Semana'
      : isSingleDay
        ? '1 dia'
        : `${diffDays} dias`

  const weekStartDate = getMonday(Number.isNaN(endDt.getTime()) ? todayMonday : endDt)
  const weekEndDate = new Date(weekStartDate)
  weekEndDate.setDate(weekEndDate.getDate() + 6)
  const weekStart = formatDate(weekStartDate)
  const weekEnd = formatDate(weekEndDate)

  return {
    label,
    badgeLabel,
    isCurrentWeek,
    isWeek,
    isSingleDay,
    weekStart,
    weekEnd,
    weekLabel: `${formatDateLabel(weekStart)} – ${formatDateLabel(weekEnd)}`,
  }
}

export const MARKETPLACE_OPTIONS = [
  { value: 'ML', label: 'Mercado Livre' },
  { value: 'AMAZON', label: 'Amazon' },
  { value: 'SHOPEE', label: 'Shopee' },
  { value: 'TIKTOK', label: 'TikTok' },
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
  `sku-${row.product_sku.trim()}`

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

export function reconcilePeriodAdsRevenue(days: AdSpendDailyGrid[]): number {
  let sumDailyAdsRev = 0
  let totalSalesRev = 0
  let totalOrders = 0
  let totalOrdersWithAds = 0
  let matchedDailyOrders = 0

  for (const d of days) {
    const dayAdsRev = Number(d.revenue || 0)
    const daySalesRev = Number(d.total_sales_revenue || 0)
    const validOrders = Number(d.total_orders || 0)
    const adsOrders = Number(d.orders_with_ads || 0)
    sumDailyAdsRev += dayAdsRev
    totalSalesRev += daySalesRev
    totalOrders += validOrders
    totalOrdersWithAds += adsOrders
    if (daySalesRev > 0 && validOrders > 0 && adsOrders > 0) {
      matchedDailyOrders += Math.min(adsOrders, validOrders)
    }
  }

  const effectiveAdsOrders = Math.min(totalOrdersWithAds, totalOrders)
  if (
    effectiveAdsOrders > matchedDailyOrders &&
    totalOrders > matchedDailyOrders &&
    totalSalesRev > sumDailyAdsRev
  ) {
    const spilloverOrders = effectiveAdsOrders - matchedDailyOrders
    const remainingOrders = totalOrders - matchedDailyOrders
    const remainingRevenue = totalSalesRev - sumDailyAdsRev
    return Math.round((sumDailyAdsRev + remainingRevenue * (spilloverOrders / remainingOrders)) * 100) / 100
  }
  return Math.round(sumDailyAdsRev * 100) / 100
}

/**
 * Consolidates weekly slices returned by `/ads/spend/weekly-grid/range` into one row
 * per `(product/group, channel, category)` scoped strictly to `[startDate, endDate]`.
 */
export function consolidateAdsRangeRows(
  rows: AdSpendWeeklyGrid[],
  startDate: string,
  endDate: string,
): AdSpendWeeklyGrid[] {
  if (!rows.length || !startDate || !endDate || startDate > endDate) return []
  const singleWeekMode = isSingleMonSunWeek(startDate, endDate)

  const buckets = new Map<string, AdSpendWeeklyGrid[]>()
  for (const row of rows) {
    const mktKey = (row.marketplace ?? row.channel ?? 'GLOBAL').trim().toUpperCase()
    const key = `${row.ads_group_id ?? ''}|${row.product_sku.trim()}|${mktKey}|${row.ads_category || 'DIARIO'}`
    const list = buckets.get(key)
    if (list) list.push(row)
    else buckets.set(key, [row])
  }

  const anchorMonday = formatDate(getMonday(new Date(`${endDate}T12:00:00`)))
  const consolidated: AdSpendWeeklyGrid[] = []

  for (const slices of buckets.values()) {
    const base = slices[slices.length - 1]
    const dayMap = new Map<string, AdSpendDailyGrid>()

    for (const slice of slices) {
      for (const day of slice.days) {
        if (day.date < startDate || day.date > endDate) continue
        if (!dayMap.has(day.date)) {
          dayMap.set(day.date, day)
        }
      }
    }

    const days = Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date))
    if (days.length === 0) continue

    const hasPeriodActivity = days.some((d) =>
      (d.spent || 0) > 0 ||
      (d.budget || 0) > 0 ||
      (d.revenue || 0) > 0 ||
      (d.total_sales_revenue || 0) > 0 ||
      (d.orders_with_ads || 0) > 0 ||
      (d.total_orders || 0) > 0 ||
      (d.impressions || 0) > 0 ||
      (d.clicks || 0) > 0 ||
      (d.add_to_cart || 0) > 0,
    )
    if (!singleWeekMode && !hasPeriodActivity) continue

    let weeklyBudget = 0
    let weeklySpent = 0
    let weeklyImpressions = 0
    let weeklyClicks = 0
    let weeklyItemsSold = 0
    let weeklyTotalSalesRevenue = 0
    let totalOrders = 0
    let totalOrdersWithAds = 0
    let totalItems = 0

    for (const d of days) {
      weeklyBudget += Number(d.budget || 0)
      weeklySpent += Number(d.spent || 0)
      weeklyImpressions += Number(d.impressions || 0)
      weeklyClicks += Number(d.clicks || 0)
      weeklyItemsSold += Number(d.items_sold || 0)
      weeklyTotalSalesRevenue += Number(d.total_sales_revenue || 0)
      totalOrders += Number(d.total_orders || 0)
      totalOrdersWithAds += Number(d.orders_with_ads || 0)
      totalItems += Number(d.total_items || 0)
    }

    const isExactBackendWeekSlice =
      singleWeekMode &&
      slices.length === 1 &&
      slices[0].week_start_date === startDate &&
      days.length === 7

    const periodAdsRevenue = isExactBackendWeekSlice
      ? Number(slices[0].weekly_revenue || 0)
      : reconcilePeriodAdsRevenue(days)

    const memberSkus = Array.from(
      new Set(slices.flatMap((s) => (s.member_skus?.length ? s.member_skus : [s.product_sku]))),
    )

    consolidated.push({
      ...base,
      member_skus: memberSkus,
      week_start_date: isExactBackendWeekSlice ? base.week_start_date : anchorMonday,
      weekly_budget: Math.round(weeklyBudget * 100) / 100,
      weekly_spent: Math.round(weeklySpent * 100) / 100,
      weekly_impressions: weeklyImpressions,
      weekly_clicks: weeklyClicks,
      weekly_revenue: periodAdsRevenue,
      weekly_total_sales_revenue: Math.round(weeklyTotalSalesRevenue * 100) / 100,
      weekly_items_sold: weeklyItemsSold,
      total_orders_with_ads: totalOrdersWithAds,
      total_orders: totalOrders,
      total_items: totalItems,
      weekly_acos:
        periodAdsRevenue > 0
          ? Math.round((weeklySpent / periodAdsRevenue) * 1000) / 10
          : null,
      weekly_tacos:
        weeklyTotalSalesRevenue > 0
          ? Math.round((weeklySpent / weeklyTotalSalesRevenue) * 1000) / 10
          : null,
      days,
    })
  }

  return consolidated
}
