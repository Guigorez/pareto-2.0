"use client"

import { useState, useMemo, Fragment } from "react"
import Link from "next/link"
import { ImportOperation, PurchaseItem } from '@/api/purchase'
import { CreateOperationDialog } from "./CreateOperationDialog"
import { EditOperationDialog } from "./EditOperationDialog"
import { EditDatesDialog } from "./EditDatesDialog"
import { SyncSOPDialog } from "./SyncSOPDialog"
import { MultiOperationGantt } from "./MultiOperationGantt"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import { 
    Search, 
    X, 
    Plus, 
    DollarSign, 
    Receipt, 
    Box, 
    ChevronDown, 
    ChevronRight, 
    ChevronLeft,
    ChevronsUpDown,
    ArrowUp,
    ArrowDown,
    ArrowUpRight, 
    Calendar,
    Factory,
    ClipboardList,
    Handshake,
    Navigation,
    Landmark,
    CheckCircle2,
    CalendarDays,
    Sparkles,
    Check,
    Filter,
    Clock,
    Ship,
    type LucideIcon
} from "lucide-react"
import { cn } from "@/lib/utils"

const STATUS_CONFIG: Record<string, { label: string; badge: string; dot: string; icon: LucideIcon }> = {
    planning: { 
        label: 'Planejamento', 
        badge: 'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
        dot: 'bg-zinc-400',
        icon: ClipboardList
    },
    pending: { 
        label: 'Pendente', 
        badge: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
        dot: 'bg-slate-400',
        icon: Clock
    },
    negociacao: { 
        label: 'Negociação', 
        badge: 'bg-amber-500/10 text-amber-600 border-amber-500/20 dark:text-amber-400',
        dot: 'bg-amber-500',
        icon: Handshake
    },
    fabricacao: { 
        label: 'Fabricação', 
        badge: 'bg-orange-500/10 text-orange-600 border-orange-500/20 dark:text-orange-400',
        dot: 'bg-orange-500',
        icon: Factory
    },
    estufagem: { 
        label: 'Estufagem', 
        badge: 'bg-amber-600/10 text-amber-700 border-amber-600/20 dark:text-amber-400',
        dot: 'bg-amber-600',
        icon: Box
    },
    embarcado: { 
        label: 'Embarcado', 
        badge: 'bg-sky-500/10 text-sky-600 border-sky-500/20 dark:text-sky-400',
        dot: 'bg-sky-500',
        icon: Ship
    },
    transporte: { 
        label: 'Transporte', 
        badge: 'bg-blue-500/10 text-blue-600 border-blue-500/20 dark:text-blue-400',
        dot: 'bg-blue-500',
        icon: Navigation
    },
    aduana: { 
        label: 'Aduana', 
        badge: 'bg-rose-500/10 text-rose-600 border-rose-500/20 dark:text-rose-400',
        dot: 'bg-rose-500',
        icon: Landmark
    },
    entregue: { 
        label: 'Entregue', 
        badge: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:text-emerald-400',
        dot: 'bg-emerald-500',
        icon: CheckCircle2
    }
}

type SortField = 'name' | 'status' | 'route' | 'cbm' | 'etd' | 'eta' | 'progress' | 'cif'

interface PurchasesExplorerProps {
    operations: ImportOperation[]
    onRefresh: () => void
    companySlug?: string
    isLoading?: boolean
}

export function PurchasesExplorer({ operations, onRefresh, companySlug, isLoading }: PurchasesExplorerProps) {
    const [searchTerm, setSearchTerm] = useState('')
    const [statusFilter, setStatusFilter] = useState<string>('all')
    const [selectedYear, setSelectedYear] = useState<string>('all')
    const [expandedId, setExpandedId] = useState<number | null>(null)
    
    // Interactive column sorting state
    const [sortField, setSortField] = useState<SortField>('eta')
    const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc')

    // Pagination state (matching AdsTableAstryx)
    const [currentPage, setCurrentPage] = useState(1)
    const [pageSize, setPageSize] = useState(10)
    const [isPageSizeDropdownOpen, setIsPageSizeDropdownOpen] = useState(false)

    // Modal states
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
    const [isEditModalOpen, setIsEditModalOpen] = useState(false)
    const [isEditDatesModalOpen, setIsEditDatesModalOpen] = useState(false)
    const [isSyncSOPModalOpen, setIsSyncSOPModalOpen] = useState(false)
    const [selectedOperation, setSelectedOperation] = useState<ImportOperation | null>(null)

    // Sequential tag map (#001, #002, #003...) with fallback to custom invoice_number
    const opSeqMap = useMemo(() => {
        const sorted = [...operations].sort((a, b) => {
            const dateA = a.created_at ? new Date(a.created_at).getTime() : a.id;
            const dateB = b.created_at ? new Date(b.created_at).getTime() : b.id;
            return dateA - dateB || a.id - b.id;
        });
        const map = new Map<number, string>();
        sorted.forEach((op, idx) => {
            const seqTag = `#${(idx + 1).toString().padStart(3, '0')}`;
            const tag = op.invoice_number?.trim() ? op.invoice_number.trim() : seqTag;
            map.set(op.id, tag);
        });
        return map;
    }, [operations])

    // Compute derived calculations per operation for sorting and filtering
    const opCalculations = useMemo(() => {
        const map = new Map<number, {
            cif: number
            fob: number
            di: number
            handling: number
            cbm: number
            qty: number
            gw: number
            items: PurchaseItem[]
            stageIndex: number
            containerCount: number
            etd: number
            eta: number
            fab: number
            statusKey: string
            supplier: string
            route: string
            tag: string
            year: string
        }>()

        const statusOrder = ['planning', 'pending', 'negociacao', 'fabricacao', 'estufagem', 'embarcado', 'transporte', 'aduana', 'entregue']

        operations.forEach(op => {
            let cif = 0
            let fob = 0
            let di = 0
            let handling = 0
            let cbm = 0
            let qty = 0
            let gw = 0
            const items: PurchaseItem[] = []
            let supplier = op.containers?.[0]?.supplier || 'Runchen'

            op.containers?.forEach(c => {
                cif += c.final_total_cost || c.total_cif || 0
                fob += c.total_products_value || 0
                di += c.total_di_taxes || 0
                handling += c.total_handling || 0
                if (c.supplier) supplier = c.supplier
                c.items?.forEach(i => {
                    qty += i.quantity || 0
                    cbm += i.total_cbm || 0
                    gw += i.total_gross_weight || 0
                    items.push(i)
                })
            })

            const statusKey = op.status?.toLowerCase() || 'planning'
            const stageIndex = statusOrder.indexOf(statusKey) + 1

            // Dynamic Container Count based on total volume (40HQ holds max 68 m³, 20Dry holds max 33 m³)
            const maxCap = (op.container_type === '20_dry' ? 33 : (op.container_type === '40_dry' ? 58 : 68))
            const containerCount = cbm > 0 ? Math.max(op.containers?.length || 1, Math.ceil(cbm / maxCap)) : Math.max(1, op.containers?.length || 1)

            const etd = op.date_embarcado ? new Date(op.date_embarcado).getTime() : 0
            const eta = op.date_aduana ? new Date(op.date_aduana).getTime() : 0
            const fab = op.date_fabricacao ? new Date(op.date_fabricacao).getTime() : (op.created_at ? new Date(op.created_at).getTime() : 0)

            const route = `${op.dispatch_port || 'Ningbo'} ${op.dispatch_destination || 'Itajaí'}`
            const tag = opSeqMap.get(op.id) || (op.invoice_number?.trim() || `#${op.id.toString().padStart(3, '0')}`)

            // Determine year from dates
            const refDate = op.date_aduana || op.date_embarcado || op.date_fabricacao || op.created_at
            const year = refDate ? new Date(refDate).getFullYear().toString() : '2026'

            map.set(op.id, {
                cif,
                fob,
                di,
                handling,
                cbm,
                qty,
                gw,
                items,
                stageIndex,
                containerCount,
                etd,
                eta,
                fab,
                statusKey,
                supplier,
                route,
                tag,
                year
            })
        })

        return map
    }, [operations, opSeqMap])

    // Global aggregations for KPI Cards
    const agg = useMemo(() => {
        let totalCif = 0
        let totalFob = 0
        let totalDiTaxes = 0
        let totalContainers = 0
        let totalQty = 0
        let totalCbm = 0
        let activeOps = 0

        operations.forEach(op => {
            const calc = opCalculations.get(op.id)
            const statusKey = op.status?.toLowerCase() || 'planning'
            if (statusKey !== 'entregue') activeOps++

            totalContainers += calc?.containerCount || 1
            totalCif += calc?.cif || 0
            totalFob += calc?.fob || 0
            totalDiTaxes += calc?.di || 0
            totalQty += calc?.qty || 0
            totalCbm += calc?.cbm || 0
        })

        return {
            cif: totalCif,
            fob: totalFob,
            diTaxes: totalDiTaxes,
            containers: totalContainers,
            qty: totalQty,
            totalCbm,
            activeOps
        }
    }, [operations, opCalculations])

    // Filter operations by search, status, and year
    const filtered = useMemo(() => {
        return operations.filter(op => {
            const calc = opCalculations.get(op.id)
            if (!calc) return true

            // Status filter
            if (statusFilter !== 'all' && calc.statusKey !== statusFilter.toLowerCase()) {
                return false
            }

            // Year filter
            if (selectedYear !== 'all' && calc.year !== selectedYear) {
                return false
            }

            // Search filter
            if (searchTerm.trim()) {
                const q = searchTerm.toLowerCase().trim()
                const matchName = op.name?.toLowerCase().includes(q)
                const matchTag = calc.tag.toLowerCase().includes(q)
                const matchSupplier = calc.supplier.toLowerCase().includes(q)
                const matchRoute = calc.route.toLowerCase().includes(q)
                const matchStatus = STATUS_CONFIG[calc.statusKey]?.label?.toLowerCase().includes(q)
                const matchItem = calc.items.some(i => 
                    i.product_name?.toLowerCase().includes(q) || 
                    i.product_sku?.toLowerCase().includes(q)
                )

                if (!matchName && !matchTag && !matchSupplier && !matchRoute && !matchStatus && !matchItem) {
                    return false
                }
            }

            return true
        })
    }, [operations, opCalculations, statusFilter, selectedYear, searchTerm])

    // Sort operations according to sortField and sortDirection
    const sorted = useMemo(() => {
        return [...filtered].sort((a, b) => {
            const calcA = opCalculations.get(a.id)
            const calcB = opCalculations.get(b.id)
            if (!calcA || !calcB) return 0

            let valA: string | number = 0
            let valB: string | number = 0

            switch (sortField) {
                case 'name':
                    valA = `${calcA.tag} ${a.name}`.toLowerCase()
                    valB = `${calcB.tag} ${b.name}`.toLowerCase()
                    return sortDirection === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA)
                case 'status':
                    valA = calcA.stageIndex
                    valB = calcB.stageIndex
                    break
                case 'route':
                    valA = calcA.route.toLowerCase()
                    valB = calcB.route.toLowerCase()
                    return sortDirection === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA)
                case 'cbm':
                    valA = calcA.cbm
                    valB = calcB.cbm
                    break
                case 'etd':
                    valA = calcA.etd
                    valB = calcB.etd
                    break
                case 'eta':
                    valA = calcA.eta
                    valB = calcB.eta
                    break
                case 'progress':
                    valA = calcA.stageIndex
                    valB = calcB.stageIndex
                    break
                case 'cif':
                    valA = calcA.cif
                    valB = calcB.cif
                    break
                default:
                    return 0
            }

            return sortDirection === 'asc' ? Number(valA || 0) - Number(valB || 0) : Number(valB || 0) - Number(valA || 0)
        })
    }, [filtered, opCalculations, sortField, sortDirection])

    // Pagination calculations
    const totalItems = sorted.length
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
    const startIndex = (currentPage - 1) * pageSize
    const paginatedRows = useMemo(() => {
        return sorted.slice(startIndex, startIndex + pageSize)
    }, [sorted, startIndex, pageSize])

    const handleSort = (field: SortField) => {
        if (sortField === field) {
            setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc')
        } else {
            setSortField(field)
            setSortDirection('asc')
        }
    }

    const handleEditDates = (op: ImportOperation, e?: React.MouseEvent) => {
        if (e) e.stopPropagation()
        setSelectedOperation(op)
        setIsEditDatesModalOpen(true)
    }

    const handleEditDetails = (op: ImportOperation, e?: React.MouseEvent) => {
        if (e) e.stopPropagation()
        setSelectedOperation(op)
        setIsEditModalOpen(true)
    }

    // Available years list
    const availableYears = useMemo(() => {
        const years = new Set<string>()
        operations.forEach(op => {
            const calc = opCalculations.get(op.id)
            if (calc?.year) years.add(calc.year)
        })
        years.add('2026')
        return Array.from(years).sort().reverse()
    }, [operations, opCalculations])

    return (
        <div className="w-full min-h-dvh bg-white text-foreground pb-[calc(4rem+env(safe-area-inset-bottom))] font-sans">
            <div className="max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-8 pt-4 sm:pt-6 space-y-4 sm:space-y-6 bg-white">

                {/* ── 1. Top Header Bar (Padrão Pareto 2.0) ── */}
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-border pb-5 bg-white">
                    <div>
                        <div className="flex items-center gap-2.5">
                            <h1 className="text-lg font-bold tracking-tight text-foreground font-display sm:text-xl">
                                Gestão de Compras & Importação
                            </h1>
                            <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 font-mono">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                {agg.activeOps} {agg.activeOps === 1 ? 'Operação Ativa' : 'Operações Ativas'}
                            </span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            Acompanhamento de pedidos, containers, custos CIF/FOB, impostos e pipeline de importação
                        </p>
                    </div>
                </div>

                {/* ── 2. Top KPI Cards Grid (Macro Stats) ── */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
                    
                    {/* Card 1: Total CIF */}
                    <div className="flex flex-col justify-between bg-white border border-border rounded-lg overflow-hidden shadow-2xs">
                        <div className="px-4 py-2.5 bg-slate-50/60 border-b border-border flex items-center justify-between shrink-0">
                            <span className="text-xs font-medium text-muted-foreground">Total em Importação (CIF)</span>
                            <DollarSign className="w-3.5 h-3.5 text-muted-foreground/60" />
                        </div>
                        <div className="p-3 flex-1 flex flex-col justify-between bg-white sm:p-4">
                            <div className="break-words text-xl font-bold tracking-tight text-foreground font-display tabular-nums sm:text-2xl">
                                R$ {agg.cif.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                                Custo Final Projetado
                            </p>
                        </div>
                    </div>

                    {/* Card 2: FOB USD */}
                    <div className="flex flex-col justify-between bg-white border border-border rounded-lg overflow-hidden shadow-2xs">
                        <div className="px-4 py-2.5 bg-slate-50/60 border-b border-border flex items-center justify-between shrink-0">
                            <span className="text-xs font-medium text-muted-foreground">FOB Produtos (USD)</span>
                            <Ship className="w-3.5 h-3.5 text-muted-foreground/60" />
                        </div>
                        <div className="p-3 flex-1 flex flex-col justify-between bg-white sm:p-4">
                            <div className="break-words text-xl font-bold tracking-tight text-foreground font-display tabular-nums sm:text-2xl">
                                $ {agg.fob.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                                Câmbio Médio: R$ 5,40
                            </p>
                        </div>
                    </div>

                    {/* Card 3: Impostos DI */}
                    <div className="flex flex-col justify-between bg-white border border-border rounded-lg overflow-hidden shadow-2xs">
                        <div className="px-4 py-2.5 bg-slate-50/60 border-b border-border flex items-center justify-between shrink-0">
                            <span className="text-xs font-medium text-muted-foreground">Impostos DI Estimados</span>
                            <Receipt className="w-3.5 h-3.5 text-muted-foreground/60" />
                        </div>
                        <div className="p-3 flex-1 flex flex-col justify-between bg-white sm:p-4">
                            <div className="break-words text-xl font-bold tracking-tight text-foreground font-display tabular-nums sm:text-2xl">
                                R$ {agg.diTaxes.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                                {agg.cif > 0 ? ((agg.diTaxes / agg.cif) * 100).toFixed(1) : '0.0'}% do Custo CIF
                            </p>
                        </div>
                    </div>

                    {/* Card 4: Contêineres & Carga */}
                    <div className="flex flex-col justify-between bg-white border border-border rounded-lg overflow-hidden shadow-2xs">
                        <div className="px-4 py-2.5 bg-slate-50/60 border-b border-border flex items-center justify-between shrink-0">
                            <span className="text-xs font-medium text-muted-foreground">Carga & Ocupação</span>
                            <Box className="w-3.5 h-3.5 text-muted-foreground/60" />
                        </div>
                        <div className="p-3 flex-1 flex flex-col justify-between bg-white sm:p-4">
                            <div className="break-words text-xl font-bold tracking-tight text-foreground font-display tabular-nums sm:text-2xl">
                                {agg.containers} {agg.containers === 1 ? 'Contêiner' : 'Contêineres'}
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                                {agg.qty.toLocaleString('pt-BR')} un · {agg.totalCbm > 0 ? `${agg.totalCbm.toFixed(1)} m³` : 'A definir'}
                            </p>
                        </div>
                    </div>

                </div>

                {/* ── 3. Top Visual Cronograma / Gantt Timeline (Macro View) ── */}
                <div className="w-full">
                    <MultiOperationGantt
                        operations={operations}
                        selectedId={expandedId}
                        onSelectOperation={(op) => {
                            setExpandedId(expandedId === op.id ? null : op.id)
                        }}
                        onAddOperation={() => setIsCreateModalOpen(true)}
                    />
                </div>

                {/* ── 4. Main Executive Operations Table (Matching AdsTableAstryx Design) ── */}
                <div className="bg-white border border-border rounded-lg overflow-hidden shadow-2xs">
                    
                    {/* Top Table Toolbar Bar (Exact AdsTableAstryx Toolbar) */}
                    <div className="flex flex-col gap-3 border-b border-border bg-white px-3 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3.5 sm:px-5 sm:py-4">
                        
                        {/* Left: Search input, Year Dropdown & Status Filter */}
                        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:gap-3">
                            <div className="relative w-full sm:w-80">
                                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                                <Input
                                    placeholder="Filtrar operações, SKUs ou portos..."
                                    value={searchTerm}
                                    onChange={(e) => {
                                        setSearchTerm(e.target.value)
                                        setCurrentPage(1)
                                    }}
                                    className="h-11 pl-8.5 pr-7 text-sm bg-white border border-border rounded-lg placeholder:text-muted-foreground text-foreground shadow-none w-full sm:h-8 sm:text-xs"
                                />
                                {searchTerm && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSearchTerm('')
                                            setCurrentPage(1)
                                        }}
                                        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                                    >
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                )}
                            </div>

                            {/* Year Filter Dropdown */}
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        variant="outline"
                                        size="touch"
                                        className="h-11 gap-1.5 px-3 text-xs font-semibold bg-white border border-border shadow-2xs text-foreground hover:bg-muted/40 rounded-lg cursor-pointer sm:h-8"
                                    >
                                        <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                                        <span>{selectedYear === 'all' ? 'Todos os Anos' : selectedYear}</span>
                                        <ChevronDown className="w-3.5 h-3.5 text-muted-foreground ml-0.5" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="start" className="w-36 bg-popover text-popover-foreground border border-border shadow-md">
                                    <DropdownMenuItem 
                                        onClick={() => { setSelectedYear('all'); setCurrentPage(1); }}
                                        className="flex items-center justify-between cursor-pointer text-xs"
                                    >
                                        <span>Todos os Anos</span>
                                        {selectedYear === 'all' && <Check className="w-3.5 h-3.5 ml-auto" />}
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    {availableYears.map(yr => (
                                        <DropdownMenuItem 
                                            key={yr} 
                                            onClick={() => { setSelectedYear(yr); setCurrentPage(1); }}
                                            className="flex items-center justify-between cursor-pointer text-xs"
                                        >
                                            <span>{yr}</span>
                                            {selectedYear === yr && <Check className="w-3.5 h-3.5 ml-auto" />}
                                        </DropdownMenuItem>
                                    ))}
                                </DropdownMenuContent>
                            </DropdownMenu>

                            {/* Status Filter Dropdown */}
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        variant="outline"
                                        size="touch"
                                        className="h-11 gap-1.5 px-3 text-xs font-semibold bg-white border border-border shadow-2xs text-foreground hover:bg-muted/40 rounded-lg cursor-pointer sm:h-8"
                                    >
                                        <Filter className="w-3.5 h-3.5 text-muted-foreground" />
                                        <span>{statusFilter === 'all' ? 'Todos os Status' : STATUS_CONFIG[statusFilter]?.label || statusFilter}</span>
                                        <ChevronDown className="w-3.5 h-3.5 text-muted-foreground ml-0.5" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="start" className="w-48 bg-popover text-popover-foreground border border-border shadow-md">
                                    <DropdownMenuItem 
                                        onClick={() => { setStatusFilter('all'); setCurrentPage(1); }}
                                        className="flex items-center justify-between cursor-pointer text-xs"
                                    >
                                        <span>Todos os Status</span>
                                        {statusFilter === 'all' && <Check className="w-3.5 h-3.5 ml-auto" />}
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    {Object.entries(STATUS_CONFIG).map(([key, cfg]) => (
                                        <DropdownMenuItem 
                                            key={key} 
                                            onClick={() => { setStatusFilter(key); setCurrentPage(1); }}
                                            className="flex items-center justify-between cursor-pointer text-xs"
                                        >
                                            <div className="flex items-center gap-2">
                                                <span className={`w-2 h-2 rounded-full ${cfg.dot}`} />
                                                <span>{cfg.label}</span>
                                            </div>
                                            {statusFilter === key && <Check className="w-3.5 h-3.5 ml-auto" />}
                                        </DropdownMenuItem>
                                    ))}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>

                        {/* Right: Action Buttons */}
                        <div className="flex w-full items-center gap-2 sm:w-auto">
                            <Button
                                size="touch"
                                variant="outline"
                                onClick={() => setIsSyncSOPModalOpen(true)}
                                className="h-11 flex-1 gap-1.5 px-3 text-xs font-semibold bg-purple-50/80 hover:bg-purple-100/90 text-purple-700 border border-purple-200/80 shadow-2xs rounded-lg cursor-pointer dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800 sm:h-8 sm:flex-none"
                            >
                                <Sparkles className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                                <span>Sincronizar S&OP</span>
                            </Button>

                            <Button
                                size="touch"
                                onClick={() => setIsCreateModalOpen(true)}
                                className="h-11 flex-1 gap-1.5 px-3 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 rounded-lg shadow-2xs cursor-pointer sm:h-8 sm:flex-none"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Nova Operação</span>
                            </Button>
                        </div>

                    </div>

                    {/* Main Table with Interactive Sorting Headers */}
                    <div className="w-full overflow-x-auto bg-white">
                        <table className="min-w-[980px] w-full text-left border-collapse text-xs font-sans">
                            <thead>
                                <tr className="border-b border-border text-slate-600 dark:text-slate-400 font-medium bg-slate-50/60">
                                    
                                    {/* Operação / Contêiner */}
                                    <th 
                                        onClick={() => handleSort('name')}
                                        className="px-4 py-3.5 select-none text-left cursor-pointer hover:bg-slate-100/70 transition-colors group"
                                    >
                                        <div className="flex items-center gap-1.5">
                                            <span className={cn(sortField === 'name' && "font-bold text-foreground")}>Operação / Contêiner</span>
                                            {sortField === 'name' ? (
                                                sortDirection === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-foreground stroke-[2.5]" /> : <ArrowDown className="w-3.5 h-3.5 text-foreground stroke-[2.5]" />
                                            ) : (
                                                <ChevronsUpDown className="w-3 h-3 text-slate-400 group-hover:text-slate-600" />
                                            )}
                                        </div>
                                    </th>

                                    {/* Status */}
                                    <th 
                                        onClick={() => handleSort('status')}
                                        className="px-4 py-3.5 select-none text-center cursor-pointer hover:bg-slate-100/70 transition-colors group"
                                    >
                                        <div className="flex items-center justify-center gap-1.5">
                                            <span className={cn(sortField === 'status' && "font-bold text-foreground")}>Status</span>
                                            {sortField === 'status' ? (
                                                sortDirection === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-foreground stroke-[2.5]" /> : <ArrowDown className="w-3.5 h-3.5 text-foreground stroke-[2.5]" />
                                            ) : (
                                                <ChevronsUpDown className="w-3 h-3 text-slate-400 group-hover:text-slate-600" />
                                            )}
                                        </div>
                                    </th>

                                    {/* Rota Logística */}
                                    <th 
                                        onClick={() => handleSort('route')}
                                        className="px-4 py-3.5 select-none text-left cursor-pointer hover:bg-slate-100/70 transition-colors group"
                                    >
                                        <div className="flex items-center gap-1.5">
                                            <span className={cn(sortField === 'route' && "font-bold text-foreground")}>Rota Logística</span>
                                            {sortField === 'route' ? (
                                                sortDirection === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-foreground stroke-[2.5]" /> : <ArrowDown className="w-3.5 h-3.5 text-foreground stroke-[2.5]" />
                                            ) : (
                                                <ChevronsUpDown className="w-3 h-3 text-slate-400 group-hover:text-slate-600" />
                                            )}
                                        </div>
                                    </th>

                                    {/* Contêiner / CBM */}
                                    <th 
                                        onClick={() => handleSort('cbm')}
                                        className="px-4 py-3.5 select-none text-left cursor-pointer hover:bg-slate-100/70 transition-colors group"
                                    >
                                        <div className="flex items-center gap-1.5">
                                            <span className={cn(sortField === 'cbm' && "font-bold text-foreground")}>Contêiner / CBM</span>
                                            {sortField === 'cbm' ? (
                                                sortDirection === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-foreground stroke-[2.5]" /> : <ArrowDown className="w-3.5 h-3.5 text-foreground stroke-[2.5]" />
                                            ) : (
                                                <ChevronsUpDown className="w-3 h-3 text-slate-400 group-hover:text-slate-600" />
                                            )}
                                        </div>
                                    </th>

                                    {/* ETD (Saída) */}
                                    <th 
                                        onClick={() => handleSort('etd')}
                                        className="px-4 py-3.5 select-none text-center cursor-pointer hover:bg-slate-100/70 transition-colors group"
                                    >
                                        <div className="flex items-center justify-center gap-1.5">
                                            <span className={cn(sortField === 'etd' && "font-bold text-foreground")}>ETD (Saída)</span>
                                            {sortField === 'etd' ? (
                                                sortDirection === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-foreground stroke-[2.5]" /> : <ArrowDown className="w-3.5 h-3.5 text-foreground stroke-[2.5]" />
                                            ) : (
                                                <ChevronsUpDown className="w-3 h-3 text-slate-400 group-hover:text-slate-600" />
                                            )}
                                        </div>
                                    </th>

                                    {/* ETA (Entrega) */}
                                    <th 
                                        onClick={() => handleSort('eta')}
                                        className="px-4 py-3.5 select-none text-center cursor-pointer hover:bg-slate-100/70 transition-colors group"
                                    >
                                        <div className="flex items-center justify-center gap-1.5">
                                            <span className={cn(sortField === 'eta' && "font-bold text-foreground")}>ETA (Entrega)</span>
                                            {sortField === 'eta' ? (
                                                sortDirection === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-foreground stroke-[2.5]" /> : <ArrowDown className="w-3.5 h-3.5 text-foreground stroke-[2.5]" />
                                            ) : (
                                                <ChevronsUpDown className="w-3 h-3 text-slate-400 group-hover:text-slate-600" />
                                            )}
                                        </div>
                                    </th>

                                    {/* Progresso */}
                                    <th 
                                        onClick={() => handleSort('progress')}
                                        className="px-4 py-3.5 select-none text-center cursor-pointer hover:bg-slate-100/70 transition-colors group"
                                    >
                                        <div className="flex items-center justify-center gap-1.5">
                                            <span className={cn(sortField === 'progress' && "font-bold text-foreground")}>Progresso</span>
                                            {sortField === 'progress' ? (
                                                sortDirection === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-foreground stroke-[2.5]" /> : <ArrowDown className="w-3.5 h-3.5 text-foreground stroke-[2.5]" />
                                            ) : (
                                                <ChevronsUpDown className="w-3 h-3 text-slate-400 group-hover:text-slate-600" />
                                            )}
                                        </div>
                                    </th>

                                    {/* Custo CIF Final */}
                                    <th 
                                        onClick={() => handleSort('cif')}
                                        className="px-4 py-3.5 select-none text-right cursor-pointer hover:bg-slate-100/70 transition-colors group"
                                    >
                                        <div className="flex items-center justify-end gap-1.5">
                                            <span className={cn(sortField === 'cif' && "font-bold text-foreground")}>Custo CIF Final</span>
                                            {sortField === 'cif' ? (
                                                sortDirection === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-foreground stroke-[2.5]" /> : <ArrowDown className="w-3.5 h-3.5 text-foreground stroke-[2.5]" />
                                            ) : (
                                                <ChevronsUpDown className="w-3 h-3 text-slate-400 group-hover:text-slate-600" />
                                            )}
                                        </div>
                                    </th>

                                    {/* Ações */}
                                    <th className="px-4 py-3.5 w-20 text-center select-none">
                                        <span>Ações</span>
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border/60">
                                {paginatedRows.length === 0 ? (
                                    <tr>
                                        <td colSpan={9} className="px-4 py-12 text-center text-muted-foreground">
                                            Nenhuma operação encontrada com os filtros selecionados.
                                        </td>
                                    </tr>
                                ) : (
                                    paginatedRows.map(op => {
                                        const isExpanded = expandedId === op.id
                                        const calc = opCalculations.get(op.id)
                                        const statusKey = calc?.statusKey || 'planning'
                                        const statusCfg = STATUS_CONFIG[statusKey] || STATUS_CONFIG.planning
                                        const opTag = calc?.tag || `#${op.id.toString().padStart(3, '0')}`

                                        const opTotalCif = calc?.cif || 0
                                        const opTotalFob = calc?.fob || 0
                                        const opTotalDi = calc?.di || 0
                                        const opTotalHandling = calc?.handling || 0
                                        const opTotalCbm = calc?.cbm || 0
                                        const opTotalQty = calc?.qty || 0
                                        const opTotalGw = calc?.gw || 0
                                        const supplier = calc?.supplier || 'Runchen'
                                        const allItems = calc?.items || []

                                        const etdDate = op.date_embarcado ? new Date(op.date_embarcado).toLocaleDateString('pt-BR') : 'A definir'
                                        const etaDate = op.date_aduana ? new Date(op.date_aduana).toLocaleDateString('pt-BR') : 'A definir'
                                        const fabDate = op.date_fabricacao ? new Date(op.date_fabricacao).toLocaleDateString('pt-BR') : 'A definir'
                                        const estufDate = op.date_estufagem ? new Date(op.date_estufagem).toLocaleDateString('pt-BR') : 'A definir'
                                        const entregueDate = op.date_entregue ? new Date(op.date_entregue).toLocaleDateString('pt-BR') : 'A definir'

                                        return (
                                            <Fragment key={op.id}>
                                                <tr 
                                                    onClick={() => setExpandedId(isExpanded ? null : op.id)}
                                                    className={cn(
                                                        "transition-colors hover:bg-slate-50/70 dark:hover:bg-muted/30 cursor-pointer group",
                                                        isExpanded && "bg-slate-50/60 dark:bg-muted/20 border-b-0"
                                                    )}
                                                >
                                                    {/* Operação / Contêiner */}
                                                    <td className="px-4 py-3.5">
                                                        <div className="flex items-center gap-3">
                                                            <button
                                                                type="button"
                                                                className="bg-transparent border-none cursor-pointer flex items-center p-0 text-slate-400 hover:text-slate-900 dark:hover:text-white"
                                                            >
                                                                {isExpanded ? (
                                                                    <ChevronDown className="w-3.5 h-3.5" />
                                                                ) : (
                                                                    <ChevronRight className="w-3.5 h-3.5" />
                                                                )}
                                                            </button>

                                                            {/* Name & Subtitle */}
                                                            <div className="min-w-0 max-w-[280px] sm:max-w-[400px]">
                                                                <div className="flex items-center gap-1.5">
                                                                    <span className="font-mono text-[10px] font-bold px-1.5 py-0.2 rounded bg-muted text-foreground border border-border">
                                                                        {opTag}
                                                                    </span>
                                                                    <span className="text-xs md:text-sm font-semibold text-slate-900 dark:text-white truncate block">
                                                                        {op.name}
                                                                    </span>
                                                                </div>
                                                                {op.description && (
                                                                    <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                                                                        {op.description}
                                                                    </p>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </td>

                                                    {/* Status Badge */}
                                                    <td className="px-4 py-3.5 text-center whitespace-nowrap">
                                                        <span className={cn(
                                                            "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border shadow-2xs",
                                                            statusCfg.badge
                                                        )}>
                                                            <span className={`w-1.5 h-1.5 rounded-full ${statusCfg.dot}`} />
                                                            {statusCfg.label}
                                                        </span>
                                                    </td>

                                                    {/* Rota Logística */}
                                                    <td className="px-4 py-3.5 text-muted-foreground font-mono text-[11px] whitespace-nowrap text-left">
                                                        <span>{op.dispatch_port || 'Ningbo'}</span>
                                                        <span className="mx-1 text-muted-foreground/50">➔</span>
                                                        <span>{op.dispatch_destination || 'Itajaí / Navegantes'}</span>
                                                    </td>

                                                    {/* Contêiner / CBM */}
                                                    <td className="px-4 py-3.5 text-foreground whitespace-nowrap text-left">
                                                        <div className="font-medium text-xs font-mono text-slate-900 dark:text-white">
                                                            {calc?.containerCount || 1}x {op.container_type === '40_hc' ? '40HQ' : (op.container_type || '40HQ')}
                                                        </div>
                                                        <div className="text-[11px] text-muted-foreground font-mono">
                                                            {opTotalCbm > 0 ? `${opTotalCbm.toFixed(1)} m³` : '—'} · {opTotalQty} un
                                                        </div>
                                                    </td>

                                                    {/* ETD */}
                                                    <td className="px-4 py-3.5 font-mono text-[11px] text-muted-foreground whitespace-nowrap text-center">
                                                        {etdDate}
                                                    </td>

                                                    {/* ETA */}
                                                    <td className="px-4 py-3.5 font-mono text-[11px] text-foreground font-semibold whitespace-nowrap text-center">
                                                        {etaDate}
                                                    </td>

                                                    {/* Progresso */}
                                                    <td className="px-4 py-3.5 whitespace-nowrap text-center">
                                                        <div className="flex items-center justify-center gap-2">
                                                            <div className="w-16 h-1.5 rounded-full bg-muted overflow-hidden">
                                                                <div 
                                                                    className="h-full bg-primary rounded-full transition-all"
                                                                    style={{ 
                                                                        width: `${Math.min(100, Math.max(10, ((calc?.stageIndex || 1) / 8) * 100))}%` 
                                                                    }}
                                                                />
                                                            </div>
                                                            <span className="text-[10px] font-mono text-muted-foreground">
                                                                {calc?.stageIndex || 1}/8
                                                            </span>
                                                        </div>
                                                    </td>

                                                    {/* Custo CIF Final */}
                                                    <td className="px-4 py-3.5 text-right font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap tabular-nums text-xs">
                                                        <span className="text-slate-400 font-normal mr-1">R$</span>
                                                        {opTotalCif.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                    </td>

                                                    {/* Ações */}
                                                    <td className="px-4 py-3.5 text-center whitespace-nowrap">
                                                        <div className="flex items-center justify-center gap-1" onClick={(e) => e.stopPropagation()}>
                                                            <button
                                                                type="button"
                                                                onClick={(e) => handleEditDates(op, e)}
                                                                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                                                                title="Ajustar Datas e Prazos"
                                                            >
                                                                <CalendarDays className="w-3.5 h-3.5" />
                                                            </button>
                                                            <Link
                                                                href={`/compras/planejamento?operationId=${op.id}`}
                                                                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer inline-flex items-center justify-center"
                                                                title="Abrir Detalhes da Operação"
                                                            >
                                                                <ArrowUpRight className="w-3.5 h-3.5" />
                                                            </Link>
                                                        </div>
                                                    </td>
                                                </tr>

                                                {/* ── Expanded Operation Summary Drawer ── */}
                                                {isExpanded && (
                                                    <tr>
                                                        <td colSpan={9} className="p-0 border-b border-border bg-muted/10">
                                                            <div className="p-5 space-y-4">
                                                                
                                                                {/* Key Metrics Cards Grid */}
                                                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                                                    
                                                                    {/* Card A: Financeiro */}
                                                                    <div className="bg-card border border-border rounded-lg p-3.5 space-y-2 shadow-2xs">
                                                                        <div className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5 border-b border-border/40 pb-1.5">
                                                                            <DollarSign className="w-3.5 h-3.5 text-muted-foreground" />
                                                                            <span>Composição de Custos</span>
                                                                        </div>
                                                                        <div className="space-y-1.5 text-xs font-mono">
                                                                            <div className="flex justify-between">
                                                                                <span className="text-muted-foreground">FOB Produtos:</span>
                                                                                <span className="font-semibold text-foreground">$ {opTotalFob.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD</span>
                                                                            </div>
                                                                            <div className="flex justify-between">
                                                                                <span className="text-muted-foreground">Custo CIF Projetado:</span>
                                                                                <span className="text-foreground">R$ {opTotalCif.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                                                            </div>
                                                                            <div className="flex justify-between">
                                                                                <span className="text-muted-foreground">Impostos DI Estimados:</span>
                                                                                <span className="text-foreground">R$ {opTotalDi.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                                                            </div>
                                                                            <div className="flex justify-between">
                                                                                <span className="text-muted-foreground">Taxas Locais & Handling:</span>
                                                                                <span className="text-foreground">R$ {opTotalHandling.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                                                            </div>
                                                                        </div>
                                                                    </div>

                                                                    {/* Card B: Carga & Cubagem */}
                                                                    <div className="bg-card border border-border rounded-lg p-3.5 space-y-2 shadow-2xs">
                                                                        <div className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5 border-b border-border/40 pb-1.5">
                                                                            <Box className="w-3.5 h-3.5 text-muted-foreground" />
                                                                            <span>Carga & Cubagem</span>
                                                                        </div>
                                                                        <div className="space-y-1.5 text-xs font-mono">
                                                                            <div className="flex justify-between">
                                                                                <span className="text-muted-foreground">Contêineres:</span>
                                                                                <span className="font-semibold text-foreground">{calc?.containerCount || 1}x {op.container_type === '40_hc' ? '40HQ' : (op.container_type || '40HQ')}</span>
                                                                            </div>
                                                                            <div className="flex justify-between">
                                                                                <span className="text-muted-foreground">Total de Peças:</span>
                                                                                <span className="font-semibold text-foreground">{opTotalQty.toLocaleString('pt-BR')} unidades</span>
                                                                            </div>
                                                                            <div className="flex justify-between">
                                                                                <span className="text-muted-foreground">Volume Total (CBM):</span>
                                                                                <span className="font-semibold text-foreground">{opTotalCbm.toFixed(2)} m³</span>
                                                                            </div>
                                                                            <div className="flex justify-between">
                                                                                <span className="text-muted-foreground">Peso Bruto Total (GW):</span>
                                                                                <span className="text-foreground">{opTotalGw.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} kg</span>
                                                                            </div>
                                                                        </div>
                                                                    </div>

                                                                    {/* Card C: Cronograma */}
                                                                    <div className="bg-card border border-border rounded-lg p-3.5 space-y-2 shadow-2xs">
                                                                        <div className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5 border-b border-border/40 pb-1.5">
                                                                            <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                                                                            <span>Prazos do Cronograma</span>
                                                                        </div>
                                                                        <div className="space-y-1.5 text-xs font-mono">
                                                                            <div className="flex justify-between">
                                                                                <span className="text-muted-foreground">Início / Fabricação:</span>
                                                                                <span className="text-foreground">{fabDate}</span>
                                                                            </div>
                                                                            <div className="flex justify-between">
                                                                                <span className="text-muted-foreground">Estufagem & Saldo:</span>
                                                                                <span className="text-foreground">{estufDate}</span>
                                                                            </div>
                                                                            <div className="flex justify-between">
                                                                                <span className="text-muted-foreground">Embarque no Navio (ETD):</span>
                                                                                <span className="text-foreground">{etdDate}</span>
                                                                            </div>
                                                                            <div className="flex justify-between">
                                                                                <span className="text-muted-foreground">Chegada no Brasil (ETA):</span>
                                                                                <span className="font-semibold text-foreground">{etaDate}</span>
                                                                            </div>
                                                                            <div className="flex justify-between">
                                                                                <span className="text-muted-foreground">Previsão Entrega no CD:</span>
                                                                                <span className="font-semibold text-emerald-600 dark:text-emerald-400">{entregueDate}</span>
                                                                            </div>
                                                                        </div>
                                                                    </div>

                                                                </div>

                                                                {/* Products / Items Table */}
                                                                <div className="border border-border rounded-lg bg-card overflow-hidden shadow-2xs">
                                                                    <div className="px-3.5 py-2 bg-muted/20 border-b border-border flex items-center justify-between">
                                                                        <span className="text-xs font-semibold text-foreground font-display flex items-center gap-1.5">
                                                                            <Factory className="w-3.5 h-3.5 text-muted-foreground" />
                                                                            <span>Produtos do Contêiner ({allItems.length} SKUs cadastrados)</span>
                                                                        </span>
                                                                        <span className="text-[11px] font-mono text-muted-foreground">
                                                                            {opTotalQty} peças · {opTotalCbm.toFixed(2)} m³
                                                                        </span>
                                                                    </div>
                                                                    <div className="overflow-x-auto">
                                                                        <table className="w-full text-left border-collapse text-xs font-sans">
                                                                            <thead>
                                                                                <tr className="border-b border-border bg-muted/10 text-muted-foreground text-[11px] font-mono">
                                                                                    <th className="px-3.5 py-2">SKU / Modelo</th>
                                                                                    <th className="px-3 py-2">Descrição do Produto</th>
                                                                                    <th className="px-3 py-2 text-right">Qtd (un)</th>
                                                                                    <th className="px-3 py-2 text-right">Caixas (CTN)</th>
                                                                                    <th className="px-3 py-2 text-right">FOB Unit (USD)</th>
                                                                                    <th className="px-3 py-2 text-right">Total FOB (USD)</th>
                                                                                    <th className="px-3 py-2 text-right">Volume (m³)</th>
                                                                                    <th className="px-3.5 py-2 text-right">Peso (kg)</th>
                                                                                </tr>
                                                                            </thead>
                                                                            <tbody className="divide-y divide-border/50">
                                                                                {allItems.length === 0 ? (
                                                                                    <tr>
                                                                                        <td colSpan={8} className="px-4 py-4 text-center text-muted-foreground text-xs">
                                                                                            Nenhum item cadastrado neste contêiner.
                                                                                        </td>
                                                                                    </tr>
                                                                                ) : (
                                                                                    allItems.map((item, idx) => (
                                                                                        <tr key={idx} className="hover:bg-muted/20 transition-colors">
                                                                                            <td className="px-3.5 py-2 font-mono font-bold text-foreground">
                                                                                                {item.product_sku || '—'}
                                                                                            </td>
                                                                                            <td className="px-3 py-2 text-foreground font-medium">
                                                                                                {item.product_name}
                                                                                            </td>
                                                                                            <td className="px-3 py-2 text-right font-mono font-bold text-foreground">
                                                                                                {item.quantity?.toLocaleString('pt-BR')}
                                                                                            </td>
                                                                                            <td className="px-3 py-2 text-right font-mono text-muted-foreground">
                                                                                                {item.carton_quantity || item.quantity}
                                                                                            </td>
                                                                                            <td className="px-3 py-2 text-right font-mono text-foreground">
                                                                                                $ {(item.unit_fob || 0).toFixed(2)}
                                                                                            </td>
                                                                                            <td className="px-3 py-2 text-right font-mono font-semibold text-foreground">
                                                                                                $ {(item.total_fob || (item.quantity * item.unit_fob) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                                                            </td>
                                                                                            <td className="px-3 py-2 text-right font-mono text-muted-foreground">
                                                                                                {(item.total_cbm || 0).toFixed(2)} m³
                                                                                            </td>
                                                                                            <td className="px-3.5 py-2 text-right font-mono text-muted-foreground">
                                                                                                {(item.total_gross_weight || 0).toFixed(1)} kg
                                                                                            </td>
                                                                                        </tr>
                                                                                    ))
                                                                                )}
                                                                            </tbody>
                                                                        </table>
                                                                    </div>
                                                                </div>

                                                            </div>
                                                        </td>
                                                    </tr>
                                                )}
                                            </Fragment>
                                        )
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* ── Bottom Pagination Toolbar (Matching AdsTableAstryx) ── */}
                    <div className="px-4 py-3 border-t border-border flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground bg-white">
                        
                        {/* Rows per page selector */}
                        <div className="flex items-center gap-2">
                            <span>Rows per page</span>
                            <div className="relative">
                                <button
                                    type="button"
                                    onClick={() => setIsPageSizeDropdownOpen(!isPageSizeDropdownOpen)}
                                    className={cn(
                                        "border px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer",
                                        isPageSizeDropdownOpen
                                            ? "border-foreground/40 bg-muted text-foreground"
                                            : "border-border bg-white text-foreground hover:bg-muted/50"
                                    )}
                                >
                                    <span>{pageSize}</span>
                                    <ChevronDown className="w-3 h-3 text-muted-foreground ml-0.5" />
                                </button>

                                {isPageSizeDropdownOpen && (
                                    <>
                                        <div
                                            className="fixed inset-0 z-20"
                                            onClick={() => setIsPageSizeDropdownOpen(false)}
                                        />
                                        <div className="absolute left-0 bottom-full mb-1.5 w-24 bg-popover border border-border rounded-lg shadow-xl p-1 z-30 animate-in fade-in zoom-in-95 duration-150 text-popover-foreground">
                                            {[5, 10, 25, 50].map((size) => (
                                                <button
                                                    key={size}
                                                    type="button"
                                                    onClick={() => {
                                                        setPageSize(size)
                                                        setCurrentPage(1)
                                                        setIsPageSizeDropdownOpen(false)
                                                    }}
                                                    className="w-full flex items-center justify-between px-3 py-1.5 text-xs font-medium text-popover-foreground hover:bg-muted rounded-md transition-colors select-none cursor-pointer"
                                                >
                                                    <span>{size}</span>
                                                    {pageSize === size && (
                                                        <Check className="w-3.5 h-3.5 text-foreground stroke-[2.5]" />
                                                    )}
                                                </button>
                                            ))}
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>

                        {/* Pagination info and page buttons */}
                        <div className="flex items-center gap-3">
                            <span>
                                {totalItems > 0
                                    ? `${startIndex + 1} - ${Math.min(startIndex + pageSize, totalItems)} of ${totalItems}`
                                    : "0 of 0"}
                            </span>

                            <div className="flex items-center gap-1">
                                {/* Prev button */}
                                <button
                                    onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                                    disabled={currentPage === 1}
                                    className="w-7 h-7 flex items-center justify-center rounded-lg border border-border hover:bg-muted/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                    aria-label="Página anterior"
                                >
                                    <ChevronLeft className="w-3.5 h-3.5" />
                                </button>

                                {/* Page numbers */}
                                {Array.from({ length: totalPages }, (_, i) => i + 1)
                                    .filter(
                                        (page) =>
                                            page === 1 ||
                                            page === totalPages ||
                                            Math.abs(page - currentPage) <= 1
                                    )
                                    .map((page, idx, arr) => {
                                        const prev = arr[idx - 1]
                                        const showEllipsis = prev && page - prev > 1

                                        return (
                                            <Fragment key={page}>
                                                {showEllipsis && (
                                                    <span className="px-1 text-muted-foreground">...</span>
                                                )}
                                                <button
                                                    onClick={() => setCurrentPage(page)}
                                                    className={cn(
                                                        "w-7 h-7 flex items-center justify-center rounded-lg text-xs font-medium transition-colors cursor-pointer",
                                                        currentPage === page
                                                            ? "border border-border bg-slate-100 dark:bg-zinc-800 text-foreground font-bold"
                                                            : "border border-transparent hover:bg-muted/50 text-muted-foreground"
                                                    )}
                                                >
                                                    {page}
                                                </button>
                                            </Fragment>
                                        )
                                    })}

                                {/* Next button */}
                                <button
                                    onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
                                    disabled={currentPage >= totalPages}
                                    className="w-7 h-7 flex items-center justify-center rounded-lg border border-border hover:bg-muted/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                    aria-label="Próxima página"
                                >
                                    <ChevronRight className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        </div>

                    </div>

                </div>

            </div>

            {/* ── Dialog Modals ── */}
            <CreateOperationDialog
                open={isCreateModalOpen}
                onOpenChange={(open) => {
                    setIsCreateModalOpen(open)
                    if (!open) onRefresh()
                }}
            />

            <EditOperationDialog
                open={isEditModalOpen}
                onOpenChange={setIsEditModalOpen}
                operation={selectedOperation}
                onSuccess={() => {
                    setIsEditModalOpen(false)
                    onRefresh()
                }}
                onDeleted={() => {
                    setIsEditModalOpen(false)
                    onRefresh()
                }}
            />

            <EditDatesDialog
                open={isEditDatesModalOpen}
                onOpenChange={setIsEditDatesModalOpen}
                operation={selectedOperation}
                onSave={(updated) => {
                    setIsEditDatesModalOpen(false)
                    onRefresh()
                }}
            />

            <SyncSOPDialog
                open={isSyncSOPModalOpen}
                onOpenChange={setIsSyncSOPModalOpen}
                operations={operations}
            />
        </div>
    )
}
