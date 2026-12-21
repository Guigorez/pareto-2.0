/** Calendar month selected in the Aurora home commercial summary. */
export interface AuroraCommercialMonth {
  year: number
  /** Calendar month, 1-12. */
  month: number
}

export interface AuroraCommercialRange {
  start: string
  end: string
  previousStart: string
  previousEnd: string
}

export const AURORA_COMMERCIAL_MONTH_NAMES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
] as const

export const AURORA_COMMERCIAL_MONTH_SHORT = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
] as const

function pad(value: number): string {
  return String(value).padStart(2, "0")
}

function formatDateKey(date: Date): string {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

function monthKey(year: number, month: number, day = 1): string {
  return `${year}-${pad(month)}-${pad(day)}`
}

/** Local calendar key (YYYY-MM-DD) in the user's timezone. */
export function commercialDateKey(now: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now)
  const part = (name: Intl.DateTimeFormatPartTypes) =>
    parts.find((value) => value.type === name)?.value ?? "01"
  return `${part("year")}-${part("month")}-${part("day")}`
}

/** Month represented by a YYYY-MM-DD key. */
export function commercialMonthFromKey(dateKey: string): AuroraCommercialMonth {
  const [year, month] = dateKey.split("-").map(Number)
  return { year, month }
}

export function commercialMonthLabel(year: number, month: number): string {
  const name = AURORA_COMMERCIAL_MONTH_NAMES[month - 1]
  return name ? `${name} ${year}` : String(year)
}

export function isFutureCommercialMonth(
  month: AuroraCommercialMonth,
  current: AuroraCommercialMonth,
): boolean {
  return (
    month.year > current.year ||
    (month.year === current.year && month.month > current.month)
  )
}

export function previousCommercialMonth(
  month: AuroraCommercialMonth,
): AuroraCommercialMonth {
  return month.month === 1
    ? { year: month.year - 1, month: 12 }
    : { year: month.year, month: month.month - 1 }
}

/**
 * Range for the selected month. The current month stops at today (never in the
 * future) and is compared with the same day span of the previous month, so a
 * partial month is not measured against a full one. Past months are complete.
 */
export function buildCommercialRange(
  selection: AuroraCommercialMonth,
  todayKey: string,
): AuroraCommercialRange {
  const today = commercialMonthFromKey(todayKey)
  const target = isFutureCommercialMonth(selection, today) ? today : selection
  const isCurrent = target.year === today.year && target.month === today.month
  const previous = previousCommercialMonth(target)
  const previousLastDay = daysInMonth(previous.year, previous.month)
  const todayDay = Number(todayKey.slice(8, 10)) || 1

  return {
    start: monthKey(target.year, target.month, 1),
    end: isCurrent
      ? todayKey
      : formatDateKey(new Date(Date.UTC(target.year, target.month, 0))),
    previousStart: monthKey(previous.year, previous.month, 1),
    previousEnd: monthKey(
      previous.year,
      previous.month,
      isCurrent ? Math.min(todayDay, previousLastDay) : previousLastDay,
    ),
  }
}

