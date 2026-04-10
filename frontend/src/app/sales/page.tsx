'use client'

import { useState } from "react"
import { useSearchParams, useRouter, usePathname } from "next/navigation"
import { endOfMonth, isSameDay, startOfMonth, subMonths } from "date-fns"
import { useSalesDashboard } from "@/hooks/use-sales"
import { useAdsDashboard } from "@/hooks/use-ads"
import { KPICards } from "@/components/modules/sales/KPICards"
import { ProductRankingTable } from "@/components/modules/sales/ProductRankingTable"
import { ChannelMiniBar } from "@/components/modules/sales/ChannelMiniBar"
import { Loader2, AlertCircle, RotateCw } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { StrategicDashboard } from "@/components/modules/sales/StrategicDashboard"
import { BuyerDashboard } from "@/components/modules/sales/buyer/BuyerDashboard"
import api from "@/services/api"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { DateRangeFilter } from "@/components/common/DateRangeFilter"

export default function SalesPage() {
    const searchParams = useSearchParams()
    const router = useRouter()
    const pathname = usePathname()
    const [isSyncing, setIsSyncing] = useState(false)

    const handleTabChange = (tab: string) => {
        const params = new URLSearchParams(searchParams.toString())
        params.set('tab', tab)
        router.push(`${pathname}?${params.toString()}`)
    }

    const handleSync = async () => {
        try {
            setIsSyncing(true)
            toast.info('Sincronização iniciada', {
                description: 'Buscando dados atualizados do ERP...'
            })

            await api.post('/sync/trigger', { sync_type: 'delta' })

            toast.success('Sincronização concluída', {
                description: 'Os dados foram atualizados com sucesso.'
            })
        } catch (error) {
            console.error("Sync failed", error)
            toast.error('Falha na sincronização', {
                description: 'Não foi possível sincronizar os dados. Tente novamente.'
            })
        } finally {
            setIsSyncing(false)
        }
    }

    // Parse dates from URL or undefined
    // Fix: Append T00:00:00 to force local time interpretation instead of UTC
    // Without this, "2024-02-11" becomes "2024-02-11T00:00:00Z" which is "2024-02-10T21:00:00-03:00"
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
        <div className="space-y-4 px-4 py-6 xl:px-6 2xl:px-8">
            <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-4">
                {/* Local Action Bar (Integrated Header) */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-1 min-h-[44px]">
                    <div className="flex items-center gap-4 h-full">
                        <TabsList className="bg-slate-50 dark:bg-slate-900/50 p-1 rounded-xl border border-slate-200/60 dark:border-slate-800/60 h-11">
                            <TabsTrigger 
                                value="operacao" 
                                className="px-4 py-1.5 text-[13px] font-medium data-[state=active]:font-semibold data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm rounded-lg transition-all"
                            >
                                Operacional
                            </TabsTrigger>
                            <TabsTrigger 
                                value="estrategia" 
                                className="px-4 py-1.5 text-[13px] font-medium data-[state=active]:font-semibold data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm rounded-lg transition-all"
                            >
                                Estratégico
                            </TabsTrigger>
                            <TabsTrigger 
                                value="buyer" 
                                className="px-4 py-1.5 text-[13px] font-medium data-[state=active]:font-semibold data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm rounded-lg transition-all"
                            >
                                Perfil do Comprador
                            </TabsTrigger>
                        </TabsList>

                        <div className="hidden md:block h-6 w-px bg-slate-200 dark:bg-slate-800 mx-1" />
                        
                        <div className="hidden md:block">
                            <DateRangeFilter />
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <div className="md:hidden flex-1">
                            <DateRangeFilter />
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={handleSync}
                            disabled={isSyncing}
                            className="h-9 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 gap-2 rounded-xl bg-white dark:bg-slate-900 shadow-sm"
                        >
                            <RotateCw className={cn("h-4 w-4", isSyncing && "animate-spin")} />
                            <span className="hidden sm:inline">{isSyncing ? 'Sincronizando...' : 'Sincronizar'}</span>
                        </Button>
                    </div>
                </div>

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
