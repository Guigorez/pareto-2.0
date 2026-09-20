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
import type {
  ActiveFocus,
  DailyCommitment,
  MyDayState,
  QuickCapturePayload,
  TaskFocusPlan,
  TaskFocusPlanUpdate,
} from "./my-day-types"
import type { WorkItem, WorkItemPriority } from "./types"
import { useSandbox } from "@/providers/SandboxProvider"
import { getSandboxMyDay, getSandboxMyDayCandidates } from "@/data/sandbox-data"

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

export function useMyDayCandidates(date: string, enabled = true) {
  const { scenario } = useSandbox()

  return useQuery({
    queryKey: [...myDayCandidatesQueryKey(date), scenario],
    queryFn: async () => {
      if (scenario === "skeleton") {
        return new Promise<WorkItem[]>(() => {})
      }
      if (scenario !== "off") {
        return getSandboxMyDayCandidates(scenario, date)
      }
      return fetchMyDayCandidates(date)
    },
    staleTime: scenario !== "off" ? Infinity : 15_000,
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
  const { scenario } = useSandbox()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ taskId, position }: { taskId: number; position: number }) => {
      if (scenario !== "off") {
        const current = queryClient.getQueryData<MyDayState>([...myDayQueryKey(date), scenario]) || getSandboxMyDay(scenario, date)
        const candidates = queryClient.getQueryData<WorkItem[]>([...myDayCandidatesQueryKey(date), scenario]) || getSandboxMyDayCandidates(scenario, date)
        const candidate = candidates.find((c) => c.id === taskId)
        if (!candidate) return current
        const newCommitment: DailyCommitment = {
          id: taskId,
          task_id: taskId,
          position,
          commitment_status: "queued",
          source: "my_day",
          task: candidate,
        }
        const updated: MyDayState = {
          ...current,
          next_items: [...current.next_items, newCommitment],
        }
        queryClient.setQueryData<WorkItem[]>([...myDayCandidatesQueryKey(date), scenario], (prev = []) =>
          prev.filter((c) => c.id !== taskId),
        )
        return updated
      }
      return addMyDayItem(taskId, date, position)
    },
    onSuccess: (state) => {
      queryClient.setQueryData([...myDayQueryKey(date), scenario], state)
      queryClient.invalidateQueries({ queryKey: ["work-activity-feed"] })
      queryClient.invalidateQueries({ queryKey: ["unified-calendar"] })
      syncWorkItems(queryClient, state)
    },
  })
}

export function useReorderMyDay(date: string) {
  const { scenario } = useSandbox()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (taskIds: number[]) => {
      if (scenario !== "off") {
        const current = queryClient.getQueryData<MyDayState>([...myDayQueryKey(date), scenario]) || getSandboxMyDay(scenario, date)
        const itemMap = new Map(current.next_items.map((i) => [i.task_id, i]))
        const reordered = taskIds
          .map((id, index) => {
            const item = itemMap.get(id)
            return item ? { ...item, position: index } : null
          })
          .filter(Boolean) as DailyCommitment[]
        return {
          ...current,
          next_items: reordered,
        }
      }
      return reorderMyDay(taskIds, date)
    },
    onSuccess: (state) => queryClient.setQueryData([...myDayQueryKey(date), scenario], state),
  })
}

export function useRemoveMyDayItem(date: string) {
  const { scenario } = useSandbox()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (taskId: number) => {
      if (scenario !== "off") {
        const current = queryClient.getQueryData<MyDayState>([...myDayQueryKey(date), scenario]) || getSandboxMyDay(scenario, date)
        const removedItem = current.next_items.find((i) => i.task_id === taskId)
        if (removedItem) {
          queryClient.setQueryData<WorkItem[]>([...myDayCandidatesQueryKey(date), scenario], (prev = []) => [
            removedItem.task,
            ...prev,
          ])
        }
        const updated: MyDayState = {
          ...current,
          next_items: current.next_items.filter((i) => i.task_id !== taskId),
        }
        return updated
      }
      return removeMyDayItem(taskId, date)
    },
    onSuccess: (state) => {
      queryClient.setQueryData([...myDayQueryKey(date), scenario], state)
      queryClient.invalidateQueries({ queryKey: ["unified-calendar"] })
    },
  })
}

export function useUpdateMyDayItemSchedule(date: string) {
  const { scenario } = useSandbox()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      taskId,
      scheduledStartAt,
      scheduledEndAt,
    }: {
      taskId: number
      scheduledStartAt: string | null
      scheduledEndAt: string | null
    }) => {
      if (scenario !== "off") {
        const current = queryClient.getQueryData<MyDayState>([...myDayQueryKey(date), scenario]) || getSandboxMyDay(scenario, date)
        const updated: MyDayState = {
          ...current,
          next_items: current.next_items.map((item) =>
            item.task_id === taskId
              ? {
                  ...item,
                  scheduled_start_at: scheduledStartAt || undefined,
                  scheduled_end_at: scheduledEndAt || undefined,
                }
              : item,
          ),
        }
        return updated
      }
      return updateMyDayItemSchedule(taskId, date, scheduledStartAt, scheduledEndAt)
    },
    onSuccess: (state) => {
      queryClient.setQueryData([...myDayQueryKey(date), scenario], state)
      queryClient.invalidateQueries({ queryKey: ["unified-calendar"] })
      queryClient.invalidateQueries({ queryKey: ["work-activity-feed"] })
    },
  })
}

export function useStartFocus(date: string) {
  const { scenario } = useSandbox()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (taskId: number) => {
      if (scenario !== "off") {
        const current = queryClient.getQueryData<MyDayState>([...myDayQueryKey(date), scenario]) || getSandboxMyDay(scenario, date)
        const allCandidates =
          queryClient.getQueryData<WorkItem[]>([...myDayCandidatesQueryKey(date), scenario]) ||
          getSandboxMyDayCandidates(scenario, date)
        const targetTask =
          current.next_items.find((i) => i.task_id === taskId)?.task || allCandidates.find((i) => i.id === taskId)
        if (!targetTask) return current
        const updatedTask: WorkItem = { ...targetTask, status: "in_progress" }
        const newActiveSession: ActiveFocus = {
          id: taskId,
          task_id: taskId,
          started_at: new Date().toISOString(),
          elapsed_seconds: 0,
          source_client: "web",
          task: updatedTask,
          focus_plan: {
            id: taskId,
            task_id: taskId,
            objective: `Foco ativo: ${targetTask.title}`,
            next_action: "Executar primeiro passo do compromisso.",
            completion_criteria: [
              { id: "sc-1", title: "Concluir entrega principal", completed: false, required: true },
            ],
            evidence: [],
            source: "manual",
            version: 1,
            created_by: "Economista",
            updated_by: "Economista",
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        }
        const updated: MyDayState = {
          ...current,
          active_session: newActiveSession,
        }
        return updated
      }
      return startFocus(taskId, date)
    },
    onSuccess: (state) => {
      queryClient.setQueryData([...myDayQueryKey(date), scenario], state)
      queryClient.invalidateQueries({ queryKey: myDayCandidatesQueryKey(date) })
      queryClient.invalidateQueries({ queryKey: ["work-activity-feed"] })
      syncWorkItems(queryClient, state)
    },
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

export function useQuickCapture(date: string) {
  const { scenario } = useSandbox()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: QuickCapturePayload) => {
      if (scenario !== "off") {
        const current = queryClient.getQueryData<MyDayState>([...myDayQueryKey(date), scenario]) || getSandboxMyDay(scenario, date)
        const newId = Date.now()
        const newTask: WorkItem = {
          id: newId,
          version: 1,
          title: payload.title,
          description: payload.description,
          status: "todo",
          priority: (payload.priority as WorkItemPriority) || "medium",
          approval_state: "not_required",
          visibility_scope: "personal",
          tags: ["Captura Rápida"],
          assignees: [{ id: "user-1", name: "Economista Chefe" }],
          subtasks: [],
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }
        const newCommitment: DailyCommitment = {
          id: newId,
          task_id: newId,
          position: current.next_items.length,
          commitment_status: "queued",
          source: "quick_capture",
          task: newTask,
        }
        const updated: MyDayState = {
          ...current,
          next_items: [...current.next_items, newCommitment],
        }
        return updated
      }
      return quickCapture({ ...payload, local_date: date })
    },
    onSuccess: (state) => {
      queryClient.setQueryData([...myDayQueryKey(date), scenario], state)
      queryClient.invalidateQueries({ queryKey: ["work-items"] })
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

export function useSuggestFocusPlan() {
  return useMutation({
    mutationFn: (taskId: number) => suggestFocusPlan(taskId),
  })
}
