"use client"

import { useState } from "react"
import { MOCK_OPERATIONS } from "./mockData"

/**
 * PROPOSAL E: "Metric-First / Vercel Dashboard"
 * Grande strip de KPIs no topo com composição visual.
 * Timeline de operações com barras de progresso coloridas.
 * Tabela compacta embaixo.
 * Vibe: Vercel Analytics + Linear.
 */

const STATUS_MAP: Record<string, { label: string; color: string; step: number }> = {
    negociacao: { label: 'NEGOCIAÇÃO', color: '#facc15', step: 1 },
    fabricacao: { label: 'FABRICAÇÃO', color: '#fb923c', step: 2 },
    estufagem: { label: 'ESTUFAGEM', color: '#f97316', step: 3 },
    embarcado: { label: 'EMBARCADO', color: '#38bdf8', step: 4 },
    transporte: { label: 'TRANSPORTE', color: '#60a5fa', step: 5 },
    aduana: { label: 'ADUANA', color: '#f43f5e', step: 6 },
    entregue: { label: 'ENTREGUE', color: '#4ade80', step: 7 },
}
const TOTAL_STEPS = 7

const fmt = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v)
const fmtUsd = (v: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v)
const fmtCompact = (v: number) => {
    if (v >= 1_000_000) return `R$\u00a0${(v / 1_000_000).toFixed(1)}M`
    if (v >= 1_000) return `R$\u00a0${(v / 1_000).toFixed(0)}K`
    return fmt(v)
}

export function ProposalE() {
    const [search, setSearch] = useState('')
    const [expandedId, setExpandedId] = useState<number | null>(null)

    const filtered = MOCK_OPERATIONS.filter(op =>
        op.name.toLowerCase().includes(search.toLowerCase()) ||
        op.description?.toLowerCase().includes(search.toLowerCase()) ||
        op.containers?.[0]?.supplier?.toLowerCase().includes(search.toLowerCase())
    )

    const totalCif = MOCK_OPERATIONS.reduce((a, op) => a + (op.containers?.reduce((s, c) => s + (c.final_total_cost || 0), 0) || 0), 0)
    const totalFob = MOCK_OPERATIONS.reduce((a, op) => a + (op.containers?.reduce((s, c) => s + (c.total_products_value || 0), 0) || 0), 0)
    const totalTaxes = MOCK_OPERATIONS.reduce((a, op) => a + (op.containers?.reduce((s, c) => s + (c.total_di_taxes || 0), 0) || 0), 0)
    const totalHandling = MOCK_OPERATIONS.reduce((a, op) => a + (op.containers?.reduce((s, c) => s + (c.total_handling || 0), 0) || 0), 0)
    const totalContainers = MOCK_OPERATIONS.reduce((a, op) => a + (op.containers?.length || 0), 0)
    const avgFx = MOCK_OPERATIONS.reduce((a, op) => a + op.exchange_rate, 0) / MOCK_OPERATIONS.length

    // Cost composition percentages
    const fobBrl = totalFob * avgFx
    const pFob = totalCif > 0 ? (fobBrl / totalCif) * 100 : 0
    const pTax = totalCif > 0 ? (totalTaxes / totalCif) * 100 : 0
    const pLog = totalCif > 0 ? (totalHandling / totalCif) * 100 : 0

    return (
        <div style={{ minHeight: '700px', background: '#000', fontFamily: "'Inter', sans-serif" }} className="animate-in fade-in duration-700">
            {/* Ambient glow top-right */}
            <div style={{ position: 'absolute', top: 0, right: '20%', width: 500, height: 300, borderRadius: '50%', background: 'rgba(56,189,248,0.04)', filter: 'blur(100px)', pointerEvents: 'none' }} />

            {/* Header */}
            <div style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                padding: '14px 24px', borderBottom: '1px solid rgba(255,255,255,0.06)',
                background: 'rgba(0,0,0,0.9)', backdropFilter: 'blur(12px)',
                position: 'sticky', top: 0, zIndex: 10,
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ width: 7, height: 7, borderRadius: '50%', background: '#4ade80', boxShadow: '0 0 8px #4ade80' }} className="animate-pulse" />
                    <span style={{ color: '#ededed', fontSize: 14, fontWeight: 600 }}>Operações de Importação</span>
                    <span style={{ background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.3)', fontSize: 10, fontFamily: 'monospace', padding: '2px 8px', borderRadius: 6, border: '1px solid rgba(255,255,255,0.07)' }}>
                        {filtered.length} ATIVOS
                    </span>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <div style={{ position: 'relative' }}>
                        <input
                            type="text"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder="Buscar operação ou fornecedor..."
                            style={{
                                height: 36, paddingLeft: 12, paddingRight: 32,
                                background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
                                borderRadius: 8, color: '#ededed', fontSize: 12, width: 260, outline: 'none', transition: 'border-color 0.2s',
                                fontFamily: 'inherit',
                            }}
                            onFocus={e => e.currentTarget.style.borderColor = 'rgba(255,255,255,0.2)'}
                            onBlur={e => e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)'}
                        />
                        <kbd style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', color: 'rgba(255,255,255,0.25)', fontSize: 10, fontFamily: 'monospace' }}>/</kbd>
                    </div>
                    <button
                        style={{ height: 36, padding: '0 14px', background: 'rgba(74,222,128,0.08)', border: '1px solid rgba(74,222,128,0.18)', borderRadius: 8, color: '#4ade80', fontSize: 11, fontWeight: 600, letterSpacing: '0.07em', cursor: 'pointer', transition: 'all 0.2s', whiteSpace: 'nowrap' }}
                        onMouseEnter={e => { e.currentTarget.style.background = 'rgba(74,222,128,0.16)'; e.currentTarget.style.borderColor = 'rgba(74,222,128,0.4)' }}
                        onMouseLeave={e => { e.currentTarget.style.background = 'rgba(74,222,128,0.08)'; e.currentTarget.style.borderColor = 'rgba(74,222,128,0.18)' }}
                    >↻ SYNC S&OP</button>
                    <button
                        style={{ height: 36, padding: '0 14px', background: '#ededed', border: 'none', borderRadius: 8, color: '#000', fontSize: 11, fontWeight: 700, letterSpacing: '0.05em', cursor: 'pointer', transition: 'all 0.2s', whiteSpace: 'nowrap' }}
                        onMouseEnter={e => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.transform = 'scale(1.02)' }}
                        onMouseLeave={e => { e.currentTarget.style.background = '#ededed'; e.currentTarget.style.transform = 'scale(1)' }}
                    >+ NOVA OPERAÇÃO</button>
                </div>
            </div>

            {/* KPI Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr 1fr', gap: 1, background: 'rgba(255,255,255,0.04)', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                {/* Big KPI — Total CIF */}
                <div style={{ background: '#000', padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div style={{ color: 'rgba(255,255,255,0.3)', fontSize: 9, fontWeight: 700, letterSpacing: '0.2em', fontFamily: 'monospace' }}>VOLUME TOTAL (CIF)</div>
                    <div style={{ color: '#ededed', fontSize: 30, fontWeight: 700, fontFamily: 'monospace', letterSpacing: '-0.02em', lineHeight: 1 }}>{fmtCompact(totalCif)}</div>
                    <div style={{ color: 'rgba(255,255,255,0.25)', fontSize: 11 }}>capital mobilizado em importações</div>
                    {/* Mini composition bar */}
                    <div style={{ marginTop: 10, height: 4, borderRadius: 4, overflow: 'hidden', background: 'rgba(255,255,255,0.06)', display: 'flex' }}>
                        <div style={{ height: '100%', width: `${pFob}%`, background: '#94a3b8', transition: 'width 0.5s' }} title="FOB" />
                        <div style={{ height: '100%', width: `${pTax}%`, background: '#f43f5e', transition: 'width 0.5s' }} title="Impostos" />
                        <div style={{ height: '100%', width: `${pLog}%`, background: '#38bdf8', transition: 'width 0.5s' }} title="Logística" />
                    </div>
                    <div style={{ display: 'flex', gap: 12, marginTop: 4 }}>
                        {[
                            { label: 'FOB', color: '#94a3b8', pct: pFob },
                            { label: 'TAX', color: '#f43f5e', pct: pTax },
                            { label: 'LOG', color: '#38bdf8', pct: pLog },
                        ].map(c => (
                            <div key={c.label} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                <div style={{ width: 6, height: 6, borderRadius: '50%', background: c.color }} />
                                <span style={{ color: 'rgba(255,255,255,0.25)', fontSize: 9, fontFamily: 'monospace' }}>{c.label} {c.pct.toFixed(0)}%</span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Impostos */}
                <div style={{ background: '#000', padding: '20px 16px' }}
                    onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.02)'}
                    onMouseLeave={e => e.currentTarget.style.background = '#000'}
                >
                    <div style={{ color: 'rgba(255,255,255,0.3)', fontSize: 9, fontWeight: 700, letterSpacing: '0.2em', fontFamily: 'monospace', marginBottom: 8 }}>IMPOSTOS DI</div>
                    <div style={{ color: '#f43f5e', fontSize: 22, fontWeight: 700, fontFamily: 'monospace' }}>{fmtCompact(totalTaxes)}</div>
                    <div style={{ color: 'rgba(255,255,255,0.2)', fontSize: 11, marginTop: 4 }}>{pTax.toFixed(1)}% do CIF</div>
                </div>

                {/* FOB */}
                <div style={{ background: '#000', padding: '20px 16px' }}
                    onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.02)'}
                    onMouseLeave={e => e.currentTarget.style.background = '#000'}
                >
                    <div style={{ color: 'rgba(255,255,255,0.3)', fontSize: 9, fontWeight: 700, letterSpacing: '0.2em', fontFamily: 'monospace', marginBottom: 8 }}>FOB (USD)</div>
                    <div style={{ color: '#94a3b8', fontSize: 22, fontWeight: 700, fontFamily: 'monospace' }}>{fmtUsd(totalFob)}</div>
                    <div style={{ color: 'rgba(255,255,255,0.2)', fontSize: 11, marginTop: 4 }}>{fmtCompact(fobBrl)} BRL</div>
                </div>

                {/* Câmbio médio */}
                <div style={{ background: '#000', padding: '20px 16px' }}
                    onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.02)'}
                    onMouseLeave={e => e.currentTarget.style.background = '#000'}
                >
                    <div style={{ color: 'rgba(255,255,255,0.3)', fontSize: 9, fontWeight: 700, letterSpacing: '0.2em', fontFamily: 'monospace', marginBottom: 8 }}>CÂMBIO MÉDIO</div>
                    <div style={{ color: '#facc15', fontSize: 22, fontWeight: 700, fontFamily: 'monospace' }}>R$ {avgFx.toFixed(2)}</div>
                    <div style={{ color: 'rgba(255,255,255,0.2)', fontSize: 11, marginTop: 4 }}>USD/BRL ponderado</div>
                </div>

                {/* Containers */}
                <div style={{ background: '#000', padding: '20px 16px' }}
                    onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.02)'}
                    onMouseLeave={e => e.currentTarget.style.background = '#000'}
                >
                    <div style={{ color: 'rgba(255,255,255,0.3)', fontSize: 9, fontWeight: 700, letterSpacing: '0.2em', fontFamily: 'monospace', marginBottom: 8 }}>CONTAINERS</div>
                    <div style={{ color: '#38bdf8', fontSize: 22, fontWeight: 700, fontFamily: 'monospace' }}>{totalContainers}</div>
                    <div style={{ color: 'rgba(255,255,255,0.2)', fontSize: 11, marginTop: 4 }}>{MOCK_OPERATIONS.length} operações ativas</div>
                </div>
            </div>

            {/* Timeline Section */}
            <div style={{ padding: '16px 24px', borderBottom: '1px solid rgba(255,255,255,0.06)', background: '#050505' }}>
                <div style={{ color: 'rgba(255,255,255,0.25)', fontSize: 9, fontWeight: 700, letterSpacing: '0.2em', fontFamily: 'monospace', marginBottom: 12 }}>PIPELINE DE OPERAÇÕES</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {MOCK_OPERATIONS.map(op => {
                        const status = STATUS_MAP[op.status] || STATUS_MAP.negociacao
                        const pct = ((status.step - 1) / (TOTAL_STEPS - 1)) * 100
                        const cost = op.containers?.reduce((a, c) => a + (c.final_total_cost || 0), 0) || 0
                        return (
                            <div key={op.id} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                <div style={{ width: 160, color: '#ededed', fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flexShrink: 0 }}>{op.name}</div>
                                <div style={{ flex: 1, height: 6, borderRadius: 4, background: 'rgba(255,255,255,0.05)', overflow: 'hidden', position: 'relative' }}>
                                    <div style={{ height: '100%', width: `${pct}%`, background: `linear-gradient(90deg, rgba(255,255,255,0.1) 0%, ${status.color} 100%)`, borderRadius: 4, transition: 'width 0.6s ease' }} />
                                </div>
                                <div style={{ width: 6, height: 6, borderRadius: '50%', background: status.color, boxShadow: `0 0 6px ${status.color}`, flexShrink: 0 }} />
                                <div style={{ width: 80, color: status.color, fontSize: 9, fontFamily: 'monospace', fontWeight: 700, flexShrink: 0, textAlign: 'right' }}>{status.label}</div>
                                <div style={{ width: 80, color: 'rgba(255,255,255,0.4)', fontSize: 11, fontFamily: 'monospace', flexShrink: 0, textAlign: 'right' }}>{fmtCompact(cost)}</div>
                            </div>
                        )
                    })}
                </div>
            </div>

            {/* Table header */}
            <div style={{ display: 'grid', gridTemplateColumns: '3fr 2fr 2fr 1fr 2fr 1fr', padding: '8px 24px', borderBottom: '1px solid rgba(255,255,255,0.04)', background: '#050505' }}>
                {['OPERAÇÃO', 'STATUS', 'CIF FINAL', 'CÂMBIO', 'FORNECEDOR', 'DATA'].map((col, i) => (
                    <div key={col} style={{ color: 'rgba(255,255,255,0.22)', fontSize: 9, fontWeight: 700, letterSpacing: '0.18em', textAlign: i >= 2 ? 'right' : 'left' }}>{col}</div>
                ))}
            </div>

            {/* Operation rows */}
            <div>
                {filtered.length === 0 ? (
                    <div style={{ padding: '40px 24px', color: 'rgba(255,255,255,0.2)', fontSize: 12, fontFamily: 'monospace', textAlign: 'center' }}>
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
                                    padding: '13px 24px', cursor: 'pointer', transition: 'background 0.15s',
                                    borderBottom: '1px solid rgba(255,255,255,0.04)',
                                    background: isExpanded ? 'rgba(255,255,255,0.03)' : 'transparent',
                                    alignItems: 'center',
                                }}
                                onMouseEnter={e => { if (!isExpanded) e.currentTarget.style.background = 'rgba(255,255,255,0.02)' }}
                                onMouseLeave={e => { if (!isExpanded) e.currentTarget.style.background = 'transparent' }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                    <span style={{ color: 'rgba(255,255,255,0.15)', fontSize: 10, fontFamily: 'monospace' }}>#{op.id.toString().padStart(3, '0')}</span>
                                    <div>
                                        <div style={{ color: '#ededed', fontSize: 13, fontWeight: 500 }}>{op.name}</div>
                                        <div style={{ color: 'rgba(255,255,255,0.3)', fontSize: 11, marginTop: 1 }}>{op.description}</div>
                                    </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                                    <div style={{ width: 6, height: 6, borderRadius: '50%', background: status.color, boxShadow: `0 0 5px ${status.color}` }} />
                                    <span style={{ color: status.color, fontSize: 10, fontFamily: 'monospace', fontWeight: 700, letterSpacing: '0.08em' }}>{status.label}</span>
                                </div>
                                <div style={{ textAlign: 'right', color: '#ededed', fontSize: 13, fontFamily: 'monospace', fontWeight: 600 }}>{fmt(totalCost)}</div>
                                <div style={{ textAlign: 'right', color: 'rgba(255,255,255,0.35)', fontSize: 12, fontFamily: 'monospace' }}>{op.exchange_rate.toFixed(2)}</div>
                                <div style={{ textAlign: 'right', color: 'rgba(255,255,255,0.45)', fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{supplier}</div>
                                <div style={{ textAlign: 'right', color: 'rgba(255,255,255,0.2)', fontSize: 11, fontFamily: 'monospace' }}>
                                    {new Date(op.updated_at).toLocaleDateString('pt-BR').slice(0, 5)}
                                </div>
                            </div>

                            {/* Expanded panel */}
                            {isExpanded && (
                                <div style={{ background: '#0a0a0a', borderBottom: '1px solid rgba(255,255,255,0.06)', padding: '20px 24px', display: 'grid', gridTemplateColumns: '5fr 4fr 3fr', gap: 24 }}>
                                    {/* Financial */}
                                    <div>
                                        <div style={{ color: 'rgba(255,255,255,0.25)', fontSize: 9, fontWeight: 700, letterSpacing: '0.2em', fontFamily: 'monospace', marginBottom: 12 }}>BREAKDOWN FINANCEIRO</div>
                                        {[
                                            { label: 'Produtos (USD)', value: fmtUsd(op.containers?.reduce((a, c) => a + (c.total_products_value || 0), 0) || 0) },
                                            { label: 'CIF (BRL)', value: fmt(totalCifOp) },
                                            { label: 'Impostos DI', value: fmt(op.containers?.reduce((a, c) => a + (c.total_di_taxes || 0), 0) || 0) },
                                            { label: 'Handling', value: fmt(op.containers?.reduce((a, c) => a + (c.total_handling || 0), 0) || 0) },
                                            { label: 'CUSTO FINAL', value: fmt(totalCost), bold: true },
                                        ].map(row => (
                                            <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px solid rgba(255,255,255,0.04)', background: row.bold ? 'transparent' : 'transparent' }}>
                                                <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: 11 }}>{row.label}</span>
                                                <span style={{ color: row.bold ? '#ededed' : 'rgba(255,255,255,0.65)', fontSize: 12, fontFamily: 'monospace', fontWeight: row.bold ? 700 : 400 }}>{row.value}</span>
                                            </div>
                                        ))}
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
                                                <div key={t.label} style={{ background: 'rgba(244,63,94,0.06)', border: '1px solid rgba(244,63,94,0.12)', borderRadius: 7, padding: '8px 10px' }}>
                                                    <div style={{ color: '#f43f5e', fontSize: 9, fontFamily: 'monospace', fontWeight: 700, letterSpacing: '0.12em', marginBottom: 4 }}>{t.label}</div>
                                                    <div style={{ color: '#ededed', fontSize: 12, fontFamily: 'monospace' }}>{fmt(t.value)}</div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Resumo + ações */}
                                    <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                                        <div>
                                            <div style={{ color: 'rgba(255,255,255,0.25)', fontSize: 9, fontWeight: 700, letterSpacing: '0.2em', fontFamily: 'monospace', marginBottom: 12 }}>RESUMO</div>
                                            <div style={{ marginBottom: 10 }}>
                                                <div style={{ color: 'rgba(255,255,255,0.3)', fontSize: 10 }}>Containers</div>
                                                <div style={{ color: '#ededed', fontSize: 22, fontFamily: 'monospace', fontWeight: 700 }}>{op.containers?.length || 0}</div>
                                            </div>
                                            <div>
                                                <div style={{ color: 'rgba(255,255,255,0.3)', fontSize: 10 }}>SKUs / Qtd</div>
                                                <div style={{ color: 'rgba(255,255,255,0.65)', fontSize: 12, fontFamily: 'monospace' }}>{totalItems} SKU · {totalQty.toLocaleString('pt-BR')} un</div>
                                            </div>
                                        </div>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 16 }}>
                                            <button style={{ height: 32, border: 'none', borderRadius: 7, background: '#ededed', color: '#000', fontSize: 11, fontWeight: 700, cursor: 'pointer', transition: 'all 0.2s' }}
                                                onMouseEnter={e => { e.currentTarget.style.background = '#fff' }}
                                                onMouseLeave={e => { e.currentTarget.style.background = '#ededed' }}>
                                                Abrir Detalhes →
                                            </button>
                                            <button style={{ height: 32, border: '1px solid rgba(255,255,255,0.1)', borderRadius: 7, background: 'transparent', color: 'rgba(255,255,255,0.5)', fontSize: 11, cursor: 'pointer', transition: 'all 0.2s' }}
                                                onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.25)'; e.currentTarget.style.color = '#ededed' }}
                                                onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)'; e.currentTarget.style.color = 'rgba(255,255,255,0.5)' }}>
                                                ✏ Editar
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )
                })}
            </div>
        </div>
    )
}
