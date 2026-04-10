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
import { DateRangeFilter } from "@/components/common/DateRangeFilter"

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

                    {/* Content Section (Layout de Duas Colunas no Desktop) */}
                    <div className="flex flex-col lg:flex-row gap-6 items-start">
                        {/* Main Content: Ranking de Produtos */}
                        <div className="flex-1 w-full space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-1 min-h-[40px]">
                                <div className="flex items-baseline gap-2">
                                    <h2 className="text-xl font-bold tracking-tight">
                                        Ranking de Produtos
                                    </h2>
                                    <span className="text-[10px] font-bold uppercase text-muted-foreground bg-muted/50 px-2 py-0.5 rounded">
                                        {startDate && endDate && startDate.toISOString().split('T')[0] === endDate.toISOString().split('T')[0]
                                            ? 'Hoje'
                                            : 'Período Selecionado'}
                                    </span>
                                </div>
                                <div className="flex items-center gap-2 scale-[0.9] origin-right">
                                    <DateRangeFilter />
                                </div>
                            </div>
                            <div className="overflow-x-auto w-full">
                                <ProductRankingTable products={data.top_products} startDate={startDate} endDate={endDate} />
                            </div>
                        </div>

                        {/* Sidebar: Market Share */}
                        <aside className="w-full lg:w-[350px] lg:sticky lg:top-6">
                            <ChannelMiniBar channels={data.channel_performance} />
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
