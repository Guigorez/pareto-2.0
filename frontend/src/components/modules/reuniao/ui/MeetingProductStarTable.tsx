import { cn } from "@/lib/utils"

interface MeetingProductStarTableProps {
  products: any[]
}

export function MeetingProductStarTable({ products }: MeetingProductStarTableProps) {
  const formatCurrencyRaw = (value: number) => 
    new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)

  return (
    <div className="flex flex-col h-[520px] relative">
      {/* Header Strip */}
      <div className="border-b-2 border-slate-900 dark:border-white pb-2 mx-6 md:mx-12 flex justify-between items-end gap-4 text-[9px] font-bold uppercase tracking-widest text-slate-400 shrink-0">
        <div className="flex-[3] min-w-0 flex items-center gap-4">
          <div className="w-6 shrink-0" />
          <div>Produto</div>
        </div>
        <div className="flex-1 text-center hidden md:block">Desempenho</div>
        <div className="flex-1 text-right hidden md:block">Faturamento</div>
        <div className="flex-1 text-right hidden md:block">Margem</div>
      </div>

      {/* Scrollable Container */}
      <div className="flex-1 overflow-y-auto pt-2 pb-8 px-4 md:px-8 custom-scrollbar">
        {products.length === 0 ? (
          <div className="py-12 text-center text-[11px] font-bold tracking-widest uppercase text-slate-400">
            Nenhum produto encontrado.
          </div>
        ) : (
          <div className="space-y-1">
            {products.map((p, i) => {
              const skuDisplay = p.product_sku || p.id || `SKU-${1000 + i * 45 + 23}`
              const margin = p.margin_percent ?? 0
              const acos = p.acos ?? 0
              const tacos = p.tacos ?? 0
              const orders = p.orders_count ?? 0
              const revenue = p.total_revenue ?? 0
              
              return (
                <div 
                  key={i}
                  className="group flex flex-col md:flex-row items-start md:items-center py-2.5 gap-2 border-b border-dashed border-slate-200 dark:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-white/[0.01] px-2 md:px-4 mx-2 md:mx-4 transition-colors rounded-xl"
                >
                  {/* Info / Produto */}
                  <div className="flex-[3] min-w-0 flex items-start gap-4 flex-col md:flex-row w-full md:w-auto">
                    <div className="flex items-center gap-2">
                        <div className="shrink-0 mt-0.5 text-[10px] font-black text-slate-300 dark:text-slate-600 w-6 tracking-tighter">
                            #{(i + 1).toString().padStart(2, '0')}
                        </div>
                    </div>
                    <div className="min-w-0 flex-1">
                        <h4 className="text-[13px] font-black tracking-tight text-slate-900 dark:text-white truncate">{p.product_name}</h4>
                        <p className="font-mono text-[9px] text-slate-400 mt-0.5">{skuDisplay}</p>
                    </div>
                  </div>

                  {/* Mobile Layout */}
                  <div className="flex w-full md:hidden justify-between flex-wrap gap-y-4 pt-2 border-t border-slate-100 dark:border-slate-800/50 mt-2">
                    <div className="w-1/2">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">Pedidos</p>
                        <p className="text-base font-bold text-slate-900 dark:text-white">{orders}</p>
                    </div>
                    <div className="w-1/2 text-right">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">Faturamento</p>
                        <p className="text-base font-black text-slate-900 dark:text-white tracking-tighter">
                            R$ {formatCurrencyRaw(revenue)}
                        </p>
                    </div>
                    <div className="w-1/2">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">ACOS / TACOS</p>
                        <p className="text-xs font-bold text-slate-600 dark:text-slate-400 font-mono">
                            {acos > 0 ? acos.toFixed(1) : '--'} / {tacos > 0 ? tacos.toFixed(1) : '--'}
                        </p>
                    </div>
                    <div className="w-1/2 text-right">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">Margem</p>
                        <div className="inline-flex items-baseline gap-1">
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

                  {/* Desktop Desempenho */}
                  <div className="hidden md:flex flex-1 text-center w-full md:w-auto flex-row md:flex-col justify-between md:justify-center">
                    <div>
                        <p className="text-[16px] leading-none font-black tracking-tighter text-slate-900 dark:text-white">{orders}</p>
                        <p className="text-[8px] uppercase font-bold tracking-widest text-slate-400 mt-1">pedidos</p>
                    </div>
                    <div className="mt-1.5 flex items-center justify-center gap-1.5 text-[9px] font-bold text-slate-500 dark:text-slate-400 font-mono tracking-tighter">
                        <span className="opacity-60">AC</span> <span>{acos > 0 ? acos.toFixed(1) : '--'}</span>
                        <span className="text-slate-300 dark:text-slate-700 mx-0.5">•</span>
                        <span className="opacity-60">TAC</span> <span>{tacos > 0 ? tacos.toFixed(1) : '--'}</span>
                    </div>
                  </div>

                  {/* Desktop Faturamento */}
                  <div className="hidden md:block flex-1 text-left md:text-right w-full md:w-auto">
                    <p className="text-[15px] font-black text-slate-900 dark:text-white tracking-tighter">
                        <span className="text-[10px] text-slate-400 mr-0.5 font-bold">R$</span>
                        {formatCurrencyRaw(revenue)}
                    </p>
                  </div>

                  {/* Desktop Margem */}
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
              )
            })}
          </div>
        )}
      </div>
      <div className="absolute bottom-0 left-0 right-0 h-10 bg-gradient-to-t from-white dark:from-[#0a0a0a] to-transparent pointer-events-none" />
    </div>
  )
}
