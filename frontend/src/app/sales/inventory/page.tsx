'use client'

import { useState } from "react"
import { Search, TrendingUp, TrendingDown, AlertTriangle, Package, Warehouse, BarChart3, Pill, Boxes, BoxSelect, DollarSign, Wallet, AlertCircle } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"
import { useSearchParams, useRouter } from "next/navigation"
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
import { useInventory, useInventoryAnalytics } from "@/hooks/use-inventory"

export default function InventoryPage() {
    const searchParams = useSearchParams()
    const router = useRouter()
    const activeTab = searchParams.get('tab') || 'catalog'
    const { data: inventoryItems, isLoading, error } = useInventory(500)
    const { data: analyticsData } = useInventoryAnalytics()

    // State for Sheet
    const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
    const [isSheetOpen, setIsSheetOpen] = useState(false)

    // Filters State
    const [requireAttention, setRequireAttention] = useState<boolean>(false)
    const [searchTerm, setSearchTerm] = useState<string>("")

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
            totalValue: item.sales_revenue || 0,
            trend: item.trend // Pass trend through
        }
    }).sort((a, b) => b.totalValue - a.totalValue) // Sort by Revenue for ABC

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

    // Usando GMROI Real calculado no Backend (Receita - Custo) / Estoque
    const globalGmroi = analyticsData?.gmroi?.value || 0

    // --- 2.5 Filters Application ---
    const filteredProducts = products.filter(product => {
        // Text Search
        if (searchTerm) {
            const term = searchTerm.toLowerCase()
            if (!product.name.toLowerCase().includes(term) && !product.sku.toLowerCase().includes(term)) {
                return false
            }
        }

        // Require Attention Toggle
        if (requireAttention) {
            const dailyCoverage = product.dailySales > 0 ? (product.stock / product.dailySales) : 999
            if (dailyCoverage >= product.leadTime && product.stock > 0) {
                return false // Oculta os saudáveis se o toggle estiver ativo
            }
        }

        return true
    })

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

    const handleTabChange = (value: string) => {
        router.push(`/sales/inventory?tab=${value}`)
    }

    if (isLoading) return <div className="p-8 text-center">Carregando estoque...</div>
    if (error) return <div className="p-8 text-center text-red-500">Erro ao carregar estoque. Verifique a conexão.</div>

    return (
        <div className="space-y-6">

            {/* Title & Tabs Navigation */}
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Inventário & Estratégia</h1>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Gerencie produtos, portfólio e avalie a saúde operacional do estoque.</p>
                </div>

                <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full md:w-auto">
                    <TabsList className="bg-slate-100/80 dark:bg-slate-800/80 p-1 rounded-xl h-auto">
                        <TabsTrigger
                            value="catalog"
                            className="rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider data-[state=active]:bg-white data-[state=active]:text-blue-600 data-[state=active]:shadow-sm transition-all"
                        >
                            Catálogo
                        </TabsTrigger>
                        <TabsTrigger
                            value="analytics"
                            className="rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider data-[state=active]:bg-white data-[state=active]:text-blue-600 data-[state=active]:shadow-sm transition-all"
                        >
                            Visão Geral
                        </TabsTrigger>
                        <TabsTrigger
                            value="abc-xyz"
                            className="rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider data-[state=active]:bg-white data-[state=active]:text-blue-600 data-[state=active]:shadow-sm transition-all"
                        >
                            Matriz Estratégica
                        </TabsTrigger>
                    </TabsList>
                </Tabs>
            </div>


            {/* Tabs Content Sections */}
            <Tabs value={activeTab} className="space-y-6">

                {/* Tab 1: Analytics Content */}
                <TabsContent value="analytics" className="space-y-6 animate-in fade-in-50 duration-500">
                    {/* Advanced Analytics Dashboard (GMROI, Sell-Through, etc.) */}
                    <InventoryAnalyticsDashboard />

                    <div className="grid gap-6 md:grid-cols-2">
                        {/* ABC Analysis */}
                        <Card className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 shadow-sm rounded-xl overflow-hidden">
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
                        <Card className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 shadow-sm rounded-xl overflow-hidden">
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
                                        <Tooltip 
                                            cursor={{ strokeDasharray: '3 3' }} 
                                            content={({ active, payload }) => {
                                                if (active && payload && payload.length) {
                                                    const data = payload[0].payload;
                                                    return (
                                                        <div className="bg-slate-900 border border-slate-700 p-3 rounded-lg shadow-xl text-xs min-w-[200px] z-50">
                                                            <p className="font-bold text-white mb-3 line-clamp-2">{data.name}</p>
                                                            <div className="flex justify-between items-center text-slate-300 mb-1.5">
                                                                <span>Margem Bruta:</span>
                                                                <span className="font-medium text-emerald-400">{Number(data.y).toFixed(1)}%</span>
                                                            </div>
                                                            <div className="flex justify-between items-center text-slate-300 mb-1.5">
                                                                <span>Dias de Estoque:</span>
                                                                <span className="font-medium text-white">{Number(data.x).toFixed(0)} dias</span>
                                                            </div>
                                                            <div className="flex justify-between items-center text-slate-300 pt-1 border-t border-slate-800">
                                                                <span>Valor Investido:</span>
                                                                <span className="font-medium text-blue-400">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(data.z)}</span>
                                                            </div>
                                                        </div>
                                                    );
                                                }
                                                return null;
                                            }}
                                        />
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
                    <div className="grid gap-4 md:grid-cols-4">
                        <Card className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/60 dark:border-slate-800 p-5 shadow-sm">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Catálogo Ativo</span>
                                <div className="p-1.5 rounded-md bg-blue-50 dark:bg-blue-900/20 text-blue-500">
                                    <BoxSelect className="w-4 h-4" />
                                </div>
                            </div>
                            <div className="mt-3">
                                <span className="text-2xl font-black text-slate-800 dark:text-slate-100">{totalSkus}</span>
                                <span className="text-[10px] text-slate-400 font-bold uppercase ml-2">SKUs</span>
                            </div>
                        </Card>

                        <Card className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/60 dark:border-slate-800 p-5 shadow-sm">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Volume Físico</span>
                                <div className="p-1.5 rounded-md bg-emerald-50 dark:bg-emerald-900/20 text-emerald-500">
                                    <Boxes className="w-4 h-4" />
                                </div>
                            </div>
                            <div className="mt-3">
                                <span className="text-2xl font-black text-slate-800 dark:text-slate-100">{new Intl.NumberFormat('pt-BR').format(totalStockUnits)}</span>
                                <span className="text-[10px] text-slate-400 font-bold uppercase ml-2">UNID.</span>
                            </div>
                        </Card>

                        <Card className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/60 dark:border-slate-800 p-5 shadow-sm relative overflow-hidden">
                            <div className="absolute top-0 right-0 w-32 h-32 bg-sky-50 dark:bg-sky-900/10 rounded-full blur-3xl -mr-10 -mt-10" />
                            <div className="relative z-10 flex items-center justify-between">
                                <span className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Capital Imobilizado</span>
                                <div className="p-1.5 rounded-md bg-sky-50 dark:bg-sky-900/20 text-sky-500">
                                    <Wallet className="w-4 h-4" />
                                </div>
                            </div>
                            <div className="relative z-10 mt-3 flex flex-col md:flex-row md:items-baseline md:gap-3">
                                <span className="text-2xl font-black text-slate-800 dark:text-slate-100">
                                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(totalStockValue)}
                                </span>
                                <div className="text-[10px] text-slate-400 font-bold uppercase flex items-center gap-1 mt-1 md:mt-0">
                                    GMROI <span className="text-sky-600 dark:text-sky-400">{globalGmroi.toFixed(1)}x</span>
                                </div>
                            </div>
                        </Card>

                        <Card className={cn("bg-white dark:bg-slate-900 rounded-xl border shadow-sm p-5",
                            outOfStockItems > 0
                                ? "border-rose-200 dark:border-rose-900/40"
                                : "border-slate-200/60 dark:border-slate-800"
                        )}>
                            <div className="flex items-center justify-between">
                                <span className={cn("text-xs font-bold uppercase tracking-wider",
                                    outOfStockItems > 0 ? "text-rose-500" : "text-slate-400"
                                )}>Ruptura (Estoque Zero)</span>
                                <div className={cn("p-1.5 rounded-md",
                                    outOfStockItems > 0 ? "bg-rose-50 dark:bg-rose-900/20 text-rose-500" : "bg-slate-50 text-slate-400"
                                )}>
                                    <AlertCircle className="w-4 h-4" />
                                </div>
                            </div>
                            <div className="mt-3">
                                <span className={cn("text-2xl font-black",
                                    outOfStockItems > 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-800"
                                )}>{outOfStockItems}</span>
                                <span className={cn("text-[10px] font-bold uppercase ml-2",
                                    outOfStockItems > 0 ? "text-rose-400" : "text-slate-400"
                                )}>ITENS</span>
                            </div>
                        </Card>
                    </div>
                    {/* Toolbar */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mt-8 mb-4">
                        <div className="flex items-center gap-3">
                            <h2 className="text-lg font-bold text-slate-800 dark:text-white tracking-tight">Portfólio de Produtos</h2>
                        </div>
                        <div className="flex items-center gap-3">
                            <div className="relative w-full md:w-80">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                                <Input
                                    placeholder="Buscar por nome ou SKU..."
                                    className="pl-9 bg-white border-slate-200/60 focus-visible:ring-blue-500 rounded-lg shadow-sm font-medium"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                />
                            </div>

                            <div
                                className={cn(
                                    "flex items-center space-x-2 px-3 py-2 rounded-lg border shadow-sm cursor-pointer transition-colors",
                                    requireAttention ? "bg-rose-50 border-rose-200/60" : "bg-white border-slate-200/60 hover:bg-slate-50"
                                )}
                                onClick={() => setRequireAttention(!requireAttention)}
                            >
                                <Label htmlFor="available-mode" className={cn("text-xs font-bold cursor-pointer",
                                    requireAttention ? "text-rose-600" : "text-slate-600"
                                )}>
                                    Requer Atenção
                                </Label>
                                <Switch
                                    id="available-mode"
                                    checked={requireAttention}
                                    onCheckedChange={setRequireAttention}
                                    className={requireAttention ? "data-[state=checked]:bg-rose-500" : ""}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Enhanced Table */}
                    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/60 dark:border-slate-800 shadow-sm overflow-hidden">
                        <Table>
                            <TableHeader>
                                <TableRow className="bg-slate-50/60 dark:bg-slate-800/20 hover:bg-transparent border-b border-slate-100 dark:border-slate-800">
                                    <TableHead className="py-3 px-6 font-bold text-[10px] uppercase text-slate-500 tracking-widest w-1/3">Produto & SKU</TableHead>
                                    <TableHead className="py-3 px-4 font-bold text-[10px] uppercase text-slate-500 tracking-widest text-center">Saúde</TableHead>
                                    <TableHead className="py-3 px-4 font-bold text-[10px] uppercase text-slate-500 tracking-widest text-center">Curva</TableHead>
                                    <TableHead className="py-3 px-4 font-bold text-[10px] uppercase text-slate-500 tracking-widest text-right">Saldo Físico</TableHead>
                                    <TableHead className="py-3 px-6 font-bold text-[10px] uppercase text-slate-500 tracking-widest text-right">Imobilizado</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredProducts.map((product) => {
                                    const dailyCoverage = product.dailySales > 0 ? (product.stock / product.dailySales) : 999
                                    let coverageStatus: 'healthy' | 'risk' | 'overstock' = 'healthy'
                                    if (dailyCoverage < product.leadTime) coverageStatus = 'risk'
                                    if (dailyCoverage > 180) coverageStatus = 'overstock'

                                    return (
                                        <TableRow
                                            key={product.id}
                                            className="border-b border-slate-100 dark:border-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors group cursor-pointer"
                                            onClick={() => handleProductClick(product)}
                                        >
                                            <TableCell className="py-4 px-6 align-top">
                                                <div className="font-semibold text-slate-800 dark:text-slate-200 text-sm group-hover:text-blue-600 transition-colors line-clamp-2 pr-2">{product.name}</div>
                                                <div className="text-xs text-slate-400 mt-1 font-medium font-mono">
                                                    SKU: {product.sku}
                                                </div>
                                            </TableCell>

                                            {/* Cobertura / Status Logístico */}
                                            <TableCell className="py-4 px-4 text-center align-top">
                                                {coverageStatus === 'risk' || product.stock === 0 ? (
                                                    <div className="flex flex-col items-center">
                                                        <span className="text-sm font-bold text-rose-600 flex items-center gap-1">
                                                            {product.stock === 0 ? "Ruptura" : "Alto Risco"} <AlertTriangle className="h-3 w-3" />
                                                        </span>
                                                        <span className="text-[10px] text-slate-500 font-medium tracking-tight mt-0.5 whitespace-nowrap">
                                                            Pede urgência
                                                        </span>
                                                    </div>
                                                ) : coverageStatus === 'overstock' ? (
                                                    <div className="flex flex-col items-center">
                                                        <span className="text-sm font-bold text-blue-600">
                                                            Excesso
                                                        </span>
                                                        <span className="text-[10px] text-slate-500 font-medium tracking-tight mt-0.5 whitespace-nowrap">
                                                            {Math.floor(dailyCoverage)} dias
                                                        </span>
                                                    </div>
                                                ) : (
                                                    <div className="flex flex-col items-center">
                                                        <span className="text-sm font-bold text-emerald-600">
                                                            Equilibrado
                                                        </span>
                                                        <span className="text-[10px] text-slate-500 font-medium tracking-tight mt-0.5 whitespace-nowrap">
                                                            {Math.floor(dailyCoverage)} dias
                                                        </span>
                                                    </div>
                                                )}
                                            </TableCell>

                                            <TableCell className="py-4 px-4 text-center align-middle">
                                                <div className={cn(
                                                    "inline-flex items-center justify-center w-6 h-6 rounded-md text-xs font-bold leading-none ring-1 ring-inset",
                                                    product.abc === 'A' ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20" :
                                                        product.abc === 'B' ? "bg-amber-50 text-amber-700 ring-amber-600/20" :
                                                            "bg-slate-50 text-slate-700 ring-slate-400/20"
                                                )}>
                                                    {product.abc}
                                                </div>
                                            </TableCell>

                                            <TableCell className="py-4 px-4 text-right align-top">
                                                <div className={cn("text-base font-bold",
                                                    product.stock === 0 ? "text-slate-300" : "text-slate-700"
                                                )}>
                                                    {new Intl.NumberFormat('pt-BR').format(product.stock)}<span className="text-xs text-slate-400 ml-0.5">un</span>
                                                </div>
                                            </TableCell>

                                            <TableCell className="py-4 px-6 text-right align-top">
                                                <div className="font-bold text-slate-800 dark:text-slate-100 text-[15px] tracking-tight">
                                                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(product.stock * product.cost)}
                                                </div>
                                                {product.stock > 0 && (
                                                    <div className="text-[10px] text-slate-400 font-medium uppercase mt-0.5 tracking-wider">
                                                        Custo da Carga
                                                    </div>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    )
                                })}
                                {filteredProducts.length === 0 && (
                                    <TableRow>
                                        <TableCell colSpan={5} className="h-32 text-center text-slate-500">
                                            {requireAttention
                                                ? "Excelente! Nenhum produto detectado com risco de ruptura."
                                                : "Nenhum produto encontrado na busca."}
                                        </TableCell>
                                    </TableRow>
                                )}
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
