'use client'
import { useTranslation } from '@/hooks/use-translation';

import { useState, useEffect } from 'react'
import { Save, Loader2, Info, Box } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useAppConfigs, useUpdateConfig } from '@/hooks/use-app-config'
import { toast } from 'sonner'

type ConfigField = {
    key: string
    label: string
    description: string
    step: string
    unit?: string
}

const CONTAINER_FIELDS: ConfigField[] = [
    { key: 'cbm_20dry', label: "20' Dry", description: "Capacidade útil em m³", step: '0.1', unit: 'm³' },
    { key: 'cbm_40std', label: "40' Standard", description: "Capacidade útil em m³", step: '0.1', unit: 'm³' },
    { key: 'cbm_40hc', label: "40' High Cube", description: "Capacidade útil em m³ (padrão: 68)", step: '0.1', unit: 'm³' },
    { key: 'cbm_40nor', label: "40' NOR", description: "Capacidade útil em m³", step: '0.1', unit: 'm³' },
    { key: 'cbm_20reefer', label: "20' Reefer", description: "Capacidade útil em m³", step: '0.1', unit: 'm³' },
    { key: 'cbm_40reefer', label: "40' Reefer", description: "Capacidade útil em m³", step: '0.1', unit: 'm³' },
]

const TAX_FIELDS: ConfigField[] = [
    { key: 'difal_rate', label: 'DIFAL', description: 'Percentual de DIFAL sobre o preço de venda (ex: 0.14 = 14%)', step: '0.001', unit: '%' },
    { key: 'icms_venda_rate', label: 'ICMS Venda', description: 'Percentual de ICMS sobre o preço de venda (ex: 0.02 = 2%)', step: '0.001', unit: '%' },
    { key: 'pis_cofins_rate', label: 'PIS/COFINS', description: 'Alíquota de PIS/COFINS sobre a base líquida (ex: 0.0925 = 9.25%)', step: '0.0001', unit: '%' },
    { key: 'shopee_rate', label: 'Taxa Shopee', description: 'Comissão da Shopee sobre o preço de venda (ex: 0.20 = 20%)', step: '0.001', unit: '%' },
    { key: 'shopee_coupon_rate', label: 'Cupom Shopee', description: 'Desconto de cupom Shopee como % do preço de venda (ex: 0.05 = 5%)', step: '0.001', unit: '%' },
    { key: 'inland_freight_rate', label: 'Base Frete Interno', description: '% do preço de venda usado como base do frete interno Acre (ex: 0.06 = 6%)', step: '0.001', unit: '%' },
    { key: 'other_sales_cost', label: 'Outros Custos', description: 'Custo fixo de venda por unidade em R$ (ex: 0.00)', step: '0.01', unit: 'R$' },
]

function SettingsRow({ field, value, onChange, onSave, isPending }: {
    field: ConfigField
    value: string
    onChange: (key: string, value: string) => void
    onSave: (key: string) => void
    isPending: boolean
}) {
    const { t } = useTranslation()
    const displayValue = field.unit === '%' && value
        ? (parseFloat(value) * 100).toFixed(2) + '%'
        : value
            ? parseFloat(value).toFixed(field.step.length > 3 ? 4 : 2) + (field.unit === 'm³' ? ' m³' : ' R$')
            : '—'

    return (
        <div className="space-y-1">
            <div className="flex items-center justify-between gap-3">
                <div className="flex-1">
                    <Label htmlFor={field.key} className="text-sm font-semibold text-slate-800 dark:text-[#ededed]">{field.label}</Label>
                    <p className="text-[10px] text-slate-400 dark:text-white/40 flex items-center gap-1 mt-0.5">
                        <Info className="h-3 w-3 flex-shrink-0" />
                        {field.description}
                    </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                    <Input
                        id={field.key}
                        type="number"
                        step={field.step}
                        className="w-28 h-8 text-right text-sm font-mono"
                        value={value}
                        placeholder="—"
                        onChange={(e) => onChange(field.key, e.target.value)}
                    />
                    <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 w-8 p-0 text-slate-400 dark:text-white/40 hover:text-primary"
                        onClick={() => onSave(field.key)}
                        disabled={isPending}
                        title={t('settingsModules.importacao.save', { label: field.label }) as string}
                    >
                        {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    </Button>
                </div>
            </div>
            {value && (
                <p className="text-right text-[11px] text-slate-400 dark:text-white/40 font-mono pr-10">{displayValue}</p>
            )}
        </div>
    )
}

export function ImportacaoSettings() {
  const { t } = useTranslation()
    const { data: configs, isLoading } = useAppConfigs()
    const updateConfig = useUpdateConfig()
    const [local, setLocal] = useState<Record<string, string>>({})

    useEffect(() => {
        if (configs) {
            const map: Record<string, string> = {}
            configs.forEach(c => { map[c.key] = c.value })
            setLocal(map)
        }
    }, [configs])

    const handleChange = (key: string, value: string) => setLocal(prev => ({ ...prev, [key]: value }))

    const handleSave = async (key: string) => {
        try {
            await updateConfig.mutateAsync({ key, value: local[key] || '0', description: '' })
            toast.success(t('settingsModules.importacao.success') as string)
        } catch {
            toast.error(t('settingsModules.importacao.error') as string)
        }
    }

    if (isLoading) {
        return <div className="flex items-center justify-center p-12"><Loader2 className="h-8 w-8 animate-spin text-slate-400 dark:text-white/40" /></div>
    }

    return (
        <div className="space-y-6">
            {/* Container Capacity */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-slate-900 dark:text-[#ededed] font-bold">
                        <Box className="h-5 w-5 text-primary" />
                        Capacidade dos Containers (m³)
                    </CardTitle>
                    <CardDescription>
                        Capacidade útil de carga por tipo de container. Usada para calcular o percentual de ocupação.
                        A capacidade útil é sempre menor que a capacidade nominal (ex: 40' HC nominal = 76.3 m³, útil ≈ 68 m³).
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-5">
                        {CONTAINER_FIELDS.map(field => (
                            <SettingsRow
                                key={field.key}
                                field={field}
                                value={local[field.key] || ''}
                                onChange={handleChange}
                                onSave={handleSave}
                                isPending={updateConfig.isPending}
                            />
                        ))}
                    </div>
                </CardContent>
            </Card>

            {/* Sales Tax Rates */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-slate-900 dark:text-[#ededed] font-bold">
                        <Save className="h-5 w-5 text-primary" />
                        Impostos e Taxas de Venda
                    </CardTitle>
                    <CardDescription>
                        {t('settingsModules.importacao.taxesDesc')}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="space-y-5">
                        {TAX_FIELDS.map(field => (
                            <SettingsRow
                                key={field.key}
                                field={field}
                                value={local[field.key] || ''}
                                onChange={handleChange}
                                onSave={handleSave}
                                isPending={updateConfig.isPending}
                            />
                        ))}
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}
