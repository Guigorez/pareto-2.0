"use client"

import { MOCK_OPERATIONS } from "./mockData"
import { useState } from "react"

/**
 * PROPOSAL 4: "The Terminal"
 * Inspired by Linear + Raycast. 
 * Full dark mode. Monospaced data. Keyboard-first feel.
 * Single surface with inline-expandable rows.
 * Zero cards, zero borders — pure data density.
 */

const STATUS_MAP: Record<string, { label: string; dot: string }> = {
    negociacao: { label: 'NEGOCIAÇÃO', dot: 'bg-yellow-400' },
    fabricacao: { label: 'FABRICAÇÃO', dot: 'bg-orange-400' },
    estufagem: { label: 'ESTUFAGEM', dot: 'bg-orange-500' },
    embarcado: { label: 'EMBARCADO', dot: 'bg-sky-400' },
    transporte: { label: 'TRANSPORTE', dot: 'bg-blue-400' },
    aduana: { label: 'ADUANA', dot: 'bg-red-400' },
    entregue: { label: 'ENTREGUE', dot: 'bg-emerald-400' },
}

export function ProposalOne() {
    const [expandedId, setExpandedId] = useState<number | null>(null)
    const [search, setSearch] = useState('')

    const fmt = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v)
    const fmtUsd = (v: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v)

    const filtered = MOCK_OPERATIONS.filter(op =>
        op.name.toLowerCase().includes(search.toLowerCase()) ||
        op.description?.toLowerCase().includes(search.toLowerCase())
    )

    return (
        <div className="min-h-[700px] rounded-xl overflow-hidden" style={{ background: '#0a0a0a' }}>
            {/* Top Bar */}
            <div className="flex items-center justify-between px-6 py-4 border-b" style={{ borderColor: '#1a1a1a' }}>
                <div className="flex items-center gap-3">
                    <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="text-[13px] font-semibold tracking-wide" style={{ color: '#e5e5e5' }}>
                        Operações de Importação
                    </span>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded" style={{ background: '#1a1a1a', color: '#666' }}>
                        {filtered.length} registros
                    </span>
                </div>
                <div className="flex items-center gap-2">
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
                    <button className="h-8 px-4 text-[12px] font-semibold rounded-md transition-colors" style={{ background: '#fff', color: '#0a0a0a' }}>
                        + Nova
                    </button>
                </div>
            </div>

            {/* Column Headers */}
            <div className="grid grid-cols-12 px-6 py-2.5 text-[10px] font-semibold uppercase tracking-widest" style={{ color: '#444', borderBottom: '1px solid #141414' }}>
                <div className="col-span-4">Operação</div>
                <div className="col-span-2">Status</div>
                <div className="col-span-2 text-right">CIF Total</div>
                <div className="col-span-1 text-right">Câmbio</div>
                <div className="col-span-2 text-right">Fornecedor</div>
                <div className="col-span-1 text-right">Atualiz.</div>
            </div>

            {/* Rows */}
            <div>
                {filtered.map(op => {
                    const status = STATUS_MAP[op.status] || STATUS_MAP.negociacao
                    const totalCost = op.containers?.reduce((acc, c) => acc + (c.final_total_cost || 0), 0) || 0
                    const totalCif = op.containers?.reduce((acc, c) => acc + (c.total_cif || 0), 0) || 0
                    const supplier = op.containers?.[0]?.supplier || '—'
                    const isExpanded = expandedId === op.id
                    const totalItems = op.containers?.reduce((acc, c) => acc + (c.items?.length || 0), 0) || 0
                    const totalQty = op.containers?.reduce((acc, c) => acc + (c.items?.reduce((s, i) => s + (i.quantity || 0), 0) || 0), 0) || 0

                    return (
                        <div key={op.id}>
                            {/* Main Row */}
                            <div
                                className="grid grid-cols-12 items-center px-6 py-3 cursor-pointer transition-colors"
                                style={{
                                    borderBottom: '1px solid #111',
                                    background: isExpanded ? '#111' : 'transparent',
                                }}
                                onClick={() => setExpandedId(isExpanded ? null : op.id)}
                                onMouseEnter={(e) => { if (!isExpanded) e.currentTarget.style.background = '#0f0f0f' }}
                                onMouseLeave={(e) => { if (!isExpanded) e.currentTarget.style.background = 'transparent' }}
                            >
                                <div className="col-span-4 flex items-center gap-3">
                                    <span className="text-[11px] font-mono" style={{ color: '#333' }}>
                                        {op.id.toString().padStart(3, '0')}
                                    </span>
                                    <div>
                                        <div className="text-[13px] font-medium" style={{ color: '#e5e5e5' }}>
                                            {op.name}
                                        </div>
                                        <div className="text-[11px]" style={{ color: '#555' }}>
                                            {op.description}
                                        </div>
                                    </div>
                                </div>
                                <div className="col-span-2">
                                    <div className="flex items-center gap-2">
                                        <div className={`w-1.5 h-1.5 rounded-full ${status.dot}`} />
                                        <span className="text-[11px] font-medium" style={{ color: '#999' }}>
                                            {status.label}
                                        </span>
                                    </div>
                                </div>
                                <div className="col-span-2 text-right">
                                    <span className="text-[13px] font-mono font-semibold" style={{ color: '#e5e5e5' }}>
                                        {fmt(totalCost)}
                                    </span>
                                </div>
                                <div className="col-span-1 text-right">
                                    <span className="text-[12px] font-mono" style={{ color: '#666' }}>
                                        {op.exchange_rate.toFixed(2)}
                                    </span>
                                </div>
                                <div className="col-span-2 text-right">
                                    <span className="text-[12px] truncate block" style={{ color: '#777' }}>
                                        {supplier}
                                    </span>
                                </div>
                                <div className="col-span-1 text-right">
                                    <span className="text-[11px] font-mono" style={{ color: '#444' }}>
                                        {new Date(op.updated_at).toLocaleDateString('pt-BR').slice(0, 5)}
                                    </span>
                                </div>
                            </div>

                            {/* Expanded Detail Panel */}
                            {isExpanded && (
                                <div className="px-6 py-5 grid grid-cols-12 gap-6" style={{ background: '#0e0e0e', borderBottom: '1px solid #1a1a1a' }}>
                                    {/* Left: Financial Breakdown */}
                                    <div className="col-span-5">
                                        <h4 className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: '#555' }}>
                                            Breakdown Financeiro
                                        </h4>
                                        <div className="space-y-2">
                                            {[
                                                { label: 'Valor Produtos (USD)', value: fmtUsd(op.containers?.reduce((a, c) => a + (c.total_products_value || 0), 0) || 0) },
                                                { label: 'CIF (BRL)', value: fmt(totalCif) },
                                                { label: 'Impostos DI', value: fmt(op.containers?.reduce((a, c) => a + (c.total_di_taxes || 0), 0) || 0) },
                                                { label: 'Handling/Armazenagem', value: fmt(op.containers?.reduce((a, c) => a + (c.total_handling || 0), 0) || 0) },
                                                { label: 'Custo Final', value: fmt(totalCost), highlight: true },
                                            ].map((row) => (
                                                <div key={row.label} className="flex justify-between items-center py-1">
                                                    <span className="text-[11px]" style={{ color: '#666' }}>{row.label}</span>
                                                    <span className={`text-[12px] font-mono ${row.highlight ? 'font-bold' : ''}`}
                                                        style={{ color: row.highlight ? '#fff' : '#aaa' }}>
                                                        {row.value}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Center: Tax Breakdown */}
                                    <div className="col-span-4">
                                        <h4 className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: '#555' }}>
                                            Impostos
                                        </h4>
                                        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                                            {[
                                                { label: 'II', value: op.containers?.reduce((a, c) => a + (c.total_ii || 0), 0) || 0 },
                                                { label: 'IPI', value: op.containers?.reduce((a, c) => a + (c.total_ipi || 0), 0) || 0 },
                                                { label: 'PIS', value: op.containers?.reduce((a, c) => a + (c.total_pis || 0), 0) || 0 },
                                                { label: 'COFINS', value: op.containers?.reduce((a, c) => a + (c.total_cofins || 0), 0) || 0 },
                                            ].map((tax) => (
                                                <div key={tax.label} className="flex justify-between items-center">
                                                    <span className="text-[10px] font-mono font-semibold" style={{ color: '#555' }}>{tax.label}</span>
                                                    <span className="text-[11px] font-mono" style={{ color: '#999' }}>{fmt(tax.value)}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Right: Quick Stats */}
                                    <div className="col-span-3">
                                        <h4 className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: '#555' }}>
                                            Resumo
                                        </h4>
                                        <div className="space-y-3">
                                            <div>
                                                <div className="text-[10px]" style={{ color: '#555' }}>Containers</div>
                                                <div className="text-[18px] font-bold font-mono" style={{ color: '#e5e5e5' }}>{op.containers?.length || 0}</div>
                                            </div>
                                            <div>
                                                <div className="text-[10px]" style={{ color: '#555' }}>SKUs / Qty Total</div>
                                                <div className="text-[14px] font-mono" style={{ color: '#ccc' }}>{totalItems} SKU · {totalQty.toLocaleString('pt-BR')} un</div>
                                            </div>
                                        </div>
                                        <button className="mt-4 w-full h-8 text-[11px] font-semibold rounded-md border transition-colors"
                                            style={{ borderColor: '#333', color: '#aaa', background: 'transparent' }}
                                            onMouseEnter={(e) => { e.currentTarget.style.borderColor = '#555'; e.currentTarget.style.color = '#fff' }}
                                            onMouseLeave={(e) => { e.currentTarget.style.borderColor = '#333'; e.currentTarget.style.color = '#aaa' }}
                                        >
                                            Abrir Detalhes →
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    )
                })}
            </div>

            {/* Bottom Bar */}
            <div className="flex items-center justify-between px-6 py-3" style={{ borderTop: '1px solid #141414' }}>
                <div className="flex items-center gap-4 text-[11px] font-mono" style={{ color: '#444' }}>
                    <span>Total CIF em trânsito: <span style={{ color: '#e5e5e5' }}>{fmt(MOCK_OPERATIONS.reduce((a, op) => a + (op.containers?.reduce((s, c) => s + (c.final_total_cost || 0), 0) || 0), 0))}</span></span>
                    <span>·</span>
                    <span>Câmbio médio: <span style={{ color: '#e5e5e5' }}>R$ {(MOCK_OPERATIONS.reduce((a, op) => a + op.exchange_rate, 0) / MOCK_OPERATIONS.length).toFixed(2)}</span></span>
                </div>
                <div className="flex items-center gap-2 text-[10px] font-mono" style={{ color: '#333' }}>
                    <kbd className="px-1.5 py-0.5 rounded" style={{ background: '#141414' }}>↑↓</kbd>
                    <span>navegar</span>
                    <kbd className="px-1.5 py-0.5 rounded" style={{ background: '#141414' }}>⏎</kbd>
                    <span>expandir</span>
                </div>
            </div>
        </div>
    )
}
