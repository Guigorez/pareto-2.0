import React, { useEffect, useState } from "react"
import api from "@/services/api"
import { StateDifalItem } from "@/types/dashboard"
import { Loader2, Eye, EyeOff, Landmark } from "lucide-react"
import { formatCurrencyWithCents } from "@/lib/utils"
import { ComposableMap, Geographies, Geography } from "react-simple-maps"

interface DifalByStateChartProps {
    startDate?: Date
    endDate?: Date
    defaultHidden?: boolean
}

const geoUrl = "/brazil-states.json"

export function DifalByStateChart({ startDate, endDate, defaultHidden = true }: DifalByStateChartProps) {
    const [data, setData] = useState<StateDifalItem[]>([])
    const [loading, setLoading] = useState<boolean>(true)
    const [error, setError] = useState<boolean>(false)
    const [isHidden, setIsHidden] = useState<boolean>(defaultHidden)
    const [tooltip, setTooltip] = useState<{show: boolean, content: string, x: number, y: number}>({ show: false, content: "", x: 0, y: 0 })

    useEffect(() => {
        const fetchData = async () => {
            setLoading(true)
            setError(false)
            try {
                const params = new URLSearchParams()
                if (startDate) params.append("start_date", startDate.toISOString().split('T')[0])
                if (endDate) params.append("end_date", endDate.toISOString().split('T')[0])

                const res = await api.get<StateDifalItem[]>(`/sales/analytics/difal-by-state?${params.toString()}`)
                setData(res.data)
            } catch (err) {
                console.error("Error fetching DIFAL by state:", err)
                setError(true)
            } finally {
                setLoading(false)
            }
        }

        fetchData()
    }, [startDate, endDate])

    const totalDifal = data.reduce((acc, curr) => acc + curr.total_difal, 0)
    const totalOrders = data.reduce((acc, curr) => acc + curr.orders_count, 0)
    
    // Sort states by difal descending
    const sortedData = [...data].sort((a, b) => b.total_difal - a.total_difal)
    const topState = sortedData.length > 0 ? sortedData[0] : null
    const maxDifal = topState ? topState.total_difal : 1

    return (
        <div className="w-full bg-white dark:bg-[#0a0a0a] border border-slate-200 dark:border-white/[0.08] rounded-2xl p-4 md:p-6 shadow-sm mb-6 transition-all relative">
            {/* Header with Title and Hide/Show toggle */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-white/[0.04]">
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center font-bold">
                        <Landmark className="w-5 h-5" />
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <h3 className="text-sm md:text-base font-bold text-slate-900 dark:text-white tracking-tight">
                                DIFAL por Estado (UF)
                            </h3>
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 font-semibold">
                                Estimativa Fiscal
                            </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-white/50">
                            Detalhamento do imposto de destino devido acumulado por UF de entrega
                        </p>
                    </div>
                </div>

                <button
                    onClick={() => setIsHidden(!isHidden)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-slate-600 dark:text-white/70 text-xs font-mono transition-colors"
                    title={isHidden ? "Exibir Gráfico" : "Ocultar Gráfico"}
                >
                    {isHidden ? (
                        <>
                            <Eye className="w-3.5 h-3.5" /> Exibir Gráfico
                        </>
                    ) : (
                        <>
                            <EyeOff className="w-3.5 h-3.5" /> Ocultar
                        </>
                    )}
                </button>
            </div>

            {/* Collapsible Content */}
            {!isHidden && (
                <div className="mt-6 space-y-6 animate-in fade-in duration-300">
                    {/* Summary KPI Bar */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-slate-50 dark:bg-[#050505] border border-slate-100 dark:border-white/[0.04]">
                        <div>
                            <p className="text-[10px] font-mono uppercase tracking-widest text-slate-400 dark:text-white/40">Total DIFAL Devido</p>
                            <p className="text-xl md:text-2xl font-bold font-mono text-rose-600 dark:text-rose-400 mt-1">
                                {formatCurrencyWithCents(totalDifal)}
                            </p>
                        </div>
                        <div>
                            <p className="text-[10px] font-mono uppercase tracking-widest text-slate-400 dark:text-white/40">Maior Ofensor (UF)</p>
                            <p className="text-xl md:text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1">
                                {topState ? `${topState.uf} (${formatCurrencyWithCents(topState.total_difal)})` : "--"}
                            </p>
                        </div>
                        <div>
                            <p className="text-[10px] font-mono uppercase tracking-widest text-slate-400 dark:text-white/40">Estados com Envio</p>
                            <p className="text-xl md:text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1">
                                {data.length} UFs <span className="text-xs font-normal text-slate-400">({totalOrders} ped.)</span>
                            </p>
                        </div>
                    </div>

                    {/* Chart Container */}
                    {loading ? (
                        <div className="h-64 flex flex-col items-center justify-center gap-2">
                            <Loader2 className="w-6 h-6 animate-spin text-rose-500" />
                            <span className="text-xs font-mono text-slate-400">Carregando dados por estado...</span>
                        </div>
                    ) : error ? (
                        <div className="h-40 flex items-center justify-center text-rose-500 font-mono text-xs uppercase tracking-widest">
                            // ERRO_AO_CARREGAR_DIFAL_ESTADOS
                        </div>
                    ) : (
                        <div className="space-y-4">
                            <div className="flex flex-col md:flex-row gap-6">
                                <div className="flex-1 max-w-[500px] mx-auto h-[400px] relative">
                                    <ComposableMap 
                                        projection="geoMercator" 
                                        projectionConfig={{ scale: 650, center: [-53, -15] }}
                                        width={500}
                                        height={400}
                                        className="w-full h-full"
                                    >
                                        <Geographies geography={geoUrl}>
                                            {({ geographies }) =>
                                                geographies.map(geo => {
                                                    const uf = geo.properties.sigla;
                                                    const stateData = data.find(d => d.uf === uf);
                                                    
                                                    // Determine color
                                                    let fillColor = "#e2e8f0"; // default slate-200
                                                    let isDark = false;
                                                    if (typeof window !== 'undefined') {
                                                        isDark = document.documentElement.classList.contains('dark');
                                                    }
                                                    if (isDark) fillColor = "#1e293b"; // dark default

                                                    if (stateData && stateData.total_difal > 0) {
                                                        const intensity = (stateData.total_difal / maxDifal);
                                                        const opacity = Math.max(0.1, intensity);
                                                        fillColor = `rgba(225, 29, 72, ${opacity})`;
                                                    }

                                                    return (
                                                        <Geography
                                                            key={geo.rsmKey}
                                                            geography={geo}
                                                            fill={fillColor}
                                                            stroke={isDark ? "#334155" : "#cbd5e1"}
                                                            strokeWidth={0.5}
                                                            style={{
                                                                default: { outline: "none" },
                                                                hover: { outline: "none", fill: "#f43f5e", cursor: "pointer" },
                                                                pressed: { outline: "none" }
                                                            }}
                                                            onMouseEnter={(e) => {
                                                                const val = stateData ? formatCurrencyWithCents(stateData.total_difal) : "R$ 0,00"
                                                                const peds = stateData ? stateData.orders_count : 0
                                                                setTooltip({
                                                                    show: true,
                                                                    content: `${geo.properties.name} (${uf})\n${val} (${peds} ped.)`,
                                                                    x: e.clientX,
                                                                    y: e.clientY - 40
                                                                })
                                                            }}
                                                            onMouseMove={(e) => {
                                                                setTooltip(prev => ({ ...prev, x: e.clientX, y: e.clientY - 40 }))
                                                            }}
                                                            onMouseLeave={() => {
                                                                setTooltip(prev => ({ ...prev, show: false }))
                                                            }}
                                                        />
                                                    );
                                                })
                                            }
                                        </Geographies>
                                    </ComposableMap>
                                </div>
                                <div className="flex-1 flex flex-col justify-center">
                                    <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-white/40 mb-4">
                                        Top 10 Maior Impacto
                                    </h4>
                                    <div className="space-y-3">
                                        {sortedData.slice(0, 10).map((item, i) => (
                                            <div key={item.uf} className="flex items-center justify-between group p-2 hover:bg-slate-50 dark:hover:bg-white/[0.02] rounded-lg transition-colors border border-transparent hover:border-slate-100 dark:hover:border-white/[0.04]">
                                                <div className="flex items-center gap-3">
                                                    <span className="text-[10px] font-mono text-slate-400 w-4">{i + 1}.</span>
                                                    <span className="font-bold text-sm text-slate-800 dark:text-white">{item.uf}</span>
                                                </div>
                                                <div className="flex items-center gap-4">
                                                    <span className="text-[10px] font-mono text-slate-400">{item.orders_count} ped</span>
                                                    <span className="text-sm font-mono font-bold text-rose-600 dark:text-rose-400">
                                                        {formatCurrencyWithCents(item.total_difal)}
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}
            
            {tooltip.show && (
                <div 
                    className="fixed z-50 pointer-events-none bg-slate-900 text-white text-xs font-mono px-3 py-2 rounded-lg shadow-xl whitespace-pre-wrap text-center"
                    style={{ left: tooltip.x, top: tooltip.y, transform: "translate(-50%, -100%)" }}
                >
                    {tooltip.content}
                </div>
            )}
        </div>
    )
}
