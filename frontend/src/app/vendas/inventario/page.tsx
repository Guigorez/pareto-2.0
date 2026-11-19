'use client'

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useState, useMemo } from "react"
import Link from "next/link"
import { 
    AlertCircle, 
    Eye, 
    EyeOff, 
    FolderTree, 
    Columns3, 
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
        category: true,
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
                isVirtualKit: Boolean(catItem.is_virtual_kit),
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

    const physicalProducts = PRODUCTS_SORTED.filter(p => !p.isHidden && !p.isVirtualKit)
    const totalSkus = physicalProducts.length
    const totalStockUnits = physicalProducts.reduce((acc, p) => acc + p.stock, 0)
    const totalStockValue = physicalProducts.reduce((acc, p) => acc + (p.cost * p.stock), 0)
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
            <PageHeader title="Inventário & Estratégia" />

            {/* 3 Standardized KPI Cards */}
            <KpiGrid cols={3}>
                <KpiCard
                    density="compact"
                    title="Catálogo Ativo"
                    value={fmt(totalSkus)}
                    numericValue={totalSkus}
                    subtitle="SKUs cadastrados"
                />
                <KpiCard
                    density="compact"
                    title="Volume Físico"
                    value={fmt(totalStockUnits)}
                    numericValue={totalStockUnits}
                    subtitle="Unidades em estoque"
                />
                <KpiCard
                    density="compact"
                    title="CMV"
                    value={fmtMoney(totalStockValue)}
                    numericValue={totalStockValue}
                    prefix="R$ "
                    decimals={2}
                    subtitle="Custo total em estoque"
                />
            </KpiGrid>

            {/* Table Container */}
            <DataTableShell
                title="Catálogo de Produtos"
                count={`${filteredProducts.length} ${filteredProducts.length === 1 ? 'produto encontrado' : 'produtos encontrados'}`}
                isLoading={isLoading}
                loadingCols={8}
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

                        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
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

                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setIsDrawerOpen(true)}
                                className="cursor-pointer"
                            >
                                <FolderTree className="w-3.5 h-3.5 text-muted-foreground" />
                                Gerenciar Grupos
                            </Button>

                            <DropdownMenu open={isColumnsDropdownOpen} onOpenChange={setIsColumnsDropdownOpen}>
                                <DropdownMenuTrigger asChild>
                                    <Button size="sm" variant="outline" className="hidden md:inline-flex cursor-pointer">
                                        <Columns3 className="size-3.5" /> Colunas
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-48">
                                    {[
                                        { key: 'product', label: 'Produto / SKU' },
                                        { key: 'group', label: 'Grupo' },
                                        { key: 'category', label: 'Categoria' },
                                        { key: 'stock', label: 'Estoque' },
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
                        </div>
                    </>
                }
            >
                    <div className="hidden md:block w-full overflow-x-auto">
                    <Table className="w-full min-w-[1044px] table-fixed border-collapse text-left font-sans text-xs [&_th:not(:last-child)]:border-r [&_th:not(:last-child)]:border-border/70 [&_td:not(:last-child)]:border-r [&_td:not(:last-child)]:border-border/50">
                        <TableHeader>
                            <TableRow className="border-b border-border bg-muted/30 text-[11px] font-medium text-muted-foreground">
                                {visibleColumns.product && (
                                    <TableHead className="min-w-[260px] cursor-pointer select-none px-2 py-3 text-left transition-colors hover:text-foreground" onClick={() => handleSort('name')}>
                                        <div className="flex items-center gap-1">
                                            <span>Produto / SKU</span>
                                            <SortArrow active={sortField === 'name'} direction={sortDirection} />
                                        </div>
                                    </TableHead>
                                )}
                                {visibleColumns.group && (
                                    <TableHead className="w-[230px] min-w-[220px] cursor-pointer select-none whitespace-nowrap px-2 py-3 text-left transition-colors hover:text-foreground" onClick={() => handleSort('group')}>
                                        <div className="flex items-center gap-1">
                                            <span>Grupo</span>
                                            <SortArrow active={sortField === 'group'} direction={sortDirection} />
                                        </div>
                                    </TableHead>
                                )}
                                {visibleColumns.category && (
                                    <TableHead className="w-[120px] min-w-[100px] whitespace-nowrap px-2 py-3 text-left">
                                        Categoria
                                    </TableHead>
                                )}
                                {visibleColumns.stock && (
                                    <TableHead className="w-[90px] min-w-[90px] cursor-pointer select-none whitespace-nowrap px-2 py-3 text-left transition-colors hover:text-foreground" onClick={() => handleSort('stock')}>
                                        <div className="flex items-center justify-start gap-1">
                                            <span>Estoque</span>
                                            <SortArrow active={sortField === 'stock'} direction={sortDirection} />
                                        </div>
                                    </TableHead>
                                )}
                                {visibleColumns.cost && (
                                    <TableHead className="w-[96px] min-w-[96px] cursor-pointer select-none whitespace-nowrap px-2 py-3 text-left transition-colors hover:text-foreground" onClick={() => handleSort('cost')}>
                                        <div className="flex items-center justify-start gap-1">
                                            <span>Custo</span>
                                            <SortArrow active={sortField === 'cost'} direction={sortDirection} />
                                        </div>
                                    </TableHead>
                                )}
                                {visibleColumns.cmv && (
                                    <TableHead className="w-[120px] min-w-[100px] cursor-pointer select-none whitespace-nowrap px-2 py-3 text-left transition-colors hover:text-foreground" onClick={() => handleSort('cmv')}>
                                        <div className="flex items-center justify-start gap-1">
                                            <span>CMV</span>
                                            <SortArrow active={sortField === 'cmv'} direction={sortDirection} />
                                        </div>
                                    </TableHead>
                                )}
                                {visibleColumns.status && (
                                    <TableHead className="w-[88px] min-w-[88px] cursor-pointer select-none whitespace-nowrap px-2 py-3 text-left transition-colors hover:text-foreground" onClick={() => handleSort('status')}>
                                        <div className="flex items-center justify-start gap-1">
                                            <span>Saúde</span>
                                            <SortArrow active={sortField === 'status'} direction={sortDirection} />
                                        </div>
                                    </TableHead>
                                )}
                                <TableHead className="w-10 px-1.5 py-3 text-left"></TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody className="divide-y divide-border/70">
                            {paginatedProducts.map((p) => {
                                return (
                                    <TableRow key={p.sku}
                                            className={cn(
                                                "group transition-colors hover:bg-muted/40",
                                                p.isHidden && "opacity-50"
                                            )}
                                        >
                                            {/* Product Column (Thumbnail + Name + SKU) */}
                                            {visibleColumns.product && (
                                                <TableCell className="px-2 py-2.5">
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
                                                                className="block truncate text-xs font-medium text-foreground hover:underline"
                                                            >
                                                                {p.name}
                                                            </Link>
                                                            <div className="flex items-center gap-1.5 mt-0.5">
                                                                <span className="text-[11px] text-muted-foreground">
                                                                    {p.sku}
                                                                </span>
                                                                {p.isVirtualKit && (
                                                                    <Badge
                                                                        variant="secondary"
                                                                        size="xs"
                                                                        title="Kit virtual: não soma nos totais físicos de estoque/CMV"
                                                                    >
                                                                        Kit virtual
                                                                    </Badge>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </TableCell>
                                            )}

                                            {/* Category / Group */}
                                            {visibleColumns.group && (
                                                <TableCell className="px-2 py-2.5 text-muted-foreground text-xs font-normal whitespace-nowrap">
                                                    {p.group}
                                                </TableCell>
                                            )}

                                            {visibleColumns.category && (
                                                <TableCell className="whitespace-nowrap px-2 py-2.5 text-muted-foreground text-xs">
                                                    —
                                                </TableCell>
                                            )}

                                            {/* Estoque */}
                                            {visibleColumns.stock && (
                                                <TableCell className={cn("px-2 py-2.5 text-left font-medium text-xs tabular-nums", p.isVirtualKit ? "text-muted-foreground" : "text-foreground")} title={p.isVirtualKit ? "Disponibilidade derivada dos componentes (não soma no Volume Físico)" : undefined}>
                                                    {fmt(p.stock)}
                                                    <span className="text-muted-foreground text-[11px] font-normal ml-0.5">un</span>
                                                </TableCell>
                                            )}

                                            {/* Custo Unitário do Produto */}
                                            {visibleColumns.cost && (
                                                <TableCell className="px-2 py-2.5 text-left font-medium text-foreground text-xs tabular-nums">
                                                    <span className="text-muted-foreground font-normal mr-1">R$</span>
                                                    {new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(p.cost)}
                                                </TableCell>
                                            )}

                                            {/* CMV (Total) */}
                                            {visibleColumns.cmv && (
                                                <TableCell className={cn("px-2 py-2.5 text-left font-medium text-xs tabular-nums", p.isVirtualKit ? "text-muted-foreground" : "text-foreground")} title={p.isVirtualKit ? "Kit virtual: não soma no CMV total em estoque" : undefined}>
                                                    <span className="text-muted-foreground font-normal mr-1">R$</span>
                                                    {new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(p.cost * p.stock)}
                                                </TableCell>
                                            )}

                                            {/* Saúde Badges */}
                                            {visibleColumns.status && (
                                                <TableCell className="whitespace-nowrap px-2 py-2.5 text-left">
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
                                                </TableCell>
                                            )}

                                            {/* Action Menu ··· */}
                                            <TableCell className="px-1.5 py-2.5 text-left">
                                                <div className="flex items-center justify-start gap-1">
                                                    <Link
                                                        href={`/operacoes/inventario/${encodeURIComponent(p.sku)}`}
                                                        className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted/60 rounded-lg transition-colors"
                                                        title="Ver Detalhes"
                                                    >
                                                        <MoreHorizontal className="w-4 h-4" />
                                                    </Link>
                                                </div>
                                            </TableCell>
                                    </TableRow>
                                )
                            })}

                            {filteredProducts.length === 0 && (
                                <TableRow>
                                    <TableCell colSpan={1 + Object.values(visibleColumns).filter(Boolean).length} className="p-6">
                                        <EmptyState
                                            size="sm"
                                            title="Nenhum produto encontrado"
                                            description="Tente ajustar os filtros por grupo, status de estoque ou termo de pesquisa."
                                        />
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                    </div>

                    {/* Mobile Inventory Cards */}
                    <div className="md:hidden divide-y divide-border">
                        {filteredProducts.length === 0 ? (
                            <div className="p-6">
                                <EmptyState
                                    size="sm"
                                    title="Nenhum produto encontrado"
                                    description="Tente ajustar os filtros por grupo, status de estoque ou termo de pesquisa."
                                />
                            </div>
                        ) : (
                            paginatedProducts.map((p) => {
                                const skuHref = `/operacoes/inventario/${encodeURIComponent(p.sku)}`
                                return (
                                    <div
                                        key={`mob-inv-${p.sku}`}
                                        className={cn(
                                            "p-3.5 space-y-3",
                                            p.isHidden && "opacity-60"
                                        )}
                                    >
                                        <div className="flex items-start justify-between gap-2.5">
                                            <div className="flex items-start gap-3 min-w-0 flex-1">
                                                <Link href={skuHref} className="shrink-0">
                                                    <ProductThumbnail
                                                        src={p.imageUrl}
                                                        alt={p.name}
                                                        size="md"
                                                    />
                                                </Link>
                                                <div className="min-w-0 flex-1">
                                                    <Link
                                                        href={skuHref}
                                                        className="block text-xs font-semibold leading-snug text-foreground line-clamp-2 hover:underline"
                                                    >
                                                        {p.name}
                                                    </Link>
                                                    <div className="mt-0.5 flex items-center gap-1.5">
                                                        <span className="font-mono text-[11px] text-muted-foreground truncate">
                                                            {p.sku}
                                                        </span>
                                                        {p.isVirtualKit && (
                                                            <Badge variant="secondary" size="xs">
                                                                Kit virtual
                                                            </Badge>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>

                                            {p.status === 'Ruptura' ? (
                                                <Badge variant="danger" size="sm" className="shrink-0">
                                                    Ruptura
                                                </Badge>
                                            ) : p.status === 'Alto Risco' ? (
                                                <Badge variant="warning" size="sm" className="shrink-0">
                                                    Alto Risco
                                                </Badge>
                                            ) : p.status === 'Excesso' ? (
                                                <Badge variant="info" size="sm" className="shrink-0">
                                                    Excesso
                                                </Badge>
                                            ) : (
                                                <Badge variant="success" size="sm" className="shrink-0">
                                                    Equilibrado
                                                </Badge>
                                            )}
                                        </div>

                                        <div className="grid grid-cols-3 gap-2 rounded-lg border border-border/60 bg-zinc-50/60 dark:bg-zinc-900/40 p-2.5 text-xs">
                                            <div>
                                                <span className="block text-[11px] text-muted-foreground">Estoque</span>
                                                <span className="font-medium tabular-nums text-foreground">
                                                    {fmt(p.stock)} un
                                                </span>
                                            </div>
                                            <div>
                                                <span className="block text-[11px] text-muted-foreground">Custo</span>
                                                <span className="font-medium tabular-nums text-foreground">
                                                    {fmtMoney(p.cost)}
                                                </span>
                                            </div>
                                            <div>
                                                <span className="block text-[11px] text-muted-foreground">CMV</span>
                                                <span className="font-medium tabular-nums text-foreground">
                                                    {fmtMoney(p.cost * p.stock)}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="flex items-center justify-between gap-2 text-[11px]">
                                            <span className="text-muted-foreground truncate">
                                                Grupo: <strong className="font-medium text-foreground">{p.group}</strong>
                                            </span>
                                            <Link
                                                href={skuHref}
                                                className="font-medium text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
                                            >
                                                Abrir ficha do SKU →
                                            </Link>
                                        </div>
                                    </div>
                                )
                            })
                        )}
                    </div>
            </DataTableShell>

            {/* DRAWER / SLIDE-OUT PANEL PARA GRUPOS COMERCIAIS */}
            {isDrawerOpen && (
                <ManageGroupsDrawer open={true} onOpenChange={setIsDrawerOpen} />
            )}
        </PageShell>
    )
}
