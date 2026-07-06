"use client"

import { useState } from "react"
import Link from "next/link"
import { ImportOperation } from '@/api/purchase'
import { CreateOperationDialog } from "@/components/modules/purchases/CreateOperationDialog"
import { EditOperationDialog } from "@/components/modules/purchases/EditOperationDialog"
import { SyncSOPDialog } from "@/components/modules/purchases/SyncSOPDialog"
import { MOCK_OPERATIONS } from "./mockData"

const STATUS_CONFIG: Record<string, { label: string; textClass: string; dotClass: string }> = {
    negociacao: { label: 'NEGOCIAÇÃO', textClass: 'text-[#f5a623]', dotClass: 'bg-[#f5a623]' },
    fabricacao: { label: 'FABRICAÇÃO', textClass: 'text-[#f5a623]', dotClass: 'bg-[#f5a623]' },
    estufagem: { label: 'ESTUFAGEM', textClass: 'text-[#f5a623]', dotClass: 'bg-[#f5a623]' },
    embarcado: { label: 'EMBARCADO', textClass: 'text-[#0070f3]', dotClass: 'bg-[#0070f3]' },
    transporte: { label: 'TRANSPORTE', textClass: 'text-[#0070f3]', dotClass: 'bg-[#0070f3]' },
    aduana: { label: 'ADUANA', textClass: 'text-red-400', dotClass: 'bg-red-400' },
    entregue: { label: 'ENTREGUE', textClass: 'text-[#4ade80]', dotClass: 'bg-[#4ade80]' },
}

export function PurchasesVercel({ 
    operations = MOCK_OPERATIONS, 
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

    const fmt = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v)
    const fmtUsd = (v: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v)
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

    // Timeline placeholder
    const timelineEvents = [
        { date: '10/05', event: 'Lote 46 — Liberação Aduana', urgent: true },
        { date: '15/05', event: 'Lote 45 — Chegada Santos', urgent: false },
        { date: '20/05', event: 'Lote 47 — Deadline Negociação', urgent: false },
    ]

    if (isLoading) {
        return (
            <div className="flex h-[400px] items-center justify-center bg-[#000] border border-white/[0.08] rounded-2xl m-6">
                <div className="text-[11px] font-mono text-white/40 uppercase tracking-widest animate-pulse">Carregando dados operacionais...</div>
            </div>
        )
    }

    return (
        <div className="w-full bg-[#000] min-h-screen text-[#ededed] font-sans relative overflow-hidden">
            {/* Vercel Glows */}
            <div className="absolute top-0 right-1/4 w-[600px] h-[600px] bg-white/5 rounded-full blur-[150px] pointer-events-none" />
            <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-[#0070f3]/5 rounded-full blur-[120px] pointer-events-none" />

            {/* The Vercel Navbar */}
            <div className="sticky top-0 z-50 flex items-center justify-between px-6 py-4 border-b border-white/[0.08] backdrop-blur-md bg-black/90">
                <div className="flex items-center gap-4">
                    <h2 className="text-[14px] font-semibold tracking-tight text-[#ededed]">
                        Operações de Importação
                    </h2>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-white/40 border border-white/10">
                        {filtered.length} REGISTROS
                    </span>
                </div>
                <div className="flex items-center gap-4">
                    <div className="relative group">
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Filtrar por nome, descrição ou fornecedor..."
                            className="h-9 pl-3 pr-10 text-[12px] rounded-lg border border-white/[0.08] bg-[#0a0a0a] outline-none w-[320px] transition-colors focus:border-white/20 focus:bg-[#000] text-[#ededed] placeholder:text-white/30"
                        />
                        <kbd className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono px-1.5 py-0.5 rounded border border-white/10 bg-white/5 text-white/40 group-focus-within:border-white/20">
                            /
                        </kbd>
                    </div>
                    <button
                        onClick={() => setIsSyncModalOpen(true)}
                        className="h-9 px-4 text-[11px] font-bold uppercase tracking-widest text-white/50 bg-white/5 border border-white/10 rounded-lg hover:border-white/20 hover:text-white transition-colors flex items-center gap-2 whitespace-nowrap"
                    >
                        Sincronizar S&OP
                    </button>
                    <button 
                        onClick={() => setIsCreateModalOpen(true)}
                        className="h-9 px-4 text-[12px] font-medium text-black bg-[#ededed] rounded-lg hover:bg-white transition-colors flex items-center gap-2 whitespace-nowrap"
                    >
                        + Nova Operação
                    </button>
                </div>
            </div>

            {/* Main Body */}
            <div className="grid grid-cols-12 gap-6 p-6 max-w-[1600px] mx-auto relative z-10">
                {/* Sidebar (Left) */}
                <div className="col-span-12 lg:col-span-3 space-y-6">
                    {/* Fase Panel */}
                    <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-2xl">
                        <div className="px-6 py-4 border-b border-white/[0.08] bg-[#000]">
                            <h3 className="text-white/40 text-[10px] uppercase tracking-wider">Distribuição por Fase</h3>
                        </div>
                        <div className="p-6 space-y-4">
                            {Object.entries(statusCounts).map(([status, count]) => {
                                const pct = activeOperations.length > 0 ? (count / activeOperations.length) * 100 : 0
                                const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.negociacao
                                return (
                                    <div key={status}>
                                        <div className="flex items-center justify-between mb-2">
                                            <div className="flex items-center gap-2.5">
                                                <div className={`w-1.5 h-1.5 rounded-full ${cfg.dotClass}`} style={{ boxShadow: `0 0 6px ${cfg.dotClass.replace('bg-', '')}` }} />
                                                <span className="text-[12px] text-white/70">{cfg.label}</span>
                                            </div>
                                            <span className="text-[11px] font-mono text-white/50 tabular-nums">{count}</span>
                                        </div>
                                        <div className="w-full h-1 rounded-full bg-white/5 overflow-hidden">
                                            <div className={`h-full rounded-full ${cfg.dotClass}`} style={{ width: `${pct}%` }} />
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    </div>

                    {/* Custo Panel */}
                    <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-2xl relative">
                        {/* Glow for finances */}
                        <div className="absolute top-0 right-0 w-32 h-32 rounded-full blur-[60px] opacity-[0.03] bg-white pointer-events-none" />
                        
                        <div className="px-6 py-4 border-b border-white/[0.08] bg-[#000]">
                            <h3 className="text-white/40 text-[10px] uppercase tracking-wider">Composição de Custo</h3>
                        </div>
                        <div className="p-6">
                            <div className="space-y-4">
                                {[
                                    { label: 'FOB (Produtos)', value: agg.fob * agg.avgFx, color: 'bg-white/60' },
                                    { label: 'Impostos DI', value: agg.taxes, color: 'bg-red-400' },
                                    { label: 'Logística / Handling', value: agg.cif - (agg.fob * agg.avgFx) - agg.taxes, color: 'bg-[#0070f3]' },
                                ].map(item => (
                                    <div key={item.label} className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <div className={`w-1 h-1 rounded-full ${item.color}`} />
                                            <span className="text-[12px] text-white/60">{item.label}</span>
                                        </div>
                                        <span className="text-[12px] font-mono text-[#ededed] tabular-nums">{fmtCompact(item.value)}</span>
                                    </div>
                                ))}
                            </div>
                            <div className="flex h-1.5 rounded-full overflow-hidden mt-6 bg-white/5">
                                {agg.cif > 0 ? (
                                    <>
                                        <div className="h-full bg-white/60" style={{ width: `${((agg.fob * agg.avgFx) / agg.cif) * 100}%` }} title="FOB" />
                                        <div className="h-full bg-red-400/80" style={{ width: `${(agg.taxes / agg.cif) * 100}%` }} title="TAX" />
                                        <div className="h-full bg-[#0070f3]/80" style={{ width: `${((agg.cif - (agg.fob * agg.avgFx) - agg.taxes) / agg.cif) * 100}%` }} title="LOG" />
                                    </>
                                ) : (
                                    <div className="w-full h-full bg-transparent" />
                                )}
                            </div>
                            <div className="flex justify-between mt-2 text-[9px] font-mono text-white/30 uppercase tracking-widest">
                                <span>FOB</span><span>TAX</span><span>LOG</span>
                            </div>
                        </div>
                    </div>

                    {/* Marcos Panel */}
                    <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-2xl">
                        <div className="px-6 py-4 border-b border-white/[0.08] bg-[#000]">
                            <h3 className="text-white/40 text-[10px] uppercase tracking-wider">Próximos Marcos</h3>
                        </div>
                        <div className="p-6 space-y-6">
                            {timelineEvents.map((ev, i) => (
                                <div key={i} className="flex items-start gap-4">
                                    <div className="flex flex-col items-center mt-1">
                                        <div className={`w-2 h-2 rounded-full ring-4 ring-[#0a0a0a] ${ev.urgent ? 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.5)]' : 'bg-white/20'}`} />
                                        {i < timelineEvents.length - 1 && <div className="w-px h-10 bg-white/[0.04] mt-1" />}
                                    </div>
                                    <div>
                                        <div className={`text-[11px] font-mono mb-1 ${ev.urgent ? 'text-red-400' : 'text-white/40'}`}>{ev.date}</div>
                                        <div className="text-[12px] text-white/80 leading-snug">{ev.event}</div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Main Table (Right) */}
                <div className="col-span-12 lg:col-span-9">
                    <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-2xl">
                        
                        {/* Table Header */}
                        <div className="hidden md:grid grid-cols-12 px-6 py-4 bg-[#050505] border-b border-white/[0.08]">
                            <div className="col-span-4 text-white/40 text-[10px] uppercase tracking-wider">Operação</div>
                            <div className="col-span-2 text-white/40 text-[10px] uppercase tracking-wider">Status</div>
                            <div className="col-span-2 text-right text-white/40 text-[10px] uppercase tracking-wider">CIF Final</div>
                            <div className="col-span-1 text-right text-white/40 text-[10px] uppercase tracking-wider">Câmbio</div>
                            <div className="col-span-2 text-right text-white/40 text-[10px] uppercase tracking-wider">Fornecedor</div>
                            <div className="col-span-1 text-right text-white/40 text-[10px] uppercase tracking-wider">Data</div>
                        </div>

                        {/* Table Body */}
                        <div className="divide-y divide-white/[0.04]">
                            {filtered.length === 0 ? (
                                <div className="p-16 text-center">
                                    <div className="text-[12px] font-mono text-white/30">Nenhuma operação encontrada.</div>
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
                                            {/* Main Row */}
                                            <div
                                                className={`grid grid-cols-12 items-center px-6 py-4 cursor-pointer transition-colors ${isExpanded ? 'bg-white/[0.03]' : 'hover:bg-white/[0.02]'}`}
                                                onClick={() => setExpandedId(isExpanded ? null : op.id)}
                                            >
                                                <div className="col-span-4 flex items-center gap-3">
                                                    <span className="text-[12px] font-mono text-white/20 tabular-nums">
                                                        {op.id.toString().padStart(3, '0')}
                                                    </span>
                                                    <div>
                                                        <div className="text-[13px] text-[#ededed]">
                                                            {op.name}
                                                        </div>
                                                        <div className="text-[12px] text-white/40 mt-0.5">
                                                            {op.description}
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="col-span-2">
                                                    <div className="flex items-center gap-2">
                                                        <div className={`w-1.5 h-1.5 rounded-full ${status.dotClass}`} style={{ boxShadow: `0 0 8px ${status.dotClass.replace('bg-', '')}` }} />
                                                        <span className={`text-[11px] font-medium tracking-wide ${status.textClass}`}>
                                                            {status.label}
                                                        </span>
                                                    </div>
                                                </div>
                                                <div className="col-span-2 text-right">
                                                    <span className="text-[13px] font-mono text-[#ededed] tabular-nums">
                                                        {fmt(totalCost)}
                                                    </span>
                                                </div>
                                                <div className="col-span-1 text-right">
                                                    <span className="text-[12px] font-mono text-white/40 tabular-nums">
                                                        {(op.exchange_rate || 0).toFixed(2)}
                                                    </span>
                                                </div>
                                                <div className="col-span-2 text-right">
                                                    <span className="text-[12px] text-white/50 truncate block">
                                                        {supplier}
                                                    </span>
                                                </div>
                                                <div className="col-span-1 text-right">
                                                    <span className="text-[11px] font-mono text-white/30 tabular-nums">
                                                        {new Date(op.updated_at).toLocaleDateString('pt-BR').slice(0, 5)}
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Expanded Detail Panel */}
                                            {isExpanded && (
                                                <div className="px-6 py-6 bg-[#050505] border-t border-white/[0.04]">
                                                    <div className="grid grid-cols-12 gap-8">
                                                        {/* Financial Breakdown */}
                                                        <div className="col-span-5 border border-white/[0.04] bg-[#0a0a0a] rounded-xl p-5">
                                                            <h4 className="text-white/40 text-[10px] uppercase tracking-wider mb-4">
                                                                Breakdown Financeiro
                                                            </h4>
                                                            <div className="space-y-3">
                                                                {[
                                                                    { label: 'Valor Produtos (USD)', value: fmtUsd(op.containers?.reduce((a, c) => a + (c.total_products_value || 0), 0) || 0) },
                                                                    { label: 'CIF (BRL)', value: fmt(totalCif) },
                                                                    { label: 'Impostos DI', value: fmt(op.containers?.reduce((a, c) => a + (c.total_di_taxes || 0), 0) || 0) },
                                                                    { label: 'Handling/Armazenagem', value: fmt(op.containers?.reduce((a, c) => a + (c.total_handling || 0), 0) || 0) },
                                                                ].map((row) => (
                                                                    <div key={row.label} className="flex justify-between items-center">
                                                                        <span className="text-[12px] text-white/50">{row.label}</span>
                                                                        <span className="text-[12px] font-mono text-white/80 tabular-nums">{row.value}</span>
                                                                    </div>
                                                                ))}
                                                                <div className="flex justify-between items-center pt-3 border-t border-white/[0.04] mt-2">
                                                                    <span className="text-[12px] text-white/70">Custo Final</span>
                                                                    <span className="text-[13px] font-mono text-[#ededed] tabular-nums">{fmt(totalCost)}</span>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* Tax Breakdown */}
                                                        <div className="col-span-4 border border-white/[0.04] bg-[#0a0a0a] rounded-xl p-5">
                                                            <h4 className="text-white/40 text-[10px] uppercase tracking-wider mb-4">
                                                                Impostos
                                                            </h4>
                                                            <div className="grid grid-cols-2 gap-x-6 gap-y-4">
                                                                {[
                                                                    { label: 'II', value: op.containers?.reduce((a, c) => a + (c.total_ii || 0), 0) || 0 },
                                                                    { label: 'IPI', value: op.containers?.reduce((a, c) => a + (c.total_ipi || 0), 0) || 0 },
                                                                    { label: 'PIS', value: op.containers?.reduce((a, c) => a + (c.total_pis || 0), 0) || 0 },
                                                                    { label: 'COFINS', value: op.containers?.reduce((a, c) => a + (c.total_cofins || 0), 0) || 0 },
                                                                ].map((tax) => (
                                                                    <div key={tax.label} className="flex flex-col gap-1">
                                                                        <span className="text-[10px] font-mono text-white/40 uppercase">{tax.label}</span>
                                                                        <span className="text-[12px] font-mono text-[#ededed] tabular-nums">{fmt(tax.value)}</span>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </div>

                                                        {/* Resumo */}
                                                        <div className="col-span-3 flex flex-col justify-between border border-white/[0.04] bg-[#0a0a0a] rounded-xl p-5">
                                                            <div>
                                                                <h4 className="text-white/40 text-[10px] uppercase tracking-wider mb-4">
                                                                    Resumo
                                                                </h4>
                                                                <div className="space-y-4">
                                                                    <div>
                                                                        <div className="text-[11px] text-white/50 mb-1">Containers</div>
                                                                        <div className="text-[18px] font-mono text-[#ededed] tabular-nums">{op.containers?.length || 0}</div>
                                                                    </div>
                                                                    <div>
                                                                        <div className="text-[11px] text-white/50 mb-1">SKUs / Qty Total</div>
                                                                        <div className="text-[13px] font-mono text-white/80 tabular-nums">{totalItems} SKU · {totalQty.toLocaleString('pt-BR')} un</div>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                            <div className="mt-4 space-y-2">
                                                                <Link
                                                                    href={`/compras/planejamento?operationId=${op.id}`}
                                                                    className="w-full h-8 text-[12px] rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 transition-colors text-white/70 hover:text-white flex items-center justify-center"
                                                                >
                                                                    Abrir Detalhes
                                                                </Link>
                                                                <button
                                                                    onClick={() => setEditingOperation(op)}
                                                                    className="w-full h-8 text-[12px] rounded-lg text-white/40 hover:text-white/80 transition-colors flex items-center justify-center gap-1.5"
                                                                >
                                                                    Editar Operação
                                                                </button>
                                                            </div>
                                                        </div>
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
                operation={editingOperation as ImportOperation}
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
