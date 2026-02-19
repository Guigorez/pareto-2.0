"use client"

import { useMemo, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ComposableMap, Geographies, Geography, ZoomableGroup } from "react-simple-maps"
import { scaleQuantile } from "d3-scale"
import { Tooltip } from "react-tooltip"

// Brazil GeoJSON URL (Public reliable source)
const GEO_URL = "https://raw.githubusercontent.com/codeforamerica/click_that_hood/master/public/data/brazil-states.geojson"

interface StatePerformance {
    uf: string
    total_revenue: number
    orders_count: number
    share_percent: number
}

interface BuyerMapProps {
    data: StatePerformance[]
}

export function BuyerMap({ data }: BuyerMapProps) {
    const [tooltipContent, setTooltipContent] = useState("")

    const getHeatMapColor = useMemo(() => {
        const maxRevenue = Math.max(...data.map((d) => d.total_revenue), 1)

        return scaleQuantile<string>()
            .domain(data.map((d) => d.total_revenue))
            .range([
                "#ecfdf5", // emerald-50
                "#d1fae5", // emerald-100
                "#a7f3d0", // emerald-200
                "#6ee7b7", // emerald-300
                "#34d399", // emerald-400
                "#10b981", // emerald-500
                "#059669", // emerald-600
                "#047857", // emerald-700
            ])
    }, [data])

    return (
        <Card className="col-span-1 min-h-[400px]">
            <CardHeader>
                <CardTitle>Vendas por Estado</CardTitle>
            </CardHeader>
            <CardContent className="h-[400px] w-full relative">
                <ComposableMap
                    projection="geoMercator"
                    projectionConfig={{
                        scale: 600,
                        center: [-54, -15],
                    }}
                    className="w-full h-full"
                >
                    <Geographies geography={GEO_URL}>
                        {({ geographies }) =>
                            geographies.map((geo) => {
                                const cur = data.find((s) => s.uf === geo.properties.sigla)
                                const fill = cur ? getHeatMapColor(cur.total_revenue) : "#F3F4F6"

                                return (
                                    <Geography
                                        key={geo.rsmKey}
                                        geography={geo}
                                        fill={fill}
                                        stroke="#FFFFFF"
                                        strokeWidth={0.5}
                                        style={{
                                            default: { outline: "none" },
                                            hover: { fill: "#FCD34D", outline: "none", cursor: "pointer" },
                                            pressed: { outline: "none" },
                                        }}
                                        onMouseEnter={() => {
                                            const name = geo.properties.name
                                            const revenue = cur ? cur.total_revenue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : "R$ 0,00"
                                            setTooltipContent(`${name}: ${revenue}`)
                                        }}
                                        onMouseLeave={() => {
                                            setTooltipContent("")
                                        }}
                                        data-tooltip-id="my-tooltip"
                                        data-tooltip-content={tooltipContent}
                                    />
                                )
                            })
                        }
                    </Geographies>
                </ComposableMap>
                <Tooltip id="my-tooltip" />
            </CardContent>
        </Card>
    )
}
