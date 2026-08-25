"use client"

import { useState } from "react"
import Link from "next/link"
import { ImportOperation } from '@/api/purchase'
import { CreateOperationDialog } from "./CreateOperationDialog"
import { EditOperationDialog } from "./EditOperationDialog"
import { SyncSOPDialog } from "./SyncSOPDialog"

const STATUS_CONFIG: Record<string, { label: string; dot: string }> = {
    planning: { label: 'PLANNING', dot: 'bg-slate-300' },
    pending: { label: 'PENDENTE', dot: 'bg-slate-300' },
    negociacao: { label: 'NEGOCIAÇÃO', dot: 'bg-amber-400' },
    fabricacao: { label: 'FABRICAÇÃO', dot: 'bg-orange-400' },
    estufagem: { label: 'ESTUFAGEM', dot: 'bg-orange-500' },
    embarcado: { label: 'EMBARCADO', dot: 'bg-sky-400' },
    transporte: { label: 'TRANSPORTE', dot: 'bg-blue-400' },
    aduana: { label: 'ADUANA', dot: 'bg-red-400' },
    entregue: { label: 'ENTREGUE', dot: 'bg-emerald-400' },
}

export function PurchasesExplorer({ 
    operations = [], 
    isLoading = false,
    onRefresh = () => {} 
}: { 
    operations?: ImportOperation[], 
    isLoading?: boolean,
    onRefresh?: () => void
}) {
    const [expandedId, setExpandedId] = useState<number | null>(null)
    const [search, setSearch] = useState('')
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
    const [isSyncModalOpen, setIsSyncModalOpen] = useState(false)
    const [editingOperation, setEditingOperation] = useState<ImportOperation | null>(null)
    const [deletedIds, setDeletedIds] = useState<Set<number>>(new Set())

    const fmt = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v)
    const fmtUsd = (v: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v)
    const fmtCompact = (v: number) => {
        if (v >= 1000000) return `R$ ${(v / 1000000).toFixed(1)}M`
        if (v >= 1000) return `R$ ${(v / 1000).toFixed(0)}K`
        return fmt(v)
    }

    const activeOperations = operations.filter(op => !deletedIds.has(op.id))

    const filtered = activeOperations.filter(op =>
        op.name?.toLowerCase().includes(search.toLowerCase()) ||
        op.description?.toLowerCase().includes(search.toLowerCase()) ||
        op.containers?.some(c => c.supplier?.toLowerCase().includes(search.toLowerCase()))
    )

    // Aggregates
    const agg = {
        cif: activeOperations.reduce((a, op) => a + (op.containers?.reduce((s, c) => s + (c.final_total_cost || 0), 0) || 0), 0),
        taxes: activeOperations.reduce((a, op) => a + (op.containers?.reduce((s, c) => s + (c.total_di_taxes || 0), 0) || 0), 0),
        fob: activeOperations.reduce((a, op) => a + (op.containers?.reduce((s, c) => s + (c.total_products_value || 0), 0) || 0), 0),
        containers: activeOperations.reduce((a, op) => a + (op.containers?.length || 0), 0),
        qty: activeOperations.reduce((a, op) => a + (op.containers?.reduce((s, c) => s + (c.items?.reduce((q, i) => q + (i.quantity || 0), 0) || 0), 0) || 0), 0),
        avgFx: activeOperations.length > 0 ? activeOperations.reduce((a, o) => a + (o.exchange_rate || 0), 0) / activeOperations.length : 0,
    }

    // Status distribution
    const statusCounts: Record<string, number> = {}
    activeOperations.forEach(op => {
        const statusKey = op.status?.toLowerCase() || 'negociacao'
        statusCounts[statusKey] = (statusCounts[statusKey] || 0) + 1
    })

    // Derive real milestones from operation date fields
    const STATUS_DATE_LABELS: { key: keyof ImportOperation; label: string }[] = [
        { key: 'date_negociacao', label: 'Deadline Negociação' },
        { key: 'date_fabricacao', label: 'Início Fabricação' },
        { key: 'date_estufagem', label: 'Estufagem' },
        { key: 'date_embarcado', label: 'Embarque' },
        { key: 'date_transporte', label: 'Transporte' },
        { key: 'date_aduana', label: 'Liberação Aduana' },
        { key: 'date_entregue', label: 'Entrega' },
    ]

    const today = new Date()
    today.setHours(0, 0, 0, 0)

    const timelineEvents = activeOperations
        .flatMap(op =>
            STATUS_DATE_LABELS
                .map(({ key, label }) => {
                    const raw = op[key] as string | null | undefined
                    if (!raw) return null
                    const d = new Date(raw)
                    d.setHours(0, 0, 0, 0)
                    const diffDays = Math.ceil((d.getTime() - today.getTime()) / 86400000)
                    return {
                        date: d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
                        event: `${op.name} — ${label}`,
                        urgent: diffDays >= 0 && diffDays <= 7,
                        isPast: diffDays < 0,
                        rawDate: d,
                    }
                })
                .filter(Boolean)
        )
        .filter(ev => ev && !ev.isPast)
        .sort((a, b) => a!.rawDate.getTime() - b!.rawDate.getTime())
        .slice(0, 5) as { date: string; event: string; urgent: boolean; isPast: boolean; rawDate: Date }[]

    if (isLoading) {
        return (
            <div className="flex h-64 items-center justify-center bg-white rounded-xl border border-slate-200">
                <div className="text-[11px] font-mono text-slate-400 animate-pulse uppercase tracking-widest">Carregando dados operacionais...</div>
            </div>
        )
    }

    return (
        <div className="w-full bg-white border-l border-slate-100">
            <div className="flex items-center justify-end px-4 py-3 border-b border-slate-100 bg-white">
                <div className="flex items-center gap-4">
                    <div className="relative group">
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Filtrar por nome, descrição ou fornecedor..."
                            className="h-9 pl-3 pr-10 text-[12px] rounded-lg border border-slate-200 outline-none w-[320px] transition-all focus:border-slate-400 focus:ring-4 focus:ring-slate-50 placeholder:text-slate-400"
                        />
                        <kbd className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 text-slate-400 group-focus-within:border-slate-300">
                            /
                        </kbd>
                    </div>
                    <button
                        onClick={() => setIsSyncModalOpen(true)}
                        className="h-9 px-4 text-[11px] font-bold uppercase tracking-widest text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:border-emerald-400 hover:text-emerald-900 transition-all shadow-sm flex items-center gap-2 whitespace-nowrap"
                    >
                        Sincronizar S&OP
                    </button>
                    <button 
                        onClick={() => setIsCreateModalOpen(true)}
                        className="h-9 px-4 text-[11px] font-bold uppercase tracking-widest text-slate-600 bg-white border border-slate-200 rounded-lg hover:border-slate-400 hover:text-slate-900 transition-all shadow-sm flex items-center gap-2 whitespace-nowrap"
                    >
                        <span className="text-[14px] leading-none">+</span>
                        Nova Operação
                    </button>
                </div>
            </div>



            {/* Main Body */}
            <div className="grid grid-cols-12">
                {/* Sidebar (now on Left) */}
                <div className="col-span-12 lg:col-span-2 hidden lg:block bg-white border-r border-slate-100">
                    <div className="p-6 border-b border-slate-100">
                        <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] mb-5 text-slate-400">Distribuição por Fase</h3>
                        <div className="space-y-4">
                            {Object.entries(statusCounts).map(([status, count]) => {
                                const pct = activeOperations.length > 0 ? (count / activeOperations.length) * 100 : 0
                                const cfg = STATUS_CONFIG[status]
                                return (
                                    <div key={status}>
                                        <div className="flex items-center justify-between mb-1.5">
                                            <div className="flex items-center gap-2.5">
                                                <div className={`w-2 h-2 rounded-full ${cfg?.dot || 'bg-slate-300'}`} />
                                                <span className="text-[11px] font-bold text-slate-600">{cfg?.label || status.toUpperCase()}</span>
                                            </div>
                                            <span className="text-[11px] font-mono font-bold text-slate-400">{count}</span>
                                        </div>
                                        <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                            <div className={`h-full rounded-full ${cfg?.dot || 'bg-slate-300'}`} style={{ width: `${pct}%` }} />
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    </div>

                    <div className="p-6 border-b border-slate-100">
                        <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] mb-5 text-slate-400">Composição de Custo</h3>
                        <div className="space-y-3">
                            {[
                                { label: 'FOB (Produtos)', value: agg.fob * agg.avgFx, color: 'bg-slate-400' },
                                { label: 'Impostos DI', value: agg.taxes, color: 'bg-rose-400' },
                                { label: 'Logística / Handling', value: agg.cif - (agg.fob * agg.avgFx) - agg.taxes, color: 'bg-blue-400' },
                            ].map(item => (
                                <div key={item.label} className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <div className={`w-1.5 h-1.5 rounded-full ${item.color}`} />
                                        <span className="text-[11px] text-slate-500">{item.label}</span>
                                    </div>
                                    <span className="text-[11px] font-mono font-bold text-slate-700">{fmtCompact(item.value)}</span>
                                </div>
                            ))}
                        </div>
                        <div className="flex h-2 rounded-full overflow-hidden mt-6 bg-slate-100 shadow-inner">
                            {agg.cif > 0 ? (
                                <>
                                    <div className="h-full" style={{ width: `${((agg.fob * agg.avgFx) / agg.cif) * 100}%`, background: '#94a3b8' }} title="FOB" />
                                    <div className="h-full" style={{ width: `${(agg.taxes / agg.cif) * 100}%`, background: '#fb7185' }} title="TAX" />
                                    <div className="h-full" style={{ width: `${((agg.cif - (agg.fob * agg.avgFx) - agg.taxes) / agg.cif) * 100}%`, background: '#60a5fa' }} title="LOG" />
                                </>
                            ) : (
                                <div className="w-full h-full bg-slate-100" />
                            )}
                        </div>
                        <div className="flex justify-between mt-2 text-[8px] font-mono font-bold text-slate-300">
                            <span>FOB</span><span>TAX</span><span>LOG</span>
                        </div>
                    </div>

                    <div className="p-6">
                        <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] mb-5 text-slate-400">Próximos Marcos</h3>
                        {timelineEvents.length === 0 ? (
                            <div className="text-[11px] text-slate-300 font-mono">
                                Nenhuma data futura cadastrada nas operações.
                            </div>
                        ) : (
                            <div className="space-y-5">
                                {timelineEvents.map((ev, i) => (
                                    <div key={i} className="flex items-start gap-4">
                                        <div className="flex flex-col items-center mt-1">
                                            <div className={`w-2 h-2 rounded-full ring-4 ${ev.urgent ? 'bg-rose-500 ring-rose-50' : 'bg-slate-300 ring-slate-50'}`} />
                                            {i < timelineEvents.length - 1 && <div className="w-px h-8 bg-slate-100 mt-1" />}
                                        </div>
                                        <div>
                                            <div className={`text-[11px] font-mono font-bold ${ev.urgent ? 'text-rose-600' : 'text-slate-400'}`}>{ev.date}</div>
                                            <div className="text-[12px] font-medium text-slate-700 mt-0.5 leading-snug">{ev.event}</div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Main Table (now on Right) */}
                <div className="col-span-12 lg:col-span-10">
                    <div className="hidden md:grid grid-cols-12 px-8 py-3 text-[9px] font-bold uppercase tracking-[0.15em] text-slate-400 bg-slate-50/50 border-b border-slate-100">
                        <div className="col-span-4">Operação</div>
                        <div className="col-span-2">Status</div>
                        <div className="col-span-2 text-right">CIF Final</div>
                        <div className="col-span-1 text-right">Câmbio</div>
                        <div className="col-span-2 text-right">Fornecedor</div>
                        <div className="col-span-1 text-right">Data</div>
                    </div>

                    <div className="divide-y divide-slate-50">
                        {filtered.length === 0 ? (
                            <div className="p-12 text-center">
                                <div className="text-[11px] font-mono text-slate-300 uppercase tracking-widest">Nenhuma operação encontrada para este filtro.</div>
                            </div>
                        ) : (
                            filtered.map(op => {
                                const statusKey = op.status?.toLowerCase() || 'negociacao'
                                const status = STATUS_CONFIG[statusKey] || STATUS_CONFIG.negociacao
                                const totalCost = op.containers?.reduce((a, c) => a + (c.final_total_cost || 0), 0) || 0
                                const totalCif = op.containers?.reduce((a, c) => a + (c.total_cif || 0), 0) || 0
                                const supplier = op.containers?.[0]?.supplier || '—'
                                const isExpanded = expandedId === op.id
                                const totalItems = op.containers?.reduce((a, c) => a + (c.items?.length || 0), 0) || 0
                                const totalQty = op.containers?.reduce((a, c) => a + (c.items?.reduce((s, i) => s + (i.quantity || 0), 0) || 0), 0) || 0

                                return (
                                    <div key={op.id} className="group">
                                        {/* Main Row — exact replica of ProposalOne grid-cols-12 */}
                                        <div
                                            className="grid grid-cols-12 items-center px-6 py-3 cursor-pointer transition-colors"
                                            style={{
                                                borderBottom: '1px solid #e2e8f0',
                                                background: isExpanded ? '#f8fafc' : 'transparent',
                                            }}
                                            onClick={() => {
                                                if (window.getSelection()?.toString().trim().length) return;
                                                setExpandedId(isExpanded ? null : op.id);
                                            }}
                                            onMouseEnter={(e) => { if (!isExpanded) e.currentTarget.style.background = '#f8fafc' }}
                                            onMouseLeave={(e) => { if (!isExpanded) e.currentTarget.style.background = 'transparent' }}
                                        >
                                            <div className="col-span-4 flex items-center gap-3">
                                                <span className="text-[11px] font-mono" style={{ color: '#cbd5e1' }}>
                                                    {op.id.toString().padStart(3, '0')}
                                                </span>
                                                <div>
                                                    <div className="text-[13px] font-medium" style={{ color: '#0f172a' }}>
                                                        {op.name}
                                                    </div>
                                                    <div className="text-[11px]" style={{ color: '#94a3b8' }}>
                                                        {op.description}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="col-span-2">
                                                <div className="flex items-center gap-2">
                                                    <div className={`w-1.5 h-1.5 rounded-full ${status.dot}`} />
                                                    <span className="text-[11px] font-medium" style={{ color: '#64748b' }}>
                                                        {status.label}
                                                    </span>
                                                </div>
                                            </div>
                                            <div className="col-span-2 text-right">
                                                <span className="text-[13px] font-mono font-semibold" style={{ color: '#0f172a' }}>
                                                    {fmt(totalCost)}
                                                </span>
                                            </div>
                                            <div className="col-span-1 text-right">
                                                <span className="text-[12px] font-mono" style={{ color: '#94a3b8' }}>
                                                    {(op.exchange_rate || 0).toFixed(2)}
                                                </span>
                                            </div>
                                            <div className="col-span-2 text-right">
                                                <span className="text-[12px] truncate block" style={{ color: '#64748b' }}>
                                                    {supplier}
                                                </span>
                                            </div>
                                            <div className="col-span-1 text-right">
                                                <span className="text-[11px] font-mono" style={{ color: '#94a3b8' }}>
                                                    {new Date(op.updated_at).toLocaleDateString('pt-BR').slice(0, 5)}
                                                </span>
                                            </div>
                                        </div>

                                        {/* Expanded Detail Panel — exact replica of ProposalOne */}
                                        {isExpanded && (
                                            <div className="px-6 py-5 grid grid-cols-12 gap-6" style={{ background: '#ffffff', borderBottom: '1px solid #e2e8f0' }}>
                                                {/* Left: Financial Breakdown */}
                                                <div className="col-span-5">
                                                    <h4 className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: '#94a3b8' }}>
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
                                                                <span className="text-[11px]" style={{ color: '#64748b' }}>{row.label}</span>
                                                                <span className={`text-[12px] font-mono ${row.highlight ? 'font-bold' : ''}`}
                                                                    style={{ color: row.highlight ? '#0f172a' : '#475569' }}>
                                                                    {row.value}
                                                                </span>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>

                                                {/* Center: Tax Breakdown */}
                                                <div className="col-span-4">
                                                    <h4 className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: '#94a3b8' }}>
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
                                                                <span className="text-[10px] font-mono font-semibold" style={{ color: '#94a3b8' }}>{tax.label}</span>
                                                                <span className="text-[11px] font-mono" style={{ color: '#475569' }}>{fmt(tax.value)}</span>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>

                                                {/* Right: Quick Stats */}
                                                <div className="col-span-3">
                                                    <h4 className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: '#94a3b8' }}>
                                                        Resumo
                                                    </h4>
                                                    <div className="space-y-3">
                                                        <div>
                                                            <div className="text-[10px]" style={{ color: '#94a3b8' }}>Containers</div>
                                                            <div className="text-[18px] font-bold font-mono" style={{ color: '#0f172a' }}>{op.containers?.length || 0}</div>
                                                        </div>
                                                        <div>
                                                            <div className="text-[10px]" style={{ color: '#94a3b8' }}>SKUs / Qty Total</div>
                                                            <div className="text-[14px] font-mono" style={{ color: '#334155' }}>{totalItems} SKU · {totalQty.toLocaleString('pt-BR')} un</div>
                                                        </div>
                                                    </div>
                                                    <Link
                                                        href={`/compras/planejamento?operationId=${op.id}`}
                                                        className="mt-4 w-full h-8 text-[11px] font-semibold rounded-md border transition-colors flex items-center justify-center"
                                                        style={{ borderColor: '#cbd5e1', color: '#64748b', background: 'transparent' }}
                                                        onMouseEnter={(e) => { e.currentTarget.style.borderColor = '#94a3b8'; e.currentTarget.style.color = '#0f172a' }}
                                                        onMouseLeave={(e) => { e.currentTarget.style.borderColor = '#cbd5e1'; e.currentTarget.style.color = '#64748b' }}
                                                    >
                                                        Abrir Detalhes →
                                                    </Link>
                                                    <button
                                                        onClick={() => setEditingOperation(op)}
                                                        className="mt-2 w-full h-8 text-[11px] font-semibold rounded-md border border-slate-200 text-slate-500 bg-white hover:border-slate-300 hover:text-slate-700 transition-colors flex items-center justify-center gap-1.5"
                                                    >
                                                        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>
                                                        Editar Operação
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )
                            })
                        )}
                    </div>
                </div>
            </div>

            <CreateOperationDialog 
                open={isCreateModalOpen} 
                onOpenChange={setIsCreateModalOpen} 
            />

            <EditOperationDialog
                open={!!editingOperation}
                onOpenChange={(isOpen: boolean) => {
                    if (!isOpen) setEditingOperation(null)
                }}
                operation={editingOperation}
                onSuccess={() => onRefresh()}
                onDeleted={(id: number) => {
                    setDeletedIds(prev => new Set([...prev, id]))
                }}
            />

            <SyncSOPDialog
                open={isSyncModalOpen}
                onOpenChange={setIsSyncModalOpen}
                operations={operations}
            />
        </div>
    )
}

