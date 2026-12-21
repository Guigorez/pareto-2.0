import api from "@/services/api"

import type {
  ApplyProposalResponse,
  TaskExecutionContextResponse,
  TaskResourceLinkCreate,
  TaskResourceLinkResponse,
  WorkBoard,
  WorkItem,
} from "./types"

export async function fetchWorkBoards(): Promise<WorkBoard[]> {
  const response = await api.get<WorkBoard[]>("/tasks/boards")
  return response.data
}

export async function fetchWorkItems(): Promise<WorkItem[]> {
  const response = await api.get<WorkItem[]>("/tasks/tasks")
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
