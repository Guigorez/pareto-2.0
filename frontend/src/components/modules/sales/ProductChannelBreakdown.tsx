import { useEffect, useState } from "react"
import { ProductChannelStats } from "@/types/dashboard"
import api from "@/services/api"
import { Loader2, Store, ShoppingBag, Package } from "lucide-react"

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
        <div className="p-8 text-slate-500 text-sm text-center bg-slate-50/50 dark:bg-slate-900/40 rounded-lg flex flex-col items-center border border-dashed border-slate-200 dark:border-slate-800">
            <Package className="h-8 w-8 text-slate-300 mb-2" />
            <p className="font-medium text-slate-600 dark:text-slate-400">SKU não identificado para "{productName || 'este produto'}"</p>
            <p className="text-xs mt-1 text-slate-400">Reinicie o servidor backend para sincronizar os códigos dos produtos.</p>
        </div>
    )

    if (loading) return (
        <div className="flex justify-center items-center py-8">
            <Loader2 className="animate-spin h-6 w-6 text-indigo-600" />
            <span className="ml-2 text-sm text-slate-500">Carregando detalhes...</span>
        </div>
    )

    if (error) return (
        <div className="text-rose-500 p-4 text-sm bg-rose-50 rounded-lg border border-rose-100 flex items-center justify-center">
            Erro ao carregar detalhes do produto. Tente novamente mais tarde.
        </div>
    )

    if (!data.length) return (
        <div className="text-slate-500 p-8 text-sm text-center bg-slate-50/50 rounded-lg flex flex-col items-center">
            <Store className="h-8 w-8 text-slate-300 mb-2" />
            Nenhuma venda encontrada por canal para este período.
        </div>
    )

    // Calculate totals for progress bars
    const grandTotal = data.reduce((acc, curr) => acc + curr.total_revenue, 0)

    return (
        <div className="p-6 bg-slate-50/50 dark:bg-slate-900/40 border-t border-slate-100 dark:border-slate-800 animate-in slide-in-from-top-2 duration-300">
            <div className="flex items-center gap-2 mb-6">
                <Store className="h-4 w-4 text-indigo-500" />
                <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200">Desempenho por Canal de Venda (Marketplace)</h4>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {data.map((channel) => {
                    const share = (channel.total_revenue / grandTotal) * 100

                    return (
                        <div
                            key={channel.channel}
                            className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group"
                        >
                            {/* Background Progress Bar */}
                            <div
                                className="absolute bottom-0 left-0 h-1 bg-indigo-500/20 w-full"
                            >
                                <div
                                    className="h-full bg-indigo-500 transition-all duration-1000 ease-out"
                                    style={{ width: `${share}%` }}
                                />
                            </div>

                            <div className="flex justify-between items-start mb-2">
                                <div className="text-xs font-bold text-slate-500 uppercase tracking-wider truncate max-w-[120px]" title={channel.channel}>
                                    {channel.channel}
                                </div>
                                <div className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                                    {share.toFixed(1)}%
                                </div>
                            </div>

                            <div className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-3 tracking-tight">
                                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(channel.total_revenue)}
                            </div>

                            <div className="grid grid-cols-2 gap-2 pt-3 border-t border-slate-100 dark:border-slate-700/50">
                                <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                                    <ShoppingBag className="h-3.5 w-3.5 text-slate-400" />
                                    <span className="text-xs font-medium">{channel.orders_count} <span className="text-[10px] text-slate-400 font-normal">pedidos</span></span>
                                </div>
                                <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400 justify-end">
                                    <Package className="h-3.5 w-3.5 text-slate-400" />
                                    <span className="text-xs font-medium">{channel.items_sold} <span className="text-[10px] text-slate-400 font-normal">itens</span></span>
                                </div>
                            </div>
                        </div>
                    )
                })}
            </div>
        </div>
    )
}
