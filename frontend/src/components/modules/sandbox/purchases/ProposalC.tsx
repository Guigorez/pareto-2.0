"use client"

import { useState } from "react"
import { MOCK_OPERATIONS } from "./mockData"

/**
 * PROPOSAL C: "Kanban Status"
 * Operations grouped into status columns (swimlanes).
 * Dark mode. Vibe: Jira/Linear Kanban.
 * Cards with rich data, drag-drop aesthetic.
 */

const STATUSES = [
    { key: 'negociacao', label: 'NEGOCIAÇÃO', color: '#facc15', bg: 'rgba(250,204,21,0.07)', border: 'rgba(250,204,21,0.15)' },
    { key: 'fabricacao', label: 'FABRICAÇÃO', color: '#fb923c', bg: 'rgba(251,146,60,0.07)', border: 'rgba(251,146,60,0.15)' },
    { key: 'estufagem', label: 'ESTUFAGEM', color: '#f97316', bg: 'rgba(249,115,22,0.07)', border: 'rgba(249,115,22,0.15)' },
    { key: 'embarcado', label: 'EMBARCADO', color: '#38bdf8', bg: 'rgba(56,189,248,0.07)', border: 'rgba(56,189,248,0.15)' },
    { key: 'transporte', label: 'TRANSPORTE', color: '#60a5fa', bg: 'rgba(96,165,250,0.07)', border: 'rgba(96,165,250,0.15)' },
    { key: 'aduana', label: 'ADUANA', color: '#f43f5e', bg: 'rgba(244,63,94,0.07)', border: 'rgba(244,63,94,0.15)' },
    { key: 'entregue', label: 'ENTREGUE', color: '#4ade80', bg: 'rgba(74,222,128,0.07)', border: 'rgba(74,222,128,0.15)' },
]

const fmt = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v)

export function ProposalC() {
    const [search, setSearch] = useState('')

    const filtered = MOCK_OPERATIONS.filter(op =>
        op.name.toLowerCase().includes(search.toLowerCase()) ||
        op.description?.toLowerCase().includes(search.toLowerCase()) ||
        op.containers?.[0]?.supplier?.toLowerCase().includes(search.toLowerCase())
    )

    const totalCif = MOCK_OPERATIONS.reduce((a, op) => a + (op.containers?.reduce((s, c) => s + (c.final_total_cost || 0), 0) || 0), 0)

    return (
        <div style={{ minHeight: '700px', background: '#000', fontFamily: "'Inter', sans-serif" }} className="animate-in fade-in duration-700">
            {/* Header */}
            <div style={{ padding: '14px 24px', borderBottom: '1px solid rgba(255,255,255,0.06)', background: '#050505', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span style={{ color: '#ededed', fontSize: 14, fontWeight: 600 }}>Operações de Importação</span>
                    <span style={{ background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.35)', fontSize: 10, fontFamily: 'monospace', padding: '2px 8px', borderRadius: 6, border: '1px solid rgba(255,255,255,0.08)' }}>
                        KANBAN
                    </span>
                    <span style={{ color: 'rgba(255,255,255,0.25)', fontSize: 11 }}>
                        Total: <span style={{ color: '#4ade80', fontFamily: 'monospace' }}>{fmt(totalCif)}</span>
                    </span>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    {/* Search */}
                    <div style={{ position: 'relative' }}>
                        <input
                            type="text"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder="Buscar operação..."
                            style={{
                                height: 34, paddingLeft: 10, paddingRight: 28,
                                background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
                                borderRadius: 7, color: '#ededed', fontSize: 12, width: 220, outline: 'none', transition: 'border-color 0.2s'
                            }}
                            onFocus={e => e.currentTarget.style.borderColor = 'rgba(255,255,255,0.2)'}
                            onBlur={e => e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)'}
                        />
                        <kbd style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', color: 'rgba(255,255,255,0.25)', fontSize: 10, fontFamily: 'monospace' }}>/</kbd>
                    </div>
                    <button
                        style={{ height: 34, padding: '0 12px', background: 'rgba(74,222,128,0.08)', border: '1px solid rgba(74,222,128,0.15)', borderRadius: 7, color: '#4ade80', fontSize: 11, fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s', letterSpacing: '0.06em' }}
                        onMouseEnter={e => { e.currentTarget.style.background = 'rgba(74,222,128,0.15)' }}
                        onMouseLeave={e => { e.currentTarget.style.background = 'rgba(74,222,128,0.08)' }}
                    >↻ SYNC S&OP</button>
                    <button
                        style={{ height: 34, padding: '0 12px', background: '#ededed', border: 'none', borderRadius: 7, color: '#000', fontSize: 11, fontWeight: 700, cursor: 'pointer', transition: 'all 0.2s', letterSpacing: '0.04em' }}
                        onMouseEnter={e => { e.currentTarget.style.background = '#fff' }}
                        onMouseLeave={e => { e.currentTarget.style.background = '#ededed' }}
                    >+ NOVA OPERAÇÃO</button>
                </div>
            </div>

            {/* Kanban board — horizontal scroll */}
            <div style={{ display: 'flex', gap: 12, padding: '16px', overflowX: 'auto', alignItems: 'flex-start', minHeight: 600 }}>
                {STATUSES.map(status => {
                    const ops = filtered.filter(op => (op.status?.toLowerCase() || 'negociacao') === status.key)
                    const colTotal = ops.reduce((a, op) => a + (op.containers?.reduce((s, c) => s + (c.final_total_cost || 0), 0) || 0), 0)

                    return (
                        <div key={status.key} style={{ minWidth: 240, width: 240, flexShrink: 0 }}>
                            {/* Column header */}
                            <div style={{ padding: '8px 12px', marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                    <div style={{ width: 7, height: 7, borderRadius: '50%', background: status.color, boxShadow: `0 0 6px ${status.color}` }} />
                                    <span style={{ color: status.color, fontSize: 9, fontWeight: 700, letterSpacing: '0.18em', fontFamily: 'monospace' }}>{status.label}</span>
                                </div>
                                <span style={{ background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.4)', fontSize: 10, fontFamily: 'monospace', padding: '1px 6px', borderRadius: 4 }}>{ops.length}</span>
                            </div>

                            {/* Cards */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                {ops.length === 0 ? (
                                    <div style={{ background: 'rgba(255,255,255,0.01)', border: '1px dashed rgba(255,255,255,0.06)', borderRadius: 10, padding: '24px 12px', textAlign: 'center', color: 'rgba(255,255,255,0.15)', fontSize: 11 }}>
                                        Vazio
                                    </div>
                                ) : ops.map(op => {
                                    const cost = op.containers?.reduce((a, c) => a + (c.final_total_cost || 0), 0) || 0
                                    const containers = op.containers?.length || 0
                                    const supplier = op.containers?.[0]?.supplier || '—'
                                    const totalQty = op.containers?.reduce((a, c) => a + (c.items?.reduce((s, i) => s + (i.quantity || 0), 0) || 0), 0) || 0

                                    return (
                                        <div
                                            key={op.id}
                                            style={{
                                                background: 'rgba(255,255,255,0.03)', border: `1px solid rgba(255,255,255,0.07)`,
                                                borderRadius: 10, padding: '14px', cursor: 'pointer', transition: 'all 0.2s',
                                                borderTop: `2px solid ${status.color}`,
                                            }}
                                            onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; e.currentTarget.style.transform = 'translateY(-2px)' }}
                                            onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.03)'; e.currentTarget.style.transform = 'translateY(0)' }}
                                        >
                                            {/* ID + name */}
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                                                <span style={{ color: 'rgba(255,255,255,0.2)', fontSize: 10, fontFamily: 'monospace' }}>#{op.id.toString().padStart(3, '0')}</span>
                                            </div>
                                            <div style={{ color: '#ededed', fontSize: 12, fontWeight: 500, marginBottom: 4, lineHeight: 1.3 }}>{op.name}</div>
                                            <div style={{ color: 'rgba(255,255,255,0.35)', fontSize: 11, marginBottom: 10 }}>{op.description}</div>

                                            {/* Cost */}
                                            <div style={{ color: '#4ade80', fontSize: 14, fontFamily: 'monospace', fontWeight: 700, marginBottom: 8 }}>{fmt(cost)}</div>

                                            {/* Meta */}
                                            <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 8, borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                                                <span style={{ color: 'rgba(255,255,255,0.3)', fontSize: 10 }}>📦 {containers} cont.</span>
                                                <span style={{ color: 'rgba(255,255,255,0.3)', fontSize: 10 }}>💱 {op.exchange_rate.toFixed(2)}</span>
                                            </div>
                                            <div style={{ color: 'rgba(255,255,255,0.25)', fontSize: 10, marginTop: 4 }}>{supplier}</div>
                                        </div>
                                    )
                                })}

                                {/* Column total */}
                                {ops.length > 0 && (
                                    <div style={{ padding: '8px 12px', textAlign: 'right' }}>
                                        <span style={{ color: 'rgba(255,255,255,0.2)', fontSize: 10, fontFamily: 'monospace' }}>
                                            Total: <span style={{ color: status.color }}>{fmt(colTotal)}</span>
                                        </span>
                                    </div>
                                )}
                            </div>
                        </div>
                    )
                })}
            </div>
        </div>
    )
}
