"use client"

import { useState } from "react"
import { MOCK_OPERATIONS } from "./mockData"

/**
 * PROPOSAL A: "Glass Dashboard"
 * Dark mode com glassmorphism.
 * KPI strip no topo, header frosted, tabela expansível.
 * Vibe: Notion meets Stripe Dashboard.
 */

const STATUS_MAP: Record<string, { label: string; color: string; glow: string }> = {
    negociacao: { label: 'NEGOCIAÇÃO', color: '#facc15', glow: 'rgba(250,204,21,0.15)' },
    fabricacao: { label: 'FABRICAÇÃO', color: '#fb923c', glow: 'rgba(251,146,60,0.15)' },
    estufagem: { label: 'ESTUFAGEM', color: '#f97316', glow: 'rgba(249,115,22,0.15)' },
    embarcado: { label: 'EMBARCADO', color: '#38bdf8', glow: 'rgba(56,189,248,0.15)' },
    transporte: { label: 'TRANSPORTE', color: '#60a5fa', glow: 'rgba(96,165,250,0.15)' },
    aduana: { label: 'ADUANA', color: '#f43f5e', glow: 'rgba(244,63,94,0.15)' },
    entregue: { label: 'ENTREGUE', color: '#4ade80', glow: 'rgba(74,222,128,0.15)' },
}

const fmt = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v)
const fmtUsd = (v: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v)
const fmtCompact = (v: number) => {
    if (v >= 1_000_000) return `R$ ${(v / 1_000_000).toFixed(1)}M`
    if (v >= 1_000) return `R$ ${(v / 1_000).toFixed(0)}K`
    return fmt(v)
}

export function ProposalA() {
    const [search, setSearch] = useState('')
    const [expandedId, setExpandedId] = useState<number | null>(null)

    const filtered = MOCK_OPERATIONS.filter(op =>
        op.name.toLowerCase().includes(search.toLowerCase()) ||
        op.description?.toLowerCase().includes(search.toLowerCase()) ||
        op.containers?.[0]?.supplier?.toLowerCase().includes(search.toLowerCase())
    )

    const totalCif = MOCK_OPERATIONS.reduce((a, op) => a + (op.containers?.reduce((s, c) => s + (c.final_total_cost || 0), 0) || 0), 0)
    const totalTaxes = MOCK_OPERATIONS.reduce((a, op) => a + (op.containers?.reduce((s, c) => s + (c.total_di_taxes || 0), 0) || 0), 0)
    const totalContainers = MOCK_OPERATIONS.reduce((a, op) => a + (op.containers?.length || 0), 0)
    const avgFx = MOCK_OPERATIONS.reduce((a, op) => a + op.exchange_rate, 0) / MOCK_OPERATIONS.length

    const kpis = [
        { label: 'CIF TOTAL', value: fmtCompact(totalCif), sub: 'em trânsito', color: '#4ade80' },
        { label: 'IMPOSTOS DI', value: fmtCompact(totalTaxes), sub: 'total acumulado', color: '#f43f5e' },
        { label: 'CONTAINERS', value: totalContainers.toString(), sub: 'ativos', color: '#38bdf8' },
        { label: 'CÂMBIO MÉDIO', value: `R$ ${avgFx.toFixed(2)}`, sub: 'USD/BRL', color: '#facc15' },
    ]

    return (
        <div className="min-h-[700px] animate-in fade-in duration-700" style={{ background: '#000', fontFamily: "'Inter', sans-serif" }}>
            {/* Ambient glow */}
            <div className="absolute top-0 right-1/4 w-[600px] h-[400px] rounded-full pointer-events-none" style={{ background: 'rgba(56,189,248,0.03)', filter: 'blur(120px)' }} />

            {/* Header */}
            <div style={{ background: 'rgba(10,10,10,0.8)', backdropFilter: 'blur(12px)', borderBottom: '1px solid rgba(255,255,255,0.06)', padding: '16px 24px' }}>
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="w-2 h-2 rounded-full animate-pulse" style={{ background: '#4ade80', boxShadow: '0 0 8px #4ade80' }} />
                        <span style={{ color: '#ededed', fontSize: 14, fontWeight: 600, letterSpacing: '0.01em' }}>
                            Operações de Importação
                        </span>
                        <span style={{ background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.4)', fontSize: 11, fontFamily: 'monospace', padding: '2px 8px', borderRadius: 6, border: '1px solid rgba(255,255,255,0.08)' }}>
                            {filtered.length} REGISTROS
                        </span>
                    </div>

                    <div className="flex items-center gap-2">
                        {/* Search */}
                        <div className="relative">
                            <input
                                type="text"
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                                placeholder="Buscar operação, fornecedor..."
                                style={{
                                    height: 36, paddingLeft: 12, paddingRight: 32,
                                    background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
                                    borderRadius: 8, color: '#ededed', fontSize: 12, width: 260, outline: 'none',
                                    transition: 'border-color 0.2s'
                                }}
                                onFocus={e => e.currentTarget.style.borderColor = 'rgba(255,255,255,0.2)'}
                                onBlur={e => e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)'}
                            />
                            <kbd style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.3)', fontSize: 10, padding: '2px 5px', borderRadius: 4, fontFamily: 'monospace' }}>/</kbd>
                        </div>

                        {/* Sync */}
                        <button
                            style={{ height: 36, padding: '0 14px', background: 'rgba(74,222,128,0.08)', border: '1px solid rgba(74,222,128,0.2)', borderRadius: 8, color: '#4ade80', fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', cursor: 'pointer', transition: 'all 0.2s', whiteSpace: 'nowrap' }}
                            onMouseEnter={e => { e.currentTarget.style.background = 'rgba(74,222,128,0.15)'; e.currentTarget.style.borderColor = 'rgba(74,222,128,0.4)' }}
                            onMouseLeave={e => { e.currentTarget.style.background = 'rgba(74,222,128,0.08)'; e.currentTarget.style.borderColor = 'rgba(74,222,128,0.2)' }}
                        >
                            ↻ SYNC S&OP
                        </button>

                        {/* Nova operação */}
                        <button
                            style={{ height: 36, padding: '0 14px', background: '#ededed', border: 'none', borderRadius: 8, color: '#000', fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', cursor: 'pointer', transition: 'all 0.2s', whiteSpace: 'nowrap' }}
                            onMouseEnter={e => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.transform = 'scale(1.02)' }}
                            onMouseLeave={e => { e.currentTarget.style.background = '#ededed'; e.currentTarget.style.transform = 'scale(1)' }}
                        >
                            + NOVA OPERAÇÃO
                        </button>
                    </div>
                </div>
            </div>

            {/* KPI Strip */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 1, background: 'rgba(255,255,255,0.04)', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                {kpis.map(kpi => (
                    <div key={kpi.label} style={{ background: '#000', padding: '16px 24px', transition: 'background 0.2s', cursor: 'default' }}
                        onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.02)'}
                        onMouseLeave={e => e.currentTarget.style.background = '#000'}
                    >
                        <div style={{ color: 'rgba(255,255,255,0.3)', fontSize: 9, fontWeight: 700, letterSpacing: '0.2em', fontFamily: 'monospace', marginBottom: 8 }}>{kpi.label}</div>
                        <div style={{ color: kpi.color, fontSize: 22, fontWeight: 700, fontFamily: 'monospace', letterSpacing: '-0.01em' }}>{kpi.value}</div>
                        <div style={{ color: 'rgba(255,255,255,0.25)', fontSize: 11, marginTop: 2 }}>{kpi.sub}</div>
                    </div>
                ))}
            </div>

            {/* Table header */}
            <div style={{ display: 'grid', gridTemplateColumns: '3fr 2fr 2fr 1fr 2fr 1fr', padding: '10px 24px', borderBottom: '1px solid rgba(255,255,255,0.04)', background: '#050505' }}>
                {['OPERAÇÃO', 'STATUS', 'CIF FINAL', 'CÂMBIO', 'FORNECEDOR', 'DATA'].map(col => (
                    <div key={col} style={{ color: 'rgba(255,255,255,0.25)', fontSize: 9, fontWeight: 700, letterSpacing: '0.18em', textAlign: col === 'OPERAÇÃO' || col === 'STATUS' ? 'left' : 'right' }}>{col}</div>
                ))}
            </div>

            {/* Rows */}
            <div>
                {filtered.length === 0 ? (
                    <div style={{ padding: '48px', textAlign: 'center', color: 'rgba(255,255,255,0.2)', fontSize: 12, fontFamily: 'monospace' }}>
                        Nenhuma operação encontrada.
                    </div>
                ) : filtered.map(op => {
                    const status = STATUS_MAP[op.status] || STATUS_MAP.negociacao
                    const totalCost = op.containers?.reduce((a, c) => a + (c.final_total_cost || 0), 0) || 0
                    const totalCifOp = op.containers?.reduce((a, c) => a + (c.total_cif || 0), 0) || 0
                    const supplier = op.containers?.[0]?.supplier || '—'
                    const isExpanded = expandedId === op.id
                    const totalItems = op.containers?.reduce((a, c) => a + (c.items?.length || 0), 0) || 0
                    const totalQty = op.containers?.reduce((a, c) => a + (c.items?.reduce((s, i) => s + (i.quantity || 0), 0) || 0), 0) || 0

                    return (
                        <div key={op.id}>
                            <div
                                onClick={() => setExpandedId(isExpanded ? null : op.id)}
                                style={{
                                    display: 'grid', gridTemplateColumns: '3fr 2fr 2fr 1fr 2fr 1fr',
                                    padding: '14px 24px', cursor: 'pointer', transition: 'background 0.15s',
                                    borderBottom: '1px solid rgba(255,255,255,0.04)',
                                    background: isExpanded ? 'rgba(255,255,255,0.03)' : 'transparent',
                                    alignItems: 'center',
                                }}
                                onMouseEnter={e => { if (!isExpanded) e.currentTarget.style.background = 'rgba(255,255,255,0.02)' }}
                                onMouseLeave={e => { if (!isExpanded) e.currentTarget.style.background = 'transparent' }}
                            >
                                {/* Operação */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                    <span style={{ color: 'rgba(255,255,255,0.15)', fontSize: 11, fontFamily: 'monospace' }}>
                                        {op.id.toString().padStart(3, '0')}
                                    </span>
                                    <div>
                                        <div style={{ color: '#ededed', fontSize: 13, fontWeight: 500 }}>{op.name}</div>
                                        <div style={{ color: 'rgba(255,255,255,0.35)', fontSize: 11, marginTop: 1 }}>{op.description}</div>
                                    </div>
                                </div>
                                {/* Status */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <div style={{ width: 6, height: 6, borderRadius: '50%', background: status.color, boxShadow: `0 0 6px ${status.color}` }} />
                                    <span style={{ color: status.color, fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', fontFamily: 'monospace' }}>{status.label}</span>
                                </div>
                                {/* CIF */}
                                <div style={{ textAlign: 'right', color: '#ededed', fontSize: 13, fontFamily: 'monospace', fontWeight: 600 }}>{fmt(totalCost)}</div>
                                {/* Câmbio */}
                                <div style={{ textAlign: 'right', color: 'rgba(255,255,255,0.4)', fontSize: 12, fontFamily: 'monospace' }}>{op.exchange_rate.toFixed(2)}</div>
                                {/* Fornecedor */}
                                <div style={{ textAlign: 'right', color: 'rgba(255,255,255,0.5)', fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{supplier}</div>
                                {/* Data */}
                                <div style={{ textAlign: 'right', color: 'rgba(255,255,255,0.25)', fontSize: 11, fontFamily: 'monospace' }}>
                                    {new Date(op.updated_at).toLocaleDateString('pt-BR').slice(0, 5)}
                                </div>
                            </div>

                            {/* Expanded panel */}
                            {isExpanded && (
                                <div style={{ background: '#0a0a0a', borderBottom: '1px solid rgba(255,255,255,0.06)', padding: '20px 24px', display: 'grid', gridTemplateColumns: '5fr 4fr 3fr', gap: 24 }}>
                                    {/* Financial breakdown */}
                                    <div>
                                        <div style={{ color: 'rgba(255,255,255,0.25)', fontSize: 9, fontWeight: 700, letterSpacing: '0.2em', fontFamily: 'monospace', marginBottom: 12 }}>BREAKDOWN FINANCEIRO</div>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                            {[
                                                { label: 'Produtos (USD)', value: fmtUsd(op.containers?.reduce((a, c) => a + (c.total_products_value || 0), 0) || 0) },
                                                { label: 'CIF (BRL)', value: fmt(totalCifOp) },
                                                { label: 'Impostos DI', value: fmt(op.containers?.reduce((a, c) => a + (c.total_di_taxes || 0), 0) || 0) },
                                                { label: 'Handling', value: fmt(op.containers?.reduce((a, c) => a + (c.total_handling || 0), 0) || 0) },
                                                { label: 'CUSTO FINAL', value: fmt(totalCost), highlight: true },
                                            ].map(row => (
                                                <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                                                    <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: 11 }}>{row.label}</span>
                                                    <span style={{ color: row.highlight ? '#ededed' : 'rgba(255,255,255,0.7)', fontSize: 12, fontFamily: 'monospace', fontWeight: row.highlight ? 700 : 400 }}>{row.value}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Impostos */}
                                    <div>
                                        <div style={{ color: 'rgba(255,255,255,0.25)', fontSize: 9, fontWeight: 700, letterSpacing: '0.2em', fontFamily: 'monospace', marginBottom: 12 }}>IMPOSTOS DI</div>
                                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                                            {[
                                                { label: 'II', value: op.containers?.reduce((a, c) => a + (c.total_ii || 0), 0) || 0 },
                                                { label: 'IPI', value: op.containers?.reduce((a, c) => a + (c.total_ipi || 0), 0) || 0 },
                                                { label: 'PIS', value: op.containers?.reduce((a, c) => a + (c.total_pis || 0), 0) || 0 },
                                                { label: 'COFINS', value: op.containers?.reduce((a, c) => a + (c.total_cofins || 0), 0) || 0 },
                                            ].map(t => (
                                                <div key={t.label} style={{ background: 'rgba(244,63,94,0.05)', border: '1px solid rgba(244,63,94,0.1)', borderRadius: 6, padding: '8px 10px' }}>
                                                    <div style={{ color: '#f43f5e', fontSize: 9, fontFamily: 'monospace', fontWeight: 700, letterSpacing: '0.1em' }}>{t.label}</div>
                                                    <div style={{ color: '#ededed', fontSize: 12, fontFamily: 'monospace', marginTop: 2 }}>{fmt(t.value)}</div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Resumo + ações */}
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                                        <div>
                                            <div style={{ color: 'rgba(255,255,255,0.25)', fontSize: 9, fontWeight: 700, letterSpacing: '0.2em', fontFamily: 'monospace', marginBottom: 12 }}>RESUMO</div>
                                            <div style={{ marginBottom: 8 }}>
                                                <div style={{ color: 'rgba(255,255,255,0.3)', fontSize: 10 }}>Containers</div>
                                                <div style={{ color: '#ededed', fontSize: 20, fontFamily: 'monospace', fontWeight: 700 }}>{op.containers?.length || 0}</div>
                                            </div>
                                            <div>
                                                <div style={{ color: 'rgba(255,255,255,0.3)', fontSize: 10 }}>SKUs / Qtd Total</div>
                                                <div style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13, fontFamily: 'monospace' }}>{totalItems} SKU · {totalQty.toLocaleString('pt-BR')} un</div>
                                            </div>
                                        </div>
                                        <button style={{ height: 34, border: '1px solid rgba(255,255,255,0.12)', borderRadius: 8, background: 'transparent', color: 'rgba(255,255,255,0.6)', fontSize: 11, fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s' }}
                                            onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.3)'; e.currentTarget.style.color = '#ededed' }}
                                            onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.12)'; e.currentTarget.style.color = 'rgba(255,255,255,0.6)' }}>
                                            Abrir Detalhes →
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    )
                })}
            </div>

            {/* Footer */}
            <div style={{ padding: '12px 24px', borderTop: '1px solid rgba(255,255,255,0.04)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ color: 'rgba(255,255,255,0.25)', fontSize: 11, fontFamily: 'monospace' }}>
                    Total mobilizado: <span style={{ color: '#4ade80' }}>{fmt(totalCif)}</span>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', color: 'rgba(255,255,255,0.2)', fontSize: 10, fontFamily: 'monospace' }}>
                    <kbd style={{ background: 'rgba(255,255,255,0.05)', padding: '2px 6px', borderRadius: 4 }}>↑↓</kbd> navegar
                    <kbd style={{ background: 'rgba(255,255,255,0.05)', padding: '2px 6px', borderRadius: 4 }}>⏎</kbd> expandir
                </div>
            </div>
        </div>
    )
}
