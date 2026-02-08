'use client'

import { useSearchParams } from "next/navigation"
import { useSalesDashboard, useSalesForecast, useSalesTopProducts } from "@/hooks/use-sales"
import { KPICards } from "@/components/modules/sales/KPICards"
import { ProductRankingTable } from "@/components/modules/sales/ProductRankingTable"
import { ChannelChart } from "@/components/modules/sales/ChannelChart"
import { SalesForecastChart } from "@/components/modules/sales/SalesForecastChart"
import { InsightsList } from "@/components/modules/sales/InsightsList"
import { ParetoChart } from "@/components/modules/sales/ParetoChart"
import { Loader2, AlertCircle, ListOrdered, TrendingUp, BarChart3, LayoutGrid } from "lucide-react"
import { DateRangeFilter } from "@/components/common/DateRangeFilter"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"

export default function SalesPage() {
    const searchParams = useSearchParams()

    // Parse dates from URL or undefined
    const startDate = searchParams.get('start_date') ? new Date(searchParams.get('start_date')!) : undefined
    const endDate = searchParams.get('end_date') ? new Date(searchParams.get('end_date')!) : undefined

    const { data, isLoading, error } = useSalesDashboard({ startDate, endDate })
    const { data: forecastData } = useSalesForecast()
    const { data: topProducts, isLoading: isLoadingPareto } = useSalesTopProducts()

    if (isLoading) {
        return (
            <div className="flex h-screen items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
            </div>
        )
    }

    if (error || !data) {
        return (
            <div className="flex h-[50vh] items-center justify-center p-4">
                <Alert variant="destructive" className="max-w-md">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Erro ao carregar dados</AlertTitle>
                    <AlertDescription>
                        Falha ao conectar com o servidor. Verifique se o backend está rodando em http://localhost:8000.
                    </AlertDescription>
                </Alert>
            </div>
        )
    }

    return (
        <div className="space-y-4 p-2 lg:p-4">
            {/* Page Header */}


            <Tabs defaultValue="operacao" className="space-y-6">
                <div className="border-b border-slate-200 dark:border-slate-800">
                    <TabsList className="bg-transparent h-auto p-0 gap-8 justify-start border-none shadow-none">
                        <TabsTrigger
                            value="operacao"
                            className="relative bg-transparent !border-none data-[state=active]:!border-b-2 data-[state=active]:!border-primary data-[state=active]:bg-transparent data-[state=active]:!shadow-none data-[state=active]:text-primary rounded-none pb-4 pt-2 px-0 text-sm font-medium text-slate-400 hover:text-slate-600 transition-all duration-300 !ring-0 !outline-none focus:!ring-0 focus:!outline-none focus-visible:!ring-0 focus-visible:!outline-none focus-visible:ring-offset-0"
                        >
                            Operacional
                        </TabsTrigger>
                        <TabsTrigger
                            value="estrategia"
                            className="relative bg-transparent !border-none data-[state=active]:!border-b-2 data-[state=active]:!border-primary data-[state=active]:bg-transparent data-[state=active]:!shadow-none data-[state=active]:text-primary rounded-none pb-4 pt-2 px-0 text-sm font-medium text-slate-400 hover:text-slate-600 transition-all duration-300 !ring-0 !outline-none focus:!ring-0 focus:!outline-none focus-visible:!ring-0 focus-visible:!outline-none focus-visible:ring-offset-0"
                        >
                            Estratégico
                        </TabsTrigger>
                    </TabsList>
                </div>

                <TabsContent value="operacao" className="space-y-6 animate-in fade-in-50 duration-500">
                    {/* KPIs Operacionais */}
                    <KPICards data={data.kpis} />

                    {/* Content Grid (Focado em Gestão) */}
                    <div className="grid gap-6 grid-cols-1 xl:grid-cols-3">
                        {/* Bloco 1: Tabela de Ranking (2/3 no XL) */}
                        <div className="xl:col-span-2 space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-1 min-h-[40px]">
                                <h2 className="text-xl font-bold tracking-tight flex items-center gap-2">
                                    Ranking de Produtos
                                    <span className="text-xs font-normal text-muted-foreground tracking-normal bg-muted px-2 py-0.5 rounded-full">
                                        {startDate && endDate && startDate.toISOString().split('T')[0] === endDate.toISOString().split('T')[0]
                                            ? 'Hoje'
                                            : 'Período Selecionado'}
                                    </span>
                                </h2>
                                <DateRangeFilter />
                            </div>
                            <div className="overflow-x-auto">
                                <ProductRankingTable products={data.top_products} />
                            </div>
                        </div>

                        {/* Bloco 2: Canais de Venda (1/3 no XL) */}
                        <div className="xl:col-span-1 space-y-4 text-sm flex flex-col">
                            <div className="hidden xl:block min-h-[40px]" /> {/* Spacer to align with column 1 header */}
                            <ChannelChart channels={data.channel_performance} />
                        </div>
                    </div>
                </TabsContent>

                <TabsContent value="estrategia" className="space-y-6 animate-in fade-in-50 duration-500">
                    {/* Row 1: Forecast & Insights */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        {/* Coluna 1 e 2: Previsão */}
                        <div className="col-span-1 lg:col-span-2">
                            <SalesForecastChart />
                        </div>

                        {/* Coluna 3: Insights */}
                        <div className="col-span-1">
                            <Card className="h-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl">
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2 text-lg font-bold">
                                        <LayoutGrid className="h-5 w-5 text-primary" />
                                        Alertas & Oportunidades
                                    </CardTitle>
                                    <CardDescription>Smart Insights detectados pela IA</CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <InsightsList insights={forecastData?.insights} />
                                </CardContent>
                            </Card>
                        </div>

                        {/* Row 2: Pareto (Full Width) */}
                        <div className="col-span-1 lg:col-span-3">
                            <ParetoChart data={topProducts} isLoading={isLoadingPareto} />
                        </div>
                    </div>
                </TabsContent>
            </Tabs>
        </div>
    )
}
