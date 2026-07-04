"use client"

import { useState } from "react"
import { MOCK_OPERATIONS } from "./mockData"

/**
 * PROPOSAL B: "Split Panel" — Mail App UX
 * Left: compact list of operations.
 * Right: full detail panel of selected operation.
 * Dark mode. Vibe: Linear / Apple Mail.
 */

const STATUS_MAP: Record<string, { label: string; color: string }> = {
    negociacao: { label: 'NEGOCIAÇÃO', color: '#facc15' },
    fabricacao: { label: 'FABRICAÇÃO', color: '#fb923c' },
    estufagem: { label: 'ESTUFAGEM', color: '#f97316' },
    embarcado: { label: 'EMBARCADO', color: '#38bdf8' },
    transporte: { label: 'TRANSPORTE', color: '#60a5fa' },
    aduana: { label: 'ADUANA', color: '#f43f5e' },
    entregue: { label: 'ENTREGUE', color: '#4ade80' },
}

const fmt = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v)
const fmtUsd = (v: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v)

export function ProposalB() {
    const [search, setSearch] = useState('')
    const [selectedId, setSelectedId] = useState<number | null>(MOCK_OPERATIONS[0]?.id ?? null)

    const filtered = MOCK_OPERATIONS.filter(op =>
        op.name.toLowerCase().includes(search.toLowerCase()) ||
        op.description?.toLowerCase().includes(search.toLowerCase()) ||
        op.containers?.[0]?.supplier?.toLowerCase().includes(search.toLowerCase())
    )

    const selected = MOCK_OPERATIONS.find(op => op.id === selectedId)
    const selectedCost = selected?.containers?.reduce((a, c) => a + (c.final_total_cost || 0), 0) || 0
    const selectedCif = selected?.containers?.reduce((a, c) => a + (c.total_cif || 0), 0) || 0
    const selectedTaxes = selected?.containers?.reduce((a, c) => a + (c.total_di_taxes || 0), 0) || 0
    const selectedHandling = selected?.containers?.reduce((a, c) => a + (c.total_handling || 0), 0) || 0
    const selectedUSD = selected?.containers?.reduce((a, c) => a + (c.total_products_value || 0), 0) || 0
    const selectedItems = selected?.containers?.reduce((a, c) => a + (c.items?.length || 0), 0) || 0
    const selectedQty = selected?.containers?.reduce((a, c) => a + (c.items?.reduce((s, i) => s + (i.quantity || 0), 0) || 0), 0) || 0
    const selectedStatus = STATUS_MAP[selected?.status || ''] || STATUS_MAP.negociacao

    return (
        <div style={{ display: 'flex', minHeight: '700px', background: '#000', fontFamily: "'Inter', sans-serif" }} className="animate-in fade-in duration-700">
            {/* Left Panel — List */}
            <div style={{ width: 320, minWidth: 280, borderRight: '1px solid rgba(255,255,255,0.06)', display: 'flex', flexDirection: 'column', background: '#050505' }}>
                {/* Left header */}
                <div style={{ padding: '14px 16px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                        <span style={{ color: '#ededed', fontSize: 13, fontWeight: 600 }}>Operações</span>
                        <div style={{ display: 'flex', gap: 6 }}>
                            <button
                                style={{ height: 28, padding: '0 10px', background: 'rgba(74,222,128,0.08)', border: '1px solid rgba(74,222,128,0.15)', borderRadius: 6, color: '#4ade80', fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', cursor: 'pointer', transition: 'all 0.2s', whiteSpace: 'nowrap' }}
                                onMouseEnter={e => { e.currentTarget.style.background = 'rgba(74,222,128,0.15)' }}
                                onMouseLeave={e => { e.currentTarget.style.background = 'rgba(74,222,128,0.08)' }}
                            >↻ SYNC</button>
                            <button
                                style={{ height: 28, padding: '0 10px', background: '#ededed', border: 'none', borderRadius: 6, color: '#000', fontSize: 10, fontWeight: 700, cursor: 'pointer', transition: 'all 0.2s' }}
                                onMouseEnter={e => { e.currentTarget.style.background = '#fff' }}
                                onMouseLeave={e => { e.currentTarget.style.background = '#ededed' }}
                            >+ NOVA</button>
                        </div>
                    </div>
                    {/* Search */}
                    <div style={{ position: 'relative' }}>
                        <input
                            type="text"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder="Buscar..."
                            style={{
                                width: '100%', height: 32, paddingLeft: 10, paddingRight: 28,
                                background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
                                borderRadius: 6, color: '#ededed', fontSize: 12, outline: 'none', boxSizing: 'border-box', transition: 'border-color 0.2s'
                            }}
                            onFocus={e => e.currentTarget.style.borderColor = 'rgba(255,255,255,0.2)'}
                            onBlur={e => e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)'}
                        />
                        <kbd style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', color: 'rgba(255,255,255,0.25)', fontSize: 10, fontFamily: 'monospace' }}>/</kbd>
                    </div>
                </div>

                {/* Operation list */}
                <div style={{ flex: 1, overflowY: 'auto' }}>
                    {filtered.map(op => {
                        const status = STATUS_MAP[op.status] || STATUS_MAP.negociacao
                        const cost = op.containers?.reduce((a, c) => a + (c.final_total_cost || 0), 0) || 0
                        const isSelected = selectedId === op.id
                        return (
                            <div
                                key={op.id}
                                onClick={() => setSelectedId(op.id)}
                                style={{
                                    padding: '12px 16px', cursor: 'pointer', transition: 'background 0.15s',
                                    background: isSelected ? 'rgba(255,255,255,0.06)' : 'transparent',
                                    borderBottom: '1px solid rgba(255,255,255,0.04)',
                                    borderLeft: isSelected ? `2px solid ${status.color}` : '2px solid transparent',
                                }}
                                onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = 'rgba(255,255,255,0.02)' }}
                                onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = 'transparent' }}
                            >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
                                    <div style={{ color: '#ededed', fontSize: 12, fontWeight: 500, lineHeight: 1.3, flex: 1, paddingRight: 8 }}>{op.name}</div>
                                    <div style={{ color: status.color, fontSize: 9, fontFamily: 'monospace', fontWeight: 700, whiteSpace: 'nowrap' }}>{status.label}</div>
                                </div>
                                <div style={{ color: 'rgba(255,255,255,0.35)', fontSize: 11, marginBottom: 6 }}>{op.description}</div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span style={{ color: 'rgba(255,255,255,0.5)', fontSize: 12, fontFamily: 'monospace' }}>{fmt(cost)}</span>
                                    <span style={{ color: 'rgba(255,255,255,0.2)', fontSize: 10, fontFamily: 'monospace' }}>
                                        {new Date(op.updated_at).toLocaleDateString('pt-BR').slice(0, 5)}
                                    </span>
                                </div>
                            </div>
                        )
                    })}
                </div>

                {/* Left footer */}
                <div style={{ padding: '10px 16px', borderTop: '1px solid rgba(255,255,255,0.04)', color: 'rgba(255,255,255,0.2)', fontSize: 10, fontFamily: 'monospace' }}>
                    {filtered.length} de {MOCK_OPERATIONS.length} operações
                </div>
            </div>

            {/* Right Panel — Detail */}
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                {selected ? (
                    <>
                        {/* Detail header */}
                        <div style={{ padding: '20px 28px', borderBottom: '1px solid rgba(255,255,255,0.06)', background: '#0a0a0a' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                                        <span style={{ color: 'rgba(255,255,255,0.2)', fontSize: 11, fontFamily: 'monospace' }}>#{selected.id.toString().padStart(3, '0')}</span>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                            <div style={{ width: 7, height: 7, borderRadius: '50%', background: selectedStatus.color, boxShadow: `0 0 8px ${selectedStatus.color}` }} />
                                            <span style={{ color: selectedStatus.color, fontSize: 10, fontFamily: 'monospace', fontWeight: 700, letterSpacing: '0.1em' }}>{selectedStatus.label}</span>
                                        </div>
                                    </div>
                                    <div style={{ color: '#ededed', fontSize: 18, fontWeight: 600, marginBottom: 4 }}>{selected.name}</div>
                                    <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: 13 }}>{selected.description}</div>
                                </div>
                                <button style={{ height: 34, padding: '0 16px', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 8, background: 'transparent', color: 'rgba(255,255,255,0.6)', fontSize: 11, fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s' }}
                                    onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.3)'; e.currentTarget.style.color = '#ededed' }}
                                    onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.12)'; e.currentTarget.style.color = 'rgba(255,255,255,0.6)' }}>
                                    Abrir Completo →
                                </button>
                            </div>
                        </div>

                        {/* Detail body */}
                        <div style={{ flex: 1, overflowY: 'auto', padding: '24px 28px' }}>
                            {/* KPI row */}
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginBottom: 28 }}>
                                {[
                                    { label: 'CUSTO FINAL', value: fmt(selectedCost), color: '#4ade80' },
                                    { label: 'IMPOSTOS DI', value: fmt(selectedTaxes), color: '#f43f5e' },
                                    { label: 'CÂMBIO', value: `R$ ${selected.exchange_rate.toFixed(2)}`, color: '#facc15' },
                                ].map(k => (
                                    <div key={k.label} style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 10, padding: '14px 16px' }}>
                                        <div style={{ color: 'rgba(255,255,255,0.25)', fontSize: 9, fontFamily: 'monospace', fontWeight: 700, letterSpacing: '0.18em', marginBottom: 8 }}>{k.label}</div>
                                        <div style={{ color: k.color, fontSize: 18, fontFamily: 'monospace', fontWeight: 700 }}>{k.value}</div>
                                    </div>
                                ))}
                            </div>

                            {/* Financial breakdown */}
                            <div style={{ marginBottom: 24 }}>
                                <div style={{ color: 'rgba(255,255,255,0.25)', fontSize: 9, fontWeight: 700, letterSpacing: '0.2em', fontFamily: 'monospace', marginBottom: 12 }}>BREAKDOWN FINANCEIRO</div>
                                <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 10, overflow: 'hidden' }}>
                                    {[
                                        { label: 'Valor Produtos (USD)', value: fmtUsd(selectedUSD) },
                                        { label: 'CIF (BRL)', value: fmt(selectedCif) },
                                        { label: 'Impostos DI', value: fmt(selectedTaxes) },
                                        { label: 'Handling / Armazenagem', value: fmt(selectedHandling) },
                                        { label: 'Custo Final', value: fmt(selectedCost), bold: true },
                                    ].map((row, i) => (
                                        <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 16px', borderBottom: i < 4 ? '1px solid rgba(255,255,255,0.04)' : 'none', background: row.bold ? 'rgba(255,255,255,0.03)' : 'transparent' }}>
                                            <span style={{ color: 'rgba(255,255,255,0.45)', fontSize: 12 }}>{row.label}</span>
                                            <span style={{ color: row.bold ? '#ededed' : 'rgba(255,255,255,0.7)', fontSize: 13, fontFamily: 'monospace', fontWeight: row.bold ? 700 : 400 }}>{row.value}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Impostos grid */}
                            <div style={{ marginBottom: 24 }}>
                                <div style={{ color: 'rgba(255,255,255,0.25)', fontSize: 9, fontWeight: 700, letterSpacing: '0.2em', fontFamily: 'monospace', marginBottom: 12 }}>COMPOSIÇÃO DE IMPOSTOS</div>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
                                    {[
                                        { label: 'II', value: selected.containers?.reduce((a, c) => a + (c.total_ii || 0), 0) || 0 },
                                        { label: 'IPI', value: selected.containers?.reduce((a, c) => a + (c.total_ipi || 0), 0) || 0 },
                                        { label: 'PIS', value: selected.containers?.reduce((a, c) => a + (c.total_pis || 0), 0) || 0 },
                                        { label: 'COFINS', value: selected.containers?.reduce((a, c) => a + (c.total_cofins || 0), 0) || 0 },
                                    ].map(t => (
                                        <div key={t.label} style={{ background: 'rgba(244,63,94,0.05)', border: '1px solid rgba(244,63,94,0.1)', borderRadius: 8, padding: '10px 12px' }}>
                                            <div style={{ color: '#f43f5e', fontSize: 9, fontFamily: 'monospace', fontWeight: 700, letterSpacing: '0.12em', marginBottom: 4 }}>{t.label}</div>
                                            <div style={{ color: '#ededed', fontSize: 13, fontFamily: 'monospace' }}>{fmt(t.value)}</div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Containers */}
                            <div>
                                <div style={{ color: 'rgba(255,255,255,0.25)', fontSize: 9, fontWeight: 700, letterSpacing: '0.2em', fontFamily: 'monospace', marginBottom: 12 }}>
                                    CONTAINERS ({selected.containers?.length || 0}) · {selectedItems} SKUs · {selectedQty.toLocaleString('pt-BR')} un
                                </div>
                                {selected.containers?.map(c => (
                                    <div key={c.id} style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 8, padding: '12px 14px', marginBottom: 8 }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <div>
                                                <div style={{ color: '#ededed', fontSize: 12, fontWeight: 500 }}>{c.name}</div>
                                                <div style={{ color: 'rgba(255,255,255,0.35)', fontSize: 11, marginTop: 2 }}>{c.supplier}</div>
                                            </div>
                                            <div style={{ textAlign: 'right' }}>
                                                <div style={{ color: '#4ade80', fontSize: 13, fontFamily: 'monospace', fontWeight: 600 }}>{fmt(c.final_total_cost || 0)}</div>
                                                <div style={{ color: 'rgba(255,255,255,0.3)', fontSize: 10, fontFamily: 'monospace', marginTop: 2 }}>{fmtUsd(c.total_products_value || 0)} FOB</div>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </>
                ) : (
                    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <div style={{ color: 'rgba(255,255,255,0.2)', fontSize: 13, fontFamily: 'monospace' }}>Selecione uma operação</div>
                    </div>
                )}
            </div>
        </div>
    )
}
