import {
    differenceInCalendarDays,
    subDays,
    startOfMonth,
    endOfMonth,
    startOfWeek,
    subMonths,
    startOfYear,
    endOfYear,
    subYears,
} from "date-fns"
import { BASE_DATE_PRESETS, formatDateRange, toLocalDateString } from "./periods"
import { DatePresetItem } from "./types"
import { parseDateRangeQuery } from "./date-range-parser"

export const NUMBER_WORDS: Record<string, number> = {
    um: 1,
    uma: 1,
    dois: 2,
    duas: 2,
    tres: 3,
    três: 3,
    quatro: 4,
    cinco: 5,
    seis: 6,
    sete: 7,
    oito: 8,
    nove: 9,
    dez: 10,
    quinze: 15,
    vinte: 20,
    trinta: 30,
    quarenta: 40,
    cinquenta: 50,
    sessenta: 60,
    noventa: 90,
    cem: 100,
    cento: 100,
}

export const MONTH_DEFINITIONS = [
    { name: "Janeiro", aliases: ["janeiro", "jan"], index: 0 },
    { name: "Fevereiro", aliases: ["fevereiro", "fev"], index: 1 },
    { name: "Março", aliases: ["marco", "março", "mar"], index: 2 },
    { name: "Abril", aliases: ["abril", "abr"], index: 3 },
    { name: "Maio", aliases: ["maio", "mai"], index: 4 },
    { name: "Junho", aliases: ["junho", "jun"], index: 5 },
    { name: "Julho", aliases: ["julho", "jul"], index: 6 },
    { name: "Agosto", aliases: ["agosto", "ago"], index: 7 },
    { name: "Setembro", aliases: ["setembro", "set"], index: 8 },
    { name: "Outubro", aliases: ["outubro", "out"], index: 9 },
    { name: "Novembro", aliases: ["novembro", "nov"], index: 10 },
    { name: "Dezembro", aliases: ["dezembro", "dez"], index: 11 },
]

export function normalizeSearchText(text: string): string {
    return text
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
}

export function searchPresets(
    searchTerm: string,
    basePresets: DatePresetItem[] = BASE_DATE_PRESETS,
    referenceDate = new Date(),
): DatePresetItem[] {
    const rawTerm = searchTerm.trim()
    if (!rawTerm) return basePresets

    // 0. Interpretação determinística com prioridade exclusiva
    const parsed = parseDateRangeQuery(rawTerm, referenceDate)
    if (parsed) {
        const diffDays = Math.max(1, differenceInCalendarDays(parsed.to, parsed.from) + 1)
        const description = parsed.kind === "single"
            ? "Dia interpretado"
            : `Intervalo interpretado · ${diffDays} ${diffDays === 1 ? "dia" : "dias"}`
        const startStr = toLocalDateString(parsed.from)
        const endStr = toLocalDateString(parsed.to)
        return [
            {
                label: formatDateRange(parsed.from, parsed.to),
                key: `range_${startStr}_${endStr}`,
                from: parsed.from,
                to: parsed.to,
                description,
                parsed: true,
            },
        ]
    }

    const norm = normalizeSearchText(rawTerm)
    const todayDate = new Date(referenceDate)

    const parseNum = (str: string): number | null => {
        if (!str) return null
        if (/^\d+$/.test(str)) return parseInt(str, 10)
        return NUMBER_WORDS[str] || null
    }

    const list: DatePresetItem[] = []
    const addedKeys = new Set<string>()

    const addPreset = (item: DatePresetItem) => {
        const keyTag = item.key.toLowerCase()
        const labelTag = item.label.toLowerCase()
        if (!addedKeys.has(keyTag) && !addedKeys.has(labelTag)) {
            addedKeys.add(keyTag)
            addedKeys.add(labelTag)
            list.push(item)
        }
    }

    // A) Hoje
    if (
        ["hoje", "today", "dia atual", "dia presente", "atual"].some((s) => norm.includes(s)) &&
        !norm.includes("mes") &&
        !norm.includes("ano") &&
        !norm.includes("semana")
    ) {
        addPreset({ label: "Hoje", key: "hoje" })
    }

    // B) Ontem
    if (["ontem", "yesterday", "dia anterior", "ultimo dia"].some((s) => norm.includes(s))) {
        addPreset({ label: "Ontem", key: "ontem" })
    }

    // C) Anteontem
    if (
        ["anteontem", "antes de ontem", "dois dias atras", "2 dias atras"].some((s) =>
            norm.includes(s),
        )
    ) {
        const ante = subDays(todayDate, 2)
        const s = new Date(ante)
        s.setHours(0, 0, 0, 0)
        const e = new Date(ante)
        e.setHours(23, 59, 59, 999)
        addPreset({ label: "Anteontem", key: "anteontem", from: s, to: e })
    }

    // D) Semanas
    if (
        [
            "semana atual",
            "esta semana",
            "essa semana",
            "semana presente",
            "semana corrente",
            "semana",
        ].some((s) => norm.includes(s)) &&
        !norm.includes("passada") &&
        !norm.includes("anterior")
    ) {
        addPreset({ label: "Esta semana", key: "semana" })
    }

    if (["semana passada", "ultima semana", "semana anterior"].some((s) => norm.includes(s))) {
        addPreset({ label: "Semana passada", key: "semana_passada" })
    }

    if (["fds", "fim de semana", "final de semana", "ultimo fim de semana"].some((s) => norm.includes(s))) {
        const currentWeekStart = startOfWeek(todayDate, { weekStartsOn: 1 })
        const sat = subDays(currentWeekStart, 2)
        sat.setHours(0, 0, 0, 0)
        const sun = subDays(currentWeekStart, 1)
        sun.setHours(23, 59, 59, 999)
        addPreset({ label: "Último fim de semana", key: "fds", from: sat, to: sun })
    }

    // E) Meses
    if (
        ["mes atual", "este mes", "esse mes", "mes presente", "mes corrente", "mes"].some((s) =>
            norm.includes(s),
        ) &&
        !norm.includes("passado") &&
        !norm.includes("anterior") &&
        !norm.includes("retrasado")
    ) {
        addPreset({ label: "Este mês", key: "mes" })
    }

    if (["mes passado", "ultimo mes", "mes anterior"].some((s) => norm.includes(s))) {
        addPreset({ label: "Mês passado", key: "mes_passado" })
    }

    if (
        ["mes retrasado", "dois meses atras", "2 meses atras", "retrasado"].some((s) =>
            norm.includes(s),
        )
    ) {
        const twoMonthsAgo = subMonths(todayDate, 2)
        const s = startOfMonth(twoMonthsAgo)
        s.setHours(0, 0, 0, 0)
        const e = endOfMonth(twoMonthsAgo)
        e.setHours(23, 59, 59, 999)
        addPreset({ label: "Mês retrasado", key: "mes_retrasado", from: s, to: e })
    }

    // F) Anos
    if (
        ["ano atual", "este ano", "esse ano", "ano presente", "ano corrente", "ano"].some((s) =>
            norm.includes(s),
        ) &&
        !norm.includes("passado") &&
        !norm.includes("anterior") &&
        !norm.includes("retrasado")
    ) {
        addPreset({ label: "Este ano", key: "ano" })
    }

    if (["ano passado", "ultimo ano", "ano anterior"].some((s) => norm.includes(s))) {
        addPreset({ label: "Ano passado", key: "ano_passado" })
    }

    if (["ano retrasado", "dois anos atras", "2 anos atras"].some((s) => norm.includes(s))) {
        const twoYearsAgo = subYears(todayDate, 2)
        const s = startOfYear(twoYearsAgo)
        s.setHours(0, 0, 0, 0)
        const e = endOfYear(twoYearsAgo)
        e.setHours(23, 59, 59, 999)
        addPreset({ label: "Ano retrasado", key: "ano_retrasado", from: s, to: e })
    }

    // G) Trimestres & Semestres
    const y = todayDate.getFullYear()
    if (["1 trimestre", "primeiro trimestre", "1t", "q1"].some((s) => norm.includes(s))) {
        const s = new Date(y, 0, 1, 0, 0, 0, 0)
        const e = new Date(y, 2, 31, 23, 59, 59, 999)
        addPreset({ label: `1º Trimestre ${y}`, key: `q1_${y}`, from: s, to: e })
    }
    if (["2 trimestre", "segundo trimestre", "2t", "q2"].some((s) => norm.includes(s))) {
        const s = new Date(y, 3, 1, 0, 0, 0, 0)
        const e = new Date(y, 5, 30, 23, 59, 59, 999)
        addPreset({ label: `2º Trimestre ${y}`, key: `q2_${y}`, from: s, to: e })
    }
    if (["3 trimestre", "terceiro trimestre", "3t", "q3"].some((s) => norm.includes(s))) {
        const s = new Date(y, 6, 1, 0, 0, 0, 0)
        const e = new Date(y, 8, 30, 23, 59, 59, 999)
        addPreset({ label: `3º Trimestre ${y}`, key: `q3_${y}`, from: s, to: e })
    }
    if (["4 trimestre", "quarto trimestre", "4t", "q4"].some((s) => norm.includes(s))) {
        const s = new Date(y, 9, 1, 0, 0, 0, 0)
        const e = new Date(y, 11, 31, 23, 59, 59, 999)
        addPreset({ label: `4º Trimestre ${y}`, key: `q4_${y}`, from: s, to: e })
    }

    if (["1 semestre", "primeiro semestre", "1s"].some((s) => norm.includes(s))) {
        const s = new Date(y, 0, 1, 0, 0, 0, 0)
        const e = new Date(y, 5, 30, 23, 59, 59, 999)
        addPreset({ label: `1º Semestre ${y}`, key: `s1_${y}`, from: s, to: e })
    }
    if (["2 semestre", "segundo semestre", "2s"].some((s) => norm.includes(s))) {
        const s = new Date(y, 6, 1, 0, 0, 0, 0)
        const e = new Date(y, 11, 31, 23, 59, 59, 999)
        addPreset({ label: `2º Semestre ${y}`, key: `s2_${y}`, from: s, to: e })
    }

    // H) Specific Months
    for (const m of MONTH_DEFINITIONS) {
        if (m.aliases.some((a) => norm.includes(a))) {
            const yearMatch = norm.match(/\b(20\d\d)\b/)
            const targetYear = yearMatch ? parseInt(yearMatch[1], 10) : todayDate.getFullYear()
            const mDate = new Date(targetYear, m.index, 1)
            const s = startOfMonth(mDate)
            s.setHours(0, 0, 0, 0)
            const e = endOfMonth(mDate)
            e.setHours(23, 59, 59, 999)
            addPreset({
                label: `${m.name} de ${targetYear}`,
                key: `mes_${m.name.toLowerCase()}_${targetYear}`,
                from: s,
                to: e,
            })
        }
    }

    // I) Dynamic "ultimos X dias" / "ultimas X semanas" / "ultimos X meses"
    const matchDias = norm.match(/(?:ultimos|ultimas|ult|ultim)?\s*(\w+|\d+)\s*d(?:ias)?/)
    if (matchDias) {
        const num = parseNum(matchDias[1])
        if (num && num > 0 && num <= 365) {
            const label = `Últimos ${num} dias`
            const standardKey = num === 7 ? "7dias" : num === 14 ? "14dias" : num === 28 ? "28dias" : num === 30 ? "30dias" : `trailing_${num}d`
            const s = subDays(todayDate, num - 1)
            s.setHours(0, 0, 0, 0)
            const e = new Date(todayDate)
            e.setHours(23, 59, 59, 999)
            addPreset({ label, key: standardKey, from: s, to: e })
        }
    }

    const matchSemanas = norm.match(/(?:ultimas|ultimos)?\s*(\w+|\d+)\s*sem(?:anas)?/)
    if (matchSemanas) {
        const num = parseNum(matchSemanas[1])
        if (num && num > 0 && num <= 52) {
            const days = num * 7
            const s = subDays(todayDate, days - 1)
            s.setHours(0, 0, 0, 0)
            const e = new Date(todayDate)
            e.setHours(23, 59, 59, 999)
            addPreset({ label: `Últimas ${num} semanas`, key: `trailing_${num}w`, from: s, to: e })
        }
    }

    const matchMeses = norm.match(/(?:ultimos|ultimas)?\s*(\w+|\d+)\s*m(?:eses)?/)
    if (matchMeses && !norm.includes("mes passado")) {
        const num = parseNum(matchMeses[1])
        if (num && num > 0 && num <= 24) {
            const s = subMonths(todayDate, num)
            s.setHours(0, 0, 0, 0)
            const e = new Date(todayDate)
            e.setHours(23, 59, 59, 999)
            addPreset({ label: `Últimos ${num} meses`, key: `trailing_${num}m`, from: s, to: e })
        }
    }

    // Fallback fuzzy search over basePresets if nothing added
    if (list.length === 0) {
        return basePresets.filter((p) =>
            normalizeSearchText(p.label).includes(norm),
        )
    }

    return list
}
