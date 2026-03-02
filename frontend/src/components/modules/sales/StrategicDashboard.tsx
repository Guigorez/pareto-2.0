'use client'

import { useSalesElasticity, useProductTrends } from "@/hooks/use-sales"
import { useSearchParams } from "next/navigation"
import { Loader2, Zap, BrainCircuit, Target, TrendingUp } from "lucide-react"
import { PriceElasticityChart } from "./PriceElasticityChart"
import { SKUTrends } from "./SKUTrends"
import { MarginScatterPlot } from "./MarginScatterPlot"
import { useEffect, useState } from "react"
import { fetchMarginAnalysis, ProductMarginAnalysis } from "@/api/margin"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { cn } from "@/lib/utils"

export function StrategicDashboard() {
    const searchParams = useSearchParams()
    const endDateParam = searchParams.get('end_date')
    const endDate = endDateParam ? new Date(`${endDateParam}T00:00:00`) : new Date()

    const { data: elasticity, isLoading: loadElasticity } = useSalesElasticity(endDate)
    const { data: trends, isLoading: loadTrends } = useProductTrends({ endDate, top_n: 8 })

    const [marginData, setMarginData] = useState<ProductMarginAnalysis[]>([])
    const [loadMargin, setLoadMargin] = useState(true)

    useEffect(() => {
        async function loadMarginData() {
            try {
                setLoadMargin(true)
                // Use same dates if possible, but margin usually needs a range
                const startDateParam = searchParams.get('start_date')
                const data = await fetchMarginAnalysis(startDateParam || undefined, endDateParam || undefined)
                setMarginData(data)
            } catch (err) {
                console.error("Error loading margin for strategy", err)
            } finally {
                setLoadMargin(false)
            }
        }
        loadMarginData()
    }, [searchParams, endDateParam])

    const isLoading = loadElasticity || loadTrends || loadMargin

    if (isLoading) {
        return (
            <div className="flex flex-col h-[50vh] items-center justify-center gap-4">
                <BrainCircuit className="h-10 w-10 text-blue-600 animate-pulse" />
                <p className="text-sm font-medium text-slate-500 animate-pulse">Processando inteligência de mercado...</p>
            </div>
        )
    }

    return (
        <div className="space-y-6 animate-in fade-in-50 duration-700">
            {/* Header Insight Compacto */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card className="bg-gradient-to-br from-blue-600 to-indigo-700 text-white border-none shadow-lg overflow-hidden relative">
                    <div className="absolute top-0 right-0 p-4 opacity-10">
                        <Zap className="w-20 h-20" />
                    </div>
                    <CardContent className="p-6 relative z-10">
                        <div className="flex items-center gap-2 mb-2">
                            <BrainCircuit className="w-4 h-4 text-blue-200" />
                            <span className="text-[10px] font-black uppercase tracking-wider text-blue-100">AI Recommendation</span>
                        </div>
                        <h4 className="text-sm font-bold leading-tight">
                            {marginData.filter(d => d.category_quadrant === 'Stars').length > 0
                                ? "Foco em Escala: Temos produtos 'Estrela' com alta margem e volume. Hora de subir investimento MKT."
                                : "Ajuste de Mix: Muitos produtos 'Question Marks' detectados. Reavalie o custo CIF da próxima carga."
                            }
                        </h4>
                    </CardContent>
                </Card>

                <Card className="bg-white dark:bg-slate-900 border-slate-100 shadow-sm flex items-center p-6 gap-4">
                    <div className="h-12 w-12 bg-emerald-50 rounded-xl flex items-center justify-center text-emerald-600">
                        <Target className="w-6 h-6" />
                    </div>
                    <div>
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Foco do Período</p>
                        <p className="text-base font-black text-slate-800">Recuperação de Margem</p>
                    </div>
                </Card>

                <Card className="bg-white dark:bg-slate-900 border-slate-100 shadow-sm flex items-center p-6 gap-4">
                    <div className="h-12 w-12 bg-amber-50 rounded-xl flex items-center justify-center text-amber-600">
                        <TrendingUp className="w-6 h-6" />
                    </div>
                    <div>
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Market Context</p>
                        <p className="text-base font-black text-slate-800">Alta Elasticidade</p>
                    </div>
                </Card>
            </div>

            {/* Main Visualizations */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <MarginScatterPlot data={marginData} />
                <PriceElasticityChart data={elasticity} />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-1">
                    <SKUTrends data={trends} />
                </div>

                <div className="lg:col-span-2">
                    <Card className="h-full border-none shadow-sm overflow-hidden bg-slate-50/50">
                        <CardHeader className="pb-2 border-b bg-white">
                            <CardTitle className="text-lg">Próximos Passos Sugeridos</CardTitle>
                        </CardHeader>
                        <CardContent className="p-6">
                            <div className="space-y-4">
                                {[
                                    { title: "Testar Preço (+5%)", desc: "SKUs com baixa elasticidade podem suportar aumento de preço sem perda de volume proporcional.", icon: TrendingUp, color: "text-blue-600" },
                                    { title: "Queima de Estoque", desc: "Produtos 'Dogs' no quadrante BCG estão imobilizando capital. Considere promoção de 15% para liberar caixa.", icon: Zap, color: "text-orange-600" },
                                    { title: "Renegociar Importação", desc: "Os 'Question Marks' têm alto volume mas margem baixa. O problema está no custo CIF, não no preço final.", icon: Target, color: "text-emerald-600" }
                                ].map((step, idx) => (
                                    <div key={idx} className="flex gap-4 p-3 bg-white rounded-lg border border-slate-100 shadow-sm transition-all hover:translate-x-1 cursor-default">
                                        <div className={cn("h-10 w-10 rounded-lg bg-slate-50 flex items-center justify-center flex-shrink-0", step.color)}>
                                            <step.icon className="w-5 h-5" />
                                        </div>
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
        </div>
    )
}
