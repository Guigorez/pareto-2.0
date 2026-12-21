"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import {
  completeFocus,
  fetchMyDay,
  pauseFocus,
  updateFocusPlan,
} from "./my-day-api"
import type {
  DailyCommitment,
  MyDayState,
  TaskFocusPlan,
  TaskFocusPlanUpdate,
} from "./my-day-types"
import type { WorkItem } from "./types"
import { useSandbox } from "@/providers/SandboxProvider"
import { getSandboxMyDay } from "@/data/sandbox-data"

const myDayQueryKey = (date: string) => ["my-day", date] as const
const myDayCandidatesQueryKey = (date: string) => ["my-day-candidates", date] as const
const focusPlanQueryKey = (taskId: number) => ["focus-plan", taskId] as const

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
  const { scenario } = useSandbox()

  return useQuery({
    queryKey: [...myDayQueryKey(date), scenario],
    queryFn: async () => {
      if (scenario === "skeleton") {
        return new Promise<MyDayState>(() => {})
      }
      if (scenario !== "off") {
        return getSandboxMyDay(scenario, date)
      }
      return fetchMyDay(date)
    },
    staleTime: scenario !== "off" ? Infinity : 15_000,
    enabled: options.enabled ?? true,
    refetchInterval: scenario !== "off" ? false : options.refetchInterval,
    refetchOnWindowFocus: scenario !== "off" ? false : options.refetchOnWindowFocus,
  })
}

export function usePauseFocus(date: string) {
  const { scenario } = useSandbox()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      if (scenario !== "off") {
        const current = queryClient.getQueryData<MyDayState>([...myDayQueryKey(date), scenario]) || getSandboxMyDay(scenario, date)
        const updated: MyDayState = {
          ...current,
          active_session: null,
        }
        return updated
      }
      return pauseFocus(date)
    },
    onSuccess: (state) => {
      queryClient.setQueryData([...myDayQueryKey(date), scenario], state)
      queryClient.invalidateQueries({ queryKey: myDayCandidatesQueryKey(date) })
      queryClient.invalidateQueries({ queryKey: ["work-activity-feed"] })
      syncWorkItems(queryClient, state)
    },
  })
}

export function useCompleteFocus(date: string) {
  const { scenario } = useSandbox()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (taskId?: number) => {
      if (scenario !== "off") {
        const current = queryClient.getQueryData<MyDayState>([...myDayQueryKey(date), scenario]) || getSandboxMyDay(scenario, date)
        const idToComplete = taskId || current.active_session?.task_id
        if (!idToComplete) return current
        const itemToComplete =
          current.next_items.find((i) => i.task_id === idToComplete) ||
          (current.active_session?.task_id === idToComplete
            ? {
                id: idToComplete,
                task_id: idToComplete,
                position: 0,
                commitment_status: "completed" as const,
                source: "my_day",
                task: {
                  ...current.active_session.task,
                  status: "done" as const,
                  completed_at: new Date().toISOString(),
                },
              }
            : null)

        const completedTask: WorkItem = itemToComplete
          ? { ...itemToComplete.task, status: "done", completed_at: new Date().toISOString() }
          : {
              ...current.active_session!.task,
              status: "done",
              completed_at: new Date().toISOString(),
            }

        const newCompletedItem: DailyCommitment = {
          id: idToComplete,
          task_id: idToComplete,
          position: current.completed_items.length,
          commitment_status: "completed",
          source: "my_day",
          task: completedTask,
        }

        const updated: MyDayState = {
          ...current,
          active_session: current.active_session?.task_id === idToComplete ? null : current.active_session,
          next_items: current.next_items.filter((i) => i.task_id !== idToComplete),
          completed_items: [newCompletedItem, ...current.completed_items],
        }
        return updated
      }
      return completeFocus(taskId as number, date)
    },
    onSuccess: (state) => {
      queryClient.setQueryData([...myDayQueryKey(date), scenario], state)
      queryClient.setQueryData(myDayQueryKey(date), state)
      queryClient.invalidateQueries({ queryKey: myDayCandidatesQueryKey(date) })
      queryClient.invalidateQueries({ queryKey: ["work-activity-feed"] })
      syncWorkItems(queryClient, state)
    },
  })
}

export function useUpdateFocusPlan(date: string) {
  const { scenario } = useSandbox()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ taskId, payload }: { taskId: number; payload: TaskFocusPlanUpdate }) => {
      if (scenario !== "off") {
        const current = queryClient.getQueryData<MyDayState>([...myDayQueryKey(date), scenario]) || getSandboxMyDay(scenario, date)
        const existingPlan = current.active_session?.focus_plan
        const updatedPlan: TaskFocusPlan = {
          id: taskId,
          task_id: taskId,
          objective: payload.objective ?? existingPlan?.objective ?? "",
          next_action: payload.next_action !== undefined ? payload.next_action : existingPlan?.next_action,
          completion_criteria: payload.completion_criteria ?? existingPlan?.completion_criteria ?? [],
          evidence: payload.evidence ?? existingPlan?.evidence ?? [],
          source: payload.source ?? existingPlan?.source ?? "manual",
          version: (existingPlan?.version ?? 0) + 1,
          created_by: existingPlan?.created_by ?? "Economista",
          updated_by: "Economista",
          created_at: existingPlan?.created_at ?? new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }
        return updatedPlan
      }
      return updateFocusPlan(taskId, payload)
    },
    onSuccess: (focusPlan) => {
      queryClient.setQueryData(focusPlanQueryKey(focusPlan.task_id), focusPlan)
      queryClient.invalidateQueries({ queryKey: ["work-activity-feed"] })
      queryClient.setQueryData<MyDayState>([...myDayQueryKey(date), scenario], (current) => {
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
