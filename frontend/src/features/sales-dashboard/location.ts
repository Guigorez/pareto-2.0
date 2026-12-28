import { BRAZIL_STATES_MAP, formatLocationCityName } from "./periods"
import {
    CityPerformance,
    CityPipelineItem,
    LocationPipelineData,
    StatePerformance,
    StateSegmentItem,
} from "./types"

export const DEFAULT_LOCATION_PALETTE = [
    "var(--sales-accent)",
    "var(--chart-2)",
    "var(--chart-3)",
    "var(--chart-4)",
    "var(--chart-5)",
    "#6366f1",
    "#3b82f6",
    "#10b981",
]

/**
 * Constrói os dados de pipeline de localização para a página /vendas.
 *
 * Regras de Negócio e Integridade:
 * 1. Ranking de Estados: só é apresentado se o backend fornecer `state_performance`
 *    consolidado da federação (base completa).
 *    Quando ausente, NÃO deriva ranking parcial a partir das top cidades, evitando
 *    induzir o usuário ao erro de confundir amostra limitada com ranking nacional.
 * 2. Cidades: calcula a participação percentual sempre sobre o total de faturamento real
 *    integral (`totalRealRevenue`), e não sobre a soma do top 10.
 * 3. Cidades com UF desconhecida: são identificadas como 'N/D' sem inventar estados.
 */
export function buildLocationPipelineData(
    cityPerformance?: CityPerformance[] | null,
    statePerformance?: StatePerformance[] | null,
    totalRealRevenue: number = 0,
    palette: string[] = DEFAULT_LOCATION_PALETTE,
): LocationPipelineData {
    const rawCities = cityPerformance || []
    const topCities = [...rawCities]
        .sort((a, b) => (b.revenue || 0) - (a.revenue || 0))
        .slice(0, 5)

    const cityItems: CityPipelineItem[] = topCities.map((c, index) => {
        let rawUf = c.uf ? c.uf.trim().toUpperCase() : ""
        if (!rawUf && c.city_name?.includes(",")) {
            const parts = c.city_name.split(",")
            if (parts.length > 1 && parts[1].trim()) {
                rawUf = parts[1].trim().toUpperCase()
            }
        }
        if (!rawUf) {
            rawUf = "N/D"
        }

        const share = totalRealRevenue > 0
            ? ((c.revenue || 0) / totalRealRevenue) * 100
            : 0

        const color = palette[index % palette.length]

        const formattedCity = formatLocationCityName(c.city_name)
        const displayName = rawUf && rawUf !== "N/D" && !c.city_name?.includes(",")
            ? `${formattedCity}, ${rawUf}`
            : formattedCity

        return {
            name: displayName,
            rawName: c.city_name,
            revenue: c.revenue || 0,
            orders: c.orders_count || 0,
            items: c.items_count || 0,
            share,
            color,
            uf: rawUf,
        }
    })

    const hasOfficialStateData = Boolean(statePerformance && statePerformance.length > 0)

    if (hasOfficialStateData && statePerformance) {
        const sortedStates = [...statePerformance]
            .sort((a, b) => (b.total_revenue || 0) - (a.total_revenue || 0))

        const stateSegments: StateSegmentItem[] = sortedStates.map((st, index) => {
            const share = (st.share_percent !== undefined && st.share_percent !== null)
                ? st.share_percent
                : (totalRealRevenue > 0 ? ((st.total_revenue || 0) / totalRealRevenue) * 100 : 0)

            const fullName = BRAZIL_STATES_MAP[st.uf] || st.uf
            const color = palette[index % palette.length]

            return {
                name: fullName,
                uf: st.uf,
                revenue: st.total_revenue || 0,
                orders: st.orders_count || 0,
                items: st.items_count || 0,
                share,
                color,
            }
        })

        return {
            stateSegments,
            cityItems,
            hasStateData: true,
        }
    }

    return {
        stateSegments: [],
        cityItems,
        hasStateData: false,
        stateUnavailableMessage: "Ranking estadual indisponível. Requer consolidação de faturamento por UF no backend.",
    }
}
