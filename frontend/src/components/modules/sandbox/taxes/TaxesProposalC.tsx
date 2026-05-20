"use client"

import { useState } from "react"

/**
 * PROPOSAL C: "Split Panel"
 * 
 * Light mode, unified layout. Both NCM rules and SISCOMEX shown
 * side-by-side in a 12-col grid (8+4). No tabs needed — everything
 * visible at once. NCM table on the left, SISCOMEX reference + 
 * summary stats on the right sticky panel.
 * 
 * Same design tokens as PurchasesExplorer:
 * - bg-white, border-slate-100, bg-slate-50/30
 * - text-[10px] uppercase tracking-[0.2em] headers
 * - h-9 inputs, rounded-lg
 */

const MOCK_NCMS = [
    { id: 1, ncm_code: '800000', description: 'teste', ii: 5.00, ipi: 4.00, pis: 3.00, cofins: 2.00, icms: 0.00 },
    { id: 2, ncm_code: '85167920', description: 'Air Fryers', ii: 18.00, ipi: 7.80, pis: 2.10, cofins: 9.65, icms: 2.60 },
    { id: 3, ncm_code: '85094050', description: 'Mixers', ii: 18.00, ipi: 6.50, pis: 2.10, cofins: 9.65, icms: 2.60 },
]

const SISCOMEX_FEES = [
    { ncms: 1, value: 214.50 },
    { ncms: 2, value: 244.00 },
    { ncms: 3, value: 267.60 },
    { ncms: 4, value: 291.20 },
    { ncms: 5, value: 314.80 },
]

export function TaxesProposalC() {
    const [search, setSearch] = useState('')

    const filtered = MOCK_NCMS.filter(n =>
        n.ncm_code.includes(search) || n.description.toLowerCase().includes(search.toLowerCase())
    )

    const fmtBrl = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

    return (
        <div className="w-full bg-white rounded-xl overflow-hidden border border-slate-100">
            {/* Toolbar */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50/30">
                <div className="flex items-center gap-4">
                    <h2 className="text-[14px] font-bold tracking-tight text-slate-900">
                        Gerenciamento de Taxas
                    </h2>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-50 text-slate-400 border border-slate-100">
                        {filtered.length} NCMs · {SISCOMEX_FEES.length} FAIXAS
                    </span>
                </div>
                <div className="flex items-center gap-3">
                    <div className="relative group">
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Buscar NCM ou descrição..."
                            className="h-9 pl-3 pr-10 text-[12px] rounded-lg border border-slate-200 outline-none w-[260px] transition-all focus:border-slate-400 focus:ring-4 focus:ring-slate-50 placeholder:text-slate-400"
                        />
                        <kbd className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 text-slate-400 group-focus-within:border-slate-300">
                            /
                        </kbd>
                    </div>
                    <button className="h-9 px-4 text-[11px] font-bold uppercase tracking-widest text-slate-600 bg-white border border-slate-200 rounded-lg hover:border-slate-400 hover:text-slate-900 transition-all shadow-sm flex items-center gap-2 whitespace-nowrap">
                        <span className="text-[14px] leading-none">+</span>
                        Novo NCM
                    </button>
                </div>
            </div>

            {/* Split Layout */}
            <div className="grid grid-cols-12">
                {/* Left: NCM Table (8 cols) */}
                <div className="col-span-12 lg:col-span-8 border-r border-slate-100">
                    {/* Section Label */}
                    <div className="px-4 py-2 border-b border-slate-100 bg-slate-50/30">
                        <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">Regras NCM</span>
                    </div>

                    {/* Column Headers */}
                    <div className="grid grid-cols-12 px-4 py-2.5 border-b border-slate-100 bg-slate-50/20">
                        <div className="col-span-2 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">NCM</div>
                        <div className="col-span-3 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">Descrição</div>
                        <div className="col-span-1 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 text-right">II</div>
                        <div className="col-span-1 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 text-right">IPI</div>
                        <div className="col-span-1 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 text-right">PIS</div>
                        <div className="col-span-1 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 text-right">COFINS</div>
                        <div className="col-span-1 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 text-right">ICMS</div>
                        <div className="col-span-2 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 text-center">Ações</div>
                    </div>

                    {/* Data Rows */}
                    {filtered.length === 0 ? (
                        <div className="py-16 text-center text-[12px] text-slate-400">
                            Nenhum NCM encontrado.
                        </div>
                    ) : (
                        filtered.map(ncm => (
                            <div
                                key={ncm.id}
                                className="grid grid-cols-12 items-center px-4 py-3 border-b border-slate-50 hover:bg-slate-50/50 transition-colors group"
                            >
                                <div className="col-span-2 text-[13px] font-mono font-bold text-slate-800">
                                    {ncm.ncm_code}
                                </div>
                                <div className="col-span-3 text-[12px] text-slate-500 truncate">
                                    {ncm.description}
                                </div>
                                <div className="col-span-1 text-right text-[12px] font-mono text-slate-600">
                                    {ncm.ii.toFixed(2)}%
                                </div>
                                <div className="col-span-1 text-right text-[12px] font-mono text-slate-600">
                                    {ncm.ipi.toFixed(2)}%
                                </div>
                                <div className="col-span-1 text-right text-[12px] font-mono text-slate-600">
                                    {ncm.pis.toFixed(2)}%
                                </div>
                                <div className="col-span-1 text-right text-[12px] font-mono text-slate-600">
                                    {ncm.cofins.toFixed(2)}%
                                </div>
                                <div className="col-span-1 text-right text-[12px] font-mono font-bold text-slate-900">
                                    {ncm.icms.toFixed(2)}%
                                </div>
                                <div className="col-span-2 flex justify-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <button className="h-7 w-7 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors">
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                                        </svg>
                                    </button>
                                    <button className="h-7 w-7 rounded-md flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors">
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                            <polyline points="3 6 5 6 21 6" />
                                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                        </svg>
                                    </button>
                                </div>
                            </div>
                        ))
                    )}

                </div>

                {/* Right: SISCOMEX + Stats Sidebar (4 cols) */}
                <div className="col-span-12 lg:col-span-4 bg-slate-50/30">
                    {/* SISCOMEX Scale */}
                    <div className="p-6 border-b border-slate-100">
                        <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] mb-4 text-slate-400">Escala SISCOMEX</h3>
                        <div className="space-y-0">
                            {SISCOMEX_FEES.map(fee => (
                                <div key={fee.ncms} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
                                    <div className="flex items-center gap-2">
                                        <span className="text-[12px] font-mono font-bold text-slate-700">{fee.ncms}</span>
                                        <span className="text-[11px] text-slate-400">NCM{fee.ncms > 1 ? 's' : ''}</span>
                                    </div>
                                    <span className="text-[12px] font-mono font-bold text-slate-800">
                                        {fmtBrl(fee.value)}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Info */}
                    <div className="p-6">
                        <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] mb-3 text-slate-400">Referência Legal</h3>
                        <p className="text-[11px] text-slate-500 leading-relaxed">
                            Portaria ME nº 4.131/2021. Acima de 2 NCMs na DI, soma-se <span className="font-bold text-slate-700">R$ 23,60</span> por NCM adicional ao valor base.
                        </p>
                        <div className="mt-4 p-3 rounded-lg border border-slate-100 bg-white">
                            <div className="flex items-center justify-between text-[11px]">
                                <span className="text-slate-500">Base (1 NCM)</span>
                                <span className="font-mono font-bold text-slate-800">R$ 214,50</span>
                            </div>
                            <div className="flex items-center justify-between text-[11px] mt-1">
                                <span className="text-slate-500">Base (2 NCMs)</span>
                                <span className="font-mono font-bold text-slate-800">R$ 244,00</span>
                            </div>
                            <div className="flex items-center justify-between text-[11px] mt-1 pt-2 border-t border-slate-50">
                                <span className="text-slate-500">+Adicional</span>
                                <span className="font-mono font-bold text-slate-800">R$ 23,60/NCM</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}
