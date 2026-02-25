'use client'

import { useState } from "react"
import { Search, TrendingUp, TrendingDown, AlertTriangle, Package, Warehouse, BarChart3, Pill, Boxes, BoxSelect, DollarSign, Wallet, AlertCircle } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"
import { useSearchParams } from "next/navigation"
// Import Strategy Sheet
import { ProductStrategySheet } from "@/components/modules/sales/inventory/ProductStrategySheet"
import { InventoryAnalyticsDashboard } from "@/components/modules/inventory/analytics/InventoryAnalyticsDashboard"
import { fetchABCXYZAnalysis, ABCXYZProduct } from "@/api/abc-xyz"
import { ABCXYZMatrix } from "@/components/modules/inventory/ABCXYZMatrix"
import { ABCXYZTable } from "@/components/modules/inventory/ABCXYZTable"
import { useEffect } from "react"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import {
    ComposedChart,
    Line,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    ResponsiveContainer,
    ScatterChart,
    Scatter,
    ZAxis,
    ReferenceLine
} from 'recharts'

// --- 1. Product Interface ---

interface Product {
    id: string
    name: string
    sku: string
    stock: number
    cost: number
    price: number
    dailySales: number
    leadTime: number
    abc: 'A' | 'B' | 'C'
    trend?: number[]
}

// --- Real Data Hook ---
import { useInventory } from "@/hooks/use-inventory"

export default function InventoryPage() {
    const searchParams = useSearchParams()
    const activeTab = searchParams.get('tab') || 'catalog'
    const { data: inventoryItems, isLoading, error } = useInventory(500)

    // State for Sheet
    const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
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
        // Real Data Integration
        const salesPeriod30d = item.sales_period || 0
        const dailySales = salesPeriod30d / 30 // Real Average Daily Sales

        return {
            id: item.material_id.toString(),
            name: item.product_name,
            sku: item.sku || "N/A",
            stock: item.quantity,
            cost: item.cost_price,
            price: item.cost_price * 1.5, // Placeholder if we don't have real price, assuming 50% markup for now
            dailySales,
            leadTime: 30, // Default lead time if not in DB
            abc: 'C' as 'A' | 'B' | 'C', // Will recalc below
            totalValue: item.quantity * item.cost_price,
            trend: item.trend // Pass trend through
        }
    }).sort((a, b) => b.totalValue - a.totalValue) // Sort by Value for ABC

    // Calculate Global ABC
    const totalInventoryValue = PRODUCTS_SORTED.reduce((acc, p) => acc + p.totalValue, 0)
    let accumulatedValue = 0

    const products: Product[] = PRODUCTS_SORTED.map(p => {
        accumulatedValue += p.totalValue
        const percentage = accumulatedValue / totalInventoryValue

        let abc: 'A' | 'B' | 'C' = 'C'
        if (percentage <= 0.80) abc = 'A'
        else if (percentage <= 0.95) abc = 'B'

        return { ...p, abc }
    })

    // --- 2. KPI Calculations ---
    const totalSkus = products.length
    const totalStockUnits = products.reduce((acc, p) => acc + p.stock, 0)
    const totalStockValue = products.reduce((acc, p) => acc + (p.stock * p.cost), 0)
    const outOfStockItems = products.filter(p => p.stock <= 0).length

    // GMROI (Approximate for Mock): (Margin / AvgInventoryCost) * Turnover
    // Simplified here: Margin Total / Stock Value Total
    const totalMarginPotential = products.reduce((acc, p) => acc + (p.stock * (p.price - p.cost)), 0)
    const globalGmroi = totalStockValue > 0 ? totalMarginPotential / totalStockValue : 0

    // --- 3. Chart Data Preparation ---
    // ABC Chart Data
    const abcData = [
        { name: 'A', value: products.filter(p => p.abc === 'A').reduce((acc, p) => acc + (p.stock * p.cost), 0) },
        { name: 'B', value: products.filter(p => p.abc === 'B').reduce((acc, p) => acc + (p.stock * p.cost), 0) },
        { name: 'C', value: products.filter(p => p.abc === 'C').reduce((acc, p) => acc + (p.stock * p.cost), 0) },
    ]

    // Scatter Data (GMROI Matrix) - X: Coverage (Days), Y: Margin %
    const scatterData = products.map(p => ({
        name: p.name,
        x: p.dailySales > 0 ? (p.stock / p.dailySales) : 365, // Dias de Estoque
        y: ((p.price - p.cost) / p.price || 0) * 100, // Margem %
        z: p.stock * p.cost // Bubble Size (Value)
    }))

    // Handler for Click
    const handleProductClick = (product: Product) => {
        setSelectedProduct(product)
        setIsSheetOpen(true)
    }

    if (isLoading) return <div className="p-8 text-center">Carregando estoque...</div>
    if (error) return <div className="p-8 text-center text-red-500">Erro ao carregar estoque. Verifique a conexão.</div>

    return (
        <div className="space-y-8">


            {/* Tabs Interface */}
            <Tabs value={activeTab} className="space-y-6">

                {/* Tab 1: Analytics Content */}
                <TabsContent value="analytics" className="space-y-6 animate-in fade-in-50 duration-500">
                    <div className="flex items-center justify-between px-1">
                        <div>
                            <h3 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">Análise Estratégica</h3>
                            <p className="text-sm text-slate-500 dark:text-slate-400">Visão avançada da saúde e rentabilidade do seu estoque.</p>
                        </div>
                    </div>

                    {/* Advanced Analytics Dashboard (GMROI, Sell-Through, etc.) */}
                    <InventoryAnalyticsDashboard />

                    <div className="grid gap-6 md:grid-cols-2">
                        {/* ABC Analysis */}
                        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm transition-shadow hover:shadow-md">
                            <CardHeader className="border-b border-slate-50 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20 py-4">
                                <CardTitle className="text-sm font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">Distribuição de Valor (Curva ABC)</CardTitle>
                            </CardHeader>
                            <CardContent className="h-[320px] pt-6">
                                <ResponsiveContainer width="100%" height="100%">
                                    <ComposedChart data={abcData}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748B', fontWeight: 600 }} />
                                        <YAxis yAxisId="left" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748B' }} />
                                        <Tooltip
                                            contentStyle={{ backgroundColor: '#0F172A', border: 'none', borderRadius: '8px', color: '#fff', fontSize: '12px' }}
                                            formatter={(value: any) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)}
                                        />

                                        <Bar yAxisId="left" dataKey="value" name="Valor em Estoque" fill="#3B82F6" barSize={50} radius={[6, 6, 0, 0]} />
                                    </ComposedChart>
                                </ResponsiveContainer>
                            </CardContent>
                        </Card>

                        {/* Opportunity Matrix */}
                        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm transition-shadow hover:shadow-md">
                            <CardHeader className="border-b border-slate-50 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20 py-4">
                                <CardTitle className="text-sm font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">Matriz de Oportunidade (Giro x Margem)</CardTitle>
                            </CardHeader>
                            <CardContent className="h-[320px] pt-6">
                                <ResponsiveContainer width="100%" height="100%">
                                    <ScatterChart margin={{ top: 20, right: 30, bottom: 20, left: 0 }}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                                        <XAxis type="number" dataKey="x" name="Dias de Estoque" unit="d" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748B' }} />
                                        <YAxis type="number" dataKey="y" name="Margem" unit="%" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748B' }} />
                                        <ZAxis type="number" dataKey="z" range={[60, 400]} name="Investimento Total" />
                                        <Tooltip cursor={{ strokeDasharray: '3 3' }} contentStyle={{ backgroundColor: '#0F172A', border: 'none', borderRadius: '8px', color: '#fff' }} />
                                        <ReferenceLine x={45} stroke="#F43F5E" strokeDasharray="3 3" label={{ position: 'top', value: 'Risco Ruptura', fill: '#F43F5E', fontSize: 10, fontWeight: 'bold' }} />
                                        <ReferenceLine y={50} stroke="#10B981" strokeDasharray="3 3" label={{ position: 'right', value: 'Alvo Margem', fill: '#10B981', fontSize: 10, fontWeight: 'bold' }} />
                                        <Scatter name="Produtos" data={scatterData} fill="#10B981" fillOpacity={0.6} stroke="#059669" />
                                    </ScatterChart>
                                </ResponsiveContainer>
                            </CardContent>
                        </Card>
                    </div>
                </TabsContent>

                {/* Tab 2: Catalog Content */}
                <TabsContent value="catalog" className="space-y-6 animate-in fade-in-50 duration-500">
                    <div className="grid gap-6 md:grid-cols-4">
                        <Card className="group bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 transition-all duration-300 p-1 relative overflow-hidden">
                            <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                                <CardTitle className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Catálogo</CardTitle>
                                <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400">
                                    <BoxSelect className="w-4 h-4" />
                                </div>
                            </CardHeader>
                            <CardContent>
                                <div className="text-2xl font-bold text-slate-900 dark:text-white">{totalSkus}</div>
                                <p className="text-xs text-slate-400 mt-1 uppercase font-medium">SKUS ATIVOS</p>
                            </CardContent>
                        </Card>

                        <Card className="group bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 transition-all duration-300 p-1 relative overflow-hidden">
                            <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                                <CardTitle className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Volume Total</CardTitle>
                                <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400">
                                    <Boxes className="w-4 h-4" />
                                </div>
                            </CardHeader>
                            <CardContent>
                                <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{totalStockUnits}</div>
                                <p className="text-xs text-slate-400 mt-1 uppercase font-medium">UNIDADES DISPONÍVEIS</p>
                            </CardContent>
                        </Card>

                        <Card className="group bg-slate-900 dark:bg-slate-950 rounded-xl border-none shadow-xl p-1 relative overflow-hidden">
                            <div className="absolute top-0 right-0 -mt-2 -mr-2 w-16 h-16 bg-emerald-500/10 rounded-full blur-xl"></div>
                            <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                                <CardTitle className="text-xs font-bold text-slate-400 uppercase tracking-wider">Valor em Estoque</CardTitle>
                                <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400">
                                    <Wallet className="w-4 h-4" />
                                </div>
                            </CardHeader>
                            <CardContent>
                                <div className="text-2xl font-bold text-white mb-1">
                                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(totalStockValue)}
                                </div>
                                <div className="flex items-center gap-2 mt-1">
                                    <Badge variant="outline" className="text-[10px] h-5 py-0 px-2 font-bold text-emerald-400 border-emerald-500/30 bg-emerald-500/5 uppercase tracking-tighter">
                                        GMROI {globalGmroi.toFixed(1)}x
                                    </Badge>
                                    <span className="text-[10px] text-slate-500 uppercase font-bold tracking-tight">CUSTO MÉDIO</span>
                                </div>
                            </CardContent>
                        </Card>

                        <Card className={cn("group rounded-xl transition-all duration-300 p-1 relative overflow-hidden",
                            outOfStockItems > 0
                                ? "bg-rose-50/50 dark:bg-rose-900/10 border-rose-100 dark:border-rose-900/30 shadow-sm"
                                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                        )}>
                            {outOfStockItems > 0 && <div className="absolute top-4 right-4 h-2 w-2 rounded-full bg-rose-600 animate-pulse shadow-[0_0_10px_rgba(225,29,72,0.5)]" />}
                            <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                                <CardTitle className={cn("text-xs font-semibold uppercase tracking-wider",
                                    outOfStockItems > 0 ? "text-rose-500" : "text-slate-500"
                                )}>Ruptura</CardTitle>
                                <div className={cn("p-2 rounded-lg",
                                    outOfStockItems > 0 ? "bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400" : "bg-slate-50 dark:bg-slate-800 text-slate-400"
                                )}>
                                    <AlertCircle className="w-4 h-4" />
                                </div>
                            </CardHeader>
                            <CardContent>
                                <div className={cn("text-2xl font-bold",
                                    outOfStockItems > 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-900 dark:text-white"
                                )}>{outOfStockItems}</div>
                                <p className={cn("text-xs mt-1 uppercase font-medium",
                                    outOfStockItems > 0 ? "text-rose-500/70" : "text-slate-400"
                                )}>ITENS ZERADOS</p>
                            </CardContent>
                        </Card>
                    </div>
                    {/* Toolbar */}
                    <div className="flex flex-col md:flex-row md:items-center justify-end gap-3 px-1">
                        <div className="flex items-center gap-3">
                            <div className="relative w-full md:w-80">
                                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                                <Input
                                    placeholder="Buscar por nome, SKU ou categoria..."
                                    className="pl-9 h-10 bg-white border-slate-200 focus-visible:ring-blue-500 rounded-lg shadow-sm"
                                />
                            </div>

                            <div className="flex items-center space-x-2 bg-white px-3 h-10 rounded-lg border border-slate-200 shadow-sm">
                                <Label htmlFor="available-mode" className="text-[10px] font-bold text-slate-500 uppercase tracking-tight">Em Estoque</Label>
                                <Switch id="available-mode" />
                            </div>
                        </div>
                    </div>

                    {/* Enhanced Table */}
                    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm transition-all">
                        <Table>
                            <TableHeader>
                                <TableRow className="bg-slate-50/50 dark:bg-slate-800/30 border-b border-slate-100 dark:border-slate-800 hover:bg-transparent transition-none">
                                    <TableHead className="py-4 px-6 font-bold text-[10px] uppercase text-slate-500 tracking-wider">Produto</TableHead>
                                    <TableHead className="py-4 px-4 font-bold text-[10px] uppercase text-slate-500 tracking-wider text-center">Curva</TableHead>
                                    <TableHead className="py-4 px-4 font-bold text-[10px] uppercase text-slate-500 tracking-wider">Cobertura</TableHead>
                                    <TableHead className="py-4 px-4 font-bold text-[10px] uppercase text-slate-500 tracking-wider">Status</TableHead>
                                    <TableHead className="py-4 px-6 font-bold text-[10px] uppercase text-slate-500 tracking-wider text-right">Valor Custo</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {products.map((product) => {
                                    const dailyCoverage = product.dailySales > 0 ? (product.stock / product.dailySales) : 999
                                    let coverageStatus: 'healthy' | 'risk' | 'overstock' = 'healthy'
                                    if (dailyCoverage < product.leadTime) coverageStatus = 'risk'
                                    if (dailyCoverage > 180) coverageStatus = 'overstock'

                                    return (
                                        <TableRow
                                            key={product.id}
                                            className="border-b border-slate-50 dark:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors group cursor-pointer"
                                            onClick={() => handleProductClick(product)}
                                        >
                                            <TableCell className="py-4 px-6">
                                                <div className="font-bold text-slate-900 dark:text-slate-100 text-sm group-hover:text-blue-600 transition-colors">{product.name}</div>
                                                <div className="flex items-center gap-2 mt-1">
                                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                                                        SKU-{product.sku}
                                                    </span>
                                                </div>
                                            </TableCell>
                                            <TableCell className="py-4 px-4 text-center">
                                                <span className={cn(
                                                    "inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-bold border shadow-sm",
                                                    product.abc === 'A' ? "bg-emerald-100/50 text-emerald-700 border-emerald-200" :
                                                        product.abc === 'B' ? "bg-amber-100/50 text-amber-700 border-amber-200" :
                                                            "bg-slate-100 text-slate-600 border-slate-200"
                                                )}>
                                                    {product.abc}
                                                </span>
                                            </TableCell>
                                            <TableCell className="py-4 px-4">
                                                <div className="flex items-center gap-2">
                                                    <span className={cn(
                                                        "font-bold text-sm",
                                                        coverageStatus === 'risk' ? "text-rose-600" :
                                                            coverageStatus === 'overstock' ? "text-blue-600" : "text-slate-700 dark:text-slate-200"
                                                    )}>
                                                        {product.dailySales > 0 ? Math.floor(dailyCoverage) + ' dias' : 'Sem Giro'}
                                                    </span>
                                                    {coverageStatus === 'risk' && <AlertTriangle className="h-3.5 w-3.5 text-rose-500 animate-pulse" />}
                                                </div>
                                                <div className="text-[10px] text-slate-400 font-medium uppercase mt-0.5">Reposição em {product.leadTime}d</div>
                                            </TableCell>
                                            <TableCell className="py-4 px-4">
                                                <Badge
                                                    className={cn(
                                                        "rounded-full px-3 py-1 text-[10px] font-bold border border-transparent shadow-none",
                                                        product.stock > 0
                                                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-400"
                                                            : "bg-rose-50 text-rose-700 dark:bg-rose-900/20 dark:text-rose-400"
                                                    )}
                                                >
                                                    {product.stock > 0 ? (
                                                        <div className="flex items-center gap-1.5">
                                                            <div className="w-1 h-1 rounded-full bg-emerald-500" />
                                                            {product.stock} UN DISPONÍVEIS
                                                        </div>
                                                    ) : "ESGOTADO"}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="py-4 px-6 text-right">
                                                <div className="font-bold text-slate-900 dark:text-white text-sm">
                                                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(product.stock * product.cost)}
                                                </div>
                                                <div className="text-[10px] text-slate-400 font-medium uppercase mt-0.5">Investimento total</div>
                                            </TableCell>
                                        </TableRow>
                                    )
                                })}
                            </TableBody>
                        </Table>
                    </div>
                </TabsContent>

                {/* Tab 3: ABC/XYZ Content */}
                <TabsContent value="abc-xyz" className="space-y-6 animate-in fade-in-50 duration-500">
                    <div className="flex items-center justify-between px-1">
                        <div>
                            <h3 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">Matriz Estratégica ABC/XYZ</h3>
                            <p className="text-sm text-slate-500 dark:text-slate-400">Classificação por faturamento (ABC) e previsibilidade de demanda (XYZ).</p>
                        </div>
                    </div>

                    {isAbcXyzLoading ? (
                        <div className="h-64 flex items-center justify-center">
                            <span className="text-sm text-slate-500">Calculando matriz de inteligência...</span>
                        </div>
                    ) : (
                        <div className="space-y-8">
                            <ABCXYZMatrix
                                data={abcXyzData}
                                onFilterChange={(abc, xyz) => setAbcXyzFilter({ abc, xyz })}
                                activeFilters={abcXyzFilter}
                            />

                            <div className="space-y-4">
                                <div className="flex items-center justify-between">
                                    <h4 className="text-md font-bold text-slate-800 dark:text-slate-200 uppercase tracking-tighter">
                                        {abcXyzFilter.abc ? `Produtos ${abcXyzFilter.abc}${abcXyzFilter.xyz}` : "Todos os Produtos Analisados"}
                                    </h4>
                                    {abcXyzFilter.abc && (
                                        <button
                                            onClick={() => setAbcXyzFilter({ abc: null, xyz: null })}
                                            className="text-xs font-bold text-blue-600 hover:underline"
                                        >
                                            Limpar Filtro
                                        </button>
                                    )}
                                </div>
                                <ABCXYZTable data={abcXyzData} filter={abcXyzFilter} />
                            </div>
                        </div>
                    )}
                </TabsContent>
            </Tabs>

            {/* Strategy Sheet Component */}
            <ProductStrategySheet
                product={selectedProduct}
                isOpen={isSheetOpen}
                onOpenChange={setIsSheetOpen}
            />
        </div>
    )
}
