import api from "@/services/api"

import type { MyDayState, TaskFocusPlan, TaskFocusPlanUpdate } from "./my-day-types"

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
