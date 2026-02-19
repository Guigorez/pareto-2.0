"use client"

import { useBuyerProfile } from "@/hooks/use-sales"
import { BuyerMap } from "@/components/modules/sales/buyer/BuyerMap"
import { Demographics } from "@/components/modules/sales/buyer/Demographics"
import { LogisticsIntelligence } from "@/components/modules/sales/buyer/LogisticsIntelligence"
import { SalesNav } from "@/components/modules/sales/SalesNav"
import { useSearchParams } from "next/navigation"
import { Card, CardContent } from "@/components/ui/card"
import { Loader2 } from "lucide-react"

export default function BuyerProfilePage() {
    const searchParams = useSearchParams()

    // Parse dates from URL or use default (undefined = hook handles default)
    const startDateParam = searchParams.get("start_date")
    const endDateParam = searchParams.get("end_date")

    const startDate = startDateParam ? new Date(startDateParam + "T00:00:00") : undefined
    const endDate = endDateParam ? new Date(endDateParam + "T00:00:00") : undefined

    const { data, isLoading, isError } = useBuyerProfile(startDate, endDate)

    if (isError) {
        return (
            <div className="space-y-6">
                <SalesNav />
                <div className="p-8 text-center text-red-500">
                    Erro ao carregar perfil do comprador. Tente novamente.
                </div>
            </div>
        )
    }

    return (
        <div className="space-y-6">
            <SalesNav />

            {isLoading ? (
                <div className="flex h-[400px] items-center justify-center">
                    <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
                </div>
            ) : data ? (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                    {/* Left Column: Map */}
                    <BuyerMap data={data.top_states} />

                    {/* Right Column: Demographics */}
                    <Demographics
                        genderData={[
                            { name: "Masculino", value: data.total_sales_gender_m },
                            { name: "Feminino", value: data.total_sales_gender_f },
                            { name: "Não informado", value: data.total_sales_gender_u },
                        ]}
                        topStates={data.top_states}
                    />

                    {/* Full Width: Logistics */}
                    <div className="xl:col-span-2">
                        <LogisticsIntelligence
                            regionalData={data.regional_data}
                            avgFreightNational={data.avg_freight_national}
                            freightShareNational={data.freight_share_national}
                        />
                    </div>
                </div>
            ) : null}
        </div>
    )
}
