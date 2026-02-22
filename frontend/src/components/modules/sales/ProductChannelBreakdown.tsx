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

            <div className="space-y-3">
                {data.map((channel) => {
                    const share = (channel.total_revenue / grandTotal) * 100

                    return (
                        <div
                            key={channel.channel}
                            className="bg-white dark:bg-slate-800/50 p-4 rounded-xl border border-slate-200 dark:border-slate-700/50 hover:border-indigo-200 dark:hover:border-indigo-500/30 transition-all group"
                        >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 bg-indigo-50 dark:bg-indigo-500/10 rounded-lg text-indigo-600 dark:text-indigo-400">
                                        <Store className="h-5 w-5" />
                                    </div>
                                    <div>
                                        <div className="text-sm font-bold text-slate-800 dark:text-slate-200 uppercase tracking-tight flex items-center gap-2">
                                            {channel.channel.replace(" ANIMO SHOP", "").trim() || 'Marketplace'}
                                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400">
                                                {share.toFixed(1)}%
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-3 mt-1">
                                            <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                                                <ShoppingBag className="h-3 w-3" />
                                                <span>{channel.orders_count} pedidos</span>
                                            </div>
                                            <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                                                <Package className="h-3 w-3" />
                                                <span>{channel.items_sold} itens</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex flex-col items-start sm:items-end gap-1.5">
                                    <div className="text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                                        {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(channel.total_revenue)}
                                    </div>
                                    {/* Progress Bar Container */}
                                    <div className="w-full sm:w-48 h-1.5 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                                        <div
                                            className="h-full bg-indigo-500 rounded-full transition-all duration-1000 ease-out"
                                            style={{ width: `${share}%` }}
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>
                    )
                })}
            </div>
        </div>
    )
}
