"use client"

import { useState } from "react"
import { MOCK_OPERATIONS } from "./mockData"

/**
 * PROPOSAL D: "Command Line / Raycast"
 * Ultra-minimal. Pure black. Maximum data density.
 * Cmd-palette feel. Inline expandable rows.
 * Vibe: Raycast + Vercel CLI output.
 */

const STATUS_MAP: Record<string, { label: string; color: string; char: string }> = {
    negociacao: { label: 'NEGOCIAÇÃO', color: '#facc15', char: '○' },
    fabricacao: { label: 'FABRICAÇÃO', color: '#fb923c', char: '◐' },
    estufagem: { label: 'ESTUFAGEM', color: '#f97316', char: '◑' },
    embarcado: { label: 'EMBARCADO', color: '#38bdf8', char: '◉' },
    transporte: { label: 'TRANSPORTE', color: '#60a5fa', char: '→' },
    aduana: { label: 'ADUANA', color: '#f43f5e', char: '!' },
    entregue: { label: 'ENTREGUE', color: '#4ade80', char: '✓' },
}

const fmt = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v)
const fmtUsd = (v: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v)

export function ProposalD() {
    const [search, setSearch] = useState('')
    const [expandedId, setExpandedId] = useState<number | null>(null)

    const filtered = MOCK_OPERATIONS.filter(op =>
        op.name.toLowerCase().includes(search.toLowerCase()) ||
        op.description?.toLowerCase().includes(search.toLowerCase()) ||
        op.containers?.[0]?.supplier?.toLowerCase().includes(search.toLowerCase())
    )

    const totalCif = MOCK_OPERATIONS.reduce((a, op) => a + (op.containers?.reduce((s, c) => s + (c.final_total_cost || 0), 0) || 0), 0)
    const avgFx = MOCK_OPERATIONS.reduce((a, op) => a + op.exchange_rate, 0) / MOCK_OPERATIONS.length

    return (
        <div style={{ minHeight: '700px', background: '#000', fontFamily: "'JetBrains Mono', 'Geist Mono', 'Fira Code', monospace" }} className="animate-in fade-in duration-700">
            {/* Top command palette bar */}
            <div style={{ padding: '10px 20px', borderBottom: '1px solid #111', background: '#000', display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ color: '#333', fontSize: 13 }}>❯</span>
                <input
                    type="text"
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    placeholder="buscar operação, fornecedor... [/]"
                    style={{
                        flex: 1, background: 'transparent', border: 'none', color: '#ededed',
                        fontSize: 13, outline: 'none', caretColor: '#ededed',
                        fontFamily: 'inherit',
                    }}
                />
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <button
                        style={{ height: 28, padding: '0 10px', background: 'transparent', border: '1px solid rgba(74,222,128,0.25)', borderRadius: 5, color: '#4ade80', fontSize: 11, fontWeight: 700, cursor: 'pointer', transition: 'all 0.15s', letterSpacing: '0.06em', fontFamily: 'inherit' }}
                        onMouseEnter={e => { e.currentTarget.style.background = 'rgba(74,222,128,0.08)' }}
                        onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
                    >↻ sync</button>
                    <button
                        style={{ height: 28, padding: '0 10px', background: '#ededed', border: 'none', borderRadius: 5, color: '#000', fontSize: 11, fontWeight: 700, cursor: 'pointer', transition: 'all 0.15s', fontFamily: 'inherit' }}
                        onMouseEnter={e => { e.currentTarget.style.background = '#fff' }}
                        onMouseLeave={e => { e.currentTarget.style.background = '#ededed' }}
                    >+ nova op.</button>
                </div>
            </div>

            {/* System status line */}
            <div style={{ padding: '6px 20px', background: '#050505', borderBottom: '1px solid #0a0a0a', display: 'flex', gap: 24, alignItems: 'center' }}>
                <span style={{ color: '#333', fontSize: 10, letterSpacing: '0.1em' }}>ops/{filtered.length}</span>
                <span style={{ color: '#222', fontSize: 10 }}>·</span>
                <span style={{ color: '#333', fontSize: 10 }}>cif/<span style={{ color: '#4ade80' }}>{fmt(totalCif)}</span></span>
                <span style={{ color: '#222', fontSize: 10 }}>·</span>
                <span style={{ color: '#333', fontSize: 10 }}>fx/<span style={{ color: '#facc15' }}>R$ {avgFx.toFixed(2)}</span></span>
            </div>

            {/* Column headers */}
            <div style={{ display: 'grid', gridTemplateColumns: '28px 1fr 140px 100px 80px 180px 60px', padding: '6px 20px', borderBottom: '1px solid #111', gap: 8 }}>
                {['', 'OPERAÇÃO', 'STATUS', 'CIF FINAL', 'FX', 'FORNECEDOR', 'DATA'].map((h, i) => (
                    <div key={i} style={{ color: '#333', fontSize: 9, letterSpacing: '0.18em', textAlign: i > 2 ? 'right' : 'left' }}>{h}</div>
                ))}
            </div>

            {/* Rows */}
            <div>
                {filtered.length === 0 ? (
                    <div style={{ padding: '32px 20px', color: '#333', fontSize: 12 }}>
                        {'>'} nenhum resultado para "{search}"
                    </div>
                ) : filtered.map((op, idx) => {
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
                                    display: 'grid', gridTemplateColumns: '28px 1fr 140px 100px 80px 180px 60px',
                                    padding: '8px 20px', cursor: 'pointer', gap: 8, alignItems: 'center',
                                    borderBottom: '1px solid #0a0a0a',
                                    background: isExpanded ? '#0a0a0a' : 'transparent',
                                    transition: 'background 0.1s',
                                }}
                                onMouseEnter={e => { if (!isExpanded) e.currentTarget.style.background = '#050505' }}
                                onMouseLeave={e => { if (!isExpanded) e.currentTarget.style.background = 'transparent' }}
                            >
                                {/* expand indicator */}
                                <span style={{ color: isExpanded ? '#ededed' : '#222', fontSize: 10 }}>{isExpanded ? '▼' : '▶'}</span>

                                {/* name + desc */}
                                <div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <span style={{ color: '#333', fontSize: 10 }}>{idx.toString().padStart(2, '0')}.</span>
                                        <span style={{ color: '#ededed', fontSize: 12 }}>{op.name}</span>
                                    </div>
                                    <div style={{ color: '#444', fontSize: 10, marginTop: 1, paddingLeft: 22 }}>{op.description}</div>
                                </div>

                                {/* status */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                                    <span style={{ color: status.color, fontSize: 11 }}>{status.char}</span>
                                    <span style={{ color: '#555', fontSize: 10, letterSpacing: '0.08em' }}>{status.label}</span>
                                </div>

                                {/* CIF */}
                                <div style={{ textAlign: 'right', color: '#ededed', fontSize: 12, fontWeight: 600 }}>{fmt(totalCost)}</div>

                                {/* FX */}
                                <div style={{ textAlign: 'right', color: '#444', fontSize: 11 }}>{op.exchange_rate.toFixed(2)}</div>

                                {/* Supplier */}
                                <div style={{ textAlign: 'right', color: '#555', fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{supplier}</div>

                                {/* Date */}
                                <div style={{ textAlign: 'right', color: '#333', fontSize: 10 }}>
                                    {new Date(op.updated_at).toLocaleDateString('pt-BR').slice(0, 5)}
                                </div>
                            </div>

                            {/* Expanded panel */}
                            {isExpanded && (
                                <div style={{ background: '#0a0a0a', borderBottom: '1px solid #111', padding: '12px 20px 12px 48px' }}>
                                    {/* Financial rows */}
                                    <div style={{ display: 'grid', gridTemplateColumns: '5fr 4fr 3fr', gap: 24 }}>
                                        <div>
                                            <div style={{ color: '#333', fontSize: 9, letterSpacing: '0.2em', marginBottom: 8 }}>$ breakdown</div>
                                            {[
                                                { k: 'produtos_usd', label: 'produtos (usd)', value: fmtUsd(op.containers?.reduce((a, c) => a + (c.total_products_value || 0), 0) || 0) },
                                                { k: 'cif', label: 'cif (brl)', value: fmt(totalCifOp) },
                                                { k: 'impostos', label: 'impostos di', value: fmt(op.containers?.reduce((a, c) => a + (c.total_di_taxes || 0), 0) || 0) },
                                                { k: 'handling', label: 'handling', value: fmt(op.containers?.reduce((a, c) => a + (c.total_handling || 0), 0) || 0) },
                                                { k: 'total', label: '── custo final', value: fmt(totalCost), bold: true },
                                            ].map(row => (
                                                <div key={row.k} style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', borderBottom: '1px solid #111' }}>
                                                    <span style={{ color: row.bold ? '#666' : '#444', fontSize: 11 }}>{row.label}</span>
                                                    <span style={{ color: row.bold ? '#ededed' : '#777', fontSize: 11, fontWeight: row.bold ? 700 : 400 }}>{row.value}</span>
                                                </div>
                                            ))}
                                        </div>

                                        <div>
                                            <div style={{ color: '#333', fontSize: 9, letterSpacing: '0.2em', marginBottom: 8 }}>! impostos</div>
                                            {[
                                                { label: 'ii', value: op.containers?.reduce((a, c) => a + (c.total_ii || 0), 0) || 0 },
                                                { label: 'ipi', value: op.containers?.reduce((a, c) => a + (c.total_ipi || 0), 0) || 0 },
                                                { label: 'pis', value: op.containers?.reduce((a, c) => a + (c.total_pis || 0), 0) || 0 },
                                                { label: 'cofins', value: op.containers?.reduce((a, c) => a + (c.total_cofins || 0), 0) || 0 },
                                            ].map(t => (
                                                <div key={t.label} style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', borderBottom: '1px solid #111' }}>
                                                    <span style={{ color: '#f43f5e', fontSize: 11 }}>{t.label}</span>
                                                    <span style={{ color: '#777', fontSize: 11 }}>{fmt(t.value)}</span>
                                                </div>
                                            ))}
                                        </div>

                                        <div>
                                            <div style={{ color: '#333', fontSize: 9, letterSpacing: '0.2em', marginBottom: 8 }}>~ resumo</div>
                                            <div style={{ color: '#555', fontSize: 11, marginBottom: 4 }}>containers: <span style={{ color: '#ededed' }}>{op.containers?.length || 0}</span></div>
                                            <div style={{ color: '#555', fontSize: 11, marginBottom: 4 }}>skus: <span style={{ color: '#ededed' }}>{totalItems}</span></div>
                                            <div style={{ color: '#555', fontSize: 11, marginBottom: 12 }}>qtd: <span style={{ color: '#ededed' }}>{totalQty.toLocaleString('pt-BR')} un</span></div>
                                            <button style={{ height: 26, padding: '0 10px', border: '1px solid #222', borderRadius: 4, background: 'transparent', color: '#555', fontSize: 10, cursor: 'pointer', fontFamily: 'inherit', transition: 'all 0.15s' }}
                                                onMouseEnter={e => { e.currentTarget.style.borderColor = '#444'; e.currentTarget.style.color = '#ededed' }}
                                                onMouseLeave={e => { e.currentTarget.style.borderColor = '#222'; e.currentTarget.style.color = '#555' }}>
                                                detalhes →
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )
                })}
            </div>

            {/* Footer status bar */}
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 20px', borderTop: '1px solid #0a0a0a', background: '#000' }}>
                <div style={{ display: 'flex', gap: 16, color: '#333', fontSize: 10 }}>
                    <span style={{ color: '#4ade80' }}>●</span>
                    <span>LIVE</span>
                    <span>·</span>
                    <span>pareto/purchases</span>
                </div>
                <div style={{ display: 'flex', gap: 8, color: '#222', fontSize: 10 }}>
                    <span><kbd style={{ padding: '1px 4px', background: '#111', borderRadius: 3 }}>j/k</kbd> navegar</span>
                    <span><kbd style={{ padding: '1px 4px', background: '#111', borderRadius: 3 }}>⏎</kbd> expandir</span>
                    <span><kbd style={{ padding: '1px 4px', background: '#111', borderRadius: 3 }}>n</kbd> nova op.</span>
                </div>
            </div>
        </div>
    )
}
