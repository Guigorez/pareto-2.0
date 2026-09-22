'use client'

import { Fragment, useState, useMemo } from "react"
import Link from "next/link"
import { 
    AlertCircle, 
    Eye, 
    EyeOff, 
    FolderTree, 
    Columns3, 
    ChevronsUpDown, 
    MoreHorizontal, 
} from "lucide-react"
import { cn } from "@/lib/utils"

import { useInventory } from "@/hooks/use-inventory"
import { useProductProfileCatalog } from "@/hooks/use-product-profile"
import { ManageGroupsDrawer } from "@/components/modules/inventory/ManageGroupsDrawer"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { Badge } from "@/components/ui/badge"
import { EmptyState } from "@/components/ui/empty-state"
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuCheckboxItem } from "@/components/ui/dropdown-menu"
import { Switch } from "@/components/ui/switch"
import { Input } from "@/components/ui/input"
import { ProductThumbnail } from "@/components/ui/product-thumbnail"
import { PageShell, PageHeader, KpiGrid, KpiCard, DataTableShell } from "@/components/layout/page"
import { DataTablePagination } from "@/components/ui/pagination"
import { SortArrow } from "@/components/ui/sort-arrow"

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
                <Spinner size="lg" variant="primary" />
                <p className="text-muted-foreground font-mono text-sm">Sincronizando inventário...</p>
            </div>
        )
    }

    if (error) {
        return (
            <div className="flex flex-col items-center justify-center h-64 gap-4 text-destructive">
                <AlertCircle className="w-8 h-8" />
                <p className="font-mono text-sm">Erro ao carregar inventário.</p>
            </div>
        )
    }

    return (
        <PageShell className="animate-page-enter">
            {/* Header */}
            <PageHeader
                title="Inventário & Estratégia"
                actions={
                    <>
                        <Button 
                            size="sm"
                            variant="outline"
                            onClick={() => setIsDrawerOpen(true)}
                            className=""
                        >
                            <FolderTree className="w-3.5 h-3.5 text-muted-foreground" />
                            Gerenciar Grupos
                        </Button>

                        <DropdownMenu open={isColumnsDropdownOpen} onOpenChange={setIsColumnsDropdownOpen}>
                            <DropdownMenuTrigger asChild>
                                <Button size="sm" variant="outline" className="">
                                    <Columns3 className="size-3.5" /> Colunas
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48">
                                {[
                                    { key: 'product', label: 'Produto / SKU' },
                                    { key: 'group', label: 'Grupo' },
                                    { key: 'stock', label: 'Saldo Físico' },
                                    { key: 'cost', label: 'Custo' },
                                    { key: 'cmv', label: 'CMV' },
                                    { key: 'status', label: 'Saúde' },
                                ].map(col => (
                                    <DropdownMenuCheckboxItem key={col.key} checked={visibleColumns[col.key]}
                                        onCheckedChange={() => toggleColumn(col.key)} onSelect={event => event.preventDefault()}
                                        className="text-xs">
                                        {col.label}
                                    </DropdownMenuCheckboxItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </>
                }
            />

            {/* 4 Standardized KPI Cards */}
            <KpiGrid>
                <KpiCard
                    title="Catálogo Ativo"
                    value={fmt(totalSkus)}
                    numericValue={totalSkus}
                    subtitle="SKUs cadastrados"
                />
                <KpiCard
                    title="Volume Físico"
                    value={fmt(totalStockUnits)}
                    numericValue={totalStockUnits}
                    subtitle="Unidades em estoque"
                />
                <KpiCard
                    title="CMV"
                    value={fmtMoney(totalStockValue)}
                    numericValue={totalStockValue}
                    prefix="R$ "
                    decimals={2}
                    subtitle="Custo total em estoque"
                />
                <KpiCard
                    title="Vendas (30 dias)"
                    value={totalSalesRevenue > 0 ? fmtMoney(totalSalesRevenue) : `${fmt(totalSales30d)} un`}
                    numericValue={totalSalesRevenue > 0 ? totalSalesRevenue : totalSales30d}
                    prefix={totalSalesRevenue > 0 ? "R$ " : undefined}
                    suffix={totalSalesRevenue > 0 ? undefined : " un"}
                    decimals={totalSalesRevenue > 0 ? 2 : 0}
                    subtitle={totalSalesRevenue > 0 ? `${fmt(totalSales30d)} un vendidas` : 'Últimos 30 dias'}
                />
            </KpiGrid>

            {/* Table Container */}
            <DataTableShell
                title="Catálogo de Produtos"
                count={`${filteredProducts.length} ${filteredProducts.length === 1 ? 'produto encontrado' : 'produtos encontrados'}`}
                isLoading={isLoading}
                loadingCols={7}
                loadingRows={8}
                footer={
                    <DataTablePagination
                        currentPage={pageForDisplay}
                        totalPages={totalPages}
                        onPageChange={setCurrentPage}
                        totalItems={sortedProducts.length}
                        pageSize={pageSize}
                        pageSizeOptions={[10, 25, 50]}
                        onPageSizeChange={(size) => {
                            setPageSize(size)
                            setCurrentPage(1)
                        }}
                        itemLabel="produtos"
                    />
                }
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
                                className="h-8 text-xs"
                                aria-label="Filtrar produtos"
                            />
                        </div>

                        {/* PRODUTOS OCULTOS - TOGGLE */}
                        <label className="flex h-8 items-center gap-2 cursor-pointer group">
                            <Switch checked={showHidden} onCheckedChange={(checked) => {
                                setShowHidden(checked)
                                setCurrentPage(1)
                            }} aria-label="Mostrar produtos ocultos" />
                            <span className="text-xs text-muted-foreground group-hover:text-foreground transition-colors flex items-center gap-1">
                                {showHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                                Ocultos
                            </span>
                        </label>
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
                                            <SortArrow active={sortField === 'name'} direction={sortDirection} />
                                        </div>
                                    </th>
                                )}
                                {visibleColumns.group && (
                                    <th className="px-4 py-3 cursor-pointer select-none hover:text-foreground transition-colors w-[150px] min-w-[130px] whitespace-nowrap" onClick={() => handleSort('group')}>
                                        <div className="flex items-center gap-1">
                                            <span>Grupo</span>
                                            <SortArrow active={sortField === 'group'} direction={sortDirection} />
                                        </div>
                                    </th>
                                )}
                                {visibleColumns.stock && (
                                    <th className="px-4 py-3 cursor-pointer select-none hover:text-foreground transition-colors text-right w-[110px] min-w-[90px] whitespace-nowrap" onClick={() => handleSort('stock')}>
                                        <div className="flex items-center justify-end gap-1">
                                            <span>Saldo Físico</span>
                                            <SortArrow active={sortField === 'stock'} direction={sortDirection} />
                                        </div>
                                    </th>
                                )}
                                {visibleColumns.cost && (
                                    <th className="px-4 py-3 cursor-pointer select-none hover:text-foreground transition-colors text-right w-[110px] min-w-[90px] whitespace-nowrap" onClick={() => handleSort('cost')}>
                                        <div className="flex items-center justify-end gap-1">
                                            <span>Custo</span>
                                            <SortArrow active={sortField === 'cost'} direction={sortDirection} />
                                        </div>
                                    </th>
                                )}
                                {visibleColumns.cmv && (
                                    <th className="px-4 py-3 cursor-pointer select-none hover:text-foreground transition-colors text-right w-[120px] min-w-[100px] whitespace-nowrap" onClick={() => handleSort('cmv')}>
                                        <div className="flex items-center justify-end gap-1">
                                            <span>CMV</span>
                                            <SortArrow active={sortField === 'cmv'} direction={sortDirection} />
                                        </div>
                                    </th>
                                )}
                                {visibleColumns.status && (
                                    <th className="px-4 py-3 cursor-pointer select-none hover:text-foreground transition-colors text-center w-[110px] min-w-[90px] whitespace-nowrap" onClick={() => handleSort('status')}>
                                        <div className="flex items-center justify-center gap-1">
                                            <span>Saúde</span>
                                            <SortArrow active={sortField === 'status'} direction={sortDirection} />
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
                                                            className="shrink-0 group"
                                                        >
                                                            <ProductThumbnail
                                                                src={p.imageUrl}
                                                                alt={p.name}
                                                                size="md"
                                                                className="group-hover:scale-105 transition-transform duration-200"
                                                            />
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
                                                        <Badge variant="danger" size="sm">
                                                            Ruptura
                                                        </Badge>
                                                    ) : p.status === 'Alto Risco' ? (
                                                        <Badge variant="warning" size="sm">
                                                            Alto Risco
                                                        </Badge>
                                                    ) : p.status === 'Excesso' ? (
                                                        <Badge variant="info" size="sm">
                                                            Excesso
                                                        </Badge>
                                                    ) : (
                                                        <Badge variant="success" size="sm">
                                                            Equilibrado
                                                        </Badge>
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
                                    <td colSpan={1 + Object.values(visibleColumns).filter(Boolean).length} className="p-6">
                                        <EmptyState
                                            size="sm"
                                            title="Nenhum produto encontrado"
                                            description="Tente ajustar os filtros por grupo, status de estoque ou termo de pesquisa."
                                        />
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
