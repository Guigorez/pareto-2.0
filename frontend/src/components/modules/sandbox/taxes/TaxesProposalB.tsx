"use client"

import { useState } from "react"

/**
 * PROPOSAL B: "Terminal Data"
 * 
 * Dark mode, inspired by ProposalOne (The Terminal).
 * Monospaced numbers, achromatic palette, keyboard-first feel.
 * Both NCM and SISCOMEX in a unified surface with tab switcher.
 * Inline-expandable rows for editing.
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

export function TaxesProposalB() {
    const [search, setSearch] = useState('')
    const [activeTab, setActiveTab] = useState<'ncm' | 'siscomex'>('ncm')
    const [expandedId, setExpandedId] = useState<number | null>(null)

    const filtered = MOCK_NCMS.filter(n =>
        n.ncm_code.includes(search) || n.description.toLowerCase().includes(search.toLowerCase())
    )

    const fmtBrl = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

    return (
        <div className="min-h-[600px] rounded-xl overflow-hidden" style={{ background: '#0a0a0a' }}>
            {/* Top Bar */}
            <div className="flex items-center justify-between px-6 py-4 border-b" style={{ borderColor: '#1a1a1a' }}>
                <div className="flex items-center gap-3">
                    <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="text-[13px] font-semibold tracking-wide" style={{ color: '#e5e5e5' }}>
                        Gerenciamento de Taxas
                    </span>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded" style={{ background: '#1a1a1a', color: '#666' }}>
                        {activeTab === 'ncm' ? `${filtered.length} NCMs` : `${SISCOMEX_FEES.length} faixas`}
                    </span>
                </div>
                <div className="flex items-center gap-2">
                    {activeTab === 'ncm' && (
                        <div className="relative">
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Buscar..."
                                className="h-8 pl-3 pr-8 text-[13px] rounded-md border-0 outline-none w-[220px]"
                                style={{ background: '#141414', color: '#ccc', caretColor: '#ccc' }}
                            />
                            <kbd className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-mono px-1.5 py-0.5 rounded" style={{ background: '#1a1a1a', color: '#555' }}>
                                /
                            </kbd>
                        </div>
                    )}
                    {activeTab === 'ncm' && (
                        <button className="h-8 px-4 text-[12px] font-semibold rounded-md transition-colors" style={{ background: '#fff', color: '#0a0a0a' }}>
                            + Novo NCM
                        </button>
                    )}
                </div>
            </div>

            {/* Tab Switcher */}
            <div className="flex items-center gap-6 px-6 border-b" style={{ borderColor: '#141414' }}>
                {[
                    { id: 'ncm' as const, label: 'REGRAS NCM' },
                    { id: 'siscomex' as const, label: 'SISCOMEX' },
                ].map(tab => (
                    <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className="py-3 text-[10px] font-bold uppercase tracking-widest border-b-2 transition-colors"
                        style={{
                            borderColor: activeTab === tab.id ? '#e5e5e5' : 'transparent',
                            color: activeTab === tab.id ? '#e5e5e5' : '#444',
                        }}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            {/* NCM Tab */}
            {activeTab === 'ncm' && (
                <div>
                    {/* Column Headers */}
                    <div className="grid grid-cols-12 px-6 py-2.5 text-[10px] font-semibold uppercase tracking-widest" style={{ color: '#444', borderBottom: '1px solid #141414' }}>
                        <div className="col-span-2">NCM</div>
                        <div className="col-span-3">Descrição</div>
                        <div className="col-span-1 text-right">II</div>
                        <div className="col-span-1 text-right">IPI</div>
                        <div className="col-span-1 text-right">PIS</div>
                        <div className="col-span-1 text-right">COFINS</div>
                        <div className="col-span-1 text-right">ICMS</div>
                        <div className="col-span-2 text-right">Carga Total</div>
                    </div>

                    {/* Rows */}
                    {filtered.map(ncm => {
                        const totalTax = ncm.ii + ncm.ipi + ncm.pis + ncm.cofins + ncm.icms
                        const isExpanded = expandedId === ncm.id

                        return (
                            <div key={ncm.id}>
                                <div
                                    className="grid grid-cols-12 items-center px-6 py-3 cursor-pointer transition-colors"
                                    style={{
                                        borderBottom: '1px solid #111',
                                        background: isExpanded ? '#111' : 'transparent',
                                    }}
                                    onClick={() => setExpandedId(isExpanded ? null : ncm.id)}
                                    onMouseEnter={(e) => { if (!isExpanded) e.currentTarget.style.background = '#0f0f0f' }}
                                    onMouseLeave={(e) => { if (!isExpanded) e.currentTarget.style.background = 'transparent' }}
                                >
                                    <div className="col-span-2 flex items-center gap-2">
                                        <span className="text-[13px] font-mono font-bold" style={{ color: '#e5e5e5' }}>
                                            {ncm.ncm_code}
                                        </span>
                                    </div>
                                    <div className="col-span-3">
                                        <span className="text-[12px]" style={{ color: '#777' }}>
                                            {ncm.description}
                                        </span>
                                    </div>
                                    <div className="col-span-1 text-right text-[12px] font-mono" style={{ color: '#999' }}>
                                        {ncm.ii.toFixed(2)}%
                                    </div>
                                    <div className="col-span-1 text-right text-[12px] font-mono" style={{ color: '#999' }}>
                                        {ncm.ipi.toFixed(2)}%
                                    </div>
                                    <div className="col-span-1 text-right text-[12px] font-mono" style={{ color: '#999' }}>
                                        {ncm.pis.toFixed(2)}%
                                    </div>
                                    <div className="col-span-1 text-right text-[12px] font-mono" style={{ color: '#999' }}>
                                        {ncm.cofins.toFixed(2)}%
                                    </div>
                                    <div className="col-span-1 text-right text-[12px] font-mono font-bold" style={{ color: '#e5e5e5' }}>
                                        {ncm.icms.toFixed(2)}%
                                    </div>
                                    <div className="col-span-2 text-right text-[12px] font-mono font-bold" style={{ color: totalTax > 30 ? '#f97316' : '#22c55e' }}>
                                        {totalTax.toFixed(2)}%
                                    </div>
                                </div>

                                {/* Expanded: Inline Edit Panel */}
                                {isExpanded && (
                                    <div className="px-6 py-5 grid grid-cols-12 gap-6" style={{ background: '#0e0e0e', borderBottom: '1px solid #1a1a1a' }}>
                                        <div className="col-span-5">
                                            <h4 className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: '#555' }}>
                                                Taxas Individuais
                                            </h4>
                                            <div className="space-y-2">
                                                {[
                                                    { label: 'Imposto de Importação (II)', value: ncm.ii },
                                                    { label: 'IPI', value: ncm.ipi },
                                                    { label: 'PIS', value: ncm.pis },
                                                    { label: 'COFINS', value: ncm.cofins },
                                                    { label: 'ICMS', value: ncm.icms },
                                                ].map(row => (
                                                    <div key={row.label} className="flex justify-between items-center py-1">
                                                        <span className="text-[11px]" style={{ color: '#666' }}>{row.label}</span>
                                                        <span className="text-[12px] font-mono" style={{ color: '#aaa' }}>
                                                            {row.value.toFixed(2)}%
                                                        </span>
                                                    </div>
                                                ))}
                                                <div className="flex justify-between items-center py-1.5 mt-1 border-t" style={{ borderColor: '#1a1a1a' }}>
                                                    <span className="text-[11px] font-bold" style={{ color: '#888' }}>Carga Tributária Total</span>
                                                    <span className="text-[14px] font-mono font-bold" style={{ color: '#fff' }}>
                                                        {totalTax.toFixed(2)}%
                                                    </span>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="col-span-4">
                                            <h4 className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: '#555' }}>
                                                Impacto no Custo
                                            </h4>
                                            <div className="space-y-3">
                                                <div>
                                                    <div className="text-[10px]" style={{ color: '#555' }}>Produto USD 100</div>
                                                    <div className="text-[18px] font-bold font-mono" style={{ color: '#e5e5e5' }}>
                                                        +${totalTax.toFixed(0)}
                                                    </div>
                                                    <div className="text-[10px]" style={{ color: '#444' }}>em impostos estimados</div>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="col-span-3 flex flex-col gap-2">
                                            <h4 className="text-[10px] font-bold uppercase tracking-widest mb-1" style={{ color: '#555' }}>
                                                Ações
                                            </h4>
                                            <button
                                                className="w-full h-8 text-[11px] font-semibold rounded-md border transition-colors"
                                                style={{ borderColor: '#333', color: '#aaa', background: 'transparent' }}
                                                onMouseEnter={(e) => { e.currentTarget.style.borderColor = '#555'; e.currentTarget.style.color = '#fff' }}
                                                onMouseLeave={(e) => { e.currentTarget.style.borderColor = '#333'; e.currentTarget.style.color = '#aaa' }}
                                            >
                                                Editar Taxas
                                            </button>
                                            <button
                                                className="w-full h-8 text-[11px] font-semibold rounded-md border transition-colors"
                                                style={{ borderColor: '#2a1a1a', color: '#f87171', background: 'transparent' }}
                                                onMouseEnter={(e) => { e.currentTarget.style.borderColor = '#7f1d1d'; e.currentTarget.style.background = '#1a0a0a' }}
                                                onMouseLeave={(e) => { e.currentTarget.style.borderColor = '#2a1a1a'; e.currentTarget.style.background = 'transparent' }}
                                            >
                                                Excluir
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )
                    })}

                    {/* Bottom Bar */}
                    <div className="flex items-center justify-between px-6 py-3" style={{ borderTop: '1px solid #141414' }}>
                        <div className="flex items-center gap-4 text-[11px] font-mono" style={{ color: '#444' }}>
                            <span>Total NCMs: <span style={{ color: '#e5e5e5' }}>{filtered.length}</span></span>
                            <span>·</span>
                            <span>ICMS médio: <span style={{ color: '#e5e5e5' }}>{(filtered.reduce((a, n) => a + n.icms, 0) / filtered.length || 0).toFixed(2)}%</span></span>
                        </div>
                        <div className="flex items-center gap-2 text-[10px] font-mono" style={{ color: '#333' }}>
                            <kbd className="px-1.5 py-0.5 rounded" style={{ background: '#141414' }}>↑↓</kbd>
                            <span>navegar</span>
                            <kbd className="px-1.5 py-0.5 rounded" style={{ background: '#141414' }}>⏎</kbd>
                            <span>expandir</span>
                        </div>
                    </div>
                </div>
            )}

            {/* SISCOMEX Tab */}
            {activeTab === 'siscomex' && (
                <div>
                    {/* Column Headers */}
                    <div className="grid grid-cols-12 px-6 py-2.5 text-[10px] font-semibold uppercase tracking-widest" style={{ color: '#444', borderBottom: '1px solid #141414' }}>
                        <div className="col-span-3">Qtd NCMs</div>
                        <div className="col-span-4">Referência</div>
                        <div className="col-span-3 text-right">Valor Taxa</div>
                        <div className="col-span-2 text-right">Δ Anterior</div>
                    </div>

                    {SISCOMEX_FEES.map((fee, i) => {
                        const prev = i > 0 ? SISCOMEX_FEES[i - 1].value : fee.value
                        const delta = fee.value - prev

                        return (
                            <div
                                key={fee.ncms}
                                className="grid grid-cols-12 items-center px-6 py-3 transition-colors"
                                style={{ borderBottom: '1px solid #111' }}
                                onMouseEnter={(e) => e.currentTarget.style.background = '#0f0f0f'}
                                onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                            >
                                <div className="col-span-3 flex items-center gap-2">
                                    <span className="text-[13px] font-mono font-bold" style={{ color: '#e5e5e5' }}>
                                        {fee.ncms}
                                    </span>
                                    <span className="text-[11px]" style={{ color: '#555' }}>
                                        NCM{fee.ncms > 1 ? 's' : ''}
                                    </span>
                                </div>
                                <div className="col-span-4">
                                    <span className="text-[11px]" style={{ color: '#555' }}>
                                        Portaria ME nº 4.131/2021
                                    </span>
                                </div>
                                <div className="col-span-3 text-right">
                                    <span className="text-[13px] font-mono font-bold" style={{ color: '#e5e5e5' }}>
                                        {fmtBrl(fee.value)}
                                    </span>
                                </div>
                                <div className="col-span-2 text-right">
                                    <span className="text-[11px] font-mono" style={{ color: delta > 0 ? '#f97316' : '#666' }}>
                                        {delta > 0 ? `+${fmtBrl(delta)}` : '—'}
                                    </span>
                                </div>
                            </div>
                        )
                    })}

                    {/* Info Footer */}
                    <div className="mx-6 my-4 p-3 rounded-md" style={{ background: '#111', border: '1px solid #1a1a1a' }}>
                        <p className="text-[11px] leading-relaxed" style={{ color: '#666' }}>
                            <span className="font-bold" style={{ color: '#888' }}>Cálculo automático:</span> O sistema identifica o nº de NCMs únicos na DI e aplica o valor correspondente. Acima de 2 NCMs → R$ 244,00 + R$ 23,60/NCM adicional.
                        </p>
                    </div>

                    {/* Bottom Bar */}
                    <div className="flex items-center justify-between px-6 py-3" style={{ borderTop: '1px solid #141414' }}>
                        <span className="text-[11px] font-mono" style={{ color: '#444' }}>
                            {SISCOMEX_FEES.length} faixas cadastradas
                        </span>
                    </div>
                </div>
            )}
        </div>
    )
}
