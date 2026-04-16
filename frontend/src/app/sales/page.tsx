'use client'

import { useSearchParams, useRouter, usePathname } from "next/navigation"
import { useState } from "react"
import { endOfMonth, isSameDay, startOfMonth, subMonths } from "date-fns"
import { useSalesDashboard } from "@/hooks/use-sales"
import { useAdsDashboard } from "@/hooks/use-ads"
import { KPICards } from "@/components/modules/sales/KPICards"
import { ProductRankingTable } from "@/components/modules/sales/ProductRankingTable"
import { ChannelMiniBar } from "@/components/modules/sales/ChannelMiniBar"
import { Loader2, AlertCircle } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { StrategicDashboard } from "@/components/modules/sales/StrategicDashboard"
import { BuyerDashboard } from "@/components/modules/sales/buyer/BuyerDashboard"
import { TopStatesCard } from "@/components/modules/sales/TopStatesCard"
import { DateRangeFilter } from "@/components/common/DateRangeFilter"
import { useBuyerProfile } from "@/hooks/use-sales"

export default function SalesPage() {
    const searchParams = useSearchParams()
    const router = useRouter()
    const pathname = usePathname()

    const handleTabChange = (tab: string) => {
        const params = new URLSearchParams(searchParams.toString())
        params.set('tab', tab)
        router.push(`${pathname}?${params.toString()}`)
    }

    // Parse dates from URL or undefined
    const startDateParam = searchParams.get('start_date')
    const endDateParam = searchParams.get('end_date')

    const startDate = startDateParam ? new Date(`${startDateParam}T00:00:00`) : new Date(new Date().setHours(0,0,0,0))
    const endDate = endDateParam ? new Date(`${endDateParam}T00:00:00`) : new Date(new Date().setHours(23,59,59,999))
    
    const toLocalDateString = (value: Date) => {
        const year = value.getFullYear()
        const month = String(value.getMonth() + 1).padStart(2, '0')
        const day = String(value.getDate()).padStart(2, '0')
        return `${year}-${month}-${day}`
    }

    const { data, isLoading, error } = useSalesDashboard({ startDate, endDate })
    const { data: adsDashboard } = useAdsDashboard({
        start_date: toLocalDateString(startDate),
        end_date: toLocalDateString(endDate),
    })
    
    const { data: buyerMetrics } = useBuyerProfile(startDate, endDate)
    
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
        <div className="space-y-6 px-4 py-6 xl:px-6 2xl:px-8">
            <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-4">
                
                <TabsContent value="operacao" className="space-y-4 animate-in fade-in-50 duration-500">
                    {/* KPIs Operacionais */}
                    <KPICards
                        data={data.kpis}
                        series={data.kpi_series}
                        comparison={isCurrentMonth ? previousMonthData?.kpis : undefined}
                        comparisonLabel={isCurrentMonth ? "vs. mês anterior" : "vs. ontem"}
                        adsMetrics={adsDashboard ? {
                            acos: adsDashboard.acos,
                            tacos: adsDashboard.tacos,
                        } : undefined}
                    />

                    <div className="grid grid-cols-1 lg:grid-cols-5 xl:grid-cols-7 gap-6 items-start">
                        {/* Main Content: Ranking de Produtos (Takes 5 of 7 columns on XL) */}
                        <div className="lg:col-span-3 xl:col-span-5 min-w-0 space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-h-[40px] px-6 md:px-12">
                                <div className="flex items-center gap-2">
                                    <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                                        Ranking de Produtos
                                    </h2>
                                </div>
                                <div className="flex items-center">
                                    <DateRangeFilter />
                                </div>
                            </div>
                            <ProductRankingTable products={data.top_products} startDate={startDate} endDate={endDate} />
                        </div>

                        {/* Sidebar: Market Share & Top Estados (Takes 2 of 7 columns on XL) */}
                        <aside className="lg:col-span-2 xl:col-span-2 lg:sticky lg:top-6 space-y-4">
                            <ChannelMiniBar channels={data.channel_performance} />
                            <TopStatesCard data={buyerMetrics?.top_states || []} />
                        </aside>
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
