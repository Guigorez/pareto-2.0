'use client'

import { useSalesDashboard } from "@/hooks/use-sales"
import { useAdsDashboard } from "@/hooks/use-ads"
import { Loader2, AlertCircle, Camera, Calendar as CalendarIcon, ArrowUpDown, ArrowUp, ArrowDown, Eye, EyeOff, ShoppingBag, Package, Target } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { useState, useMemo } from "react"
import { formatCurrency, formatCurrencyWithCents, formatNumber, cn } from "@/lib/utils"
import { XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Area, AreaChart } from 'recharts'
import { subDays, startOfMonth, endOfMonth, isSameDay, format } from "date-fns"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { ptBR } from "date-fns/locale"
import { DateRange } from "react-day-picker"
import { SmartDatePicker } from "@/components/ui/smart-calendar"
import { ProductChannelBreakdown } from "@/components/modules/sales/ProductChannelBreakdown"
import { DifalByStateChart } from "@/components/modules/sales/DifalByStateChart"
import { Fragment } from "react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import * as htmlToImage from "html-to-image"
import { Download, Image as ImageIcon } from "lucide-react"
import { Button as AstryxButton } from '@astryxdesign/core/Button'
import { Divider } from '@astryxdesign/core/Divider'
import { Calendar as AstryxCalendar, type DateRange as AstryxDateRange } from '@astryxdesign/core/Calendar'

export default function SalesPage() {
    const [dateFilter, setDateFilter] = useState<'hoje' | 'ontem' | 'mes' | '30dias' | 'ano' | 'data'>('hoje')
    const [customRange, setCustomRange] = useState<DateRange | undefined>(undefined)
    const [expandedSku, setExpandedSku] = useState<string | null>(null)
    const [viewLocation, setViewLocation] = useState<'cidades' | 'estados'>('cidades')
    const [viewChannel, setViewChannel] = useState<'faturamento' | 'pedidos' | 'margem'>('faturamento')
    const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' } | null>({ key: 'total_revenue', direction: 'desc' })
    const [showMiddleSection, setShowMiddleSection] = useState(true)

    // Determine the date range based on the local filter
    const { startDate, endDate } = useMemo(() => {
        const todayDate = new Date()
        if (dateFilter === 'hoje') {
            const start = new Date(todayDate.setHours(0,0,0,0))
            const end = new Date(todayDate.setHours(23,59,59,999))
            return { startDate: start, endDate: end }
        }
        if (dateFilter === 'ontem') {
            const yesterday = subDays(new Date(), 1)
            const start = new Date(yesterday.setHours(0,0,0,0))
            const end = new Date(yesterday.setHours(23,59,59,999))
            return { startDate: start, endDate: end }
        }
        if (dateFilter === 'mes') {
            return { 
                startDate: startOfMonth(new Date()), 
                endDate: endOfMonth(new Date()) 
            }
        }
        if (dateFilter === '30dias') {
            const start = subDays(new Date(), 30)
            start.setHours(0,0,0,0)
            const end = new Date()
            end.setHours(23,59,59,999)
            return { startDate: start, endDate: end }
        }
        if (dateFilter === 'ano') {
            const start = subDays(new Date(), 365)
            start.setHours(0,0,0,0)
            const end = new Date()
            end.setHours(23,59,59,999)
            return { startDate: start, endDate: end }
        }
        // dateFilter === 'data'
        if (customRange?.from) {
            const start = new Date(customRange.from.getTime())
            start.setHours(0,0,0,0)
            const end = customRange.to ? new Date(customRange.to.getTime()) : new Date(customRange.from.getTime())
            end.setHours(23,59,59,999)
            return { startDate: start, endDate: end }
        }
        // Fallback to today
        const start = new Date(todayDate.setHours(0,0,0,0))
        const end = new Date(todayDate.setHours(23,59,59,999))
        return { startDate: start, endDate: end }
    }, [dateFilter, customRange])

    const toLocalDateString = (value: Date) => {
        const year = value.getFullYear()
        const month = String(value.getMonth() + 1).padStart(2, '0')
        const day = String(value.getDate()).padStart(2, '0')
        return `${year}-${month}-${day}`
    }

    const currentFilterLabel = useMemo(() => {
        if (dateFilter === 'hoje') return 'HOJE'
        if (dateFilter === 'ontem') return 'ONTEM'
        if (dateFilter === 'mes') return 'ESTE MÊS'
        if (dateFilter === '30dias') return 'ÚLTIMOS 30 DIAS'
        if (dateFilter === 'ano') return 'ÚLTIMO ANO'
        if (customRange?.from) {
            const formatDay = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })
            if (customRange.to && !isSameDay(customRange.from, customRange.to)) {
                return `${formatDay(customRange.from)} A ${formatDay(customRange.to)}`
            }
            return formatDay(customRange.from)
        }
        return 'PERSONALIZADO'
    }, [dateFilter, customRange])

    const customRangeLabel = useMemo(() => {
        if (dateFilter === 'data' && customRange?.from) {
            const formatDay = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
            if (customRange.to && !isSameDay(customRange.from, customRange.to)) {
                return `${formatDay(customRange.from)} - ${formatDay(customRange.to)}`
            }
            return formatDay(customRange.from)
        }
        return "Data"
    }, [dateFilter, customRange])

    const { data, isLoading, error } = useSalesDashboard({ startDate, endDate })
    const { data: adsDashboard } = useAdsDashboard({
        start_date: toLocalDateString(startDate),
        end_date: toLocalDateString(endDate),
    })

    const handleExportImage = async () => {
        const element = document.getElementById('dashboard-content')
        if (!element) return
        
        try {
            const dataUrl = await htmlToImage.toPng(element, { 
                pixelRatio: 2,
                backgroundColor: '#ffffff'
            })
            const link = document.createElement("a")
            link.download = `dashboard_${toLocalDateString(new Date())}.png`
            link.href = dataUrl
            link.click()
        } catch (err) {
            console.error("Error generating image:", err)
        }
    }

    const handleExportExcel = () => {
        if (!data?.kpis || !data?.top_products) return
        
        const avgTicketCalc = data.kpis.average_ticket || (data.kpis.total_orders > 0 ? data.kpis.total_revenue / data.kpis.total_orders : 0)
        
        const kpisTable = `<table style="border-collapse:collapse;width:100%;margin-bottom:24px;font-family:sans-serif;font-size:12px;">
            <tr><th colspan="4" style="background:#0f172a;color:#ffffff;font-size:15px;text-align:left;padding:12px 10px;border:1px solid #0f172a;">Resumo Geral</th></tr>
            <tr>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>Faturamento</strong></td>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatCurrencyWithCents(data.kpis.total_revenue)}</td>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>Ticket Médio</strong></td>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatCurrencyWithCents(avgTicketCalc)}</td>
            </tr>
            <tr>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>Itens Vendidos</strong></td>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;">${data.kpis.total_items}</td>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>Margem Líquida</strong></td>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;">${data.kpis.gross_margin_percent?.toFixed(2) || '0.00'}%</td>
            </tr>
        </table>`

        const topByRevenue = [...data.top_products].sort((a: any, b: any) => b.total_revenue - a.total_revenue)
        
        const productsRows = topByRevenue.map(p => {
            return `<tr>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;">${p.product_sku || 'S/N'} - ${p.product_name}</td>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatCurrencyWithCents(p.total_revenue)}</td>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;">${p.items_sold || p.orders_count} (${p.orders_count} ped.)</td>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;">${(p.margin_percent || 0).toFixed(2)}%</td>
            </tr>`
        }).join('')

        const productsTable = `<table style="border-collapse:collapse;width:100%;font-family:sans-serif;font-size:12px;">
            <tr><th colspan="4" style="background:#f8fafc;font-size:16px;text-align:left;padding:12px 10px;border:1px solid #cbd5e1;">Top Produtos</th></tr>
            <tr>
                <th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">Produto / SKU</th>
                <th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">Faturamento</th>
                <th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">Itens</th>
                <th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">Margem</th>
            </tr>
            ${productsRows}
        </table>`

        const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
        <head><meta charset="UTF-8" /><meta name="ProgId" content="Excel.Sheet" /><meta name="Generator" content="Pareto Dashboard" /></head>
        <body>
            <table style="border-collapse:collapse;width:100%;margin-bottom:20px;font-family:sans-serif;">
                <tr><td style="font-size:22px;font-weight:700;padding:8px 0;">Dashboard de Vendas</td></tr>
                <tr><td style="font-size:12px;color:#475569;padding-bottom:8px;">Período: ${currentFilterLabel}</td></tr>
            </table>
            ${kpisTable}
            ${productsTable}
        </body>
        </html>`

        const blob = new Blob(['\ufeff', html], { type: 'application/vnd.ms-excel;charset=utf-8;' })
        const url = window.URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = `vendas-${toLocalDateString(new Date())}.xls`
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        window.URL.revokeObjectURL(url)
    }

    const state_performance = useMemo(() => {
        if (!data?.city_performance) return []
        const states: Record<string, number> = {}
        data.city_performance.forEach((c: any) => {
            const parts = (c.city_name || '').split(',')
            const st = parts.length > 1 ? parts[parts.length - 1].trim() : 'OUTROS'
            states[st] = (states[st] || 0) + c.revenue
        })
        return Object.entries(states)
            .map(([state_name, revenue]) => ({ state_name, revenue }))
            .sort((a, b) => b.revenue - a.revenue)
    }, [data?.city_performance])

    const sortedChannels = useMemo(() => {
        if (!data?.channel_performance) return []
        if (viewChannel === 'pedidos') {
            return [...data.channel_performance].sort((a: any, b: any) => b.volume - a.volume)
        }
        if (viewChannel === 'margem') {
            return [...data.channel_performance].sort((a: any, b: any) => (b.margin_percent || 0) - (a.margin_percent || 0))
        }
        return [...data.channel_performance].sort((a: any, b: any) => b.revenue - a.revenue)
    }, [data?.channel_performance, viewChannel])

    if (isLoading) {
        return (
            <div className="flex h-[80vh] items-center justify-center bg-background rounded-xl shadow-border border-none">
                <Loader2 className="h-8 w-8 text-foreground animate-spin" />
            </div>
        )
    }

    if (error || !data) {
        return (
            <div className="flex h-[80vh] items-center justify-center bg-background p-4 rounded-xl shadow-border border-none">
                <Alert variant="destructive" className="max-w-md bg-red-50 border-red-200 text-red-700">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Erro ao carregar dados</AlertTitle>
                    <AlertDescription>
                        Falha ao conectar com o servidor.
                    </AlertDescription>
                </Alert>
            </div>
        )
    }

    const { kpis, top_products, channel_performance, kpi_series, city_performance } = data;
    const topByRevenue = [...(top_products || [])].sort((a: any, b: any) => {
        if (!sortConfig) return b.total_revenue - a.total_revenue;
        
        let aValue = a[sortConfig.key];
        let bValue = b[sortConfig.key];
        
        if (sortConfig.key === 'items') {
            aValue = a.items_sold || a.orders_count;
            bValue = b.items_sold || b.orders_count;
        }
        
        if (aValue < bValue) {
            return sortConfig.direction === 'asc' ? -1 : 1;
        }
        if (aValue > bValue) {
            return sortConfig.direction === 'asc' ? 1 : -1;
        }
        return 0;
    })
    
    const handleSort = (key: string) => {
        let direction: 'asc' | 'desc' = 'asc';
        if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    const getSortIcon = (key: string) => {
        if (!sortConfig || sortConfig.key !== key) {
            return <ArrowUpDown className="ml-1 h-3 w-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />;
        }
        return sortConfig.direction === 'asc' ? 
            <ArrowUp className="ml-1 h-3 w-3 text-foreground dark:text-[#ededed]" /> : 
            <ArrowDown className="ml-1 h-3 w-3 text-foreground dark:text-[#ededed]" />;
    };

    const revenueSeries = (kpi_series?.total_revenue || []).map((point: any) => {
        const d = new Date(point.date)
        return {
            ...point,
            formattedDate: isNaN(d.getTime()) 
                ? point.date 
                : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
        }
    })

    const CustomTooltip = ({ active, payload, label }: any) => {
        if (active && payload && payload.length) {
            return (
                <div className="bg-background shadow-border border-none rounded-lg p-3 shadow-vercel">
                    <p className="text-muted-foreground text-[10px] font-mono mb-1">{label}</p>
                    <p className="text-foreground font-mono text-sm font-bold tabular-nums">
                        {formatCurrencyWithCents(payload[0].value)}
                    </p>
                </div>
            )
        }
        return null
    }

    const today = new Date().toLocaleDateString('pt-BR')
    
    // Fallback calculation for Ticket se não vier da API direto (ex: dados mockados)
    const avgTicket = kpis?.average_ticket || (kpis?.total_orders > 0 ? kpis.total_revenue / kpis.total_orders : 0)

    return (
        <div className="relative overflow-hidden transition-colors">
            {/* Efeito de luz ambiente espelhado do Sandbox */}
            <div className="hidden dark:block absolute top-[-20%] left-[-10%] w-[800px] h-[800px] bg-background/[0.03] rounded-full blur-[120px] pointer-events-none z-0" />
            
            <div id="dashboard-content" className="relative z-10 text-foreground animate-in fade-in duration-700 bg-transparent rounded-xl min-w-0 w-full mx-auto">
            
                {/* 1. Date Filter Bar at the top of the wrapper with generous bottom margin */}
                <div className="flex items-center justify-between gap-2 flex-wrap mb-12">
                    <div className="flex items-center gap-2 flex-wrap">
                        <AstryxButton
                            label="Hoje"
                            size="md"
                            variant="secondary"
                            className={cn(dateFilter === 'hoje' && "!bg-neutral-900 !text-white dark:!bg-white dark:!text-black font-semibold shadow-sm")}
                            onClick={() => setDateFilter('hoje')}
                        />
                        <AstryxButton
                            label="Esse Mês"
                            size="md"
                            variant="secondary"
                            className={cn(dateFilter === 'mes' && "!bg-neutral-900 !text-white dark:!bg-white dark:!text-black font-semibold shadow-sm")}
                            onClick={() => setDateFilter('mes')}
                        />
                        <AstryxButton
                            label="Últimos 30 dias"
                            size="md"
                            variant="secondary"
                            className={cn(dateFilter === '30dias' && "!bg-neutral-900 !text-white dark:!bg-white dark:!text-black font-semibold shadow-sm")}
                            onClick={() => setDateFilter('30dias')}
                        />
                        <AstryxButton
                            label="Último Ano"
                            size="md"
                            variant="secondary"
                            className={cn(dateFilter === 'ano' && "!bg-neutral-900 !text-white dark:!bg-white dark:!text-black font-semibold shadow-sm")}
                            onClick={() => setDateFilter('ano')}
                        />

                        <Popover>
                            <PopoverTrigger asChild>
                                <AstryxButton
                                    label="Personalizar"
                                    icon={<CalendarIcon className="w-4 h-4" />}
                                    size="md"
                                    variant="secondary"
                                    className={cn(dateFilter === 'data' && "!bg-neutral-900 !text-white dark:!bg-white dark:!text-black font-semibold shadow-sm")}
                                    onClick={() => setDateFilter('data')}
                                />
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-4 bg-background border border-border rounded-2xl shadow-xl" align="start">
                                <AstryxCalendar
                                    mode="range"
                                    numberOfMonths={2}
                                    value={{
                                        start: (customRange?.from ? format(customRange.from, 'yyyy-MM-dd') : format(new Date(), 'yyyy-MM-dd')) as any,
                                        end: (customRange?.to ? format(customRange.to, 'yyyy-MM-dd') : (customRange?.from ? format(customRange.from, 'yyyy-MM-dd') : format(new Date(), 'yyyy-MM-dd'))) as any
                                    }}
                                    onChange={(range: AstryxDateRange) => {
                                        if (range.start && range.end) {
                                            const fromDate = new Date(range.start + 'T00:00:00')
                                            const toDate = new Date(range.end + 'T23:59:59')
                                            setCustomRange({ from: fromDate, to: toDate })
                                            setDateFilter('data')
                                        } else if (range.start) {
                                            const fromDate = new Date(range.start + 'T00:00:00')
                                            setCustomRange({ from: fromDate, to: undefined })
                                        }
                                    }}
                                />
                            </PopoverContent>
                        </Popover>
                    </div>

                    <button 
                        onClick={() => setShowMiddleSection(!showMiddleSection)}
                        className="flex items-center gap-1.5 text-[10px] uppercase font-mono text-muted-foreground hover:text-foreground dark:hover:text-white transition-colors py-1.5 px-2.5 rounded-lg hover:bg-slate-100 dark:hover:bg-neutral-800"
                    >
                        {showMiddleSection ? (
                            <><EyeOff className="w-3.5 h-3.5" /> Ocultar Gráficos</>
                        ) : (
                            <><Eye className="w-3.5 h-3.5" /> Mostrar Gráficos</>
                        )}
                    </button>
                </div>

                {/* 2. Hero Protagonist KPIs (Faturamento & Margem Líquida) + Secondary KPIs Row */}
                <div className="space-y-4">
                    {/* Top Row: Hero Protagonists with explicit vertical line element */}
                    <div className="min-w-0 w-full pt-0 pb-2">
                        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
                            {/* Protagonista 1: Faturamento */}
                            <div className="flex-1 space-y-3">
                                <div className="flex items-center gap-2">
                                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-neutral-400 font-mono">Faturamento</span>
                                    {kpis?.coverage_pct > 0 && (
                                        <span className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] px-2 py-0.5 rounded-full font-mono font-medium">
                                            {kpis.coverage_pct.toFixed(0)}% Consolidado
                                        </span>
                                    )}
                                </div>
                                <div className="text-3xl lg:text-4xl font-extrabold tracking-tight text-emerald-600 dark:text-emerald-400 tabular-nums">
                                    {formatCurrencyWithCents(kpis?.total_revenue || 0)}
                                </div>
                            </div>

                            {/* Divisor Vertical */}
                            <div className="hidden md:block shrink-0 self-stretch my-1" style={{ width: '1px', backgroundColor: '#cbd5e1' }} />

                            {/* Protagonista 2: Margem Líquida */}
                            <div className="flex-1 space-y-3 md:pl-6">
                                <div className="flex items-center gap-2">
                                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-neutral-400 font-mono">Margem Líquida</span>
                                </div>
                                <div className="text-3xl lg:text-4xl font-extrabold tracking-tight text-amber-600 dark:text-amber-400 tabular-nums">
                                    {kpis?.gross_margin_percent?.toFixed(2) || '0.00'}%
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Bottom Row: Secondary KPIs Card with explicit inline border */}
                    <div className="rounded-2xl bg-white dark:bg-neutral-900 p-5 md:px-8 shadow-sm min-w-0 w-full" style={{ border: '1px solid #cbd5e1' }}>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-4 items-center">
                            <div className="space-y-1.5">
                                <div className="text-muted-foreground text-[11px] font-medium">
                                    <span>Ticket Médio</span>
                                </div>
                                <p className="text-xl md:text-2xl font-bold tabular-nums tracking-tight text-foreground">
                                    {formatCurrencyWithCents(avgTicket)}
                                </p>
                            </div>
                            <div className="space-y-1.5">
                                <div className="text-muted-foreground text-[11px] font-medium">
                                    <span>Itens Vendidos</span>
                                </div>
                                <p className="text-xl md:text-2xl font-bold tabular-nums tracking-tight text-foreground">
                                    {formatNumber(kpis?.total_items || 0)} <span className="text-muted-foreground text-xs font-normal">UN</span>
                                </p>
                            </div>
                            <div className="space-y-1.5">
                                <div className="text-muted-foreground text-[11px] font-medium">
                                    <span>ACOS / TACOS</span>
                                </div>
                                <p className="text-xl md:text-2xl font-bold tabular-nums tracking-tight text-blue-600 dark:text-blue-400">
                                    {adsDashboard?.acos?.toFixed(1) || '0.0'} <span className="text-slate-300 dark:text-white/30 text-sm font-light">/</span> {adsDashboard?.tacos?.toFixed(1) || '0.0'}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>



            {/* 3. Middle Section: Chart + (Channels & Cities) */}
            {showMiddleSection && (
            <div className="grid grid-cols-5 lg:grid-cols-3 shadow-border border-none rounded-xl bg-background shadow-vercel overflow-hidden min-w-0 w-full">
                
                {/* Chart (2/3 width) */}
                <div className="col-span-3 lg:col-span-2 p-1.5 md:p-6 border-r border-border bg-card min-w-0 w-full">
                    <div className="flex items-center justify-between mb-2 md:mb-4">
                        <h3 className="text-[9px] md:text-[10px] font-mono text-muted-foreground uppercase tracking-widest">Tendência de Receita</h3>
                    </div>
                    <div 
                        className="h-[120px] md:h-[150px] w-full"
                        style={{
                            '--chart-line': '#059669',
                            '--chart-axis': 'rgba(15,23,42,0.6)',
                            '--chart-grid': 'rgba(15,23,42,0.06)',
                            '--chart-dot-bg': '#ffffff'
                        } as React.CSSProperties}
                        // We use a small hack for dark mode CSS variables without adding tailwind plugins
                    >
                        <style>{`
                            .dark .chart-wrapper {
                                --chart-line: #34d399 !important;
                                --chart-axis: rgba(255,255,255,0.5) !important;
                                --chart-grid: rgba(255,255,255,0.08) !important;
                                --chart-dot-bg: #0a0a0a !important;
                            }
                        `}</style>
                        <div className="chart-wrapper w-full h-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={revenueSeries} margin={{ top: 0, left: 0, right: 0, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="colorRev" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="var(--chart-line)" stopOpacity={0.15}/>
                                        <stop offset="95%" stopColor="var(--chart-line)" stopOpacity={0}/>
                                    </linearGradient>
                                </defs>
                                <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                                <XAxis dataKey="formattedDate" axisLine={false} tickLine={false} tick={{ fill: 'var(--chart-axis)', fontSize: 10, fontFamily: 'monospace' }} dy={8} />
                                <YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--chart-axis)', fontSize: 10, fontFamily: 'monospace' }} tickFormatter={(v) => `${v >= 1000 ? (v/1000).toFixed(0) + 'k' : v}`} dx={-10} />
                                <Tooltip content={<CustomTooltip />} cursor={{ stroke: 'var(--chart-grid)' }} />
                                <Area type="monotone" dataKey="value" stroke="var(--chart-line)" strokeWidth={1.5} fillOpacity={1} fill="url(#colorRev)" activeDot={{ r: 3, fill: 'var(--chart-dot-bg)', stroke: 'var(--chart-line)', strokeWidth: 2 }} />
                            </AreaChart>
                        </ResponsiveContainer>
                        </div>
                    </div>
                </div>

                {/* Meta Info (1/3 width): Split into two stacked blocks */}
                <div className="col-span-2 lg:col-span-1 flex flex-col bg-background min-w-0">
                    <div className="p-1.5 md:p-6 border-b border-border flex-1 flex flex-col justify-center min-w-0">
                        <div className="flex items-center justify-between mb-1 md:mb-4">
                            <h3 className="text-[9px] md:text-[10px] font-mono text-muted-foreground uppercase tracking-widest truncate">Canais Principais</h3>
                            <div className="flex bg-muted p-0.5 rounded-md shrink-0">
                                <button 
                                    onClick={() => setViewChannel('faturamento')}
                                    className={cn("px-1.5 md:px-2 py-0.5 text-[7px] md:text-[9px] uppercase font-mono rounded transition-colors", viewChannel === 'faturamento' ? "bg-background text-foreground shadow-vercel" : "text-muted-foreground")}
                                >
                                    Fatur.
                                </button>
                                <button 
                                    onClick={() => setViewChannel('pedidos')}
                                    className={cn("px-1.5 md:px-2 py-0.5 text-[7px] md:text-[9px] uppercase font-mono rounded transition-colors", viewChannel === 'pedidos' ? "bg-background text-foreground shadow-vercel" : "text-muted-foreground")}
                                >
                                    Pedidos
                                </button>
                                <button 
                                    onClick={() => setViewChannel('margem')}
                                    className={cn("px-1.5 md:px-2 py-0.5 text-[7px] md:text-[9px] uppercase font-mono rounded transition-colors", viewChannel === 'margem' ? "bg-background text-foreground shadow-vercel" : "text-muted-foreground")}
                                >
                                    Margem
                                </button>
                            </div>
                        </div>
                        <div className="space-y-1 md:space-y-3">
                            {sortedChannels.slice(0, 3).map((c: any) => {
                                const share = viewChannel === 'faturamento' 
                                    ? ((c.revenue / (kpis?.total_revenue || 1)) * 100).toFixed(1)
                                    : viewChannel === 'pedidos'
                                        ? ((c.volume / (kpis?.total_orders || 1)) * 100).toFixed(1)
                                        : (c.margin_percent || 0).toFixed(1)
                                
                                const displayValue = viewChannel === 'faturamento'
                                    ? formatCurrencyWithCents(c.revenue)
                                    : viewChannel === 'pedidos'
                                        ? c.volume
                                        : `${(c.margin_percent || 0).toFixed(1)}%`

                                return (
                                    <div key={c.channel_name} className="flex items-center justify-between gap-1 md:gap-0">
                                        <span className="text-[7px] md:text-[9px] lg:text-xs font-bold text-foreground uppercase truncate flex-1 min-w-0">{c.channel_name}</span>
                                        <div className="flex items-center gap-1 md:gap-3 justify-end shrink-0">
                                            <div className="w-8 md:w-16 h-1 bg-muted rounded-full overflow-hidden shrink-0">
                                                <div className="h-full bg-slate-800" style={{ width: `${share}%` }} />
                                            </div>
                                            <span className="text-[7px] md:text-[9px] lg:text-[10px] font-mono text-muted-foreground tabular-nums text-right shrink-0">{displayValue}</span>
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    </div>
                    <div className="p-1.5 md:p-6 flex-1 flex flex-col justify-center min-w-0 relative">
                        <div className="flex items-center justify-between mb-1 md:mb-4">
                            <h3 className="text-[9px] md:text-[10px] font-mono text-muted-foreground uppercase tracking-widest truncate">
                                Top {viewLocation === 'cidades' ? 'Cidades' : 'Estados'}
                            </h3>
                            <div className="flex bg-muted p-0.5 rounded-md shrink-0">
                                <button 
                                    onClick={() => setViewLocation('cidades')}
                                    className={cn("px-1.5 md:px-2 py-0.5 text-[7px] md:text-[9px] uppercase font-mono rounded transition-colors", viewLocation === 'cidades' ? "bg-background text-foreground shadow-vercel" : "text-muted-foreground")}
                                >
                                    Cidades
                                </button>
                                <button 
                                    onClick={() => setViewLocation('estados')}
                                    className={cn("px-1.5 md:px-2 py-0.5 text-[7px] md:text-[9px] uppercase font-mono rounded transition-colors", viewLocation === 'estados' ? "bg-background text-foreground shadow-vercel" : "text-muted-foreground")}
                                >
                                    Estados
                                </button>
                            </div>
                        </div>
                        <div className="space-y-1 md:space-y-3">
                            {viewLocation === 'cidades' && (city_performance || []).slice(0, 3).map((city) => (
                                <div key={city.city_name} className="flex items-center justify-between gap-1 md:gap-0">
                                    <span className="text-[7px] md:text-[9px] lg:text-xs font-bold text-foreground uppercase truncate flex-1 min-w-0 pr-1 md:pr-2">{city.city_name}</span>
                                    <span className="text-[7px] md:text-[9px] lg:text-[10px] font-mono text-muted-foreground tabular-nums shrink-0">{formatCurrencyWithCents(city.revenue)}</span>
                                </div>
                            ))}
                            {viewLocation === 'estados' && state_performance.slice(0, 3).map((state) => (
                                <div key={state.state_name} className="flex items-center justify-between gap-1 md:gap-0">
                                    <span className="text-[7px] md:text-[9px] lg:text-xs font-bold text-foreground uppercase truncate flex-1 min-w-0 pr-1 md:pr-2">{state.state_name}</span>
                                    <span className="text-[7px] md:text-[9px] lg:text-[10px] font-mono text-muted-foreground tabular-nums shrink-0">{formatCurrencyWithCents(state.revenue)}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
            )}

            {/* 4. DIFAL by State Chart (Collapsible / Hidden by default) */}
            <DifalByStateChart startDate={startDate} endDate={endDate} defaultHidden={true} />

            {/* 5. The Wide Table (Bottom) */}
            <div className="shadow-border border-none rounded-xl bg-background shadow-vercel overflow-hidden min-w-0 w-full">
                <div className="px-2 py-1.5 md:px-6 md:py-4 border-b border-border flex flex-row items-center justify-between gap-2 md:gap-4 bg-background">
                    <h3 className="text-[9px] md:text-[10px] font-mono text-muted-foreground uppercase tracking-widest whitespace-nowrap">Top Produtos</h3>
                    
                    <div className="flex-none">
                        <SmartDatePicker 
                            onChange={(range, preset) => {
                                if (preset === 'Hoje') setDateFilter('hoje');
                                else if (preset === 'Ontem') setDateFilter('ontem');
                                else if (preset === 'Mês atual') setDateFilter('mes');
                                else {
                                    setDateFilter('data');
                                    setCustomRange(range);
                                }
                            }} 
                        />
                    </div>
                </div>
                
                <div className="w-full overflow-x-auto">
                    <table className="w-full text-left border-collapse font-sans">
                        <thead>
                            <tr className="border-b border-border text-[8px] md:text-[10px] text-muted-foreground bg-card uppercase font-mono tracking-tighter md:tracking-widest">
                                <th className="hidden md:table-cell px-6 py-3 font-normal w-10">#</th>
                                <th className="px-0.5 md:px-4 py-2 md:py-3 font-normal cursor-pointer group" onClick={() => handleSort('product_name')}>
                                    <div className="flex items-center">
                                        Produto {getSortIcon('product_name')}
                                    </div>
                                </th>
                                <th className="px-0.5 md:px-4 py-2 md:py-3 font-normal cursor-pointer group text-right" onClick={() => handleSort('total_revenue')}>
                                    <div className="flex items-center justify-end">
                                        Faturam. {getSortIcon('total_revenue')}
                                    </div>
                                </th>
                                <th className="px-0.5 md:px-4 py-2 md:py-3 font-normal cursor-pointer group text-right" onClick={() => handleSort('items')}>
                                    <div className="flex items-center justify-end">
                                        Itens {getSortIcon('items')}
                                    </div>
                                </th>
                                <th className="px-0.5 md:px-4 py-2 md:py-3 font-normal cursor-pointer group text-right" onClick={() => handleSort('acos')}>
                                    <div className="flex items-center justify-end">
                                        Acos {getSortIcon('acos')}
                                    </div>
                                </th>
                                <th className="px-0.5 md:px-4 py-2 md:py-3 font-normal cursor-pointer group text-right" onClick={() => handleSort('tacos')}>
                                    <div className="flex items-center justify-end">
                                        Tacos {getSortIcon('tacos')}
                                    </div>
                                </th>
                                <th className="px-0.5 md:px-4 py-2 md:py-3 font-normal cursor-pointer group text-right" onClick={() => handleSort('margin_percent')}>
                                    <div className="flex items-center justify-end">
                                        Margem {getSortIcon('margin_percent')}
                                    </div>
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {topByRevenue.map((p: any, i: number) => {
                                const isExpanded = expandedSku === p.product_sku
                                return (
                                    <Fragment key={i}>
                                        <tr 
                                            onClick={() => setExpandedSku(isExpanded ? null : p.product_sku)}
                                            className="border-b border-slate-100 dark:border-white/[0.04] hover:bg-card transition-colors cursor-pointer"
                                        >
                                            <td className="hidden md:table-cell px-6 py-3.5 text-[10px] font-mono text-muted-foreground">{String(i+1).padStart(2,'0')}</td>
                                            <td className="px-0.5 md:px-4 py-2 md:py-3.5">
                                                <p className="text-[9px] md:text-sm font-bold text-foreground line-clamp-2 md:line-clamp-1 max-w-[90px] min-w-[70px] md:min-w-0 md:max-w-[400px] md:truncate leading-tight">{p.product_name}</p>
                                                <p className="text-[7px] md:text-[10px] font-mono text-muted-foreground mt-0.5">{p.product_sku || `SKU-00${i}`}</p>
                                            </td>
                                            <td className="px-0.5 md:px-4 py-2 md:py-3.5 text-right text-[9px] md:text-sm font-mono font-bold text-foreground tabular-nums">{formatCurrencyWithCents(p.total_revenue)}</td>
                                            <td className="px-0.5 md:px-4 py-2 md:py-3.5 text-right">
                                                <p className="text-[9px] md:text-sm font-mono text-muted-foreground tabular-nums leading-tight">{formatNumber(p.items_sold || p.orders_count)}</p>
                                                <p className="text-[7px] md:text-[10px] font-mono text-muted-foreground tabular-nums mt-0.5">{formatNumber(p.orders_count)} ped.</p>
                                            </td>
                                            <td className="px-0.5 md:px-4 py-2 md:py-3.5 text-right text-[9px] md:text-sm font-mono text-muted-foreground tabular-nums">{p.acos?.toFixed(1) || '0.0'}%</td>
                                            <td className="px-0.5 md:px-4 py-2 md:py-3.5 text-right text-[9px] md:text-sm font-mono text-muted-foreground tabular-nums">{p.tacos?.toFixed(1) || '0.0'}%</td>
                                            <td className="px-0.5 md:px-4 py-2 md:py-3.5 text-right text-[9px] md:text-sm font-mono tabular-nums">
                                                <span className={(p.margin_percent || 0) >= 15 ? 'text-emerald-600 font-medium' : 'text-amber-600 font-medium'}>{(p.margin_percent || 0).toFixed(1)}%</span>
                                            </td>
                                        </tr>
                                        {isExpanded && (
                                            <ProductChannelBreakdown
                                                sku={p.product_sku || ""}
                                                productName={p.product_name}
                                                startDate={startDate}
                                                endDate={endDate}
                                            />
                                        )}
                                    </Fragment>
                                )
                            })}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
        </div>
    )
}
