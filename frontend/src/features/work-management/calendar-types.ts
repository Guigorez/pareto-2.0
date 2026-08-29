export interface CalendarParticipant {
  id: string | number
  name: string
  avatar?: string
  status?: "confirmed" | "pending" | "declined"
}

export type VideoPlatform = "microsoft_teams" | "google_meet" | "zoom" | "none"

export interface CalendarEntry {
  id: string
  source: "task" | "event"
  title: string
  description?: string
  start_at: string
  end_at: string
  all_day: boolean
  task_id?: number
  event_id?: number
  status?: string
  priority?: string
  visibility_scope?: string
  event_type?: string
  color?: string
  meet_url?: string
  platform?: VideoPlatform
  room_name?: string
  category?: string
  participants?: CalendarParticipant[]
  kind?: "event" | "meeting" | "task" | "deadline" | "planned_block"
}

export interface UnifiedCalendarState {
  start: string
  end: string
  entries: CalendarEntry[]
}
