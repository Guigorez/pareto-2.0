'use client'

import React, { useState, useEffect, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { 
    ArrowUpRight, 
    ArrowDownRight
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
            let statusLabel = 'Fechado'
            let statusColor = 'text-zinc-500'
            let hint = 'Fábricas e escritórios na China fechados (noite/madrugada).'

            const isWeekend = weekday === 'SÁB' || weekday === 'DOM' || weekday === 'SAB'

            if (isWeekend) {
                status = 'closed'
                statusLabel = 'Fim de Semana'
                statusColor = 'text-amber-600 dark:text-amber-400'
                hint = 'Fim de semana na China. Atendimento de fábricas somente sob plantão.'
            } else if (totalMinutes >= 540 && totalMinutes < 720) {
                status = 'open'
                statusLabel = 'Aberto'
                statusColor = 'text-emerald-600 dark:text-emerald-400'
                hint = 'Expediente comercial ativo (Manhã). Fábricas e agentes online no WeChat!'
            } else if (totalMinutes >= 720 && totalMinutes < 810) {
                status = 'lunch'
                statusLabel = 'Almoço'
                statusColor = 'text-amber-600 dark:text-amber-400'
                hint = 'Horário de almoço na China (12h - 13h30). Respostas podem demorar.'
            } else if (totalMinutes >= 810 && totalMinutes < 1080) {
                status = 'open'
                statusLabel = 'Aberto'
                statusColor = 'text-emerald-600 dark:text-emerald-400'
                hint = 'Expediente comercial ativo (Tarde). Fábricas e despachantes em plena operação!'
            } else if (totalMinutes >= 1080 && totalMinutes < 1260) {
                status = 'extended'
                statusLabel = 'Plantão'
                statusColor = 'text-blue-600 dark:text-blue-400'
                hint = 'Início da noite na China. Vendedores comerciais ainda checam mensagens.'
            }

            return {
                timeStr,
                shortTimeStr,
                weekday,
                hour,
                status,
                statusLabel,
                statusColor,
                hint
            }
        } catch (e) {
            return null
        }
    }, [now])

    // Dollar formatting (Visão Importadora: Dólar subindo é RUIM/VERMELHO, Dólar caindo é BOM/VERDE)
    const dollarInfo = useMemo(() => {
        if (!dollarQuote) return null
        const bid = parseFloat(dollarQuote.bid)
        const ask = parseFloat(dollarQuote.ask)
        const high = parseFloat(dollarQuote.high)
        const low = parseFloat(dollarQuote.low)
        const pctChange = parseFloat(dollarQuote.pctChange)
        const wentUp = pctChange > 0

        return {
            bid: bid.toFixed(4),
            shortBid: bid.toFixed(2),
            ask: ask.toFixed(4),
            high: high.toFixed(4),
            low: low.toFixed(4),
            pctChange: (wentUp ? '+' : '') + pctChange.toFixed(2) + '%',
            wentUp,
            isFavorable: pctChange < 0,
            date: dollarQuote.create_date
        }
    }, [dollarQuote])

    return (
        <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground px-2 py-1 rounded-lg hover:bg-muted/30 transition-colors shrink-0 cursor-default select-none">
            
            {/* ── 1. USD / BRL Ticker ── */}
            <Tooltip>
                <TooltipTrigger asChild>
                    <div className="flex items-center gap-1.5 hover:text-foreground transition-colors cursor-default select-none text-left">
                        <span className="text-[10px] font-bold text-muted-foreground tracking-tight">USD</span>
                        <span className="font-bold text-foreground tabular-nums">
                            {dollarInfo ? dollarInfo.shortBid : (isLoadingDollar ? '---' : '5.60')}
                        </span>
                        {dollarInfo && (
                            <span className={cn(
                                "text-[10px] font-semibold tabular-nums flex items-center",
                                dollarInfo.wentUp ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"
                            )}>
                                {dollarInfo.wentUp ? <ArrowUpRight className="w-2.5 h-2.5 mr-0.5 inline" /> : <ArrowDownRight className="w-2.5 h-2.5 mr-0.5 inline" />}
                                {dollarInfo.pctChange}
                            </span>
                        )}
                    </div>
                </TooltipTrigger>
                <TooltipContent side="bottom" align="center" sideOffset={6} className="p-3.5 max-w-xs space-y-2 bg-popover text-popover-foreground border-border shadow-md rounded-xl cursor-default select-none">
                    <div className="flex items-center justify-between border-b border-border/60 pb-2">
                        <span className="text-xs font-bold text-foreground font-display">
                            Dólar Comercial (USD/BRL)
                        </span>
                        <span className="text-[10px] font-mono text-muted-foreground bg-muted/50 px-1.5 py-0.5 rounded border border-border/60">
                            Ao Vivo
                        </span>
                    </div>

                    {dollarInfo ? (
                        <div className="space-y-1.5 text-xs font-mono">
                            <div className="flex justify-between items-center text-muted-foreground">
                                <span>Compra / Venda:</span>
                                <span className="font-bold text-foreground">R$ {dollarInfo.bid} / {dollarInfo.ask}</span>
                            </div>
                            <div className="flex justify-between items-center text-muted-foreground">
                                <span>Máxima do Dia:</span>
                                <span className="text-foreground font-medium">R$ {dollarInfo.high}</span>
                            </div>
                            <div className="flex justify-between items-center text-muted-foreground">
                                <span>Mínima do Dia:</span>
                                <span className="text-foreground font-medium">R$ {dollarInfo.low}</span>
                            </div>
                            <div className="flex justify-between items-center text-muted-foreground">
                                <span>Variação Diária:</span>
                                <span className={dollarInfo.wentUp ? "text-rose-600 font-bold" : "text-emerald-600 font-bold"}>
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

            {/* ── Center Subtle Pipe Separator ── */}
            <span className="text-border/90 select-none">|</span>

            {/* ── 2. China Clock & Status ── */}
            {chinaTimeInfo && (
                <Tooltip>
                    <TooltipTrigger asChild>
                        <div className="flex items-center gap-1.5 hover:text-foreground transition-colors cursor-default select-none text-left">
                            <span className="text-[10px] font-bold text-muted-foreground tracking-tight">CN</span>
                            <span className="font-bold text-foreground tabular-nums">
                                {chinaTimeInfo.shortTimeStr}
                            </span>
                            <span className="text-[10px] text-muted-foreground uppercase font-medium hidden sm:inline">
                                {chinaTimeInfo.weekday}
                            </span>
                            <span className={cn("text-[10px] font-semibold", chinaTimeInfo.statusColor)}>
                                ({chinaTimeInfo.statusLabel})
                            </span>
                        </div>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" align="center" sideOffset={6} className="p-3.5 w-76 space-y-2.5 bg-popover text-popover-foreground border-border shadow-md rounded-xl cursor-default select-none">
                        <div className="flex items-center justify-between border-b border-border/60 pb-2">
                            <span className="text-xs font-bold text-foreground font-display">
                                Fuso Horário da China
                            </span>
                            <span className="text-[10px] font-mono text-muted-foreground bg-muted/50 px-1.5 py-0.5 rounded border border-border/60">
                                UTC+8 • +11h BR
                            </span>
                        </div>

                        <div className="space-y-1.5 text-xs">
                            <div className="flex justify-between items-center font-mono">
                                <span className="text-muted-foreground">Horário na China:</span>
                                <span className="font-bold text-foreground tabular-nums">
                                    {chinaTimeInfo.timeStr} <span className="text-xs font-medium text-muted-foreground">({chinaTimeInfo.weekday})</span>
                                </span>
                            </div>

                            <div className="flex items-center justify-between">
                                <span className="text-muted-foreground text-xs">Status do Expediente:</span>
                                <span className={cn("text-[10px] font-bold px-2 py-0.5 rounded-full border border-border bg-muted/40", chinaTimeInfo.statusColor)}>
                                    {chinaTimeInfo.statusLabel}
                                </span>
                            </div>
                        </div>

                        <div className="pt-2 border-t border-border/40 space-y-1.5">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                Janela de Negociação no WeChat (Horário BR)
                            </div>
                            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                                <div className="bg-muted/20 p-2 rounded-lg border border-border/60">
                                    <span className="font-bold text-foreground block">22h às 02h (BRT)</span>
                                    <span className="text-muted-foreground text-[9px]">Manhã na China (Ao Vivo)</span>
                                </div>
                                <div className="bg-muted/20 p-2 rounded-lg border border-border/60">
                                    <span className="font-bold text-foreground block">07h às 09h (BRT)</span>
                                    <span className="text-muted-foreground text-[9px]">Fim de Tarde (Fechamento)</span>
                                </div>
                            </div>
                        </div>

                        <p className="text-[10px] text-muted-foreground leading-relaxed pt-1.5 border-t border-border/40">
                            {chinaTimeInfo.hint}
                        </p>
                    </TooltipContent>
                </Tooltip>
            )}

        </div>
    )
}
