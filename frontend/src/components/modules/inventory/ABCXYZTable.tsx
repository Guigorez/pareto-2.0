import React from 'react'
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { ABCXYZProduct } from "@/api/abc-xyz"
import { cn } from "@/lib/utils"

interface ABCXYZTableProps {
    data: ABCXYZProduct[]
    filter: { abc: string | null; xyz: string | null }
}

export function ABCXYZTable({ data, filter }: ABCXYZTableProps) {
    const filteredData = data.filter(p => {
        if (!filter.abc && !filter.xyz) return true
        return p.abc === filter.abc && p.xyz === filter.xyz
    })

    const formatCurrency = (val: number) => {
        return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)
    }

    const getABCBadge = (abc: string) => {
        const colors: Record<string, string> = {
            'A': "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400",
            'B': "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400",
            'C': "bg-slate-100 text-slate-600 dark:bg-[#050505] dark:text-slate-400"
        }
        return (
            <Badge variant="outline" className={cn("font-black text-xs border-none", colors[abc])}>
                {abc}
            </Badge>
        )
    }

    const getXYZBadge = (xyz: string) => {
        const colors: Record<string, string> = {
            'X': "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400",
            'Y': "bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-400",
            'Z': "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-400"
        }
        return (
            <Badge variant="outline" className={cn("font-black text-xs border-none", colors[xyz])}>
                {xyz}
            </Badge>
        )
    }

    return (
        <div className="bg-white dark:bg-[#0a0a0a] rounded-xl border border-slate-200 dark:border-white/[0.08] overflow-hidden shadow-sm">
            <Table>
                <TableHeader>
                    <TableRow className="bg-slate-50/50 dark:bg-[#050505]/30 border-b border-slate-100 dark:border-white/[0.08] hover:bg-transparent">
                        <TableHead className="py-4 px-6 font-bold text-[10px] uppercase text-slate-500 tracking-wider">Produto</TableHead>
                        <TableHead className="py-4 px-4 font-bold text-[10px] uppercase text-slate-500 tracking-wider text-center">Curva</TableHead>
                        <TableHead className="py-4 px-4 font-bold text-[10px] uppercase text-slate-500 tracking-wider text-center">Variab.</TableHead>
                        <TableHead className="py-4 px-4 font-bold text-[10px] uppercase text-slate-500 tracking-wider text-right">Receita (6M)</TableHead>
                        <TableHead className="py-4 px-4 font-bold text-[10px] uppercase text-slate-500 tracking-wider text-right">Inv. Atual</TableHead>
                        <TableHead className="py-4 px-6 font-bold text-[10px] uppercase text-slate-500 tracking-wider">Estratégia Sugerida</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {filteredData.length > 0 ? (
                        filteredData.map((product) => (
                            <TableRow key={product.sku} className="border-b border-slate-50 dark:border-white/[0.08] hover:bg-slate-50/50 dark:hover:bg-[#050505]/50 transition-colors">
                                <TableCell className="py-4 px-6">
                                    <div className="font-bold text-slate-900 dark:text-slate-100 text-sm whitespace-nowrap overflow-hidden text-ellipsis max-w-[250px]" title={product.name}>
                                        {product.name}
                                    </div>
                                    <div className="text-[10px] text-slate-400 font-medium uppercase mt-0.5">SKU-{product.sku}</div>
                                </TableCell>
                                <TableCell className="py-4 px-4 text-center">
                                    {getABCBadge(product.abc)}
                                    <div className="text-[10px] text-slate-400 font-medium mt-1">{product.revenue_share}%</div>
                                </TableCell>
                                <TableCell className="py-4 px-4 text-center">
                                    {getXYZBadge(product.xyz)}
                                    <div className="text-[10px] text-slate-400 font-medium mt-1">CV {product.cv_percentage}%</div>
                                </TableCell>
                                <TableCell className="py-4 px-4 text-right">
                                    <div className="font-bold text-slate-900 dark:text-white text-sm">{formatCurrency(product.revenue)}</div>
                                    <div className="text-[10px] text-slate-400 font-medium uppercase mt-0.5">{product.avg_weekly_qty}/sem média</div>
                                </TableCell>
                                <TableCell className="py-4 px-4 text-right">
                                    <div className="font-bold text-slate-900 dark:text-white text-sm">{formatCurrency(product.stock_value)}</div>
                                    <div className="text-[10px] text-slate-400 font-medium uppercase mt-0.5">{product.stock_qty} un</div>
                                </TableCell>
                                <TableCell className="py-4 px-6">
                                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                                        {product.strategy}
                                    </span>
                                </TableCell>
                            </TableRow>
                        ))
                    ) : (
                        <TableRow>
                            <TableCell colSpan={6} className="h-24 text-center text-slate-500">
                                Nenhum produto encontrado para este quadrante.
                            </TableCell>
                        </TableRow>
                    )}
                </TableBody>
            </Table>
        </div>
    )
}
