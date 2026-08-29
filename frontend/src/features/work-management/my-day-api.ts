import api from "@/services/api"

import type { WorkItem } from "./types"
import type { FocusCopilotSuggestion, MyDayState, QuickCapturePayload, TaskFocusPlan, TaskFocusPlanUpdate } from "./my-day-types"

export function localDateKey(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

export async function fetchMyDay(date: string): Promise<MyDayState> {
  const response = await api.get<MyDayState>("/tasks/my-day", { params: { date } })
  return response.data
}

export async function fetchMyDayCandidates(date: string): Promise<WorkItem[]> {
  const response = await api.get<WorkItem[]>("/tasks/my-day/candidates", { params: { date } })
  return response.data
}

export async function addMyDayItem(taskId: number, date: string, position: number): Promise<MyDayState> {
  await api.post("/tasks/my-day/items", {
    task_id: taskId,
    position,
  }, { params: { date } })
  return fetchMyDay(date)
}

export async function reorderMyDay(taskIds: number[], date: string): Promise<MyDayState> {
  const response = await api.put<MyDayState>("/tasks/my-day/items", { task_ids: taskIds }, { params: { date } })
  return response.data
}

export async function removeMyDayItem(taskId: number, date: string): Promise<MyDayState> {
  const response = await api.delete<MyDayState>(`/tasks/my-day/items/${taskId}`, { params: { date } })
  return response.data
}

export async function updateMyDayItemSchedule(
  taskId: number,
  date: string,
  scheduledStartAt: string | null,
  scheduledEndAt: string | null,
): Promise<MyDayState> {
  const response = await api.patch<MyDayState>(`/tasks/my-day/items/${taskId}`, {
    scheduled_start_at: scheduledStartAt,
    scheduled_end_at: scheduledEndAt,
  }, { params: { date } })
  return response.data
}

export async function quickCapture(payload: QuickCapturePayload): Promise<MyDayState> {
  const response = await api.post<MyDayState>("/tasks/my-day/quick-capture", payload)
  return response.data
}

export async function startFocus(taskId: number, date: string): Promise<MyDayState> {
  const response = await api.post<MyDayState>("/tasks/focus/start", { task_id: taskId, local_date: date })
  return response.data
}

export async function pauseFocus(date: string, reason = "paused"): Promise<MyDayState> {
  const response = await api.post<MyDayState>("/tasks/focus/pause", { local_date: date, reason })
  return response.data
}

export async function completeFocus(taskId: number, date: string): Promise<MyDayState> {
  const response = await api.post<MyDayState>("/tasks/focus/complete", { task_id: taskId, local_date: date })
  return response.data
}

export async function updateFocusPlan(taskId: number, payload: TaskFocusPlanUpdate): Promise<TaskFocusPlan> {
  const response = await api.put<TaskFocusPlan>(`/tasks/${taskId}/focus-plan`, payload)
  return response.data
}

export async function fetchFocusPlan(taskId: number): Promise<TaskFocusPlan> {
  const response = await api.get<TaskFocusPlan>(`/tasks/${taskId}/focus-plan`)
  return response.data
}

export async function suggestFocusPlan(taskId: number): Promise<FocusCopilotSuggestion> {
  const response = await api.post<FocusCopilotSuggestion>(`/tasks/${taskId}/focus-plan/suggest`)
  return response.data
}
