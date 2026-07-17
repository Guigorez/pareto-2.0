'use client'
import { useTranslation } from '@/hooks/use-translation';

import { useState, useEffect } from 'react'
import { Save, Loader2, Info, ChevronDown, Plus, Trash2, RefreshCw, Smartphone } from 'lucide-react'
import { Button } from '@/components/ui/button'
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

export function ConfigSettings() {
  const { t } = useTranslation()
  const { data: configs, isLoading } = useAppConfigs()

  const updateConfig = useUpdateConfig()
  const updateConfigsBatch = useUpdateConfigsBatch()
  const queryClient = useQueryClient()

  const [localConfigs, setLocalConfigs] = useState<Record<string, string>>({})
  const [expandedAdvancedMarketplaces, setExpandedAdvancedMarketplaces] = useState<Record<string, boolean>>({
    SHOPEE: true,
  })
  const [isRecalculating, setIsRecalculating] = useState(false)

  const targetMarketplaces = ["SHOPEE", "MAGALU", "ML", "AMAZON"]

  useEffect(() => {
    if (configs) {
      const configMap: Record<string, string> = {}
      configs.forEach(c => {
        configMap[c.key] = c.value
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
        <Loader2 className="h-8 w-8 animate-spin text-slate-400 dark:text-white/40" />
      </div>
    )
  }

  const configKeys = [
    { key: 'commission_percent', label: 'Comissão Global (%)' },
    { key: 'freight_percent', label: 'Frete Global (%)' },
    { key: 'logistics_fixed_per_order', label: 'Logística Fixo/Pedido (R$)' },
    { key: 'logistics_fixed_per_item', label: 'Logística Var/Item (R$)' },
    { key: 'tax_percent', label: 'Imposto Global (%)' },
    { key: 'ads_percent', label: 'ADS Global (%)' },
  ]

  const isAutoCalculate = localConfigs['auto_calculate_global_rates'] === 'true'

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>{t('settingsModules.config.globalConfigs')}</CardTitle>
            <div className="flex items-center gap-2">
              <Label htmlFor="auto-calc" className="text-xs text-slate-500 dark:text-white/50 font-normal">{t('settingsModules.config.autoCalc')}</Label>
              <Switch 
                id="auto-calc"
                checked={isAutoCalculate} 
                onCheckedChange={handleAutoCalculateToggle} 
              />
            </div>
          </div>
          <CardDescription>
            {t('settingsModules.config.globalConfigsDesc')}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {isAutoCalculate && (
            <div className="flex items-center justify-between p-3 rounded-lg bg-indigo-50/50 border border-indigo-100">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-indigo-900">{t('settingsModules.config.weightedAvgActive')}</p>
                <p className="text-xs text-indigo-600">{t('settingsModules.config.autoUpdateDesc')}</p>
              </div>
              <Button 
                size="sm" 
                variant="outline" 
                className="h-8 border-indigo-200 text-indigo-700 hover:bg-indigo-100"
                onClick={handleRecalculate}
                disabled={isRecalculating}
              >
                {isRecalculating ? <Loader2 className="h-3 w-3 animate-spin mr-2" /> : <RefreshCw className="h-3 w-3 mr-2" />}
                {t('settingsModules.config.recalculateNow')}
              </Button>
            </div>
          )}
          {configKeys.map((item) => {
            const isAutoControlled = isAutoCalculate && (item.key === 'commission_percent' || item.key === 'freight_percent')
            return (
              <div key={item.key} className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor={item.key} className={isAutoControlled ? "text-slate-400 dark:text-white/40" : ""}>{item.label}</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      id={item.key}
                      type="number"
                      step="0.01"
                      placeholder="10.0"
                      className="w-32 h-8 text-right bg-slate-50 dark:bg-[#0a0a0a]"
                      value={localConfigs[item.key] || ''}
                      onChange={(e) => handleChange(item.key, e.target.value)}
                      disabled={isAutoControlled}
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 w-8 p-0"
                      onClick={() => handleSave(item.key)}
                      disabled={updateConfig.isPending || isAutoControlled}
                    >
                      <Save className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                <p className="text-[10px] text-slate-500 dark:text-white/50 flex items-center gap-1">
                  <Info className="h-3 w-3" />
                  {isAutoControlled ? t('settingsModules.config.autoManaged') : getConfigDescription(item.key)}
                </p>
              </div>
            )
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('settingsModules.config.marketplaceRates')}</CardTitle>
          <CardDescription>
            {t('settingsModules.config.marketplaceRatesDesc')}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {targetMarketplaces.map((mkt) => {
            const comKey = `marketplace_${mkt}_commission`
            const frKey = `marketplace_${mkt}_freight`
            const rules = getMarketplaceRules(mkt)
            const hasAdvancedRules = mkt === 'SHOPEE'
            const isExpanded = expandedAdvancedMarketplaces[mkt] ?? false

            return (
              <div key={mkt} className="space-y-3 rounded-lg border border-slate-100 dark:border-white/[0.04] bg-slate-50 dark:bg-[#0a0a0a]/50 p-3">
                <div className="mb-1 flex items-center justify-between">
                  <Label className="font-bold text-slate-700">{mkt}</Label>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() => handleSaveMarketplace(mkt)}
                    disabled={updateConfigsBatch.isPending}
                  >
                    <Save className="mr-1 h-3 w-3" /> {t('settingsModules.config.saveMarketplace', { mkt })}
                  </Button>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <Label className="text-xs text-slate-500 dark:text-white/50">
                      {hasAdvancedRules ? t('settingsModules.config.baseCommission') : t('settingsModules.config.commission')}
                    </Label>
                    <Input
                      type="number"
                      step="0.01"
                      placeholder="18.0"
                      className="h-8 text-sm"
                      value={localConfigs[comKey] ?? ''}
                      onChange={(e) => handleChange(comKey, e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-slate-500 dark:text-white/50">{t('settingsModules.config.freight')}</Label>
                    <Input
                      type="number"
                      step="0.01"
                      placeholder="8.0"
                      className="h-8 text-sm"
                      value={localConfigs[frKey] ?? ''}
                      onChange={(e) => handleChange(frKey, e.target.value)}
                    />
                  </div>
                </div>

                {hasAdvancedRules && (
                  <>
                    <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-white/[0.08] bg-white">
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
                        className="flex w-full items-center justify-between px-3 py-2 text-left transition-colors hover:bg-slate-50 dark:bg-[#0a0a0a] cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-slate-400"
                      >
                        <div>
                          <p className="text-sm font-semibold text-slate-700">{t('settingsModules.config.commissionsPlus')}</p>
                          <p className="text-[11px] text-slate-500 dark:text-white/50">
                            Regras por faixa com percentual, valor fixo e subsídio Pix.
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={(e) => {
                              e.stopPropagation()
                              addMarketplaceRule(mkt)
                            }}
                          >
                            <Plus className="mr-1 h-3 w-3" />
                            Adicionar
                          </Button>
                          <ChevronDown className={cn("h-4 w-4 text-slate-400 dark:text-white/40 transition-transform", isExpanded && "rotate-180")} />
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="space-y-3 border-t border-slate-100 dark:border-white/[0.04] bg-slate-50 dark:bg-[#0a0a0a]/70 p-3">
                          {rules.length === 0 && (
                            <div className="rounded-md border border-dashed border-slate-200 dark:border-white/[0.08] bg-white px-3 py-4 text-sm text-slate-500 dark:text-white/50">
                              {t('settingsModules.config.noRules')}
                            </div>
                          )}

                          {rules.map((rule, index) => (
                            <div key={rule.id} className="space-y-3 rounded-lg border border-slate-200 dark:border-white/[0.08] bg-white p-3">
                              <div className="flex items-center justify-between">
                                <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-white/50">
                                  {t('settingsModules.config.rule', { index: index + 1 })}
                                </p>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 w-7 p-0 text-slate-500 dark:text-white/50 hover:text-rose-600"
                                  onClick={() => removeMarketplaceRule(mkt, rule.id)}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>

                              <div className="grid gap-3 md:grid-cols-2">
                                <div className="space-y-1">
                                  <Label className="text-xs text-slate-500 dark:text-white/50">{t('settingsModules.config.minPrice')}</Label>
                                  <Input
                                    type="number"
                                    step="0.01"
                                    placeholder="80"
                                    value={rule.minPrice ?? ''}
                                    onChange={(e) => updateMarketplaceRule(mkt, rule.id, 'minPrice', e.target.value)}
                                  />
                                </div>
                                <div className="space-y-1">
                                  <Label className="text-xs text-slate-500 dark:text-white/50">{t('settingsModules.config.maxPrice')}</Label>
                                  <Input
                                    type="number"
                                    step="0.01"
                                    placeholder="99.99"
                                    value={rule.maxPrice ?? ''}
                                    onChange={(e) => updateMarketplaceRule(mkt, rule.id, 'maxPrice', e.target.value)}
                                  />
                                </div>
                              </div>

                              <div className="grid gap-3 md:grid-cols-3">
                                <div className="space-y-1">
                                  <Label className="text-xs text-slate-500 dark:text-white/50">{t('settingsModules.config.commission')}</Label>
                                  <Input
                                    type="number"
                                    step="0.01"
                                    placeholder="14"
                                    value={rule.percent}
                                    onChange={(e) => updateMarketplaceRule(mkt, rule.id, 'percent', e.target.value)}
                                  />
                                </div>
                                <div className="space-y-1">
                                  <Label className="text-xs text-slate-500 dark:text-white/50">{t('settingsModules.config.fixedValue')}</Label>
                                  <Input
                                    type="number"
                                    step="0.01"
                                    placeholder="16"
                                    value={rule.fixedFee}
                                    onChange={(e) => updateMarketplaceRule(mkt, rule.id, 'fixedFee', e.target.value)}
                                  />
                                </div>
                                <div className="space-y-1">
                                  <Label className="text-xs text-slate-500 dark:text-white/50">{t('settingsModules.config.pixSubsidy')}</Label>
                                  <Input
                                    type="number"
                                    step="0.01"
                                    placeholder="5"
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

                    <p className="text-[11px] text-slate-500 dark:text-white/50">
                      {t('settingsModules.config.fallbackDesc')}
                    </p>
                  </>
                )}
              </div>
            )
          })}
        </CardContent>
      </Card>

      <Card className="md:col-span-2">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Smartphone className="h-5 w-5 text-emerald-500" />
                Templates de WhatsApp (Lançamentos)
              </CardTitle>
              <CardDescription className="mt-1.5">
                {t('settingsModules.config.whatsappDesc')}
              </CardDescription>
            </div>
            <Button
              size="sm"
              onClick={() => {
                handleSave('whatsapp_posting_template_transferencia');
                handleSave('whatsapp_posting_template_pix');
                handleSave('whatsapp_posting_template_boleto');
              }}
              disabled={updateConfig.isPending}
            >
              <Save className="h-4 w-4 mr-2" />
              Salvar Modelos
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <Tabs defaultValue="transferencia" className="w-full">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="transferencia">Transferência</TabsTrigger>
                <TabsTrigger value="pix">PIX</TabsTrigger>
                <TabsTrigger value="boleto">Boleto</TabsTrigger>
              </TabsList>
              
              <TabsContent value="transferencia" className="mt-4">
                <Textarea
                  className="font-mono text-sm min-h-[160px] bg-slate-50 dark:bg-[#0a0a0a]"
                  placeholder={`*{{title}}*\n\nValor de *{{amount}}*\nVencimento em *{{due_date}}*\n\nFavorecido: {{beneficiary}}\nBanco: {{bank}}\nAgência: {{agency}}\nConta: {{account}}\n\n~{{observation}}~`}
                  value={localConfigs['whatsapp_posting_template_transferencia'] ?? '*{{title}}*\n\nValor de *{{amount}}*\nVencimento em *{{due_date}}*\n\nFavorecido: {{beneficiary}}\nBanco: {{bank}}\nAgência: {{agency}}\nConta: {{account}}\n\n~{{observation}}~'}
                  onChange={(e) => handleChange('whatsapp_posting_template_transferencia', e.target.value)}
                />
              </TabsContent>
              
              <TabsContent value="pix" className="mt-4">
                <Textarea
                  className="font-mono text-sm min-h-[160px] bg-slate-50 dark:bg-[#0a0a0a]"
                  placeholder={`*{{title}}*\n\nValor de *{{amount}}*\nVencimento em *{{due_date}}*\n\nFavorecido: {{beneficiary}}\nChave PIX: {{pix_key}}\n\n~{{observation}}~`}
                  value={localConfigs['whatsapp_posting_template_pix'] ?? '*{{title}}*\n\nValor de *{{amount}}*\nVencimento em *{{due_date}}*\n\nFavorecido: {{beneficiary}}\nChave PIX: {{pix_key}}\n\n~{{observation}}~'}
                  onChange={(e) => handleChange('whatsapp_posting_template_pix', e.target.value)}
                />
              </TabsContent>

              <TabsContent value="boleto" className="mt-4">
                <Textarea
                  className="font-mono text-sm min-h-[160px] bg-slate-50 dark:bg-[#0a0a0a]"
                  placeholder={`*{{title}}*\nVencimento: *{{due_date}}*\n\n> {{observation}}\n\nValor: *{{amount}}*\n{{barcode}}`}
                  value={localConfigs['whatsapp_posting_template_boleto'] ?? '*{{title}}*\nVencimento: *{{due_date}}*\n\n> {{observation}}\n\nValor: *{{amount}}*\n{{barcode}}'}
                  onChange={(e) => handleChange('whatsapp_posting_template_boleto', e.target.value)}
                />
              </TabsContent>
            </Tabs>
            <div className="bg-blue-50/50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-900/30 rounded-lg p-4">
              <p className="text-xs font-semibold text-blue-900 dark:text-blue-300 mb-3">{t('settingsModules.config.dictionary')}</p>
              <ul className="text-xs text-blue-800 dark:text-blue-200 space-y-2 list-none mb-3 grid grid-cols-1 md:grid-cols-2 gap-x-4">
                <li><code className="font-semibold text-blue-900 dark:text-blue-300">{"{{title}}"}</code> - {t('settingsModules.config.dictTitle')}</li>
                <li><code className="font-semibold text-blue-900 dark:text-blue-300">{"{{amount}}"}</code> - {t('settingsModules.config.dictAmount')}</li>
                <li><code className="font-semibold text-blue-900 dark:text-blue-300">{"{{due_date}}"}</code> - {t('settingsModules.config.dictDueDate')}</li>
                <li><code className="font-semibold text-blue-900 dark:text-blue-300">{"{{beneficiary}}"}</code> - {t('settingsModules.config.dictBeneficiary')}</li>
                <li><code className="font-semibold text-blue-900 dark:text-blue-300">{"{{category}}"}</code> - {t('settingsModules.config.dictCategory')}</li>
                <li><code className="font-semibold text-blue-900 dark:text-blue-300">{"{{barcode}}"}</code> - Código de Barras</li>
                <li><code className="font-semibold text-blue-900 dark:text-blue-300">{"{{pix_key}}"}</code> - Chave PIX</li>
                <li><code className="font-semibold text-blue-900 dark:text-blue-300">{"{{bank}}"}</code>, <code className="font-semibold text-blue-900 dark:text-blue-300">{"{{agency}}"}</code>, <code className="font-semibold text-blue-900 dark:text-blue-300">{"{{account}}"}</code> - Banco, Agência e Conta</li>
                <li><code className="font-semibold text-blue-900 dark:text-blue-300">{"{{observation}}"}</code> - {t('settingsModules.config.dictObservation')}</li>
              </ul>
              <p className="text-[11px] text-blue-600/80 dark:text-blue-400/80 mt-3 border-t border-blue-200/50 dark:border-blue-800/50 pt-3">{t('settingsModules.config.dictTip')}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
