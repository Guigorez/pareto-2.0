'use client'

import React, { useState, useMemo } from "react"
import { Search, Loader2, AlertTriangle, AlertCircle, Eye, EyeOff, FolderTree, Settings2, Plus, X, Package, MoreVertical } from "lucide-react"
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

    // Transformation & Logic
    const PRODUCTS_SORTED = useMemo(() => {
        if (!catalogItems) return []
        
        return catalogItems.map((catItem) => {
            const invItem = inventoryItems?.find(i => i.sku === catItem.product_sku)
            
            const salesPeriod30d = invItem?.sales_period || 0
            const stock = catItem.quantity || 0
            const dailySales = salesPeriod30d / 30
            const isOutOfStock = stock === 0
            const hasLowStock = stock > 0 && stock < (dailySales * 15) // Example logic

            return {
                id: invItem?.material_id || 0,
                sku: catItem.product_sku,
                name: catItem.display_name || catItem.erp_name || "Produto sem nome",
                stock: stock,
                sales30d: salesPeriod30d,
                dailySales: dailySales,
                leadTime: invItem?.leadTime || 45,
                status: isOutOfStock ? 'Ruptura' : hasLowStock ? 'Risco' : 'Equilibrado',
                abc: invItem?.abc || 'C',
                cost: catItem.cost_price || 0,
                group: catItem.product_group_name || 'Individual',
                isHidden: catItem.is_hidden,
                imageUrl: catItem.image_url,
                transitQty: invItem?.transit_qty || 0
            }
        })
    }, [inventoryItems, catalogItems])

    const filteredProducts = PRODUCTS_SORTED.filter(p => {
        if (!showHidden && p.isHidden) return false;
        
        if (searchTerm) {
            const term = searchTerm.toLowerCase()
            if (!p.name.toLowerCase().includes(term) && !p.sku.toLowerCase().includes(term)) {
                return false
            }
        }
        return true
    })

    const totalSkus = PRODUCTS_SORTED.filter(p => !p.isHidden).length
    const totalStockUnits = PRODUCTS_SORTED.filter(p => !p.isHidden).reduce((acc, p) => acc + p.stock, 0)

    const fmt = (n: number) => new Intl.NumberFormat('pt-BR').format(n)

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
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900">Inventário & Estratégia</h1>
                    <p className="text-sm text-slate-500 mt-1">Gerencie produtos, portfólio e avalie a saúde operacional do estoque.</p>
                </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                {/* KPIs */}
                <div className="grid grid-cols-1 md:grid-cols-2 border-b border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#050505]">
                    <div className="p-6 border-r border-b md:border-b-0 border-slate-200 dark:border-white/[0.08]">
                        <p className="text-slate-500 dark:text-white/50 text-[10px] font-mono uppercase mb-2">Catálogo Ativo</p>
                        <p className="text-3xl font-bold tabular-nums tracking-tighter text-slate-900 dark:text-[#ededed]">
                            {fmt(totalSkus)} <span className="text-slate-400 dark:text-white/40 text-base font-normal">SKUs</span>
                        </p>
                    </div>
                    <div className="p-6">
                        <p className="text-slate-500 dark:text-white/50 text-[10px] font-mono uppercase mb-2">Volume Físico</p>
                        <p className="text-3xl font-bold tabular-nums tracking-tighter text-slate-900 dark:text-[#ededed]">
                            {fmt(totalStockUnits)} <span className="text-slate-400 dark:text-white/40 text-base font-normal">UN</span>
                        </p>
                    </div>
                </div>

                {/* Toolbar */}
                <div className="px-6 py-4 border-b border-slate-200 bg-white flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="relative w-full md:w-80">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Buscar por nome ou SKU..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-4 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-300 focus:ring-1 focus:ring-slate-200 transition-colors font-mono"
                        />
                    </div>

                    <div className="flex items-center gap-6 mt-4 md:mt-0">
                        {/* PRODUTOS OCULTOS - TOGGLE */}
                        <label className="flex items-center gap-2 cursor-pointer group">
                            <div className="relative">
                                <input type="checkbox" className="sr-only" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} />
                                <div className={`block w-10 h-6 rounded-full transition-colors ${showHidden ? 'bg-blue-600' : 'bg-slate-300 dark:bg-white/20'}`}></div>
                                <div className={`absolute left-1 top-1 bg-white w-4 h-4 rounded-full transition-transform ${showHidden ? 'translate-x-4' : 'translate-x-0'}`}></div>
                            </div>
                            <span className="text-sm text-slate-600 dark:text-white/60 group-hover:text-slate-900 dark:group-hover:text-white transition-colors flex items-center gap-1.5">
                                {showHidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                                Ocultos
                            </span>
                        </label>

                        <div className="w-px h-6 bg-slate-200 dark:bg-white/10 hidden md:block"></div>

                        {/* GERENCIAR GRUPOS - BOTAO */}
                        <button 
                            onClick={() => setIsDrawerOpen(true)}
                            className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-white/80 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                        >
                            <FolderTree className="w-4 h-4" />
                            Gerenciar Grupos
                        </button>
                    </div>
                </div>

                {/* Table */}
                <div className="w-full overflow-x-auto">
                    <table className="w-full text-left border-collapse font-sans">
                        <thead>
                            <tr className="border-b border-slate-200 text-[10px] text-slate-500 bg-slate-50 uppercase font-mono tracking-widest">
                                <th className="px-6 py-3 font-normal">Produto / SKU</th>
                                <th className="px-4 py-3 font-normal">Grupo</th>
                                <th className="px-4 py-3 font-normal text-center">Saúde</th>
                                <th className="px-4 py-3 font-normal text-right">Saldo Físico</th>
                                <th className="px-4 py-3 font-normal text-right">CMV (Total)</th>
                                <th className="px-4 py-3 font-normal text-right w-12"></th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredProducts.map((p) => {
                                const coverage = p.dailySales > 0 ? p.stock / p.dailySales : 999;
                                const isRisk = coverage < p.leadTime || p.stock === 0;
                                const isOverstock = coverage > 180;
                                const isExpanded = selectedProduct?.sku === p.sku;

                                return (
                                    <React.Fragment key={p.sku}>
                                        <tr 
                                            className={cn(
                                                "border-b transition-colors cursor-pointer group",
                                                isExpanded ? "bg-slate-50/80 border-slate-200 dark:bg-slate-900/50 dark:border-white/10" : "border-slate-100 hover:bg-slate-50/50",
                                                p.isHidden && "opacity-60 bg-slate-50/50"
                                            )}
                                            onClick={() => setSelectedProduct(isExpanded ? null : p)}
                                        >
                                            <td className="px-6 py-3.5">
                                                <div className="flex items-center gap-2">
                                                    <p className="text-sm font-bold text-slate-900 truncate max-w-[200px] md:max-w-[400px]">{p.name}</p>
                                                    {p.isHidden && (
                                                        <span className="text-[9px] uppercase font-bold tracking-wider bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded">Oculto</span>
                                                    )}
                                                </div>
                                                <p className="text-[10px] font-mono text-slate-400 mt-0.5">{p.sku}</p>
                                            </td>
                                            <td className="px-4 py-3.5">
                                                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium bg-blue-50 text-blue-700 border border-blue-200">
                                                    <FolderTree className="w-3 h-3" />
                                                    {p.group}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3.5 text-center">
                                                {p.stock === 0 ? (
                                                    <span className="text-rose-500 text-xs font-mono font-bold flex items-center justify-center gap-1">
                                                        Ruptura <AlertTriangle className="w-3 h-3" />
                                                    </span>
                                                ) : isRisk ? (
                                                    <span className="text-amber-500 text-xs font-mono font-bold">Alto Risco</span>
                                                ) : isOverstock ? (
                                                    <span className="text-blue-500 text-xs font-mono font-bold">Excesso</span>
                                                ) : (
                                                    <span className="text-emerald-500 text-xs font-mono font-bold">Equilibrado</span>
                                                )}
                                            </td>
                                            <td className={cn(
                                                "px-4 py-3.5 text-right font-mono tabular-nums text-sm",
                                                p.stock === 0 ? "text-slate-400" : "text-slate-700"
                                            )}>
                                                {fmt(p.stock)}<span className="text-slate-400 text-xs ml-0.5">un</span>
                                            </td>
                                            <td className="px-4 py-3.5 text-right">
                                                <p className="text-sm font-mono text-slate-700">
                                                    <span className="text-xs text-slate-400 mr-0.5">R$</span>
                                                    {new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(p.cost * p.stock)}
                                                </p>
                                            </td>
                                            <td className="px-4 py-3.5 text-right w-12">
                                                <button
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        toggleVisibilityMutation.mutate({ productSku: p.sku, isHidden: !p.isHidden });
                                                    }}
                                                    title={p.isHidden ? "Mostrar produto" : "Ocultar produto"}
                                                    disabled={toggleVisibilityMutation.isPending}
                                                    className="p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900 rounded-md opacity-0 group-hover:opacity-100 transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                                                >
                                                    {p.isHidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                                                </button>
                                            </td>
                                        </tr>
                                        {isExpanded && (
                                            <tr className="border-b border-slate-200 dark:border-white/10">
                                                <td colSpan={6} className="p-0">
                                                    <ProductQuickView product={p} />
                                                </td>
                                            </tr>
                                        )}
                                    </React.Fragment>
                                );
                            })}
                            {filteredProducts.length === 0 && (
                                <tr>
                                    <td colSpan={6} className="px-6 py-12 text-center text-slate-500 text-sm font-mono">
                                        Nenhum produto encontrado.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* DRAWER / SLIDE-OUT PANEL PARA GRUPOS COMERCIAIS */}
            <ManageGroupsDrawer open={isDrawerOpen} onOpenChange={setIsDrawerOpen} />
        </div>
    )
}
