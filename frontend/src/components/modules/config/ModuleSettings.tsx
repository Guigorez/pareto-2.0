'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { TrendingUp, ShoppingCart, Calculator, Package, Save, Loader2 } from 'lucide-react'
import { useAppConfigs, useUpdateConfig } from '@/hooks/use-app-config'
import { toast } from 'sonner'

export function ModuleSettings() {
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

    const handleSaveSales = async () => {
        try {
            await updateConfig.mutateAsync({
                key: 'sales_min_markup',
                value: localConfigs['sales_min_markup'] || "30",
                description: 'Markup mínimo desejado para vendas (%)'
            })
            toast.success('Configurações de Vendas salvas')
        } catch (error) {
            toast.error('Erro ao salvar configurações de vendas')
        }
    }

    const handleSaveProcurement = async () => {
        try {
            const keys = ['procurement_leadtime', 'procurement_safety_stock']
            for (const key of keys) {
                await updateConfig.mutateAsync({
                    key,
                    value: localConfigs[key] || "0",
                    description: key === 'procurement_leadtime' ? 'Lead time médio de importação (dias)' : 'Estoque de segurança (%)'
                })
            }
            toast.success('Configurações de Suprimentos salvas')
        } catch (error) {
            toast.error('Erro ao salvar configurações de suprimentos')
        }
    }

    if (isLoading) {
        return (
            <div className="flex items-center justify-center p-12">
                <Loader2 className="h-8 w-8 animate-spin text-slate-400 dark:text-white/40" />
            </div>
        )
    }

    return (
        <div className="space-y-6">
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-slate-900 dark:text-[#ededed] font-bold">
                        <TrendingUp className="h-5 w-5 text-primary" />
                        Módulo de Vendas
                    </CardTitle>
                    <CardDescription>
                        Configurações de precificação e análise de desempenho.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                            <Label htmlFor="sales_min_markup" className="text-slate-700 font-semibold">Markup Mínimo Desejado (%)</Label>
                            <Input
                                id="sales_min_markup"
                                type="number"
                                value={localConfigs['sales_min_markup'] || '30'}
                                onChange={(e) => handleChange('sales_min_markup', e.target.value)}
                                className="bg-slate-50 dark:bg-[#0a0a0a]/50"
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="goalType" className="text-slate-700 font-semibold">Cálculo de Meta Padrão</Label>
                            <Input id="goalType" value="Sazonalidade + Crescimento" disabled className="bg-slate-200 dark:bg-white/[0.04]" />
                        </div>
                    </div>
                    <div className="flex justify-end pt-2">
                        <Button size="sm" onClick={handleSaveSales} disabled={updateConfig.isPending} className="gap-2">
                            {updateConfig.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
                            Salvar Vendas
                        </Button>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-slate-900 dark:text-[#ededed] font-bold">
                        <ShoppingCart className="h-5 w-5 text-primary" />
                        Módulo de Suprimentos
                    </CardTitle>
                    <CardDescription>
                        Parâmetros de importação e pedidos de compra.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                            <Label htmlFor="procurement_leadtime" className="text-slate-700 font-semibold">Lead Time Médio (Dias)</Label>
                            <Input
                                id="procurement_leadtime"
                                type="number"
                                value={localConfigs['procurement_leadtime'] || '45'}
                                onChange={(e) => handleChange('procurement_leadtime', e.target.value)}
                                className="bg-slate-50 dark:bg-[#0a0a0a]/50"
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="procurement_safety_stock" className="text-slate-700 font-semibold">Estoque de Segurança (%)</Label>
                            <Input
                                id="procurement_safety_stock"
                                type="number"
                                value={localConfigs['procurement_safety_stock'] || '15'}
                                onChange={(e) => handleChange('procurement_safety_stock', e.target.value)}
                                className="bg-slate-50 dark:bg-[#0a0a0a]/50"
                            />
                        </div>
                    </div>
                    <div className="flex justify-end pt-2">
                        <Button size="sm" onClick={handleSaveProcurement} disabled={updateConfig.isPending} className="gap-2">
                            {updateConfig.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
                            Salvar Suprimentos
                        </Button>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-slate-900 dark:text-[#ededed] font-bold">
                        <Calculator className="h-5 w-5 text-primary" />
                        Simulador de Preço (Config Default)
                    </CardTitle>
                    <CardDescription>
                        Componentes de custo que alimentam o simulador de preço de SKU.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="p-4 border border-dashed rounded-lg bg-slate-50 dark:bg-[#0a0a0a] flex items-center gap-3 border-slate-100 dark:border-white/[0.08]">
                        <Package className="h-8 w-8 text-slate-400 dark:text-white/40" />
                        <div>
                            <p className="text-sm font-semibold text-slate-700">Integração Financeira Ativa</p>
                            <p className="text-xs text-slate-500 dark:text-white/50 mt-1">As taxas de impostos e marketing são puxadas automaticamente da aba 'Financeiro' para garantir consistência entre o DRE e as simulações individuais de produto.</p>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}
