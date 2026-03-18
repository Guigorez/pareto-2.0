'use client'

import { useSearchParams } from "next/navigation"
import { endOfMonth, isSameDay, startOfMonth, subMonths } from "date-fns"
import { useSalesDashboard } from "@/hooks/use-sales"
import { KPICards } from "@/components/modules/sales/KPICards"
import { ProductRankingTable } from "@/components/modules/sales/ProductRankingTable"
import { ChannelMiniBar } from "@/components/modules/sales/ChannelMiniBar"
import { Loader2, AlertCircle } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { StrategicDashboard } from "@/components/modules/sales/StrategicDashboard"
import { BuyerDashboard } from "@/components/modules/sales/buyer/BuyerDashboard"

function SalesPageContent() {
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

                    {/* Content Section (Focado em Gestão) */}
                    <div className="space-y-4">
                        <ChannelMiniBar channels={data.channel_performance} />

                        <div className="space-y-4">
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
                            <div className="overflow-x-auto w-full">
                                <ProductRankingTable products={data.top_products} startDate={startDate} endDate={endDate} />
                            </div>
                        </div>
                    </div>
                </TabsContent>

                <TabsContent value="estrategia" className="space-y-4 animate-in fade-in-50 duration-500">
                    <StrategicDashboard />
                </TabsContent>

                <TabsContent value="buyer" className="space-y-4 animate-in fade-in-50 duration-500">
                    <BuyerDashboard />
                </TabsContent>

            </Tabs>
        </div>
    )
}

import { Suspense } from 'react';
export default function SalesPage() {
    return (
        <Suspense fallback={<div className="flex h-screen items-center justify-center"><Loader2 className="h-8 w-8 text-blue-600 animate-spin" /></div>}>
            <SalesPageContent />
        </Suspense>
    );
}
