'use client'
import { useTranslation } from '@/hooks/use-translation';

import { useState, useEffect } from 'react'
import { Save, Info, ChevronDown, Plus, Trash2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { useAppConfigs, useUpdateConfig, useUpdateConfigsBatch } from '@/hooks/use-app-config'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import api from '@/services/api'
import { cn } from '@/lib/utils'
import {
  MarketplaceCommissionRule,
  parseMarketplaceCommissionRules,
  serializeMarketplaceCommissionRules,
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
  marketplace_TIKTOK_freight: "6",
  marketplace_TIKTOK_commission_rules: JSON.stringify([
    {
      id: "tiktok-up-to-50",
      minPrice: null,
      maxPrice: 50,
      percent: 10,
      fixedFee: 10,
      pixSubsidyPercent: 0,
    },
    {
      id: "tiktok-over-50",
      minPrice: 50.01,
      maxPrice: null,
      percent: 6,
      fixedFee: 6,
      pixSubsidyPercent: 0,
    },
  ]),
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
  const [isRecalculating, setIsRecalculating] = useState(false)

  const targetMarketplaces = ["SHOPEE", "MAGALU", "ML", "AMAZON", "SITE", "TIKTOK"]

  useEffect(() => {
    if (configs) {
      const configMap: Record<string, string> = {}
      configs.forEach(c => {
        configMap[c.key] = c.value
      })
      Object.entries(TIKTOK_DEFAULT_CONFIG).forEach(([key, value]) => {
        if (configMap[key] === undefined) configMap[key] = value
      })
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
    const erpSubsidyKey = `marketplace_${marketplace}_erp_subsidy`
    const rulesKey = `marketplace_${marketplace}_commission_rules`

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
      case 'tax_percent': return 'Percentual de impostos sobre venda (ex: 10 para 10%)'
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

  const updateMarketplaceRule = (
    marketplace: string,
    ruleId: string,
    field: keyof MarketplaceCommissionRule,
    value: string
  ) => {
    const nextRules = getMarketplaceRules(marketplace).map((rule) => {
      if (rule.id !== ruleId) return rule
      if (field === 'id') return rule

      if (field === 'minPrice' || field === 'maxPrice') {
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
    { key: 'tax_percent', label: 'Imposto Global (%)', unit: 'percent', placeholder: '10.0' },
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

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                            Regras por faixa com percentual, valor fixo e subsídio Pix.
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

                              <div className="grid gap-3 md:grid-cols-3">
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
              </div>
            )
          })}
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
