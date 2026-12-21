export type MarketplaceId = 'ML' | 'AMAZON' | 'SHOPEE' | 'MAGALU' | 'SITE' | 'TIKTOK' | 'GERAL'
export type QuickMarginInputMode = 'price' | 'margin'
export type QuickMarginBasis = 'lot' | 'unit'

export interface MarketplaceChannelOption {
  id: MarketplaceId
  label: string
  shortLabel: string
  logo?: string
  badgeColor: string
  darkBg?: boolean
}

export interface QuickMarginProductOption {
  materialId: string
  sku: string
  name: string
  cost: number
  imageUrl: string | null
  taxCredit: number
}

export const MARKETPLACE_CHANNELS: readonly MarketplaceChannelOption[] = [
  { id: 'ML', label: 'Mercado Livre', shortLabel: 'Meli', logo: '/logos/mercado-libre.svg', badgeColor: '#ffe600' },
  { id: 'AMAZON', label: 'Amazon', shortLabel: 'Amazon', logo: '/logos/amazon.svg', badgeColor: '#ff9900' },
  { id: 'SHOPEE', label: 'Shopee', shortLabel: 'Shopee', logo: '/logos/shopee.svg', badgeColor: '#ee4d2d' },
  { id: 'MAGALU', label: 'Magalu', shortLabel: 'Magalu', logo: '/logos/magalu.svg', badgeColor: '#0086ff' },
  { id: 'SITE', label: 'Site próprio', shortLabel: 'Site', logo: '/logos/site.svg', badgeColor: '#118366' },
  { id: 'TIKTOK', label: 'TikTok Shop', shortLabel: 'TikTok', logo: '/logos/tiktok.svg', badgeColor: '#121119', darkBg: true },
  { id: 'GERAL', label: 'Geral / ERP', shortLabel: 'Geral', logo: undefined, badgeColor: '#7753d9' },
] as const

const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const pctFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

const intFormatter = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 0,
})

export function formatCurrency(val: number): string {
  return currencyFormatter.format(Number.isFinite(val) ? val : 0)
}

export function formatPct1(val: number): string {
  return `${pctFormatter.format(Number.isFinite(val) ? val : 0)}%`
}

export function formatInt(val: number): string {
  return intFormatter.format(Number.isFinite(val) ? val : 0)
}

const CHANNEL_BY_ID = new Map<MarketplaceId, MarketplaceChannelOption>(
  MARKETPLACE_CHANNELS.map((channel) => [channel.id, channel] as const),
)

const FALLBACK_CHANNEL = MARKETPLACE_CHANNELS[MARKETPLACE_CHANNELS.length - 1]

export function getMarketplaceChannel(id: MarketplaceId): MarketplaceChannelOption {
  return CHANNEL_BY_ID.get(id) ?? FALLBACK_CHANNEL
}
