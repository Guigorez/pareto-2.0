import api from "@/services/api"

import type {
  ApplyProposalResponse,
  TaskExecutionContextResponse,
  TaskRedistributionSuggestion,
  TaskResourceLinkCreate,
  TaskResourceLinkResponse,
  TaskResponsibility,
  WorkBoard,
  WorkBoardCreate,
  WorkItem,
  WorkItemActivity,
  WorkItemActivityFeed,
  WorkItemAssignee,
  WorkItemChecklistItem,
  WorkItemContext,
  WorkItemCreate,
  WorkItemDependency,
  WorkItemUpdate,
  WorkTag,
  WorkTeam,
} from "./types"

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

export async function fetchWorkItemContext(id: number): Promise<WorkItemContext> {
  const response = await api.get<WorkItemContext>(`/tasks/${id}/context`)
  return response.data
}

export async function fetchWorkItemChecklist(id: number): Promise<WorkItemChecklistItem[]> {
  const response = await api.get<WorkItemChecklistItem[]>(`/tasks/tasks/${id}/checklist`)
  return response.data
}

export async function addWorkItemChecklistItem(
  id: number,
  payload: { title: string; position?: number; required?: boolean; expected_version?: number },
): Promise<WorkItemChecklistItem> {
  const response = await api.post<WorkItemChecklistItem>(`/tasks/tasks/${id}/checklist`, payload)
  return response.data
}

export async function updateWorkItemChecklistItem(
  id: number,
  itemId: number,
  payload: Partial<Pick<WorkItemChecklistItem, "title" | "position" | "required" | "completed">> & { expected_version?: number },
): Promise<WorkItemChecklistItem> {
  const response = await api.patch<WorkItemChecklistItem>(`/tasks/tasks/${id}/checklist/${itemId}`, payload)
  return response.data
}

export async function deleteWorkItemChecklistItem(id: number, itemId: number, expectedVersion?: number): Promise<void> {
  await api.delete(`/tasks/tasks/${id}/checklist/${itemId}`, {
    params: expectedVersion ? { expected_version: expectedVersion } : undefined,
  })
}

export async function fetchWorkItemDependencies(id: number): Promise<WorkItemDependency[]> {
  const response = await api.get<WorkItemDependency[]>(`/tasks/tasks/${id}/dependencies`)
  return response.data
}

export async function addWorkItemDependency(
  id: number,
  payload: { depends_on_task_id: number; dependency_type?: "blocks"; expected_version?: number },
): Promise<WorkItemDependency> {
  const response = await api.post<WorkItemDependency>(`/tasks/tasks/${id}/dependencies`, payload)
  return response.data
}

export async function deleteWorkItemDependency(id: number, dependencyId: number, expectedVersion?: number): Promise<void> {
  await api.delete(`/tasks/tasks/${id}/dependencies/${dependencyId}`, {
    params: expectedVersion ? { expected_version: expectedVersion } : undefined,
  })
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

export async function fetchRedistributionSuggestions(params?: {
  taskId?: number
  teamId?: string
  limit?: number
}): Promise<TaskRedistributionSuggestion[]> {
  const response = await api.get<TaskRedistributionSuggestion[]>("/tasks/redistribution-suggestions", {
    params: {
      task_id: params?.taskId,
      team_id: params?.teamId,
      limit: params?.limit,
    },
  })
  return response.data
}

export async function fetchTaskExecutionContext(taskId: number): Promise<TaskExecutionContextResponse> {
  const response = await api.get<TaskExecutionContextResponse>(`/tasks/${taskId}/execution-context`)
  return response.data
}

export async function runTaskExecutionChecks(taskId: number): Promise<TaskExecutionContextResponse> {
  const response = await api.post<TaskExecutionContextResponse>(`/tasks/${taskId}/execution-checks`)
  return response.data
}

export async function fetchTaskResourceLinks(taskId: number): Promise<TaskResourceLinkResponse[]> {
  const response = await api.get<TaskResourceLinkResponse[]>(`/tasks/${taskId}/resource-links`)
  return response.data
}

export async function addTaskResourceLink(
  taskId: number,
  payload: TaskResourceLinkCreate,
): Promise<TaskResourceLinkResponse> {
  const response = await api.post<TaskResourceLinkResponse>(`/tasks/${taskId}/resource-links`, payload)
  return response.data
}

export async function removeTaskResourceLink(taskId: number, linkId: number): Promise<void> {
  await api.delete(`/tasks/${taskId}/resource-links/${linkId}`)
}

export async function applyExecutionProposal(
  taskId: number,
  proposalId: string,
  parameters?: Record<string, unknown>,
): Promise<ApplyProposalResponse> {
  const response = await api.post<ApplyProposalResponse>(
    `/tasks/${taskId}/proposals/${proposalId}/apply`,
    { parameters },
  )
  return response.data
}


