'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Spinner } from '@/components/ui/spinner'
import { Save } from 'lucide-react'
import { useAppConfigs, useUpdateConfig } from '@/hooks/use-app-config'
import { toast } from 'sonner'
import { useTranslation } from '@/hooks/use-translation'
import { useUserContext } from '@/context/UserContext'
import { cn } from '@/lib/utils'
import {
    buildEffectiveRateSummary,
    resolveWorkspaceLabel,
} from '@/components/modules/config/settings-status'
import mobile from './admin-mobile.module.css'

const PARETO_EASE_CLASS = 'ease-[cubic-bezier(0.22,1,0.36,1)]'
const tactilePressClass = `transition-[background-color,color,border-color,box-shadow,transform,opacity] duration-200 ${PARETO_EASE_CLASS} active:scale-[0.97]`
const cardEntranceClass = `transition-shadow duration-300 ${PARETO_EASE_CLASS} hover:shadow-sm motion-safe:animate-slide-up`

export function ModuleSettings() {
    const { t } = useTranslation()
    const { data: configs, isLoading } = useAppConfigs()
    const { activeCompany, activeCompanySlug } = useUserContext()
    const updateConfig = useUpdateConfig()
    const [localConfigs, setLocalConfigs] = useState<Record<string, string>>({})
    const [isSavingSales, setIsSavingSales] = useState(false)
    const [isSavingProcurement, setIsSavingProcurement] = useState(false)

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

    const handleSaveSales = async () => {
        try {
            setIsSavingSales(true)
            await updateConfig.mutateAsync({
                key: 'sales_min_markup',
                value: localConfigs['sales_min_markup'] || "30",
                description: 'Markup mínimo desejado para vendas (%)'
            })
            toast.success(t('settingsModules.module.successSales') as string)
        } catch {
            toast.error(t('settingsModules.module.errorSales') as string)
        } finally {
            setIsSavingSales(false)
        }
    }

    const handleSaveProcurement = async () => {
        try {
            setIsSavingProcurement(true)
            const keys = ['procurement_leadtime', 'procurement_safety_stock']
            for (const key of keys) {
                await updateConfig.mutateAsync({
                    key,
                    value: localConfigs[key] || "0",
                    description: key === 'procurement_leadtime' ? 'Lead time médio de importação (dias)' : 'Estoque de segurança (%)'
                })
            }
            toast.success(t('settingsModules.module.successProcurement') as string)
        } catch {
            toast.error(t('settingsModules.module.errorProcurement') as string)
        } finally {
            setIsSavingProcurement(false)
        }
    }

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center p-16 gap-3 motion-safe:animate-enter-smooth">
                <Spinner size="lg" variant="muted" />
                <p className="text-xs text-muted-foreground">Carregando parâmetros dos módulos...</p>
            </div>
        )
    }

    const workspaceLabel = resolveWorkspaceLabel(activeCompany, activeCompanySlug)
    const rateSummary = buildEffectiveRateSummary(localConfigs)
    const hasStoredRates = rateSummary.some((rate) => rate.value !== null)

    return (
        <div className={cn("space-y-6", mobile.root)}>
            {/* Vendas */}
            <Card className={cn("rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs", cardEntranceClass, mobile.moduleCard)}>
                <CardHeader className="pb-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div>
                            <CardTitle className="text-sm font-semibold text-foreground">
                                Módulo de Vendas
                            </CardTitle>
                            <CardDescription className="text-xs text-muted-foreground mt-0.5">
                                Políticas de rentabilidade, markup mínimo e algoritmos de previsão de metas.
                            </CardDescription>
                        </div>
                        <Button
                            size="sm"
                            onClick={handleSaveSales}
                            disabled={isSavingSales}
                            className={cn("group/btn gap-2 shrink-0 h-8", tactilePressClass, mobile.actionButton)}
                        >
                            {isSavingSales
                                ? <Spinner size="sm" variant="current" className="motion-safe:animate-pop-in" />
                                : <Save className={cn("h-3.5 w-3.5 transition-transform duration-300", PARETO_EASE_CLASS, "group-hover/btn:scale-110")} />}
                            Salvar Vendas
                        </Button>
                    </div>
                </CardHeader>
                <CardContent className="pt-0 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="space-y-1.5">
                            <Label htmlFor="sales_min_markup" className="text-xs font-medium text-foreground">
                                {t('settingsModules.module.minMarkup')}
                            </Label>
                            <div className="relative">
                                <Input
                                    id="sales_min_markup"
                                    type="number"
                                    value={localConfigs['sales_min_markup'] || '30'}
                                    onChange={(e) => handleChange('sales_min_markup', e.target.value)}
                                    className="pr-10 font-mono text-xs tabular-nums h-8"
                                />
                                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground pointer-events-none">
                                    %
                                </span>
                            </div>
                            <p className="text-[11px] text-muted-foreground">
                                Limite mínimo de margem operacional exigido na geração de propostas e vendas.
                            </p>
                        </div>

                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                                <Label htmlFor="goalType" className="text-xs font-medium text-foreground">
                                    {t('settingsModules.module.defaultGoal')}
                                </Label>
                                <Badge variant="secondary" size="xs" className={cn("font-mono transition-colors duration-200", PARETO_EASE_CLASS)}>
                                    Ativo
                                </Badge>
                            </div>
                            <Input
                                id="goalType"
                                value="Sazonalidade + Crescimento Histórico"
                                disabled
                                className="text-xs h-8"
                            />
                            <p className="text-[11px] text-muted-foreground">
                                Modelo de previsão utilizado para cálculo de metas automáticas e sazonalidade.
                            </p>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Suprimentos */}
            <Card className={cn("rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs", cardEntranceClass, "[animation-delay:70ms]", mobile.moduleCard)}>
                <CardHeader className="pb-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div>
                            <CardTitle className="text-sm font-semibold text-foreground">
                                Módulo de Suprimentos & Compras
                            </CardTitle>
                            <CardDescription className="text-xs text-muted-foreground mt-0.5">
                                Parâmetros de planejamento de demanda, ressuprimento internacional e colchão de estoque.
                            </CardDescription>
                        </div>
                        <Button
                            size="sm"
                            onClick={handleSaveProcurement}
                            disabled={isSavingProcurement}
                            className={cn("group/btn gap-2 shrink-0 h-8", tactilePressClass, mobile.actionButton)}
                        >
                            {isSavingProcurement
                                ? <Spinner size="sm" variant="current" className="motion-safe:animate-pop-in" />
                                : <Save className={cn("h-3.5 w-3.5 transition-transform duration-300", PARETO_EASE_CLASS, "group-hover/btn:scale-110")} />}
                            Salvar Suprimentos
                        </Button>
                    </div>
                </CardHeader>
                <CardContent className="pt-0 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="space-y-1.5">
                            <Label htmlFor="procurement_leadtime" className="text-xs font-medium text-foreground">
                                {t('settingsModules.module.leadTime')}
                            </Label>
                            <div className="relative">
                                <Input
                                    id="procurement_leadtime"
                                    type="number"
                                    value={localConfigs['procurement_leadtime'] || '45'}
                                    onChange={(e) => handleChange('procurement_leadtime', e.target.value)}
                                    className="pr-12 font-mono text-xs tabular-nums h-8"
                                />
                                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground pointer-events-none">
                                    dias
                                </span>
                            </div>
                            <p className="text-[11px] text-muted-foreground">
                                Tempo médio estimado em dias entre a emissão do pedido de compra e o desembaraço alfandegário.
                            </p>
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="procurement_safety_stock" className="text-xs font-medium text-foreground">
                                {t('settingsModules.module.safetyStock')}
                            </Label>
                            <div className="relative">
                                <Input
                                    id="procurement_safety_stock"
                                    type="number"
                                    value={localConfigs['procurement_safety_stock'] || '15'}
                                    onChange={(e) => handleChange('procurement_safety_stock', e.target.value)}
                                    className="pr-10 font-mono text-xs tabular-nums h-8"
                                />
                                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground pointer-events-none">
                                    %
                                </span>
                            </div>
                            <p className="text-[11px] text-muted-foreground">
                                Percentual de segurança adicional sobre o ponto de pedido para absorver variações de consumo.
                            </p>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Simulador de Preço */}
            <Card className={cn("rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs", cardEntranceClass, "[animation-delay:140ms]", mobile.moduleCard)}>
                <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-semibold text-foreground">
                        Taxas Aplicadas ao Simulador de Preço
                    </CardTitle>
                    <CardDescription className="text-xs text-muted-foreground mt-0.5">
                        Valores lidos das configurações da empresa {workspaceLabel}. A edição fica em
                        Taxas &amp; Marketplaces.
                    </CardDescription>
                </CardHeader>
                <CardContent className="pt-0">
                    <div className={cn("p-3.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] space-y-3", mobile.moduleSummary)}>
                        <div className="flex flex-wrap items-center gap-2">
                            <p className="text-xs font-semibold text-foreground">
                                Origem: configurações salvas da empresa
                            </p>
                            <Badge
                                variant={hasStoredRates ? 'secondary' : 'zinc'}
                                size="xs"
                                className={cn("font-mono transition-colors duration-300", PARETO_EASE_CLASS)}
                            >
                                {hasStoredRates ? 'Lido da empresa ativa' : 'Sem valores salvos'}
                            </Badge>
                        </div>
                        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                            {rateSummary.map((rate, index) => (
                                <div
                                    key={rate.key}
                                    style={{ animationDelay: `${200 + index * 55}ms` }}
                                    className={cn("space-y-0.5 motion-safe:animate-enter-smooth")}
                                >
                                    <dt className="text-[11px] text-muted-foreground">{rate.label}</dt>
                                    <dd className="font-mono text-xs font-semibold tabular-nums text-foreground">
                                        {rate.value !== null ? `${rate.value}%` : 'Não configurado'}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                        <p className="text-[11px] text-muted-foreground leading-relaxed">
                            {hasStoredRates
                                ? 'Estes são os parâmetros usados na formação de preço e no DRE desta empresa. Alterações só valem depois de salvas.'
                                : 'Nenhuma taxa foi salva para esta empresa. Os cálculos usam os padrões do sistema até que as taxas sejam configuradas.'}
                        </p>
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}

