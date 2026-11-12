import {
    subDays,
    startOfMonth,
    endOfMonth,
    startOfWeek,
    subMonths,
    startOfYear,
    endOfYear,
    subYears,
    isSameDay,
    format,
    differenceInCalendarDays,
} from "date-fns"
import { ptBR } from "date-fns/locale"
import { DateRange } from "react-day-picker"
import { createPreviousSalesRange, createTrailingSalesRange } from "@/lib/sales-date-ranges"
import {
    ComparisonResolution,
    ComparisonType,
    DatePresetItem,
    PeriodPresetKey,
} from "./types"

export const BASE_DATE_PRESETS: DatePresetItem[] = [
    { label: "Hoje", key: "hoje" },
    { label: "Ontem", key: "ontem" },
    { label: "Semana atual", key: "semana" },
    { label: "Mês atual", key: "mes" },
    { label: "Ano atual", key: "ano" },
]

export const MONTH_DATA_NOT_NEEDED_FILTERS = new Set([
    "mes",
    "mes_passado",
    "semana",
    "semana_passada",
    "7dias",
    "14dias",
    "28dias",
    "30dias",
    "ano",
    "ano_passado",
])

export const BRAZIL_STATES_MAP: Record<string, string> = {
    AC: "Acre",
    AL: "Alagoas",
    AP: "Amapá",
    AM: "Amazonas",
    BA: "Bahia",
    CE: "Ceará",
    DF: "Distrito Federal",
    ES: "Espírito Santo",
    GO: "Goiás",
    MA: "Maranhão",
    MT: "Mato Grosso",
    MS: "Mato Grosso do Sul",
    MG: "Minas Gerais",
    PA: "Pará",
    PB: "Paraíba",
    PR: "Paraná",
    PE: "Pernambuco",
    PI: "Piauí",
    RJ: "Rio de Janeiro",
    RN: "Rio Grande do Norte",
    RS: "Rio Grande do Sul",
    RO: "Rondônia",
    RR: "Roraima",
    SC: "Santa Catarina",
    SP: "São Paulo",
    SE: "Sergipe",
    TO: "Tocantins",
}

export function toLocalDateString(value: Date): string {
    const year = value.getFullYear()
    const month = String(value.getMonth() + 1).padStart(2, "0")
    const day = String(value.getDate()).padStart(2, "0")
    return `${year}-${month}-${day}`
}

export function formatPart(d: Date): string {
    const str = format(d, "dd MMM yyyy", { locale: ptBR })
    return str.replace(".", "").replace(/\b[a-z]/g, (c) => c.toUpperCase())
}

export function formatDateRange(startDate: Date, endDate: Date): string {
    if (isSameDay(startDate, endDate)) {
        return formatPart(startDate)
    }
    return `${formatPart(startDate)} - ${formatPart(endDate)}`
}

export function formatLocationCityName(raw: string): string {
    if (!raw) return "Outros"
    const parts = raw.split(",")
    if (parts.length === 2) {
        const city = parts[0]
            .trim()
            .toLowerCase()
            .split(" ")
            .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
            .join(" ")
        const uf = parts[1].trim().toUpperCase()
        return `${city}, ${uf}`
    }
    return raw
        .toLowerCase()
        .split(" ")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ")
}

export function calcGrowth(current: number, previous: number) {
    if (!previous || previous <= 0) {
        if (current > 0) return { percent: 100, isPositive: true, formatted: "+100%", isZero: false }
        return { percent: 0, isPositive: true, formatted: "0.0%", isZero: true }
    }
    const diff = ((current - previous) / previous) * 100
    return {
        percent: diff,
        isPositive: diff >= 0,
        formatted: `${diff >= 0 ? "+" : ""}${diff.toFixed(1)}%`,
        isZero: Math.abs(diff) < 0.05,
    }
}

export function formatFilterLabel(dateFilter: PeriodPresetKey, customRange?: DateRange): string {
    const filterStr = String(dateFilter)
    if (filterStr === "custom" || filterStr === "personalizado" || filterStr === "data") {
        if (customRange?.from) {
            const formatDay = (d: Date) =>
                d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" })
            if (customRange.to && !isSameDay(customRange.from, customRange.to)) {
                return `${formatDay(customRange.from)} A ${formatDay(customRange.to)}`
            }
            return formatDay(customRange.from)
        }
        return "PERSONALIZADO"
    }
    if (filterStr === "hoje") return "HOJE"
    if (filterStr === "ontem") return "ONTEM"
    if (filterStr === "semana") return "SEMANA ATUAL"
    if (filterStr === "semana_passada") return "SEMANA PASSADA"
    if (filterStr === "7dias") return "ÚLTIMOS 7 DIAS"
    if (filterStr === "14dias") return "ÚLTIMOS 14 DIAS"
    if (filterStr === "28dias") return "ÚLTIMOS 28 DIAS"
    if (filterStr === "30dias") return "ÚLTIMOS 30 DIAS"
    if (filterStr === "mes") return "MÊS ATUAL"
    if (filterStr === "mes_passado") return "MÊS PASSADO"
    if (filterStr === "ano") return "ANO ATUAL"
    if (filterStr === "ano_passado") return "ANO PASSADO"
    if (customRange?.from) {
        const formatDay = (d: Date) =>
            d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" })
        if (customRange.to && !isSameDay(customRange.from, customRange.to)) {
            return `${formatDay(customRange.from)} A ${formatDay(customRange.to)}`
        }
        return formatDay(customRange.from)
    }
    return "PERSONALIZADO"
}

export function resolveActiveRange(
    dateFilter: PeriodPresetKey,
    customRange?: DateRange,
    referenceDate = new Date(),
): { startDate: Date; endDate: Date } {
    const today = new Date(referenceDate)

    if ((dateFilter === "custom" || dateFilter === "personalizado" || dateFilter === "data") && customRange?.from) {
        const start = new Date(customRange.from.getTime())
        start.setHours(0, 0, 0, 0)
        const end = customRange.to
            ? new Date(customRange.to.getTime())
            : new Date(customRange.from.getTime())
        end.setHours(23, 59, 59, 999)
        return { startDate: start, endDate: end }
    }

    if (dateFilter === "hoje") {
        const start = new Date(today)
        start.setHours(0, 0, 0, 0)
        const end = new Date(today)
        end.setHours(23, 59, 59, 999)
        return { startDate: start, endDate: end }
    }

    if (dateFilter === "ontem") {
        const yesterday = subDays(today, 1)
        const start = new Date(yesterday)
        start.setHours(0, 0, 0, 0)
        const end = new Date(yesterday)
        end.setHours(23, 59, 59, 999)
        return { startDate: start, endDate: end }
    }

    if (dateFilter === "semana") {
        const start = startOfWeek(today, { weekStartsOn: 0 })
        start.setHours(0, 0, 0, 0)
        const end = new Date(today)
        end.setHours(23, 59, 59, 999)
        return { startDate: start, endDate: end }
    }

    if (dateFilter === "semana_passada") {
        const currentWeekStart = startOfWeek(today, { weekStartsOn: 0 })
        const start = subDays(currentWeekStart, 7)
        start.setHours(0, 0, 0, 0)
        const end = subDays(currentWeekStart, 1)
        end.setHours(23, 59, 59, 999)
        return { startDate: start, endDate: end }
    }

    if (dateFilter === "7dias") {
        return createTrailingSalesRange(today, 7)
    }
    if (dateFilter === "14dias") {
        return createTrailingSalesRange(today, 14)
    }
    if (dateFilter === "28dias") {
        return createTrailingSalesRange(today, 28)
    }
    if (dateFilter === "30dias") {
        return createTrailingSalesRange(today, 30)
    }

    if (dateFilter === "mes") {
        const start = startOfMonth(today)
        start.setHours(0, 0, 0, 0)
        const end = new Date(today)
        end.setHours(23, 59, 59, 999)
        return { startDate: start, endDate: end }
    }

    if (dateFilter === "mes_passado") {
        const prevMonth = subMonths(today, 1)
        const start = startOfMonth(prevMonth)
        start.setHours(0, 0, 0, 0)
        const end = endOfMonth(prevMonth)
        end.setHours(23, 59, 59, 999)
        return { startDate: start, endDate: end }
    }

    if (dateFilter === "ano") {
        const start = startOfYear(today)
        start.setHours(0, 0, 0, 0)
        const end = new Date(today)
        end.setHours(23, 59, 59, 999)
        return { startDate: start, endDate: end }
    }

    if (dateFilter === "ano_passado") {
        const lastYear = subYears(today, 1)
        const start = startOfYear(lastYear)
        start.setHours(0, 0, 0, 0)
        const end = endOfYear(lastYear)
        end.setHours(23, 59, 59, 999)
        return { startDate: start, endDate: end }
    }

    if (customRange?.from) {
        const start = new Date(customRange.from.getTime())
        start.setHours(0, 0, 0, 0)
        const end = customRange.to
            ? new Date(customRange.to.getTime())
            : new Date(customRange.from.getTime())
        end.setHours(23, 59, 59, 999)
        return { startDate: start, endDate: end }
    }

    const start = new Date(today)
    start.setHours(0, 0, 0, 0)
    const end = new Date(today)
    end.setHours(23, 59, 59, 999)
    return { startDate: start, endDate: end }
}

function resolveEquivalentMonthComparison(
    startDate: Date,
    today: Date,
    labelPrefix: string,
): ComparisonResolution {
    const isCurrentMonth =
        today.getFullYear() === startDate.getFullYear() &&
        today.getMonth() === startDate.getMonth()

    const prevMonthDate = subMonths(startDate, 1)
    const start = startOfMonth(prevMonthDate)
    start.setHours(0, 0, 0, 0)

    if (isCurrentMonth) {
        const daysInPrevMonth = endOfMonth(prevMonthDate).getDate()
        const endDay = Math.min(today.getDate(), daysInPrevMonth)
        const end = new Date(prevMonthDate.getFullYear(), prevMonthDate.getMonth(), endDay)
        end.setHours(23, 59, 59, 999)
        const formattedCompare = formatDateRange(start, end)
        return {
            prevStartDate: start,
            prevEndDate: end,
            comparisonLabel: `${labelPrefix} (${formattedCompare})`,
            formattedCompareRange: formattedCompare,
        }
    }

    const end = endOfMonth(prevMonthDate)
    end.setHours(23, 59, 59, 999)
    const formattedCompare = formatDateRange(start, end)
    return {
        prevStartDate: start,
        prevEndDate: end,
        comparisonLabel: `${labelPrefix} (${formattedCompare})`,
        formattedCompareRange: formattedCompare,
    }
}

export function resolveComparisonRange(
    isComparing: boolean,
    comparisonType: ComparisonType,
    customCompareRange: DateRange | undefined,
    dateFilter: PeriodPresetKey,
    startDate: Date,
    endDate: Date,
    referenceDate = new Date(),
): ComparisonResolution {
    const today = new Date(referenceDate)

    if (isComparing) {
        if (comparisonType === "same_period_last_year") {
            const start = subYears(startDate, 1)
            start.setHours(0, 0, 0, 0)
            const end = subYears(endDate, 1)
            end.setHours(23, 59, 59, 999)
            return {
                prevStartDate: start,
                prevEndDate: end,
                comparisonLabel: "vs. ano anterior",
                formattedCompareRange: formatDateRange(start, end),
            }
        }

        if (comparisonType === "custom" && customCompareRange?.from) {
            const start = new Date(customCompareRange.from)
            start.setHours(0, 0, 0, 0)
            const end = customCompareRange.to
                ? new Date(customCompareRange.to)
                : new Date(customCompareRange.from)
            end.setHours(23, 59, 59, 999)
            return {
                prevStartDate: start,
                prevEndDate: end,
                comparisonLabel: "vs. personalizado",
                formattedCompareRange: formatDateRange(start, end),
            }
        }

        // default: previous_period
        if (dateFilter === "mes") {
            return resolveEquivalentMonthComparison(startDate, today, "vs. período anterior")
        }
        const diffDays = Math.max(1, differenceInCalendarDays(endDate, startDate) + 1)
        const end = subDays(startDate, 1)
        end.setHours(23, 59, 59, 999)
        const start = subDays(end, diffDays - 1)
        start.setHours(0, 0, 0, 0)
        return {
            prevStartDate: start,
            prevEndDate: end,
            comparisonLabel: "vs. período anterior",
            formattedCompareRange: formatDateRange(start, end),
        }
    }

    // Auto-delta when not in comparative mode
    if (dateFilter === "hoje") {
        const yesterday = subDays(today, 1)
        const start = new Date(yesterday)
        start.setHours(0, 0, 0, 0)
        const end = new Date(yesterday)
        end.setHours(23, 59, 59, 999)
        return {
            prevStartDate: start,
            prevEndDate: end,
            comparisonLabel: "vs. ontem",
            formattedCompareRange: "Ontem",
        }
    }

    if (dateFilter === "ontem") {
        const dayBefore = subDays(today, 2)
        const start = new Date(dayBefore)
        start.setHours(0, 0, 0, 0)
        const end = new Date(dayBefore)
        end.setHours(23, 59, 59, 999)
        return {
            prevStartDate: start,
            prevEndDate: end,
            comparisonLabel: "vs. dia anterior",
            formattedCompareRange: "Anteontem",
        }
    }

    if (dateFilter === "semana") {
        const currentWeekStart = startOfWeek(today, { weekStartsOn: 0 })
        const prevWeekStart = subDays(currentWeekStart, 7)
        const start = new Date(prevWeekStart)
        start.setHours(0, 0, 0, 0)
        const end = subDays(today, 7)
        end.setHours(23, 59, 59, 999)
        return {
            prevStartDate: start,
            prevEndDate: end,
            comparisonLabel: "vs. semana anterior",
            formattedCompareRange: "Semana anterior",
        }
    }

    if (dateFilter === "semana_passada") {
        const currentWeekStart = startOfWeek(today, { weekStartsOn: 0 })
        const start = subDays(currentWeekStart, 14)
        start.setHours(0, 0, 0, 0)
        const end = subDays(currentWeekStart, 8)
        end.setHours(23, 59, 59, 999)
        return {
            prevStartDate: start,
            prevEndDate: end,
            comparisonLabel: "vs. semana retrasada",
            formattedCompareRange: "Semana retrasada",
        }
    }

    if (dateFilter === "7dias") {
        const range = createPreviousSalesRange(startDate, 7)
        return {
            prevStartDate: range.startDate,
            prevEndDate: range.endDate,
            comparisonLabel: "vs. 7 dias anteriores",
            formattedCompareRange: "7d anteriores",
        }
    }

    if (dateFilter === "14dias") {
        const range = createPreviousSalesRange(startDate, 14)
        return {
            prevStartDate: range.startDate,
            prevEndDate: range.endDate,
            comparisonLabel: "vs. 14 dias anteriores",
            formattedCompareRange: "14d anteriores",
        }
    }

    if (dateFilter === "28dias") {
        const range = createPreviousSalesRange(startDate, 28)
        return {
            prevStartDate: range.startDate,
            prevEndDate: range.endDate,
            comparisonLabel: "vs. 28 dias anteriores",
            formattedCompareRange: "28d anteriores",
        }
    }

    if (dateFilter === "30dias") {
        const range = createPreviousSalesRange(startDate, 30)
        return {
            prevStartDate: range.startDate,
            prevEndDate: range.endDate,
            comparisonLabel: "vs. 30 dias anteriores",
            formattedCompareRange: "30d anteriores",
        }
    }

    if (dateFilter === "mes") {
        return resolveEquivalentMonthComparison(startDate, today, "vs. mês anterior")
    }

    if (dateFilter === "mes_passado") {
        const twoMonthsAgo = subMonths(today, 2)
        const start = startOfMonth(twoMonthsAgo)
        start.setHours(0, 0, 0, 0)
        const end = endOfMonth(twoMonthsAgo)
        end.setHours(23, 59, 59, 999)
        const formattedCompare = formatDateRange(start, end)
        return {
            prevStartDate: start,
            prevEndDate: end,
            comparisonLabel: `vs. mês retrasado (${formattedCompare})`,
            formattedCompareRange: formattedCompare,
        }
    }

    if (dateFilter === "ano") {
        const lastYear = subYears(today, 1)
        const start = startOfYear(lastYear)
        start.setHours(0, 0, 0, 0)
        const end = endOfYear(lastYear)
        end.setHours(23, 59, 59, 999)
        return {
            prevStartDate: start,
            prevEndDate: end,
            comparisonLabel: "vs. ano anterior",
            formattedCompareRange: "Ano anterior",
        }
    }

    if (dateFilter === "ano_passado") {
        const twoYearsAgo = subYears(today, 2)
        const start = startOfYear(twoYearsAgo)
        start.setHours(0, 0, 0, 0)
        const end = endOfYear(twoYearsAgo)
        end.setHours(23, 59, 59, 999)
        return {
            prevStartDate: start,
            prevEndDate: end,
            comparisonLabel: "vs. 2 anos atrás",
            formattedCompareRange: "2 anos atrás",
        }
    }

    if (startDate && endDate) {
        const diffDays = Math.max(1, differenceInCalendarDays(endDate, startDate) + 1)
        const end = subDays(startDate, 1)
        end.setHours(23, 59, 59, 999)
        const start = subDays(end, diffDays - 1)
        start.setHours(0, 0, 0, 0)
        return {
            prevStartDate: start,
            prevEndDate: end,
            comparisonLabel: "vs. período anterior",
            formattedCompareRange: formatDateRange(start, end),
        }
    }

    const yesterday = subDays(today, 1)
    const start = new Date(yesterday)
    start.setHours(0, 0, 0, 0)
    const end = new Date(yesterday)
    end.setHours(23, 59, 59, 999)
    return {
        prevStartDate: start,
        prevEndDate: end,
        comparisonLabel: "vs. período anterior",
        formattedCompareRange: "Período anterior",
    }
}
