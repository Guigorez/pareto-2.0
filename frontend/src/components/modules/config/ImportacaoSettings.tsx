'use client'

import { useState, useEffect } from 'react'
import { Save, Loader2, Info, Box, Receipt, Percent, Truck, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card'
import { useAppConfigs, useUpdateConfig } from '@/hooks/use-app-config'
import { toast } from 'sonner'
import { useTranslation } from '@/hooks/use-translation'

type ConfigField = {
    key: string
    label: string
    description: string
    step: string
    unit: 'm³' | '%' | 'R$'
    nominal?: string
}

const CONTAINER_FIELDS: ConfigField[] = [
    { key: 'cbm_20dry', label: "20' Dry", description: "Carga seca padrão", step: '0.1', unit: 'm³', nominal: '33.2 m³' },
    { key: 'cbm_40std', label: "40' Standard", description: "Carga seca standard", step: '0.1', unit: 'm³', nominal: '67.7 m³' },
    { key: 'cbm_40hc', label: "40' High Cube", description: "Maior altura cúbica (Padrão: ~68 m³)", step: '0.1', unit: 'm³', nominal: '76.3 m³' },
    { key: 'cbm_40nor', label: "40' NOR", description: "Reefer desativado p/ carga seca", step: '0.1', unit: 'm³', nominal: '60.0 m³' },
    { key: 'cbm_20reefer', label: "20' Reefer", description: "Carga refrigerada pequena", step: '0.1', unit: 'm³', nominal: '28.3 m³' },
    { key: 'cbm_40reefer', label: "40' Reefer", description: "Carga refrigerada grande", step: '0.1', unit: 'm³', nominal: '59.3 m³' },
]

const TAX_FIELDS: ConfigField[] = [
    { key: 'difal_rate', label: 'DIFAL', description: 'Diferencial de Alíquota sobre preço de venda (ex: 0.14 = 14%)', step: '0.001', unit: '%' },
    { key: 'icms_venda_rate', label: 'ICMS Venda', description: 'Percentual de ICMS sobre saída de mercadoria (ex: 0.02 = 2%)', step: '0.001', unit: '%' },
    { key: 'pis_cofins_rate', label: 'PIS / COFINS', description: 'Alíquota combinada sobre faturamento líquido (ex: 0.0925 = 9.25%)', step: '0.0001', unit: '%' },
    { key: 'shopee_rate', label: 'Comissão Shopee', description: 'Taxa percentual de marketplace (ex: 0.20 = 20%)', step: '0.001', unit: '%' },
    { key: 'shopee_coupon_rate', label: 'Cupom de Desconto Shopee', description: 'Subsídio de cupom como % de venda (ex: 0.05 = 5%)', step: '0.001', unit: '%' },
    { key: 'inland_freight_rate', label: 'Base Frete Interno', description: '% do preço de venda para base de frete Acre (ex: 0.06 = 6%)', step: '0.001', unit: '%' },
    { key: 'other_sales_cost', label: 'Outros Custos Fixos', description: 'Custo operacional fixo de expedição por unidade (ex: 1.50 = R$ 1,50)', step: '0.01', unit: 'R$' },
]

export function ImportacaoSettings() {
    const { t } = useTranslation()
    const { data: configs, isLoading } = useAppConfigs()
    const updateConfig = useUpdateConfig()
    const [local, setLocal] = useState<Record<string, string>>({})
    const [isSavingContainers, setIsSavingContainers] = useState(false)
    const [isSavingTaxes, setIsSavingTaxes] = useState(false)

    useEffect(() => {
        if (configs) {
            const map: Record<string, string> = {}
            configs.forEach(c => { map[c.key] = c.value })
            setLocal(map)
        }
    }, [configs])

    const handleChange = (key: string, value: string) => setLocal(prev => ({ ...prev, [key]: value }))

    const handleSaveContainers = async () => {
        try {
            setIsSavingContainers(true)
            await Promise.all(
                CONTAINER_FIELDS.map(field =>
                    updateConfig.mutateAsync({
                        key: field.key,
                        value: local[field.key] || '0',
                        description: field.description
                    })
                )
            )
            toast.success("Capacidades dos contêineres salvas com sucesso.")
        } catch {
            toast.error(t('settingsModules.importacao.error') as string)
        } finally {
            setIsSavingContainers(false)
        }
    }

    const handleSaveTaxes = async () => {
        try {
            setIsSavingTaxes(true)
            await Promise.all(
                TAX_FIELDS.map(field =>
                    updateConfig.mutateAsync({
                        key: field.key,
                        value: local[field.key] || '0',
                        description: field.description
                    })
                )
            )
            toast.success("Alíquotas e parâmetros de venda salvos com sucesso.")
        } catch {
            toast.error(t('settingsModules.importacao.error') as string)
        } finally {
            setIsSavingTaxes(false)
        }
    }

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center p-16 gap-3">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                <p className="text-xs text-muted-foreground">Carregando parâmetros de importação...</p>
            </div>
        )
    }

    return (
        <div className="space-y-6">
            {/* Containers Capacity Card */}
            <Card className="rounded-xl border border-border bg-card shadow-2xs">
                <CardHeader className="pb-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                <Box className="h-4.5 w-4.5" />
                            </div>
                            <div>
                                <CardTitle className="text-base font-bold text-foreground">
                                    Capacidade dos Contêineres (m³)
                                </CardTitle>
                                <CardDescription className="text-xs text-muted-foreground">
                                    Defina a cubagem útil estimada para cálculo do percentual de estufagem e ocupação marítima.
                                </CardDescription>
                            </div>
                        </div>
                        <Button
                            size="sm"
                            onClick={handleSaveContainers}
                            disabled={isSavingContainers}
                            className="gap-2 shrink-0 h-9"
                        >
                            {isSavingContainers ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                            Salvar Capacidades
                        </Button>
                    </div>
                </CardHeader>
                <CardContent className="pt-0">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {CONTAINER_FIELDS.map(field => {
                            const val = local[field.key] || ''
                            return (
                                <div
                                    key={field.key}
                                    className="p-3.5 rounded-lg border border-border bg-muted/20 hover:bg-muted/30 transition-colors space-y-2.5"
                                >
                                    <div className="flex items-center justify-between">
                                        <Label htmlFor={field.key} className="text-xs font-semibold text-foreground cursor-pointer">
                                            {field.label}
                                        </Label>
                                        {field.nominal && (
                                            <span className="text-[10px] text-muted-foreground font-mono">
                                                Nom: {field.nominal}
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-[11px] text-muted-foreground line-clamp-1">
                                        {field.description}
                                    </p>
                                    <div className="relative">
                                        <Input
                                            id={field.key}
                                            type="number"
                                            step={field.step}
                                            value={val}
                                            placeholder="0.0"
                                            onChange={(e) => handleChange(field.key, e.target.value)}
                                            className="pr-12 text-right font-mono text-sm tabular-nums h-9 bg-background"
                                        />
                                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground pointer-events-none">
                                            m³
                                        </span>
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                </CardContent>
            </Card>

            {/* Sales Tax Rates Card */}
            <Card className="rounded-xl border border-border bg-card shadow-2xs">
                <CardHeader className="pb-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                                <Receipt className="h-4.5 w-4.5" />
                            </div>
                            <div>
                                <CardTitle className="text-base font-bold text-foreground">
                                    Alíquotas Fiscais & Custos de Venda
                                </CardTitle>
                                <CardDescription className="text-xs text-muted-foreground">
                                    {t('settingsModules.importacao.taxesDesc')}
                                </CardDescription>
                            </div>
                        </div>
                        <Button
                            size="sm"
                            onClick={handleSaveTaxes}
                            disabled={isSavingTaxes}
                            className="gap-2 shrink-0 h-9"
                        >
                            {isSavingTaxes ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                            Salvar Alíquotas
                        </Button>
                    </div>
                </CardHeader>
                <CardContent className="pt-0">
                    <div className="divide-y divide-border rounded-lg border border-border overflow-hidden">
                        {TAX_FIELDS.map(field => {
                            const rawVal = local[field.key] || ''
                            const parsed = parseFloat(rawVal)
                            let computedFormatted = '—'
                            if (!isNaN(parsed) && rawVal !== '') {
                                if (field.unit === '%') {
                                    computedFormatted = `${(parsed * 100).toFixed(2)}%`
                                } else if (field.unit === 'R$') {
                                    computedFormatted = `R$ ${parsed.toFixed(2)}`
                                }
                            }

                            return (
                                <div
                                    key={field.key}
                                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-background hover:bg-muted/20 transition-colors"
                                >
                                    <div className="space-y-0.5 max-w-md">
                                        <div className="flex items-center gap-2">
                                            <Label htmlFor={field.key} className="text-xs font-semibold text-foreground cursor-pointer">
                                                {field.label}
                                            </Label>
                                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 font-mono">
                                                {field.key}
                                            </Badge>
                                        </div>
                                        <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                                            <Info className="h-3 w-3 shrink-0 text-muted-foreground/70" />
                                            {field.description}
                                        </p>
                                    </div>

                                    <div className="flex items-center gap-3 sm:justify-end shrink-0">
                                        <div className="text-right">
                                            <span className="text-[10px] font-medium text-muted-foreground block">
                                                Interpretado
                                            </span>
                                            <span className="text-xs font-mono font-semibold tabular-nums text-foreground">
                                                {computedFormatted}
                                            </span>
                                        </div>
                                        <div className="relative w-32">
                                            <Input
                                                id={field.key}
                                                type="number"
                                                step={field.step}
                                                value={rawVal}
                                                placeholder="0.00"
                                                onChange={(e) => handleChange(field.key, e.target.value)}
                                                className="pr-8 text-right font-mono text-sm tabular-nums h-8.5 bg-background"
                                            />
                                            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground pointer-events-none">
                                                {field.unit === '%' ? 'dec' : 'R$'}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}

