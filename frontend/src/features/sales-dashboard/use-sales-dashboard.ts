import { useQuery, keepPreviousData } from "@tanstack/react-query"
import { format } from "date-fns"
import api from "@/services/api"
import { useSandbox } from "@/providers/SandboxProvider"
import { useUserContext } from "@/context/UserContext"
import { getSandboxDashboard } from "@/data/sandbox-data"
import { DashboardResponse } from "./types"

export interface UseSalesDashboardParams {
    startDate: Date
    endDate: Date
    isComparing?: boolean
    prevStartDate?: Date
    prevEndDate?: Date
    includeMonth?: boolean
    includeProducts?: boolean
    productSearch?: string
    channel?: string
    channels?: string[] | string
    enabled?: boolean
}

export function useSalesDashboard(params: UseSalesDashboardParams) {
    const { scenario } = useSandbox()
    const { activeCompanySlug } = useUserContext()

    const {
        startDate,
        endDate,
        isComparing = false,
        prevStartDate,
        prevEndDate,
        includeMonth = true,
        includeProducts = true,
        productSearch,
        channel,
        channels,
        enabled = true,
    } = params

    const startStr = format(startDate, "yyyy-MM-dd")
    const endStr = format(endDate, "yyyy-MM-dd")
    const prevStartStr = prevStartDate ? format(prevStartDate, "yyyy-MM-dd") : undefined
    const prevEndStr = prevEndDate ? format(prevEndDate, "yyyy-MM-dd") : undefined
    const cleanSearch = productSearch?.trim() || undefined
    const cleanChannel = channel?.trim() || undefined
    const cleanChannels = Array.isArray(channels)
        ? channels.map((c) => c.trim()).filter(Boolean).sort().join(",") || undefined
        : channels?.trim() || undefined

    const serializedParams = {
        start: startStr,
        end: endStr,
        isComparing,
        prevStart: prevStartStr,
        prevEnd: prevEndStr,
        includeMonth,
        includeProducts,
        productSearch: cleanSearch,
        channel: cleanChannel,
        channels: cleanChannels,
    }

    const query = useQuery<DashboardResponse>({
        queryKey: ["sales-dashboard-unified", activeCompanySlug, scenario !== "off" ? `sandbox-${scenario}` : serializedParams],
        enabled,
        placeholderData: scenario === "skeleton" ? undefined : keepPreviousData,
        staleTime: scenario !== "off" ? Infinity : 60 * 1000,
        queryFn: async () => {
            if (scenario === "skeleton") {
                return new Promise<DashboardResponse>(() => {})
            }

            if (scenario !== "off") {
                return getSandboxDashboard(scenario)
            }

            const hasComparison = isComparing || Boolean(prevStartStr)
            const searchParams = new URLSearchParams({
                start_date: startStr,
                end_date: endStr,
                include_products: String(includeProducts),
                include_previous: String(hasComparison),
                include_month: String(includeMonth),
            })
            if (prevStartStr) searchParams.append("previous_start", prevStartStr)
            if (prevEndStr) searchParams.append("previous_end", prevEndStr)
            if (cleanSearch) searchParams.append("product_search", cleanSearch)
            if (cleanChannels) {
                searchParams.append("channels", cleanChannels)
            } else if (cleanChannel) {
                searchParams.append("channel", cleanChannel)
            }

            const response = await api.get(`/sales/dashboard?${searchParams.toString()}`)
            return response.data
        },
    })

    return {
        ...query,
        previous: query.data?.previous,
        currentMonth: query.data?.current_month,
    }
}
