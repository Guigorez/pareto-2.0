import { useEffect, useState } from "react"
import { ProductChannelStats } from "@/types/dashboard"
import api from "@/services/api"
import { Loader2, Store, Package } from "lucide-react"
import { cn, getMarginColorClass } from "@/lib/utils"
import { TableRow, TableCell } from "@/components/ui/table"

interface ProductChannelBreakdownProps {
    sku: string
    productName?: string
    startDate?: Date
    endDate?: Date
}

export function ProductChannelBreakdown({ sku, productName, startDate, endDate }: ProductChannelBreakdownProps) {
    const [data, setData] = useState<ProductChannelStats[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(false)

    useEffect(() => {
        const fetchData = async () => {
            if (!sku || sku === "undefined") {
                setLoading(false)
                return
            }

            setLoading(true)
            try {
                const params = new URLSearchParams()
                if (startDate) params.append("start_date", startDate.toISOString().split('T')[0])
                if (endDate) params.append("end_date", endDate.toISOString().split('T')[0])

                const response = await api.get<ProductChannelStats[]>(`/sales/analytics/product/${sku}/channels?${params.toString()}`)
                setData(response.data)
            } catch (err) {
                console.error(err)
                setError(true)
            } finally {
                setLoading(false)
            }
        }

        fetchData()
    }, [sku, startDate, endDate])

    if (!sku || sku === "undefined") return (
        <TableRow className="bg-slate-50/40 dark:bg-slate-900/20">
            <TableCell colSpan={6} className="p-8 text-center text-slate-500 border-b border-slate-100">
                <Package className="h-5 w-5 text-slate-300 mx-auto mb-2" />
                <p className="font-medium text-sm">SKU não identificado</p>
            </TableCell>
        </TableRow>
    )

    if (loading) return (
        <TableRow className="bg-slate-50/40 dark:bg-slate-900/20">
            <TableCell colSpan={6} className="py-8 text-center text-slate-500 border-b border-slate-100">
                <Loader2 className="animate-spin h-5 w-5 mx-auto text-indigo-500" />
            </TableCell>
        </TableRow>
    )

    if (error) return (
        <TableRow className="bg-rose-50/30">
            <TableCell colSpan={6} className="py-4 text-center text-rose-500 text-sm border-b border-rose-100">
                Erro ao carregar canais
            </TableCell>
        </TableRow>
    )

    if (!data.length) return (
        <TableRow className="bg-slate-50/40 dark:bg-slate-900/20">
            <TableCell colSpan={6} className="py-6 text-center text-slate-500 text-sm border-b border-slate-100">
                Nenhum canal encontrado
            </TableCell>
        </TableRow>
    )

    const grandTotal = data.reduce((acc, curr) => acc + curr.total_revenue, 0)

    return (
        <>
            {data.map((channel) => {
                const share = (channel.total_revenue / grandTotal) * 100
                const channelName = channel.channel.replace(" ANIMO SHOP", "").trim() || 'Marketplace'

                return (
                    <TableRow
                        key={channel.channel}
                        className="bg-slate-50/40 dark:bg-slate-900/20 hover:bg-slate-100/50 dark:hover:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800"
                    >
                        <TableCell className="border-r border-slate-100/50 dark:border-slate-800/50"></TableCell>
                        <TableCell className="py-3 px-4">
                            <div className="flex items-center gap-3 pl-4">
                                <div className="p-1.5 bg-indigo-100/50 dark:bg-indigo-500/10 rounded text-indigo-500">
                                    <Store className="h-3.5 w-3.5" />
                                </div>
                                <div className="font-semibold text-slate-700 dark:text-slate-300 text-sm flex items-center gap-2 uppercase tracking-tight">
                                    {channelName}
                                    <span className="text-[10px] bg-white dark:bg-slate-800 px-1.5 py-0.5 rounded shadow-sm border border-slate-200 dark:border-slate-700 text-slate-500 font-medium">
                                        {share.toFixed(1)}%
                                    </span>
                                </div>
                            </div>
                        </TableCell>
                        <TableCell className="text-center font-medium text-slate-600 dark:text-slate-400 text-sm py-3">
                            {channel.orders_count}
                        </TableCell>
                        <TableCell className="text-center text-slate-500 text-sm py-3">
                            {channel.items_sold}
                        </TableCell>
                        <TableCell className="text-right py-3 px-4">
                            <div className="font-semibold text-slate-700 dark:text-slate-300 text-sm">
                                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(channel.total_revenue)}
                            </div>
                        </TableCell>
                        <TableCell className="text-center py-3 px-6">
                            {channel.margin_percent !== undefined && (
                                <span className={cn(
                                    "inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[11px] font-semibold min-w-[3.5rem]",
                                    getMarginColorClass(channel.margin_percent)
                                )}>
                                    {channel.margin_percent.toFixed(1)}%
                                </span>
                            )}
                        </TableCell>
                    </TableRow>
                )
            })}
        </>
    )
}
