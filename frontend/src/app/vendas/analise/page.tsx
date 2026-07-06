'use client'

import { useSalesTopProducts } from "@/hooks/use-sales"
import { Button } from "@/components/ui/button"
import { ArrowLeft, Calendar } from "lucide-react"
import Link from "next/link"
import { ParetoChart } from "@/components/modules/sales/ParetoChart"

export default function SalesAnalyticsPage() {
    const { data: topProducts, isLoading: isLoadingPareto } = useSalesTopProducts()

    return (
        <div className="min-h-screen bg-slate-50/50 p-6 lg:p-8">
            <div className="max-w-[1600px] mx-auto space-y-8">

                {/* --- Row 1: Header --- */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1">
                        <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                            Análise de Vendas
                        </h2>
                        <p className="text-muted-foreground">
                            Análise de desempenho e curva ABC.
                        </p>
                    </div>

                    <div className="flex items-center gap-2">
                        <Button variant="outline" className="bg-white dark:bg-card gap-2">
                            <Calendar className="h-4 w-4" />
                            Análise Atual
                        </Button>
                        <Link href="/vendas">
                            <Button variant="ghost" className="gap-2">
                                <ArrowLeft className="h-4 w-4" />
                                Voltar para Operação
                            </Button>
                        </Link>
                    </div>
                </div>

                {/* --- Main Grid --- */}
                <div className="grid grid-cols-1 gap-6">
                    {/* --- Row: Pareto (Full Width) --- */}
                    <div className="col-span-1">
                        <ParetoChart data={topProducts} isLoading={isLoadingPareto} />
                    </div>
                </div>

            </div>
        </div>
    )
}
