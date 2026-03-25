'use client'

import { useState, useEffect } from 'react'
import { Save, Loader2, Info } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppConfigs, useUpdateConfig, useUpdateConfigsBatch, useMarketplaceConfigs } from '@/hooks/use-app-config'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { toast } from 'sonner'

export function ConfigSettings() {
  const { data: configs, isLoading } = useAppConfigs()
  const { marketplaceConfigs } = useMarketplaceConfigs()

  const updateConfig = useUpdateConfig()
  const updateConfigsBatch = useUpdateConfigsBatch()

  const [localConfigs, setLocalConfigs] = useState<Record<string, string>>({})

  // Marketplaces to show in the UI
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
      toast.success(`Configuração ${key} atualizada com sucesso`)
    } catch (error) {
      toast.error(`Erro ao atualizar ${key}`)
    }
  }

  const handleSaveMarketplace = async (marketplace: string) => {
    const commissionKey = `marketplace_${marketplace}_commission`
    const freightKey = `marketplace_${marketplace}_freight`

    // Only save what's available
    const batch = []

    // Accept missing/empty as well to clear it or handle it, but for simplicity we only save if present in local state
    if (localConfigs[commissionKey] !== undefined) {
      batch.push({
        key: commissionKey,
        value: localConfigs[commissionKey] || "0",
        description: `Comissão do canal ${marketplace}`
      })
    }

    if (localConfigs[freightKey] !== undefined) {
      batch.push({
        key: freightKey,
        value: localConfigs[freightKey] || "0",
        description: `Frete do canal ${marketplace}`
      })
    }

    if (batch.length === 0) return;

    try {
      await updateConfigsBatch.mutateAsync(batch)
      toast.success(`Taxas do ${marketplace} atualizadas`)
    } catch (error) {
      toast.error(`Erro ao atualizar ${marketplace}`)
    }
  }

  const getConfigDescription = (key: string) => {
    switch (key) {
      case 'tax_percent': return 'Percentual de impostos sobre venda (ex: 10 para 10%)'
      case 'commission_percent': return 'Comissão global padrão (ex: 18 para 18%)'
      case 'ads_percent': return 'Investimento em ADS sobre a receita global (ex: 5 para 5%)'
      case 'freight_percent': return 'Frete global padrão (ex: 8 para 8%)'
      case 'logistics_percent': return 'Custo logístico fixo por pedido (ex: 2 para 2% do faturamento)'
      default: return ''
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-12">
        <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
      </div>
    )
  }

  const configKeys = [
    { key: 'commission_percent', label: 'Comissão Global (%)' },
    { key: 'freight_percent', label: 'Frete Global (%)' },
    { key: 'logistics_percent', label: 'Logística (%)' },
    { key: 'tax_percent', label: 'Imposto Global (%)' },
    { key: 'ads_percent', label: 'ADS Global (%)' },
  ]

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Configurações Globais</CardTitle>
          <CardDescription>
            Taxas padrão usadas quando um marketplace específico não tiver regras.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {configKeys.map((item) => (
            <div key={item.key} className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor={item.key}>{item.label}</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id={item.key}
                    type="number"
                    step="0.01"
                    placeholder="10.0"
                    className="w-32 h-8 text-right bg-slate-50"
                    value={localConfigs[item.key] || ''}
                    onChange={(e) => handleChange(item.key, e.target.value)}
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 w-8 p-0"
                    onClick={() => handleSave(item.key)}
                    disabled={updateConfig.isPending}
                  >
                    <Save className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <p className="text-[10px] text-slate-500 flex items-center gap-1">
                <Info className="h-3 w-3" />
                {getConfigDescription(item.key)}
              </p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Taxas por Marketplace</CardTitle>
          <CardDescription>
            Sobrescreve a taxa global de Comissão e Frete para cálculos de margem exatos.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {targetMarketplaces.map((mkt) => {
            const comKey = `marketplace_${mkt}_commission`;
            const frKey = `marketplace_${mkt}_freight`;

            return (
              <div key={mkt} className="space-y-3 p-3 bg-slate-50/50 rounded-lg border border-slate-100 dark:bg-slate-900/50">
                <div className="flex justify-between items-center mb-1">
                  <Label className="font-bold text-slate-700 dark:text-slate-300">{mkt}</Label>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() => handleSaveMarketplace(mkt)}
                    disabled={updateConfigsBatch.isPending}
                  >
                    <Save className="h-3 w-3 mr-1" /> Salvar {mkt}
                  </Button>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <Label className="text-xs text-slate-500">Comissão (%)</Label>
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
                    <Label className="text-xs text-slate-500">Frete (%)</Label>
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
              </div>
            )
          })}
        </CardContent>
      </Card>
    </div>
  )
}
