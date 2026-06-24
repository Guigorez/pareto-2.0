'use client'

import { useState } from 'react'
import { ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Search, Trash2, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * LAYOUT A — "Vercel Clássico"
 * 
 * Replica fielmente a estrutura de produção do AdsWeeklyPlanner,
 * convertendo todas as cores do tema light (slate, white, fafafa)
 * para o padrão visual-vercel.md (bg-black, #0a0a0a, border-white/[0.08]).
 * 
 * Estrutura mantida: grid-cols-12, seletor de datas com setas,
 * busca, botões de ação, linhas expandíveis, rodapé de totais.
 */

const mockProducts = [
    {
        id: '1',
        product_name: 'Fone Bluetooth ANC Pro',
        product_sku: 'SKU-0012',
        weekly_budget: 5000,
        weekly_spent: 4250.50,
        total_orders_with_ads: 142,
        total_orders: 450,
        weekly_acos: 12.5,
        weekly_tacos: 4.2,
        marketplaces: [
            { name: 'Shopee', budget: 3000, spent: 2600, ads: 89, total: 280, acos: 11.2, tacos: 3.8 },
            { name: 'Mercado Livre', budget: 2000, spent: 1650.50, ads: 53, total: 170, acos: 14.5, tacos: 4.9 },
        ],
        days: [
            { day: 'Seg', date: '18/06', budget: 715, spent: 680, ads: 22, total: 65, acos: 11.0, tacos: 3.9 },
            { day: 'Ter', date: '19/06', budget: 715, spent: 590, ads: 18, total: 60, acos: 13.2, tacos: 4.1 },
            { day: 'Qua', date: '20/06', budget: 715, spent: 720, ads: 24, total: 70, acos: 10.8, tacos: 3.7 },
            { day: 'Qui', date: '21/06', budget: 715, spent: 610, ads: 19, total: 62, acos: 12.9, tacos: 4.3 },
            { day: 'Sex', date: '22/06', budget: 715, spent: 750, ads: 26, total: 72, acos: 10.5, tacos: 3.6 },
            { day: 'Sáb', date: '23/06', budget: 715, spent: 550, ads: 17, total: 68, acos: 14.0, tacos: 4.5 },
            { day: 'Dom', date: '24/06', budget: 715, spent: 350, ads: 16, total: 53, acos: 15.1, tacos: 5.0 },
        ]
    },
    {
        id: '2',
        product_name: 'Teclado Mecânico RGB',
        product_sku: 'SKU-0042',
        weekly_budget: 2500,
        weekly_spent: 2650,
        total_orders_with_ads: 89,
        total_orders: 210,
        weekly_acos: 18.2,
        weekly_tacos: 8.5,
        marketplaces: [
            { name: 'Shopee', budget: 1500, spent: 1700, ads: 52, total: 130, acos: 17.0, tacos: 7.9 },
            { name: 'Amazon', budget: 1000, spent: 950, ads: 37, total: 80, acos: 20.1, tacos: 9.5 },
        ],
        days: [
            { day: 'Seg', date: '18/06', budget: 358, spent: 390, ads: 14, total: 32, acos: 17.5, tacos: 8.2 },
            { day: 'Ter', date: '19/06', budget: 358, spent: 410, ads: 13, total: 30, acos: 19.0, tacos: 8.9 },
            { day: 'Qua', date: '20/06', budget: 358, spent: 370, ads: 12, total: 29, acos: 18.1, tacos: 8.4 },
            { day: 'Qui', date: '21/06', budget: 358, spent: 380, ads: 13, total: 31, acos: 17.8, tacos: 8.3 },
            { day: 'Sex', date: '22/06', budget: 358, spent: 400, ads: 14, total: 33, acos: 18.5, tacos: 8.7 },
            { day: 'Sáb', date: '23/06', budget: 358, spent: 350, ads: 12, total: 28, acos: 19.2, tacos: 9.0 },
            { day: 'Dom', date: '24/06', budget: 358, spent: 350, ads: 11, total: 27, acos: 19.8, tacos: 9.3 },
        ]
    },
    {
        id: '3',
        product_name: 'Monitor Ultrawide 34"',
        product_sku: 'SKU-0108',
        weekly_budget: 8000,
        weekly_spent: 3200,
        total_orders_with_ads: 56,
        total_orders: 120,
        weekly_acos: 14.8,
        weekly_tacos: 6.9,
        marketplaces: [
            { name: 'Mercado Livre', budget: 5000, spent: 2100, ads: 35, total: 78, acos: 13.5, tacos: 6.2 },
            { name: 'Amazon', budget: 3000, spent: 1100, ads: 21, total: 42, acos: 17.2, tacos: 8.1 },
        ],
        days: [
            { day: 'Seg', date: '18/06', budget: 1143, spent: 480, ads: 9, total: 18, acos: 14.2, tacos: 6.5 },
            { day: 'Ter', date: '19/06', budget: 1143, spent: 510, ads: 8, total: 17, acos: 15.0, tacos: 7.1 },
            { day: 'Qua', date: '20/06', budget: 1143, spent: 460, ads: 8, total: 18, acos: 14.5, tacos: 6.7 },
            { day: 'Qui', date: '21/06', budget: 1143, spent: 440, ads: 7, total: 16, acos: 15.3, tacos: 7.3 },
            { day: 'Sex', date: '22/06', budget: 1143, spent: 490, ads: 9, total: 19, acos: 14.0, tacos: 6.4 },
            { day: 'Sáb', date: '23/06', budget: 1143, spent: 420, ads: 8, total: 17, acos: 15.5, tacos: 7.2 },
            { day: 'Dom', date: '24/06', budget: 1143, spent: 400, ads: 7, total: 15, acos: 16.0, tacos: 7.8 },
        ]
    },
]

const fmt = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)
const pct = (v: number) => `${v.toFixed(1)}%`

export function LayoutA() {
    const [expanded, setExpanded] = useState<Set<string>>(new Set())
    const [search, setSearch] = useState('')

    const toggle = (id: string) => {
        setExpanded(prev => {
            const next = new Set(prev)
            next.has(id) ? next.delete(id) : next.add(id)
            return next
        })
    }

    const filtered = mockProducts.filter(p =>
        !search || p.product_name.toLowerCase().includes(search.toLowerCase()) || p.product_sku.toLowerCase().includes(search.toLowerCase())
    )

    const totals = filtered.reduce((acc, p) => ({
        budget: acc.budget + p.weekly_budget,
        spent: acc.spent + p.weekly_spent,
        ads: acc.ads + p.total_orders_with_ads,
        total: acc.total + p.total_orders,
    }), { budget: 0, spent: 0, ads: 0, total: 0 })

    return (
        <div className="w-full space-y-0">
            {/* ── Toolbar: Replicates production exactly ── */}
            <div className="flex flex-col gap-4 bg-[#0a0a0a] border border-white/[0.08] rounded-t-2xl p-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                    {/* Date Selector (arrows like production) */}
                    <div className="flex items-center gap-1.5">
                        <button className="h-8 w-8 flex items-center justify-center rounded-md hover:bg-white/5 transition-colors">
                            <ChevronLeft className="h-4 w-4 text-white/60" />
                        </button>
                        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10">
                            <span className="text-[11px] font-bold tracking-tight text-[#ededed] min-w-[140px] text-center tabular-nums">
                                18/06/2025 - 24/06/2025
                            </span>
                        </div>
                        <button className="h-8 w-8 flex items-center justify-center rounded-md hover:bg-white/5 transition-colors">
                            <ChevronRight className="h-4 w-4 text-white/60" />
                        </button>
                    </div>

                    {/* Search */}
                    <div className="relative group">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-white/30 group-focus-within:text-[#0070f3] transition-colors" />
                        <input
                            type="text"
                            placeholder="Buscar produto, marketplace ou SKU..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="h-9 w-full sm:w-[320px] pl-9 pr-4 py-2 bg-black border border-white/10 rounded-lg text-xs font-medium text-[#ededed] placeholder:text-white/30 focus:outline-none focus:ring-1 focus:ring-[#0070f3] transition-all"
                        />
                    </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                    <button className="border border-white/10 px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors text-white/50 hover:text-white text-xs font-medium">
                        Exportar Excel
                    </button>
                    <button className="border border-white/10 px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors text-white/50 hover:text-white text-xs font-medium">
                        Excluir
                    </button>
                    <button className="px-4 py-2 rounded-lg bg-[#0070f3] hover:bg-[#0070f3]/90 transition-colors text-white text-xs font-bold">
                        Novo planejamento
                    </button>
                </div>
            </div>

            {/* ── Table Header (grid-cols-12, same as production) ── */}
            <div className="grid grid-cols-12 gap-4 p-4 bg-[#050505] border-x border-white/[0.08] text-[10px] font-bold uppercase tracking-widest text-white/40">
                <div className="col-span-3">Produto</div>
                <div className="col-span-1 text-right">Orçamento</div>
                <div className="col-span-1 text-right">Gasto</div>
                <div className="col-span-1 text-right">Uso</div>
                <div className="col-span-1 text-right">Ads</div>
                <div className="col-span-1 text-right">Total</div>
                <div className="col-span-2 text-right">ACOS semana</div>
                <div className="col-span-2 text-right">TACOS semana</div>
            </div>

            {/* ── Rows ── */}
            <div className="divide-y divide-white/5 border-x border-white/[0.08]">
                {filtered.map((product) => {
                    const isExpanded = expanded.has(product.id)
                    const usage = product.weekly_budget > 0 ? (product.weekly_spent / product.weekly_budget) * 100 : 0

                    return (
                        <div key={product.id}>
                            {/* Product Row */}
                            <div
                                className="grid grid-cols-12 gap-4 p-4 items-center cursor-pointer hover:bg-white/[0.02] transition-colors group"
                                onClick={() => toggle(product.id)}
                            >
                                <div className="col-span-3 flex items-center gap-3">
                                    <div className="flex items-center justify-center h-6 w-6 rounded-md bg-white/5 group-hover:bg-white/10 transition-colors">
                                        {isExpanded ? <ChevronUp className="h-3.5 w-3.5 text-white/60" /> : <ChevronDown className="h-3.5 w-3.5 text-white/60" />}
                                    </div>
                                    <div>
                                        <div className="text-xs font-bold text-[#ededed]">{product.product_name}</div>
                                        <div className="text-[10px] font-mono text-white/40">{product.product_sku}</div>
                                    </div>
                                </div>
                                <div className="col-span-1 text-right text-xs font-mono tabular-nums font-bold text-white/60">
                                    {fmt(product.weekly_budget)}
                                </div>
                                <div className="col-span-1 text-right text-xs font-mono tabular-nums font-bold text-[#ededed]">
                                    {fmt(product.weekly_spent)}
                                </div>
                                <div className="col-span-1 text-right">
                                    <span className={cn(
                                        "text-xs font-mono tabular-nums font-bold",
                                        usage > 100 ? "text-[#f43f5e]" : usage > 80 ? "text-[#f5a623]" : "text-white/60"
                                    )}>
                                        {pct(usage)}
                                    </span>
                                </div>
                                <div className="col-span-1 text-right text-xs font-mono tabular-nums font-bold text-[#ededed]">
                                    {product.total_orders_with_ads}
                                </div>
                                <div className="col-span-1 text-right text-xs font-mono tabular-nums font-bold text-[#ededed]">
                                    {product.total_orders}
                                </div>
                                <div className="col-span-2 text-right text-xs font-mono tabular-nums font-bold text-[#0070f3]">
                                    {pct(product.weekly_acos)}
                                </div>
                                <div className="col-span-2 text-right text-xs font-mono tabular-nums font-bold text-[#4ade80]">
                                    {pct(product.weekly_tacos)}
                                </div>
                            </div>

                            {/* Expanded: Marketplace + Daily Breakdown */}
                            {isExpanded && (
                                <div className="bg-[#050505] border-t border-white/5 animate-in fade-in slide-in-from-top-2 duration-200">
                                    {/* Marketplace pills */}
                                    <div className="flex items-center gap-2 px-4 py-3 border-b border-white/5">
                                        {product.marketplaces.map((mkt) => (
                                            <span key={mkt.name} className="px-3 py-1 rounded-md bg-white/5 border border-white/10 text-[10px] font-bold text-white/60">
                                                {mkt.name} · {fmt(mkt.spent)} · ACOS {pct(mkt.acos)}
                                            </span>
                                        ))}
                                    </div>

                                    {/* Daily grid */}
                                    <div className="divide-y divide-white/5">
                                        {product.days.map((day) => (
                                            <div key={day.date} className="grid grid-cols-[110px_1fr_1fr_1fr_1fr_1fr_1fr] items-center gap-4 px-4 py-3">
                                                <div>
                                                    <div className="text-[10px] font-bold uppercase tracking-wide text-white/60">{day.day}</div>
                                                    <div className="text-[10px] text-white/30">{day.date}</div>
                                                </div>
                                                <div className="text-right">
                                                    <div className="text-[9px] uppercase text-white/30 mb-1">Orçamento</div>
                                                    <div className="text-xs font-mono tabular-nums text-white/60">{fmt(day.budget)}</div>
                                                </div>
                                                <div className="text-right">
                                                    <div className="text-[9px] uppercase text-white/30 mb-1">Gasto</div>
                                                    <div className={cn("text-xs font-mono tabular-nums", day.spent > day.budget ? "text-[#f43f5e]" : "text-[#ededed]")}>{fmt(day.spent)}</div>
                                                </div>
                                                <div className="text-right">
                                                    <div className="text-[9px] uppercase text-white/30 mb-1">Ads</div>
                                                    <div className="text-xs font-mono tabular-nums text-[#ededed]">{day.ads}</div>
                                                </div>
                                                <div className="text-right">
                                                    <div className="text-[9px] uppercase text-white/30 mb-1">Total</div>
                                                    <div className="text-xs font-mono tabular-nums text-white/60">{day.total}</div>
                                                </div>
                                                <div className="text-right">
                                                    <div className="text-[9px] uppercase text-white/30 mb-1">ACOS</div>
                                                    <div className="text-xs font-mono tabular-nums text-[#0070f3]">{pct(day.acos)}</div>
                                                </div>
                                                <div className="text-right">
                                                    <div className="text-[9px] uppercase text-white/30 mb-1">TACOS</div>
                                                    <div className="text-xs font-mono tabular-nums text-[#4ade80]">{pct(day.tacos)}</div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )
                })}
            </div>

            {/* ── Footer Totals (same as production) ── */}
            <div className="bg-[#0a0a0a] border border-white/[0.08] rounded-b-2xl p-4">
                <div className="grid grid-cols-12 gap-4 items-center">
                    <div className="col-span-3 text-[10px] font-black uppercase tracking-[0.3em] text-[#ededed]">
                        Totais da Semana
                    </div>
                    <div className="col-span-1 text-right text-xs font-mono tabular-nums font-black text-white/60">
                        {fmt(totals.budget)}
                    </div>
                    <div className="col-span-1 text-right text-xs font-mono tabular-nums font-black text-[#ededed]">
                        {fmt(totals.spent)}
                    </div>
                    <div className="col-span-1 text-right text-xs font-mono tabular-nums font-black text-[#ededed]">
                        {pct(totals.budget > 0 ? (totals.spent / totals.budget) * 100 : 0)}
                    </div>
                    <div className="col-span-1 text-right text-xs font-mono tabular-nums font-black text-[#ededed]">
                        {totals.ads}
                    </div>
                    <div className="col-span-1 text-right text-xs font-mono tabular-nums font-black text-[#ededed]">
                        {totals.total}
                    </div>
                    <div className="col-span-2 text-right text-xs font-mono tabular-nums font-black text-[#0070f3]">
                        15.2%
                    </div>
                    <div className="col-span-2 text-right text-xs font-mono tabular-nums font-black text-[#4ade80]">
                        6.5%
                    </div>
                </div>
            </div>
        </div>
    )
}
