import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { ProductPerformance } from "@/types/dashboard"
import { TrendingUp, Package, ShoppingBag } from "lucide-react"

interface ProductRankingTableProps {
    products: ProductPerformance[]
}

export function ProductRankingTable({ products }: ProductRankingTableProps) {
    const formatNumber = (value: number) =>
        new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)

    // Determinar badges especiais
    const getProductBadges = (product: ProductPerformance, index: number, allProducts: ProductPerformance[]) => {
        const badges: { label: string; icon?: React.ReactNode; color: string }[] = []

        // Maior faturamento = primeiro da lista
        if (index === 0) {
            badges.push({
                label: "MAIOR FATURAMENTO",
                icon: <TrendingUp className="h-3 w-3 mr-1" />,
                color: "bg-emerald-50 text-emerald-600 border-none"
            })
        }

        // Rank para outros produtos (apenas texto, discreto)
        if (index > 0) {
            badges.push({
                label: `RANK #${index + 1}`,
                color: "bg-transparent text-slate-400 border-none px-0"
            })
        }

        // Maior volume (mais itens vendidos)
        const maxItems = Math.max(...allProducts.map(p => p.items_sold))
        if (product.items_sold === maxItems && index !== 0) {
            badges.push({
                label: "MAIOR VOLUME",
                icon: <Package className="h-3 w-3 mr-1" />,
                color: "bg-orange-50 text-orange-600 border-none"
            })
        }

        // Mais pedidos
        const maxOrders = Math.max(...allProducts.map(p => p.orders_count))
        if (product.orders_count === maxOrders && index !== 0) {
            badges.push({
                label: "MAIS PEDIDOS",
                icon: <ShoppingBag className="h-3 w-3 mr-1" />,
                color: "bg-cyan-50 text-cyan-600 border-none"
            })
        }

        return badges
    }

    return (
        <div className="rounded-xl overflow-hidden border border-slate-100 dark:border-border bg-card shadow-sm">
            <Table>
                <TableHeader>
                    <TableRow className="bg-slate-800 hover:bg-slate-800 border-none">
                        <TableHead className="text-[10px] font-bold uppercase tracking-[0.2em] text-white py-4 px-4 h-12">
                            Produto
                        </TableHead>
                        <TableHead className="text-[10px] font-bold uppercase tracking-[0.2em] text-white text-center py-4 px-4 h-12">
                            Pedidos
                        </TableHead>
                        <TableHead className="text-[10px] font-bold uppercase tracking-[0.2em] text-white text-center py-4 px-4 h-12">
                            Itens
                        </TableHead>
                        <TableHead className="text-[10px] font-bold uppercase tracking-[0.2em] text-white text-right py-4 px-4 h-12">
                            Total
                        </TableHead>
                        <TableHead className="text-[10px] font-bold uppercase tracking-[0.2em] text-white text-center py-4 px-4 h-12">
                            Margem
                        </TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {products.map((product, index) => {
                        const badges = getProductBadges(product, index, products)

                        return (
                            <TableRow
                                key={product.product_name}
                                className="border-b border-slate-50 dark:border-border/50 hover:bg-slate-50/50 dark:hover:bg-muted/10 transition-colors"
                            >
                                <TableCell className="py-5 px-4">
                                    <div className="space-y-2">
                                        <p className="font-bold text-slate-700 dark:text-slate-100 uppercase text-[11px] leading-tight tracking-tight">
                                            {product.product_name}
                                        </p>
                                        <div className="flex flex-wrap items-center gap-2">
                                            {badges.map((badge, i) => (
                                                <Badge
                                                    key={i}
                                                    variant="outline"
                                                    className={`text-[9px] font-bold tracking-wider px-2 py-0.5 flex items-center ${badge.color}`}
                                                >
                                                    {badge.icon}
                                                    {badge.label}
                                                </Badge>
                                            ))}
                                        </div>
                                    </div>
                                </TableCell>
                                <TableCell className="text-center font-bold text-slate-600 dark:text-slate-400 text-sm py-5 px-4 w-24">
                                    {product.orders_count}
                                </TableCell>
                                <TableCell className="text-center font-bold text-slate-600 dark:text-slate-400 text-sm py-5 px-4 w-24">
                                    {product.items_sold}
                                </TableCell>
                                <TableCell className="text-right py-5 px-4 w-32">
                                    <div className="flex flex-col items-end">
                                        <span className="font-bold text-slate-700 dark:text-slate-200 text-sm">
                                            {formatNumber(product.total_revenue)}
                                        </span>
                                        <span className="text-[10px] font-bold text-slate-300 dark:text-slate-600 scale-90 origin-right">R$</span>
                                    </div>
                                </TableCell>
                                <TableCell className="text-center py-5 px-4 w-28">
                                    <Badge
                                        className="bg-emerald-50 text-emerald-600 border-none hover:bg-emerald-100 font-bold text-[11px] px-3 py-1 rounded-full min-w-[60px] flex justify-center mx-auto"
                                    >
                                        {product.margin_percent}%
                                    </Badge>
                                </TableCell>
                            </TableRow>
                        )
                    })}
                </TableBody>
            </Table>
        </div>
    )
}
