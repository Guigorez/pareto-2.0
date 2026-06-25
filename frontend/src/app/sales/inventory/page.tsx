'use client'

import { useState, useEffect } from "react"
import { Search, AlertTriangle, Loader2, AlertCircle } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"
import { useSearchParams, useRouter } from "next/navigation"

import { useInventory, useInventoryAnalytics } from "@/hooks/use-inventory"
import { fetchABCXYZAnalysis, ABCXYZProduct } from "@/api/abc-xyz"
import { InventoryAnalyticsDashboard } from "@/components/modules/inventory/analytics/InventoryAnalyticsDashboard"
import { ABCXYZMatrix } from "@/components/modules/inventory/ABCXYZMatrix"
import { ABCXYZTable } from "@/components/modules/inventory/ABCXYZTable"
import { ProductStrategySheet } from "@/components/modules/sales/inventory/ProductStrategySheet"

export default function InventoryPage() {
    const searchParams = useSearchParams()
    const router = useRouter()
    const activeTab = searchParams.get('tab') || 'catalog'
    const { data: inventoryItems, isLoading, error } = useInventory(500)
    const { data: analyticsData } = useInventoryAnalytics()

    // Filters State
    const [searchTerm, setSearchTerm] = useState<string>("")

    // Sheet State
    const [selectedProduct, setSelectedProduct] = useState<any>(null)
    const [isSheetOpen, setIsSheetOpen] = useState(false)

    // ABC/XYZ State
    const [abcXyzData, setAbcXyzData] = useState<ABCXYZProduct[]>([])
    const [isAbcXyzLoading, setIsAbcXyzLoading] = useState(false)
    const [abcXyzFilter, setAbcXyzFilter] = useState<{ abc: string | null; xyz: string | null }>({ abc: null, xyz: null })

    useEffect(() => {
        if (activeTab === 'abc-xyz') {
            setIsAbcXyzLoading(true)
            fetchABCXYZAnalysis()
                .then(setAbcXyzData)
                .catch(console.error)
                .finally(() => setIsAbcXyzLoading(false))
        }
    }, [activeTab])

    // Transformation & Logic
    const PRODUCTS_SORTED = (inventoryItems || []).map((item) => {
        const salesPeriod30d = item.sales_period || 0
        const dailySales = salesPeriod30d / 30 

        return {
            id: item.material_id.toString(),
            name: item.product_name,
            sku: item.sku || "N/A",
            stock: item.quantity,
            cost: item.cost_price,
            price: item.cost_price * 1.5,
            dailySales,
            leadTime: 30,
            abc: 'C' as 'A' | 'B' | 'C',
            totalValue: item.sales_revenue || 0,
            trend: item.trend
        }
    }).sort((a, b) => b.totalValue - a.totalValue)

    // Calculate Global ABC
    const totalInventoryValue = PRODUCTS_SORTED.reduce((acc, p) => acc + p.totalValue, 0)
    let accumulatedValue = 0

    const products = PRODUCTS_SORTED.map(p => {
        accumulatedValue += p.totalValue
        const percentage = totalInventoryValue > 0 ? accumulatedValue / totalInventoryValue : 0

        let abc: 'A' | 'B' | 'C' = 'C'
        if (percentage <= 0.80) abc = 'A'
        else if (percentage <= 0.95) abc = 'B'

        return { ...p, abc }
    })

    // KPI Calculations
    const totalSkus = products.length
    const totalStockUnits = products.reduce((acc, p) => acc + p.stock, 0)
    const totalStockValue = products.reduce((acc, p) => acc + (p.stock * p.cost), 0)

    // Filters Application
    const filteredProducts = products.filter(product => {
        if (searchTerm) {
            const term = searchTerm.toLowerCase()
            if (!product.name.toLowerCase().includes(term) && !product.sku.toLowerCase().includes(term)) {
                return false
            }
        }
        return true
    })

    const handleTabChange = (value: string) => {
        router.push(`/sales/inventory?tab=${value}`)
    }

    const fmt = (v: number) => new Intl.NumberFormat('pt-BR').format(v)
    const fmtBRL = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v)

    if (isLoading) {
        return (
            <div className="flex h-[60vh] w-full items-center justify-center">
                <Loader2 className="h-8 w-8 text-slate-800 animate-spin" />
            </div>
        )
    }
    if (error) {
        return (
            <div className="flex h-[60vh] items-center justify-center p-4">
                <div className="max-w-md bg-red-50 border border-red-200 text-red-700 p-6 rounded-xl flex items-start gap-3">
                    <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
                    <div>
                        <p className="font-bold text-sm mb-1">Erro ao carregar dados</p>
                        <p className="text-xs text-red-600/80">Falha ao conectar com o servidor de inventário.</p>
                    </div>
                </div>
            </div>
        )
    }

    return (
        <div className="space-y-6">
            
            {/* Title & Tabs Navigation */}
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900">Inventário & Estratégia</h1>
                    <p className="text-sm text-slate-500 mt-1">Gerencie produtos, portfólio e avalie a saúde operacional do estoque.</p>
                </div>

                <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full md:w-auto mt-4 md:mt-0">
                    <TabsList variant="line" className="flex justify-start gap-6 border-b border-gray-200/60 pb-px w-auto h-auto bg-transparent p-0">
                        {[
                            { id: 'catalog', label: 'Catálogo' },
                            { id: 'analytics', label: 'Visão Geral' },
                            { id: 'abc-xyz', label: 'Matriz Estratégica' },
                        ].map((tab) => (
                            <TabsTrigger
                                key={tab.id}
                                value={tab.id}
                                className="px-1 pb-3 text-[14px] font-medium transition-colors text-slate-500 hover:text-slate-900 data-[state=active]:text-slate-900 rounded-none bg-transparent shadow-none border-none data-[state=active]:shadow-none data-[state=active]:bg-transparent data-[state=active]:border-none"
                            >
                                {tab.label}
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </Tabs>
            </div>

            {/* Tab 1: Catalog Content */}
            {activeTab === 'catalog' && (
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm animate-in fade-in duration-500">
                    {/* KPIs */}
                    <div className="grid grid-cols-1 md:grid-cols-3 border-b border-slate-200 bg-slate-50">
                        <div className="p-6 border-r border-b md:border-b-0 border-slate-200">
                            <p className="text-slate-500 text-[10px] font-mono uppercase mb-2">Catálogo Ativo</p>
                            <p className="text-3xl font-bold tabular-nums tracking-tighter text-slate-900">
                                {fmt(totalSkus)} <span className="text-slate-400 text-base font-normal">SKUs</span>
                            </p>
                        </div>
                        <div className="p-6 border-r border-b md:border-b-0 border-slate-200">
                            <p className="text-slate-500 text-[10px] font-mono uppercase mb-2">Volume Físico</p>
                            <p className="text-3xl font-bold tabular-nums tracking-tighter text-slate-900">
                                {fmt(totalStockUnits)} <span className="text-slate-400 text-base font-normal">UN</span>
                            </p>
                        </div>
                        <div className="p-6">
                            <p className="text-slate-500 text-[10px] font-mono uppercase mb-2">Capital Imobilizado</p>
                            <p className="text-3xl font-bold tabular-nums tracking-tighter text-emerald-600">
                                {fmtBRL(totalStockValue)}
                            </p>
                        </div>
                    </div>

                    {/* Search + Table Header */}
                    <div className="px-6 py-4 border-b border-slate-200 bg-white flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <h3 className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">Portfólio de Produtos</h3>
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
                    </div>

                    {/* Table */}
                    <div className="w-full overflow-x-auto">
                        <table className="w-full text-left border-collapse font-sans">
                            <thead>
                                <tr className="border-b border-slate-200 text-[10px] text-slate-500 bg-slate-50 uppercase font-mono tracking-widest">
                                    <th className="px-6 py-3 font-normal">Produto / SKU</th>
                                    <th className="px-4 py-3 font-normal text-center">Saúde</th>
                                    <th className="px-4 py-3 font-normal text-right">Saldo Físico</th>
                                    <th className="px-6 py-3 font-normal text-right">Imobilizado</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredProducts.map((p) => {
                                    const coverage = p.dailySales > 0 ? p.stock / p.dailySales : 999;
                                    const isRisk = coverage < p.leadTime || p.stock === 0;
                                    const isOverstock = coverage > 180;

                                    return (
                                        <tr 
                                            key={p.id} 
                                            className="border-b border-slate-100 hover:bg-slate-50/50 transition-colors cursor-pointer"
                                            onClick={() => {
                                                setSelectedProduct(p)
                                                setIsSheetOpen(true)
                                            }}
                                        >
                                            <td className="px-6 py-3.5">
                                                <p className="text-sm font-bold text-slate-900 truncate max-w-[200px] md:max-w-[400px]">{p.name}</p>
                                                <p className="text-[10px] font-mono text-slate-400 mt-0.5">{p.sku}</p>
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
                                            <td className="px-6 py-3.5 text-right font-mono tabular-nums text-sm font-bold text-slate-900">
                                                {fmtBRL(p.stock * p.cost)}
                                            </td>
                                        </tr>
                                    );
                                })}
                                {filteredProducts.length === 0 && (
                                    <tr>
                                        <td colSpan={4} className="px-6 py-12 text-center text-slate-500 text-sm font-mono">
                                            Nenhum produto encontrado.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* Tab 2 & 3: Kept visually simple until we redesign them in the future if requested */}
            {activeTab === 'analytics' && (
                <div className="animate-in fade-in duration-500">
                    <InventoryAnalyticsDashboard />
                </div>
            )}

            {activeTab === 'abc-xyz' && (
                <div className="animate-in fade-in duration-500 bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
                    <div className="mb-8">
                        <h3 className="text-xl font-bold tracking-tight text-slate-900">Matriz Estratégica ABC/XYZ</h3>
                        <p className="text-sm text-slate-500">Classificação por faturamento (ABC) e previsibilidade de demanda (XYZ).</p>
                    </div>

                    {isAbcXyzLoading ? (
                        <div className="h-64 flex items-center justify-center">
                            <span className="text-sm text-slate-500 font-mono">Calculando matriz de inteligência...</span>
                        </div>
                    ) : (
                        <div className="space-y-8">
                            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 overflow-x-auto">
                                <ABCXYZMatrix
                                    data={abcXyzData}
                                    onFilterChange={(abc, xyz) => setAbcXyzFilter({ abc, xyz })}
                                    activeFilters={abcXyzFilter}
                                />
                            </div>
                            <div className="space-y-4">
                                <div className="flex items-center justify-between">
                                    <h4 className="text-xs font-mono text-slate-500 uppercase tracking-tighter">
                                        {abcXyzFilter.abc ? `Produtos ${abcXyzFilter.abc}${abcXyzFilter.xyz}` : "Todos os Produtos Analisados"}
                                    </h4>
                                    {abcXyzFilter.abc && (
                                        <button
                                            onClick={() => setAbcXyzFilter({ abc: null, xyz: null })}
                                            className="text-xs font-mono text-blue-600 hover:underline"
                                        >
                                            Limpar Filtro
                                        </button>
                                    )}
                                </div>
                                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 overflow-x-auto">
                                    <ABCXYZTable data={abcXyzData} filter={abcXyzFilter} />
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Strategy Sheet Component */}
            <ProductStrategySheet
                product={selectedProduct}
                isOpen={isSheetOpen}
                onOpenChange={setIsSheetOpen}
            />
        </div>
    )
}
