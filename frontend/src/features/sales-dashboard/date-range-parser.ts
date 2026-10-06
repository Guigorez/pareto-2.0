import { endOfMonth, subDays } from "date-fns"

export interface ParsedDateRange {
    from: Date
    to: Date
    kind: "range" | "single"
}

interface PartialPoint {
    day?: number
    month?: number // 0-indexed (0 = Jan, 11 = Dec)
    year?: number
    isFullMonth?: boolean
    isFullYear?: boolean
    hasExplicitYear?: boolean
}

const MONTH_MAP: Record<string, number> = {
    janeiro: 0,
    jan: 0,
    fevereiro: 1,
    fev: 1,
    marco: 2,
    mar: 2,
    abril: 3,
    abr: 3,
    maio: 4,
    mai: 4,
    junho: 5,
    jun: 5,
    julho: 6,
    jul: 6,
    agosto: 7,
    ago: 7,
    setembro: 8,
    set: 8,
    outubro: 9,
    out: 9,
    novembro: 10,
    nov: 10,
    dezembro: 11,
    dez: 11,
}

export function normalizeForDateParsing(text: string): string {
    return text
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "") // remove accents
        .replace(/[^a-z0-9\s/.\-–—]/g, " ") // keep letters, numbers, slash, dot, hyphens
        .replace(/\s+/g, " ")
        .trim()
}

function parseYear(rawYear: string): number | null {
    const num = parseInt(rawYear, 10)
    if (isNaN(num)) return null
    if (rawYear.length === 2) {
        return 2000 + num
    }
    if (rawYear.length === 4 && num >= 1900 && num <= 2100) {
        return num
    }
    return null
}

function parsePoint(raw: string, refDate: Date): PartialPoint | null {
    const str = raw.trim()
    if (!str) return null

    // 1. Palavras relativas
    if (str === "hoje") {
        return {
            day: refDate.getDate(),
            month: refDate.getMonth(),
            year: refDate.getFullYear(),
            hasExplicitYear: false,
        }
    }
    if (str === "ontem") {
        const d = subDays(refDate, 1)
        return {
            day: d.getDate(),
            month: d.getMonth(),
            year: d.getFullYear(),
            hasExplicitYear: false,
        }
    }
    if (str === "anteontem") {
        const d = subDays(refDate, 2)
        return {
            day: d.getDate(),
            month: d.getMonth(),
            year: d.getFullYear(),
            hasExplicitYear: false,
        }
    }

    // 2. Apenas número de 4 dígitos (ano completo: 2025, 2026)
    if (/^\b(19\d\d|20\d\d)\b$/.test(str)) {
        const y = parseInt(str, 10)
        return {
            year: y,
            isFullYear: true,
            hasExplicitYear: true,
        }
    }

    // 3. Apenas um número de dia (ex: "10" em "10 a 15 de abril")
    if (/^\b([1-9]|[12]\d|3[01])\b$/.test(str)) {
        return {
            day: parseInt(str, 10),
            hasExplicitYear: false,
        }
    }

    // 4. Formatos numéricos: DD/MM/YYYY, DD/MM/YY, DD/MM, DD-MM-YYYY, DD.MM.YYYY
    const numMatch = str.match(/^([0-3]?\d)[/.\-]([0-1]?\d)(?:[/.\-](\d{2,4}))?$/)
    if (numMatch) {
        const d = parseInt(numMatch[1], 10)
        const m = parseInt(numMatch[2], 10) - 1 // 0-based
        const rawY = numMatch[3]
        const y = rawY ? parseYear(rawY) : undefined
        if (rawY && y === null) return null
        return {
            day: d,
            month: m,
            year: y ?? undefined,
            hasExplicitYear: Boolean(rawY),
        }
    }

    // 5. Mês + Ano (ex: "marco 2025", "abril de 2026", "agosto 2025")
    const monthYearRegex = /^([a-z]+)(?:\s+de)?\s+(\d{2,4})$/
    const myMatch = str.match(monthYearRegex)
    if (myMatch && MONTH_MAP[myMatch[1]] !== undefined) {
        const m = MONTH_MAP[myMatch[1]]
        const y = parseYear(myMatch[2])
        if (y === null) return null
        return {
            month: m,
            year: y,
            isFullMonth: true,
            hasExplicitYear: true,
        }
    }

    // 6. Apenas mês (ex: "marco", "abril")
    if (MONTH_MAP[str] !== undefined) {
        return {
            month: MONTH_MAP[str],
            isFullMonth: true,
            hasExplicitYear: false,
        }
    }

    // 7. Dia + Mês + Ano (ex: "10 de abril de 2025", "10 abril 2025", "10 abr 25")
    const dayMonthYearRegex = /^([0-3]?\d)(?:\s+de)?\s+([a-z]+)(?:\s+de)?\s+(\d{2,4})$/
    const dmyMatch = str.match(dayMonthYearRegex)
    if (dmyMatch && MONTH_MAP[dmyMatch[2]] !== undefined) {
        const d = parseInt(dmyMatch[1], 10)
        const m = MONTH_MAP[dmyMatch[2]]
        const y = parseYear(dmyMatch[3])
        if (y === null) return null
        return {
            day: d,
            month: m,
            year: y,
            hasExplicitYear: true,
        }
    }

    // 8. Dia + Mês (sem ano, ex: "10 de abril", "10 abr")
    const dayMonthRegex = /^([0-3]?\d)(?:\s+de)?\s+([a-z]+)$/
    const dmMatch = str.match(dayMonthRegex)
    if (dmMatch && MONTH_MAP[dmMatch[2]] !== undefined) {
        const d = parseInt(dmMatch[1], 10)
        const m = MONTH_MAP[dmMatch[2]]
        return {
            day: d,
            month: m,
            hasExplicitYear: false,
        }
    }

    return null
}

function createExactDate(year: number, month: number, day: number, isEnd: boolean): Date | null {
    if (month < 0 || month > 11 || day < 1 || day > 31) return null
    const date = new Date(year, month, day, isEnd ? 23 : 0, isEnd ? 59 : 0, isEnd ? 59 : 0, isEnd ? 999 : 0)
    // Validate day of month didn't roll over (e.g. 31 of Feb rolling to Mar)
    if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) {
        return null
    }
    return date
}

export function parseDateRangeQuery(
    text: string,
    referenceDate = new Date(),
): ParsedDateRange | null {
    if (!text) return null
    const norm = normalizeForDateParsing(text)
    if (!norm) return null

    const refYear = referenceDate.getFullYear()

    // Caso 1: "desde <data>" ou "a partir de <data>"
    const desdeMatch = norm.match(/^(?:desde|a partir de)\s+(.+)$/)
    if (desdeMatch) {
        const point = parsePoint(desdeMatch[1], referenceDate)
        if (!point) return null
        // Dia solto ("desde 10") não define mês nem ano: ambíguo, não adivinhar.
        if (point.month === undefined && !point.isFullYear) return null

        const startYear = point.year ?? refYear
        const startMonth = point.month ?? 0
        const startDay = point.day ?? 1

        const from = createExactDate(startYear, startMonth, startDay, false)
        if (!from) return null

        const to = new Date(referenceDate)
        to.setHours(23, 59, 59, 999)

        if (from.getTime() > to.getTime()) {
            return { from: to, to: from, kind: "range" }
        }
        return { from, to, kind: "range" }
    }

    // Caso 2: Intervalo com conectores
    // Ordem de teste de conectores:
    // a) "entre X e Y"
    // b) "de X ate/ao/a Y"
    // c) "X ate/ao/a Y"
    // d) "X - Y" ou "X – Y" (com espaços)
    let leftRaw: string | null = null
    let rightRaw: string | null = null

    const entreMatch = norm.match(/^entre\s+(.+)\s+e\s+(.+)$/)
    if (entreMatch) {
        leftRaw = entreMatch[1]
        rightRaw = entreMatch[2]
    } else {
        const deMatch = norm.match(/^de\s+(.+)\s+(?:ate|ao|a)\s+(.+)$/)
        if (deMatch) {
            leftRaw = deMatch[1]
            rightRaw = deMatch[2]
        } else {
            const ateMatch = norm.match(/^(.+)\s+(?:ate|ao)\s+(.+)$/)
            if (ateMatch) {
                leftRaw = ateMatch[1]
                rightRaw = ateMatch[2]
            } else {
                const dashMatch = norm.match(/^(.+)\s+[-–—]\s+(.+)$/)
                if (dashMatch) {
                    leftRaw = dashMatch[1]
                    rightRaw = dashMatch[2]
                } else {
                    const aMatch = norm.match(/^(.+)\s+a\s+(.+)$/)
                    if (aMatch) {
                        leftRaw = aMatch[1]
                        rightRaw = aMatch[2]
                    }
                }
            }
        }
    }

    if (leftRaw && rightRaw) {
        const leftPoint = parsePoint(leftRaw, referenceDate)
        const rightPoint = parsePoint(rightRaw, referenceDate)

        if (!leftPoint || !rightPoint) {
            return null
        }

        // Ponta só com ano cobre o ano inteiro (início = jan, fim = dez).
        // Nas demais, mês ausente é herdado da ponta oposta (ex: "10 a 15 de abril de 2025").
        const leftMonth = leftPoint.isFullYear ? 0 : (leftPoint.month ?? rightPoint.month)
        const rightMonth = rightPoint.isFullYear ? 11 : (rightPoint.month ?? leftPoint.month)

        if (leftMonth === undefined || rightMonth === undefined) {
            return null
        }

        // Herança de ano: ponta sem ano usa o da oposta (ex: "10 de abril a 10 de maio de 2026").
        let leftYear = leftPoint.year ?? rightPoint.year ?? refYear
        let rightYear = rightPoint.year ?? leftPoint.year ?? refYear

        // Nenhum ano explícito: "20 dez até 10 jan" cruza a virada de ano (D2).
        if (!leftPoint.hasExplicitYear && !rightPoint.hasExplicitYear) {
            if (leftMonth > rightMonth) {
                leftYear = refYear - 1
                rightYear = refYear
            } else {
                leftYear = refYear
                rightYear = refYear
            }
        }

        const buildFrom = (year: number): Date | null => {
            if (leftPoint.isFullMonth || leftPoint.isFullYear) {
                return createExactDate(year, leftMonth, 1, false)
            }
            return createExactDate(year, leftMonth, leftPoint.day ?? 1, false)
        }

        const buildTo = (year: number): Date | null => {
            if (rightPoint.isFullMonth || rightPoint.isFullYear) {
                const lastDay = endOfMonth(new Date(year, rightMonth, 1)).getDate()
                return createExactDate(year, rightMonth, lastDay, true)
            }
            return createExactDate(year, rightMonth, rightPoint.day ?? 1, true)
        }

        let fromDate = buildFrom(leftYear)
        let toDate = buildTo(rightYear)

        if (!fromDate || !toDate) {
            return null
        }

        // Invertido com o ano explícito em apenas um lado: o lado sem ano cruza a virada
        // (ex: "20 de dezembro de 2025 até 10 jan" → jan/2026; "20 dez até 10 jan de 2026" → dez/2025).
        if (fromDate.getTime() > toDate.getTime()) {
            if (leftPoint.year !== undefined && rightPoint.year === undefined) {
                toDate = buildTo(rightYear + 1) ?? toDate
            } else if (leftPoint.year === undefined && rightPoint.year !== undefined) {
                fromDate = buildFrom(leftYear - 1) ?? fromDate
            }
        }

        // Ainda invertido (anos explícitos dos dois lados ou mesmo ano): troca as pontas.
        if (fromDate.getTime() > toDate.getTime()) {
            const swappedStart = new Date(toDate)
            swappedStart.setHours(0, 0, 0, 0)
            const swappedEnd = new Date(fromDate)
            swappedEnd.setHours(23, 59, 59, 999)
            return { from: swappedStart, to: swappedEnd, kind: "range" }
        }

        return { from: fromDate, to: toDate, kind: "range" }
    }

    // Caso 3: Ponto único explícito (ex: "10 de abril de 2025" ou "10 de abril")
    if (norm === "hoje" || norm === "ontem" || norm === "anteontem") {
        return null
    }

    const singlePoint = parsePoint(norm, referenceDate)
    if (singlePoint && singlePoint.day !== undefined && singlePoint.month !== undefined) {
        const year = singlePoint.year ?? refYear
        const from = createExactDate(year, singlePoint.month, singlePoint.day, false)
        const to = createExactDate(year, singlePoint.month, singlePoint.day, true)
        if (!from || !to) return null
        return { from, to, kind: "single" }
    }

    return null
}
