import { expect, it } from "vitest"
import { calendarSources } from "../calendar-sources"

it("uses only explicitly typed events and preserves distinct records", () => {
  const event = { id: "event:1", source: "event" as const, title: "Campanha", start_at: "2026-12-01", end_at: "2026-12-02", all_day: true, event_type: "campaign" }
  expect(calendarSources([
    event, event, { ...event, source: "task", id: "task:1" },
    { ...event, id: "2", event_type: "other" },
    { ...event, id: "3", event_type: "holiday" },
    { ...event, id: "4", event_type: "finance" },
    { ...event, id: "5", event_type: "shipment" },
  ]).map(item => item.source)).toEqual(["campaign", "holiday", "decision", "shipment"])
})
