'use client'
import { useTranslation } from '@/hooks/use-translation';

import { useState, useEffect, useMemo, useRef } from 'react'
import { Save, Info, ChevronDown, Plus, Trash2, RefreshCw, Scale, Package, Search, RotateCcw, Store } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import { useAppConfigs, useUpdateConfig, useUpdateConfigsBatch } from '@/hooks/use-app-config'
import {
  useProductProfileCatalog,
  useBulkUpdateProductWeights,
  useSyncProductWeightsFromErp,
} from '@/hooks/use-product-profile'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import api from '@/services/api'
import { cn } from '@/lib/utils'
import mobile from './admin-mobile.module.css'
import {
  DEFAULT_MARKETPLACE_COMMISSION,
  DEFAULT_MARKETPLACE_DIFAL,
  DEFAULT_ML_FREIGHT_RULES,
  DEFAULT_STATE_PE_DIFAL,
  DEFAULT_TAX_PERCENT,
  MarketplaceCommissionRule,
  MarketplaceConfig,
  MarketplaceFreightRules,
  parseMarketplaceCommissionRules,
  parseMarketplaceFreightRules,
  resolveBilledWeightKg,
  serializeMarketplaceCommissionRules,
  serializeMarketplaceFreightRules,
  simulateChannelEconomics,
} from '@/lib/marketplace-rules'

function createEmptyCommissionRule(): MarketplaceCommissionRule {
  return {
    id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    minPrice: null,
    maxPrice: null,
    percent: 0,
    fixedFee: 0,
    pixSubsidyPercent: 0,
  }
}

const TIKTOK_DEFAULT_CONFIG: Record<string, string> = {
  marketplace_TIKTOK_commission: "10",
  marketplace_TIKTOK_freight: "6.34",
  marketplace_TIKTOK_erp_subsidy: "13.33",
  marketplace_TIKTOK_commission_rules: JSON.stringify([
    {
      id: "tiktok-up-to-50",
      minPrice: null,
      maxPrice: 50,
      percent: 10,
      fixedFee: 4,
      pixSubsidyPercent: 5.78,
    },
    {
      id: "tiktok-over-50",
      minPrice: 50.01,
      maxPrice: null,
      percent: 6,
      fixedFee: 6,
      pixSubsidyPercent: 5.78,
    },
  ]),
}

function formatWeightInput(v?: number | null): string {
  return v !== null && v !== undefined && Number.isFinite(v) && v > 0 ? String(v) : ''
}

function parsePositiveDraft(val?: string): number | null {
  const cleaned = String(val ?? '').trim().replace(',', '.')
  if (!cleaned) return null
  const num = Number(cleaned)
  return Number.isFinite(num) && num > 0 ? num : null
}

type ChannelKey = 'ML' | 'AMAZON' | 'SHOPEE' | 'SITE' | 'MAGALU' | 'TIKTOK'

interface ChannelDefinition {
  key: ChannelKey
  label: string
  logo: string | null
}

const CHANNELS: ChannelDefinition[] = [
  { key: 'ML', label: 'Mercado Livre', logo: '/logos/mercado-livre.svg' },
  { key: 'AMAZON', label: 'Amazon', logo: '/logos/amazon.svg' },
  { key: 'SHOPEE', label: 'Shopee', logo: '/logos/shopee.svg' },
  { key: 'SITE', label: 'Loja própria', logo: null },
  { key: 'MAGALU', label: 'Magalu', logo: '/logos/magalu.svg' },
  { key: 'TIKTOK', label: 'TikTok', logo: '/logos/tiktok.svg' },
]

const EXAMPLE_SALE_PRICE = 99.9
const EXAMPLE_SALE_CMV = 30

const COMPOSITION_COLORS = {
  cmv: '#9978e2',
  commission: '#f1a75d',
  freight: '#56b6ae',
  tax: '#e88390',
} as const

const AURORA_INPUT_CLASS = cn(
  'h-8 rounded-[9px] border-[var(--aurora-line)] bg-[var(--aurora-canvas)] font-mono text-xs tabular-nums text-[var(--aurora-ink)] shadow-none focus-visible:border-[var(--aurora-purple)] focus-visible:ring-[var(--aurora-purple)]/20',
  mobile.field
)

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

function formatBrl(value: number): string {
  const safe = Number.isFinite(value) ? value : 0
  const rounded = Math.round(safe * 100) / 100
  const sign = rounded < 0 ? '−' : ''
  return `${sign}R$ ${brlFormatter.format(Math.abs(rounded))}`
}

function parseConfigNumber(value?: string | null): number {
  const parsed = Number(String(value ?? '').trim().replace(',', '.'))
  return Number.isFinite(parsed) ? parsed : 0
}

function ChannelLogo({
  channel,
  size = 'sm',
}: {
  channel: ChannelDefinition
  size?: 'sm' | 'lg'
}) {
  const isLarge = size === 'lg'
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden border',
        isLarge ? 'h-[42px] w-[42px] rounded-[11px]' : 'h-[26px] w-[26px] rounded-[8px]',
        channel.key === 'SITE' &&
          'border-[color-mix(in_srgb,var(--aurora-purple)_22%,transparent)] bg-[var(--aurora-tint)] text-[var(--aurora-deep)]',
        channel.key === 'ML' && 'border-[#e6cf00] bg-[#ffe505]',
        channel.key === 'TIKTOK' && 'border-[var(--aurora-line)] bg-[#f4f3f7]',
        (channel.key === 'AMAZON' || channel.key === 'SHOPEE' || channel.key === 'MAGALU') &&
          'border-[var(--aurora-line)] bg-white'
      )}
    >
      {channel.logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={channel.logo}
          alt=""
          className={cn('object-contain', channel.key === 'TIKTOK' ? 'h-[68%] w-[68%]' : 'h-[76%] w-[76%]')}
        />
      ) : (
        <Store className={isLarge ? 'h-5 w-5' : 'h-[15px] w-[15px]'} />
      )}
    </span>
  )
}

export function ConfigSettings() {
  const { t } = useTranslation()
  const { data: configs, isLoading } = useAppConfigs()

  const updateConfig = useUpdateConfig()
  const updateConfigsBatch = useUpdateConfigsBatch()
  const queryClient = useQueryClient()

  const [localConfigs, setLocalConfigs] = useState<Record<string, string>>({})
  const [baselineConfigs, setBaselineConfigs] = useState<Record<string, string>>({})
  const [selectedChannel, setSelectedChannel] = useState<ChannelKey>('ML')
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [expandedFreightMarketplaces, setExpandedFreightMarketplaces] = useState<Record<string, boolean>>({
    ML: false,
  })
  const [isRecalculating, setIsRecalculating] = useState(false)

  // Pesos e Cubagem por Produto (Frete ML)
  const { data: catalogData = [], isLoading: catalogLoading } = useProductProfileCatalog('', false, 2000)
  const bulkUpdateWeights = useBulkUpdateProductWeights()
  const syncWeightsFromErp = useSyncProductWeightsFromErp()
  const [weightSearch, setWeightSearch] = useState('')
  const [onlyMissingWeights, setOnlyMissingWeights] = useState(false)
  const [weightDrafts, setWeightDrafts] = useState<
    Record<string, { weight_kg: string; length_cm: string; width_cm: string; height_cm: string }>
  >({})
  const [dirtySkus, setDirtySkus] = useState<Set<string>>(new Set())
  const dirtySkusRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    if (!catalogData.length) return
    setWeightDrafts((prev) => {
      const next = { ...prev }
      catalogData.forEach((item) => {
        const sku = item.product_sku?.trim()
        if (!sku || dirtySkusRef.current.has(sku)) return
        next[sku] = {
          weight_kg: formatWeightInput(item.weight_kg),
          length_cm: formatWeightInput(item.length_cm),
          width_cm: formatWeightInput(item.width_cm),
          height_cm: formatWeightInput(item.height_cm),
        }
      })
      return next
    })
  }, [catalogData])

  useEffect(() => {
    if (configs) {
      const configMap: Record<string, string> = {}
      configs.forEach(c => {
        configMap[c.key] = c.value
      })
      if (configMap.tax_percent === undefined) configMap.tax_percent = String(DEFAULT_TAX_PERCENT)
      if (configMap.state_PE_difal === undefined) configMap.state_PE_difal = String(DEFAULT_STATE_PE_DIFAL)
      Object.entries(DEFAULT_MARKETPLACE_DIFAL).forEach(([mkt, difal]) => {
        const key = `marketplace_${mkt}_difal`
        if (configMap[key] === undefined) configMap[key] = String(difal)
      })
      Object.entries(TIKTOK_DEFAULT_CONFIG).forEach(([key, value]) => {
        if (configMap[key] === undefined) configMap[key] = value
      })
      if (configMap.marketplace_ML_freight_rules === undefined) {
        configMap.marketplace_ML_freight_rules = serializeMarketplaceFreightRules(DEFAULT_ML_FREIGHT_RULES)
      }
      setLocalConfigs(configMap)
      setBaselineConfigs(configMap)
    }
  }, [configs])

  const handleChange = (key: string, value: string) => {
    setLocalConfigs(prev => ({ ...prev, [key]: value }))
  }

  const handleSave = async (key: string) => {
    const value = localConfigs[key] || "0"
    try {
      await updateConfig.mutateAsync({
        key,
        value,
        description: getConfigDescription(key)
      })
      setBaselineConfigs((prev) => ({ ...prev, [key]: value }))
      toast.success(t('settingsModules.config.successUpdate', { key }) as string)
    } catch {
      toast.error(t('settingsModules.config.errorUpdate', { key }) as string)
    }
  }

  const handleSaveMarketplace = async (marketplace: string) => {
    const commissionKey = `marketplace_${marketplace}_commission`
    const freightKey = `marketplace_${marketplace}_freight`
    const difalKey = `marketplace_${marketplace}_difal`
    const erpSubsidyKey = `marketplace_${marketplace}_erp_subsidy`
    const rulesKey = `marketplace_${marketplace}_commission_rules`
    const freightRulesKey = `marketplace_${marketplace}_freight_rules`

    const batch: { key: string; value: string; description: string }[] = []

    if (localConfigs[commissionKey] !== undefined) {
      batch.push({
        key: commissionKey,
        value: localConfigs[commissionKey] || "0",
        description: `Comissão base do canal ${marketplace}`
      })
    }

    if (localConfigs[freightKey] !== undefined) {
      batch.push({
        key: freightKey,
        value: localConfigs[freightKey] || "0",
        description: `Frete do canal ${marketplace}`
      })
    }

    if (localConfigs[difalKey] !== undefined) {
      batch.push({
        key: difalKey,
        value: localConfigs[difalKey] || "0",
        description: `DIFAL adicional do canal ${marketplace} (%)`
      })
    }

    if (localConfigs[erpSubsidyKey] !== undefined) {
      batch.push({
        key: erpSubsidyKey,
        value: localConfigs[erpSubsidyKey] || "0",
        description: `Ajuste de subsídio ERP do canal ${marketplace} (%)`
      })
    }

    if (localConfigs[rulesKey] !== undefined) {
      batch.push({
        key: rulesKey,
        value: localConfigs[rulesKey] || "[]",
        description: `Regras avançadas de comissão do canal ${marketplace}`
      })
    }

    if (marketplace === 'ML' || localConfigs[freightRulesKey] !== undefined) {
      batch.push({
        key: freightRulesKey,
        value: localConfigs[freightRulesKey] || serializeMarketplaceFreightRules(DEFAULT_ML_FREIGHT_RULES),
        description: `Tabela de frete por peso e faixa de preço do canal ${marketplace}`
      })
    }

    if (batch.length === 0) return

    try {
      await updateConfigsBatch.mutateAsync(batch)
      setBaselineConfigs((prev) => {
        const next = { ...prev }
        batch.forEach((item) => {
          next[item.key] = item.value
        })
        return next
      })
      toast.success(t('settingsModules.config.successMkt', { marketplace }) as string)
    } catch {
      toast.error(t('settingsModules.config.errorMkt', { marketplace }) as string)
    }
  }

  const handleAutoCalculateToggle = async (checked: boolean) => {
    const key = "auto_calculate_global_rates"
    const previous = localConfigs[key] ?? "false"
    const val = checked ? "true" : "false"
    handleChange(key, val)
    try {
      await updateConfig.mutateAsync({
        key,
        value: val,
        description: "Habilita recálculo automático de comissão e frete"
      })
      setBaselineConfigs((prev) => ({ ...prev, [key]: val }))
      toast.success(`Recálculo automático ${checked ? 'ativado' : 'desativado'} e confirmado pelo servidor`)
    } catch {
      // Revert the optimistic switch so the screen never shows an unsaved state.
      handleChange(key, previous)
      toast.error("Não foi possível alterar o recálculo automático")
    }
  }

  const handleRecalculate = async () => {
    try {
      setIsRecalculating(true)
      await api.post('/config/recalculate-taxes')
      toast.success(t('settingsModules.config.recalcSuccess') as string)
      queryClient.invalidateQueries({ queryKey: ['app-configs'] })
    } catch {
      toast.error(t('settingsModules.config.recalcError') as string)
    } finally {
      setIsRecalculating(false)
    }
  }

  const getConfigDescription = (key: string) => {
    switch (key) {
      case 'tax_percent': return 'Percentual de imposto geral sobre venda (ex: 8.5 para 8,50%)'
      case 'state_PE_difal': return 'DIFAL adicional aplicado sobre vendas realizadas para Pernambuco (UF = PE)'
      case 'commission_percent': return 'Comissão global padrão (ex: 18 para 18%)'
      case 'ads_percent': return 'Investimento em ADS sobre a receita global (ex: 5 para 5%)'
      case 'freight_percent': return 'Frete global padrão (ex: 8 para 8%)'
      case 'logistics_fixed_per_order': return 'Custo logístico fixo por pedido (ex: R$ 2,56)'
      case 'logistics_fixed_per_item': return 'Custo logístico por item no pedido (ex: R$ 1,60)'
      case 'auto_calculate_global_rates': return 'Habilita recálculo automático com base na média ponderada de vendas'
      default: return ''
    }
  }

  const getRulesKey = (marketplace: string) => `marketplace_${marketplace}_commission_rules`

  const getMarketplaceRules = (marketplace: string) =>
    parseMarketplaceCommissionRules(localConfigs[getRulesKey(marketplace)])

  const updateMarketplaceRules = (marketplace: string, rules: MarketplaceCommissionRule[]) => {
    handleChange(getRulesKey(marketplace), serializeMarketplaceCommissionRules(rules))
  }

  const addMarketplaceRule = (marketplace: string) => {
    const nextRules = [...getMarketplaceRules(marketplace), createEmptyCommissionRule()]
    updateMarketplaceRules(marketplace, nextRules)
  }

  const getFreightRules = (marketplace: string): MarketplaceFreightRules =>
    parseMarketplaceFreightRules(localConfigs[`marketplace_${marketplace}_freight_rules`]) ??
    DEFAULT_ML_FREIGHT_RULES

  const updateFreightCell = (marketplace: string, rowIdx: number, tierIdx: number, rawValue: string) => {
    const current = getFreightRules(marketplace)
    const parsedVal = Number(rawValue)
    const nextRows = current.weightRows.map((row, idx) => {
      if (idx !== rowIdx) return row
      const nextValues = [...row.values]
      nextValues[tierIdx] = Number.isFinite(parsedVal) && parsedVal >= 0 ? parsedVal : 0
      return { ...row, values: nextValues }
    })
    handleChange(
      `marketplace_${marketplace}_freight_rules`,
      serializeMarketplaceFreightRules({ priceTiers: current.priceTiers, weightRows: nextRows })
    )
  }

  const resetDefaultMlFreightRules = () => {
    handleChange(
      'marketplace_ML_freight_rules',
      serializeMarketplaceFreightRules(DEFAULT_ML_FREIGHT_RULES)
    )
    toast.success('Tabela padrão ML restaurada. Clique em Salvar alterações para gravar.')
  }

  const handleWeightFieldChange = (
    sku: string,
    field: 'weight_kg' | 'length_cm' | 'width_cm' | 'height_cm',
    value: string
  ) => {
    setWeightDrafts((prev) => ({
      ...prev,
      [sku]: {
        ...(prev[sku] || { weight_kg: '', length_cm: '', width_cm: '', height_cm: '' }),
        [field]: value,
      },
    }))
    dirtySkusRef.current.add(sku)
    setDirtySkus((prev) => {
      if (prev.has(sku)) return prev
      const next = new Set(prev)
      next.add(sku)
      return next
    })
  }

  const handleSaveWeights = async () => {
    const targetSkus = Array.from(dirtySkus)
    if (!targetSkus.length) return
    try {
      const items = targetSkus.map((sku) => {
        const d = weightDrafts[sku] || { weight_kg: '', length_cm: '', width_cm: '', height_cm: '' }
        return {
          product_sku: sku,
          weight_kg: parsePositiveDraft(d.weight_kg),
          length_cm: parsePositiveDraft(d.length_cm),
          width_cm: parsePositiveDraft(d.width_cm),
          height_cm: parsePositiveDraft(d.height_cm),
        }
      })
      const res = await bulkUpdateWeights.mutateAsync(items)
      dirtySkusRef.current = new Set()
      setDirtySkus(new Set())
      toast.success(`${res.updated} produto(s) atualizado(s) com sucesso`)
    } catch {
      toast.error('Erro ao salvar pesos e medidas dos produtos')
    }
  }

  const handleSyncWeightsFromErp = async () => {
    try {
      const res = await syncWeightsFromErp.mutateAsync(false)
      dirtySkusRef.current = new Set()
      setDirtySkus(new Set())
      toast.success(
        `ERP sincronizado: ${res.created} criados, ${res.updated} preenchidos (${res.scanned} lidos)`
      )
    } catch {
      toast.error('Erro ao sincronizar pesos do ERP')
    }
  }

  const filteredWeightProducts = useMemo(() => {
    const q = weightSearch.trim().toLowerCase()
    return catalogData.filter((item) => {
      const sku = item.product_sku?.trim() || ''
      if (!sku) return false
      const draft = weightDrafts[sku]
      const physical = draft ? parsePositiveDraft(draft.weight_kg) : item.weight_kg
      if (onlyMissingWeights && physical && physical > 0) return false
      if (!q) return true
      const name = (item.display_name || item.erp_name || '').toLowerCase()
      return sku.toLowerCase().includes(q) || name.includes(q)
    })
  }, [catalogData, weightSearch, onlyMissingWeights, weightDrafts])

  const missingWeightCount = useMemo(
    () => catalogData.filter((item) => !item.weight_kg || item.weight_kg <= 0).length,
    [catalogData]
  )

  const updateMarketplaceRule = (
    marketplace: string,
    ruleId: string,
    field: keyof MarketplaceCommissionRule,
    value: string
  ) => {
    const nextRules = getMarketplaceRules(marketplace).map((rule) => {
      if (rule.id !== ruleId) return rule
      if (field === 'id') return rule

      if (field === 'minPrice' || field === 'maxPrice' || field === 'erpSubsidyPercent') {
        return { ...rule, [field]: value === '' ? null : Number(value) }
      }

      return { ...rule, [field]: Number(value) }
    })

    updateMarketplaceRules(marketplace, nextRules)
  }

  const removeMarketplaceRule = (marketplace: string, ruleId: string) => {
    const nextRules = getMarketplaceRules(marketplace).filter((rule) => rule.id !== ruleId)
    updateMarketplaceRules(marketplace, nextRules)
  }

  const resetSelectedChannel = () => {
    const marketplace = selectedChannel
    const label = CHANNELS.find((channel) => channel.key === marketplace)?.label ?? marketplace
    const commissionDefault =
      DEFAULT_MARKETPLACE_COMMISSION[marketplace] ?? parseConfigNumber(localConfigs.commission_percent)
    const freightDefault = parseConfigNumber(localConfigs.freight_percent)
    const difalDefault = DEFAULT_MARKETPLACE_DIFAL[marketplace] ?? 0
    const rulesDefault = TIKTOK_DEFAULT_CONFIG[`marketplace_${marketplace}_commission_rules`] ?? '[]'
    const erpSubsidyDefault = TIKTOK_DEFAULT_CONFIG[`marketplace_${marketplace}_erp_subsidy`] ?? '0'

    setLocalConfigs((prev) => {
      const next: Record<string, string> = {
        ...prev,
        [`marketplace_${marketplace}_commission`]: String(commissionDefault),
        [`marketplace_${marketplace}_freight`]: String(freightDefault),
        [`marketplace_${marketplace}_difal`]: String(difalDefault),
        [`marketplace_${marketplace}_erp_subsidy`]: erpSubsidyDefault,
        [`marketplace_${marketplace}_commission_rules`]: rulesDefault,
      }
      if (marketplace === 'ML') {
        next.marketplace_ML_freight_rules = serializeMarketplaceFreightRules(DEFAULT_ML_FREIGHT_RULES)
      }
      return next
    })
    toast.success(`Padrões de ${label} restaurados. Clique em Salvar alterações para gravar.`)
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-12">
        <Spinner size="lg" variant="muted" />
      </div>
    )
  }

  const configKeys = [
    { key: 'commission_percent', label: 'Comissão Global (%)', unit: 'percent', placeholder: '18.0' },
    { key: 'freight_percent', label: 'Frete Global (%)', unit: 'percent', placeholder: '8.0' },
    { key: 'logistics_fixed_per_order', label: 'Logística Fixo/Pedido (R$)', unit: 'currency', placeholder: '2.56' },
    { key: 'logistics_fixed_per_item', label: 'Logística Var/Item (R$)', unit: 'currency', placeholder: '1.60' },
    { key: 'tax_percent', label: 'Imposto Geral (%)', unit: 'percent', placeholder: '8.50' },
    { key: 'state_PE_difal', label: 'DIFAL Pernambuco - PE (%)', unit: 'percent', placeholder: '5.00' },
    { key: 'ads_percent', label: 'ADS Global (%)', unit: 'percent', placeholder: '5.0' },
  ] as const

  const isAutoCalculate = localConfigs['auto_calculate_global_rates'] === 'true'

  const selectedChannelMeta = CHANNELS.find((channel) => channel.key === selectedChannel) ?? CHANNELS[0]
  const hasAdvancedRules = selectedChannel === 'SHOPEE' || selectedChannel === 'TIKTOK'
  const selectedRules = getMarketplaceRules(selectedChannel)
  const selectedCommissionKey = `marketplace_${selectedChannel}_commission`
  const selectedFreightKey = `marketplace_${selectedChannel}_freight`
  const selectedDifalKey = `marketplace_${selectedChannel}_difal`
  const selectedErpSubsidyKey = `marketplace_${selectedChannel}_erp_subsidy`
  const selectedFreightRulesKey = `marketplace_${selectedChannel}_freight_rules`

  const channelConfigKeys = [
    selectedCommissionKey,
    selectedFreightKey,
    selectedDifalKey,
    selectedErpSubsidyKey,
    getRulesKey(selectedChannel),
    ...(selectedChannel === 'ML' ? [selectedFreightRulesKey] : []),
  ]
  const dirtyChannelKeys = channelConfigKeys.filter(
    (key) => (localConfigs[key] ?? '') !== (baselineConfigs[key] ?? '')
  )
  const hasSelectedChannelChanges = dirtyChannelKeys.length > 0

  const selectedMarketplaceConfig: MarketplaceConfig = {
    commission: parseConfigNumber(localConfigs[selectedCommissionKey]),
    freight: parseConfigNumber(localConfigs[selectedFreightKey]),
    difal: parseConfigNumber(localConfigs[selectedDifalKey]),
  }

  const composition = simulateChannelEconomics({
    price: EXAMPLE_SALE_PRICE,
    cmv: EXAMPLE_SALE_CMV,
    volume: 1,
    channel: selectedChannel,
    marketplaceConfigs: { [selectedChannel]: selectedMarketplaceConfig },
    globalConfigs: {
      tax_percent: parseConfigNumber(localConfigs.tax_percent),
      commission_percent: 0,
      freight_percent: 0,
      ads_percent: 0,
      logistics_fixed_per_order: 0,
      logistics_fixed_per_item: 0,
    },
  })

  const compositionLines = [
    { label: 'Custo da mercadoria', value: composition.totalCmv, color: COMPOSITION_COLORS.cmv },
    { label: 'Comissão', value: composition.commissionCost, color: COMPOSITION_COLORS.commission },
    { label: 'Frete', value: composition.freightCost, color: COMPOSITION_COLORS.freight },
    { label: 'Impostos', value: composition.taxCost, color: COMPOSITION_COLORS.tax },
  ]
  const compositionBasis = Math.max(1, composition.activePrice, composition.totalCosts)
  const resultValue = composition.netProfit
  const resultIsPositive = resultValue >= 0

  const rateFields = [
    { key: selectedCommissionKey, label: 'Comissão', placeholder: '18.0', id: `rate-${selectedChannel}-commission` },
    { key: selectedFreightKey, label: 'Frete', placeholder: '8.0', id: `rate-${selectedChannel}-freight` },
    { key: selectedDifalKey, label: 'DIFAL do canal', placeholder: '0.00', id: `rate-${selectedChannel}-difal` },
  ] as const

  return (
    <div className={cn("space-y-8 text-[var(--aurora-ink)]", mobile.root)}>
      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-2">
        <section className={cn('min-w-0', mobile.sectionEnter)}>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[var(--aurora-ink)]">
              Taxas por canal
            </h2>
            <Button
              type="button"
              size="sm"
              variant="unstyled"
              onClick={resetSelectedChannel}
              className={cn(
                'h-8 gap-1.5 rounded-[9px] border border-[color-mix(in_srgb,var(--aurora-purple)_28%,transparent)] bg-[var(--aurora-tint)] px-2.5 text-xs font-medium text-[var(--aurora-deep)] hover:bg-[color-mix(in_srgb,var(--aurora-purple)_16%,var(--aurora-canvas))]',
                mobile.actionButton,
                mobile.interactive
              )}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restaurar
            </Button>
          </div>

          <div className={cn('mb-4 grid grid-cols-2 gap-2', mobile.channelGrid)}>
            {CHANNELS.map((channel) => {
              const isSelected = selectedChannel === channel.key
              return (
                <button
                  key={channel.key}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedChannel(channel.key)}
                  className={cn(
                    'flex items-center gap-2.5 rounded-[10px] border px-3 py-2.5 text-left text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-[var(--aurora-purple)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--aurora-canvas)]',
                    isSelected
                      ? 'border-[var(--aurora-purple)] bg-[var(--aurora-tint)] font-medium text-[var(--aurora-deep)]'
                      : 'border-[var(--aurora-line)] bg-[var(--aurora-panel)] text-[var(--aurora-ink)] hover:bg-[var(--aurora-hover)]',
                    mobile.channelButton,
                    mobile.lift
                  )}
                >
                  <ChannelLogo channel={channel} />
                  <span className="truncate">{channel.label}</span>
                </button>
              )
            })}
          </div>

          <div>
            {rateFields.map((field) => (
              <div
                key={field.key}
                className={cn('flex items-center justify-between gap-3 border-b border-[var(--aurora-line)] py-2 text-[13px]', mobile.valueRow)}
              >
                <Label htmlFor={field.id} className="font-normal text-[var(--aurora-ink)]">
                  {field.label}
                </Label>
                <div className="relative w-full max-w-[116px]">
                  <Input
                    id={field.id}
                    type="number"
                    step="0.01"
                    min="0"
                    inputMode="decimal"
                    placeholder={field.placeholder}
                    value={localConfigs[field.key] ?? ''}
                    onChange={(e) => handleChange(field.key, e.target.value)}
                    className={cn(AURORA_INPUT_CLASS, 'w-full pl-2.5 pr-7 text-right text-[13px]')}
                  />
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-xs text-[var(--aurora-muted)]">
                    %
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-3">
            <button
              type="button"
              aria-expanded={advancedOpen}
              onClick={() => setAdvancedOpen((prev) => !prev)}
              className={cn(
                'flex w-full items-center justify-between gap-3 rounded-[9px] px-1 py-1.5 text-left outline-none hover:bg-[var(--aurora-hover)] focus-visible:ring-2 focus-visible:ring-[var(--aurora-purple)]',
                mobile.disclosureButton,
                mobile.interactive
              )}
            >
              <span>
                <span className="block text-[12px] font-medium text-[var(--aurora-ink)]">
                  Regras e ajustes avançados do canal
                </span>
                <span className="block text-[11px] text-[var(--aurora-muted)]">
                  Subsídio ERP, faixas de comissão e tabela de frete
                </span>
              </span>
              <ChevronDown
                className={cn(
                  'h-4 w-4 shrink-0 text-[var(--aurora-muted)]',
                  mobile.chevron,
                  advancedOpen && 'rotate-180'
                )}
              />
            </button>

            {advancedOpen && (
              <div className={cn('mt-3 space-y-3', mobile.panelReveal)}>
                <div className="flex items-center justify-between gap-3 border-b border-[var(--aurora-line)] py-2 text-[13px]">
                  <div className="min-w-0">
                    <Label
                      htmlFor={`rate-${selectedChannel}-erp`}
                      className="font-normal text-[var(--aurora-ink)]"
                    >
                      {t('settingsModules.config.erpSubsidy')}
                    </Label>
                    <p className="mt-0.5 text-[11px] text-[var(--aurora-muted)]">
                      {t('settingsModules.config.erpSubsidyDesc')}
                    </p>
                  </div>
                  <div className="relative w-full max-w-[116px] shrink-0">
                    <Input
                      id={`rate-${selectedChannel}-erp`}
                      type="number"
                      step="0.01"
                      min="0"
                      inputMode="decimal"
                      placeholder="0"
                      value={localConfigs[selectedErpSubsidyKey] ?? ''}
                      onChange={(e) => handleChange(selectedErpSubsidyKey, e.target.value)}
                      className={cn(AURORA_INPUT_CLASS, 'w-full pl-2.5 pr-7 text-right text-[13px]')}
                    />
                    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-xs text-[var(--aurora-muted)]">
                      %
                    </span>
                  </div>
                </div>

                {hasAdvancedRules && (
                  <>
                    <div className="overflow-hidden rounded-[12px] border border-[var(--aurora-line)] bg-[var(--aurora-panel)]">
                      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3">
                        <div>
                          <p className="text-[12.5px] font-semibold text-[var(--aurora-ink)]">
                            {t('settingsModules.config.commissionsPlus')}
                          </p>
                          <p className="text-[11px] text-[var(--aurora-muted)]">
                            Regras por faixa com percentual, valor fixo, taxa extra/Pix e subsídio ERP.
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="unstyled"
                          className={cn(
                            'h-8 gap-1 rounded-[9px] border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] px-2.5 text-xs text-[var(--aurora-ink)] hover:bg-[var(--aurora-hover)]',
                            mobile.actionButton,
                            mobile.interactive
                          )}
                          onClick={() => addMarketplaceRule(selectedChannel)}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Adicionar
                        </Button>
                      </div>

                      <div className="space-y-3 border-t border-[var(--aurora-line)] bg-[var(--aurora-canvas)] p-3">
                        {selectedRules.length === 0 && (
                          <div className="rounded-[10px] border border-dashed border-[var(--aurora-line)] px-3 py-4 text-center text-xs text-[var(--aurora-muted)]">
                            {t('settingsModules.config.noRules')}
                          </div>
                        )}

                        {selectedRules.map((rule, index) => (
                          <div
                            key={rule.id}
                            className={cn('space-y-3 rounded-[10px] border border-[var(--aurora-line)] bg-[var(--aurora-panel)] p-3', mobile.rowEnter)}
                            style={{ animationDelay: `${Math.min(index, 4) * 45}ms` }}
                          >
                            <div className="flex items-center justify-between">
                              <p className="font-mono text-xs font-medium tabular-nums text-[var(--aurora-muted)]">
                                {t('settingsModules.config.rule', { index: index + 1 })}
                              </p>
                              <Button
                                type="button"
                                size="icon-sm"
                                variant="ghost"
                                className={cn(
                                  'h-7 w-7 rounded-[8px] text-[var(--aurora-muted)] hover:bg-[var(--aurora-hover)] hover:text-rose-600 dark:hover:text-rose-400',
                                  mobile.iconButton,
                                  mobile.interactive
                                )}
                                onClick={() => removeMarketplaceRule(selectedChannel, rule.id)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>

                            <div className="grid gap-3 sm:grid-cols-2">
                              <div className="space-y-1">
                                <Label className="text-[11px] text-[var(--aurora-muted)]">
                                  {t('settingsModules.config.minPrice')}
                                </Label>
                                <Input
                                  type="number"
                                  step="0.01"
                                  placeholder="80"
                                  className={cn(AURORA_INPUT_CLASS, 'w-full px-2.5')}
                                  value={rule.minPrice ?? ''}
                                  onChange={(e) =>
                                    updateMarketplaceRule(selectedChannel, rule.id, 'minPrice', e.target.value)
                                  }
                                />
                              </div>
                              <div className="space-y-1">
                                <Label className="text-[11px] text-[var(--aurora-muted)]">
                                  {t('settingsModules.config.maxPrice')}
                                </Label>
                                <Input
                                  type="number"
                                  step="0.01"
                                  placeholder="99.99"
                                  className={cn(AURORA_INPUT_CLASS, 'w-full px-2.5')}
                                  value={rule.maxPrice ?? ''}
                                  onChange={(e) =>
                                    updateMarketplaceRule(selectedChannel, rule.id, 'maxPrice', e.target.value)
                                  }
                                />
                              </div>
                            </div>

                            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                              <div className="space-y-1">
                                <Label className="text-[11px] text-[var(--aurora-muted)]">
                                  {t('settingsModules.config.commission')} (%)
                                </Label>
                                <Input
                                  type="number"
                                  step="0.01"
                                  placeholder="14"
                                  className={cn(AURORA_INPUT_CLASS, 'w-full px-2.5')}
                                  value={rule.percent}
                                  onChange={(e) =>
                                    updateMarketplaceRule(selectedChannel, rule.id, 'percent', e.target.value)
                                  }
                                />
                              </div>
                              <div className="space-y-1">
                                <Label className="text-[11px] text-[var(--aurora-muted)]">
                                  {t('settingsModules.config.fixedValue')} (R$)
                                </Label>
                                <Input
                                  type="number"
                                  step="0.01"
                                  placeholder="16"
                                  className={cn(AURORA_INPUT_CLASS, 'w-full px-2.5')}
                                  value={rule.fixedFee}
                                  onChange={(e) =>
                                    updateMarketplaceRule(selectedChannel, rule.id, 'fixedFee', e.target.value)
                                  }
                                />
                              </div>
                              <div className="space-y-1">
                                <Label className="text-[11px] text-[var(--aurora-muted)]">
                                  {t('settingsModules.config.pixSubsidy')}
                                </Label>
                                <Input
                                  type="number"
                                  step="0.01"
                                  placeholder="0"
                                  className={cn(AURORA_INPUT_CLASS, 'w-full px-2.5')}
                                  value={rule.pixSubsidyPercent}
                                  onChange={(e) =>
                                    updateMarketplaceRule(selectedChannel, rule.id, 'pixSubsidyPercent', e.target.value)
                                  }
                                />
                              </div>
                              <div className="space-y-1">
                                <Label className="text-[11px] text-[var(--aurora-muted)]">
                                  Subsídio ERP (%)
                                </Label>
                                <Input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  placeholder="Padrão canal"
                                  className={cn(AURORA_INPUT_CLASS, 'w-full px-2.5')}
                                  value={rule.erpSubsidyPercent ?? ''}
                                  onChange={(e) =>
                                    updateMarketplaceRule(
                                      selectedChannel,
                                      rule.id,
                                      'erpSubsidyPercent',
                                      e.target.value
                                    )
                                  }
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <p className="text-[11px] text-[var(--aurora-muted)]">
                      {t('settingsModules.config.fallbackDesc')}
                    </p>
                  </>
                )}

                {selectedChannel === 'ML' && (() => {
                  const freightRules = getFreightRules(selectedChannel)
                  const isFreightExpanded = expandedFreightMarketplaces[selectedChannel] ?? false
                  return (
                    <div className="overflow-hidden rounded-[12px] border border-[var(--aurora-line)] bg-[var(--aurora-panel)]">
                      <div
                        role="button"
                        tabIndex={0}
                        aria-expanded={isFreightExpanded}
                        onClick={() =>
                          setExpandedFreightMarketplaces((prev) => ({
                            ...prev,
                            [selectedChannel]: !prev[selectedChannel],
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            setExpandedFreightMarketplaces((prev) => ({
                              ...prev,
                              [selectedChannel]: !prev[selectedChannel],
                            }))
                          }
                        }}
                        className={cn(
                          'flex cursor-pointer flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-left hover:bg-[var(--aurora-hover)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--aurora-purple)]',
                          mobile.disclosureRow,
                          mobile.interactive
                        )}
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-[12.5px] font-semibold text-[var(--aurora-ink)]">
                              Tabela de Frete por Peso (R$) — Faixas a partir de R$ 79
                            </span>
                            <span className="rounded-[6px] bg-[var(--aurora-neutral)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--aurora-muted)]">
                              {freightRules.weightRows.length}×{freightRules.priceTiers.length}
                            </span>
                          </div>
                          <p className="text-[11px] text-[var(--aurora-muted)]">
                            Produtos abaixo de R$ 79 têm frete R$ 0,00. Itens sem peso cadastrado usam o Frete (%) padrão.
                          </p>
                        </div>
                        <div
                          className="flex items-center gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Button
                            type="button"
                            size="sm"
                            variant="unstyled"
                            className={cn(
                              'h-7 gap-1 rounded-[8px] px-2 text-[11px] text-[var(--aurora-deep)] hover:bg-[var(--aurora-tint)]',
                              mobile.actionButton,
                              mobile.interactive
                            )}
                            onClick={resetDefaultMlFreightRules}
                          >
                            <RotateCcw className="h-3 w-3" />
                            Restaurar padrão
                          </Button>
                          <ChevronDown
                            onClick={() =>
                              setExpandedFreightMarketplaces((prev) => ({
                                ...prev,
                                [selectedChannel]: !prev[selectedChannel],
                              }))
                            }
                            className={cn(
                              'h-4 w-4 cursor-pointer text-[var(--aurora-muted)]',
                              mobile.chevron,
                              isFreightExpanded && 'rotate-180'
                            )}
                          />
                        </div>
                      </div>

                      {isFreightExpanded && (
                        <div className={cn('overflow-x-auto border-t border-[var(--aurora-line)] bg-[var(--aurora-canvas)] p-3', mobile.dataTableScroll, mobile.panelReveal)}>
                          <p className={mobile.scrollHint}>Deslize para ver a tabela</p>
                          <table className={cn('w-full border-collapse text-xs', mobile.freightTable)}>
                            <thead>
                              <tr className="border-b border-[var(--aurora-line)] text-[var(--aurora-muted)]">
                                <th className="whitespace-nowrap px-2 py-1.5 text-left font-medium">
                                  Peso ≥ (kg)
                                </th>
                                {freightRules.priceTiers.map((tier, tierIdx) => (
                                  <th
                                    key={tierIdx}
                                    className="whitespace-nowrap px-2 py-1.5 text-right font-mono font-medium"
                                  >
                                    {tier.label}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {freightRules.weightRows.map((row, rowIdx) => (
                                <tr
                                  key={row.minWeightKg}
                                  className="border-b border-[var(--aurora-line)] last:border-b-0"
                                >
                                  <td className="whitespace-nowrap px-2 py-1 font-mono font-medium tabular-nums text-[var(--aurora-ink)]">
                                    {row.minWeightKg} kg
                                  </td>
                                  {freightRules.priceTiers.map((_tier, tierIdx) => (
                                    <td key={tierIdx} className="px-1.5 py-1">
                                      <Input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        className={cn(AURORA_INPUT_CLASS, 'ml-auto h-7 w-24 px-2 text-right')}
                                        value={row.values[tierIdx] ?? 0}
                                        onChange={(e) =>
                                          updateFreightCell(selectedChannel, rowIdx, tierIdx, e.target.value)
                                        }
                                      />
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )
                })()}
              </div>
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[11px] text-[var(--aurora-muted)]">
              {hasSelectedChannelChanges
                ? `${dirtyChannelKeys.length} alteração(ões) não salva(s) em ${selectedChannelMeta.label}`
                : 'Taxas sincronizadas com o servidor'}
            </p>
            <Button
              type="button"
              size="sm"
              onClick={() => handleSaveMarketplace(selectedChannel)}
              disabled={!hasSelectedChannelChanges || updateConfigsBatch.isPending}
              className={cn(
                'h-9 gap-1.5 rounded-[10px] bg-[var(--aurora-purple)] px-3.5 text-[12.5px] font-semibold text-white shadow-none hover:brightness-105 disabled:opacity-50 dark:text-[#221a3a]',
                mobile.actionButton,
                mobile.fullWidth,
                mobile.lift
              )}
            >
              {updateConfigsBatch.isPending ? (
                <Spinner size="sm" variant="current" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Salvar alterações
            </Button>
          </div>
        </section>

        <section className={cn('min-w-0', mobile.sectionEnter)} style={{ animationDelay: '90ms' }}>
          <h2 className="mb-4 text-[15px] font-semibold tracking-[-0.02em] text-[var(--aurora-ink)]">
            Composição da venda
          </h2>
          <div className={cn('rounded-[14px] border border-[var(--aurora-line)] bg-[var(--aurora-panel)] p-5', mobile.compositionCard)}>
            <div className="mb-5 flex items-center gap-3">
              <ChannelLogo channel={selectedChannelMeta} size="lg" />
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[var(--aurora-muted)]">Venda de exemplo</p>
                <p className="text-[24px] font-bold leading-tight tracking-[-0.04em] tabular-nums text-[var(--aurora-ink)]">
                  {formatBrl(composition.activePrice)}
                </p>
              </div>
              <span className="ml-auto inline-flex shrink-0 items-center rounded-full bg-[var(--aurora-tint)] px-2.5 py-1 text-[11px] font-medium text-[var(--aurora-deep)]">
                1 unidade
              </span>
            </div>

            <div
              className="mb-5 flex h-[15px] overflow-hidden rounded-[4px] bg-[var(--aurora-neutral)]"
              role="img"
              aria-label="Distribuição proporcional dos custos e do resultado na venda de exemplo"
            >
              {compositionLines.map((line) => (
                <span
                  key={line.label}
                  className={cn('block h-full', mobile.compositionSegment)}
                  style={{
                    width: `${(Math.max(0, line.value) * 100) / compositionBasis}%`,
                    backgroundColor: line.color,
                  }}
                />
              ))}
              <span
                className={cn('block h-full', mobile.compositionSegment)}
                style={{
                  width: `${(Math.max(0, resultValue) * 100) / compositionBasis}%`,
                  backgroundColor: 'var(--aurora-green)',
                }}
              />
            </div>

            <div className="space-y-3">
              {compositionLines.map((line) => (
                <div key={line.label} className="flex items-center justify-between gap-3 text-[13px]">
                  <span className="flex min-w-0 items-center gap-2 text-[var(--aurora-muted)]">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: line.color }}
                    />
                    <span className="truncate">{line.label}</span>
                  </span>
                  <span className="font-medium tabular-nums text-[var(--aurora-ink)]">
                    {formatBrl(line.value)}
                  </span>
                </div>
              ))}
              <div className="flex items-center justify-between gap-3 border-t border-[var(--aurora-line)] pt-3.5 text-[14px]">
                <span className="font-semibold text-[var(--aurora-ink)]">Resultado</span>
                <span
                  className={cn(
                    'font-bold tabular-nums',
                    resultIsPositive
                      ? 'text-[var(--aurora-green)]'
                      : 'text-[#c24e62] dark:text-[#ef8fa0]'
                  )}
                >
                  {formatBrl(resultValue)}
                </span>
              </div>
            </div>
          </div>
          <p className="mt-3 px-1 text-[11px] leading-relaxed text-[var(--aurora-muted)]">
            Simulação de 1 unidade com CMV de R$ 30,00, usando as taxas do canal e o imposto geral.
            As regras avançadas por faixa continuam salvas na API, mas não entram nesta prévia.
          </p>
        </section>
      </div>

      <section className={cn('border-t border-[var(--aurora-line)] pt-6', mobile.sectionEnter)}>
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[var(--aurora-ink)]">
              {t('settingsModules.config.globalConfigs')}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--aurora-muted)]">
              {t('settingsModules.config.globalConfigsDesc')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Label
              htmlFor="auto-calc"
              className="text-xs font-normal text-[var(--aurora-muted)]"
            >
              {t('settingsModules.config.autoCalc')}
            </Label>
            <Switch
              id="auto-calc"
              checked={isAutoCalculate}
              onCheckedChange={handleAutoCalculateToggle}
            />
          </div>
        </div>

        {isAutoCalculate && (
          <div className={cn('mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--aurora-line)] bg-[var(--aurora-panel)] p-3.5', mobile.panelReveal)}>
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-[var(--aurora-ink)]">
                {t('settingsModules.config.weightedAvgActive')}
              </p>
              <p className="text-[11px] text-[var(--aurora-muted)]">
                {t('settingsModules.config.autoUpdateDesc')}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="unstyled"
              className={cn(
                'h-8 gap-1.5 rounded-[9px] border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] px-2.5 text-xs font-medium text-[var(--aurora-ink)] hover:bg-[var(--aurora-hover)]',
                mobile.actionButton,
                mobile.interactive
              )}
              onClick={handleRecalculate}
              disabled={isRecalculating}
            >
              {isRecalculating ? (
                <Spinner size="sm" variant="current" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              {t('settingsModules.config.recalculateNow')}
            </Button>
          </div>
        )}

        <div className="grid gap-x-8 md:grid-cols-2">
          {configKeys.map((item) => {
            const isAutoControlled =
              isAutoCalculate && (item.key === 'commission_percent' || item.key === 'freight_percent')
            const isCurrency = item.unit === 'currency'
            return (
              <div
                key={item.key}
                className={cn('flex items-center justify-between gap-3 border-b border-[var(--aurora-line)] py-2.5', mobile.configValueRow)}
              >
                <div className="min-w-0">
                  <Label
                    htmlFor={item.key}
                    className={cn(
                      'text-[13px] font-medium',
                      isAutoControlled
                        ? 'text-[var(--aurora-muted)]'
                        : 'text-[var(--aurora-ink)]'
                    )}
                  >
                    {item.label}
                  </Label>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[var(--aurora-muted)]">
                    <Info className="h-3 w-3 shrink-0" />
                    {isAutoControlled
                      ? t('settingsModules.config.autoManaged')
                      : getConfigDescription(item.key)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <div className="relative w-[116px]">
                    {isCurrency && (
                      <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-xs text-[var(--aurora-muted)]">
                        R$
                      </span>
                    )}
                    <Input
                      id={item.key}
                      type="number"
                      step="0.01"
                      placeholder={item.placeholder}
                      className={cn(
                        AURORA_INPUT_CLASS,
                        'w-full text-right',
                        isCurrency ? 'pl-8 pr-2.5' : 'pl-2.5 pr-7'
                      )}
                      value={localConfigs[item.key] || ''}
                      onChange={(e) => handleChange(item.key, e.target.value)}
                      disabled={isAutoControlled}
                    />
                    {!isCurrency && (
                      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-xs text-[var(--aurora-muted)]">
                        %
                      </span>
                    )}
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Salvar ${item.label}`}
                    className={cn(
                      'h-8 w-8 rounded-[9px] border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-[var(--aurora-muted)] hover:bg-[var(--aurora-hover)] hover:text-[var(--aurora-deep)]',
                      mobile.iconButton,
                      mobile.interactive
                    )}
                    onClick={() => handleSave(item.key)}
                    disabled={updateConfig.isPending || isAutoControlled}
                  >
                    <Save className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      <Card className={cn('rounded-[14px] border border-[var(--aurora-line)] bg-[var(--aurora-panel)] shadow-none', mobile.sectionEnter)}>
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Scale className="h-4 w-4 text-primary" />
                <span>Pesos e Cubagem por Produto (Frete ML)</span>
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground mt-0.5">
                Peso físico (kg) e dimensões da embalagem (C × L × A cm). Acima de 5 kg cúbicos (C×L×A/6000), o ML considera o maior entre físico e cúbico.
              </CardDescription>
            </div>
            <div className={cn('flex flex-wrap items-center gap-2', mobile.weightActions)}>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className={cn('h-8 gap-1.5 text-xs', mobile.actionButton, mobile.interactive)}
                onClick={handleSyncWeightsFromErp}
                disabled={syncWeightsFromErp.isPending}
              >
                {syncWeightsFromErp.isPending ? (
                  <Spinner size="sm" variant="current" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                Sincronizar do ERP
              </Button>
              <Button
                type="button"
                size="sm"
                className={cn('h-8 gap-1.5 text-xs', mobile.actionButton, mobile.lift)}
                onClick={handleSaveWeights}
                disabled={dirtySkus.size === 0 || bulkUpdateWeights.isPending}
              >
                {bulkUpdateWeights.isPending ? (
                  <Spinner size="sm" variant="current" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                Salvar Pesos {dirtySkus.size > 0 ? `(${dirtySkus.size})` : ''}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-0 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className={cn('relative flex-1 max-w-sm', mobile.weightSearch)}>
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                type="text"
                value={weightSearch}
                onChange={(e) => setWeightSearch(e.target.value)}
                placeholder="Buscar por SKU ou nome do produto..."
                className={cn('h-8 pl-8 text-xs', mobile.field)}
              />
            </div>
            <div className={cn('flex items-center gap-3', mobile.weightFilters)}>
              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
                <Switch
                  checked={onlyMissingWeights}
                  onCheckedChange={setOnlyMissingWeights}
                />
                <span>Somente sem peso ({missingWeightCount})</span>
              </label>
              <Badge variant="zinc" size="xs" className="font-mono tabular-nums">
                {filteredWeightProducts.length} SKU(s)
              </Badge>
            </div>
          </div>

          {catalogLoading ? (
            <div className="flex items-center justify-center py-8 text-xs text-muted-foreground gap-2">
              <Spinner size="sm" /> Carregando catálogo...
            </div>
          ) : (
            <>
              <p className={mobile.scrollHint}>Deslize para ver todas as colunas</p>
              <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
                <div className={cn('max-h-[420px] overflow-auto', mobile.dataTableScroll)}>
                  <table className={cn('w-full text-xs border-collapse', mobile.dataTable)}>
                  <thead className="sticky top-0 z-10 bg-zinc-50 dark:bg-zinc-900 border-b border-zinc-200/80 dark:border-zinc-800/80 text-muted-foreground">
                    <tr>
                      <th className="py-2 px-3 text-left font-medium">SKU</th>
                      <th className="py-2 px-3 text-left font-medium">Produto</th>
                      <th className="py-2 px-2 text-right font-medium whitespace-nowrap">Peso Físico (kg)</th>
                      <th className="py-2 px-2 text-right font-medium whitespace-nowrap">Comp. (cm)</th>
                      <th className="py-2 px-2 text-right font-medium whitespace-nowrap">Larg. (cm)</th>
                      <th className="py-2 px-2 text-right font-medium whitespace-nowrap">Alt. (cm)</th>
                      <th className="py-2 px-3 text-right font-medium whitespace-nowrap">Peso ML Efetivo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredWeightProducts.map((item) => {
                      const sku = item.product_sku.trim()
                      const draft = weightDrafts[sku] || {
                        weight_kg: formatWeightInput(item.weight_kg),
                        length_cm: formatWeightInput(item.length_cm),
                        width_cm: formatWeightInput(item.width_cm),
                        height_cm: formatWeightInput(item.height_cm),
                      }
                      const phys = parsePositiveDraft(draft.weight_kg)
                      const l = parsePositiveDraft(draft.length_cm)
                      const w = parsePositiveDraft(draft.width_cm)
                      const h = parsePositiveDraft(draft.height_cm)
                      const effective = resolveBilledWeightKg(phys, l, w, h)
                      const cubic = l && w && h ? (l * w * h) / 6000 : 0
                      const isCubed = cubic >= 5 && (phys === null || cubic > phys)
                      const isDirty = dirtySkus.has(sku)

                      return (
                        <tr
                          key={sku}
                          className={cn(
                            'border-b border-zinc-100 transition-colors duration-200 dark:border-zinc-800/60 last:border-b-0 hover:bg-zinc-50/60 dark:hover:bg-zinc-900/30',
                            isDirty && 'bg-indigo-50/40 dark:bg-indigo-950/20'
                          )}
                        >
                          <td className="py-1.5 px-3 font-mono text-[11px] font-medium text-foreground whitespace-nowrap">
                            {sku}
                          </td>
                          <td
                            className="py-1.5 px-3 max-w-[260px] truncate text-foreground"
                            title={item.display_name || item.erp_name}
                          >
                            <div className="flex items-center gap-1.5 truncate">
                              <Package className="h-3 w-3 text-muted-foreground shrink-0" />
                              <span className="truncate">{item.display_name || item.erp_name}</span>
                            </div>
                          </td>
                          <td className="py-1 px-2">
                            <Input
                              type="number"
                              step="0.001"
                              min="0"
                              placeholder="0.000"
                              className={cn('h-7 w-22 ml-auto text-right text-xs font-mono tabular-nums', mobile.field)}
                              value={draft.weight_kg}
                              onChange={(e) => handleWeightFieldChange(sku, 'weight_kg', e.target.value)}
                            />
                          </td>
                          <td className="py-1 px-2">
                            <Input
                              type="number"
                              step="0.1"
                              min="0"
                              placeholder="0"
                              className={cn('h-7 w-18 ml-auto text-right text-xs font-mono tabular-nums', mobile.field)}
                              value={draft.length_cm}
                              onChange={(e) => handleWeightFieldChange(sku, 'length_cm', e.target.value)}
                            />
                          </td>
                          <td className="py-1 px-2">
                            <Input
                              type="number"
                              step="0.1"
                              min="0"
                              placeholder="0"
                              className={cn('h-7 w-18 ml-auto text-right text-xs font-mono tabular-nums', mobile.field)}
                              value={draft.width_cm}
                              onChange={(e) => handleWeightFieldChange(sku, 'width_cm', e.target.value)}
                            />
                          </td>
                          <td className="py-1 px-2">
                            <Input
                              type="number"
                              step="0.1"
                              min="0"
                              placeholder="0"
                              className={cn('h-7 w-18 ml-auto text-right text-xs font-mono tabular-nums', mobile.field)}
                              value={draft.height_cm}
                              onChange={(e) => handleWeightFieldChange(sku, 'height_cm', e.target.value)}
                            />
                          </td>
                          <td className="py-1.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            {effective ? (
                              <span className="inline-flex items-center gap-1.5">
                                {isCubed && (
                                  <Badge variant="amber" size="xs">Cubagem</Badge>
                                )}
                                <span className="font-semibold text-foreground">
                                  {effective.toFixed(2)} kg
                                </span>
                              </span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                    {filteredWeightProducts.length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-6 text-center text-xs text-muted-foreground">
                          Nenhum produto encontrado com esse filtro.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

    </div>
  )
}
