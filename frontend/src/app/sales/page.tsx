'use client'

import { useSearchParams } from "next/navigation"
import { useSalesDashboard } from "@/hooks/use-sales"
import { KPICards } from "@/components/modules/sales/KPICards"
import { ProductRankingTable } from "@/components/modules/sales/ProductRankingTable"
import { ChannelChart } from "@/components/modules/sales/ChannelChart"
import { Loader2, AlertCircle, BarChart3, ListOrdered } from "lucide-react"
import { DateRangeFilter } from "@/components/common/DateRangeFilter"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import Link from "next/link"
import { Button } from "@/components/ui/button"

export default function SalesPage() {
    const searchParams = useSearchParams()

    // Parse dates from URL or undefined
    const startDate = searchParams.get('start_date') ? new Date(searchParams.get('start_date')!) : undefined
    const endDate = searchParams.get('end_date') ? new Date(searchParams.get('end_date')!) : undefined

    const { data, isLoading, error } = useSalesDashboard({ startDate, endDate })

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
            {/* Page Header with Filter */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                        <ListOrdered className="h-6 w-6 text-primary" />
                    </div>
                    <div>
                        <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">Operação de Vendas</h2>
                        <p className="text-muted-foreground">Gestão de pedidos e performance diária</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Link href="/sales/analytics">
                        <Button className="gap-2 bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm">
                            <BarChart3 className="h-4 w-4" />
                            Estratégico
                        </Button>
                    </Link>
                    <DateRangeFilter />
                </div>
            </div>

            {/* KPIs Operacionais */}
            <KPICards data={data.kpis} />

            {/* Content Grid (Focado em Gestão) */}
            <div className="grid gap-6 grid-cols-1 xl:grid-cols-3">
                {/* Bloco 1: Tabela de Ranking (2/3 no XL) */}
                <div className="xl:col-span-2 space-y-4">
                    <h2 className="text-xl font-bold tracking-tight flex items-center gap-2 px-1">
                        Ranking de Produtos
                        <span className="text-xs font-normal text-muted-foreground tracking-normal bg-muted px-2 py-0.5 rounded-full">Período Selecionado</span>
                    </h2>
                    <div className="overflow-x-auto">
                        <ProductRankingTable products={data.top_products} />
                    </div>
                </div>

                {/* Bloco 2: Canais de Venda (1/5 no XL) */}
                <div className="xl:col-span-1 space-y-4 text-sm">
                    <h2 className="text-xl font-bold tracking-tight">Canais de Venda</h2>
                    <ChannelChart channels={data.channel_performance} />
                </div>
            </div>
        </div>
    )
}
