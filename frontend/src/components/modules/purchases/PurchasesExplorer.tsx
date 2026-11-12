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
import { Badge, type BadgeProps } from "@/components/ui/badge"
import { DataTablePagination } from "@/components/ui/pagination"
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
    Box, 
    ChevronDown, 
    ChevronRight, 
    ArrowRight,
    ArrowUpRight, 
    Calendar,
    Factory,
    ClipboardList,
    Handshake,
    Navigation,
    Landmark,
    CheckCircle2,
    Pencil,
    RefreshCw,
    Check,
    Filter,
    Clock,
    Ship,
    type LucideIcon
} from "lucide-react"
import { cn } from "@/lib/utils"
import { DataTableShell, KpiCard, KpiGrid, PageHeader, PageShell } from "@/components/layout/page"
import { SortArrow } from "@/components/ui/sort-arrow"

type StatusVariant = NonNullable<BadgeProps["variant"]>

const STATUS_CONFIG: Record<string, { label: string; variant: StatusVariant; dot: string; icon: LucideIcon }> = {
    planning: { 
        label: 'Planejamento', 
        variant: 'zinc',
        dot: 'bg-zinc-400',
        icon: ClipboardList
    },
    pending: { 
        label: 'Pendente', 
        variant: 'zinc',
        dot: 'bg-zinc-400',
        icon: Clock
    },
    negociacao: { 
        label: 'Negociação', 
        variant: 'amber',
        dot: 'bg-amber-500',
        icon: Handshake
    },
    fabricacao: { 
        label: 'Fabricação', 
        variant: 'amber',
        dot: 'bg-amber-500',
        icon: Factory
    },
    estufagem: { 
        label: 'Estufagem', 
        variant: 'amber',
        dot: 'bg-amber-600',
        icon: Box
    },
    embarcado: { 
        label: 'Embarcado', 
        variant: 'indigo',
        dot: 'bg-indigo-500',
        icon: Ship
    },
    transporte: { 
        label: 'Transporte', 
        variant: 'indigo',
        dot: 'bg-indigo-500',
        icon: Navigation
    },
    aduana: { 
        label: 'Aduana', 
        variant: 'rose',
        dot: 'bg-rose-500',
        icon: Landmark
    },
    entregue: { 
        label: 'Entregue', 
        variant: 'emerald',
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
        <PageShell className="space-y-6">
            <div className="w-full space-y-6">
                {/* Top Header Bar */}
                <PageHeader
                    title="Operações"
                    actions={
                        <>
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setIsSyncSOPModalOpen(true)}
                            >
                                <RefreshCw className="w-3.5 h-3.5" />
                                <span>Sincronizar S&OP</span>
                            </Button>

                            <Button
                                size="sm"
                                onClick={() => setIsCreateModalOpen(true)}
                            >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Nova Operação</span>
                            </Button>
                        </>
                    }
                />

                {/* ── 3. Top Visual Cronograma / Gantt Timeline (Macro View) ── */}
                <div className="w-full">
                    <MultiOperationGantt
                        operations={operations}
                        selectedId={expandedId}
                        onSelectOperation={(op) => {
                            setExpandedId(expandedId === op.id ? null : op.id)
                        }}
                    />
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
                    setExpandedId(null)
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
        </PageShell>
    )
}
