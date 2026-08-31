import api from "@/services/api"

import type { TaskResponsibility, WorkBoard, WorkBoardCreate, WorkItem, WorkItemActivity, WorkItemActivityFeed, WorkItemAssignee, WorkItemCreate, WorkItemUpdate, WorkTag, WorkTeam } from "./types"

export async function fetchWorkBoards(): Promise<WorkBoard[]> {
  const response = await api.get<WorkBoard[]>("/tasks/boards")
  return response.data
}

export async function createWorkBoard(payload: WorkBoardCreate): Promise<WorkBoard> {
  const response = await api.post<WorkBoard>("/tasks/boards", payload)
  return response.data
}

export async function fetchWorkTags(): Promise<WorkTag[]> {
  const response = await api.get<WorkTag[]>("/tasks/tags")
  return response.data
}

export async function createWorkTag(payload: Pick<WorkTag, "title" | "color">): Promise<WorkTag> {
  const response = await api.post<WorkTag>("/tasks/tags", payload)
  return response.data
}

export async function fetchWorkItems(): Promise<WorkItem[]> {
  const response = await api.get<WorkItem[]>("/tasks/tasks")
  return response.data
}

export async function createWorkItem(payload: WorkItemCreate): Promise<WorkItem> {
  const response = await api.post<WorkItem>("/tasks/tasks", payload)
  return response.data
}

export async function updateWorkItem(id: number, payload: WorkItemUpdate): Promise<WorkItem> {
  const response = await api.put<WorkItem>(`/tasks/tasks/${id}`, payload)
  return response.data
}

export async function submitWorkItemReview(id: number): Promise<WorkItem> {
  const response = await api.post<WorkItem>(`/tasks/tasks/${id}/review`)
  return response.data
}

export async function decideWorkItemApproval(
  id: number,
  decision: "approve" | "changes_requested" | "reopen",
  reason?: string,
): Promise<WorkItem> {
  const response = await api.post<WorkItem>(`/tasks/tasks/${id}/approval`, { decision, reason })
  return response.data
}

export async function deleteWorkItem(id: number): Promise<void> {
  await api.delete(`/tasks/tasks/${id}`)
}

export async function blockWorkItem(id: number, reason: string): Promise<WorkItem> {
  const response = await api.post<WorkItem>(`/tasks/${id}/block`, { reason, source_client: "web" })
  return response.data
}

export async function unblockWorkItem(id: number): Promise<WorkItem> {
  const response = await api.post<WorkItem>(`/tasks/${id}/unblock`)
  return response.data
}

export async function fetchWorkItemActivity(id: number): Promise<WorkItemActivity[]> {
  const response = await api.get<WorkItemActivity[]>(`/tasks/${id}/activity`, { params: { limit: 20 } })
  return response.data
}

export async function fetchWorkActivityFeed(limit = 100): Promise<WorkItemActivityFeed[]> {
  const response = await api.get<WorkItemActivityFeed[]>("/tasks/activity", { params: { limit } })
  return response.data
}

export async function fetchMyTeams(): Promise<WorkTeam[]> {
  const response = await api.get<WorkTeam[]>("/teams/mine")
  return response.data
}

export async function fetchWorkSupervisors(teamId?: string): Promise<WorkItemAssignee[]> {
  const response = await api.get<WorkItemAssignee[]>("/tasks/supervisors", {
    params: teamId ? { team_id: teamId } : undefined,
  })
  return response.data
}

export async function fetchTaskAssignees(teamId?: string): Promise<WorkItemAssignee[]> {
  const response = await api.get<WorkItemAssignee[]>("/tasks/assignees", {
    params: teamId ? { team_id: teamId } : undefined,
  })
  return response.data
}

export async function fetchTaskResponsibilities(teamId?: string): Promise<TaskResponsibility[]> {
  const response = await api.get<TaskResponsibility[]>("/tasks/responsibilities", {
    params: teamId ? { team_id: teamId } : undefined,
  })
  return response.data
}

export async function fetchSupervisionQueue(): Promise<WorkItem[]> {
  const response = await api.get<WorkItem[]>("/tasks/supervision-queue")
  return response.data
}
