'use client'

import { useBuyerProfile } from "@/hooks/use-sales"
import { useSearchParams } from "next/navigation"
import { Loader2, AlertCircle } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

// Componentes da pasta buyer
import { BuyerMap } from "@/components/modules/sales/buyer/BuyerMap"
import { Demographics } from "@/components/modules/sales/buyer/Demographics"
import { LogisticsIntelligence } from "@/components/modules/sales/buyer/LogisticsIntelligence"

export default function BuyerProfilePage() {
    const searchParams = useSearchParams()

    // Parse dates
    const startDateParam = searchParams.get('start_date')
    const endDateParam = searchParams.get('end_date')

    const startDate = startDateParam ? new Date(`${startDateParam}T00:00:00`) : undefined
    const endDate = endDateParam ? new Date(`${endDateParam}T00:00:00`) : undefined

    const { data: metrics, isLoading, error } = useBuyerProfile(startDate, endDate)

    if (isLoading) {
        return (
            <div className="flex h-[50vh] items-center justify-center">
                <Loader2 className="h-8 w-8 text-emerald-600 animate-spin" />
            </div>
        )
    }

    if (error || !metrics) {
        return (
            <div className="flex h-[50vh] items-center justify-center p-4">
                <Alert variant="destructive" className="max-w-md">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Erro ao carregar dados</AlertTitle>
                    <AlertDescription>
                        Falha ao conectar e buscar métricas de perfil.
                    </AlertDescription>
                </Alert>
            </div>
        )
    }

    return (
        <div className="space-y-6 animate-in fade-in-50 duration-500 py-2">

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-1 min-h-[40px]">
                <h2 className="text-xl font-bold tracking-tight text-slate-800 dark:text-slate-100 flex items-center gap-2">
                    Inteligência do Comprador
                    <span className="text-xs font-normal text-slate-500 tracking-normal bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full border dark:border-slate-700">
                        {startDate && endDate && startDate.toISOString().split('T')[0] === endDate.toISOString().split('T')[0]
                            ? 'Hoje'
                            : 'Período Selecionado'}
                    </span>
                </h2>
                <div className="text-sm text-slate-500 font-medium">
                    Base atualizada diariamente
                </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                {/* Esquerda: Mapa Geográfico e Logística Média */}
                <div className="space-y-6">
                    <BuyerMap data={metrics.top_states || []} />
                    <LogisticsIntelligence
                        regionalData={metrics.regional_data || []}
                        avgFreightNational={metrics.avg_freight_national || 0}
                        freightShareNational={metrics.freight_share_national || 0}
                    />
                </div>

                {/* Direita: Perfil Demográfico Profundo */}
                <div className="space-y-6">
                    <Demographics
                        genderData={[
                            { name: "Masculino", value: metrics.total_sales_gender_m || 0 },
                            { name: "Feminino", value: metrics.total_sales_gender_f || 0 },
                            { name: "Não informado", value: metrics.total_sales_gender_u || 0 }
                        ]}
                        topStates={metrics.top_states || []}
                    />
                </div>
            </div>

        </div>
    )
}
