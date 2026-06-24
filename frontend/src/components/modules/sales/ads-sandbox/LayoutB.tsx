'use client'

import { useState } from 'react'
import { ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Search } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * LAYOUT B — "Vercel Sem Bordas"
 * 
 * Mesma estrutura de produção (grid-cols-12), mas sem o container
 * com bordas arredondadas. Os elementos "flutuam" no fundo preto puro.
 * O toolbar e o footer não estão encapsulados — são linhas horizontais
 * diretas como no dashboard real do vercel.com/dashboard.
 * 
 * Diferenças principais do Layout A:
 * - Sem rounded-2xl wrapper externo
 * - Toolbar é uma linha horizontal simples com border-b
 * - Linhas da tabela usam hover mais agressivo
 * - Footer é colado e usa bg puro sem painel
 * - Botão primário branco (estilo Vercel) em vez de azul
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

export function LayoutB() {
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
            {/* ── Toolbar: Flat, borderless, raw Vercel feel ── */}
            <div className="flex flex-col gap-4 pb-4 mb-0 border-b border-white/[0.08] lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                    {/* Date Selector */}
                    <div className="flex items-center gap-1.5">
                        <button className="h-8 w-8 flex items-center justify-center rounded-md border border-white/10 hover:bg-white/5 transition-colors">
                            <ChevronLeft className="h-4 w-4 text-white/60" />
                        </button>
                        <div className="px-4 py-1.5">
                            <span className="text-sm font-semibold tracking-tight text-[#ededed] tabular-nums">
                                18/06/2025 — 24/06/2025
                            </span>
                        </div>
                        <button className="h-8 w-8 flex items-center justify-center rounded-md border border-white/10 hover:bg-white/5 transition-colors">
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
                            className="h-9 w-full sm:w-[320px] pl-9 pr-4 py-2 bg-transparent border border-white/10 rounded-lg text-xs font-medium text-[#ededed] placeholder:text-white/30 focus:outline-none focus:ring-1 focus:ring-white/20 transition-all"
                        />
                    </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2">
                    <button className="px-4 py-2 rounded-md text-xs font-medium text-white/50 hover:text-white transition-colors">
                        Exportar Excel
                    </button>
                    <button className="px-4 py-2 rounded-md text-xs font-medium text-white/50 hover:text-white transition-colors">
                        Excluir
                    </button>
                    <button className="px-5 py-2 rounded-md bg-white text-black text-xs font-bold hover:bg-white/90 transition-colors">
                        Novo planejamento
                    </button>
                </div>
            </div>

            {/* ── Table Header ── */}
            <div className="grid grid-cols-12 gap-4 px-4 py-3 border-b border-white/[0.08] text-[10px] font-bold uppercase tracking-widest text-white/30">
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
            <div className="divide-y divide-white/[0.04]">
                {filtered.map((product) => {
                    const isExpanded = expanded.has(product.id)
                    const usage = product.weekly_budget > 0 ? (product.weekly_spent / product.weekly_budget) * 100 : 0

                    return (
                        <div key={product.id}>
                            {/* Product Row */}
                            <div
                                className="grid grid-cols-12 gap-4 px-4 py-4 items-center cursor-pointer hover:bg-white/[0.03] transition-colors group"
                                onClick={() => toggle(product.id)}
                            >
                                <div className="col-span-3 flex items-center gap-3">
                                    {isExpanded ? <ChevronUp className="h-3 w-3 text-white/40 shrink-0" /> : <ChevronDown className="h-3 w-3 text-white/40 shrink-0" />}
                                    <div>
                                        <div className="text-sm font-semibold text-[#ededed]">{product.product_name}</div>
                                        <div className="text-[10px] font-mono text-white/30">{product.product_sku}</div>
                                    </div>
                                </div>
                                <div className="col-span-1 text-right text-sm tabular-nums text-white/50">
                                    {fmt(product.weekly_budget)}
                                </div>
                                <div className="col-span-1 text-right text-sm tabular-nums font-semibold text-[#ededed]">
                                    {fmt(product.weekly_spent)}
                                </div>
                                <div className="col-span-1 text-right">
                                    <span className={cn(
                                        "text-sm tabular-nums font-semibold",
                                        usage > 100 ? "text-[#f43f5e]" : usage > 80 ? "text-[#f5a623]" : "text-white/50"
                                    )}>
                                        {pct(usage)}
                                    </span>
                                </div>
                                <div className="col-span-1 text-right text-sm tabular-nums text-[#ededed]">
                                    {product.total_orders_with_ads}
                                </div>
                                <div className="col-span-1 text-right text-sm tabular-nums text-white/50">
                                    {product.total_orders}
                                </div>
                                <div className="col-span-2 text-right text-sm tabular-nums font-semibold text-[#0070f3]">
                                    {pct(product.weekly_acos)}
                                </div>
                                <div className="col-span-2 text-right text-sm tabular-nums font-semibold text-[#4ade80]">
                                    {pct(product.weekly_tacos)}
                                </div>
                            </div>

                            {/* Expanded */}
                            {isExpanded && (
                                <div className="border-t border-white/[0.04] animate-in fade-in slide-in-from-top-1 duration-200">
                                    {/* Marketplace tabs */}
                                    <div className="flex items-center gap-3 px-4 py-3 border-b border-white/[0.04]">
                                        {product.marketplaces.map((mkt) => (
                                            <div key={mkt.name} className="flex items-center gap-2 text-[11px] text-white/50">
                                                <span className="font-semibold text-[#ededed]">{mkt.name}</span>
                                                <span className="text-white/20">·</span>
                                                <span className="tabular-nums">{fmt(mkt.spent)}</span>
                                                <span className="text-white/20">·</span>
                                                <span className="tabular-nums text-[#0070f3]">{pct(mkt.acos)}</span>
                                            </div>
                                        ))}
                                    </div>

                                    {/* Daily breakdown */}
                                    <div className="divide-y divide-white/[0.03]">
                                        {product.days.map((day) => (
                                            <div key={day.date} className="grid grid-cols-[100px_1fr_1fr_1fr_1fr_1fr_1fr] items-center gap-4 px-4 py-2.5 hover:bg-white/[0.02] transition-colors">
                                                <div>
                                                    <span className="text-[11px] font-semibold text-white/60">{day.day}</span>
                                                    <span className="text-[10px] text-white/20 ml-2">{day.date}</span>
                                                </div>
                                                <div className="text-right text-[11px] tabular-nums text-white/40">{fmt(day.budget)}</div>
                                                <div className={cn("text-right text-[11px] tabular-nums font-semibold", day.spent > day.budget ? "text-[#f43f5e]" : "text-[#ededed]")}>{fmt(day.spent)}</div>
                                                <div className="text-right text-[11px] tabular-nums text-[#ededed]">{day.ads}</div>
                                                <div className="text-right text-[11px] tabular-nums text-white/40">{day.total}</div>
                                                <div className="text-right text-[11px] tabular-nums text-[#0070f3]">{pct(day.acos)}</div>
                                                <div className="text-right text-[11px] tabular-nums text-[#4ade80]">{pct(day.tacos)}</div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )
                })}
            </div>

            {/* ── Footer Totals ── */}
            <div className="border-t border-white/[0.08] px-4 py-4 mt-0">
                <div className="grid grid-cols-12 gap-4 items-center">
                    <div className="col-span-3 text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">
                        Totais da Semana
                    </div>
                    <div className="col-span-1 text-right text-sm tabular-nums font-bold text-white/50">
                        {fmt(totals.budget)}
                    </div>
                    <div className="col-span-1 text-right text-sm tabular-nums font-bold text-[#ededed]">
                        {fmt(totals.spent)}
                    </div>
                    <div className="col-span-1 text-right text-sm tabular-nums font-bold text-[#ededed]">
                        {pct(totals.budget > 0 ? (totals.spent / totals.budget) * 100 : 0)}
                    </div>
                    <div className="col-span-1 text-right text-sm tabular-nums font-bold text-[#ededed]">
                        {totals.ads}
                    </div>
                    <div className="col-span-1 text-right text-sm tabular-nums font-bold text-[#ededed]">
                        {totals.total}
                    </div>
                    <div className="col-span-2 text-right text-sm tabular-nums font-bold text-[#0070f3]">
                        15.2%
                    </div>
                    <div className="col-span-2 text-right text-sm tabular-nums font-bold text-[#4ade80]">
                        6.5%
                    </div>
                </div>
            </div>
        </div>
    )
}
