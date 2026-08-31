"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import {
  blockWorkItem,
  createWorkItem,
  deleteWorkItem,
  fetchMyTeams,
  fetchTaskAssignees,
  fetchTaskResponsibilities,
  fetchWorkSupervisors,
  fetchWorkTags,
  fetchWorkBoards,
  fetchWorkItemActivity,
  fetchWorkActivityFeed,
  fetchWorkItems,
  fetchSupervisionQueue,
  unblockWorkItem,
  updateWorkItem,
  createWorkBoard,
  createWorkTag,
  decideWorkItemApproval,
  submitWorkItemReview,
} from "./api"
import type { TaskResponsibility, WorkBoard, WorkBoardCreate, WorkItem, WorkItemCreate, WorkItemUpdate, WorkItemAssignee, WorkTag } from "./types"

const WORK_ITEMS_QUERY_KEY = ["work-items"] as const
const WORK_BOARDS_QUERY_KEY = ["work-boards"] as const
const WORK_TAGS_QUERY_KEY = ["work-tags"] as const

function invalidateMyDay(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["my-day"] })
  queryClient.invalidateQueries({ queryKey: ["my-day-candidates"] })
}

function invalidateActivityFeed(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["work-activity-feed"] })
}

function invalidateCalendar(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["unified-calendar"] })
}

function invalidateSupervisionQueue(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["work-supervision-queue"] })
}

export function useWorkItems() {
  return useQuery({
    queryKey: WORK_ITEMS_QUERY_KEY,
    queryFn: fetchWorkItems,
    staleTime: 30_000,
  })
}

export function useWorkBoards() {
  return useQuery({
    queryKey: WORK_BOARDS_QUERY_KEY,
    queryFn: fetchWorkBoards,
    staleTime: 60_000,
  })
}

export function useCreateWorkBoard() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: WorkBoardCreate) => createWorkBoard(payload),
    onSuccess: (created) => {
      queryClient.setQueryData<WorkBoard[]>(WORK_BOARDS_QUERY_KEY, (current = []) => [...current, created])
    },
  })
}

export function useWorkTags(enabled = true) {
  return useQuery<WorkTag[]>({
    queryKey: WORK_TAGS_QUERY_KEY,
    queryFn: fetchWorkTags,
    enabled,
    staleTime: 60_000,
  })
}

export function useCreateWorkTag() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: Pick<WorkTag, "title" | "color">) => createWorkTag(payload),
    onSuccess: (created) => {
      queryClient.setQueryData<WorkTag[]>(WORK_TAGS_QUERY_KEY, (current = []) => [...current, created].toSorted((a, b) => a.title.localeCompare(b.title, "pt-BR")))
    },
  })
}

export function useMyWorkTeams() {
  return useQuery({
    queryKey: ["work-teams", "mine"],
    queryFn: fetchMyTeams,
    staleTime: 5 * 60_000,
  })
}

export function useWorkSupervisors(enabled = true, teamId?: string) {
  return useQuery<WorkItemAssignee[]>({
    queryKey: ["work-supervisors", teamId ?? "all"],
    queryFn: () => fetchWorkSupervisors(teamId),
    enabled,
    staleTime: 5 * 60_000,
  })
}

export function useTaskAssignees(enabled = true, teamId?: string) {
  return useQuery<WorkItemAssignee[]>({
    queryKey: ["work-assignees", teamId ?? "all"],
    queryFn: () => fetchTaskAssignees(teamId),
    enabled,
    staleTime: 5 * 60_000,
  })
}

export function useTaskResponsibilities(enabled = true, teamId?: string) {
  return useQuery<TaskResponsibility[]>({
    queryKey: ["work-responsibilities", teamId ?? "all"],
    queryFn: () => fetchTaskResponsibilities(teamId),
    enabled,
    staleTime: 5 * 60_000,
  })
}

export function useSupervisionQueue(enabled = true) {
  return useQuery<WorkItem[]>({
    queryKey: ["work-supervision-queue"],
    queryFn: fetchSupervisionQueue,
    enabled,
    staleTime: 15_000,
  })
}

export function useWorkItemActivity(itemId: number | null) {
  return useQuery({
    queryKey: ["work-item-activity", itemId],
    queryFn: () => fetchWorkItemActivity(itemId as number),
    enabled: itemId !== null,
    staleTime: 15_000,
  })
}

export function useWorkActivityFeed() {
  return useQuery({
    queryKey: ["work-activity-feed"],
    queryFn: () => fetchWorkActivityFeed(),
    staleTime: 15_000,
  })
}

export function useCreateWorkItem() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: WorkItemCreate) => createWorkItem(payload),
    onSuccess: (created) => {
      queryClient.setQueryData<WorkItem[]>(WORK_ITEMS_QUERY_KEY, (current = []) => [created, ...current])
      invalidateMyDay(queryClient)
      invalidateActivityFeed(queryClient)
      invalidateCalendar(queryClient)
      invalidateSupervisionQueue(queryClient)
    },
  })
}

export function useUpdateWorkItem() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: WorkItemUpdate }) => updateWorkItem(id, payload),
    onMutate: async ({ id, payload }) => {
      await queryClient.cancelQueries({ queryKey: WORK_ITEMS_QUERY_KEY })
      const previous = queryClient.getQueryData<WorkItem[]>(WORK_ITEMS_QUERY_KEY)
      queryClient.setQueryData<WorkItem[]>(WORK_ITEMS_QUERY_KEY, (current = []) =>
        current.map((item) => (item.id === id ? { ...item, ...payload } : item)),
      )
      return { previous }
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(WORK_ITEMS_QUERY_KEY, context.previous)
      }
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<WorkItem[]>(WORK_ITEMS_QUERY_KEY, (current = []) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      )
      invalidateMyDay(queryClient)
      invalidateActivityFeed(queryClient)
      invalidateCalendar(queryClient)
      invalidateSupervisionQueue(queryClient)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: WORK_ITEMS_QUERY_KEY }),
  })
}

function useReplaceWorkItemMutation(mutationFn: (id: number) => Promise<WorkItem>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: (updated) => {
      queryClient.setQueryData<WorkItem[]>(WORK_ITEMS_QUERY_KEY, (current = []) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      )
      queryClient.invalidateQueries({ queryKey: ["work-item-activity", updated.id] })
      invalidateMyDay(queryClient)
      invalidateActivityFeed(queryClient)
      invalidateCalendar(queryClient)
      invalidateSupervisionQueue(queryClient)
    },
  })
}

export function useSubmitWorkItemReview() {
  return useReplaceWorkItemMutation(submitWorkItemReview)
}

export function useDecideWorkItemApproval() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, decision, reason }: { id: number; decision: "approve" | "changes_requested" | "reopen"; reason?: string }) =>
      decideWorkItemApproval(id, decision, reason),
    onSuccess: (updated) => {
      queryClient.setQueryData<WorkItem[]>(WORK_ITEMS_QUERY_KEY, (current = []) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      )
      queryClient.invalidateQueries({ queryKey: ["work-item-activity", updated.id] })
      invalidateMyDay(queryClient)
      invalidateActivityFeed(queryClient)
      invalidateCalendar(queryClient)
      invalidateSupervisionQueue(queryClient)
    },
  })
}

export function useDeleteWorkItem() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: deleteWorkItem,
    onSuccess: (_result, id) => {
      queryClient.setQueryData<WorkItem[]>(WORK_ITEMS_QUERY_KEY, (current = []) =>
        current.filter((item) => item.id !== id),
      )
      invalidateMyDay(queryClient)
      invalidateCalendar(queryClient)
      invalidateSupervisionQueue(queryClient)
    },
  })
}

function replaceCachedWorkItem(queryClient: ReturnType<typeof useQueryClient>, updated: WorkItem) {
  queryClient.setQueryData<WorkItem[]>(WORK_ITEMS_QUERY_KEY, (current = []) =>
    current.map((item) => (item.id === updated.id ? updated : item)),
  )
}

export function useBlockWorkItem() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => blockWorkItem(id, reason),
    onSuccess: (updated) => {
      replaceCachedWorkItem(queryClient, updated)
      queryClient.invalidateQueries({ queryKey: ["work-item-activity", updated.id] })
      invalidateMyDay(queryClient)
      invalidateActivityFeed(queryClient)
      invalidateCalendar(queryClient)
      invalidateSupervisionQueue(queryClient)
    },
  })
}

export function useUnblockWorkItem() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: unblockWorkItem,
    onSuccess: (updated) => {
      replaceCachedWorkItem(queryClient, updated)
      queryClient.invalidateQueries({ queryKey: ["work-item-activity", updated.id] })
      invalidateMyDay(queryClient)
      invalidateActivityFeed(queryClient)
      invalidateCalendar(queryClient)
      invalidateSupervisionQueue(queryClient)
    },
  })
}
