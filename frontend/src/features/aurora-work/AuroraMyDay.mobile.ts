function parseDateKey(dateKey: string): Date | null {
  const [year, month, day] = dateKey.split("-").map(Number)
  if (!year || !month || !day) return null
  return new Date(year, month - 1, day, 12, 0, 0, 0)
}

function formatShort(date: Date): string {
  return new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short" })
    .format(date)
    .replace(" de ", " ")
    .replace(/\.$/, "")
}

/** Formats the visible 7-day strip label for the compact mobile week navigator. */
export function formatMobileWeekRange(days: ReadonlyArray<{ key: string }>): string {
  if (days.length === 0) return ""
  const start = parseDateKey(days[0].key)
  const end = parseDateKey(days[days.length - 1].key)
  if (!start || !end) return ""

  const sameMonth =
    start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear()
  if (sameMonth) {
    return `${start.getDate()} – ${formatShort(end)}`
  }
  const withYear = start.getFullYear() === end.getFullYear() ? "" : ` ${end.getFullYear()}`
  return `${formatShort(start)} – ${formatShort(end)}${withYear}`
}
