'use client'

import React, { useState } from 'react'
import {
    Sparkles,
    History,
    TrendingUp,
    AlertTriangle,
    CheckCircle2,
    Clock,
    User,
    Bot,
    Plus,
    X,
    Layers,
    SlidersHorizontal,
    PackageCheck,
    Megaphone,
    RefreshCw
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
    useGoalActivityLogs,
    useGoalAiInsights,
    createGoalActivityLog,
    generateFreshGoalAiInsights
} from '@/hooks/use-sales'
import { type LunetaProduct, type LunetaPeriod } from './LunetaTable'

interface LunetaSidePanelProps {
    selectedPeriod: string
    selectedSku: string | null
    onSelectSku: (sku: string | null) => void
    products: LunetaProduct[]
    periods: LunetaPeriod[]
    currentPeriodNumber?: number
    performanceData?: any
    onOpenSimulator?: (sku: string) => void
}

export function LunetaSidePanel({
    selectedPeriod,
    selectedSku,
    onSelectSku,
    products,
    periods,
    currentPeriodNumber,
    performanceData,
    onOpenSimulator
}: LunetaSidePanelProps) {
    const [globalTab, setGlobalTab] = useState<'ai' | 'logs'>('ai')
    const [skuTab, setSkuTab] = useState<'ai' | 'logs' | 'metrics'>('ai')
    const [noteInput, setNoteInput] = useState('')
    const [isAddingNote, setIsAddingNote] = useState(false)
    const [isRegeneratingAi, setIsRegeneratingAi] = useState(false)

    // Data hooks
    const { data: logs = [], refetch: refetchLogs, isLoading: isLoadingLogs } = useGoalActivityLogs(
        selectedPeriod,
        selectedSku || undefined
    )
    const { data: aiInsights, isLoading: isLoadingAi, refetch: refetchAi, isFetching: isFetchingAi } = useGoalAiInsights(selectedPeriod)

    const handleGenerateFreshReport = async () => {
        try {
            setIsRegeneratingAi(true)
            await generateFreshGoalAiInsights(selectedPeriod)
            await refetchAi()
        } catch (err) {
            console.error('Failed to generate fresh report:', err)
        } finally {
            setIsRegeneratingAi(false)
        }
    }

    // Selected product reference
    const focusedProduct = products.find((p) => p.sku === selectedSku)

    // Selected product performance
    const focusedPerf = performanceData?.products?.find((pr: any) => pr.product_code?.trim() === selectedSku?.trim())
    const totalRealVol = focusedPerf?.periods?.reduce((sum: number, per: any) => sum + (per.real_vol || 0), 0) || 0
    const targetVol = focusedProduct?.targetVolume || 0
    const progressPct = targetVol > 0 ? (totalRealVol / targetVol) * 100 : 0

    // Specific AI insight for selected SKU (with trim safety)
    const cleanSku = selectedSku ? selectedSku.trim() : null
    const skuAi = cleanSku && aiInsights?.micro
        ? (aiInsights.micro[cleanSku] || aiInsights.micro[selectedSku!] || Object.entries(aiInsights.micro).find(([k]) => k.trim() === cleanSku)?.[1])
        : null

    const handleAddNote = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!noteInput.trim()) return

        try {
            await createGoalActivityLog(selectedPeriod, {
                sku: selectedSku || undefined,
                product_name: focusedProduct?.name || undefined,
                week_number: currentPeriodNumber,
                action_type: 'note',
                author: 'Matheus',
                description: noteInput.trim()
            })
            setNoteInput('')
            setIsAddingNote(false)
            refetchLogs()
        } catch (error) {
            console.error('Failed to add note log:', error)
        }
    }

    return (
        <div className="flex flex-col h-full bg-card border border-border rounded-lg shadow-2xs overflow-hidden min-h-[420px] md:min-h-[580px]">
            {/* ── Top Header of Side Panel ── */}
            {focusedProduct ? (
                /* Focused SKU Header */
                <div className="p-4 bg-muted/20 border-b border-border space-y-2.5 shrink-0">
                    <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                            <h4 className="text-xs font-bold text-foreground truncate" title={focusedProduct.name}>
                                {focusedProduct.name}
                            </h4>
                        </div>
                        <button
                            onClick={() => onSelectSku(null)}
                            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors cursor-pointer"
                            title="Voltar para visão global"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>

                    {/* Quick Stats Bar */}
                    <div className="flex items-center justify-between text-[11px] font-mono pt-1.5 border-t border-border/60 text-muted-foreground">
                        <div>
                            Estoque: <strong className="text-foreground">{focusedProduct.stock ?? 0} un</strong>
                        </div>
                        <div>
                            Cobertura:{' '}
                            <strong className={cn(focusedProduct.coverageDays && focusedProduct.coverageDays < 30 ? 'text-amber-600 font-bold' : 'text-foreground')}>
                                {focusedProduct.coverageDays !== undefined
                                    ? (focusedProduct.coverageDays > 998 ? '+999d' : `${Math.round(focusedProduct.coverageDays)}d`)
                                    : '—'}
                            </strong>
                        </div>
                        <div>
                            Progresso: <strong className="text-emerald-600">{progressPct.toFixed(0)}%</strong>
                        </div>
                    </div>

                    {/* SKU Sub-tabs */}
                    <div className="flex items-center rounded-lg border border-border bg-muted/40 p-0.5 mt-2">
                        <button
                            type="button"
                            onClick={() => setSkuTab('ai')}
                            className={cn(
                                'flex-1 flex items-center justify-center gap-1.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer',
                                skuTab === 'ai' ? 'bg-white text-foreground shadow-2xs' : 'text-muted-foreground hover:text-foreground'
                            )}
                        >
                            <Sparkles className="w-3 h-3 text-purple-600" />
                            Diagnóstico IA
                        </button>
                        <button
                            type="button"
                            onClick={() => setSkuTab('logs')}
                            className={cn(
                                'flex-1 flex items-center justify-center gap-1.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer',
                                skuTab === 'logs' ? 'bg-white text-foreground shadow-2xs' : 'text-muted-foreground hover:text-foreground'
                            )}
                        >
                            <History className="w-3 h-3" />
                            Histórico
                            {logs.length > 0 && (
                                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-muted font-mono">
                                    {logs.length}
                                </span>
                            )}
                        </button>
                        <button
                            type="button"
                            onClick={() => setSkuTab('metrics')}
                            className={cn(
                                'flex-1 flex items-center justify-center gap-1.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer',
                                skuTab === 'metrics' ? 'bg-white text-foreground shadow-2xs' : 'text-muted-foreground hover:text-foreground'
                            )}
                        >
                            <TrendingUp className="w-3 h-3" />
                            Métricas
                        </button>
                    </div>
                </div>
            ) : (
                /* Global / Macro Header */
                <div className="p-4 bg-muted/20 border-b border-border space-y-2.5 shrink-0">
                    <div className="flex items-center justify-between">
                        <div>
                            <h4 className="text-xs font-bold tracking-tight text-foreground font-display">
                                Torre de Inteligência & Auditoria
                            </h4>
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                                Análise global da empresa e registro de decisões
                            </p>
                        </div>
                    </div>

                    {/* Global Sub-tabs */}
                    <div className="flex items-center rounded-lg border border-border bg-muted/40 p-0.5">
                        <button
                            type="button"
                            onClick={() => setGlobalTab('ai')}
                            className={cn(
                                'flex-1 flex items-center justify-center gap-1.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer',
                                globalTab === 'ai' ? 'bg-white text-foreground shadow-2xs' : 'text-muted-foreground hover:text-foreground'
                            )}
                        >
                            <Sparkles className="w-3.5 h-3.5 text-purple-600" />
                            Copiloto Guilhermina
                        </button>
                        <button
                            type="button"
                            onClick={() => setGlobalTab('logs')}
                            className={cn(
                                'flex-1 flex items-center justify-center gap-1.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer',
                                globalTab === 'logs' ? 'bg-white text-foreground shadow-2xs' : 'text-muted-foreground hover:text-foreground'
                            )}
                        >
                            <History className="w-3.5 h-3.5" />
                            Log de Atividade
                            {logs.length > 0 && (
                                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-muted font-mono">
                                    {logs.length}
                                </span>
                            )}
                        </button>
                    </div>
                </div>
            )}

            {/* ── Body Content of Side Panel ── */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {focusedProduct ? (
                    /* ════════════════ SKU FOCUSED VIEW ════════════════ */
                    skuTab === 'ai' ? (
                        <div className="space-y-4 animate-in fade-in duration-200">
                            {/* AI Tactical Recommendation Card */}
                            <div className="bg-purple-500/5 border border-purple-500/20 rounded-lg p-3.5 space-y-2.5">
                                <div className="flex items-center justify-between">
                                    <span className="flex items-center gap-1.5 text-xs font-bold text-purple-700 dark:text-purple-400">
                                        <Sparkles className="w-3.5 h-3.5" />
                                        {skuAi?.recommendation_badge || 'Recomendação Tática'}
                                    </span>
                                    <span className="text-[10px] font-semibold text-purple-600 bg-purple-100 px-2 py-0.5 rounded-full">
                                        IA Guilhermina
                                    </span>
                                </div>

                                {(isRegeneratingAi || isFetchingAi) && (
                                    <div className="text-[11px] text-purple-600 flex items-center gap-1.5 bg-purple-100/60 p-2 rounded-md animate-pulse">
                                        <Sparkles className="w-3.5 h-3.5 animate-spin shrink-0" />
                                        <span>Guilhermina analisando compras, estoque e metas...</span>
                                    </div>
                                )}

                                <h5 className="text-xs font-semibold text-foreground">
                                    {skuAi?.recommendation_action || 'Estratégia Recomendada para o Período'}
                                </h5>
                                <p className="text-xs text-muted-foreground leading-relaxed">
                                    {skuAi?.recommendation_detail ||
                                        `O SKU ${focusedProduct.sku} está com ${progressPct.toFixed(0)}% da meta de volume atingida. Ajuste os preços por marketplace para equilibrar tração de vendas e margem líquida.`}
                                </p>

                                {/* Supply Chain & Spend Margin Intelligence */}
                                {(skuAi?.supply_status || skuAi?.spend_margin_action) && (
                                    <div className="pt-2 border-t border-purple-500/20 space-y-1.5 text-[11px]">
                                        {skuAi.supply_status && (
                                            <div className="flex items-start gap-1.5 text-muted-foreground">
                                                <PackageCheck className="w-3.5 h-3.5 text-purple-600 shrink-0 mt-0.5" />
                                                <span>
                                                    <strong className="text-foreground font-semibold">Suprimentos:</strong> {skuAi.supply_status}
                                                </span>
                                            </div>
                                        )}
                                        {skuAi.spend_margin_action && (
                                            <div className="flex items-start gap-1.5 text-muted-foreground">
                                                <Megaphone className="w-3.5 h-3.5 text-purple-600 shrink-0 mt-0.5" />
                                                <span>
                                                    <strong className="text-foreground font-semibold">Ads / Spend:</strong> {skuAi.spend_margin_action}
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {onOpenSimulator && (
                                    <Button
                                        size="sm"
                                        onClick={() => onOpenSimulator(focusedProduct.sku)}
                                        className="w-full h-7 text-xs bg-purple-600 hover:bg-purple-700 text-white rounded-md shadow-2xs gap-1.5 mt-1 cursor-pointer font-medium"
                                    >
                                        <SlidersHorizontal className="w-3 h-3" />
                                        Simular Preço & Margem
                                    </Button>
                                )}

                                {/* Timestamp / Cache Info Footer */}
                                {aiInsights?.metadata?.generated_at && (
                                    <div className="pt-2 border-t border-purple-500/15 flex items-center justify-between text-[10px] text-muted-foreground">
                                        <span className="flex items-center gap-1">
                                            <Clock className="w-3 h-3 text-purple-600" />
                                            {aiInsights.metadata.generated_by === 'cron_8am' ? 'Rotina Diária (08h)' : 'Atualizado'}: {aiInsights.metadata.generated_at}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={handleGenerateFreshReport}
                                            disabled={isRegeneratingAi || isFetchingAi}
                                            className="text-purple-600 hover:text-purple-800 font-semibold cursor-pointer disabled:opacity-50 flex items-center gap-1 hover:underline"
                                        >
                                            <RefreshCw className={cn("w-2.5 h-2.5", (isRegeneratingAi || isFetchingAi) && "animate-spin")} />
                                            Novo Diagnóstico
                                        </button>
                                    </div>
                                )}
                            </div>

                            {/* Stock & Run-Rate Projections */}
                            <div className="bg-card border border-border rounded-lg p-3 space-y-2 text-xs">
                                <span className="font-semibold text-foreground flex items-center gap-1.5">
                                    <Layers className="w-3.5 h-3.5 text-muted-foreground" />
                                    Diagnóstico de Cobertura
                                </span>
                                <div className="space-y-1.5 text-muted-foreground font-mono text-[11px]">
                                    <div className="flex items-center justify-between">
                                        <span>Estoque Físico:</span>
                                        <span className="font-semibold text-foreground">{focusedProduct.stock ?? 0} un</span>
                                    </div>
                                    <div className="flex items-center justify-between">
                                        <span>Vendas no Mês:</span>
                                        <span className="font-semibold text-emerald-600">{totalRealVol} un</span>
                                    </div>
                                    <div className="flex items-center justify-between">
                                        <span>Ritmo Médio:</span>
                                        <span className="font-semibold text-foreground">
                                            {(totalRealVol / Math.max(1, (currentPeriodNumber || 1) * 7)).toFixed(1)} un/dia
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ) : skuTab === 'logs' ? (
                        /* SKU Logs / Audit Trail */
                        <div className="space-y-3 animate-in fade-in duration-200">
                            {/* Add Note Button / Input */}
                            {!isAddingNote ? (
                                <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setIsAddingNote(true)}
                                    className="w-full h-7 text-xs border-dashed gap-1.5 text-muted-foreground hover:text-foreground cursor-pointer"
                                >
                                    <Plus className="w-3 h-3" />
                                    Registrar Observação de Preço
                                </Button>
                            ) : (
                                <form onSubmit={handleAddNote} className="space-y-2 p-2.5 border border-border rounded-lg bg-muted/20">
                                    <textarea
                                        value={noteInput}
                                        onChange={(e) => setNoteInput(e.target.value)}
                                        placeholder="Ex: Baixamos R$ 10 no Mercado Livre para reagir ao concorrente X..."
                                        className="w-full p-2 text-xs border border-border rounded-md bg-white text-foreground outline-none resize-none h-16 placeholder:text-muted-foreground"
                                        autoFocus
                                    />
                                    <div className="flex items-center justify-end gap-1.5">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => {
                                                setIsAddingNote(false)
                                                setNoteInput('')
                                            }}
                                            className="h-6 px-2 text-[11px]"
                                        >
                                            Cancelar
                                        </Button>
                                        <Button
                                            type="submit"
                                            size="sm"
                                            disabled={!noteInput.trim()}
                                            className="h-6 px-2.5 text-[11px] bg-zinc-900 text-white hover:bg-zinc-800"
                                        >
                                            Salvar Nota
                                        </Button>
                                    </div>
                                </form>
                            )}

                            {/* Logs Timeline */}
                            {isLoadingLogs ? (
                                <div className="py-6 text-center text-xs text-muted-foreground animate-pulse">
                                    Carregando histórico...
                                </div>
                            ) : logs.length === 0 ? (
                                <div className="py-8 text-center text-xs text-muted-foreground space-y-1">
                                    <Clock className="w-5 h-5 mx-auto text-muted-foreground/50" />
                                    <p className="font-medium text-foreground">Nenhuma alteração registrada</p>
                                    <p className="text-[11px]">As alterações de preços e margens serão gravadas aqui automaticamente ao salvar a meta.</p>
                                </div>
                            ) : (
                                <div className="space-y-2.5">
                                    {logs.map((log) => (
                                        <div
                                            key={log.id}
                                            className="p-2.5 bg-muted/10 border border-border rounded-lg space-y-1 text-xs"
                                        >
                                            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                                                <span className="flex items-center gap-1 font-medium text-foreground">
                                                    {log.author.includes('IA') || log.author.includes('Guilhermina') ? (
                                                        <Bot className="w-3 h-3 text-purple-600" />
                                                    ) : (
                                                        <User className="w-3 h-3 text-blue-600" />
                                                    )}
                                                    {log.author}
                                                </span>
                                                <span className="font-mono">
                                                    {new Date(log.created_at).toLocaleDateString('pt-BR', {
                                                        day: '2-digit',
                                                        month: '2-digit',
                                                        hour: '2-digit',
                                                        minute: '2-digit'
                                                    })}
                                                </span>
                                            </div>
                                            <p className="text-xs text-foreground font-medium leading-tight">
                                                {log.description || `${log.action_type}: ${log.old_value} ➔ ${log.new_value}`}
                                            </p>
                                            {log.week_number && (
                                                <span className="inline-block text-[9px] font-bold bg-muted px-1.5 py-0.2 rounded text-muted-foreground font-mono">
                                                    Período P{log.week_number}
                                                </span>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    ) : (
                        /* SKU Metrics Breakdown */
                        <div className="space-y-3 animate-in fade-in duration-200 text-xs">
                            <div className="bg-card border border-border rounded-lg p-3 space-y-2">
                                <span className="font-semibold text-foreground">Distribuição Semanal</span>
                                <div className="space-y-1.5 font-mono text-[11px]">
                                    {periods.map((period) => {
                                        const planVol = Math.floor(targetVol / periods.length)
                                        const pPerf = focusedPerf?.periods?.find((p: any) => p.period === period.number)
                                        const realVol = pPerf?.real_vol || 0
                                        const isCurrent = period.number === currentPeriodNumber

                                        return (
                                            <div
                                                key={period.number}
                                                className={cn(
                                                    'flex items-center justify-between p-1.5 rounded',
                                                    isCurrent ? 'bg-blue-50/50 border border-blue-200' : 'hover:bg-muted/30'
                                                )}
                                            >
                                                <span className="font-medium text-foreground">
                                                    P{period.number} {isCurrent && <span className="text-[9px] text-blue-700 font-bold">(Atual)</span>}
                                                </span>
                                                <span className="text-muted-foreground">
                                                    Real: <strong className="text-foreground">{realVol}</strong> / Meta: {planVol} un
                                                </span>
                                            </div>
                                        )
                                    })}
                                </div>
                            </div>
                        </div>
                    )
                ) : (
                    /* ════════════════ GLOBAL / MACRO VIEW ════════════════ */
                    globalTab === 'ai' ? (
                        <div className="space-y-4 animate-in fade-in duration-200">
                            {/* Executive Health Card */}
                            <div className="bg-purple-500/5 border border-purple-500/20 rounded-lg p-3.5 space-y-2.5">
                                <div className="flex items-center justify-between">
                                    <span className="flex items-center gap-1.5 text-xs font-bold text-purple-700 dark:text-purple-400">
                                        <Sparkles className="w-3.5 h-3.5" />
                                        Diagnóstico Executivo da Guilhermina
                                    </span>
                                    {aiInsights?.macro?.health_score !== undefined && (
                                        <span className="text-[10px] font-bold text-purple-700 bg-purple-100 px-2 py-0.5 rounded-full font-mono">
                                            Score {aiInsights.macro.health_score}/100
                                        </span>
                                    )}
                                </div>

                                {(isRegeneratingAi || isFetchingAi) && (
                                    <div className="text-[11px] text-purple-600 flex items-center gap-1.5 bg-purple-100/60 p-2 rounded-md animate-pulse">
                                        <Sparkles className="w-3.5 h-3.5 animate-spin shrink-0" />
                                        <span>Guilhermina analisando ciclo de metas e sortimento...</span>
                                    </div>
                                )}

                                <h5 className="text-xs font-semibold text-foreground">
                                    {aiInsights?.macro?.headline || 'Acompanhamento do Ciclo de Metas'}
                                </h5>
                                <p className="text-xs text-muted-foreground leading-relaxed">
                                    {aiInsights?.macro?.summary ||
                                        'Acompanhe o ritmo de vendas consolidado e as oportunidades de captura de margem nos SKUs mais acelerados.'}
                                </p>

                                {/* Timestamp / Cache Info Footer */}
                                {aiInsights?.metadata?.generated_at && (
                                    <div className="pt-2 border-t border-purple-500/15 flex items-center justify-between text-[10px] text-muted-foreground">
                                        <span className="flex items-center gap-1">
                                            <Clock className="w-3 h-3 text-purple-600" />
                                            {aiInsights.metadata.generated_by === 'cron_8am' ? 'Rotina Diária (08h)' : 'Atualizado'}: {aiInsights.metadata.generated_at}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={handleGenerateFreshReport}
                                            disabled={isRegeneratingAi || isFetchingAi}
                                            className="text-purple-600 hover:text-purple-800 font-semibold cursor-pointer disabled:opacity-50 flex items-center gap-1 hover:underline"
                                        >
                                            <RefreshCw className={cn("w-2.5 h-2.5", (isRegeneratingAi || isFetchingAi) && "animate-spin")} />
                                            Gerar Novo
                                        </button>
                                    </div>
                                )}
                            </div>

                            {/* Top Opportunities */}
                            {aiInsights?.macro?.top_opportunities && aiInsights.macro.top_opportunities.length > 0 && (
                                <div className="bg-card border border-border rounded-lg p-3 space-y-2 text-xs">
                                    <span className="font-semibold text-emerald-600 flex items-center gap-1.5">
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        Oportunidades de Subir Margem
                                    </span>
                                    <div className="space-y-1.5">
                                        {aiInsights.macro.top_opportunities.map((item) => (
                                            <button
                                                key={item.sku}
                                                onClick={() => onSelectSku(item.sku)}
                                                className="w-full flex items-center justify-between p-1.5 rounded-md hover:bg-muted/40 transition-colors text-left group cursor-pointer"
                                            >
                                                <div className="flex-1 min-w-0 pr-2">
                                                    <p className="font-medium text-foreground truncate text-[11px]">{item.name}</p>
                                                    <span className="text-[10px] text-muted-foreground font-mono">SKU: {item.sku}</span>
                                                </div>
                                                <span className="text-xs font-bold text-emerald-600 font-mono">
                                                    +{item.pct}%
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Risk Alerts */}
                            {aiInsights?.macro?.alerts && aiInsights.macro.alerts.length > 0 && (
                                <div className="bg-card border border-border rounded-lg p-3 space-y-2 text-xs">
                                    <span className="font-semibold text-amber-600 flex items-center gap-1.5">
                                        <AlertTriangle className="w-3.5 h-3.5" />
                                        Atenção: Ritmo Abaixo do Alvo
                                    </span>
                                    <div className="space-y-1.5">
                                        {aiInsights.macro.alerts.map((item) => (
                                            <button
                                                key={item.sku}
                                                onClick={() => onSelectSku(item.sku)}
                                                className="w-full flex items-center justify-between p-1.5 rounded-md hover:bg-muted/40 transition-colors text-left group cursor-pointer"
                                            >
                                                <div className="flex-1 min-w-0 pr-2">
                                                    <p className="font-medium text-foreground truncate text-[11px]">{item.name}</p>
                                                    <span className="text-[10px] text-muted-foreground font-mono">SKU: {item.sku}</span>
                                                </div>
                                                <span className="text-xs font-bold text-amber-600 font-mono">
                                                    {item.pct}%
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    ) : (
                        /* Global Activity Logs Timeline */
                        <div className="space-y-3 animate-in fade-in duration-200">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-foreground">Últimas Alterações</span>
                                <span className="text-[10px] text-muted-foreground font-mono">{logs.length} registros</span>
                            </div>

                            {isLoadingLogs ? (
                                <div className="py-6 text-center text-xs text-muted-foreground animate-pulse">
                                    Carregando histórico...
                                </div>
                            ) : logs.length === 0 ? (
                                <div className="py-8 text-center text-xs text-muted-foreground space-y-1">
                                    <Clock className="w-5 h-5 mx-auto text-muted-foreground/50" />
                                    <p className="font-medium text-foreground">Nenhuma alteração registrada ainda</p>
                                    <p className="text-[11px]">Quando você alterar preços ou metas e salvar, todas as modificações ficarão auditadas aqui.</p>
                                </div>
                            ) : (
                                <div className="space-y-2.5">
                                    {logs.map((log) => (
                                        <div
                                            key={log.id}
                                            onClick={() => log.sku && onSelectSku(log.sku)}
                                            className="p-2.5 bg-muted/10 border border-border rounded-lg space-y-1 text-xs hover:border-slate-300 transition-colors cursor-pointer"
                                        >
                                            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                                                <span className="flex items-center gap-1 font-medium text-foreground">
                                                    {log.author.includes('IA') || log.author.includes('Guilhermina') ? (
                                                        <Bot className="w-3 h-3 text-purple-600" />
                                                    ) : (
                                                        <User className="w-3 h-3 text-blue-600" />
                                                    )}
                                                    {log.author}
                                                </span>
                                                <span className="font-mono">
                                                    {new Date(log.created_at).toLocaleDateString('pt-BR', {
                                                        day: '2-digit',
                                                        month: '2-digit',
                                                        hour: '2-digit',
                                                        minute: '2-digit'
                                                    })}
                                                </span>
                                            </div>
                                            {log.product_name && (
                                                <p className="font-semibold text-foreground truncate text-[11px]">
                                                    {log.product_name}
                                                </p>
                                            )}
                                            <p className="text-xs text-muted-foreground leading-tight">
                                                {log.description || `${log.action_type}: ${log.old_value} ➔ ${log.new_value}`}
                                            </p>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )
                )}
            </div>
        </div>
    )
}
