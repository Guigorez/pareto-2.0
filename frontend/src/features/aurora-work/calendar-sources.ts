import type { CalendarEntry } from "../work-management/calendar-types"

const sources = {
  campaign: "campaign",
  shipment: "shipment",
  import: "shipment",
  finance: "decision",
  holiday: "holiday",
} as const

export function calendarSources(entries: CalendarEntry[]) {
  const seen = new Set<string>()
  return entries.flatMap((entry) => {
    const type = entry.event_type?.trim().toLowerCase()
    if (entry.source !== "event" || !type || !Object.hasOwn(sources, type)) return []
    const id = String(entry.event_id ?? entry.id)
    if (!id || seen.has(id) || !entry.title?.trim() || !Number.isFinite(Date.parse(entry.start_at))) return []
    seen.add(id)
    return [{ entry, id, source: sources[type as keyof typeof sources] }]
  })
}
