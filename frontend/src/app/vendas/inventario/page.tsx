'use client'

import React, { useState, useMemo } from "react"
import Link from "next/link"
import { 
    Search, 
    Loader2, 
    AlertTriangle, 
    AlertCircle, 
    Eye, 
    EyeOff, 
    FolderTree, 
    Package, 
    ListFilter, 
    Columns3, 
    Star, 
    ChevronsUpDown, 
    MoreHorizontal, 
    ChevronLeft, 
    ChevronRight,
    Check
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useSearchParams, useRouter } from "next/navigation"

import { useInventory } from "@/hooks/use-inventory"
import { useProductProfileCatalog, useProductGroups, useToggleProductVisibility } from "@/hooks/use-product-profile"
import { ProductQuickView } from "@/components/modules/inventory/ProductQuickView"
import { ManageGroupsDrawer } from "@/components/modules/inventory/ManageGroupsDrawer"

export default function InventoryPage() {
    const searchParams = useSearchParams()
    const router = useRouter()
    
    const { data: inventoryItems, isLoading: isInvLoading, error: invError } = useInventory(500)
    const { data: catalogItems, isLoading: isCatLoading, error: catError } = useProductProfileCatalog('', true)
    const { data: groups } = useProductGroups()
    const toggleVisibilityMutation = useToggleProductVisibility()

    const isLoading = isInvLoading || isCatLoading
    const error = invError || catError

    // Filters & UI State
    const [searchTerm, setSearchTerm] = useState<string>("")
    const [selectedProduct, setSelectedProduct] = useState<any>(null)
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
    const [selectedSkus, setSelectedSkus] = useState<string[]>([])
    const [sortField, setSortField] = useState<string>('name')
    const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc')

    // Transformation & Logic
    const PRODUCTS_SORTED = useMemo(() => {
        if (!catalogItems) return []
        
        return catalogItems.map((catItem) => {
            const invItem = inventoryItems?.find(i => i.sku === catItem.product_sku)
            
            const salesPeriod30d = invItem?.sales_period || 0
            const stock = catItem.quantity || 0
            const dailySales = salesPeriod30d / 30
            const leadTime = invItem?.leadTime || 45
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
                group: catItem.product_group_name || 'Individual',
                isHidden: catItem.is_hidden,
                imageUrl: catItem.image_url,
                qcScore: catItem.qc_score != null ? String(catItem.qc_score) : '4.8',
                transitQty: invItem?.transit_qty || 0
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
            let valA = a[sortField as keyof typeof a]
            let valB = b[sortField as keyof typeof b]
            if (typeof valA === 'string') {
                return sortDirection === 'asc' 
                    ? (valA as string).localeCompare(valB as string) 
                    : (valB as string).localeCompare(valA as string)
            }
            return sortDirection === 'asc' ? Number(valA || 0) - Number(valB || 0) : Number(valB || 0) - Number(valA || 0)
        })
    }, [filteredProducts, sortField, sortDirection])

    const totalPages = Math.ceil(sortedProducts.length / pageSize) || 1
    const startIndex = (currentPage - 1) * pageSize
    const paginatedProducts = sortedProducts.slice(startIndex, startIndex + pageSize)

    const handleSort = (field: string) => {
        if (sortField === field) {
            setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc')
        } else {
            setSortField(field)
            setSortDirection('asc')
        }
    }

    const toggleSelectAll = () => {
        if (selectedSkus.length === paginatedProducts.length) {
            setSelectedSkus([])
        } else {
            setSelectedSkus(paginatedProducts.map(p => p.sku))
        }
    }

    const toggleSelectRow = (sku: string) => {
        setSelectedSkus(prev => 
            prev.includes(sku) ? prev.filter(s => s !== sku) : [...prev, sku]
        )
    }

    const isAllSelected = paginatedProducts.length > 0 && paginatedProducts.every(p => selectedSkus.includes(p.sku))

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
        <div className="space-y-6 animate-in fade-in duration-500">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-2xl md:text-[26px] font-bold tracking-tight text-slate-950 dark:text-white">Inventário & Estratégia</h1>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Gerencie produtos, portfólio e avalie a saúde operacional do estoque.</p>
                </div>
            </div>

            {/* 4 Separated KPI Cards - Clean without trend badges */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                
                {/* 1. Catálogo Ativo */}
                <div className="bg-white dark:bg-[#121214] border border-slate-200/90 dark:border-white/10 rounded-[18px] overflow-hidden shadow-xs">
                    <div className="px-5 pt-4 pb-3.5 bg-slate-50/90 dark:bg-white/[0.04] border-b border-slate-200/70 dark:border-white/10">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Catálogo Ativo</h3>
                    </div>
                    <div className="px-5 py-4 flex items-center bg-white dark:bg-[#121214]">
                        <span className="text-[26px] md:text-[28px] font-bold tracking-tight text-slate-950 dark:text-white leading-none">
                            {fmt(totalSkus)}
                        </span>
                    </div>
                </div>

                {/* 2. Volume Físico */}
                <div className="bg-white dark:bg-[#121214] border border-slate-200/90 dark:border-white/10 rounded-[18px] overflow-hidden shadow-xs">
                    <div className="px-5 pt-4 pb-3.5 bg-slate-50/90 dark:bg-white/[0.04] border-b border-slate-200/70 dark:border-white/10">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Volume Físico</h3>
                    </div>
                    <div className="px-5 py-4 flex items-center bg-white dark:bg-[#121214]">
                        <span className="text-[26px] md:text-[28px] font-bold tracking-tight text-slate-950 dark:text-white leading-none">
                            {fmt(totalStockUnits)}
                        </span>
                    </div>
                </div>

                {/* 3. CMV */}
                <div className="bg-white dark:bg-[#121214] border border-slate-200/90 dark:border-white/10 rounded-[18px] overflow-hidden shadow-xs">
                    <div className="px-5 pt-4 pb-3.5 bg-slate-50/90 dark:bg-white/[0.04] border-b border-slate-200/70 dark:border-white/10">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">CMV</h3>
                    </div>
                    <div className="px-5 py-4 flex items-center bg-white dark:bg-[#121214]">
                        <span className="text-[26px] md:text-[28px] font-bold tracking-tight text-slate-950 dark:text-white leading-none">
                            {fmtMoney(totalStockValue)}
                        </span>
                    </div>
                </div>

                {/* 4. Vendas (30 dias) */}
                <div className="bg-white dark:bg-[#121214] border border-slate-200/90 dark:border-white/10 rounded-[18px] overflow-hidden shadow-xs">
                    <div className="px-5 pt-4 pb-3.5 bg-slate-50/90 dark:bg-white/[0.04] border-b border-slate-200/70 dark:border-white/10">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Vendas (30 dias)</h3>
                    </div>
                    <div className="px-5 py-4 flex items-center bg-white dark:bg-[#121214]">
                        <span className="text-[26px] md:text-[28px] font-bold tracking-tight text-slate-950 dark:text-white leading-none">
                            {totalSalesRevenue > 0 ? fmtMoney(totalSalesRevenue) : `${fmt(totalSales30d)} un`}
                        </span>
                    </div>
                </div>

            </div>

            {/* Table Container (Separated & Styled per Reference) */}
            <div className="bg-white dark:bg-[#121214] border border-slate-200/90 dark:border-white/10 rounded-[18px] overflow-hidden shadow-xs">
                
                {/* Top Toolbar */}
                <div className="px-5 py-4 border-b border-slate-100 dark:border-white/5 flex flex-wrap items-center justify-between gap-3.5">
                    
                    {/* Left Actions & Search */}
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="relative w-64 sm:w-80">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                            <input
                                type="text"
                                placeholder="Buscar por nome ou SKU..."
                                value={searchTerm}
                                onChange={(e) => {
                                    setSearchTerm(e.target.value)
                                    setCurrentPage(1)
                                }}
                                className="w-full bg-slate-50/80 dark:bg-slate-900/80 border border-slate-200/90 dark:border-white/10 rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-slate-300 dark:focus:border-white/20 transition-colors font-mono"
                            />
                        </div>

                        {/* PRODUTOS OCULTOS - TOGGLE */}
                        <label className="flex items-center gap-2 cursor-pointer group ml-1">
                            <div className="relative">
                                <input type="checkbox" className="sr-only" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} />
                                <div className={`block w-8 h-4.5 rounded-full transition-colors ${showHidden ? 'bg-black dark:bg-white' : 'bg-slate-200 dark:bg-white/20'}`}></div>
                                <div className={`absolute left-0.5 top-0.5 bg-white dark:bg-black w-3.5 h-3.5 rounded-full transition-transform ${showHidden ? 'translate-x-3.5' : 'translate-x-0'}`}></div>
                            </div>
                            <span className="text-xs text-slate-600 dark:text-white/60 group-hover:text-slate-900 dark:group-hover:text-white transition-colors flex items-center gap-1">
                                {showHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                                Ocultos
                            </span>
                        </label>
                    </div>

                    {/* Right Actions */}
                    <div className="flex items-center gap-2.5">
                        <button 
                            onClick={() => setIsDrawerOpen(true)}
                            className="border border-slate-200/90 dark:border-white/15 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 shadow-2xs transition-colors"
                        >
                            <FolderTree className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                            Gerenciar Grupos
                        </button>

                        {/* COLUNAS SELECTOR DROPDOWN */}
                        <div className="relative">
                            <button 
                                onClick={() => setIsColumnsDropdownOpen(!isColumnsDropdownOpen)}
                                className={cn(
                                    "border px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs",
                                    isColumnsDropdownOpen 
                                        ? "border-slate-400 dark:border-white/40 bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white" 
                                        : "border-slate-200/90 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5"
                                )}
                            >
                                <Columns3 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                                Colunas
                            </button>

                            {isColumnsDropdownOpen && (
                                <>
                                    <div 
                                        className="fixed inset-0 z-20" 
                                        onClick={() => setIsColumnsDropdownOpen(false)} 
                                    />
                                    <div className="absolute right-0 mt-1.5 w-44 bg-white dark:bg-[#18181b] border border-slate-200/90 dark:border-white/10 rounded-2xl shadow-xl p-1.5 z-30 animate-in fade-in zoom-in-95 duration-150">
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
                                                className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 rounded-xl transition-colors select-none"
                                            >
                                                <span>{col.label}</span>
                                                {visibleColumns[col.key] && (
                                                    <Check className="w-3.5 h-3.5 text-slate-900 dark:text-white stroke-[2.5]" />
                                                )}
                                            </button>
                                        ))}
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </div>

                {/* Table */}
                <div className="w-full overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                        <thead>
                            <tr className="border-b border-slate-100 dark:border-white/5 text-slate-600 dark:text-slate-400 font-medium">
                                <th className="px-4 py-3.5 w-10 text-center">
                                    <input 
                                        type="checkbox" 
                                        checked={isAllSelected}
                                        onChange={toggleSelectAll}
                                        className="rounded border-slate-300 dark:border-white/20 text-black focus:ring-0 cursor-pointer"
                                    />
                                </th>
                                {visibleColumns.product && (
                                    <th className="px-4 py-3.5 cursor-pointer select-none hover:text-slate-900 dark:hover:text-white" onClick={() => handleSort('name')}>
                                        <div className="flex items-center gap-1">
                                            <span>Produto / SKU</span>
                                            <ChevronsUpDown className="w-3 h-3 text-slate-400" />
                                        </div>
                                    </th>
                                )}
                                {visibleColumns.group && (
                                    <th className="px-4 py-3.5 cursor-pointer select-none hover:text-slate-900 dark:hover:text-white" onClick={() => handleSort('group')}>
                                        <div className="flex items-center gap-1">
                                            <span>Grupo</span>
                                            <ChevronsUpDown className="w-3 h-3 text-slate-400" />
                                        </div>
                                    </th>
                                )}
                                {visibleColumns.stock && (
                                    <th className="px-4 py-3.5 cursor-pointer select-none hover:text-slate-900 dark:hover:text-white text-right" onClick={() => handleSort('stock')}>
                                        <div className="flex items-center justify-end gap-1">
                                            <span>Saldo Físico</span>
                                            <ChevronsUpDown className="w-3 h-3 text-slate-400" />
                                        </div>
                                    </th>
                                )}
                                {visibleColumns.cost && (
                                    <th className="px-4 py-3.5 cursor-pointer select-none hover:text-slate-900 dark:hover:text-white text-right" onClick={() => handleSort('cost')}>
                                        <div className="flex items-center justify-end gap-1">
                                            <span>Custo</span>
                                            <ChevronsUpDown className="w-3 h-3 text-slate-400" />
                                        </div>
                                    </th>
                                )}
                                {visibleColumns.cmv && (
                                    <th className="px-4 py-3.5 cursor-pointer select-none hover:text-slate-900 dark:hover:text-white text-right" onClick={() => handleSort('cmv')}>
                                        <div className="flex items-center justify-end gap-1">
                                            <span>CMV</span>
                                            <ChevronsUpDown className="w-3 h-3 text-slate-400" />
                                        </div>
                                    </th>
                                )}
                                {visibleColumns.status && (
                                    <th className="px-4 py-3.5 cursor-pointer select-none hover:text-slate-900 dark:hover:text-white text-center" onClick={() => handleSort('status')}>
                                        <div className="flex items-center justify-center gap-1">
                                            <span>Saúde</span>
                                            <ChevronsUpDown className="w-3 h-3 text-slate-400" />
                                        </div>
                                    </th>
                                )}
                                <th className="px-4 py-3.5 w-12 text-center"></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                            {paginatedProducts.map((p) => {
                                const isSelected = selectedSkus.includes(p.sku)
                                const isExpanded = selectedProduct?.sku === p.sku
                                const activeColCount = 2 + Object.values(visibleColumns).filter(Boolean).length
                                
                                return (
                                    <React.Fragment key={p.sku}>
                                        <tr 
                                            className={cn(
                                                "transition-colors hover:bg-slate-50/70 dark:hover:bg-white/[0.02]",
                                                isSelected && "bg-slate-50/60 dark:bg-white/[0.03]",
                                                isExpanded && "bg-slate-50 dark:bg-white/[0.04]",
                                                p.isHidden && "opacity-50"
                                            )}
                                        >
                                            {/* Checkbox */}
                                            <td className="px-4 py-3.5 text-center">
                                                <input 
                                                    type="checkbox" 
                                                    checked={isSelected}
                                                    onChange={() => toggleSelectRow(p.sku)}
                                                    className="rounded border-slate-300 dark:border-white/20 text-black focus:ring-0 cursor-pointer"
                                                />
                                            </td>

                                            {/* Product Column (Thumbnail + Name + SKU) */}
                                            {visibleColumns.product && (
                                                <td className="px-4 py-3.5">
                                                    <div className="flex items-center gap-3">
                                                        {/* Square Product Thumbnail */}
                                                        <Link 
                                                            href={`/vendas/inventario/${p.sku}`}
                                                            className="w-10 h-10 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-white/10 shrink-0 flex items-center justify-center group"
                                                        >
                                                            {p.imageUrl ? (
                                                                <img 
                                                                    src={p.imageUrl} 
                                                                    alt={p.name} 
                                                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200" 
                                                                />
                                                            ) : (
                                                                <Package className="w-5 h-5 text-slate-400" />
                                                            )}
                                                        </Link>

                                                        {/* Name and SKU */}
                                                        <div className="min-w-0 max-w-[220px] sm:max-w-[320px]">
                                                            <Link 
                                                                href={`/vendas/inventario/${p.sku}`}
                                                                className="text-xs md:text-sm font-semibold text-slate-900 dark:text-white truncate block hover:underline"
                                                            >
                                                                {p.name}
                                                            </Link>
                                                            <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                                                                {p.sku}
                                                            </p>
                                                        </div>
                                                    </div>
                                                </td>
                                            )}

                                            {/* Category / Group */}
                                            {visibleColumns.group && (
                                                <td className="px-4 py-3.5 text-slate-700 dark:text-slate-300 text-xs font-normal">
                                                    {p.group}
                                                </td>
                                            )}

                                            {/* Saldo Físico */}
                                            {visibleColumns.stock && (
                                                <td className="px-4 py-3.5 font-medium text-slate-900 dark:text-white text-xs font-mono text-right">
                                                    {fmt(p.stock)}
                                                    <span className="text-slate-400 dark:text-slate-500 text-[11px] font-normal ml-0.5">un</span>
                                                </td>
                                            )}

                                            {/* Custo Unitário do Produto */}
                                            {visibleColumns.cost && (
                                                <td className="px-4 py-3.5 font-medium text-slate-900 dark:text-white text-xs font-mono text-right">
                                                    <span className="text-slate-400 dark:text-slate-500 font-normal mr-1">R$</span>
                                                    {new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(p.cost)}
                                                </td>
                                            )}

                                            {/* CMV (Total) */}
                                            {visibleColumns.cmv && (
                                                <td className="px-4 py-3.5 font-medium text-slate-900 dark:text-white text-xs font-mono text-right">
                                                    <span className="text-slate-400 dark:text-slate-500 font-normal mr-1">R$</span>
                                                    {new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(p.cost * p.stock)}
                                                </td>
                                            )}

                                            {/* Saúde (Pill Badges com as cores de Excesso, Alto Risco, Equilibrado, Ruptura) */}
                                            {visibleColumns.status && (
                                                <td className="px-4 py-3.5 text-center">
                                                    {p.status === 'Ruptura' ? (
                                                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-rose-50/70 text-rose-600 border border-rose-400/80 dark:bg-rose-950/30 dark:text-rose-400 dark:border-rose-400/70">
                                                            Ruptura
                                                        </span>
                                                    ) : p.status === 'Alto Risco' ? (
                                                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50/70 text-amber-600 border border-amber-400/80 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-500/60">
                                                            Alto Risco
                                                        </span>
                                                    ) : p.status === 'Excesso' ? (
                                                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-blue-50/70 text-blue-600 border border-blue-400/80 dark:bg-blue-950/30 dark:text-blue-400 dark:border-blue-400/70">
                                                            Excesso
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50/70 text-emerald-600 border border-emerald-500/80 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-500/60">
                                                            Equilibrado
                                                        </span>
                                                    )}
                                                </td>
                                            )}

                                            {/* Action Menu ··· */}
                                            <td className="px-4 py-3.5 text-center">
                                                <div className="flex items-center justify-center gap-1">
                                                    <Link
                                                        href={`/vendas/inventario/${p.sku}`}
                                                        className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 rounded-lg transition-colors"
                                                        title="Ver Detalhes"
                                                    >
                                                        <MoreHorizontal className="w-4 h-4" />
                                                    </Link>
                                                </div>
                                            </td>
                                        </tr>

                                        {isExpanded && (
                                            <tr className="border-b border-slate-100 dark:border-white/5">
                                                <td colSpan={activeColCount} className="p-0">
                                                    <ProductQuickView product={p} />
                                                </td>
                                            </tr>
                                        )}
                                    </React.Fragment>
                                )
                            })}

                            {filteredProducts.length === 0 && (
                                <tr>
                                    <td colSpan={2 + Object.values(visibleColumns).filter(Boolean).length} className="px-6 py-12 text-center text-slate-500 dark:text-slate-400 text-xs font-mono">
                                        Nenhum produto encontrado.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Table Footer / Pagination - Pixel-perfect to Reference */}
                <div className="px-5 py-4 border-t border-slate-100 dark:border-white/5 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-400">
                    
                    {/* Rows per page */}
                    <div className="flex items-center gap-2">
                        <span className="text-slate-600 dark:text-slate-400">Rows per page</span>
                        <div className="relative">
                            <button 
                                type="button"
                                onClick={() => setIsPageSizeDropdownOpen(!isPageSizeDropdownOpen)}
                                className={cn(
                                    "border px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs",
                                    isPageSizeDropdownOpen 
                                        ? "border-slate-400 dark:border-white/40 bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white" 
                                        : "border-slate-200/90 dark:border-white/15 bg-white dark:bg-[#18181b] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5"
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
                                    <div className="absolute left-0 bottom-full mb-1.5 w-24 bg-white dark:bg-[#18181b] border border-slate-200/90 dark:border-white/10 rounded-2xl shadow-xl p-1 z-30 animate-in fade-in zoom-in-95 duration-150">
                                        {[5, 10, 25, 50].map((size) => (
                                            <button
                                                key={size}
                                                type="button"
                                                onClick={() => {
                                                    setPageSize(size)
                                                    setCurrentPage(1)
                                                    setIsPageSizeDropdownOpen(false)
                                                }}
                                                className="w-full flex items-center justify-between px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 rounded-xl transition-colors select-none"
                                            >
                                                <span>{size}</span>
                                                {pageSize === size && (
                                                    <Check className="w-3.5 h-3.5 text-slate-900 dark:text-white stroke-[2.5]" />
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
                                disabled={currentPage === 1}
                                className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                                aria-label="Página anterior"
                            >
                                <ChevronLeft className="w-3.5 h-3.5" />
                            </button>

                            {/* Page numbers */}
                            {Array.from({ length: totalPages }, (_, i) => i + 1)
                                .filter(page => page === 1 || page === totalPages || Math.abs(page - currentPage) <= 1)
                                .map((page, idx, arr) => {
                                    const prev = arr[idx - 1]
                                    const showEllipsis = prev && page - prev > 1

                                    return (
                                        <React.Fragment key={page}>
                                            {showEllipsis && <span className="px-1 text-slate-400">...</span>}
                                            <button
                                                onClick={() => setCurrentPage(page)}
                                                className={cn(
                                                    "w-7 h-7 flex items-center justify-center rounded-lg text-xs font-medium transition-colors",
                                                    currentPage === page
                                                        ? "border border-slate-300 dark:border-white/30 bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white font-bold"
                                                        : "border border-transparent hover:bg-slate-50 dark:hover:bg-white/5 text-slate-600 dark:text-slate-400"
                                                )}
                                            >
                                                {page}
                                            </button>
                                        </React.Fragment>
                                    )
                                })}

                            {/* Next button */}
                            <button
                                onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                                disabled={currentPage >= totalPages}
                                className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                                aria-label="Próxima página"
                            >
                                <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    </div>
                </div>

            </div>

            {/* DRAWER / SLIDE-OUT PANEL PARA GRUPOS COMERCIAIS */}
            <ManageGroupsDrawer open={isDrawerOpen} onOpenChange={setIsDrawerOpen} />
        </div>
    )
}
