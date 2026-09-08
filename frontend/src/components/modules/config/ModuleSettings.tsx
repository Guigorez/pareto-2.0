'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { TrendingUp, ShoppingCart, Calculator, Package, Save, Loader2, Sparkles, ArrowUpRight, HelpCircle } from 'lucide-react'
import { useAppConfigs, useUpdateConfig } from '@/hooks/use-app-config'
import { toast } from 'sonner'
import { useTranslation } from '@/hooks/use-translation'

export function ModuleSettings() {
    const { t } = useTranslation()
    const { data: configs, isLoading } = useAppConfigs()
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
            <div className="flex flex-col items-center justify-center p-16 gap-3">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                <p className="text-xs text-muted-foreground">Carregando parâmetros dos módulos...</p>
            </div>
        )
    }

    return (
        <div className="space-y-6">
            {/* Vendas */}
            <Card className="rounded-xl border border-border bg-card shadow-2xs">
                <CardHeader className="pb-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
                                <TrendingUp className="h-4.5 w-4.5" />
                            </div>
                            <div>
                                <CardTitle className="text-base font-bold text-foreground">
                                    Módulo de Vendas
                                </CardTitle>
                                <CardDescription className="text-xs text-muted-foreground">
                                    Políticas de rentabilidade, markup mínimo e algoritmos de previsão de metas.
                                </CardDescription>
                            </div>
                        </div>
                        <Button
                            size="sm"
                            onClick={handleSaveSales}
                            disabled={isSavingSales}
                            className="gap-2 shrink-0 h-9"
                        >
                            {isSavingSales ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                            Salvar Vendas
                        </Button>
                    </div>
                </CardHeader>
                <CardContent className="pt-0 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="p-3.5 rounded-lg border border-border bg-muted/20 space-y-2">
                            <div className="flex items-center justify-between">
                                <Label htmlFor="sales_min_markup" className="text-xs font-semibold text-foreground">
                                    {t('settingsModules.module.minMarkup')}
                                </Label>
                                <Badge variant="secondary" className="text-[10px] font-mono">
                                    sales_min_markup
                                </Badge>
                            </div>
                            <p className="text-[11px] text-muted-foreground">
                                Limite mínimo de margem operacional exigido na geração de propostas e vendas.
                            </p>
                            <div className="relative">
                                <Input
                                    id="sales_min_markup"
                                    type="number"
                                    value={localConfigs['sales_min_markup'] || '30'}
                                    onChange={(e) => handleChange('sales_min_markup', e.target.value)}
                                    className="pr-10 font-mono text-sm tabular-nums h-9 bg-background"
                                />
                                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground pointer-events-none">
                                    %
                                </span>
                            </div>
                        </div>

                        <div className="p-3.5 rounded-lg border border-border bg-muted/20 space-y-2">
                            <div className="flex items-center justify-between">
                                <Label htmlFor="goalType" className="text-xs font-semibold text-foreground">
                                    {t('settingsModules.module.defaultGoal')}
                                </Label>
                                <Badge variant="outline" className="text-[10px]">
                                    Algoritmo Ativo
                                </Badge>
                            </div>
                            <p className="text-[11px] text-muted-foreground">
                                Modelo de previsão utilizado para cálculo de metas automáticas e sazonalidade.
                            </p>
                            <Input
                                id="goalType"
                                value="Sazonalidade + Crescimento Histórico"
                                disabled
                                className="font-medium text-sm h-9 bg-muted/50 cursor-not-allowed opacity-80"
                            />
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Suprimentos */}
            <Card className="rounded-xl border border-border bg-card shadow-2xs">
                <CardHeader className="pb-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                                <ShoppingCart className="h-4.5 w-4.5" />
                            </div>
                            <div>
                                <CardTitle className="text-base font-bold text-foreground">
                                    Módulo de Suprimentos & Compras
                                </CardTitle>
                                <CardDescription className="text-xs text-muted-foreground">
                                    Parâmetros de planejamento de demanda, ressuprimento internacional e colchão de estoque.
                                </CardDescription>
                            </div>
                        </div>
                        <Button
                            size="sm"
                            onClick={handleSaveProcurement}
                            disabled={isSavingProcurement}
                            className="gap-2 shrink-0 h-9"
                        >
                            {isSavingProcurement ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                            Salvar Suprimentos
                        </Button>
                    </div>
                </CardHeader>
                <CardContent className="pt-0 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="p-3.5 rounded-lg border border-border bg-muted/20 space-y-2">
                            <div className="flex items-center justify-between">
                                <Label htmlFor="procurement_leadtime" className="text-xs font-semibold text-foreground">
                                    {t('settingsModules.module.leadTime')}
                                </Label>
                                <Badge variant="secondary" className="text-[10px] font-mono">
                                    leadtime
                                </Badge>
                            </div>
                            <p className="text-[11px] text-muted-foreground">
                                Tempo médio estimado em dias entre a emissão do pedido de compra e o desembaraço alfandegário.
                            </p>
                            <div className="relative">
                                <Input
                                    id="procurement_leadtime"
                                    type="number"
                                    value={localConfigs['procurement_leadtime'] || '45'}
                                    onChange={(e) => handleChange('procurement_leadtime', e.target.value)}
                                    className="pr-12 font-mono text-sm tabular-nums h-9 bg-background"
                                />
                                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground pointer-events-none">
                                    dias
                                </span>
                            </div>
                        </div>

                        <div className="p-3.5 rounded-lg border border-border bg-muted/20 space-y-2">
                            <div className="flex items-center justify-between">
                                <Label htmlFor="procurement_safety_stock" className="text-xs font-semibold text-foreground">
                                    {t('settingsModules.module.safetyStock')}
                                </Label>
                                <Badge variant="secondary" className="text-[10px] font-mono">
                                    safety_stock
                                </Badge>
                            </div>
                            <p className="text-[11px] text-muted-foreground">
                                Percentual de segurança adicional sobre o ponto de pedido para absorver variações de consumo.
                            </p>
                            <div className="relative">
                                <Input
                                    id="procurement_safety_stock"
                                    type="number"
                                    value={localConfigs['procurement_safety_stock'] || '15'}
                                    onChange={(e) => handleChange('procurement_safety_stock', e.target.value)}
                                    className="pr-10 font-mono text-sm tabular-nums h-9 bg-background"
                                />
                                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground pointer-events-none">
                                    %
                                </span>
                            </div>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Simulador de Preço */}
            <Card className="rounded-xl border border-border bg-card shadow-2xs">
                <CardHeader className="pb-3">
                    <div className="flex items-center gap-2.5">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400">
                            <Calculator className="h-4.5 w-4.5" />
                        </div>
                        <div>
                            <CardTitle className="text-base font-bold text-foreground">
                                Simulador de Preço (Configurações Globais)
                            </CardTitle>
                            <CardDescription className="text-xs text-muted-foreground">
                                Estrutura padrão de custos e impostos aplicada na simulação de precificação de novos SKUs.
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-0">
                    <div className="p-4 rounded-xl border border-dashed border-border bg-muted/15 flex flex-col sm:flex-row items-start sm:items-center gap-3.5">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                            <Package className="h-5 w-5" />
                        </div>
                        <div className="flex-1 space-y-1">
                            <div className="flex items-center gap-2">
                                <p className="text-xs font-semibold text-foreground">
                                    {t('settingsModules.module.financialIntegration')}
                                </p>
                                <Badge variant="outline" className="text-[10px] text-emerald-600 dark:text-emerald-400 border-emerald-500/20 bg-emerald-500/5">
                                    Ativo
                                </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground leading-relaxed">
                                {t('settingsModules.module.financialIntegrationDesc')}
                            </p>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}

