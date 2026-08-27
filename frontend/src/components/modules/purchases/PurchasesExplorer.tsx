"use client"

import { useState } from "react"
import Link from "next/link"
import { ImportOperation } from '@/api/purchase'
import { CreateOperationDialog } from "./CreateOperationDialog"
import { EditOperationDialog } from "./EditOperationDialog"
import { SyncSOPDialog } from "./SyncSOPDialog"
import { Button } from "@/components/ui/button"
import { 
    Search, 
    X, 
    Plus, 
    RefreshCw, 
    Ship, 
    DollarSign, 
    Receipt, 
    Box, 
    ChevronDown, 
    ChevronRight, 
    ArrowUpRight, 
    Edit2,
    Clock
} from "lucide-react"
import { cn } from "@/lib/utils"

const STATUS_CONFIG: Record<string, { label: string; badge: string; dot: string }> = {
    planning: { 
        label: 'Planejamento', 
        badge: 'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
        dot: 'bg-zinc-400' 
    },
    pending: { 
        label: 'Pendente', 
        badge: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
        dot: 'bg-slate-400' 
    },
    negociacao: { 
        label: 'Negociação', 
        badge: 'bg-amber-500/10 text-amber-600 border-amber-500/20 dark:text-amber-400',
        dot: 'bg-amber-500' 
    },
    fabricacao: { 
        label: 'Fabricação', 
        badge: 'bg-orange-500/10 text-orange-600 border-orange-500/20 dark:text-orange-400',
        dot: 'bg-orange-500' 
    },
    estufagem: { 
        label: 'Estufagem', 
        badge: 'bg-amber-600/10 text-amber-700 border-amber-600/20 dark:text-amber-400',
        dot: 'bg-amber-600' 
    },
    embarcado: { 
        label: 'Embarcado', 
        badge: 'bg-sky-500/10 text-sky-600 border-sky-500/20 dark:text-sky-400',
        dot: 'bg-sky-500' 
    },
    transporte: { 
        label: 'Transporte', 
        badge: 'bg-blue-500/10 text-blue-600 border-blue-500/20 dark:text-blue-400',
        dot: 'bg-blue-500' 
    },
    aduana: { 
        label: 'Aduana', 
        badge: 'bg-rose-500/10 text-rose-600 border-rose-500/20 dark:text-rose-400',
        dot: 'bg-rose-500' 
    },
    entregue: { 
        label: 'Entregue', 
        badge: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:text-emerald-400',
        dot: 'bg-emerald-500' 
    },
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
    const [statusFilter, setStatusFilter] = useState<string>('all')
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

    const filtered = activeOperations.filter(op => {
        const matchesSearch = 
            op.name?.toLowerCase().includes(search.toLowerCase()) ||
            op.description?.toLowerCase().includes(search.toLowerCase()) ||
            op.containers?.some(c => c.supplier?.toLowerCase().includes(search.toLowerCase()))
        
        const matchesStatus = statusFilter === 'all' || (op.status?.toLowerCase() === statusFilter)

        return matchesSearch && matchesStatus
    })

    // Aggregates
    const agg = {
        cif: activeOperations.reduce((a, op) => a + (op.containers?.reduce((s, c) => s + (c.final_total_cost || 0), 0) || 0), 0),
        taxes: activeOperations.reduce((a, op) => a + (op.containers?.reduce((s, c) => s + (c.total_di_taxes || 0), 0) || 0), 0),
        fob: activeOperations.reduce((a, op) => a + (op.containers?.reduce((s, c) => s + (c.total_products_value || 0), 0) || 0), 0),
        containers: activeOperations.reduce((a, op) => a + (op.containers?.length || 0), 0),
        qty: activeOperations.reduce((a, op) => a + (op.containers?.reduce((s, c) => s + (c.items?.reduce((q, i) => q + (i.quantity || 0), 0) || 0), 0) || 0), 0),
        avgFx: activeOperations.length > 0 ? activeOperations.reduce((a, o) => a + (o.exchange_rate || 0), 0) / activeOperations.length : 0,
    }

    // Status counts
    const statusCounts: Record<string, number> = {}
    activeOperations.forEach(op => {
        const statusKey = op.status?.toLowerCase() || 'negociacao'
        statusCounts[statusKey] = (statusCounts[statusKey] || 0) + 1
    })

    // Milestones from operation dates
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
            <div className="w-full min-h-[400px] flex items-center justify-center bg-card rounded-xl border border-border">
                <div className="text-center space-y-3 text-muted-foreground">
                    <div className="rounded-full h-8 w-8 border-2 border-primary border-t-transparent animate-spin mx-auto" />
                    <p className="text-xs font-medium">Carregando dados operacionais de compras...</p>
                </div>
            </div>
        )
    }

    return (
        <div className="w-full min-h-screen bg-white text-foreground pb-12">
            
            {/* ── Top Action Bar (Sticky) ── */}
            <div className="sticky top-0 z-30 bg-white border-b border-border py-3 mb-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 w-full">
                    <div>
                        <div className="flex items-center gap-2">
                            <h1 className="text-lg font-semibold tracking-tight text-foreground font-display">
                                Gestão de Compras & Importação
                            </h1>
                            <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                {activeOperations.length} {activeOperations.length === 1 ? 'Operação Ativa' : 'Operações Ativas'}
                            </span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            Acompanhamento de pedidos, containers, custos CIF/FOB, impostos e pipeline de importação
                        </p>
                    </div>

                    <div className="flex items-center gap-2.5 flex-wrap">
                        {/* Search Input */}
                        <div className="w-60 sm:w-72 relative">
                            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/60" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Filtrar por nome, SKU ou fornecedor..."
                                className="h-8 pl-8 pr-8 text-xs bg-card border border-border rounded-lg placeholder:text-muted-foreground text-foreground shadow-2xs w-full outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all"
                            />
                            {search && (
                                <button
                                    onClick={() => setSearch('')}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5 rounded cursor-pointer"
                                >
                                    <X className="w-3 h-3" />
                                </button>
                            )}
                        </div>

                        {/* S&OP Sync Button */}
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setIsSyncModalOpen(true)}
                            className="h-8 px-3 text-xs font-medium bg-white border border-border hover:bg-muted/40 text-foreground gap-1.5 shadow-2xs rounded-lg cursor-pointer"
                        >
                            <RefreshCw className="w-3.5 h-3.5 text-muted-foreground" />
                            Sincronizar S&OP
                        </Button>

                        {/* New Operation Button */}
                        <Button
                            size="sm"
                            onClick={() => setIsCreateModalOpen(true)}
                            className="h-8 px-3.5 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 rounded-lg shadow-2xs gap-1.5 cursor-pointer"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            Nova Operação
                        </Button>
                    </div>
                </div>
            </div>

            <div className="space-y-6 w-full">
                
                {/* ── KPI Summary Cards Strip (4 Cards Padrão Pareto) ── */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {/* Card 1: Total em Importação (CIF Final) */}
                    <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
                        <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
                            <span className="text-xs font-medium text-muted-foreground">Total em Importação (CIF)</span>
                            <DollarSign className="w-3.5 h-3.5 text-muted-foreground/60" />
                        </div>
                        <div className="p-4 flex-1 flex flex-col justify-between">
                            <div className="text-2xl font-bold tracking-tight text-foreground font-display tabular-nums">
                                {fmt(agg.cif)}
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                                Custo Final Projetado
                            </p>
                        </div>
                    </div>

                    {/* Card 2: FOB Produtos (USD) */}
                    <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
                        <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
                            <span className="text-xs font-medium text-muted-foreground">FOB Produtos (USD)</span>
                            <Ship className="w-3.5 h-3.5 text-muted-foreground/60" />
                        </div>
                        <div className="p-4 flex-1 flex flex-col justify-between">
                            <div className="text-2xl font-bold tracking-tight text-foreground font-display tabular-nums">
                                {fmtUsd(agg.fob)}
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                                Câmbio Médio: R$ {agg.avgFx > 0 ? agg.avgFx.toFixed(2) : '—'}
                            </p>
                        </div>
                    </div>

                    {/* Card 3: Impostos DI Estimados */}
                    <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
                        <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
                            <span className="text-xs font-medium text-muted-foreground">Impostos DI Estimados</span>
                            <Receipt className="w-3.5 h-3.5 text-muted-foreground/60" />
                        </div>
                        <div className="p-4 flex-1 flex flex-col justify-between">
                            <div className="text-2xl font-bold tracking-tight text-foreground font-display tabular-nums">
                                {fmt(agg.taxes)}
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                                {agg.cif > 0 ? `${((agg.taxes / agg.cif) * 100).toFixed(1)}% do Custo CIF` : '0% do Custo CIF'}
                            </p>
                        </div>
                    </div>

                    {/* Card 4: Containers & Unidades */}
                    <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
                        <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
                            <span className="text-xs font-medium text-muted-foreground">Containers & Carga</span>
                            <Box className="w-3.5 h-3.5 text-muted-foreground/60" />
                        </div>
                        <div className="p-4 flex-1 flex flex-col justify-between">
                            <div className="text-2xl font-bold tracking-tight text-foreground font-display tabular-nums">
                                {agg.containers} {agg.containers === 1 ? 'Container' : 'Containers'}
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                                {agg.qty.toLocaleString('pt-BR')} unidades no total
                            </p>
                        </div>
                    </div>
                </div>

                {/* ── Pipeline Filters & Secondary Analytics ── */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    
                    {/* Left: Pipeline Phase Filter Tabs & Analytics (4 cols) */}
                    <div className="lg:col-span-4 space-y-4">
                        
                        {/* Status Pipeline Filter Box */}
                        <div className="bg-card border border-border rounded-lg p-4 shadow-2xs">
                            <div className="flex items-center justify-between pb-3 mb-3 border-b border-border">
                                <h3 className="text-xs font-semibold tracking-tight text-foreground font-display">
                                    Pipeline por Fase
                                </h3>
                                <button
                                    onClick={() => setStatusFilter('all')}
                                    className="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                                >
                                    Ver Todas ({activeOperations.length})
                                </button>
                            </div>

                            <div className="space-y-2">
                                {Object.entries(STATUS_CONFIG).map(([statusKey, cfg]) => {
                                    const count = statusCounts[statusKey] || 0
                                    const isSelected = statusFilter === statusKey
                                    const pct = activeOperations.length > 0 ? (count / activeOperations.length) * 100 : 0

                                    return (
                                        <button
                                            key={statusKey}
                                            type="button"
                                            onClick={() => setStatusFilter(isSelected ? 'all' : statusKey)}
                                            className={cn(
                                                "w-full flex items-center justify-between p-2 rounded-md transition-all text-left cursor-pointer border",
                                                isSelected
                                                    ? "bg-muted/60 border-border text-foreground font-semibold shadow-2xs"
                                                    : "border-transparent hover:bg-muted/30 text-muted-foreground hover:text-foreground"
                                            )}
                                        >
                                            <div className="flex items-center gap-2">
                                                <span className={`w-2 h-2 rounded-full ${cfg.dot}`} />
                                                <span className="text-xs">{cfg.label}</span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <span className="text-xs font-mono font-medium">{count}</span>
                                                <div className="w-12 h-1.5 rounded-full bg-muted overflow-hidden">
                                                    <div 
                                                        className={`h-full rounded-full ${cfg.dot}`} 
                                                        style={{ width: `${pct}%` }} 
                                                    />
                                                </div>
                                            </div>
                                        </button>
                                    )
                                })}
                            </div>
                        </div>

                        {/* Cost Breakdown Visual */}
                        <div className="bg-card border border-border rounded-lg p-4 shadow-2xs">
                            <h3 className="text-xs font-semibold tracking-tight text-foreground font-display mb-3">
                                Composição do Custo CIF
                            </h3>
                            <div className="space-y-2.5">
                                {[
                                    { label: 'FOB (Produtos)', value: agg.fob * agg.avgFx, color: 'bg-zinc-800 dark:bg-zinc-200' },
                                    { label: 'Impostos DI', value: agg.taxes, color: 'bg-rose-500' },
                                    { label: 'Logística / Handling', value: agg.cif - (agg.fob * agg.avgFx) - agg.taxes, color: 'bg-sky-500' },
                                ].map(item => (
                                    <div key={item.label} className="flex items-center justify-between text-xs">
                                        <div className="flex items-center gap-2">
                                            <span className={`w-2 h-2 rounded-full ${item.color}`} />
                                            <span className="text-muted-foreground">{item.label}</span>
                                        </div>
                                        <span className="font-mono font-semibold text-foreground">
                                            {fmtCompact(item.value > 0 ? item.value : 0)}
                                        </span>
                                    </div>
                                ))}
                            </div>

                            {/* Segmented Bar */}
                            <div className="flex h-2 rounded-full overflow-hidden mt-4 bg-muted">
                                {agg.cif > 0 ? (
                                    <>
                                        <div className="h-full bg-zinc-800 dark:bg-zinc-200" style={{ width: `${Math.max(0, ((agg.fob * agg.avgFx) / agg.cif) * 100)}%` }} title="FOB" />
                                        <div className="h-full bg-rose-500" style={{ width: `${Math.max(0, (agg.taxes / agg.cif) * 100)}%` }} title="Impostos" />
                                        <div className="h-full bg-sky-500" style={{ width: `${Math.max(0, ((agg.cif - (agg.fob * agg.avgFx) - agg.taxes) / agg.cif) * 100)}%` }} title="Logística" />
                                    </>
                                ) : (
                                    <div className="w-full h-full bg-muted" />
                                )}
                            </div>
                        </div>

                        {/* Upcoming Milestones */}
                        <div className="bg-card border border-border rounded-lg p-4 shadow-2xs">
                            <h3 className="text-xs font-semibold tracking-tight text-foreground font-display mb-3 flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                                Próximos Marcos
                            </h3>
                            {timelineEvents.length === 0 ? (
                                <p className="text-xs text-muted-foreground font-mono">
                                    Nenhuma data futura pendente.
                                </p>
                            ) : (
                                <div className="space-y-3">
                                    {timelineEvents.map((ev, i) => (
                                        <div key={i} className="flex items-start gap-2.5 text-xs">
                                            <div className="flex flex-col items-center mt-1">
                                                <span className={`w-2 h-2 rounded-full ${ev.urgent ? 'bg-rose-500' : 'bg-muted-foreground/50'}`} />
                                            </div>
                                            <div className="flex-1">
                                                <div className="flex items-center justify-between">
                                                    <span className={cn(
                                                        "font-mono text-[11px] font-semibold",
                                                        ev.urgent ? "text-rose-600 dark:text-rose-400" : "text-muted-foreground"
                                                    )}>
                                                        {ev.date}
                                                    </span>
                                                    {ev.urgent && (
                                                        <span className="px-1.5 py-0.2 rounded text-[9px] font-medium bg-rose-50 text-rose-600 border border-rose-200 dark:bg-rose-950/40 dark:border-rose-900">
                                                            Esta semana
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-foreground text-xs mt-0.5 line-clamp-1">
                                                    {ev.event}
                                                </p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                    </div>

                    {/* Right: Main Operations Table (8 cols) */}
                    <div className="lg:col-span-8">
                        <div className="bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
                            
                            {/* Table Header Row */}
                            <div className="grid grid-cols-12 px-4 py-2.5 bg-muted/20 border-b border-border text-xs font-semibold text-muted-foreground">
                                <div className="col-span-5 flex items-center gap-2">
                                    <span>Operação</span>
                                    {statusFilter !== 'all' && (
                                        <span className="text-[10px] font-normal px-1.5 py-0.2 rounded bg-muted text-foreground">
                                            {STATUS_CONFIG[statusFilter]?.label}
                                        </span>
                                    )}
                                </div>
                                <div className="col-span-2">Status</div>
                                <div className="col-span-2 text-right">CIF Final</div>
                                <div className="col-span-2 text-right">Fornecedor</div>
                                <div className="col-span-1 text-right">Ação</div>
                            </div>

                            {/* Table Body Rows */}
                            <div className="divide-y divide-border">
                                {filtered.length === 0 ? (
                                    <div className="p-12 text-center text-muted-foreground">
                                        <Ship className="w-8 h-8 mx-auto mb-2 text-muted-foreground/40" />
                                        <p className="text-xs font-medium">Nenhuma operação encontrada com os filtros atuais.</p>
                                        {(search || statusFilter !== 'all') && (
                                            <button
                                                onClick={() => { setSearch(''); setStatusFilter('all'); }}
                                                className="mt-2 text-xs text-primary hover:underline font-semibold cursor-pointer"
                                            >
                                                Limpar filtros
                                            </button>
                                        )}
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
                                            <div key={op.id} className="group transition-colors">
                                                {/* Main Table Row */}
                                                <div
                                                    className={cn(
                                                        "grid grid-cols-12 items-center px-4 py-3 cursor-pointer transition-colors text-xs",
                                                        isExpanded ? "bg-muted/30" : "hover:bg-muted/20"
                                                    )}
                                                    onClick={() => {
                                                        if (window.getSelection()?.toString().trim().length) return
                                                        setExpandedId(isExpanded ? null : op.id)
                                                    }}
                                                >
                                                    {/* Op Identifier & Name */}
                                                    <div className="col-span-5 flex items-center gap-3 min-w-0 pr-2">
                                                        <button 
                                                            className="text-muted-foreground hover:text-foreground shrink-0 p-0.5 rounded cursor-pointer"
                                                            onClick={(e) => {
                                                                e.stopPropagation()
                                                                setExpandedId(isExpanded ? null : op.id)
                                                            }}
                                                        >
                                                            {isExpanded ? (
                                                                <ChevronDown className="w-4 h-4 text-foreground" />
                                                            ) : (
                                                                <ChevronRight className="w-4 h-4" />
                                                            )}
                                                        </button>
                                                        
                                                        <span className="font-mono text-[11px] text-muted-foreground shrink-0">
                                                            #{op.id.toString().padStart(3, '0')}
                                                        </span>

                                                        <div className="min-w-0 flex-1">
                                                            <div className="font-semibold text-foreground truncate" title={op.name}>
                                                                {op.name}
                                                            </div>
                                                            {op.description && (
                                                                <div className="text-[11px] text-muted-foreground truncate">
                                                                    {op.description}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {/* Status Badge */}
                                                    <div className="col-span-2">
                                                        <span className={cn(
                                                            "inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium border",
                                                            status.badge
                                                        )}>
                                                            <span className={`w-1.5 h-1.5 rounded-full ${status.dot}`} />
                                                            {status.label}
                                                        </span>
                                                    </div>

                                                    {/* Total CIF Cost */}
                                                    <div className="col-span-2 text-right font-mono font-semibold text-foreground tabular-nums">
                                                        {fmt(totalCost)}
                                                    </div>

                                                    {/* Supplier */}
                                                    <div className="col-span-2 text-right text-muted-foreground truncate pl-2" title={supplier}>
                                                        {supplier}
                                                    </div>

                                                    {/* Quick Action Button */}
                                                    <div className="col-span-1 text-right flex justify-end">
                                                        <Link
                                                            href={`/compras/planejamento?operationId=${op.id}`}
                                                            onClick={(e) => e.stopPropagation()}
                                                            className="p-1 text-muted-foreground hover:text-foreground hover:bg-muted/60 rounded transition-all cursor-pointer"
                                                            title="Abrir detalhes"
                                                        >
                                                            <ArrowUpRight className="w-4 h-4" />
                                                        </Link>
                                                    </div>
                                                </div>

                                                {/* Expanded Detail Panel */}
                                                {isExpanded && (
                                                    <div className="px-6 py-4 bg-muted/10 border-t border-border grid grid-cols-1 md:grid-cols-12 gap-6">
                                                        {/* Left: Financial Breakdown */}
                                                        <div className="md:col-span-5 space-y-2">
                                                            <h4 className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
                                                                Breakdown Financeiro
                                                            </h4>
                                                            <div className="space-y-1.5 text-xs">
                                                                {[
                                                                    { label: 'Valor Produtos (USD)', value: fmtUsd(op.containers?.reduce((a, c) => a + (c.total_products_value || 0), 0) || 0) },
                                                                    { label: 'Câmbio Utilizado', value: `R$ ${(op.exchange_rate || 0).toFixed(2)}` },
                                                                    { label: 'CIF (BRL)', value: fmt(totalCif) },
                                                                    { label: 'Impostos DI', value: fmt(op.containers?.reduce((a, c) => a + (c.total_di_taxes || 0), 0) || 0) },
                                                                    { label: 'Handling/Armazenagem', value: fmt(op.containers?.reduce((a, c) => a + (c.total_handling || 0), 0) || 0) },
                                                                    { label: 'Custo Final', value: fmt(totalCost), highlight: true },
                                                                ].map((row) => (
                                                                    <div key={row.label} className="flex justify-between items-center py-0.5">
                                                                        <span className="text-muted-foreground">{row.label}</span>
                                                                        <span className={cn(
                                                                            "font-mono tabular-nums",
                                                                            row.highlight ? "font-bold text-foreground" : "text-foreground/80"
                                                                        )}>
                                                                            {row.value}
                                                                        </span>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </div>

                                                        {/* Center: Taxes Breakdown */}
                                                        <div className="md:col-span-4 space-y-2">
                                                            <h4 className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
                                                                Impostos Detalhados
                                                            </h4>
                                                            <div className="grid grid-cols-2 gap-2 text-xs">
                                                                {[
                                                                    { label: 'II', value: op.containers?.reduce((a, c) => a + (c.total_ii || 0), 0) || 0 },
                                                                    { label: 'IPI', value: op.containers?.reduce((a, c) => a + (c.total_ipi || 0), 0) || 0 },
                                                                    { label: 'PIS', value: op.containers?.reduce((a, c) => a + (c.total_pis || 0), 0) || 0 },
                                                                    { label: 'COFINS', value: op.containers?.reduce((a, c) => a + (c.total_cofins || 0), 0) || 0 },
                                                                ].map((tax) => (
                                                                    <div key={tax.label} className="flex justify-between items-center p-1.5 rounded bg-card border border-border">
                                                                        <span className="font-mono font-semibold text-muted-foreground text-[10px]">{tax.label}</span>
                                                                        <span className="font-mono font-medium text-foreground text-xs">{fmt(tax.value)}</span>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </div>

                                                        {/* Right: Summary & Action Buttons */}
                                                        <div className="md:col-span-3 flex flex-col justify-between">
                                                            <div>
                                                                <h4 className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
                                                                    Carga & Containers
                                                                </h4>
                                                                <div className="space-y-1.5 text-xs">
                                                                    <div className="flex justify-between">
                                                                        <span className="text-muted-foreground">Containers:</span>
                                                                        <span className="font-mono font-bold text-foreground">{op.containers?.length || 0}</span>
                                                                    </div>
                                                                    <div className="flex justify-between">
                                                                        <span className="text-muted-foreground">SKUs / Volume:</span>
                                                                        <span className="font-mono font-medium text-foreground">{totalItems} SKUs · {totalQty.toLocaleString('pt-BR')} un</span>
                                                                    </div>
                                                                </div>
                                                            </div>

                                                            <div className="flex flex-col gap-2 mt-4">
                                                                <Link
                                                                    href={`/compras/planejamento?operationId=${op.id}`}
                                                                    className="w-full h-8 text-xs font-semibold rounded-lg bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 transition-colors flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer"
                                                                >
                                                                    <span>Abrir Detalhes</span>
                                                                    <ArrowUpRight className="w-3.5 h-3.5" />
                                                                </Link>
                                                                <Button
                                                                    variant="outline"
                                                                    size="sm"
                                                                    onClick={() => setEditingOperation(op)}
                                                                    className="w-full h-8 text-xs font-medium bg-card border-border hover:bg-muted text-foreground flex items-center justify-center gap-1.5 rounded-lg cursor-pointer"
                                                                >
                                                                    <Edit2 className="w-3.5 h-3.5 text-muted-foreground" />
                                                                    <span>Editar Operação</span>
                                                                </Button>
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
