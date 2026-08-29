import api from "@/services/api"

import type { UnifiedCalendarState } from "./calendar-types"

export interface MicrosoftStatus {
  connected: boolean
  email?: string | null
  tenant_id?: string | null
  last_synced_at?: string | null
  auth_url?: string | null
}

export interface MicrosoftSyncResult {
  success: boolean
  message: string
  events_synced: number
  synced_at: string
}

export async function fetchUnifiedCalendar(start: string, end: string, scope?: string): Promise<UnifiedCalendarState> {
  const response = await api.get<UnifiedCalendarState>("/tasks/calendar", {
    params: { start, end, ...(scope && scope !== "all" ? { scope } : {}) },
  })
  return response.data
}

export async function fetchMicrosoftStatus(): Promise<MicrosoftStatus> {
  const response = await api.get<MicrosoftStatus>("/integrations/microsoft/status")
  return response.data
}

export async function syncMicrosoftCalendar(): Promise<MicrosoftSyncResult> {
  const response = await api.post<MicrosoftSyncResult>("/integrations/microsoft/sync")
  return response.data
}

export interface CalendarEventPayload {
  title: string
  description?: string
  start_date: string
  end_date: string
  event_type?: string
  color?: string
  meet_url?: string
  platform?: string
}

export interface CalendarEventRecord extends CalendarEventPayload {
  id: number
  created_at: string
  updated_at: string
}

export async function createCalendarEvent(payload: CalendarEventPayload): Promise<CalendarEventRecord> {
  const response = await api.post<CalendarEventRecord>("/tasks/events", payload)
  return response.data
}

export async function createMicrosoftTeamsMeeting(payload: {
  subject: string
  start_time: string
  end_time: string
  description?: string
}) {
  const response = await api.post("/integrations/microsoft/create-meeting", payload)
  return response.data
}
