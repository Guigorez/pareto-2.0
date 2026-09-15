"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import {
  addMyDayItem,
  completeFocus,
  fetchFocusPlan,
  fetchMyDay,
  fetchMyDayCandidates,
  pauseFocus,
  quickCapture,
  removeMyDayItem,
  reorderMyDay,
  startFocus,
  suggestFocusPlan,
  updateFocusPlan,
  updateMyDayItemSchedule,
} from "./my-day-api"
import type { MyDayState, QuickCapturePayload, TaskFocusPlanUpdate } from "./my-day-types"
import type { WorkItem } from "./types"

export const myDayQueryKey = (date: string) => ["my-day", date] as const
export const myDayCandidatesQueryKey = (date: string) => ["my-day-candidates", date] as const
export const focusPlanQueryKey = (taskId: number) => ["focus-plan", taskId] as const

function syncWorkItems(queryClient: ReturnType<typeof useQueryClient>, state: MyDayState) {
  const changed = [
    ...(state.active_session ? [state.active_session.task] : []),
    ...state.next_items.map((item) => item.task),
    ...state.completed_items.map((item) => item.task),
    ...state.blocked_items,
  ]
  const byId = new Map(changed.map((item) => [item.id, item]))
  queryClient.setQueryData<WorkItem[]>(["work-items"], (current = []) =>
    current.map((item) => byId.get(item.id) ?? item),
  )
}

interface UseMyDayOptions {
  enabled?: boolean
  refetchInterval?: number | false
  refetchOnWindowFocus?: boolean
}

export function useMyDay(date: string, options: UseMyDayOptions = {}) {
  return useQuery({
    queryKey: myDayQueryKey(date),
    queryFn: () => fetchMyDay(date),
    staleTime: 15_000,
    enabled: options.enabled ?? true,
    refetchInterval: options.refetchInterval,
    refetchOnWindowFocus: options.refetchOnWindowFocus,
  })
}

export function useMyDayCandidates(date: string, enabled = true) {
  return useQuery({
    queryKey: myDayCandidatesQueryKey(date),
    queryFn: () => fetchMyDayCandidates(date),
    staleTime: 15_000,
    enabled,
  })
}

export function useFocusPlan(taskId: number | null) {
  return useQuery({
    queryKey: focusPlanQueryKey(taskId ?? 0),
    queryFn: () => fetchFocusPlan(taskId as number),
    enabled: taskId !== null,
    staleTime: 15_000,
  })
}

export function useAddMyDayItem(date: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ taskId, position }: { taskId: number; position: number }) => addMyDayItem(taskId, date, position),
    onSuccess: (state) => {
      queryClient.setQueryData(myDayQueryKey(date), state)
      queryClient.invalidateQueries({ queryKey: myDayCandidatesQueryKey(date) })
      queryClient.invalidateQueries({ queryKey: ["work-activity-feed"] })
      queryClient.invalidateQueries({ queryKey: ["unified-calendar"] })
      syncWorkItems(queryClient, state)
    },
  })
}

export function useReorderMyDay(date: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (taskIds: number[]) => reorderMyDay(taskIds, date),
    onSuccess: (state) => queryClient.setQueryData(myDayQueryKey(date), state),
  })
}

export function useRemoveMyDayItem(date: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (taskId: number) => removeMyDayItem(taskId, date),
    onSuccess: (state) => {
      queryClient.setQueryData(myDayQueryKey(date), state)
      queryClient.invalidateQueries({ queryKey: myDayCandidatesQueryKey(date) })
      queryClient.invalidateQueries({ queryKey: ["unified-calendar"] })
    },
  })
}

export function useUpdateMyDayItemSchedule(date: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ taskId, scheduledStartAt, scheduledEndAt }: { taskId: number; scheduledStartAt: string | null; scheduledEndAt: string | null }) =>
      updateMyDayItemSchedule(taskId, date, scheduledStartAt, scheduledEndAt),
    onSuccess: (state) => {
      queryClient.setQueryData(myDayQueryKey(date), state)
      queryClient.invalidateQueries({ queryKey: ["unified-calendar"] })
      queryClient.invalidateQueries({ queryKey: ["work-activity-feed"] })
    },
  })
}

function useFocusMutation(date: string, mutationFn: (taskId?: number) => Promise<MyDayState>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: (state) => {
      queryClient.setQueryData(myDayQueryKey(date), state)
      queryClient.invalidateQueries({ queryKey: myDayCandidatesQueryKey(date) })
      queryClient.invalidateQueries({ queryKey: ["work-activity-feed"] })
      syncWorkItems(queryClient, state)
    },
  })
}

export function useStartFocus(date: string) {
  return useFocusMutation(date, (taskId) => startFocus(taskId as number, date))
}

export function usePauseFocus(date: string) {
  return useFocusMutation(date, () => pauseFocus(date))
}

export function useCompleteFocus(date: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (taskId?: number) => completeFocus(taskId as number, date),
    onSuccess: (state) => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("pareto:task-completed", {
            detail: { priority: "high" },
          }),
        )
      }
      queryClient.setQueryData(myDayQueryKey(date), state)
      queryClient.invalidateQueries({ queryKey: myDayCandidatesQueryKey(date) })
      queryClient.invalidateQueries({ queryKey: ["work-activity-feed"] })
      syncWorkItems(queryClient, state)
    },
  })
}

export function useQuickCapture(date: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: QuickCapturePayload) => quickCapture({ ...payload, local_date: date }),
    onSuccess: (state) => {
      queryClient.setQueryData(myDayQueryKey(date), state)
      queryClient.invalidateQueries({ queryKey: myDayCandidatesQueryKey(date) })
      queryClient.invalidateQueries({ queryKey: ["work-items"] })
    },
  })
}

export function useUpdateFocusPlan(date: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ taskId, payload }: { taskId: number; payload: TaskFocusPlanUpdate }) =>
      updateFocusPlan(taskId, payload),
    onSuccess: (focusPlan) => {
      queryClient.setQueryData(focusPlanQueryKey(focusPlan.task_id), focusPlan)
      queryClient.invalidateQueries({ queryKey: ["work-activity-feed"] })
      queryClient.setQueryData<MyDayState>(myDayQueryKey(date), (current) => {
        if (!current?.active_session || current.active_session.task_id !== focusPlan.task_id) return current
        return {
          ...current,
          active_session: {
            ...current.active_session,
            focus_plan: focusPlan,
          },
        }
      })
    },
  })
}

export function useSuggestFocusPlan() {
  return useMutation({
    mutationFn: (taskId: number) => suggestFocusPlan(taskId),
  })
}
