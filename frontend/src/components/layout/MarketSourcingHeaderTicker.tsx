'use client'

import React, { useState, useEffect, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { 
    DollarSign, 
    ArrowUpRight, 
    ArrowDownRight,
    Moon,
    Coffee,
    Briefcase,
    Sun,
    Ship,
    Zap,
    Calendar,
    MessageSquare
} from 'lucide-react'
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

interface UsdBrlResponse {
    USDBRL: {
        code: string
        codein: string
        name: string
        high: string
        low: string
        varBid: string
        pctChange: string
        bid: string
        ask: string
        timestamp: string
        create_date: string
    }
}

async function fetchUsdBrlQuote(): Promise<UsdBrlResponse['USDBRL']> {
    const res = await fetch('https://economia.awesomeapi.com.br/last/USD-BRL', {
        headers: { 'Accept': 'application/json' },
        cache: 'no-store'
    })
    if (!res.ok) {
        throw new Error('Falha ao obter cotação do dólar')
    }
    const data: UsdBrlResponse = await res.json()
    return data.USDBRL
}

export function MarketSourcingHeaderTicker() {
    // 1. Live Beijing / China Clock
    const [now, setNow] = useState<Date | null>(null)

    useEffect(() => {
        setNow(new Date())
        const timer = setInterval(() => {
            setNow(new Date())
        }, 1000)
        return () => clearInterval(timer)
    }, [])

    // 2. Query USD/BRL
    const { data: dollarQuote, isLoading: isLoadingDollar } = useQuery({
        queryKey: ['usd-brl-quote'],
        queryFn: fetchUsdBrlQuote,
        refetchInterval: 60_000, // 1 min
        staleTime: 30_000,
        retry: 2,
    })

    // China Time details
    const chinaTimeInfo = useMemo(() => {
        if (!now) return null

        try {
            const timeFormatter = new Intl.DateTimeFormat('pt-BR', {
                timeZone: 'Asia/Shanghai',
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
                hour12: false
            })

            const weekdayFormatter = new Intl.DateTimeFormat('pt-BR', {
                timeZone: 'Asia/Shanghai',
                weekday: 'short'
            })

            const hourFormatter = new Intl.DateTimeFormat('pt-BR', {
                timeZone: 'Asia/Shanghai',
                hour: 'numeric',
                hour12: false
            })

            const minuteFormatter = new Intl.DateTimeFormat('pt-BR', {
                timeZone: 'Asia/Shanghai',
                minute: 'numeric'
            })

            const timeStr = timeFormatter.format(now)
            const shortTimeStr = timeStr.substring(0, 5)
            const weekday = weekdayFormatter.format(now).replace('.', '').toUpperCase()
            
            const hour = parseInt(hourFormatter.format(now), 10)
            const minute = parseInt(minuteFormatter.format(now), 10)
            const totalMinutes = hour * 60 + minute

            let status: 'open' | 'lunch' | 'extended' | 'closed' = 'closed'
            let statusLabel = 'Fora de Expediente'
            let statusBadge = 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700'
            let dotColor = 'bg-zinc-400'
            let hint = 'Fábricas e escritórios na China fechados (noite/madrugada).'

            const isWeekend = weekday === 'SÁB' || weekday === 'DOM' || weekday === 'SAB'

            if (isWeekend) {
                status = 'closed'
                statusLabel = 'Fim de Semana'
                statusBadge = 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                dotColor = 'bg-amber-500'
                hint = 'Fim de semana na China. Atendimento de fábricas somente sob plantão.'
            } else if (totalMinutes >= 540 && totalMinutes < 720) {
                // 09:00 - 12:00
                status = 'open'
                statusLabel = 'Expediente Ativo'
                statusBadge = 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                dotColor = 'bg-emerald-500'
                hint = 'Expediente comercial ativo (Manhã). Fábricas e agentes online no WeChat!'
            } else if (totalMinutes >= 720 && totalMinutes < 810) {
                // 12:00 - 13:30
                status = 'lunch'
                statusLabel = 'Almoço na China'
                statusBadge = 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                dotColor = 'bg-amber-500'
                hint = 'Horário de almoço na China (12h - 13h30). Respostas podem demorar um pouco.'
            } else if (totalMinutes >= 810 && totalMinutes < 1080) {
                // 13:30 - 18:00
                status = 'open'
                statusLabel = 'Expediente Ativo'
                statusBadge = 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                dotColor = 'bg-emerald-500'
                hint = 'Expediente comercial ativo (Tarde). Fábricas e despachantes em plena operação!'
            } else if (totalMinutes >= 1080 && totalMinutes < 1260) {
                // 18:00 - 21:00
                status = 'extended'
                statusLabel = 'Plantão / Noite'
                statusBadge = 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20'
                dotColor = 'bg-blue-500'
                hint = 'Início da noite na China. Vendedores comerciais ainda checam mensagens.'
            }

            return {
                timeStr,
                shortTimeStr,
                weekday,
                hour,
                status,
                statusLabel,
                statusBadge,
                dotColor,
                hint
            }
        } catch (e) {
            return null
        }
    }, [now])

    // Dollar formatting
    const dollarInfo = useMemo(() => {
        if (!dollarQuote) return null
        const bid = parseFloat(dollarQuote.bid)
        const ask = parseFloat(dollarQuote.ask)
        const high = parseFloat(dollarQuote.high)
        const low = parseFloat(dollarQuote.low)
        const pctChange = parseFloat(dollarQuote.pctChange)
        const isPositive = pctChange >= 0

        return {
            bid: bid.toFixed(4),
            shortBid: bid.toFixed(2),
            ask: ask.toFixed(4),
            high: high.toFixed(4),
            low: low.toFixed(4),
            pctChange: (isPositive ? '+' : '') + pctChange.toFixed(2) + '%',
            isPositive,
            date: dollarQuote.create_date
        }
    }, [dollarQuote])

    return (
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            
            {/* ── 1. USD / BRL Live Ticker ── */}
            <Tooltip>
                <TooltipTrigger asChild>
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border/80 bg-muted/20 hover:bg-muted/40 transition-colors cursor-pointer text-xs shadow-2xs group">
                        <div className="w-4 h-4 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
                            <DollarSign className="w-2.5 h-2.5 text-emerald-600 dark:text-emerald-400" />
                        </div>

                        <div className="flex items-center gap-1 font-mono">
                            <span className="text-[11px] font-bold text-foreground tabular-nums">
                                {dollarInfo ? `R$ ${dollarInfo.shortBid}` : (isLoadingDollar ? '---' : 'R$ 5.60')}
                            </span>

                            {dollarInfo && (
                                <span className={cn(
                                    "text-[10px] font-semibold flex items-center tabular-nums px-1 py-0.2 rounded",
                                    dollarInfo.isPositive 
                                        ? "text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40" 
                                        : "text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40"
                                )}>
                                    {dollarInfo.isPositive ? (
                                        <ArrowUpRight className="w-2.5 h-2.5 mr-0.5" />
                                    ) : (
                                        <ArrowDownRight className="w-2.5 h-2.5 mr-0.5" />
                                    )}
                                    {dollarInfo.pctChange}
                                </span>
                            )}
                        </div>
                    </div>
                </TooltipTrigger>
                <TooltipContent side="bottom" align="center" sideOffset={6} className="p-3.5 max-w-xs space-y-2 bg-popover text-popover-foreground border-border shadow-md rounded-xl">
                    <div className="flex items-center justify-between border-b border-border/60 pb-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-foreground font-display">
                            <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Dólar Comercial (USD/BRL)</span>
                        </div>
                        <span className="text-[10px] font-mono text-muted-foreground bg-muted/60 px-1.5 py-0.5 rounded border border-border/60">Ao Vivo</span>
                    </div>

                    {dollarInfo ? (
                        <div className="space-y-1.5 text-xs font-mono">
                            <div className="flex justify-between items-center text-muted-foreground">
                                <span>Compra / Venda:</span>
                                <span className="font-bold text-foreground">R$ {dollarInfo.bid} / {dollarInfo.ask}</span>
                            </div>
                            <div className="flex justify-between items-center text-muted-foreground">
                                <span>Máxima do Dia:</span>
                                <span className="text-foreground font-semibold">R$ {dollarInfo.high}</span>
                            </div>
                            <div className="flex justify-between items-center text-muted-foreground">
                                <span>Mínima do Dia:</span>
                                <span className="text-foreground font-semibold">R$ {dollarInfo.low}</span>
                            </div>
                            <div className="flex justify-between items-center text-muted-foreground">
                                <span>Variação Diária:</span>
                                <span className={dollarInfo.isPositive ? "text-emerald-600 font-bold" : "text-rose-600 font-bold"}>
                                    {dollarInfo.pctChange}
                                </span>
                            </div>
                            <div className="text-[10px] text-muted-foreground/80 pt-1.5 border-t border-border/40 font-sans flex items-center justify-between">
                                <span>Última cotação:</span>
                                <span className="font-mono font-medium">{dollarInfo.date ? dollarInfo.date.split(' ')[1] : 'Agora'}</span>
                            </div>
                        </div>
                    ) : (
                        <p className="text-xs text-muted-foreground">Carregando cotação ao vivo...</p>
                    )}
                </TooltipContent>
            </Tooltip>

            {/* ── 2. China / Beijing Clock & Sourcing Hubs ── */}
            {chinaTimeInfo && (
                <Tooltip>
                    <TooltipTrigger asChild>
                        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border/80 bg-muted/20 hover:bg-muted/40 transition-colors cursor-pointer text-xs shadow-2xs group">
                            <span className="text-xs leading-none shrink-0">🇨🇳</span>

                            <div className="flex items-center gap-1 font-mono">
                                <span className="text-[11px] font-bold text-foreground tabular-nums">
                                    {chinaTimeInfo.shortTimeStr}
                                </span>
                                <span className="text-[10px] text-muted-foreground uppercase font-semibold hidden md:inline">
                                    {chinaTimeInfo.weekday}
                                </span>
                            </div>

                            <span className="relative flex h-2 w-2 ml-0.5">
                                {chinaTimeInfo.status === 'open' && (
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                )}
                                <span className={cn("relative inline-flex rounded-full h-2 w-2", chinaTimeInfo.dotColor)}></span>
                            </span>
                        </div>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" align="center" sideOffset={6} className="p-3.5 w-80 space-y-2.5 bg-popover text-popover-foreground border-border shadow-md rounded-xl">
                        {/* Header */}
                        <div className="flex items-center justify-between border-b border-border/60 pb-2">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-foreground font-display">
                                <Ship className="w-3.5 h-3.5 text-blue-500" />
                                <span>Fuso dos Portos da China</span>
                            </div>
                            <span className="text-[10px] font-mono text-muted-foreground bg-muted/60 px-1.5 py-0.5 rounded border border-border/60">
                                CST (UTC+8)
                            </span>
                        </div>

                        {/* Ports List */}
                        <div className="flex items-center gap-1 flex-wrap text-[10px] font-medium text-muted-foreground">
                            <span className="px-1.5 py-0.5 rounded bg-muted/50 border border-border/50 text-foreground font-semibold">Ningbo</span>
                            <span className="px-1.5 py-0.5 rounded bg-muted/50 border border-border/50 text-foreground font-semibold">Shanghai</span>
                            <span className="px-1.5 py-0.5 rounded bg-muted/50 border border-border/50 text-foreground font-semibold">Shenzhen</span>
                            <span className="px-1.5 py-0.5 rounded bg-muted/50 border border-border/50 text-foreground font-semibold">Yiwu</span>
                            <span className="text-[9px] text-muted-foreground ml-auto font-mono">+11h vs Brasil</span>
                        </div>

                        {/* Live Time & Status */}
                        <div className="bg-muted/20 border border-border/60 rounded-lg p-2.5 space-y-1.5">
                            <div className="flex justify-between items-center font-mono">
                                <span className="text-xs text-muted-foreground">Horário em Ningbo/China:</span>
                                <span className="font-bold text-foreground tabular-nums text-sm">
                                    {chinaTimeInfo.timeStr} <span className="text-xs text-muted-foreground">({chinaTimeInfo.weekday})</span>
                                </span>
                            </div>

                            <div className="flex items-center justify-between pt-1 border-t border-border/40">
                                <span className="text-muted-foreground text-xs">Status do Expediente:</span>
                                <span className={cn(
                                    "text-[10px] font-bold px-2 py-0.5 rounded-full border flex items-center gap-1",
                                    chinaTimeInfo.statusBadge
                                )}>
                                    <span className={cn("w-1.5 h-1.5 rounded-full", chinaTimeInfo.dotColor)} />
                                    {chinaTimeInfo.statusLabel}
                                </span>
                            </div>
                        </div>

                        {/* Sourcing Golden Windows */}
                        <div className="space-y-1 text-[11px]">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                                <Zap className="w-3 h-3 text-amber-500" />
                                <span>Janela de Ouro no WeChat (Horário BR):</span>
                            </div>
                            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                                <div className="bg-muted/30 p-1.5 rounded border border-border/50">
                                    <span className="font-bold text-emerald-600 dark:text-emerald-400 block">22h às 02h (BRT)</span>
                                    <span className="text-muted-foreground text-[9px]">Manhã na China (Ao Vivo)</span>
                                </div>
                                <div className="bg-muted/30 p-1.5 rounded border border-border/50">
                                    <span className="font-bold text-blue-600 dark:text-blue-400 block">07h às 09h (BRT)</span>
                                    <span className="text-muted-foreground text-[9px]">Fim de Tarde / Fechamento</span>
                                </div>
                            </div>
                        </div>

                        {/* Hint footer */}
                        <p className="text-[10px] text-muted-foreground leading-relaxed pt-1.5 border-t border-border/40 font-medium">
                            {chinaTimeInfo.hint}
                        </p>
                    </TooltipContent>
                </Tooltip>
            )}

        </div>
    )
}
