'use client'
import { useTranslation } from '@/hooks/use-translation';

import { useState, useEffect, useMemo } from 'react'
import { Save, Info, ChevronDown, Plus, Trash2, RefreshCw, Scale, Package, Search, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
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
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import api from '@/services/api'
import { cn } from '@/lib/utils'
import {
  DEFAULT_MARKETPLACE_DIFAL,
  DEFAULT_ML_FREIGHT_RULES,
  DEFAULT_STATE_PE_DIFAL,
  DEFAULT_TAX_PERCENT,
  MarketplaceCommissionRule,
  MarketplaceFreightRules,
  parseMarketplaceCommissionRules,
  parseMarketplaceFreightRules,
  resolveBilledWeightKg,
  serializeMarketplaceCommissionRules,
  serializeMarketplaceFreightRules,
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

export function ConfigSettings() {
  const { t } = useTranslation()
  const { data: configs, isLoading } = useAppConfigs()

  const updateConfig = useUpdateConfig()
  const updateConfigsBatch = useUpdateConfigsBatch()
  const queryClient = useQueryClient()

  const [localConfigs, setLocalConfigs] = useState<Record<string, string>>({})
  const [expandedAdvancedMarketplaces, setExpandedAdvancedMarketplaces] = useState<Record<string, boolean>>({
    SHOPEE: true,
    TIKTOK: true,
  })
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

  useEffect(() => {
    if (!catalogData.length) return
    setWeightDrafts((prev) => {
      const next = { ...prev }
      catalogData.forEach((item) => {
        const sku = item.product_sku?.trim()
        if (!sku || dirtySkus.has(sku)) return
        next[sku] = {
          weight_kg: formatWeightInput(item.weight_kg),
          length_cm: formatWeightInput(item.length_cm),
          width_cm: formatWeightInput(item.width_cm),
          height_cm: formatWeightInput(item.height_cm),
        }
      })
      return next
    })
  }, [catalogData, dirtySkus])

  const targetMarketplaces = ["SHOPEE", "MAGALU", "ML", "AMAZON", "SITE", "TIKTOK"]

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
    }
  }, [configs])

  const handleChange = (key: string, value: string) => {
    setLocalConfigs(prev => ({ ...prev, [key]: value }))
  }

  const handleSave = async (key: string) => {
    try {
      await updateConfig.mutateAsync({
        key,
        value: localConfigs[key] || "0",
        description: getConfigDescription(key)
      })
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

    const batch = []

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
      toast.success(t('settingsModules.config.successMkt', { marketplace }) as string)
    } catch {
      toast.error(t('settingsModules.config.errorMkt', { marketplace }) as string)
    }
  }

  const handleAutoCalculateToggle = async (checked: boolean) => {
    const val = checked ? "true" : "false"
    handleChange("auto_calculate_global_rates", val)
    try {
      await updateConfig.mutateAsync({
        key: "auto_calculate_global_rates",
        value: val,
        description: "Habilita recálculo automático de comissão e frete"
      })
      toast.success(`Recálculo automático ${checked ? 'ativado' : 'desativado'}`)
    } catch {
      toast.error("Erro ao alterar configuração")
    }
  }

  const handleRecalculate = async () => {
    try {
      setIsRecalculating(true)
      await api.post('/config/recalculate-taxes')
      toast.success(t('settingsModules.config.recalcSuccess') as string)
      queryClient.invalidateQueries({ queryKey: ['app-configs'] })
    } catch (error) {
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

  const toggleAdvancedMarketplace = (marketplace: string) => {
    setExpandedAdvancedMarketplaces((prev) => ({
      ...prev,
      [marketplace]: !prev[marketplace],
    }))
  }

  const addMarketplaceRule = (marketplace: string) => {
    const nextRules = [...getMarketplaceRules(marketplace), createEmptyCommissionRule()]
    updateMarketplaceRules(marketplace, nextRules)
    setExpandedAdvancedMarketplaces((prev) => ({ ...prev, [marketplace]: true }))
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
    toast.success('Tabela padrão ML restaurada. Clique em Salvar ML para gravar.')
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
    setDirtySkus((prev) => {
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
      setDirtySkus(new Set())
      toast.success(`${res.updated} produto(s) atualizado(s) com sucesso`)
    } catch {
      toast.error('Erro ao salvar pesos e medidas dos produtos')
    }
  }

  const handleSyncWeightsFromErp = async () => {
    try {
      const res = await syncWeightsFromErp.mutateAsync(false)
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

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-semibold text-foreground">{t('settingsModules.config.globalConfigs')}</CardTitle>
            <div className="flex items-center gap-2">
              <Label htmlFor="auto-calc" className="text-xs text-muted-foreground font-normal">{t('settingsModules.config.autoCalc')}</Label>
              <Switch 
                id="auto-calc"
                checked={isAutoCalculate} 
                onCheckedChange={handleAutoCalculateToggle} 
              />
            </div>
          </div>
          <CardDescription className="text-xs text-muted-foreground mt-0.5">
            {t('settingsModules.config.globalConfigsDesc')}
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-0 space-y-4">
          {isAutoCalculate && (
            <div className="flex items-center justify-between p-3 rounded-lg bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-foreground">{t('settingsModules.config.weightedAvgActive')}</p>
                <p className="text-[11px] text-muted-foreground">{t('settingsModules.config.autoUpdateDesc')}</p>
              </div>
              <Button 
                size="sm" 
                variant="outline" 
                className="h-8 text-xs gap-1.5"
                onClick={handleRecalculate}
                disabled={isRecalculating}
              >
                {isRecalculating ? <Spinner size="sm" variant="current" /> : <RefreshCw className="h-3.5 w-3.5" />}
                {t('settingsModules.config.recalculateNow')}
              </Button>
            </div>
          )}
          {configKeys.map((item) => {
            const isAutoControlled = isAutoCalculate && (item.key === 'commission_percent' || item.key === 'freight_percent')
            const isCurrency = item.unit === 'currency'
            return (
              <div key={item.key} className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor={item.key} className={cn("text-xs font-medium", isAutoControlled ? "text-muted-foreground" : "text-foreground")}>{item.label}</Label>
                  <div className="flex items-center gap-2">
                    <div className="relative">
                      {isCurrency && (
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground pointer-events-none">
                          R$
                        </span>
                      )}
                      <Input
                        id={item.key}
                        type="number"
                        step="0.01"
                        placeholder={item.placeholder}
                        className={cn(
                          "w-28 h-8 text-right font-mono text-xs tabular-nums",
                          isCurrency ? "pl-8" : "pr-6"
                        )}
                        value={localConfigs[item.key] || ''}
                        onChange={(e) => handleChange(item.key, e.target.value)}
                        disabled={isAutoControlled}
                      />
                      {!isCurrency && (
                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground pointer-events-none">
                          %
                        </span>
                      )}
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 w-8 p-0"
                      onClick={() => handleSave(item.key)}
                      disabled={updateConfig.isPending || isAutoControlled}
                    >
                      <Save className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
                <p className="text-[10px] text-muted-foreground flex items-center gap-1">
                  <Info className="h-3 w-3 shrink-0" />
                  {isAutoControlled ? t('settingsModules.config.autoManaged') : getConfigDescription(item.key)}
                </p>
              </div>
            )
          })}
        </CardContent>
      </Card>

      <Card className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
        <CardHeader className="pb-4">
          <CardTitle className="text-sm font-semibold text-foreground">{t('settingsModules.config.marketplaceRates')}</CardTitle>
          <CardDescription className="text-xs text-muted-foreground mt-0.5">
            {t('settingsModules.config.marketplaceRatesDesc')}
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-0 space-y-4">
          {targetMarketplaces.map((mkt) => {
            const comKey = `marketplace_${mkt}_commission`
            const frKey = `marketplace_${mkt}_freight`
            const difalKey = `marketplace_${mkt}_difal`
            const erpSubKey = `marketplace_${mkt}_erp_subsidy`
            const rules = getMarketplaceRules(mkt)
            const hasAdvancedRules = mkt === 'SHOPEE' || mkt === 'TIKTOK'
            const isExpanded = expandedAdvancedMarketplaces[mkt] ?? false

            return (
              <div key={mkt} className="space-y-3 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground font-mono">{mkt}</span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs"
                    onClick={() => handleSaveMarketplace(mkt)}
                    disabled={updateConfigsBatch.isPending}
                  >
                    <Save className="mr-1.5 h-3.5 w-3.5" /> {t('settingsModules.config.saveMarketplace', { mkt })}
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">
                      {hasAdvancedRules ? t('settingsModules.config.baseCommission') : t('settingsModules.config.commission')}
                    </Label>
                    <div className="relative">
                      <Input
                        type="number"
                        step="0.01"
                        placeholder="18.0"
                        className="h-8 text-xs font-mono tabular-nums pr-6"
                        value={localConfigs[comKey] ?? ''}
                        onChange={(e) => handleChange(comKey, e.target.value)}
                      />
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground pointer-events-none">
                        %
                      </span>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">{t('settingsModules.config.freight')}</Label>
                    <div className="relative">
                      <Input
                        type="number"
                        step="0.01"
                        placeholder="8.0"
                        className="h-8 text-xs font-mono tabular-nums pr-6"
                        value={localConfigs[frKey] ?? ''}
                        onChange={(e) => handleChange(frKey, e.target.value)}
                      />
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground pointer-events-none">
                        %
                      </span>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">DIFAL Canal (%)</Label>
                    <div className="relative">
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        className="h-8 text-xs font-mono tabular-nums pr-6"
                        value={localConfigs[difalKey] ?? ''}
                        onChange={(e) => handleChange(difalKey, e.target.value)}
                      />
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground pointer-events-none">
                        %
                      </span>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">{t('settingsModules.config.erpSubsidy')}</Label>
                    <div className="relative">
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0"
                        className="h-8 text-xs font-mono tabular-nums pr-6"
                        value={localConfigs[erpSubKey] ?? ''}
                        onChange={(e) => handleChange(erpSubKey, e.target.value)}
                      />
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground pointer-events-none">
                        %
                      </span>
                    </div>
                  </div>
                </div>
                <p className="text-[10px] text-muted-foreground flex items-center gap-1">
                  <Info className="h-3 w-3 shrink-0" />
                  {t('settingsModules.config.erpSubsidyDesc')}
                </p>

                {hasAdvancedRules && (
                  <>
                    <div className="overflow-hidden rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316]">
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => toggleAdvancedMarketplace(mkt)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            toggleAdvancedMarketplace(mkt)
                          }
                        }}
                        className="flex w-full items-center justify-between px-3 py-2 text-left transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/40 cursor-pointer outline-none"
                      >
                        <div>
                          <p className="text-xs font-semibold text-foreground">{t('settingsModules.config.commissionsPlus')}</p>
                          <p className="text-[11px] text-muted-foreground">
                            Regras por faixa com percentual, valor fixo, taxa extra/Pix e subsídio ERP.
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs"
                            onClick={(e) => {
                              e.stopPropagation()
                              addMarketplaceRule(mkt)
                            }}
                          >
                            <Plus className="mr-1 h-3.5 w-3.5" />
                            Adicionar
                          </Button>
                          <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", isExpanded && "rotate-180")} />
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="space-y-3 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] p-3">
                          {rules.length === 0 && (
                            <div className="rounded-md border border-dashed border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] px-3 py-4 text-xs text-muted-foreground text-center">
                              {t('settingsModules.config.noRules')}
                            </div>
                          )}

                          {rules.map((rule, index) => (
                            <div key={rule.id} className="space-y-3 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-3">
                              <div className="flex items-center justify-between">
                                <p className="text-xs font-medium text-muted-foreground font-mono tabular-nums">
                                  {t('settingsModules.config.rule', { index: index + 1 })}
                                </p>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="h-8 w-8 p-0 text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400"
                                  onClick={() => removeMarketplaceRule(mkt, rule.id)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>

                              <div className="grid gap-3 md:grid-cols-2">
                                <div className="space-y-1">
                                  <Label className="text-[11px] text-muted-foreground">{t('settingsModules.config.minPrice')}</Label>
                                  <Input
                                    type="number"
                                    step="0.01"
                                    placeholder="80"
                                    className="h-8 text-xs font-mono tabular-nums"
                                    value={rule.minPrice ?? ''}
                                    onChange={(e) => updateMarketplaceRule(mkt, rule.id, 'minPrice', e.target.value)}
                                  />
                                </div>
                                <div className="space-y-1">
                                  <Label className="text-[11px] text-muted-foreground">{t('settingsModules.config.maxPrice')}</Label>
                                  <Input
                                    type="number"
                                    step="0.01"
                                    placeholder="99.99"
                                    className="h-8 text-xs font-mono tabular-nums"
                                    value={rule.maxPrice ?? ''}
                                    onChange={(e) => updateMarketplaceRule(mkt, rule.id, 'maxPrice', e.target.value)}
                                  />
                                </div>
                              </div>

                              <div className="grid gap-3 md:grid-cols-4">
                                <div className="space-y-1">
                                  <Label className="text-[11px] text-muted-foreground">{t('settingsModules.config.commission')} (%)</Label>
                                  <Input
                                    type="number"
                                    step="0.01"
                                    placeholder="14"
                                    className="h-8 text-xs font-mono tabular-nums"
                                    value={rule.percent}
                                    onChange={(e) => updateMarketplaceRule(mkt, rule.id, 'percent', e.target.value)}
                                  />
                                </div>
                                <div className="space-y-1">
                                  <Label className="text-[11px] text-muted-foreground">{t('settingsModules.config.fixedValue')} (R$)</Label>
                                  <Input
                                    type="number"
                                    step="0.01"
                                    placeholder="16"
                                    className="h-8 text-xs font-mono tabular-nums"
                                    value={rule.fixedFee}
                                    onChange={(e) => updateMarketplaceRule(mkt, rule.id, 'fixedFee', e.target.value)}
                                  />
                                </div>
                                <div className="space-y-1">
                                  <Label className="text-[11px] text-muted-foreground">{t('settingsModules.config.pixSubsidy')}</Label>
                                  <Input
                                    type="number"
                                    step="0.01"
                                    placeholder="0"
                                    className="h-8 text-xs font-mono tabular-nums"
                                    value={rule.pixSubsidyPercent}
                                    onChange={(e) => updateMarketplaceRule(mkt, rule.id, 'pixSubsidyPercent', e.target.value)}
                                  />
                                </div>
                                <div className="space-y-1">
                                  <Label className="text-[11px] text-muted-foreground">Subsídio ERP (%)</Label>
                                  <Input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    placeholder="Padrão canal"
                                    className="h-8 text-xs font-mono tabular-nums"
                                    value={rule.erpSubsidyPercent ?? ''}
                                    onChange={(e) => updateMarketplaceRule(mkt, rule.id, 'erpSubsidyPercent', e.target.value)}
                                  />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <p className="text-[11px] text-muted-foreground">
                      {t('settingsModules.config.fallbackDesc')}
                    </p>
                  </>
                )}

                {mkt === 'ML' && (() => {
                  const freightRules = getFreightRules(mkt)
                  const isFreightExpanded = expandedFreightMarketplaces[mkt] ?? false
                  return (
                    <>
                      <div className="overflow-hidden rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316]">
                        <div
                          role="button"
                          tabIndex={0}
                          aria-expanded={isFreightExpanded}
                          onClick={() =>
                            setExpandedFreightMarketplaces((prev) => ({
                              ...prev,
                              [mkt]: !prev[mkt],
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              setExpandedFreightMarketplaces((prev) => ({
                                ...prev,
                                [mkt]: !prev[mkt],
                              }))
                            }
                          }}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/40 cursor-pointer"
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-foreground">
                                Tabela de Frete por Peso (R$) — Faixas a partir de R$ 79
                              </span>
                              <span className="rounded bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
                                {freightRules.weightRows.length}×{freightRules.priceTiers.length}
                              </span>
                            </div>
                            <p className="text-[11px] text-muted-foreground">
                              Produtos abaixo de R$ 79 têm frete R$ 0,00. Itens sem peso cadastrado usam o Frete (%) padrão.
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 text-[11px] px-2"
                              onClick={resetDefaultMlFreightRules}
                            >
                              <RotateCcw className="h-3 w-3 mr-1" /> Restaurar padrão
                            </Button>
                            <ChevronDown
                              onClick={() =>
                                setExpandedFreightMarketplaces((prev) => ({
                                  ...prev,
                                  [mkt]: !prev[mkt],
                                }))
                              }
                              className={cn(
                                'h-4 w-4 text-muted-foreground transition-transform cursor-pointer',
                                isFreightExpanded && 'rotate-180'
                              )}
                            />
                          </div>
                        </div>

                        {isFreightExpanded && (
                          <div className="border-t border-zinc-200/80 dark:border-zinc-800/80 p-3 overflow-x-auto">
                            <table className="w-full text-xs border-collapse">
                              <thead>
                                <tr className="border-b border-zinc-200/80 dark:border-zinc-800/80 text-muted-foreground">
                                  <th className="py-1.5 px-2 text-left font-medium whitespace-nowrap">
                                    Peso ≥ (kg)
                                  </th>
                                  {freightRules.priceTiers.map((tier, tierIdx) => (
                                    <th
                                      key={tierIdx}
                                      className="py-1.5 px-2 text-right font-mono font-medium whitespace-nowrap"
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
                                    className="border-b border-zinc-100 dark:border-zinc-800/60 last:border-b-0"
                                  >
                                    <td className="py-1 px-2 font-mono tabular-nums font-medium text-foreground whitespace-nowrap">
                                      {row.minWeightKg} kg
                                    </td>
                                    {freightRules.priceTiers.map((_tier, tierIdx) => (
                                      <td key={tierIdx} className="py-1 px-1.5">
                                        <Input
                                          type="number"
                                          step="0.01"
                                          min="0"
                                          className="h-7 w-24 ml-auto text-right text-xs font-mono tabular-nums"
                                          value={row.values[tierIdx] ?? 0}
                                          onChange={(e) =>
                                            updateFreightCell(mkt, rowIdx, tierIdx, e.target.value)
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
                    </>
                  )
                })()}
              </div>
            )
          })}
        </CardContent>
      </Card>

      <Card className="md:col-span-2 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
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
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 gap-1.5 text-xs"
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
                className="h-8 gap-1.5 text-xs"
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
            <div className="relative flex-1 max-w-sm">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                type="text"
                value={weightSearch}
                onChange={(e) => setWeightSearch(e.target.value)}
                placeholder="Buscar por SKU ou nome do produto..."
                className="h-8 pl-8 text-xs"
              />
            </div>
            <div className="flex items-center gap-3">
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
            <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
              <div className="max-h-[420px] overflow-auto">
                <table className="w-full text-xs border-collapse">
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
                            'border-b border-zinc-100 dark:border-zinc-800/60 last:border-b-0 hover:bg-zinc-50/60 dark:hover:bg-zinc-900/30',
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
                              className="h-7 w-22 ml-auto text-right text-xs font-mono tabular-nums"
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
                              className="h-7 w-18 ml-auto text-right text-xs font-mono tabular-nums"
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
                              className="h-7 w-18 ml-auto text-right text-xs font-mono tabular-nums"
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
                              className="h-7 w-18 ml-auto text-right text-xs font-mono tabular-nums"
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
          )}
        </CardContent>
      </Card>

      <Card className="md:col-span-2 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm font-semibold text-foreground">
                Templates de WhatsApp (Lançamentos)
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground mt-0.5">
                {t('settingsModules.config.whatsappDesc')}
              </CardDescription>
            </div>
            <Button
              size="sm"
              className="h-8 gap-1.5"
              onClick={() => {
                handleSave('whatsapp_posting_template_transferencia');
                handleSave('whatsapp_posting_template_pix');
                handleSave('whatsapp_posting_template_boleto');
              }}
              disabled={updateConfig.isPending}
            >
              {updateConfig.isPending ? <Spinner size="sm" variant="current" /> : <Save className="h-3.5 w-3.5" />}
              Salvar Modelos
            </Button>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="space-y-4">
            <Tabs defaultValue="transferencia" className="w-full">
              <TabsList className="grid w-full grid-cols-3 h-8">
                <TabsTrigger value="transferencia" className="text-xs">Transferência</TabsTrigger>
                <TabsTrigger value="pix" className="text-xs">PIX</TabsTrigger>
                <TabsTrigger value="boleto" className="text-xs">Boleto</TabsTrigger>
              </TabsList>
              
              <TabsContent value="transferencia" className="mt-3">
                <Textarea
                  className="font-mono text-xs min-h-[140px]"
                  placeholder={`*{{title}}*\n\nValor de *{{amount}}*\nVencimento em *{{due_date}}*\n\nFavorecido: {{beneficiary}}\nBanco: {{bank}}\nAgência: {{agency}}\nConta: {{account}}\n\n~{{observation}}~`}
                  value={localConfigs['whatsapp_posting_template_transferencia'] ?? '*{{title}}*\n\nValor de *{{amount}}*\nVencimento em *{{due_date}}*\n\nFavorecido: {{beneficiary}}\nBanco: {{bank}}\nAgência: {{agency}}\nConta: {{account}}\n\n~{{observation}}~'}
                  onChange={(e) => handleChange('whatsapp_posting_template_transferencia', e.target.value)}
                />
              </TabsContent>
              
              <TabsContent value="pix" className="mt-3">
                <Textarea
                  className="font-mono text-xs min-h-[140px]"
                  placeholder={`*{{title}}*\n\nValor de *{{amount}}*\nVencimento em *{{due_date}}*\n\nFavorecido: {{beneficiary}}\nChave PIX: {{pix_key}}\n\n~{{observation}}~`}
                  value={localConfigs['whatsapp_posting_template_pix'] ?? '*{{title}}*\n\nValor de *{{amount}}*\nVencimento em *{{due_date}}*\n\nFavorecido: {{beneficiary}}\nChave PIX: {{pix_key}}\n\n~{{observation}}~'}
                  onChange={(e) => handleChange('whatsapp_posting_template_pix', e.target.value)}
                />
              </TabsContent>

              <TabsContent value="boleto" className="mt-3">
                <Textarea
                  className="font-mono text-xs min-h-[140px]"
                  placeholder={`*{{title}}*\nVencimento: *{{due_date}}*\n\n> {{observation}}\n\nValor: *{{amount}}*\n{{barcode}}`}
                  value={localConfigs['whatsapp_posting_template_boleto'] ?? '*{{title}}*\nVencimento: *{{due_date}}*\n\n> {{observation}}\n\nValor: *{{amount}}*\n{{barcode}}'}
                  onChange={(e) => handleChange('whatsapp_posting_template_boleto', e.target.value)}
                />
              </TabsContent>
            </Tabs>
            <div className="bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg p-3.5">
              <p className="text-xs font-semibold text-foreground mb-2">{t('settingsModules.config.dictionary')}</p>
              <ul className="text-[11px] text-muted-foreground space-y-1.5 list-none mb-2 grid grid-cols-1 md:grid-cols-2 gap-x-4">
                <li><code className="font-mono font-semibold text-foreground">{"{{title}}"}</code> - {t('settingsModules.config.dictTitle')}</li>
                <li><code className="font-mono font-semibold text-foreground">{"{{amount}}"}</code> - {t('settingsModules.config.dictAmount')}</li>
                <li><code className="font-mono font-semibold text-foreground">{"{{due_date}}"}</code> - {t('settingsModules.config.dictDueDate')}</li>
                <li><code className="font-mono font-semibold text-foreground">{"{{beneficiary}}"}</code> - {t('settingsModules.config.dictBeneficiary')}</li>
                <li><code className="font-mono font-semibold text-foreground">{"{{category}}"}</code> - {t('settingsModules.config.dictCategory')}</li>
                <li><code className="font-mono font-semibold text-foreground">{"{{barcode}}"}</code> - Código de Barras</li>
                <li><code className="font-mono font-semibold text-foreground">{"{{pix_key}}"}</code> - Chave PIX</li>
                <li><code className="font-mono font-semibold text-foreground">{"{{bank}}"}</code>, <code className="font-mono font-semibold text-foreground">{"{{agency}}"}</code>, <code className="font-mono font-semibold text-foreground">{"{{account}}"}</code> - Banco, Agência e Conta</li>
                <li><code className="font-mono font-semibold text-foreground">{"{{observation}}"}</code> - {t('settingsModules.config.dictObservation')}</li>
              </ul>
              <p className="text-[11px] text-muted-foreground border-t border-zinc-200/80 dark:border-zinc-800/80 pt-2">{t('settingsModules.config.dictTip')}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
