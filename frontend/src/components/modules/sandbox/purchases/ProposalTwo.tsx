"use client"

import { MOCK_OPERATIONS } from "./mockData"
import { useState } from "react"

/**
 * PROPOSAL 5 HYBRID: "The Command Deck"
 * 
 * Fuses Terminal (4) + War Room (6):
 * - TOP: Compact KPI strip from War Room
 * - CENTER: Terminal-style expandable rows with inline financial breakdown
 * - RIGHT: War Room sidebar (status distribution + cost composition + timeline)
 * - BOTTOM: Terminal keyboard hint bar
 * 
 * Dark mode. Maximum density. Interactive.
 */

const STATUS_CONFIG: Record<string, { label: string; dot: string }> = {
    negociacao: { label: 'NEGOCIAÇÃO', dot: 'bg-amber-400' },
    fabricacao: { label: 'FABRICAÇÃO', dot: 'bg-orange-400' },
    estufagem: { label: 'ESTUFAGEM', dot: 'bg-orange-500' },
    embarcado: { label: 'EMBARCADO', dot: 'bg-sky-400' },
    transporte: { label: 'TRANSPORTE', dot: 'bg-blue-400' },
    aduana: { label: 'ADUANA', dot: 'bg-red-400' },
    entregue: { label: 'ENTREGUE', dot: 'bg-emerald-400' },
}

export function ProposalTwo() {
    const [expandedId, setExpandedId] = useState<number | null>(null)
    const [search, setSearch] = useState('')

    const fmt = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v)
    const fmtUsd = (v: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v)
    const fmtCompact = (v: number) => {
        if (v >= 1000000) return `R$ ${(v / 1000000).toFixed(1)}M`
        if (v >= 1000) return `R$ ${(v / 1000).toFixed(0)}K`
        return fmt(v)
    }

    const filtered = MOCK_OPERATIONS.filter(op =>
        op.name.toLowerCase().includes(search.toLowerCase()) ||
        op.description?.toLowerCase().includes(search.toLowerCase()) ||
        op.containers?.some(c => c.supplier?.toLowerCase().includes(search.toLowerCase()))
    )

    // Aggregates
    const agg = {
        cif: MOCK_OPERATIONS.reduce((a, op) => a + (op.containers?.reduce((s, c) => s + (c.final_total_cost || 0), 0) || 0), 0),
        taxes: MOCK_OPERATIONS.reduce((a, op) => a + (op.containers?.reduce((s, c) => s + (c.total_di_taxes || 0), 0) || 0), 0),
        fob: MOCK_OPERATIONS.reduce((a, op) => a + (op.containers?.reduce((s, c) => s + (c.total_products_value || 0), 0) || 0), 0),
        containers: MOCK_OPERATIONS.reduce((a, op) => a + (op.containers?.length || 0), 0),
        qty: MOCK_OPERATIONS.reduce((a, op) => a + (op.containers?.reduce((s, c) => s + (c.items?.reduce((q, i) => q + (i.quantity || 0), 0) || 0), 0) || 0), 0),
        avgFx: MOCK_OPERATIONS.reduce((a, o) => a + o.exchange_rate, 0) / MOCK_OPERATIONS.length,
    }

    // Status distribution
    const statusCounts: Record<string, number> = {}
    MOCK_OPERATIONS.forEach(op => {
        statusCounts[op.status] = (statusCounts[op.status] || 0) + 1
    })

    return (
        <div className="rounded-xl overflow-hidden" style={{ background: '#080808', minHeight: 700 }}>

            {/* ═══════════ TOP: Header + KPI Strip ═══════════ */}
            <div className="flex items-center justify-between px-5 py-2.5 border-b" style={{ borderColor: '#151515' }}>
                <div className="flex items-center gap-3">
                    <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="text-[13px] font-semibold tracking-wide" style={{ color: '#e5e5e5' }}>
                        Operações de Importação
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded" style={{ background: '#141414', color: '#555' }}>
                        {filtered.length} registros
                    </span>
                </div>
                <div className="flex items-center gap-2">
                    <div className="relative">
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Buscar operação, fornecedor..."
                            className="h-8 pl-3 pr-8 text-[12px] rounded-md border-0 outline-none w-[240px]"
                            style={{ background: '#111', color: '#ccc', caretColor: '#ccc' }}
                        />
                        <kbd className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-mono px-1.5 py-0.5 rounded" style={{ background: '#1a1a1a', color: '#444' }}>
                            /
                        </kbd>
                    </div>
                    <button className="h-8 px-4 text-[11px] font-semibold rounded-md" style={{ background: '#fff', color: '#080808' }}>
                        + Nova
                    </button>
                </div>
            </div>

            {/* KPI Strip */}
            <div className="grid grid-cols-5 gap-px border-b" style={{ background: '#111', borderColor: '#111' }}>
                {[
                    { label: 'TOTAL LANDED', value: fmt(agg.cif), accent: true },
                    { label: 'IMPOSTOS DI', value: fmt(agg.taxes) },
                    { label: 'CÂMBIO MÉDIO', value: `R$ ${agg.avgFx.toFixed(4)}` },
                    { label: 'CONTAINERS', value: String(agg.containers) },
                    { label: 'UNIDADES', value: agg.qty.toLocaleString('pt-BR') },
                ].map(m => (
                    <div key={m.label} className="px-4 py-2.5" style={{ background: '#0a0a0a' }}>
                        <div className="text-[8px] font-bold uppercase tracking-[0.15em] mb-0.5" style={{ color: '#3a3a3a' }}>{m.label}</div>
                        <div className="text-[14px] font-mono font-bold" style={{ color: m.accent ? '#fff' : '#bbb' }}>{m.value}</div>
                    </div>
                ))}
            </div>

            {/* ═══════════ MAIN BODY: Table + Sidebar ═══════════ */}
            <div className="grid grid-cols-12" style={{ minHeight: 500 }}>

                {/* ── LEFT: Expandable Table ── */}
                <div className="col-span-9 border-r" style={{ borderColor: '#111' }}>
                    {/* Column Headers */}
                    <div className="grid grid-cols-12 px-5 py-2 text-[9px] font-bold uppercase tracking-[0.15em]"
                        style={{ color: '#333', borderBottom: '1px solid #111' }}>
                        <div className="col-span-4">Operação</div>
                        <div className="col-span-2">Status</div>
                        <div className="col-span-2 text-right">CIF Final</div>
                        <div className="col-span-1 text-right">Câmbio</div>
                        <div className="col-span-2 text-right">Fornecedor</div>
                        <div className="col-span-1 text-right">Data</div>
                    </div>

                    {/* Rows */}
                    <div>
                        {filtered.map(op => {
                            const status = STATUS_CONFIG[op.status] || STATUS_CONFIG.negociacao
                            const totalCost = op.containers?.reduce((a, c) => a + (c.final_total_cost || 0), 0) || 0
                            const totalCif = op.containers?.reduce((a, c) => a + (c.total_cif || 0), 0) || 0
                            const supplier = op.containers?.[0]?.supplier || '—'
                            const isExpanded = expandedId === op.id
                            const totalItems = op.containers?.reduce((a, c) => a + (c.items?.length || 0), 0) || 0
                            const totalQty = op.containers?.reduce((a, c) => a + (c.items?.reduce((s, i) => s + (i.quantity || 0), 0) || 0), 0) || 0

                            return (
                                <div key={op.id}>
                                    <div
                                        className="grid grid-cols-12 items-center px-5 py-3 cursor-pointer transition-colors"
                                        style={{
                                            borderBottom: '1px solid #0f0f0f',
                                            background: isExpanded ? '#0e0e0e' : 'transparent',
                                        }}
                                        onClick={() => setExpandedId(isExpanded ? null : op.id)}
                                        onMouseEnter={(e) => { if (!isExpanded) e.currentTarget.style.background = '#0c0c0c' }}
                                        onMouseLeave={(e) => { if (!isExpanded) e.currentTarget.style.background = 'transparent' }}
                                    >
                                        <div className="col-span-4 flex items-center gap-3">
                                            <span className="text-[11px] font-mono" style={{ color: '#2a2a2a' }}>
                                                {op.id.toString().padStart(3, '0')}
                                            </span>
                                            <div>
                                                <div className="text-[13px] font-medium leading-tight" style={{ color: '#e5e5e5' }}>
                                                    {op.name}
                                                </div>
                                                <div className="text-[10px]" style={{ color: '#444' }}>{op.description}</div>
                                            </div>
                                        </div>
                                        <div className="col-span-2 flex items-center gap-2">
                                            <div className={`w-1.5 h-1.5 rounded-full ${status.dot}`} />
                                            <span className="text-[10px] font-semibold" style={{ color: '#888' }}>{status.label}</span>
                                        </div>
                                        <div className="col-span-2 text-right">
                                            <span className="text-[13px] font-mono font-bold" style={{ color: '#e5e5e5' }}>{fmt(totalCost)}</span>
                                        </div>
                                        <div className="col-span-1 text-right">
                                            <span className="text-[11px] font-mono" style={{ color: '#555' }}>{op.exchange_rate.toFixed(2)}</span>
                                        </div>
                                        <div className="col-span-2 text-right">
                                            <span className="text-[11px] truncate block" style={{ color: '#666' }}>{supplier}</span>
                                        </div>
                                        <div className="col-span-1 text-right">
                                            <span className="text-[10px] font-mono" style={{ color: '#3a3a3a' }}>
                                                {new Date(op.updated_at).toLocaleDateString('pt-BR').slice(0, 5)}
                                            </span>
                                        </div>
                                    </div>

                                    {/* ── Expanded Inline Detail ── */}
                                    {isExpanded && (
                                        <div className="px-5 py-5 grid grid-cols-3 gap-6" style={{ background: '#0b0b0b', borderBottom: '1px solid #151515' }}>
                                            {/* Financial Breakdown */}
                                            <div>
                                                <h4 className="text-[9px] font-bold uppercase tracking-[0.15em] mb-3" style={{ color: '#444' }}>
                                                    Breakdown Financeiro
                                                </h4>
                                                <div className="space-y-1.5">
                                                    {[
                                                        { l: 'Produtos (USD)', v: fmtUsd(op.containers?.reduce((a, c) => a + (c.total_products_value || 0), 0) || 0) },
                                                        { l: 'CIF (BRL)', v: fmt(totalCif) },
                                                        { l: 'Frete Internacional', v: fmt(op.freight_value || 0) },
                                                        { l: 'Seguro', v: fmt(op.insurance_value || 0) },
                                                        { l: 'Handling', v: fmt(op.containers?.reduce((a, c) => a + (c.total_handling || 0), 0) || 0) },
                                                    ].map(r => (
                                                        <div key={r.l} className="flex justify-between">
                                                            <span className="text-[10px]" style={{ color: '#555' }}>{r.l}</span>
                                                            <span className="text-[11px] font-mono" style={{ color: '#999' }}>{r.v}</span>
                                                        </div>
                                                    ))}
                                                    <div className="flex justify-between pt-2 mt-1" style={{ borderTop: '1px solid #1a1a1a' }}>
                                                        <span className="text-[10px] font-bold" style={{ color: '#888' }}>Custo Final</span>
                                                        <span className="text-[12px] font-mono font-bold" style={{ color: '#fff' }}>{fmt(totalCost)}</span>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Tax Breakdown */}
                                            <div>
                                                <h4 className="text-[9px] font-bold uppercase tracking-[0.15em] mb-3" style={{ color: '#444' }}>
                                                    Impostos
                                                </h4>
                                                <div className="space-y-1.5">
                                                    {[
                                                        { l: 'II', v: op.containers?.reduce((a, c) => a + (c.total_ii || 0), 0) || 0 },
                                                        { l: 'IPI', v: op.containers?.reduce((a, c) => a + (c.total_ipi || 0), 0) || 0 },
                                                        { l: 'PIS', v: op.containers?.reduce((a, c) => a + (c.total_pis || 0), 0) || 0 },
                                                        { l: 'COFINS', v: op.containers?.reduce((a, c) => a + (c.total_cofins || 0), 0) || 0 },
                                                        { l: 'SISCOMEX', v: op.containers?.reduce((a, c) => a + (c.total_siscomex || 0), 0) || 0 },
                                                    ].map(t => (
                                                        <div key={t.l} className="flex justify-between items-center">
                                                            <span className="text-[10px] font-mono font-semibold" style={{ color: '#555' }}>{t.l}</span>
                                                            <span className="text-[11px] font-mono" style={{ color: '#999' }}>{fmt(t.v)}</span>
                                                        </div>
                                                    ))}
                                                    <div className="flex justify-between pt-2 mt-1" style={{ borderTop: '1px solid #1a1a1a' }}>
                                                        <span className="text-[10px] font-bold" style={{ color: '#888' }}>Total DI</span>
                                                        <span className="text-[11px] font-mono font-bold" style={{ color: '#ef4444' }}>
                                                            {fmt(op.containers?.reduce((a, c) => a + (c.total_di_taxes || 0), 0) || 0)}
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Quick Stats + Action */}
                                            <div>
                                                <h4 className="text-[9px] font-bold uppercase tracking-[0.15em] mb-3" style={{ color: '#444' }}>
                                                    Resumo
                                                </h4>
                                                <div className="grid grid-cols-2 gap-3 mb-4">
                                                    <div>
                                                        <div className="text-[9px] uppercase" style={{ color: '#444' }}>Containers</div>
                                                        <div className="text-[18px] font-bold font-mono" style={{ color: '#e5e5e5' }}>{op.containers?.length || 0}</div>
                                                    </div>
                                                    <div>
                                                        <div className="text-[9px] uppercase" style={{ color: '#444' }}>SKUs</div>
                                                        <div className="text-[18px] font-bold font-mono" style={{ color: '#e5e5e5' }}>{totalItems}</div>
                                                    </div>
                                                </div>
                                                <div className="mb-4">
                                                    <div className="text-[9px] uppercase mb-0.5" style={{ color: '#444' }}>Qtd. Total</div>
                                                    <div className="text-[14px] font-mono font-semibold" style={{ color: '#ccc' }}>{totalQty.toLocaleString('pt-BR')} un</div>
                                                </div>
                                                <button className="w-full h-8 text-[10px] font-bold uppercase tracking-wider rounded-md transition-all"
                                                    style={{ background: '#fff', color: '#080808' }}>
                                                    Abrir Detalhes →
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )
                        })}
                    </div>
                </div>

                {/* ── RIGHT: Contextual Sidebar ── */}
                <div className="col-span-3" style={{ background: '#0a0a0a' }}>
                    {/* Status Distribution */}
                    <div className="p-4 border-b" style={{ borderColor: '#111' }}>
                        <h3 className="text-[9px] font-bold uppercase tracking-[0.15em] mb-3" style={{ color: '#3a3a3a' }}>
                            Distribuição por Fase
                        </h3>
                        <div className="space-y-2.5">
                            {Object.entries(statusCounts).map(([status, count]) => {
                                const pct = (count / MOCK_OPERATIONS.length) * 100
                                const cfg = STATUS_CONFIG[status]
                                return (
                                    <div key={status}>
                                        <div className="flex items-center justify-between mb-1">
                                            <div className="flex items-center gap-2">
                                                <div className={`w-2 h-2 rounded-sm ${cfg?.dot || 'bg-gray-500'}`} />
                                                <span className="text-[10px] font-medium" style={{ color: '#777' }}>
                                                    {cfg?.label || status}
                                                </span>
                                            </div>
                                            <span className="text-[11px] font-mono font-bold" style={{ color: '#ccc' }}>{count}</span>
                                        </div>
                                        <div className="w-full h-1 rounded-full" style={{ background: '#151515' }}>
                                            <div className={`h-1 rounded-full ${cfg?.dot || 'bg-gray-500'}`} style={{ width: `${pct}%`, opacity: 0.6 }} />
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    </div>

                    {/* Cost Composition */}
                    <div className="p-4 border-b" style={{ borderColor: '#111' }}>
                        <h3 className="text-[9px] font-bold uppercase tracking-[0.15em] mb-3" style={{ color: '#3a3a3a' }}>
                            Composição de Custo
                        </h3>
                        <div className="space-y-2">
                            {[
                                { label: 'FOB', value: agg.fob * agg.avgFx },
                                { label: 'Impostos', value: agg.taxes },
                                { label: 'Logística', value: agg.cif - (agg.fob * agg.avgFx) - agg.taxes },
                            ].map(item => (
                                <div key={item.label} className="flex items-center justify-between">
                                    <span className="text-[10px]" style={{ color: '#555' }}>{item.label}</span>
                                    <span className="text-[10px] font-mono font-medium" style={{ color: '#999' }}>{fmtCompact(item.value)}</span>
                                </div>
                            ))}
                        </div>
                        {/* Stacked Bar */}
                        <div className="flex h-1.5 rounded-full overflow-hidden mt-3" style={{ background: '#151515' }}>
                            <div className="h-full rounded-l-full" style={{ width: '55%', background: '#555' }} />
                            <div className="h-full" style={{ width: '25%', background: '#ef4444', opacity: 0.5 }} />
                            <div className="h-full rounded-r-full" style={{ width: '20%', background: '#3b82f6', opacity: 0.4 }} />
                        </div>
                        <div className="flex justify-between mt-1 text-[8px] font-mono" style={{ color: '#333' }}>
                            <span>FOB</span>
                            <span>TAX</span>
                            <span>LOG</span>
                        </div>
                    </div>

                    {/* Timeline */}
                    <div className="p-4">
                        <h3 className="text-[9px] font-bold uppercase tracking-[0.15em] mb-3" style={{ color: '#3a3a3a' }}>
                            Próximos Eventos
                        </h3>
                        <div className="space-y-3">
                            {[
                                { date: '10/05', event: 'Lote 46 — Liberação Aduana', urgent: true },
                                { date: '15/05', event: 'Lote 45 — Chegada Santos', urgent: false },
                                { date: '20/05', event: 'Lote 47 — Deadline Negociação', urgent: false },
                            ].map((ev, i) => (
                                <div key={i} className="flex items-start gap-2.5">
                                    <div className="flex flex-col items-center mt-0.5">
                                        <div className={`w-1.5 h-1.5 rounded-full ${ev.urgent ? 'bg-red-400' : 'bg-slate-600'}`} />
                                        {i < 2 && <div className="w-px h-5" style={{ background: '#1a1a1a' }} />}
                                    </div>
                                    <div>
                                        <div className="text-[10px] font-mono font-semibold" style={{ color: ev.urgent ? '#ef4444' : '#888' }}>
                                            {ev.date}
                                        </div>
                                        <div className="text-[10px] leading-tight" style={{ color: '#555' }}>{ev.event}</div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            {/* ═══════════ BOTTOM: Keyboard Bar ═══════════ */}
            <div className="flex items-center justify-between px-5 py-2" style={{ borderTop: '1px solid #111' }}>
                <div className="flex items-center gap-4 text-[10px] font-mono" style={{ color: '#333' }}>
                    <span>Landed Cost total: <span style={{ color: '#e5e5e5' }}>{fmt(agg.cif)}</span></span>
                    <span style={{ color: '#1a1a1a' }}>·</span>
                    <span>FX médio: <span style={{ color: '#e5e5e5' }}>R$ {agg.avgFx.toFixed(2)}</span></span>
                </div>
                <div className="flex items-center gap-2 text-[9px] font-mono" style={{ color: '#2a2a2a' }}>
                    <kbd className="px-1.5 py-0.5 rounded" style={{ background: '#111' }}>↑↓</kbd>
                    <span>navegar</span>
                    <kbd className="px-1.5 py-0.5 rounded" style={{ background: '#111' }}>⏎</kbd>
                    <span>expandir</span>
                    <kbd className="px-1.5 py-0.5 rounded" style={{ background: '#111' }}>/</kbd>
                    <span>buscar</span>
                </div>
            </div>
        </div>
    )
}
