'use client'

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
    TrendingUp,
    TrendingDown,
    AlertTriangle,
    Target,
    Zap,
    Search,
    Divide,
    ArrowRight,
    Trophy,
    ShoppingBag,
    Info,
    AlertCircle
} from "lucide-react"
import { LineChart, Line, ResponsiveContainer, Tooltip } from "recharts"
import { cn } from "@/lib/utils"

// --- Mock Data ---

const COMPETITION_DATA = [
    {
        id: "prod-a",
        name: "Tênis Runner Pro X",
        sku: "RUN-001",
        image: "https://placehold.co/50",
        category: "A",
        myPrice: 249.90,
        marketMin: 189.90,
        marketMax: 259.90,
        bestRival: {
            name: "SportExpress",
            channel: "Mercado Livre",
            channelColor: "bg-yellow-100 text-yellow-800 border-yellow-200",
            price: 189.90,
        },
        status: "losing", // Critical Threat
        history: [
            { day: 1, price: 249 }, { day: 2, price: 249 }, { day: 3, price: 249 },
            { day: 4, price: 249 }, { day: 5, price: 249 }, { day: 6, price: 249 }, { day: 7, price: 249 }
        ],
        rivalHistory: [
            { day: 1, price: 210 }, { day: 2, price: 200 }, { day: 3, price: 195 },
            { day: 4, price: 189 }, { day: 5, price: 189 }, { day: 6, price: 189 }, { day: 7, price: 189 }
        ]
    },
    {
        id: "prod-b",
        name: "Camiseta Dry Fit Basic",
        sku: "TSH-002",
        image: "https://placehold.co/50",
        category: "B",
        myPrice: 49.90,
        marketMin: 55.00,
        marketMax: 79.90,
        bestRival: {
            name: "MegaVest",
            channel: "Shopee",
            channelColor: "bg-orange-100 text-orange-800 border-orange-200",
            price: 55.00,
        },
        status: "winning",
        history: [
            { day: 1, price: 55 }, { day: 2, price: 55 }, { day: 3, price: 52 },
            { day: 4, price: 51 }, { day: 5, price: 49.9 }, { day: 6, price: 49.9 }, { day: 7, price: 49.9 }
        ],
        rivalHistory: [
            { day: 1, price: 58 }, { day: 2, price: 58 }, { day: 3, price: 57 },
            { day: 4, price: 56 }, { day: 5, price: 55 }, { day: 6, price: 55 }, { day: 7, price: 55 }
        ]
    },
    {
        id: "prod-c",
        name: "Kit 3 Pares Meia",
        sku: "SOC-003",
        image: "https://placehold.co/50",
        category: "C",
        myPrice: 29.90,
        marketMin: 29.90,
        marketMax: 45.90,
        bestRival: {
            name: "Loja do Boxe",
            channel: "Amazon",
            channelColor: "bg-slate-100 text-slate-800 border-slate-200",
            price: 0, // Stockout indicator
            isStockout: true
        },
        status: "opportunity", // Gold Opportunity
        history: [
            { day: 1, price: 29.9 }, { day: 2, price: 29.9 }, { day: 3, price: 29.9 },
            { day: 4, price: 29.9 }, { day: 5, price: 29.9 }, { day: 6, price: 29.9 }, { day: 7, price: 29.9 }
        ],
        rivalHistory: [
            { day: 1, price: 28 }, { day: 2, price: 28 }, { day: 3, price: 28 },
            { day: 4, price: 0 }, { day: 5, price: 0 }, { day: 6, price: 0 }, { day: 7, price: 0 } // Drop t zero
        ]
    }
]

// --- Helper Components ---

function PricePositionBar({ current, min, max }: { current: number, min: number, max: number }) {
    // Avoid division by zero
    const range = max - min || 1
    const safeCurrent = Math.max(min, Math.min(current, max))
    const percentage = ((safeCurrent - min) / range) * 100

    // Determine color based on position (Low is usually Good/Win, High is Bad/Lose unless premium strategy, assuming price war context here)
    // Actually, usually:
    // If I am at MIN -> I am cheapest (Green/Good for volume)
    // If I am at MAX -> I am expensive (Red/Bad for volume)

    let colorClass = "bg-yellow-500"
    if (percentage < 20) colorClass = "bg-emerald-500"
    if (percentage > 80) colorClass = "bg-rose-500"

    return (
        <div className="w-full space-y-1">
            <div className="flex justify-between text-[10px] text-muted-foreground font-mono">
                <span>Min: R$ {min.toFixed(2)}</span>
                <span>Max: R$ {max.toFixed(2)}</span>
            </div>
            <div className="relative h-2 w-full bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                {/* The Market Range (Gray) - actually the whole bar represents the range */}

                {/* My Position Marker */}
                <div
                    className={cn("absolute top-0 bottom-0 w-2 rounded-full shadow-sm transition-all border border-white", colorClass)}
                    style={{ left: `calc(${percentage}% - 4px)` }}
                />
            </div>
        </div>
    )
}

function MiniSparkline({ myData, rivalData }: { myData: any[], rivalData: any[] }) {
    // Combine for simple view, or just show mine vs rival average
    // Preparing data for recharts
    const data = myData.map((d, i) => ({
        day: i,
        me: d.price,
        rival: rivalData[i].price > 0 ? rivalData[i].price : null // Don't plot 0 for stockout unless intended
    }))

    return (
        <div className="h-[40px] w-[120px]">
            <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data}>
                    <Line type="monotone" dataKey="me" stroke="#3b82f6" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="rival" stroke="#ef4444" strokeWidth={1} strokeDasharray="3 3" dot={false} />
                </LineChart>
            </ResponsiveContainer>
        </div>
    )
}

// --- Main Page Component ---

export default function CompetitionPage() {
    return (
        <div className="space-y-6">
            {/* Header / Title */}
            <div>
                <h2 className="text-3xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
                    <Target className="w-8 h-8 text-blue-600" />
                    Monitoramento de Concorrência
                </h2>
                <p className="text-muted-foreground">War Room: Inteligência de Mercado e Arbitragem</p>
            </div>

            {/* KPI Radar */}
            <div className="grid gap-4 md:grid-cols-4">
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Índice de Competitividade</CardTitle>
                        <Trophy className="h-4 w-4 text-emerald-600" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-emerald-600">85%</div>
                        <p className="text-xs text-muted-foreground">Win Rate (Últimos 7 dias)</p>
                    </CardContent>
                </Card>
                <Card className="bg-rose-50 border-rose-100">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium text-rose-900">Ameaças Críticas</CardTitle>
                        <AlertTriangle className="h-4 w-4 text-rose-600" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-rose-700">3</div>
                        <p className="text-xs text-rose-600/80">Produtos &gt; 20% do Mercado</p>
                    </CardContent>
                </Card>
                <Card className="bg-amber-50 border-amber-100">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium text-amber-900">Oportunidades de Ouro</CardTitle>
                        <Zap className="h-4 w-4 text-amber-600" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-amber-700">2</div>
                        <p className="text-xs text-amber-600/80">Concorrentes Sem Estoque</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Produtos Monitorados</CardTitle>
                        <Search className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">142</div>
                        <p className="text-xs text-muted-foreground">SKUs ativos no Radar</p>
                    </CardContent>
                </Card>
            </div>

            {/* Opportunity Alert */}
            <Alert className="border-amber-200 bg-amber-50">
                <Zap className="h-4 w-4 text-amber-600" />
                <AlertTitle className="text-amber-800 font-bold">Alerta de Arbitragem Detectado!</AlertTitle>
                <AlertDescription className="text-amber-700">
                    O concorrente <strong>Loja do Boxe</strong> ficou sem estoque do produto <strong>Kit 3 Pares Meia</strong>.
                    Sugestão de manobra: <span className="font-bold underline cursor-pointer">Aumentar preço em 10% (R$ 32,90)</span> para capturar margem extra.
                </AlertDescription>
            </Alert>

            {/* The Matrix Table */}
            <Card>
                <CardHeader>
                    <CardTitle>Inteligência de Mercado (Top SKUs)</CardTitle>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-[300px]">Produto</TableHead>
                                <TableHead className="text-center">Meu Preço</TableHead>
                                <TableHead className="w-[200px]">Posição no Mercado</TableHead>
                                <TableHead>Melhor Oferta Rival</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="text-right">Ação</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {COMPETITION_DATA.map((product) => (
                                <TableRow key={product.id}>
                                    <TableCell>
                                        <div className="flex items-center gap-3">
                                            {/* Mock Image Placeholder */}
                                            <div className="w-10 h-10 rounded bg-slate-100 flex items-center justify-center shrink-0">
                                                <ShoppingBag className="w-5 h-5 text-slate-400" />
                                            </div>
                                            <div>
                                                <div className="font-medium text-slate-900">{product.name}</div>
                                                <div className="flex items-center gap-2 mt-1">
                                                    <span className="text-xs text-muted-foreground font-mono">{product.sku}</span>
                                                    <Badge variant="outline" className="text-[9px] h-4 px-1">{product.category}</Badge>
                                                </div>
                                            </div>
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-center">
                                        <div className="font-bold text-slate-900">R$ {product.myPrice.toFixed(2)}</div>
                                        <div className="mt-1 flex justify-center">
                                            <MiniSparkline myData={product.history} rivalData={product.rivalHistory} />
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <PricePositionBar
                                            current={product.myPrice}
                                            min={product.marketMin}
                                            max={product.marketMax}
                                        />
                                    </TableCell>
                                    <TableCell>
                                        <div className="space-y-1">
                                            {product.bestRival.isStockout ? (
                                                <Badge variant="destructive" className="bg-slate-100 text-slate-500 hover:bg-slate-100 border-slate-200">
                                                    <AlertCircle className="w-3 h-3 mr-1" /> Sem Estoque
                                                </Badge>
                                            ) : (
                                                <>
                                                    <div className="font-bold text-slate-900">R$ {product.bestRival.price.toFixed(2)}</div>
                                                    <Badge variant="secondary" className={cn("text-[10px] h-4 px-1", product.bestRival.channelColor)}>
                                                        {product.bestRival.channel}
                                                    </Badge>
                                                </>
                                            )}
                                            <div className="text-[10px] text-muted-foreground truncate max-w-[120px]">
                                                {product.bestRival.isStockout ? `Rival: ${product.bestRival.name}` : `por ${product.bestRival.name}`}
                                            </div>
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        {product.status === 'winning' && (
                                            <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100 border-emerald-200 shadow-none">
                                                <Trophy className="w-3 h-3 mr-1" /> Vencendo
                                            </Badge>
                                        )}
                                        {product.status === 'losing' && (
                                            <Badge className="bg-rose-100 text-rose-700 hover:bg-rose-100 border-rose-200 shadow-none">
                                                <AlertTriangle className="w-3 h-3 mr-1" /> Perdendo
                                            </Badge>
                                        )}
                                        {product.status === 'opportunity' && (
                                            <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100 border-amber-200 shadow-none animate-pulse">
                                                <Zap className="w-3 h-3 mr-1" /> Oportunidade
                                            </Badge>
                                        )}
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <Button variant="outline" size="sm" className="h-8 text-xs">
                                            Match Price
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    )
}
