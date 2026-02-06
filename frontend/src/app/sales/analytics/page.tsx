'use client'

import { SalesForecastChart } from "@/components/modules/sales/SalesForecastChart"
import { InsightsList } from "@/components/modules/sales/InsightsList"
import { useSalesForecast, useSalesTopProducts } from "@/hooks/use-sales"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { ArrowLeft, BrainCircuit, LayoutGrid, Calendar } from "lucide-react"
import Link from "next/link"
import { ParetoChart } from "@/components/modules/sales/ParetoChart"

export default function SalesAnalyticsPage() {
    const { data } = useSalesForecast()
    const { data: topProducts, isLoading: isLoadingPareto } = useSalesTopProducts()

    return (
        <div className="min-h-screen bg-slate-50/50 p-6 lg:p-8">
            <div className="max-w-[1600px] mx-auto space-y-8">

                {/* --- Row 1: Header --- */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1">
                        <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                            Inteligência de Vendas
                        </h2>
                        <p className="text-muted-foreground">
                            Monitoramento de tendências, previsões e oportunidades.
                        </p>
                    </div>

                    <div className="flex items-center gap-2">
                        <Button variant="outline" className="bg-white dark:bg-card gap-2">
                            <Calendar className="h-4 w-4" />
                            Fevereiro 2026
                        </Button>
                        <Link href="/sales">
                            <Button variant="ghost" className="gap-2">
                                <ArrowLeft className="h-4 w-4" />
                                Voltar para Operação
                            </Button>
                        </Link>
                    </div>
                </div>

                {/* --- Main Grid --- */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

                    {/* --- Row 2: Forecast (2/3) & Insights (1/3) --- */}

                    {/* Coluna 1 e 2: Previsão */}
                    <div className="col-span-1 lg:col-span-2">
                        <SalesForecastChart />
                    </div>

                    {/* Coluna 3: Insights */}
                    <div className="col-span-1">
                        <Card className="h-full border-0 shadow-sm bg-white dark:bg-card">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-lg">
                                    <LayoutGrid className="h-5 w-5 text-primary" />
                                    Alertas & Oportunidades
                                </CardTitle>
                                <CardDescription>Smart Insights detectados pela IA</CardDescription>
                            </CardHeader>
                            <CardContent>
                                <InsightsList insights={data?.insights} />
                            </CardContent>
                        </Card>
                    </div>

                    {/* --- Row 3: Pareto (Full Width) --- */}
                    <div className="col-span-1 lg:col-span-3">
                        <ParetoChart data={topProducts} isLoading={isLoadingPareto} />
                    </div>
                </div>

            </div>
        </div>
    )
}
