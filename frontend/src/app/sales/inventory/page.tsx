'use client'

import { useState } from "react"
import { Search, TrendingUp, TrendingDown, AlertTriangle } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"
// Import Strategy Sheet
import { ProductStrategySheet } from "@/components/modules/sales/inventory/ProductStrategySheet"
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

// --- 1. Robust Data Generation ---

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
}

const generateProducts = (): Product[] => [
    { id: "INV-001", name: "SACO DE BOXE PRO 1.80M", sku: "103943", stock: 15, cost: 250.00, price: 599.90, dailySales: 0.8, leadTime: 30, abc: 'A' },
    { id: "INV-002", name: "LUVA DE BOXE 14OZ", sku: "103944", stock: 150, cost: 89.90, price: 199.90, dailySales: 2.5, leadTime: 15, abc: 'A' },
    { id: "INV-003", name: "BANDAGEM ELÁSTICA 3M", sku: "103945", stock: 0, cost: 12.50, price: 29.90, dailySales: 5.0, leadTime: 5, abc: 'A' },
    { id: "INV-004", name: "PROTETOR BUCAL", sku: "103946", stock: 2341, cost: 5.30, price: 19.90, dailySales: 0.5, leadTime: 10, abc: 'C' }, // Overstock Mico
    { id: "INV-005", name: "CANELEIRA THAI", sku: "103947", stock: 8, cost: 145.00, price: 289.90, dailySales: 1.2, leadTime: 20, abc: 'B' }, // Crítico
    { id: "INV-006", name: "KIMONO JIU-JITSU A2", sku: "103948", stock: 50, cost: 180.00, price: 399.90, dailySales: 0.2, leadTime: 45, abc: 'B' },
    { id: "INV-007", name: "FAIXA BRANCA", sku: "103949", stock: 200, cost: 15.00, price: 45.00, dailySales: 0.1, leadTime: 30, abc: 'C' },
    { id: "INV-008", name: "APARADOR DE CHUTE", sku: "103950", stock: 12, cost: 120.00, price: 250.00, dailySales: 1.5, leadTime: 25, abc: 'A' },
]

// --- Real Data Hook ---
import { useInventory } from "@/hooks/use-inventory"

export default function InventoryPage() {
    const { data: inventoryItems, isLoading, error } = useInventory(500)

    // State for Sheet
    const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
    const [isSheetOpen, setIsSheetOpen] = useState(false)

    // Transformation & Logic
    const products: Product[] = (inventoryItems || []).map((item, index) => {
        // Mocking missing fields for now to keep UI working
        const dailySales = Math.random() * 2 // Placeholder until we have real sales history
        const leadTime = 30

        // ABC Logic (Simple V1)
        let abc: 'A' | 'B' | 'C' = 'C'
        if (index < 50) abc = 'A'
        else if (index < 150) abc = 'B'

        return {
            id: item.material_id.toString(),
            name: item.product_name,
            sku: item.sku || "N/A",
            stock: item.quantity,
            cost: item.cost_price,
            price: item.cost_price * 2, // Placeholder margin
            dailySales,
            leadTime,
            abc
        }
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
            {/* KPI Grid - Fixed at Top */}
            <div className="grid gap-6 md:grid-cols-4">
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-gray-400 uppercase tracking-wider">Catálogo</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-slate-900">{totalSkus}</div>
                        <p className="text-xs text-muted-foreground mt-1">SKUS ATIVOS</p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-gray-400 uppercase tracking-wider">Volume Total</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-emerald-600">{totalStockUnits}</div>
                        <p className="text-xs text-muted-foreground mt-1">UNIDADES EM ESTOQUE</p>
                    </CardContent>
                </Card>

                <Card className="bg-slate-900 text-white border-none shadow-lg">
                    <CardHeader className="pb-2">
                        <div className="flex justify-between">
                            <CardTitle className="text-sm font-medium text-slate-400 uppercase tracking-wider">Valor em Estoque</CardTitle>
                            <Badge variant="outline" className="text-emerald-400 border-emerald-900 bg-emerald-950/50">GMROI {globalGmroi.toFixed(1)}x</Badge>
                        </div>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-white">
                            {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(totalStockValue)}
                        </div>
                        <p className="text-xs text-slate-400 mt-1">CUSTO MÉDIO</p>
                    </CardContent>
                </Card>

                <Card className={cn("border bg-red-50 border-red-100", outOfStockItems > 0 && "relative overflow-hidden")}>
                    {outOfStockItems > 0 && <div className="absolute top-3 right-3 h-2 w-2 rounded-full bg-red-600 animate-pulse" />}
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-red-500 uppercase tracking-wider">Ruptura</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-red-600">{outOfStockItems}</div>
                        <p className="text-xs text-red-400 mt-1">ITENS ZERADOS</p>
                    </CardContent>
                </Card>
            </div>

            {/* Tabs Interface */}
            <Tabs defaultValue="catalog" className="space-y-6">
                <TabsList className="grid w-full grid-cols-2 max-w-[400px]">
                    <TabsTrigger value="catalog">Catálogo</TabsTrigger>
                    <TabsTrigger value="analytics">Analytics</TabsTrigger>
                </TabsList>

                {/* Tab 1: Analytics Content */}
                <TabsContent value="analytics" className="space-y-6">
                    <div className="flex items-center justify-between">
                        <div>
                            <h3 className="text-lg font-medium">Análise Estratégica</h3>
                            <p className="text-sm text-muted-foreground">Cobertura de estoque e saúde financeira do portfólio.</p>
                        </div>
                    </div>

                    <div className="grid gap-6 md:grid-cols-2">
                        {/* ABC Analysis */}
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-sm font-medium">Saúde do Estoque (Curva ABC)</CardTitle>
                            </CardHeader>
                            <CardContent className="h-[300px]">
                                <ResponsiveContainer width="100%" height="100%">
                                    <ComposedChart data={abcData}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                        <XAxis dataKey="name" />
                                        <YAxis yAxisId="left" />
                                        <Tooltip
                                            formatter={(value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)}
                                        />
                                        <Bar yAxisId="left" dataKey="value" name="Valor em Estoque (R$)" fill="#4f46e5" barSize={40} radius={[4, 4, 0, 0]} />
                                    </ComposedChart>
                                </ResponsiveContainer>
                            </CardContent>
                        </Card>

                        {/* Opportunity Matrix */}
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-sm font-medium">Matriz de Oportunidade (Giro x Margem)</CardTitle>
                            </CardHeader>
                            <CardContent className="h-[300px]">
                                <ResponsiveContainer width="100%" height="100%">
                                    <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: 20 }}>
                                        <CartesianGrid />
                                        <XAxis type="number" dataKey="x" name="Dias de Estoque" unit="d" />
                                        <YAxis type="number" dataKey="y" name="Margem" unit="%" />
                                        <ZAxis type="number" dataKey="z" range={[50, 400]} name="Valor Total" />
                                        <Tooltip cursor={{ strokeDasharray: '3 3' }} />
                                        <ReferenceLine x={45} stroke="red" strokeDasharray="3 3" label="Risco Obsoleto" />
                                        <ReferenceLine y={50} stroke="green" strokeDasharray="3 3" label="Alta Margem" />
                                        <Scatter name="Produtos" data={scatterData} fill="#10b981" />
                                    </ScatterChart>
                                </ResponsiveContainer>
                            </CardContent>
                        </Card>
                    </div>
                </TabsContent>

                {/* Tab 2: Catalog Content */}
                <TabsContent value="catalog" className="space-y-6">
                    {/* Toolbar */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="space-y-0.5">
                            <h2 className="text-xl font-bold text-slate-900">Catálogo de Produtos</h2>
                            <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest">Supply Chain Views</p>
                        </div>

                        <div className="flex items-center gap-4">
                            <div className="relative w-full md:w-80">
                                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-gray-400" />
                                <Input
                                    placeholder="Filtrar por nome ou SKU..."
                                    className="pl-9 bg-white border-gray-200 focus-visible:ring-emerald-500"
                                />
                            </div>

                            <div className="flex items-center space-x-2 bg-white px-3 py-2 rounded-md border shadow-sm">
                                <Label htmlFor="available-mode" className="text-xs font-semibold text-gray-500 uppercase">Disponível</Label>
                                <Switch id="available-mode" />
                            </div>
                        </div>
                    </div>

                    {/* Enhanced Table */}
                    <div className="rounded-lg border bg-white overflow-hidden shadow-sm">
                        <Table>
                            <TableHeader className="bg-slate-900">
                                <TableRow className="hover:bg-slate-900">
                                    <TableHead className="text-xs text-slate-300 font-medium uppercase tracking-wider py-3">Produto</TableHead>
                                    <TableHead className="text-xs text-slate-300 font-medium uppercase tracking-wider py-3">Classe</TableHead>
                                    <TableHead className="text-xs text-slate-300 font-medium uppercase tracking-wider py-3">Cobertura</TableHead>
                                    <TableHead className="text-xs text-slate-300 font-medium uppercase tracking-wider py-3">Status</TableHead>
                                    <TableHead className="text-xs text-slate-300 font-medium uppercase tracking-wider py-3 text-right">Valor</TableHead>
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
                                            className="border-b-gray-100 hover:bg-slate-50 cursor-pointer transition-colors"
                                            onClick={() => handleProductClick(product)}
                                        >
                                            <TableCell>
                                                <div className="font-bold text-slate-900 text-sm">{product.name}</div>
                                                <div className="text-xs text-gray-400 mt-0.5">{product.sku}</div>
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant="secondary" className={cn(
                                                    "w-6 h-6 rounded-full p-0 flex items-center justify-center font-bold text-xs",
                                                    product.abc === 'A' ? "bg-emerald-100 text-emerald-700" :
                                                        product.abc === 'B' ? "bg-yellow-100 text-yellow-700" :
                                                            "bg-gray-100 text-gray-600"
                                                )}>
                                                    {product.abc}
                                                </Badge>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex items-center gap-2">
                                                    <span className={cn(
                                                        "font-bold text-sm",
                                                        coverageStatus === 'risk' ? "text-red-600" :
                                                            coverageStatus === 'overstock' ? "text-blue-600" : "text-slate-700"
                                                    )}>
                                                        {product.dailySales > 0 ? Math.floor(dailyCoverage) + ' dias' : 'Sem Giro'}
                                                    </span>
                                                    {coverageStatus === 'risk' && <AlertTriangle className="h-3 w-3 text-red-500" />}
                                                </div>
                                                <div className="text-[10px] text-gray-400 uppercase">Lead: {product.leadTime}d</div>
                                            </TableCell>
                                            <TableCell>
                                                <Badge
                                                    className={cn(
                                                        "rounded-full px-3 py-0.5 text-[10px] font-bold border-0",
                                                        product.stock > 0
                                                            ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-100"
                                                            : "bg-red-100 text-red-700 hover:bg-red-100"
                                                    )}
                                                >
                                                    {product.stock > 0 ? "EM ESTOQUE" : "SEM ESTOQUE"}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <div className="font-semibold text-slate-700 text-sm">
                                                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(product.stock * product.cost)}
                                                </div>
                                                <div className="text-[10px] text-gray-400 uppercase">Total Custo</div>
                                            </TableCell>
                                        </TableRow>
                                    )
                                })}
                            </TableBody>
                        </Table>
                    </div>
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
