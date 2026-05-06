'use client'

import { useSalesElasticity, useProductTrends } from "@/hooks/use-sales"
import { useSearchParams } from "next/navigation"
import { PriceElasticityChart } from "./PriceElasticityChart"
import { SKUTrends } from "./SKUTrends"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { TrendingUp, Target, Zap } from "lucide-react"

export function StrategicDashboard() {
    const searchParams = useSearchParams()
    const endDateParam = searchParams.get('end_date')
    const endDate = endDateParam ? new Date(`${endDateParam}T00:00:00`) : new Date()

    const { data: elasticity, isLoading: loadElasticity } = useSalesElasticity(endDate)
    const { data: trends, isLoading: loadTrends } = useProductTrends({ endDate, top_n: 8 })

    const isLoading = loadElasticity || loadTrends

    if (isLoading) {
        return (
            <div className="flex flex-col h-[50vh] items-center justify-center gap-4">
                <p className="text-sm font-medium text-slate-500 animate-pulse">Processando inteligência de mercado...</p>
            </div>
        )
    }

    return (
        <div className="space-y-6 animate-in fade-in-50 duration-700">
            {/* Header Insight Compacto */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card className="bg-gradient-to-br from-blue-600 to-indigo-700 text-white border-none shadow-lg overflow-hidden relative">
                    <CardContent className="p-6 relative z-10">
                        <div className="flex items-center gap-2 mb-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-blue-100">AI Recommendation</span>
                        </div>
                        <h4 className="text-sm font-bold leading-tight">
                            Foco em Escala: Monitorando tendências de SKUs e elasticidade para otimizar investimento MKT.
                        </h4>
                    </CardContent>
                </Card>

                <Card className="bg-white dark:bg-slate-900 border-slate-100 shadow-sm flex items-center p-6 gap-4">
                    <div>
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Foco do Período</p>
                        <p className="text-base font-bold text-slate-800">Crescimento Sustentável</p>
                    </div>
                </Card>

                <Card className="bg-white dark:bg-slate-900 border-slate-100 shadow-sm flex items-center p-6 gap-4">
                    <div>
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Market Context</p>
                        <p className="text-base font-bold text-slate-800">
                            {elasticity?.summary.correlation && elasticity.summary.correlation < -0.5 
                                ? "Alta Elasticidade" 
                                : "Baixa Elasticidade"
                            }
                        </p>
                    </div>
                </Card>
            </div>

            {/* Main Visualizations */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <div className="xl:col-span-1">
                    <SKUTrends data={trends || []} />
                </div>
                <PriceElasticityChart data={elasticity} />
            </div>

            <div className="grid grid-cols-1 gap-6">
                <Card className="h-full border-none shadow-sm overflow-hidden bg-slate-50/50">
                    <CardHeader className="pb-2 border-b bg-white">
                        <CardTitle className="text-lg">Próximos Passos Sugeridos</CardTitle>
                    </CardHeader>
                    <CardContent className="p-6">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            {[
                                { title: "Testar Preço (+5%)", desc: "SKUs com baixa elasticidade podem suportar aumento de preço sem perda de volume proporcional.", icon: TrendingUp, color: "text-blue-600" },
                                { title: "Mix de Produtos", desc: "Analise o desempenho dos SKUs em destaque para ajustar o estoque da próxima carga.", icon: Zap, color: "text-orange-600" },
                                { title: "Otimizar Anúncios", desc: "Direcione o tráfego para os produtos com melhores tendências de crescimento no período.", icon: Target, color: "text-emerald-600" }
                            ].map((step, idx) => (
                                <div key={idx} className="flex gap-4 p-3 bg-white rounded-lg border border-slate-100 shadow-sm transition-all hover:translate-x-1 cursor-default">
                                    <div>
                                        <h5 className="text-sm font-bold text-slate-800">{step.title}</h5>
                                        <p className="text-xs text-slate-500 leading-relaxed mt-0.5">{step.desc}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    )
}
