'use client'

import { useState, useEffect } from 'react'
import { Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useAppConfigs, useUpdateConfig } from '@/hooks/use-app-config'
import { toast } from 'sonner'
import { useTranslation } from '@/hooks/use-translation'

type ContainerField = {
  key: string
  label: string
  description: string
  nominal: string
}

type TaxField = {
  key: string
  label: string
  description: string
  unit: '%' | 'R$'
  effectLabel: string
}

const CONTAINER_FIELDS: ContainerField[] = [
  { key: 'cbm_20dry', label: "20' Dry", description: 'Carga seca padrão', nominal: '33.2 m³' },
  { key: 'cbm_40std', label: "40' Standard", description: 'Carga seca standard', nominal: '67.7 m³' },
  { key: 'cbm_40hc', label: "40' High Cube", description: 'Maior altura cúbica útil', nominal: '76.3 m³' },
  { key: 'cbm_40nor', label: "40' NOR", description: 'Reefer desativado p/ carga seca', nominal: '60.0 m³' },
  { key: 'cbm_20reefer', label: "20' Reefer", description: 'Carga refrigerada pequena', nominal: '28.3 m³' },
  { key: 'cbm_40reefer', label: "40' Reefer", description: 'Carga refrigerada grande', nominal: '59.3 m³' },
]

const TAX_FIELDS: TaxField[] = [
  {
    key: 'difal_rate',
    label: 'DIFAL',
    description: 'Diferencial de alíquota interestadual sobre o preço de venda.',
    unit: '%',
    effectLabel: 'sobre venda',
  },
  {
    key: 'icms_venda_rate',
    label: 'ICMS de Venda',
    description: 'Percentual de ICMS sobre saída e circulação de mercadorias.',
    unit: '%',
    effectLabel: 'sobre venda',
  },
  {
    key: 'pis_cofins_rate',
    label: 'PIS / COFINS',
    description: 'Alíquota combinada de tributos federais sobre o faturamento líquido.',
    unit: '%',
    effectLabel: 'sobre fat. líquido',
  },
  {
    key: 'shopee_rate',
    label: 'Comissão Shopee',
    description: 'Taxa base percentual de intermediação do marketplace.',
    unit: '%',
    effectLabel: 'sobre venda bruta',
  },
  {
    key: 'shopee_coupon_rate',
    label: 'Cupom de Desconto Shopee',
    description: 'Subsídio de cupom promocional como percentual de venda.',
    unit: '%',
    effectLabel: 'sobre venda',
  },
  {
    key: 'inland_freight_rate',
    label: 'Base Frete Interno',
    description: 'Percentual do preço de venda estimado para transporte doméstico.',
    unit: '%',
    effectLabel: 'sobre venda',
  },
  {
    key: 'other_sales_cost',
    label: 'Outros Custos Fixos',
    description: 'Custo operacional e logístico fixo de expedição por unidade vendida.',
    unit: 'R$',
    effectLabel: 'por unidade',
  },
]

export function ImportacaoSettings() {
  const { t } = useTranslation()
  const { data: configs, isLoading } = useAppConfigs()
  const updateConfig = useUpdateConfig()
  const [localContainers, setLocalContainers] = useState<Record<string, string>>({})
  const [localTaxes, setLocalTaxes] = useState<Record<string, string>>({})
  const [isSavingContainers, setIsSavingContainers] = useState(false)
  const [isSavingTaxes, setIsSavingTaxes] = useState(false)

  useEffect(() => {
    if (configs) {
      const containerMap: Record<string, string> = {}
      const taxMap: Record<string, string> = {}

      configs.forEach((c) => {
        if (c.key.startsWith('cbm_')) {
          containerMap[c.key] = c.value
        } else {
          // Normaliza valores percentuais para exibição amigável (ex: 0.14 -> 14)
          const field = TAX_FIELDS.find((f) => f.key === c.key)
          if (field) {
            const num = parseFloat(c.value)
            if (field.unit === '%' && !isNaN(num) && num > 0 && num <= 1) {
              taxMap[c.key] = (num * 100).toFixed(2).replace(/\.00$/, '')
            } else {
              taxMap[c.key] = c.value
            }
          }
        }
      })

      setLocalContainers(containerMap)
      setLocalTaxes(taxMap)
    }
  }, [configs])

  const handleContainerChange = (key: string, value: string) => {
    setLocalContainers((prev) => ({ ...prev, [key]: value }))
  }

  const handleTaxChange = (key: string, value: string) => {
    setLocalTaxes((prev) => ({ ...prev, [key]: value }))
  }

  const handleSaveContainers = async () => {
    try {
      setIsSavingContainers(true)
      await Promise.all(
        CONTAINER_FIELDS.map((field) =>
          updateConfig.mutateAsync({
            key: field.key,
            value: localContainers[field.key] || '0',
            description: field.description,
          })
        )
      )
      toast.success('Capacidades dos contêineres salvas com sucesso.')
    } catch {
      toast.error(t('settingsModules.importacao.error') as string || 'Erro ao salvar capacidades')
    } finally {
      setIsSavingContainers(false)
    }
  }

  const handleSaveTaxes = async () => {
    try {
      setIsSavingTaxes(true)
      await Promise.all(
        TAX_FIELDS.map((field) => {
          const raw = localTaxes[field.key] || '0'
          const num = parseFloat(raw.replace(',', '.'))
          let valToSave = raw

          if (field.unit === '%' && !isNaN(num)) {
            // Se o usuário digitou 14, salva 0.14 para compatibilidade com o cálculo backend
            valToSave = num > 1 ? (num / 100).toString() : num.toString()
          }

          return updateConfig.mutateAsync({
            key: field.key,
            value: valToSave,
            description: field.description,
          })
        })
      )
      toast.success('Alíquotas e parâmetros de venda salvos com sucesso.')
    } catch {
      toast.error(t('settingsModules.importacao.error') as string || 'Erro ao salvar alíquotas')
    } finally {
      setIsSavingTaxes(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center p-16 gap-3">
        <Spinner size="md" variant="muted" />
        <p className="text-xs text-muted-foreground">Carregando parâmetros de importação...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* ── Card 1: Capacidades de Contêineres (m³) ── */}
      <Card className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs overflow-hidden">
        <CardHeader className="py-3.5 px-5 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b]">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <CardTitle className="text-sm font-semibold tracking-tight text-foreground">
                Capacidade dos Contêineres (m³)
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground mt-0.5">
                Defina a cubagem útil estimada para cálculo do percentual de estufagem e ocupação marítima.
              </CardDescription>
            </div>
            <Button
              size="sm"
              onClick={handleSaveContainers}
              disabled={isSavingContainers}
              className="gap-1.5 shrink-0 h-8 text-xs font-medium"
            >
              {isSavingContainers ? <Spinner size="sm" variant="current" /> : <Save className="h-3.5 w-3.5" />}
              Salvar Capacidades
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {CONTAINER_FIELDS.map((field) => {
              const val = localContainers[field.key] || ''
              return (
                <div key={field.key} className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor={field.key} className="text-xs font-medium text-foreground cursor-pointer">
                      {field.label}
                    </Label>
                    {field.nominal && (
                      <span className="text-[10px] text-muted-foreground font-mono">
                        Nom: {field.nominal}
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <Input
                      id={field.key}
                      type="number"
                      step="0.1"
                      value={val}
                      placeholder="0.0"
                      onChange={(e) => handleContainerChange(field.key, e.target.value)}
                      className="pr-10 text-right font-mono text-xs tabular-nums h-8"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground pointer-events-none">
                      m³
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {field.description}
                  </p>
                </div>
              )
            })}
          </div>
        </CardContent>
      </Card>

      {/* ── Card 2: Alíquotas Fiscais & Custos de Venda ── */}
      <Card className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs overflow-hidden">
        <CardHeader className="py-3.5 px-5 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b]">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <CardTitle className="text-sm font-semibold tracking-tight text-foreground">
                Alíquotas Fiscais & Custos de Venda
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground mt-0.5">
                Parâmetros utilizados automaticamente na formação de preço e custos de venda (MC e MC NETO).
              </CardDescription>
            </div>
            <Button
              size="sm"
              onClick={handleSaveTaxes}
              disabled={isSavingTaxes}
              className="gap-1.5 shrink-0 h-8 text-xs font-medium"
            >
              {isSavingTaxes ? <Spinner size="sm" variant="current" /> : <Save className="h-3.5 w-3.5" />}
              Salvar Alíquotas
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-zinc-50/70 dark:bg-zinc-900/40 border-b border-zinc-200/80 dark:border-zinc-800/80 hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40">
                  <TableHead className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 py-2.5 px-5 w-48">
                    Parâmetro / Tributo
                  </TableHead>
                  <TableHead className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 py-2.5 px-4">
                    Descrição Operacional
                  </TableHead>
                  <TableHead className="text-right text-[11px] font-medium text-zinc-500 dark:text-zinc-400 py-2.5 px-4 w-40">
                    Alíquota / Valor
                  </TableHead>
                  <TableHead className="text-right text-[11px] font-medium text-zinc-500 dark:text-zinc-400 py-2.5 px-5 w-44">
                    Efeito no Cálculo
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {TAX_FIELDS.map((field) => {
                  const raw = localTaxes[field.key] || ''
                  const parsed = parseFloat(raw.replace(',', '.'))
                  let formattedEffect = '—'
                  if (!isNaN(parsed) && raw !== '') {
                    if (field.unit === '%') {
                      formattedEffect = `${parsed.toFixed(2)}% ${field.effectLabel}`
                    } else if (field.unit === 'R$') {
                      formattedEffect = `R$ ${parsed.toFixed(2)} ${field.effectLabel}`
                    }
                  }

                  return (
                    <TableRow
                      key={field.key}
                      className="border-b border-border/50 hover:bg-muted/10 transition-colors"
                    >
                      <TableCell className="py-3 px-5">
                        <Label
                          htmlFor={field.key}
                          className="text-xs font-semibold text-foreground cursor-pointer block"
                        >
                          {field.label}
                        </Label>
                      </TableCell>
                      <TableCell className="py-3 px-4 text-xs text-muted-foreground">
                        {field.description}
                      </TableCell>
                      <TableCell className="py-3 px-4 text-right">
                        <div className="relative inline-block w-28">
                          <Input
                            id={field.key}
                            type="number"
                            step={field.unit === '%' ? '0.01' : '0.10'}
                            value={raw}
                            placeholder="0.00"
                            onChange={(e) => handleTaxChange(field.key, e.target.value)}
                            className="pr-7 text-right font-mono text-xs tabular-nums h-8"
                          />
                          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground pointer-events-none">
                            {field.unit}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="py-3 px-5 text-right font-mono text-xs font-medium tabular-nums text-foreground">
                        {formattedEffect}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

