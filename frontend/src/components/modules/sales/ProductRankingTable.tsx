import { ProductPerformance } from "@/types/dashboard"
import { ProductChannelBreakdown } from "./ProductChannelBreakdown"
import { Fragment, useState } from "react"
import { cn } from "@/lib/utils"
// import { ChevronDown, ChevronRight } from "lucide-react"

interface ProductRankingTableProps {
    products: ProductPerformance[]
    startDate?: Date
    endDate?: Date
}

export function ProductRankingTable({ products, startDate, endDate }: ProductRankingTableProps) {
    const [expandedKey, setExpandedKey] = useState<string | null>(null)

    const toggleExpand = (key: string) => {
        setExpandedKey(current => current === key ? null : key)
    }

    const formatCurrencyRaw = (value: number) => 
        new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)

    return (
        <div className="bg-white dark:bg-[#0a0a0a] rounded-[16px] shadow-sm ring-1 ring-slate-200 dark:ring-white/5 pt-6 overflow-hidden relative w-full h-full flex flex-col">
            {/* Header Strip - Uses mx to indent the border from card walls */}
            <div className="border-b-2 border-slate-900 dark:border-white pb-2 mx-6 md:mx-12 flex justify-between items-end gap-4 text-[9px] font-bold uppercase tracking-widest text-slate-400 shrink-0">
                {/* Spacer to align with product name instead of rank index */}
                <div className="flex-[3] min-w-0 flex items-center gap-4">
                    <div className="w-6 shrink-0" /> {/* Spacer for the #01 index */}
                    <div>Produto</div>
                </div>
                <div className="flex-1 text-center hidden md:block">Desempenho</div>
                <div className="flex-1 text-right hidden md:block">Faturamento</div>
                <div className="flex-1 text-right hidden md:block">Margem</div>
            </div>

            {/* Scrollable Container */}
            <div className="flex-1 overflow-y-auto pt-2 pb-6 px-4 md:px-8">
                {products.length === 0 ? (
                    <div className="py-12 text-center text-sm font-medium text-slate-500">
                        Nenhum produto encontrado neste período.
                    </div>
                ) : (
                    <div className="space-y-1">
                        {products.map((p, i) => {
                            const skuDisplay = p.product_sku || `SKU-${1000 + i * 45 + 23}`
                            const currentKey = p.product_sku || p.product_name
                            const isExpanded = expandedKey === currentKey
                            const margin = p.margin_percent ?? 0

                            return (
                                <Fragment key={currentKey}>
                                    <div 
                                        onClick={() => toggleExpand(currentKey)}
                                        className={cn(
                                            "group flex flex-col md:flex-row items-start md:items-center py-2 gap-2 border-b border-dashed border-slate-200 dark:border-slate-800 last:border-0 hover:bg-slate-50/50 dark:hover:bg-white/[0.01] px-2 md:px-4 mx-2 md:mx-4 transition-colors cursor-pointer rounded-xl",
                                            isExpanded && "bg-slate-50/80 dark:bg-slate-800/20 shadow-inner"
                                        )}
                                    >
                                        
                                        {/* Info / Produto - Adjusted gap to match header strip inner alignment */}
                                        <div className="flex-[3] min-w-0 flex items-start gap-4 flex-col md:flex-row w-full md:w-auto">
                                            <div className="flex items-center gap-2">
                                                <div className="shrink-0 mt-0.5 text-[10px] font-black text-slate-300 dark:text-slate-600 w-6 selection:bg-transparent tracking-tighter">
                                                    #{(i + 1).toString().padStart(2, '0')}
                                                </div>
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <h4 className="text-[13px] font-black tracking-tight text-slate-900 dark:text-white truncate">{p.product_name}</h4>
                                                <p className="font-mono text-[9px] text-slate-400 mt-0.5">{skuDisplay}</p>
                                            </div>
                                        </div>

                                        {/* Mobile Quick Overview (visible only on small screens for metrics context) */}
                                        <div className="flex w-full md:hidden justify-between flex-wrap gap-y-4 pt-2 border-t border-slate-100 dark:border-slate-800/50 mt-2">
                                            <div className="w-1/2">
                                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">Pedidos</p>
                                                <p className="text-base font-bold text-slate-900 dark:text-white">{p.orders_count}</p>
                                            </div>
                                            <div className="w-1/2 text-right">
                                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">Faturamento</p>
                                                <p className="text-base font-black text-slate-900 dark:text-white tracking-tighter">
                                                    R$ {formatCurrencyRaw(p.total_revenue)}
                                                </p>
                                            </div>
                                            <div className="w-1/2">
                                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">ACOS / TACOS</p>
                                                <p className="text-xs font-bold text-slate-600 dark:text-slate-400 font-mono">
                                                    {p.acos > 0 ? p.acos.toFixed(1) : '--'} / {p.tacos > 0 ? p.tacos.toFixed(1) : '--'}
                                                </p>
                                            </div>
                                            <div className="w-1/2 text-right">
                                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">Margem</p>
                                                <div className={cn(
                                                    "inline-flex items-baseline gap-1"
                                                )}>
                                                    <span className={cn(
                                                        "text-base font-black tracking-tighter",
                                                        margin >= 20 ? "text-emerald-500" :
                                                        margin >= 15 ? "text-yellow-500" :
                                                        "text-rose-500"
                                                    )}>{margin.toFixed(1)}</span>
                                                    <span className={cn(
                                                        "font-bold text-xs",
                                                        margin >= 20 ? "text-emerald-500" :
                                                        margin >= 15 ? "text-yellow-500" :
                                                        "text-rose-500"
                                                    )}>%</span>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Desktop Metrics */}
                                        {/* Desempenho (Pedidos + Ads) */}
                                        <div className="hidden md:flex flex-1 text-center w-full md:w-auto flex-row md:flex-col justify-between md:justify-center">
                                            <div>
                                                <p className="text-sm font-bold text-slate-900 dark:text-white leading-none">{p.orders_count}</p>
                                                <p className="text-[9px] uppercase font-bold tracking-widest text-slate-400 mt-1">pedidos</p>
                                            </div>
                                            <div className="md:mt-1 flex items-center justify-center gap-1.5 text-[10px] font-bold text-slate-500 dark:text-slate-400 font-mono">
                                                <span className="opacity-70">AC</span> <span>{p.acos > 0 ? p.acos.toFixed(1) : '--'}</span>
                                                <span className="text-slate-300 dark:text-slate-700">•</span>
                                                <span className="opacity-70">TAC</span> <span>{p.tacos > 0 ? p.tacos.toFixed(1) : '--'}</span>
                                            </div>
                                        </div>

                                        {/* Faturamento */}
                                        <div className="hidden md:block flex-1 text-left md:text-right w-full md:w-auto">
                                            <p className="text-[15px] font-black text-slate-900 dark:text-white tracking-tighter">
                                                <span className="text-[10px] text-slate-400 mr-0.5 font-bold">R$</span>
                                                {formatCurrencyRaw(p.total_revenue)}
                                            </p>
                                        </div>

                                        {/* Margem */}
                                        <div className="hidden md:flex flex-1 md:block justify-between items-center md:items-end flex-col text-right w-full md:w-auto">
                                            <div className="inline-flex items-baseline gap-1">
                                                <span className={cn(
                                                    "text-[15px] font-black tracking-tighter",
                                                    margin >= 20 ? "text-emerald-500" :
                                                    margin >= 15 ? "text-yellow-500" :
                                                    "text-rose-500"
                                                )}>{margin.toFixed(1)}</span>
                                                <span className={cn(
                                                    "font-bold text-[10px]",
                                                    margin >= 20 ? "text-emerald-500" :
                                                    margin >= 15 ? "text-yellow-500" :
                                                    "text-rose-500"
                                                )}>%</span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Expanded Row Content */}
                                    {isExpanded && (
                                        <div className="px-4 py-8 md:px-12 bg-slate-50/50 dark:bg-slate-800/10 border-b border-dashed border-slate-200 dark:border-slate-800 rounded-xl my-2 mx-2 md:mx-4">
                                            <ProductChannelBreakdown
                                                sku={p.product_sku || ""}
                                                productName={p.product_name}
                                                startDate={startDate}
                                                endDate={endDate}
                                            />
                                        </div>
                                    )}
                                </Fragment>
                            )
                        })}
                    </div>
                )}
            </div>
            
            {/* Fade effect at the bottom for scrollable area (optional, adds depth) */}
            <div className="absolute bottom-0 left-0 right-0 h-6 bg-gradient-to-t from-white dark:from-[#0a0a0a] to-transparent pointer-events-none rounded-b-[16px]" />
        </div>
    )
}
