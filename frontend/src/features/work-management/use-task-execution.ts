"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import {
  addTaskResourceLink,
  applyExecutionProposal,
  fetchTaskExecutionContext,
  fetchTaskResourceLinks,
  removeTaskResourceLink,
  runTaskExecutionChecks,
} from "./api"
import type { TaskResourceLinkCreate } from "./types"

export function useTaskExecutionContext(taskId: number | null) {
  const queryClient = useQueryClient()

  const contextQuery = useQuery({
    queryKey: ["task-execution-context", taskId],
    queryFn: () => fetchTaskExecutionContext(taskId!),
    enabled: Boolean(taskId),
    staleTime: 10_000,
  })

  const linksQuery = useQuery({
    queryKey: ["task-resource-links", taskId],
    queryFn: () => fetchTaskResourceLinks(taskId!),
    enabled: Boolean(taskId),
    staleTime: 30_000,
  })

  const runChecksMutation = useMutation({
    mutationFn: () => runTaskExecutionChecks(taskId!),
    onSuccess: (data) => {
      queryClient.setQueryData(["task-execution-context", taskId], data)
      queryClient.invalidateQueries({ queryKey: ["work-item-context", taskId] })
      queryClient.invalidateQueries({ queryKey: ["work-items"] })
      toast.success("Verificações operacionais reavaliadas com sucesso.")
    },
    onError: (err: any) => {
      const detail = err?.response?.data?.detail || "Falha ao reavaliar verificações da tarefa."
      toast.error(detail)
    },
  })

  const addLinkMutation = useMutation({
    mutationFn: (payload: TaskResourceLinkCreate) => addTaskResourceLink(taskId!, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["task-execution-context", taskId] })
      queryClient.invalidateQueries({ queryKey: ["task-resource-links", taskId] })
      queryClient.invalidateQueries({ queryKey: ["work-item-context", taskId] })
      toast.success("Recurso operacional vinculado com sucesso.")
    },
    onError: (err: any) => {
      const detail = err?.response?.data?.detail || "Falha ao vincular recurso operacional."
      toast.error(detail)
    },
  })

  const removeLinkMutation = useMutation({
    mutationFn: (linkId: number) => removeTaskResourceLink(taskId!, linkId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["task-execution-context", taskId] })
      queryClient.invalidateQueries({ queryKey: ["task-resource-links", taskId] })
      queryClient.invalidateQueries({ queryKey: ["work-item-context", taskId] })
      toast.success("Vínculo operacional removido com sucesso.")
    },
    onError: (err: any) => {
      const detail = err?.response?.data?.detail || "Falha ao remover vínculo operacional."
      toast.error(detail)
    },
  })

  const applyProposalMutation = useMutation({
    mutationFn: ({
      proposalId,
      parameters,
    }: {
      proposalId: string
      parameters?: Record<string, unknown>
    }) => applyExecutionProposal(taskId!, proposalId, parameters),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["task-execution-context", taskId] })
      queryClient.invalidateQueries({ queryKey: ["task-focus-plan", taskId] })
      queryClient.invalidateQueries({ queryKey: ["work-item-context", taskId] })
      queryClient.invalidateQueries({ queryKey: ["work-items"] })
      queryClient.invalidateQueries({ queryKey: ["work-item", taskId] })
      toast.success(data.message || "Proposta operacional aplicada com sucesso.")
    },
    onError: (err: any) => {
      const detail = err?.response?.data?.detail || "Falha ao aplicar proposta operacional."
      toast.error(detail)
    },
  })

  return {
    context: contextQuery.data,
    isLoading: contextQuery.isLoading,
    isError: contextQuery.isError,
    error: contextQuery.error,
    refetchContext: contextQuery.refetch,
    links: linksQuery.data || contextQuery.data?.resource_links || [],
    isLinksLoading: linksQuery.isLoading,
    runChecks: runChecksMutation.mutate,
    isRunningChecks: runChecksMutation.isPending,
    addLink: addLinkMutation.mutate,
    isAddingLink: addLinkMutation.isPending,
    removeLink: removeLinkMutation.mutate,
    isRemovingLink: removeLinkMutation.isPending,
    applyProposal: applyProposalMutation.mutate,
    isApplyingProposal: applyProposalMutation.isPending,
  }
}

