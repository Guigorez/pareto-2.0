'use client'

import { useSearchParams } from "next/navigation"
import { endOfMonth, isSameDay, startOfMonth, subMonths } from "date-fns"
import { useSalesDashboard } from "@/hooks/use-sales"
import { KPICards } from "@/components/modules/sales/KPICards"
import { ProductRankingTable } from "@/components/modules/sales/ProductRankingTable"
import { ChannelChart } from "@/components/modules/sales/ChannelChart"
import { Loader2, AlertCircle } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Tabs, TabsContent } from "@/components/ui/tabs"

export default function SalesPage() {
    const searchParams = useSearchParams()

    // Parse dates from URL or undefined
    // Fix: Append T00:00:00 to force local time interpretation instead of UTC
    // Without this, "2024-02-11" becomes "2024-02-11T00:00:00Z" which is "2024-02-10T21:00:00-03:00"
    const startDateParam = searchParams.get('start_date')
    const endDateParam = searchParams.get('end_date')

    const startDate = startDateParam ? new Date(`${startDateParam}T00:00:00`) : undefined
    const endDate = endDateParam ? new Date(`${endDateParam}T00:00:00`) : undefined

    const { data, isLoading, error } = useSalesDashboard({ startDate, endDate })
    const today = new Date()
    const isCurrentMonth = Boolean(
        startDate &&
        endDate &&
        isSameDay(startDate, startOfMonth(today)) &&
        isSameDay(endDate, endOfMonth(today))
    )
    const previousMonth = subMonths(today, 1)
    const previousMonthStart = startOfMonth(previousMonth)
    const previousMonthEnd = endOfMonth(previousMonth)
    const { data: previousMonthData } = useSalesDashboard({
        startDate: previousMonthStart,
        endDate: previousMonthEnd,
        enabled: isCurrentMonth,
    })

    if (isLoading) {
        return (
            <div className="flex h-screen items-center justify-center">
                <Loader2 className="h-8 w-8 text-emerald-600" />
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

    const activeTab = searchParams.get('tab') || 'operacao'

    return (
        <div className="space-y-2 py-1 lg:py-2">
            {/* Page Header - Tabs moved to SecondaryHeader */}
            <Tabs value={activeTab} className="space-y-4">

                <TabsContent value="operacao" className="space-y-4 animate-in fade-in-50 duration-500">
                    {/* KPIs Operacionais */}
                    <KPICards
                        data={data.kpis}
                        series={data.kpi_series}
                        comparison={isCurrentMonth ? previousMonthData?.kpis : undefined}
                        comparisonLabel={isCurrentMonth ? "vs. mês anterior" : "vs. ontem"}
                    />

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

            </Tabs>
        </div>
    )
}
