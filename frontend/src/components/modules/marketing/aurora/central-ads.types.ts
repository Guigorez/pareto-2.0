import type { AdSpendDailyGrid, AdSpendWeeklyGrid } from '@/hooks/use-ads'

export type AdsChannelId = 'ALL' | 'ML' | 'SHOPEE' | 'AMAZON' | 'MAGALU' | 'TIKTOK' | 'SITE'
export type ConcreteAdsChannelId = Exclude<AdsChannelId, 'ALL'>
export type AdsSection = 'overview' | 'campaigns' | 'calendar' | 'detail'
export type CampaignActionStatus = 'keep' | 'scale' | 'optimize' | 'reduce' | 'pause'

export interface AdsChannelMeta {
  id: ConcreteAdsChannelId
  label: string
  shortLabel: string
  logo: string
  darkBg?: boolean
  marketplaceName: string
}

export const ADS_CHANNELS: readonly AdsChannelMeta[] = [
  { id: 'ML', label: 'Mercado Livre', shortLabel: 'Meli', logo: '/logos/mercado-libre.svg', marketplaceName: 'Mercado Livre' },
  { id: 'SHOPEE', label: 'Shopee', shortLabel: 'Shopee', logo: '/logos/shopee.svg', marketplaceName: 'Shopee' },
  { id: 'AMAZON', label: 'Amazon', shortLabel: 'Amazon', logo: '/logos/amazon.svg', marketplaceName: 'Amazon' },
  { id: 'MAGALU', label: 'Magalu', shortLabel: 'Magalu', logo: '/logos/magalu.svg', marketplaceName: 'Magalu' },
  { id: 'TIKTOK', label: 'TikTok', shortLabel: 'TikTok', logo: '/logos/tiktok.svg', darkBg: true, marketplaceName: 'TikTok' },
  { id: 'SITE', label: 'Site próprio', shortLabel: 'Site', logo: '/logos/site.svg', marketplaceName: 'Site' },
] as const

export const CAMPAIGN_ACTION_OPTIONS: readonly { id: CampaignActionStatus; label: string }[] = [
  { id: 'keep', label: 'Manter' },
  { id: 'scale', label: 'Escalar' },
  { id: 'optimize', label: 'Otimizar' },
  { id: 'reduce', label: 'Reduzir' },
  { id: 'pause', label: 'Pausar' },
] as const

export interface ConsolidatedAdCampaign {
  id: string
  sku: string
  productName: string
  campaignName: string
  imageUrl: string | null
  channelId: ConcreteAdsChannelId
  channelLabel: string
  budget: number
  spend: number
  revenue: number
  orders: number
  impressions: number
  clicks: number
  addToCart: number
  acos: number | null
  roas: number | null
  tacos: number | null
  hasData: boolean
  hasPlan: boolean
  days: AdSpendDailyGrid[]
}

export interface AggregatedAdsStats {
  adsRevenue: number
  orders: number
  spend: number
  budget: number
  impressions: number
  clicks: number
  addToCart: number
  roas: number | null
  acos: number | null
  tacos: number | null
  hasData: boolean
  hasPlan: boolean
  salesRevenue: number | null
  salesOrders: number | null
}

const CHANNEL_BY_ID = new Map<ConcreteAdsChannelId, AdsChannelMeta>(
  ADS_CHANNELS.map((channel) => [channel.id, channel] as const),
)

const FALLBACK_CHANNEL = ADS_CHANNELS[0]

function compactChannelValue(value?: string | null): string {
  if (!value) return ''
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

function matchAdsChannel(value?: string | null): ConcreteAdsChannelId | null {
  const compact = compactChannelValue(value)
  if (!compact) return null
  if (compact === 'ml' || compact === 'meli' || compact.includes('mercado')) return 'ML'
  if (compact.includes('shopee')) return 'SHOPEE'
  if (compact.includes('amazon')) return 'AMAZON'
  if (compact.includes('magalu') || compact.includes('magazine')) return 'MAGALU'
  if (compact.includes('tiktok')) return 'TIKTOK'
  if (compact.includes('site')) return 'SITE'
  return null
}

export function normalizeAdsChannel(channel?: string | null, marketplace?: string | null): ConcreteAdsChannelId {
  return matchAdsChannel(channel) ?? matchAdsChannel(marketplace) ?? 'SHOPEE'
}

export function getAdsChannelMeta(id: ConcreteAdsChannelId): AdsChannelMeta {
  return CHANNEL_BY_ID.get(id) ?? FALLBACK_CHANNEL
}

interface MutableCampaign {
  id: string
  sku: string
  productName: string
  campaignName: string
  imageUrl: string | null
  channelId: ConcreteAdsChannelId
  channelLabel: string
  budget: number
  spend: number
  revenue: number
  orders: number
  impressions: number
  clicks: number
  addToCart: number
  days: Map<string, AdSpendDailyGrid>
}

function normalizeDayNumber(day: AdSpendDailyGrid): AdSpendDailyGrid {
  return {
    ...day,
    budget: day.budget || 0,
    spent: day.spent || 0,
    orders_with_ads: day.orders_with_ads || 0,
    total_orders: day.total_orders || 0,
    impressions: day.impressions || 0,
    clicks: day.clicks || 0,
    revenue: day.revenue || 0,
    items_sold: day.items_sold || 0,
    add_to_cart: day.add_to_cart || 0,
  }
}

function addDayToCampaign(campaign: MutableCampaign, day: AdSpendDailyGrid) {
  const budget = day.budget || 0
  const spent = day.spent || 0
  const revenue = day.revenue || 0
  const orders = day.orders_with_ads || 0
  const impressions = day.impressions || 0
  const clicks = day.clicks || 0
  const addToCart = day.add_to_cart || 0

  campaign.budget += budget
  campaign.spend += spent
  campaign.revenue += revenue
  campaign.orders += orders
  campaign.impressions += impressions
  campaign.clicks += clicks
  campaign.addToCart += addToCart

  const existing = campaign.days.get(day.date)
  if (!existing) {
    campaign.days.set(day.date, normalizeDayNumber(day))
    return
  }

  existing.budget += budget
  existing.spent += spent
  existing.orders_with_ads += orders
  existing.total_orders += day.total_orders || 0
  if (existing.total_items != null || day.total_items != null) {
    existing.total_items = (existing.total_items || 0) + (day.total_items || 0)
  }
  existing.impressions += impressions
  existing.clicks += clicks
  existing.revenue += revenue
  if (existing.total_sales_revenue != null || day.total_sales_revenue != null) {
    existing.total_sales_revenue = Math.max(
      existing.total_sales_revenue ?? 0,
      day.total_sales_revenue ?? 0,
    );
  }
  existing.items_sold += day.items_sold || 0
  existing.add_to_cart += addToCart
}

function weeklyFallbackDay(row: AdSpendWeeklyGrid): AdSpendDailyGrid {
  return {
    date: row.week_start_date,
    budget: row.weekly_budget || 0,
    spent: row.weekly_spent || 0,
    orders_with_ads: row.total_orders_with_ads || 0,
    total_orders: row.total_orders || 0,
    total_items: row.total_items,
    impressions: row.weekly_impressions || 0,
    clicks: row.weekly_clicks || 0,
    revenue: row.weekly_revenue || 0,
    total_sales_revenue: row.weekly_total_sales_revenue,
    items_sold: row.weekly_items_sold || 0,
    add_to_cart: 0,
    acos: row.weekly_acos ?? null,
    tacos: row.weekly_tacos ?? null,
  }
}

export function consolidateCampaignRows(
  grid: AdSpendWeeklyGrid[],
  range: { start: string; end: string },
  catalogMap?: Record<string, { name?: string; imageUrl?: string | null }>,
): ConsolidatedAdCampaign[] {
  const grouped = new Map<string, MutableCampaign>()

  grid.forEach((row, rowIndex) => {
    const channelId = normalizeAdsChannel(row.channel, row.marketplace)
    const rawSku = (row.product_sku || '').trim()
    const groupCode = (row.group_code || '').trim()
    const productName = (row.product_name || '').trim()
    const sku = rawSku || groupCode
    const identity = sku || productName || `row-${rowIndex}`
    const rowDays = Array.isArray(row.days) ? row.days : []
    const daysInRange = rowDays.filter((day) => day.date >= range.start && day.date <= range.end)

    let fallbackDay: AdSpendDailyGrid | null = null
    if (
      daysInRange.length === 0 &&
      rowDays.length === 0 &&
      row.week_start_date &&
      row.week_start_date >= range.start &&
      row.week_start_date <= range.end
    ) {
      fallbackDay = weeklyFallbackDay(row)
    }

    if (daysInRange.length === 0 && !fallbackDay) return

    const groupKey = `${identity}::${channelId}`
    let campaign = grouped.get(groupKey)
    if (!campaign) {
      const channelMeta = getAdsChannelMeta(channelId)
      const catalogEntry = catalogMap?.[identity] ?? (sku ? catalogMap?.[sku] : undefined)
      campaign = {
        id: `${channelId}:${identity}`,
        sku,
        productName: catalogEntry?.name?.trim() || productName || sku || groupCode || 'Produto sem nome',
        campaignName: productName || groupCode || sku || catalogEntry?.name?.trim() || 'Campanha',
        imageUrl: catalogEntry?.imageUrl ?? null,
        channelId,
        channelLabel: channelMeta.label,
        budget: 0,
        spend: 0,
        revenue: 0,
        orders: 0,
        impressions: 0,
        clicks: 0,
        addToCart: 0,
        days: new Map(),
      }
      grouped.set(groupKey, campaign)
    }

    if (fallbackDay) {
      addDayToCampaign(campaign, fallbackDay)
      return
    }

    for (const day of daysInRange) {
      addDayToCampaign(campaign, day)
    }
  })

  return Array.from(grouped.values()).map((campaign) => {
    const days = Array.from(campaign.days.values()).sort((a, b) => a.date.localeCompare(b.date))
    const acos = campaign.revenue > 0 ? (campaign.spend / campaign.revenue) * 100 : null
    const roas = campaign.spend > 0 ? campaign.revenue / campaign.spend : null
    const totalSalesRevenue = days.reduce(
      (sum, day) => sum + (day.total_sales_revenue || 0),
      0,
    )
    const tacos =
      totalSalesRevenue > 0 ? (campaign.spend / totalSalesRevenue) * 100 : null
    const hasData =
      campaign.spend > 0 ||
      campaign.revenue > 0 ||
      campaign.impressions > 0 ||
      campaign.clicks > 0 ||
      campaign.orders > 0
    const hasPlan = campaign.budget > 0

    return {
      id: campaign.id,
      sku: campaign.sku,
      productName: campaign.productName,
      campaignName: campaign.campaignName,
      imageUrl: campaign.imageUrl,
      channelId: campaign.channelId,
      channelLabel: campaign.channelLabel,
      budget: campaign.budget,
      spend: campaign.spend,
      revenue: campaign.revenue,
      orders: campaign.orders,
      impressions: campaign.impressions,
      clicks: campaign.clicks,
      addToCart: campaign.addToCart,
      acos,
      roas,
      tacos,
      hasData,
      hasPlan,
      days,
    }
  })
}

export function aggregateAdStats(
  campaigns: ConsolidatedAdCampaign[],
  salesRevenue?: number | null,
  salesOrders?: number | null,
): AggregatedAdsStats {
  let adsRevenue = 0
  let orders = 0
  let spend = 0
  let budget = 0
  let impressions = 0
  let clicks = 0
  let addToCart = 0
  let hasData = false
  let hasPlan = false

  for (const campaign of campaigns) {
    adsRevenue += campaign.revenue || 0
    orders += campaign.orders || 0
    spend += campaign.spend || 0
    budget += campaign.budget || 0
    impressions += campaign.impressions || 0
    clicks += campaign.clicks || 0
    addToCart += campaign.addToCart || 0
    hasData = hasData || campaign.hasData
    hasPlan = hasPlan || campaign.hasPlan
  }

  const normalizedSalesRevenue =
    typeof salesRevenue === 'number' && Number.isFinite(salesRevenue) ? salesRevenue : null
  const normalizedSalesOrders =
    typeof salesOrders === 'number' && Number.isFinite(salesOrders) ? salesOrders : null

  return {
    adsRevenue,
    orders,
    spend,
    budget,
    impressions,
    clicks,
    addToCart,
    roas: spend > 0 ? adsRevenue / spend : null,
    acos: adsRevenue > 0 ? (spend / adsRevenue) * 100 : null,
    tacos:
      normalizedSalesRevenue != null && normalizedSalesRevenue > 0
        ? (spend / normalizedSalesRevenue) * 100
        : null,
    hasData,
    hasPlan,
    salesRevenue: normalizedSalesRevenue,
    salesOrders: normalizedSalesOrders,
  }
}

const moneyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const intFormatter = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 0,
})

const pctFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

const roasFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function fmtMoney(val: number): string {
  return moneyFormatter.format(Number.isFinite(val) ? val : 0)
}

export function fmtInt(val: number): string {
  return intFormatter.format(Number.isFinite(val) ? val : 0)
}

export function fmtPct1(val: number | null): string {
  if (val == null || !Number.isFinite(val)) return '—'
  return `${pctFormatter.format(val)}%`
}

export function fmtRoas(val: number | null): string {
  if (val == null || !Number.isFinite(val)) return '—'
  return `${roasFormatter.format(val)}×`
}
