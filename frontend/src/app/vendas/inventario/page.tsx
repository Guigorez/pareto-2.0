'use client'

import { Fragment, useState, useMemo } from "react"
import Link from "next/link"
import Image from "next/image"
import { 
    Loader2, 
    AlertCircle, 
    Eye, 
    EyeOff, 
    FolderTree, 
    Package, 
    Columns3, 
    ChevronsUpDown, 
    MoreHorizontal, 
    ChevronLeft, 
    ChevronRight,
    Check
} from "lucide-react"
import { cn } from "@/lib/utils"

import { useInventory } from "@/hooks/use-inventory"
import { useProductProfileCatalog } from "@/hooks/use-product-profile"
import { ManageGroupsDrawer } from "@/components/modules/inventory/ManageGroupsDrawer"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PageShell, PageHeader, KpiGrid, KpiCard, DataTableShell } from "@/components/layout/page"

export default function InventoryPage() {
    const { data: inventoryItems, isLoading: isInvLoading, error: invError } = useInventory(2000)
    const { data: catalogItems, isLoading: isCatLoading, error: catError } = useProductProfileCatalog('', true)

    const isLoading = isInvLoading || isCatLoading
    const error = invError || catError

    // Filters & UI State
    const [searchTerm, setSearchTerm] = useState<string>("")
    const [showHidden, setShowHidden] = useState(false)
    const [isDrawerOpen, setIsDrawerOpen] = useState(false)

    // Columns Selector State
    const [isColumnsDropdownOpen, setIsColumnsDropdownOpen] = useState(false)
    const [visibleColumns, setVisibleColumns] = useState<{ [key: string]: boolean }>({
        product: true,
        group: true,
        stock: true,
        cost: true,
        cmv: true,
        status: true,
    })

    const toggleColumn = (key: string) => {
        setVisibleColumns(prev => ({
            ...prev,
            [key]: !prev[key]
        }))
    }

    // Pagination, Selection & Sorting State
    const [currentPage, setCurrentPage] = useState(1)
    const [pageSize, setPageSize] = useState(10)
    const [isPageSizeDropdownOpen, setIsPageSizeDropdownOpen] = useState(false)
    type SortField = 'name' | 'group' | 'stock' | 'cost' | 'cmv' | 'status'
    const [sortField, setSortField] = useState<SortField>('name')
    const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc')

    // Transformation & Logic
    const PRODUCTS_SORTED = useMemo(() => {
        if (!catalogItems) return []

        const inventoryBySku = new Map(
            (inventoryItems ?? []).map((item) => [item.sku?.trim(), item]),
        )
        
        return catalogItems.map((catItem) => {
            const invItem = inventoryBySku.get(catItem.product_sku.trim())
            
            const salesPeriod30d = invItem?.sales_period || 0
            const stock = catItem.quantity || 0
            const dailySales = salesPeriod30d / 30
            const leadTime = catItem.supplier_lead_time || 45
            const coverage = dailySales > 0 ? stock / dailySales : (stock === 0 ? 0 : 999)
            const isOutOfStock = stock === 0
            const isRisk = stock > 0 && (coverage < leadTime || stock < (dailySales * 15))
            const isOverstock = coverage > 180

            let healthStatus: 'Ruptura' | 'Alto Risco' | 'Excesso' | 'Equilibrado' = 'Equilibrado'
            if (isOutOfStock) {
                healthStatus = 'Ruptura'
            } else if (isRisk) {
                healthStatus = 'Alto Risco'
            } else if (isOverstock) {
                healthStatus = 'Excesso'
            } else {
                healthStatus = 'Equilibrado'
            }

            return {
                id: invItem?.material_id || 0,
                sku: catItem.product_sku,
                name: catItem.display_name || catItem.erp_name || "Produto sem nome",
                stock: stock,
                sales30d: salesPeriod30d,
                dailySales: dailySales,
                leadTime: leadTime,
                status: healthStatus,
                abc: invItem?.abc || 'C',
                cost: catItem.cost_price || 0,
                cmv: (catItem.cost_price || 0) * stock,
                group: catItem.product_group_name || 'Individual',
                isHidden: catItem.is_hidden,
                imageUrl: catItem.image_url,
            }
        })
    }, [inventoryItems, catalogItems])

    const filteredProducts = useMemo(() => {
        return PRODUCTS_SORTED.filter(p => {
            if (!showHidden && p.isHidden) return false
            
            if (searchTerm) {
                const term = searchTerm.toLowerCase()
                if (!p.name.toLowerCase().includes(term) && !p.sku.toLowerCase().includes(term)) {
                    return false
                }
            }
            return true
        })
    }, [PRODUCTS_SORTED, showHidden, searchTerm])

    // Sorted & Paginated products
    const sortedProducts = useMemo(() => {
        return [...filteredProducts].sort((a, b) => {
            const valA = a[sortField]
            const valB = b[sortField]
            if (typeof valA === 'string') {
                return sortDirection === 'asc' 
                    ? (valA as string).localeCompare(valB as string) 
                    : (valB as string).localeCompare(valA as string)
            }
            return sortDirection === 'asc' ? Number(valA || 0) - Number(valB || 0) : Number(valB || 0) - Number(valA || 0)
        })
    }, [filteredProducts, sortField, sortDirection])

    const totalPages = Math.ceil(sortedProducts.length / pageSize) || 1
    const pageForDisplay = Math.min(currentPage, totalPages)
    const startIndex = (pageForDisplay - 1) * pageSize
    const paginatedProducts = sortedProducts.slice(startIndex, startIndex + pageSize)

    const handleSort = (field: SortField) => {
        if (sortField === field) {
            setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc')
        } else {
            setSortField(field)
            setSortDirection('asc')
        }
    }

    const totalSkus = PRODUCTS_SORTED.filter(p => !p.isHidden).length
    const totalStockUnits = PRODUCTS_SORTED.filter(p => !p.isHidden).reduce((acc, p) => acc + p.stock, 0)
    const totalStockValue = PRODUCTS_SORTED.filter(p => !p.isHidden).reduce((acc, p) => acc + (p.cost * p.stock), 0)
    const totalSales30d = PRODUCTS_SORTED.filter(p => !p.isHidden).reduce((acc, p) => acc + p.sales30d, 0)
    const totalSalesRevenue = inventoryItems?.reduce((acc, i) => acc + (i.sales_revenue || 0), 0) || 0

    const fmt = (n: number) => new Intl.NumberFormat('pt-BR').format(n)
    const fmtMoney = (n: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center h-64 gap-4">
                <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
                <p className="text-slate-500 font-mono text-sm">Sincronizando inventário...</p>
            </div>
        )
    }

    if (error) {
        return (
            <div className="flex flex-col items-center justify-center h-64 gap-4 text-rose-500">
                <AlertCircle className="w-8 h-8" />
                <p className="font-mono text-sm">Erro ao carregar inventário.</p>
            </div>
        )
    }

    return (
        <PageShell>
            {/* Header */}
            <PageHeader
                title="Inventário & Estratégia"
                actions={
                    <>
                        <Button 
                            size="sm"
                            variant="outline"
                            onClick={() => setIsDrawerOpen(true)}
                            className="min-h-11 sm:h-8 gap-1.5 px-3 text-xs font-medium bg-card border border-border shadow-2xs text-foreground hover:bg-muted/40 rounded-lg cursor-pointer"
                        >
                            <FolderTree className="w-3.5 h-3.5 text-muted-foreground" />
                            Gerenciar Grupos
                        </Button>

                        {/* COLUNAS SELECTOR DROPDOWN */}
                        <div className="relative">
                            <Button 
                                size="sm"
                                variant="outline"
                                onClick={() => setIsColumnsDropdownOpen(!isColumnsDropdownOpen)}
                                className={cn(
                                    "min-h-11 sm:h-8 gap-1.5 px-3 text-xs font-medium bg-card border border-border shadow-2xs text-foreground hover:bg-muted/40 rounded-lg cursor-pointer",
                                    isColumnsDropdownOpen && "bg-muted/60"
                                )}
                            >
                                <Columns3 className="w-3.5 h-3.5 text-muted-foreground" />
                                Colunas
                            </Button>

                            {isColumnsDropdownOpen && (
                                <>
                                    <div 
                                        className="fixed inset-0 z-20" 
                                        onClick={() => setIsColumnsDropdownOpen(false)} 
                                    />
                                    <div className="absolute right-0 mt-1.5 w-44 bg-popover border border-border rounded-lg shadow-xl p-1.5 z-30 animate-in fade-in zoom-in-95 duration-150 text-popover-foreground">
                                        {[
                                            { key: 'product', label: 'Produto / SKU' },
                                            { key: 'group', label: 'Grupo' },
                                            { key: 'stock', label: 'Saldo Físico' },
                                            { key: 'cost', label: 'Custo' },
                                            { key: 'cmv', label: 'CMV' },
                                            { key: 'status', label: 'Saúde' },
                                        ].map(col => (
                                            <button
                                                key={col.key}
                                                onClick={() => toggleColumn(col.key)}
                                                className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-popover-foreground hover:bg-muted rounded-md transition-colors select-none cursor-pointer"
                                            >
                                                <span>{col.label}</span>
                                                {visibleColumns[col.key] && (
                                                    <Check className="w-3.5 h-3.5 text-foreground stroke-[2.5]" />
                                                )}
                                            </button>
                                        ))}
                                    </div>
                                </>
                            )}
                        </div>
                    </>
                }
            />

            {/* 4 Standardized KPI Cards */}
            <KpiGrid>
                <KpiCard
                    title="Catálogo Ativo"
                    value={fmt(totalSkus)}
                    subtitle="SKUs cadastrados"
                />
                <KpiCard
                    title="Volume Físico"
                    value={fmt(totalStockUnits)}
                    subtitle="Unidades em estoque"
                />
                <KpiCard
                    title="CMV"
                    value={fmtMoney(totalStockValue)}
                    subtitle="Custo total em estoque"
                />
                <KpiCard
                    title="Vendas (30 dias)"
                    value={totalSalesRevenue > 0 ? fmtMoney(totalSalesRevenue) : `${fmt(totalSales30d)} un`}
                    subtitle={totalSalesRevenue > 0 ? `${fmt(totalSales30d)} un vendidas` : 'Últimos 30 dias'}
                />
            </KpiGrid>

            {/* Table Container */}
            <DataTableShell
                title="Catálogo de Produtos"
                count={`${filteredProducts.length} ${filteredProducts.length === 1 ? 'produto encontrado' : 'produtos encontrados'}`}
                toolbar={
                    <>
                        <div className="w-full sm:w-80">
                            <Input
                                placeholder="Filtrar produtos..."
                                value={searchTerm}
                                onChange={(e) => {
                                    setSearchTerm(e.target.value)
                                    setCurrentPage(1)
                                }}
                                className="h-8 px-3 text-xs bg-background border border-border rounded-lg placeholder:text-muted-foreground text-foreground shadow-none w-full"
                            />
                        </div>

                        {/* PRODUTOS OCULTOS - TOGGLE */}
                        <label className="flex items-center gap-2 cursor-pointer group">
                            <div className="relative">
                                <input type="checkbox" className="sr-only" checked={showHidden} onChange={(e) => {
                                    setShowHidden(e.target.checked)
                                    setCurrentPage(1)
                                }} />
                                <div className={`block w-8 h-4.5 rounded-full transition-colors ${showHidden ? 'bg-primary' : 'bg-muted'}`}></div>
                                <div className={`absolute left-0.5 top-0.5 bg-background w-3.5 h-3.5 rounded-full transition-transform ${showHidden ? 'translate-x-3.5' : 'translate-x-0'}`}></div>
                            </div>
                            <span className="text-xs text-muted-foreground group-hover:text-foreground transition-colors flex items-center gap-1">
                                {showHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                                Ocultos
                            </span>
                        </label>
                    </>
                }
                footer={
                    <>
                        {/* Rows per page */}
                        <div className="flex items-center gap-2">
                            <span>Rows per page</span>
                            <div className="relative">
                                <button 
                                    type="button"
                                    onClick={() => setIsPageSizeDropdownOpen(!isPageSizeDropdownOpen)}
                                    className={cn(
                                        "border px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer",
                                        isPageSizeDropdownOpen 
                                            ? "border-primary/40 bg-muted text-foreground" 
                                            : "border-border bg-card text-foreground hover:bg-muted/50"
                                    )}
                                >
                                    <span>{pageSize}</span>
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

                        {/* Pagination info and buttons */}
                        <div className="flex items-center gap-3">
                            <span>
                                {filteredProducts.length > 0 ? (
                                    `${startIndex + 1} - ${Math.min(startIndex + pageSize, filteredProducts.length)} of ${filteredProducts.length}`
                                ) : (
                                    "0 of 0"
                                )}
                            </span>

                            <div className="flex items-center gap-1">
                                {/* Prev button */}
                                <button
                                    onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                                    disabled={pageForDisplay === 1}
                                    className="w-7 h-7 flex items-center justify-center rounded-lg border border-border hover:bg-muted text-foreground disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                                    aria-label="Página anterior"
                                >
                                    <ChevronLeft className="w-3.5 h-3.5" />
                                </button>

                                {/* Page numbers */}
                                {Array.from({ length: totalPages }, (_, i) => i + 1)
                                    .filter(page => page === 1 || page === totalPages || Math.abs(page - pageForDisplay) <= 1)
                                    .map((page, idx, arr) => {
                                        const prev = arr[idx - 1]
                                        const showEllipsis = prev && page - prev > 1

                                        return (
                                            <Fragment key={page}>
                                                {showEllipsis && <span className="px-1 text-muted-foreground">...</span>}
                                                <button
                                                    onClick={() => setCurrentPage(page)}
                                                    className={cn(
                                                        "w-7 h-7 flex items-center justify-center rounded-lg text-xs font-medium transition-colors",
                                                        pageForDisplay === page
                                                            ? "border border-border bg-muted text-foreground font-bold"
                                                            : "border border-transparent hover:bg-muted text-muted-foreground hover:text-foreground"
                                                    )}
                                                >
                                                    {page}
                                                </button>
                                            </Fragment>
                                        )
                                    })}

                                {/* Next button */}
                                <button
                                    onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                                    disabled={pageForDisplay >= totalPages}
                                    className="w-7 h-7 flex items-center justify-center rounded-lg border border-border hover:bg-muted text-foreground disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                                    aria-label="Próxima página"
                                >
                                    <ChevronRight className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        </div>
                    </>
                }
            >
                    <table className="w-full text-left border-collapse text-xs">
                        <thead>
                            <tr className="border-b border-border text-muted-foreground font-medium bg-card">
                                {visibleColumns.product && (
                                    <th className="px-4 sm:px-6 py-3 cursor-pointer select-none hover:text-foreground transition-colors min-w-[240px]" onClick={() => handleSort('name')}>
                                        <div className="flex items-center gap-1">
                                            <span>Produto / SKU</span>
                                            <ChevronsUpDown className="w-3 h-3 text-muted-foreground/60" />
                                        </div>
                                    </th>
                                )}
                                {visibleColumns.group && (
                                    <th className="px-4 py-3 cursor-pointer select-none hover:text-foreground transition-colors w-[150px] min-w-[130px] whitespace-nowrap" onClick={() => handleSort('group')}>
                                        <div className="flex items-center gap-1">
                                            <span>Grupo</span>
                                            <ChevronsUpDown className="w-3 h-3 text-muted-foreground/60" />
                                        </div>
                                    </th>
                                )}
                                {visibleColumns.stock && (
                                    <th className="px-4 py-3 cursor-pointer select-none hover:text-foreground transition-colors text-right w-[110px] min-w-[90px] whitespace-nowrap" onClick={() => handleSort('stock')}>
                                        <div className="flex items-center justify-end gap-1">
                                            <span>Saldo Físico</span>
                                            <ChevronsUpDown className="w-3 h-3 text-muted-foreground/60" />
                                        </div>
                                    </th>
                                )}
                                {visibleColumns.cost && (
                                    <th className="px-4 py-3 cursor-pointer select-none hover:text-foreground transition-colors text-right w-[110px] min-w-[90px] whitespace-nowrap" onClick={() => handleSort('cost')}>
                                        <div className="flex items-center justify-end gap-1">
                                            <span>Custo</span>
                                            <ChevronsUpDown className="w-3 h-3 text-muted-foreground/60" />
                                        </div>
                                    </th>
                                )}
                                {visibleColumns.cmv && (
                                    <th className="px-4 py-3 cursor-pointer select-none hover:text-foreground transition-colors text-right w-[120px] min-w-[100px] whitespace-nowrap" onClick={() => handleSort('cmv')}>
                                        <div className="flex items-center justify-end gap-1">
                                            <span>CMV</span>
                                            <ChevronsUpDown className="w-3 h-3 text-muted-foreground/60" />
                                        </div>
                                    </th>
                                )}
                                {visibleColumns.status && (
                                    <th className="px-4 py-3 cursor-pointer select-none hover:text-foreground transition-colors text-center w-[110px] min-w-[90px] whitespace-nowrap" onClick={() => handleSort('status')}>
                                        <div className="flex items-center justify-center gap-1">
                                            <span>Saúde</span>
                                            <ChevronsUpDown className="w-3 h-3 text-muted-foreground/60" />
                                        </div>
                                    </th>
                                )}
                                <th className="px-2 py-3 w-12 text-center"></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {paginatedProducts.map((p) => {
                                return (
                                    <tr key={p.sku}
                                            className={cn(
                                                "transition-colors hover:bg-muted/40",
                                                p.isHidden && "opacity-50"
                                            )}
                                        >
                                            {/* Product Column (Thumbnail + Name + SKU) */}
                                            {visibleColumns.product && (
                                                <td className="px-4 sm:px-6 py-2.5 sm:py-3">
                                                    <div className="flex items-center gap-3">
                                                        {/* Square Product Thumbnail */}
                                                        <Link 
                                                            href={`/operacoes/inventario/${encodeURIComponent(p.sku)}`}
                                                            className="relative w-10 h-10 rounded-lg overflow-hidden bg-card border border-border shadow-2xs shrink-0 flex items-center justify-center group"
                                                        >
                                                            {p.imageUrl ? (
                                                                <Image
                                                                    src={p.imageUrl} 
                                                                    alt={p.name} 
                                                                    fill
                                                                    sizes="40px"
                                                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200" 
                                                                />
                                                            ) : (
                                                                <Package className="w-5 h-5 text-muted-foreground/60" />
                                                            )}
                                                        </Link>

                                                        {/* Name and SKU */}
                                                        <div className="min-w-0 flex-1">
                                                            <Link 
                                                                href={`/operacoes/inventario/${encodeURIComponent(p.sku)}`}
                                                                className="text-xs md:text-sm font-semibold text-foreground truncate block hover:underline"
                                                            >
                                                                {p.name}
                                                            </Link>
                                                            <p className="text-[11px] font-mono text-muted-foreground">
                                                                {p.sku}
                                                            </p>
                                                        </div>
                                                    </div>
                                                </td>
                                            )}

                                            {/* Category / Group */}
                                            {visibleColumns.group && (
                                                <td className="px-4 py-2.5 sm:py-3 text-muted-foreground text-xs font-normal whitespace-nowrap">
                                                    {p.group}
                                                </td>
                                            )}

                                            {/* Saldo Físico */}
                                            {visibleColumns.stock && (
                                                <td className="px-4 py-2.5 sm:py-3 font-medium text-foreground text-xs font-mono tabular-nums text-right">
                                                    {fmt(p.stock)}
                                                    <span className="text-muted-foreground text-[11px] font-normal ml-0.5">un</span>
                                                </td>
                                            )}

                                            {/* Custo Unitário do Produto */}
                                            {visibleColumns.cost && (
                                                <td className="px-4 py-2.5 sm:py-3 font-medium text-foreground text-xs font-mono tabular-nums text-right">
                                                    <span className="text-muted-foreground font-normal mr-1">R$</span>
                                                    {new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(p.cost)}
                                                </td>
                                            )}

                                            {/* CMV (Total) */}
                                            {visibleColumns.cmv && (
                                                <td className="px-4 py-2.5 sm:py-3 font-medium text-foreground text-xs font-mono tabular-nums text-right">
                                                    <span className="text-muted-foreground font-normal mr-1">R$</span>
                                                    {new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(p.cost * p.stock)}
                                                </td>
                                            )}

                                            {/* Saúde Badges */}
                                            {visibleColumns.status && (
                                                <td className="px-4 py-2.5 sm:py-3 text-center">
                                                    {p.status === 'Ruptura' ? (
                                                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/25 shadow-2xs">
                                                            Ruptura
                                                        </span>
                                                    ) : p.status === 'Alto Risco' ? (
                                                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/25 shadow-2xs">
                                                            Alto Risco
                                                        </span>
                                                    ) : p.status === 'Excesso' ? (
                                                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/25 shadow-2xs">
                                                            Excesso
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25 shadow-2xs">
                                                            Equilibrado
                                                        </span>
                                                    )}
                                                </td>
                                            )}

                                            {/* Action Menu ··· */}
                                            <td className="px-2 py-2.5 sm:py-3 text-center">
                                                <div className="flex items-center justify-center gap-1">
                                                    <Link
                                                        href={`/operacoes/inventario/${encodeURIComponent(p.sku)}`}
                                                        className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted/60 rounded-lg transition-colors"
                                                        title="Ver Detalhes"
                                                    >
                                                        <MoreHorizontal className="w-4 h-4" />
                                                    </Link>
                                                </div>
                                            </td>
                                    </tr>
                                )
                            })}

                            {filteredProducts.length === 0 && (
                                <tr>
                                    <td colSpan={1 + Object.values(visibleColumns).filter(Boolean).length} className="px-6 py-12 text-center text-muted-foreground text-xs font-mono">
                                        Nenhum produto encontrado.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
            </DataTableShell>

            {/* DRAWER / SLIDE-OUT PANEL PARA GRUPOS COMERCIAIS */}
            {isDrawerOpen && (
                <ManageGroupsDrawer open={true} onOpenChange={setIsDrawerOpen} />
            )}
        </PageShell>
    )
}
