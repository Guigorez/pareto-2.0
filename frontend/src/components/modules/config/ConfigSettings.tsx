'use client'

import { useState, useEffect } from 'react'
import { Save, Loader2, Info } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppConfigs, useUpdateConfig } from '@/hooks/use-app-config'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { toast } from 'sonner'

export function ConfigSettings() {
  const { data: configs, isLoading } = useAppConfigs()
  const updateConfig = useUpdateConfig()
  
  const [localConfigs, setLocalConfigs] = useState<Record<string, string>>({})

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

  const getConfigDescription = (key: string) => {
    switch (key) {
      case 'taxes_percent': return 'Percentual de impostos sobre venda (ex: 0.108 para 10.8%)'
      case 'fees_percent': return 'Taxas de marketplace/cartão (ex: 0.15 para 15%)'
      case 'marketing_percent': return 'Investimento em marketing planejado (ex: 0.196 para 19.6%)'
      case 'fixed_cost_unit': return 'Custo fixo rateado por unidade (R$)'
      case 'freight_unit': return 'Custo médio de frete por unidade (R$)'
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
    { key: 'taxes_percent', label: 'Impostos (%)', type: 'percent' },
    { key: 'fees_percent', label: 'Taxas Marketplace (%)', type: 'percent' },
    { key: 'marketing_percent', label: 'Marketing (%)', type: 'percent' },
    { key: 'fixed_cost_unit', label: 'Custo Fixo (R$)', type: 'currency' },
    { key: 'freight_unit', label: 'Frete Médio (R$)', type: 'currency' },
  ]

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Configurações Financeiras</CardTitle>
          <CardDescription>
            Valores globais utilizados para cálculos de margem, DRE e simulações de preços.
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
                    step="0.001"
                    className="w-32 h-8 text-right"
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
          <CardTitle>Resumo de Impacto</CardTitle>
          <CardDescription>
            Como essas taxas afetam sua margem atual.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div className="flex justify-between text-sm">
              <span className="text-slate-600">Total Deduções (%)</span>
              <span className="font-medium text-red-600">
                {((parseFloat(localConfigs['taxes_percent'] || '0') + 
                   parseFloat(localConfigs['fees_percent'] || '0') + 
                   parseFloat(localConfigs['marketing_percent'] || '0')) * 100).toFixed(1)}%
              </span>
            </div>
            <div className="flex justify-between text-sm border-t pt-3">
              <span className="text-slate-600">Custos Fixos Totais (R$)</span>
              <span className="font-medium text-slate-900">
                R$ {(parseFloat(localConfigs['fixed_cost_unit'] || '0') + 
                     parseFloat(localConfigs['freight_unit'] || '0')).toFixed(2)}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
