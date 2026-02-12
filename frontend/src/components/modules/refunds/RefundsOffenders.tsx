'use client'

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { RefundOffender, useRefundOffenders } from "@/hooks/use-refunds"
import { Loader2, PackageX } from "lucide-react"

export function RefundsOffenders() {
    const { data: offenders, isLoading } = useRefundOffenders()

    if (isLoading) {
        return (
            <div className="h-[200px] border rounded-xl flex flex-col items-center justify-center text-slate-400 bg-slate-50">
                <Loader2 className="h-6 w-6 animate-spin mb-2" />
                <span className="text-xs">Identificando ofensores...</span>
            </div>
        )
    }

    if (!offenders || offenders.length === 0) {
        return (
            <Card className="h-full border-slate-200 dark:border-slate-800 shadow-sm">
                <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                        Principais Ofensores
                    </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col items-center justify-center h-[180px] text-slate-400">
                    <PackageX className="h-8 w-8 mb-2 opacity-20" />
                    <p className="text-sm">Nenhum dado de produto registrado.</p>
                </CardContent>
            </Card>
        )
    }

    const maxCount = Math.max(...offenders.map(o => o.count))

    return (
        <Card className="h-full border-slate-200 dark:border-slate-800 shadow-sm">
            <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Principais Ofensores (Pareto)
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
                {offenders.map((item, index) => (
                    <div key={index} className="space-y-1">
                        <div className="flex justify-between items-center text-sm">
                            <span className="font-medium text-slate-700 dark:text-slate-300 truncate max-w-[180px]" title={item.product_name || "Sem Nome"}>
                                {item.product_name || "Produto N/I"}
                            </span>
                            <div className="text-right">
                                <span className="font-bold text-slate-900 dark:text-white mr-1">{item.count}</span>
                                <span className="text-xs text-slate-400">devoluções</span>
                            </div>
                        </div>
                        <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                            <div
                                className="h-full bg-rose-500 rounded-full"
                                style={{ width: `${(item.count / maxCount) * 100}%` }}
                            />
                        </div>
                    </div>
                ))}
            </CardContent>
        </Card>
    )
}
