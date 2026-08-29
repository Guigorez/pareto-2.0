import type { WorkItem } from "./types"

export type CommitmentStatus = "queued" | "active" | "completed" | "blocked" | "displaced"

export interface DailyCommitment {
  id: number
  task_id: number
  position: number
  commitment_status: CommitmentStatus
  source: string
  scheduled_start_at?: string
  scheduled_end_at?: string
  task: WorkItem
}

export interface ActiveFocus {
  id: number
  task_id: number
  started_at: string
  elapsed_seconds: number
  source_client: string
  task: WorkItem
  focus_plan: TaskFocusPlan
}

export interface FocusCompletionCriterion {
  id: string
  title: string
  completed: boolean
  required: boolean
}

export interface FocusEvidence {
  id: string
  title: string
  note?: string
  url?: string
  created_at?: string
}

export interface TaskFocusPlan {
  id: number
  task_id: number
  objective: string
  next_action?: string | null
  completion_criteria: FocusCompletionCriterion[]
  evidence: FocusEvidence[]
  source: "manual" | "ai" | "imported"
  version: number
  created_by: string
  updated_by: string
  created_at: string
  updated_at: string
}

export interface TaskFocusPlanUpdate {
  objective?: string
  next_action?: string | null
  completion_criteria?: FocusCompletionCriterion[]
  evidence?: FocusEvidence[]
  source?: "manual" | "ai" | "imported"
}

export interface FocusCopilotSuggestion {
  task_id: number
  objective: string
  next_action?: string | null
  completion_criteria: FocusCompletionCriterion[]
  evidence: FocusEvidence[]
  rationale: string
  risks: string[]
  provider: string
  model: string
}

export interface MyDayState {
  date: string
  timezone: string
  plan_id: number
  active_session?: ActiveFocus | null
  next_items: DailyCommitment[]
  completed_items: DailyCommitment[]
  blocked_items: WorkItem[]
  server_time: string
}

export interface QuickCapturePayload {
  title: string
  description?: string
  priority?: string
  due_date?: string
  local_date?: string
  position?: number
}
