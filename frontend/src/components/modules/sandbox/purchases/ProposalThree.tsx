"use client"

import { MOCK_OPERATIONS } from "./mockData"
import { useState } from "react"

/**
 * PROPOSAL 6: "The War Room"
 * Full-screen dark dashboard with everything visible at once.
 * Grid of dense panels: timeline, financial, status, actions.
 * Inspired by Bloomberg Terminal meets Linear.
 * Maximum information density. No scrolling needed for overview.
 */

const STATUS_DOT: Record<string, string> = {
    negociacao: 'bg-amber-400',
    fabricacao: 'bg-orange-400',
    estufagem: 'bg-orange-500',
    embarcado: 'bg-sky-400',
    transporte: 'bg-blue-400',
    aduana: 'bg-red-400',
    entregue: 'bg-emerald-400',
}

const STATUS_LABEL: Record<string, string> = {
    negociacao: 'NEGOCIAÇÃO',
    fabricacao: 'FABRICAÇÃO',
    estufagem: 'ESTUFAGEM',
    embarcado: 'EMBARCADO',
    transporte: 'TRANSPORTE',
    aduana: 'ADUANA',
    entregue: 'ENTREGUE',
}

export function ProposalThree() {
    const [hoveredId, setHoveredId] = useState<number | null>(null)

    const fmt = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v)
    const fmtCompact = (v: number) => {
        if (v >= 1000000) return `R$ ${(v / 1000000).toFixed(1)}M`
        if (v >= 1000) return `R$ ${(v / 1000).toFixed(0)}K`
        return fmt(v)
    }

    const totals = {
        cif: MOCK_OPERATIONS.reduce((a, op) => a + (op.containers?.reduce((s, c) => s + (c.final_total_cost || 0), 0) || 0), 0),
        taxes: MOCK_OPERATIONS.reduce((a, op) => a + (op.containers?.reduce((s, c) => s + (c.total_di_taxes || 0), 0) || 0), 0),
        fob: MOCK_OPERATIONS.reduce((a, op) => a + (op.containers?.reduce((s, c) => s + (c.total_products_value || 0), 0) || 0), 0),
        containers: MOCK_OPERATIONS.reduce((a, op) => a + (op.containers?.length || 0), 0),
        items: MOCK_OPERATIONS.reduce((a, op) => a + (op.containers?.reduce((s, c) => s + (c.items?.length || 0), 0) || 0), 0),
        qty: MOCK_OPERATIONS.reduce((a, op) => a + (op.containers?.reduce((s, c) => s + (c.items?.reduce((q, i) => q + (i.quantity || 0), 0) || 0), 0) || 0), 0),
    }

    // Status distribution
    const statusCounts: Record<string, number> = {}
    MOCK_OPERATIONS.forEach(op => {
        statusCounts[op.status] = (statusCounts[op.status] || 0) + 1
    })

    return (
        <div className="rounded-xl overflow-hidden" style={{ background: '#080808', minHeight: 650 }}>
            {/* Header Strip */}
            <div className="flex items-center justify-between px-5 py-3 border-b" style={{ borderColor: '#1a1a1a' }}>
                <div className="flex items-center gap-4">
                    <h2 className="text-[14px] font-bold tracking-tight" style={{ color: '#e5e5e5' }}>
                        WAR ROOM
                    </h2>
                    <div className="h-4 w-px" style={{ background: '#222' }} />
                    <span className="text-[11px] font-mono" style={{ color: '#555' }}>
                        {MOCK_OPERATIONS.length} operações ativas · {totals.containers} containers
                    </span>
                </div>
                <div className="flex items-center gap-3">
                    <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="text-[10px] font-mono" style={{ color: '#555' }}>LIVE</span>
                </div>
            </div>

            <div className="grid grid-cols-12 gap-px" style={{ background: '#111' }}>
                {/* TOP METRICS BAR */}
                <div className="col-span-12 grid grid-cols-6 gap-px" style={{ background: '#111' }}>
                    {[
                        { label: 'TOTAL LANDED COST', value: fmt(totals.cif), accent: true },
                        { label: 'FOB (USD)', value: `US$ ${(totals.fob).toLocaleString('en-US')}` },
                        { label: 'IMPOSTOS DI', value: fmt(totals.taxes) },
                        { label: 'CÂMBIO MÉDIO', value: `R$ ${(MOCK_OPERATIONS.reduce((a, o) => a + o.exchange_rate, 0) / MOCK_OPERATIONS.length).toFixed(4)}` },
                        { label: 'SKUs TOTAL', value: `${totals.items} SKUs` },
                        { label: 'UNIDADES', value: totals.qty.toLocaleString('pt-BR') },
                    ].map(metric => (
                        <div key={metric.label} className="px-4 py-3" style={{ background: '#0c0c0c' }}>
                            <div className="text-[9px] font-bold uppercase tracking-widest mb-1" style={{ color: '#444' }}>
                                {metric.label}
                            </div>
                            <div className={`text-[15px] font-mono font-bold ${metric.accent ? '' : ''}`}
                                style={{ color: metric.accent ? '#fff' : '#ccc' }}>
                                {metric.value}
                            </div>
                        </div>
                    ))}
                </div>

                {/* LEFT: Operation Grid */}
                <div className="col-span-8" style={{ background: '#0a0a0a' }}>
                    {/* Column Headers */}
                    <div className="grid grid-cols-12 px-4 py-2 text-[9px] font-bold uppercase tracking-widest"
                        style={{ color: '#333', borderBottom: '1px solid #151515' }}>
                        <div className="col-span-1">#</div>
                        <div className="col-span-4">Operação</div>
                        <div className="col-span-2">Status</div>
                        <div className="col-span-2 text-right">CIF Final</div>
                        <div className="col-span-1 text-right">FX</div>
                        <div className="col-span-2 text-right">Impostos</div>
                    </div>

                    {MOCK_OPERATIONS.map(op => {
                        const cost = op.containers?.reduce((a, c) => a + (c.final_total_cost || 0), 0) || 0
                        const taxes = op.containers?.reduce((a, c) => a + (c.total_di_taxes || 0), 0) || 0
                        const isHovered = hoveredId === op.id

                        return (
                            <div
                                key={op.id}
                                className="grid grid-cols-12 items-center px-4 py-3 cursor-pointer transition-all"
                                style={{
                                    borderBottom: '1px solid #111',
                                    background: isHovered ? '#111' : 'transparent',
                                }}
                                onMouseEnter={() => setHoveredId(op.id)}
                                onMouseLeave={() => setHoveredId(null)}
                            >
                                <div className="col-span-1">
                                    <span className="text-[11px] font-mono" style={{ color: '#333' }}>{op.id.toString().padStart(2, '0')}</span>
                                </div>
                                <div className="col-span-4">
                                    <div className="text-[13px] font-medium" style={{ color: '#e5e5e5' }}>{op.name}</div>
                                    <div className="text-[10px]" style={{ color: '#444' }}>{op.containers?.[0]?.supplier}</div>
                                </div>
                                <div className="col-span-2 flex items-center gap-1.5">
                                    <div className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[op.status] || ''}`} />
                                    <span className="text-[10px] font-semibold" style={{ color: '#777' }}>
                                        {STATUS_LABEL[op.status] || op.status}
                                    </span>
                                </div>
                                <div className="col-span-2 text-right">
                                    <span className="text-[13px] font-mono font-bold" style={{ color: '#e5e5e5' }}>{fmt(cost)}</span>
                                </div>
                                <div className="col-span-1 text-right">
                                    <span className="text-[11px] font-mono" style={{ color: '#555' }}>{op.exchange_rate.toFixed(2)}</span>
                                </div>
                                <div className="col-span-2 text-right">
                                    <span className="text-[12px] font-mono" style={{ color: '#888' }}>{fmt(taxes)}</span>
                                </div>
                            </div>
                        )
                    })}
                </div>

                {/* RIGHT: Status + Timeline Panel */}
                <div className="col-span-4" style={{ background: '#0c0c0c' }}>
                    {/* Status Distribution */}
                    <div className="p-4 border-b" style={{ borderColor: '#151515' }}>
                        <h3 className="text-[10px] font-bold uppercase tracking-widest mb-4" style={{ color: '#444' }}>
                            Distribuição por Fase
                        </h3>
                        <div className="space-y-2.5">
                            {Object.entries(statusCounts).map(([status, count]) => {
                                const pct = (count / MOCK_OPERATIONS.length) * 100
                                return (
                                    <div key={status}>
                                        <div className="flex items-center justify-between mb-1">
                                            <div className="flex items-center gap-2">
                                                <div className={`w-2 h-2 rounded-sm ${STATUS_DOT[status]}`} />
                                                <span className="text-[11px] font-medium" style={{ color: '#888' }}>
                                                    {STATUS_LABEL[status]}
                                                </span>
                                            </div>
                                            <span className="text-[11px] font-mono font-bold" style={{ color: '#ccc' }}>{count}</span>
                                        </div>
                                        <div className="w-full h-1 rounded-full" style={{ background: '#1a1a1a' }}>
                                            <div className={`h-1 rounded-full ${STATUS_DOT[status]}`} style={{ width: `${pct}%`, opacity: 0.7 }} />
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    </div>

                    {/* Cost Composition */}
                    <div className="p-4 border-b" style={{ borderColor: '#151515' }}>
                        <h3 className="text-[10px] font-bold uppercase tracking-widest mb-4" style={{ color: '#444' }}>
                            Composição Agregada
                        </h3>
                        <div className="space-y-2">
                            {[
                                { label: 'FOB', value: totals.fob * (MOCK_OPERATIONS[0]?.exchange_rate || 5), pct: 55 },
                                { label: 'Impostos', value: totals.taxes, pct: 25 },
                                { label: 'Handling & Logística', value: totals.cif - totals.fob * (MOCK_OPERATIONS[0]?.exchange_rate || 5) - totals.taxes, pct: 20 },
                            ].map(item => (
                                <div key={item.label} className="flex items-center justify-between">
                                    <span className="text-[11px]" style={{ color: '#666' }}>{item.label}</span>
                                    <span className="text-[11px] font-mono" style={{ color: '#aaa' }}>{fmtCompact(item.value)}</span>
                                </div>
                            ))}
                        </div>

                        {/* Stacked Bar */}
                        <div className="flex h-2 rounded-full overflow-hidden mt-3" style={{ background: '#1a1a1a' }}>
                            <div className="h-full" style={{ width: '55%', background: '#666' }} />
                            <div className="h-full" style={{ width: '25%', background: '#ef4444', opacity: 0.5 }} />
                            <div className="h-full" style={{ width: '20%', background: '#3b82f6', opacity: 0.4 }} />
                        </div>
                        <div className="flex justify-between mt-1.5 text-[9px] font-mono" style={{ color: '#444' }}>
                            <span>FOB</span>
                            <span>TAX</span>
                            <span>LOG</span>
                        </div>
                    </div>

                    {/* Timeline / Dates */}
                    <div className="p-4">
                        <h3 className="text-[10px] font-bold uppercase tracking-widest mb-4" style={{ color: '#444' }}>
                            Próximos Eventos
                        </h3>
                        <div className="space-y-3">
                            {[
                                { date: '10/05', event: 'Lote 46 - Liberação Aduana', urgent: true },
                                { date: '15/05', event: 'Lote 45 - Chegada Porto Santos', urgent: false },
                                { date: '20/05', event: 'Lote 47 - Deadline Negociação', urgent: false },
                            ].map((ev, i) => (
                                <div key={i} className="flex items-start gap-3">
                                    <div className="flex flex-col items-center">
                                        <div className={`w-2 h-2 rounded-full ${ev.urgent ? 'bg-red-400' : 'bg-slate-600'}`} />
                                        {i < 2 && <div className="w-px h-6" style={{ background: '#1a1a1a' }} />}
                                    </div>
                                    <div>
                                        <div className="text-[11px] font-mono font-semibold" style={{ color: ev.urgent ? '#ef4444' : '#999' }}>
                                            {ev.date}
                                        </div>
                                        <div className="text-[11px]" style={{ color: '#666' }}>{ev.event}</div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}
