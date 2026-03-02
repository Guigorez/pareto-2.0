import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { ProductPerformance } from "@/types/dashboard"
import {
    Trophy,
    TrendingUp,
    Zap,
    ArrowDown,
    ChevronsUpDown,
    Package,
    ChevronDown,
    ChevronRight,
    Search
} from "lucide-react"
import { ProductChannelBreakdown } from "./ProductChannelBreakdown"
import { Fragment, useState } from "react"
import { Button } from "@/components/ui/button"

interface ProductRankingTableProps {
    products: ProductPerformance[]
}

export function ProductRankingTable({ products }: ProductRankingTableProps) {
    const [expandedKey, setExpandedKey] = useState<string | null>(null)

    const toggleExpand = (key: string) => {
        setExpandedKey(current => current === key ? null : key)
    }

    const formatNumber = (value: number) =>
        new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)

    return (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col h-full">
            {/* Table */}
            <div className="flex-1 overflow-x-auto overflow-y-hidden pb-2">
                <Table className="min-w-[850px]">
                    <TableHeader>
                        <TableRow className="bg-slate-50/50 dark:bg-slate-800/30 border-b border-slate-100 dark:border-slate-800 hover:bg-transparent">
                            <TableHead className="py-3 px-6 font-semibold w-16 text-center text-xs uppercase text-slate-500">Pos.</TableHead>
                            <TableHead className="py-3 px-4 font-semibold text-xs uppercase text-slate-500 group cursor-pointer hover:text-indigo-600 transition-colors">
                                <div className="flex items-center gap-1">
                                    Produto
                                    <ChevronsUpDown className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                                </div>
                            </TableHead>
                            <TableHead className="py-3 px-4 text-center font-semibold text-xs uppercase text-slate-500 group cursor-pointer hover:text-indigo-600 transition-colors">
                                <div className="flex items-center justify-center gap-1">
                                    Pedidos
                                    <ChevronsUpDown className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                                </div>
                            </TableHead>
                            <TableHead className="py-3 px-4 text-center font-semibold text-xs uppercase text-slate-500 group cursor-pointer hover:text-indigo-600 transition-colors">
                                <div className="flex items-center justify-center gap-1">
                                    Itens
                                    <ChevronsUpDown className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                                </div>
                            </TableHead>
                            <TableHead className="py-3 px-4 text-right font-semibold text-xs uppercase text-slate-500 group cursor-pointer hover:text-indigo-600 transition-colors">
                                <div className="flex items-center justify-end gap-1">
                                    Faturamento
                                    <ArrowDown className="h-3 w-3" />
                                </div>
                            </TableHead>
                            <TableHead className="py-3 px-6 text-center font-bold text-xs uppercase text-slate-500 bg-slate-50/10 cursor-pointer w-28">
                                <div className="flex items-center justify-center gap-1">
                                    Margem
                                    <ChevronsUpDown className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                                </div>
                            </TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {products.map((product, index) => {
                            // Use real SKU if available, else mock
                            const skuDisplay = product.product_sku || `SKU-${1000 + index * 45 + 23}`;
                            const isRising = index % 2 === 0;
                            const trendValue = Math.floor(Math.random() * 15) + 2;
                            const currentKey = product.product_sku || product.product_name;
                            const isExpanded = expandedKey === currentKey;

                            return (
                                <Fragment key={product.product_sku || product.product_name}>
                                    <TableRow
                                        key={product.product_name}
                                        className={`border-b border-slate-50 dark:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors group cursor-pointer ${isExpanded ? "bg-slate-50/80 dark:bg-slate-800/80" : ""}`}
                                        onClick={() => toggleExpand(currentKey)}
                                    >
                                        <TableCell className="py-4 px-6 text-center">
                                            <div className="flex items-center justify-center gap-2">
                                                {/* Expand Button */}
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-6 w-6 p-0 text-slate-400 hover:text-slate-600"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        toggleExpand(currentKey);
                                                    }}
                                                >
                                                    {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                                                </Button>

                                                <span className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold border ${index === 0
                                                    ? "bg-yellow-100 text-yellow-700 border-yellow-200"
                                                    : index === 1
                                                        ? "bg-slate-100 text-slate-600 border-slate-200"
                                                        : index === 2
                                                            ? "bg-orange-100 text-orange-700 border-orange-200"
                                                            : "bg-slate-50 text-slate-500 border-slate-100"
                                                    }`}>
                                                    {index + 1}
                                                </span>
                                            </div>
                                        </TableCell>
                                        <TableCell className="py-4 px-4">
                                            <div className="font-semibold text-slate-900 dark:text-slate-100 text-sm">{product.product_name}</div>
                                            <div className="flex items-center gap-2 mt-1">
                                                <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                                                    {skuDisplay}
                                                </span>
                                                {index < 3 && (
                                                    <span className={`flex items-center text-[10px] font-medium ${isRising ? 'text-emerald-600' : 'text-rose-600'}`}>
                                                        {isRising ? <TrendingUp className="h-3 w-3 mr-0.5" /> : <TrendingUp className="h-3 w-3 mr-0.5 rotate-180" />}
                                                        {trendValue}%
                                                    </span>
                                                )}
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-center font-medium text-slate-700 dark:text-slate-300 text-sm py-4">
                                            {product.orders_count}
                                        </TableCell>
                                        <TableCell className="text-center text-slate-500 text-sm py-4">
                                            {product.items_sold}
                                        </TableCell>
                                        <TableCell className="text-right py-4 px-4">
                                            <div className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                                                R$ {formatNumber(product.total_revenue)}
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-center py-4 px-6">
                                            {product.margin_percent ? (
                                                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-800/50">
                                                    {product.margin_percent.toFixed(1)}%
                                                </span>
                                            ) : (
                                                <span className="text-slate-400">-</span>
                                            )}
                                        </TableCell>
                                    </TableRow>

                                    {/* Expanded Row */}
                                    {isExpanded && (
                                        <TableRow className="bg-slate-50/30 dark:bg-slate-900/10 hover:bg-slate-50/30">
                                            <TableCell colSpan={6} className="p-0 border-b border-slate-100 dark:border-slate-800">
                                                <ProductChannelBreakdown
                                                    sku={product.product_sku || ""}
                                                    productName={product.product_name}
                                                />
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </Fragment>
                            )
                        })}
                    </TableBody>
                </Table>
            </div>
        </div>
    )
}
