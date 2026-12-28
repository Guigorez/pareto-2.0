export type { DateRange } from "react-day-picker"
import {
    ChannelPerformance,
    CityPerformance,
    DailyMetricPoint,
    DashboardComparison,
    DashboardKPIs,
    DashboardResponse,
    KPISeries,
    ProductPerformance,
    StatePerformance,
} from "@/types/dashboard"

export type {
    ChannelPerformance,
    CityPerformance,
    DailyMetricPoint,
    DashboardComparison,
    DashboardKPIs,
    DashboardResponse,
    KPISeries,
    ProductPerformance,
    StatePerformance,
}

export type PeriodPresetKey =
    | "hoje"
    | "ontem"
    | "anteontem"
    | "semana"
    | "semana_passada"
    | "fds"
    | "7dias"
    | "14dias"
    | "28dias"
    | "30dias"
    | "mes"
    | "mes_passado"
    | "mes_retrasado"
    | "ano"
    | "ano_passado"
    | "ano_retrasado"
    | string

export interface DatePresetItem {
    label: string
    key: string
    from?: Date
    to?: Date
    description?: string
    parsed?: boolean
}

export type ComparisonType =
    | "previous_period"
    | "same_period_last_year"
    | "custom"

export interface PeriodResolution {
    startDate: Date
    endDate: Date
    label: string
    formattedRange: string
}

export interface ComparisonResolution {
    prevStartDate: Date
    prevEndDate: Date
    comparisonLabel: string
    formattedCompareRange: string
}

export interface VisibleChartsState {
    trend: boolean
    channels: boolean
    location: boolean
}

export interface ChannelPipelineItem {
    name: string
    revenue: number
    /** Itens vendidos no canal (campo `volume` da API, soma de `items_count` das vendas). */
    items: number
    share: number
    color: string
}

export interface StateSegmentItem {
    name: string
    uf: string
    revenue: number
    orders: number
    items: number
    share: number
    color: string
}

export interface CityPipelineItem {
    name: string
    rawName: string
    revenue: number
    orders: number
    items: number
    share: number
    color: string
    uf: string
}

export interface LocationPipelineData {
    stateSegments: StateSegmentItem[]
    cityItems: CityPipelineItem[]
    hasStateData?: boolean
    stateUnavailableMessage?: string
}
