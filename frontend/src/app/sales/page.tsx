'use client'

import { useSalesDashboard } from "@/hooks/use-sales"
import { useAdsDashboard } from "@/hooks/use-ads"
import { Loader2, AlertCircle, Camera, Calendar as CalendarIcon } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { useState, useMemo } from "react"
import { formatCurrency, formatCurrencyWithCents, formatNumber, cn } from "@/lib/utils"
import { XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Area, AreaChart } from 'recharts'
import { subDays, startOfMonth, endOfMonth, isSameDay } from "date-fns"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { ptBR } from "date-fns/locale"
import { DateRange } from "react-day-picker"
import { ProductChannelBreakdown } from "@/components/modules/sales/ProductChannelBreakdown"
import { Fragment } from "react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import * as htmlToImage from "html-to-image"
import { Download, Image as ImageIcon } from "lucide-react"

export default function SalesPage() {
    const [dateFilter, setDateFilter] = useState<'hoje' | 'ontem' | 'mes' | 'data'>('hoje')
    const [customRange, setCustomRange] = useState<DateRange | undefined>(undefined)
    const [expandedSku, setExpandedSku] = useState<string | null>(null)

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
                <td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatCurrency(data.kpis.total_revenue)}</td>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>Ticket Médio</strong></td>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatCurrency(avgTicketCalc)}</td>
            </tr>
            <tr>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>Pedidos</strong></td>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;">${data.kpis.total_orders}</td>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>Margem Líquida</strong></td>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;">${data.kpis.gross_margin_percent?.toFixed(2) || '0.00'}%</td>
            </tr>
        </table>`

        const topByRevenue = [...data.top_products].sort((a: any, b: any) => b.total_revenue - a.total_revenue).slice(0, 10)
        
        const productsRows = topByRevenue.map(p => {
            return `<tr>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;">${p.product_sku || 'S/N'} - ${p.product_name}</td>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatCurrency(p.total_revenue)}</td>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;">${p.orders_count}</td>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;">${(p.margin_percent || 0).toFixed(2)}%</td>
            </tr>`
        }).join('')

        const productsTable = `<table style="border-collapse:collapse;width:100%;font-family:sans-serif;font-size:12px;">
            <tr><th colspan="4" style="background:#f8fafc;font-size:16px;text-align:left;padding:12px 10px;border:1px solid #cbd5e1;">Top Produtos</th></tr>
            <tr>
                <th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">Produto / SKU</th>
                <th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">Faturamento</th>
                <th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">Volume</th>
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

    if (isLoading) {
        return (
            <div className="flex h-[80vh] items-center justify-center bg-white rounded-xl border border-slate-200">
                <Loader2 className="h-8 w-8 text-slate-800 animate-spin" />
            </div>
        )
    }

    if (error || !data) {
        return (
            <div className="flex h-[80vh] items-center justify-center bg-white p-4 rounded-xl border border-slate-200">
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
    const topByRevenue = [...(top_products || [])].sort((a: any, b: any) => b.total_revenue - a.total_revenue).slice(0, 10)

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
                <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-lg">
                    <p className="text-slate-500 text-[10px] font-mono mb-1">{label}</p>
                    <p className="text-slate-900 font-mono text-sm font-bold tabular-nums">
                        R$ {formatCurrency(payload[0].value).replace('R$', '').trim()}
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
        <div id="dashboard-content" className="text-slate-900 animate-in fade-in duration-700 space-y-6 p-2 bg-white rounded-xl">
            

            {/* 2. Core KPIs (5 Columns for the exact requested metrics) */}
            <div className="grid grid-cols-2 md:grid-cols-5 border border-slate-200 rounded-xl bg-white shadow-sm overflow-hidden">
                <div className="p-6 border-r border-b md:border-b-0 border-slate-200 bg-white">
                    <p className="text-slate-500 text-[10px] font-mono uppercase mb-2">Faturamento</p>
                    <p className="text-3xl font-bold tabular-nums tracking-tighter text-emerald-600">
                        {formatCurrency(kpis?.total_revenue || 0)}
                    </p>
                </div>
                <div className="p-6 border-r border-b md:border-b-0 border-slate-200 bg-white">
                    <p className="text-slate-500 text-[10px] font-mono uppercase mb-2">Ticket Médio</p>
                    <p className="text-3xl font-bold tabular-nums tracking-tighter text-slate-900">
                        {formatCurrency(avgTicket)}
                    </p>
                </div>
                <div className="p-6 border-r border-b md:border-b-0 border-slate-200 bg-white">
                    <p className="text-slate-500 text-[10px] font-mono uppercase mb-2">Pedidos</p>
                    <p className="text-3xl font-bold tabular-nums tracking-tighter text-slate-900">
                        {formatNumber(kpis?.total_orders || 0)} <span className="text-slate-400 text-base font-normal">UN</span>
                    </p>
                </div>
                <div className="p-6 border-r border-slate-200 bg-white">
                    <p className="text-slate-500 text-[10px] font-mono uppercase mb-2">Margem Líquida</p>
                    <p className="text-3xl font-bold tabular-nums tracking-tighter text-amber-600">
                        {kpis?.gross_margin_percent?.toFixed(2) || '0.00'}%
                    </p>
                </div>
                <div className="p-6 bg-white">
                    <p className="text-slate-500 text-[10px] font-mono uppercase mb-2">ACOS / TACOS</p>
                    <p className="text-3xl font-bold tabular-nums tracking-tighter text-blue-600">
                        {adsDashboard?.acos?.toFixed(1) || '0.0'} <span className="text-slate-300 text-xl font-light">/</span> {adsDashboard?.tacos?.toFixed(1) || '0.0'}
                    </p>
                </div>
            </div>

            {/* 3. Middle Section: Chart + (Channels & Cities) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 border border-slate-200 rounded-xl bg-white shadow-sm overflow-hidden">
                
                {/* Chart (2/3 width) */}
                <div className="lg:col-span-2 p-6 border-r border-b lg:border-b-0 border-slate-200 bg-slate-50/50">
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">Tendência de Receita</h3>
                    </div>
                    <div className="h-[150px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={revenueSeries} margin={{ top: 0, left: 0, right: 0, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="colorRev" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#0f172a" stopOpacity={0.05}/>
                                        <stop offset="95%" stopColor="#0f172a" stopOpacity={0}/>
                                    </linearGradient>
                                </defs>
                                <CartesianGrid vertical={false} stroke="rgba(15,23,42,0.06)" />
                                <XAxis dataKey="formattedDate" axisLine={false} tickLine={false} tick={{ fill: 'rgba(15,23,42,0.6)', fontSize: 10, fontFamily: 'monospace' }} dy={8} />
                                <YAxis axisLine={false} tickLine={false} tick={{ fill: 'rgba(15,23,42,0.6)', fontSize: 10, fontFamily: 'monospace' }} tickFormatter={(v) => `${v >= 1000 ? (v/1000).toFixed(0) + 'k' : v}`} dx={-10} />
                                <Tooltip content={<CustomTooltip />} cursor={{ stroke: 'rgba(15,23,42,0.08)' }} />
                                <Area type="monotone" dataKey="value" stroke="#0f172a" strokeWidth={1.5} fillOpacity={1} fill="url(#colorRev)" activeDot={{ r: 3, fill: '#fff', stroke: '#0f172a', strokeWidth: 2 }} />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Meta Info (1/3 width): Split into two stacked blocks */}
                <div className="flex flex-col bg-white">
                    <div className="p-6 border-b border-slate-200 flex-1 flex flex-col justify-center">
                        <h3 className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-4">Canais Principais</h3>
                        <div className="space-y-3">
                            {(channel_performance || []).slice(0, 3).map((c: any) => {
                                const share = ((c.revenue / (kpis?.total_revenue || 1)) * 100).toFixed(1)
                                return (
                                    <div key={c.channel_name} className="flex items-center justify-between">
                                        <span className="text-xs font-bold text-slate-800 uppercase truncate">{c.channel_name}</span>
                                        <div className="flex items-center gap-3">
                                            <div className="w-16 h-1 bg-slate-100 rounded-full overflow-hidden">
                                                <div className="h-full bg-slate-800" style={{ width: `${share}%` }} />
                                            </div>
                                            <span className="text-[10px] font-mono text-slate-500 tabular-nums w-8 text-right">{share}%</span>
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    </div>
                    <div className="p-6 flex-1 flex flex-col justify-center">
                        <h3 className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-4">Top Cidades</h3>
                        <div className="space-y-3">
                            {(city_performance || []).slice(0, 3).map((city) => (
                                <div key={city.city_name} className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-slate-800 uppercase truncate pr-2">{city.city_name}</span>
                                    <span className="text-[10px] font-mono text-slate-500 tabular-nums">R$ {(city.revenue / 1000).toFixed(1)}k</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            {/* 4. The Wide Table (Bottom) */}
            <div className="border border-slate-200 rounded-xl bg-white shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white">
                    <h3 className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">Top Produtos</h3>
                    
                    {/* Interactive Filters */}
                    <div className="flex items-center gap-3">
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <button className="flex items-center gap-2 bg-white border border-slate-200 text-slate-700 px-4 py-1.5 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider hover:bg-slate-50 transition-colors">
                                    <Camera className="w-3 h-3" />
                                    <span>Export</span>
                                </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" className="w-48 font-mono text-xs shadow-xl border-slate-200">
                                <DropdownMenuItem onClick={handleExportImage} className="cursor-pointer flex items-center gap-2 py-2">
                                    <ImageIcon className="w-4 h-4 text-blue-500" />
                                    <span>Salvar Imagem (PNG)</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={handleExportExcel} className="cursor-pointer flex items-center gap-2 py-2">
                                    <Download className="w-4 h-4 text-emerald-500" />
                                    <span>Baixar Planilha (Excel)</span>
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>

                        <div className="flex bg-slate-100 border border-slate-200 rounded-md p-0.5 items-center">
                            {(['hoje', 'ontem', 'mes'] as const).map((f) => (
                                <button
                                    key={f}
                                    onClick={() => setDateFilter(f)}
                                    className={cn(
                                        "px-4 py-1.5 rounded text-[10px] font-mono uppercase tracking-wider transition-all",
                                        dateFilter === f ? "bg-white text-slate-900 shadow-sm font-semibold" : "text-slate-500 hover:text-slate-800"
                                    )}
                                >
                                    {f}
                                </button>
                            ))}
                            
                            <Popover>
                                <PopoverTrigger asChild>
                                    <button
                                        className={cn(
                                            "px-4 py-1.5 rounded text-[10px] font-mono uppercase tracking-wider transition-all flex items-center gap-1.5",
                                            dateFilter === 'data' ? "bg-white text-slate-900 shadow-sm font-semibold" : "text-slate-500 hover:text-slate-800"
                                        )}
                                    >
                                        <CalendarIcon className="w-3 h-3 opacity-60" />
                                        <span>{customRangeLabel}</span>
                                    </button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0 rounded-xl shadow-xl border-slate-200" align="end">
                                    <Calendar
                                        initialFocus
                                        mode="range"
                                        defaultMonth={customRange?.from || new Date()}
                                        selected={customRange}
                                        onSelect={(range) => {
                                            setCustomRange(range)
                                            if (range?.from) {
                                                setDateFilter('data')
                                            }
                                        }}
                                        numberOfMonths={2}
                                        locale={ptBR}
                                    />
                                </PopoverContent>
                            </Popover>
                        </div>
                    </div>
                </div>
                
                <div className="w-full overflow-x-auto">
                    <table className="w-full text-left border-collapse font-sans">
                        <thead>
                            <tr className="border-b border-slate-200 text-[10px] text-slate-500 bg-slate-50 uppercase font-mono tracking-widest">
                                <th className="px-6 py-3 font-normal w-10">#</th>
                                <th className="px-4 py-3 font-normal">Produto / SKU</th>
                                <th className="px-4 py-3 font-normal text-right">Faturamento</th>
                                <th className="px-4 py-3 font-normal text-right">Volume</th>
                                <th className="px-4 py-3 font-normal text-right">Acos</th>
                                <th className="px-4 py-3 font-normal text-right">Tacos</th>
                                <th className="px-4 py-3 font-normal text-right">Margem</th>
                            </tr>
                        </thead>
                        <tbody>
                            {topByRevenue.map((p: any, i: number) => {
                                const isExpanded = expandedSku === p.product_sku
                                return (
                                    <Fragment key={i}>
                                        <tr 
                                            onClick={() => setExpandedSku(isExpanded ? null : p.product_sku)}
                                            className="border-b border-slate-100 hover:bg-slate-50/50 transition-colors cursor-pointer"
                                        >
                                            <td className="px-6 py-3.5 text-[10px] font-mono text-slate-400">{String(i+1).padStart(2,'0')}</td>
                                            <td className="px-4 py-3.5">
                                                <p className="text-sm font-bold text-slate-800 truncate max-w-[200px] md:max-w-[400px]">{p.product_name}</p>
                                                <p className="text-[10px] font-mono text-slate-400 mt-0.5">{p.product_sku || `SKU-00${i}`}</p>
                                            </td>
                                            <td className="px-4 py-3.5 text-right text-sm font-mono font-bold text-slate-900 tabular-nums">{formatCurrencyWithCents(p.total_revenue)}</td>
                                            <td className="px-4 py-3.5 text-right text-sm font-mono text-slate-600 tabular-nums">{formatNumber(p.orders_count)}</td>
                                            <td className="px-4 py-3.5 text-right text-sm font-mono text-slate-600 tabular-nums">{p.acos?.toFixed(1) || '0.0'}%</td>
                                            <td className="px-4 py-3.5 text-right text-sm font-mono text-slate-600 tabular-nums">{p.tacos?.toFixed(1) || '0.0'}%</td>
                                            <td className="px-4 py-3.5 text-right text-sm font-mono tabular-nums">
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
    )
}
