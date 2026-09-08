export type WorkItemStatus =
  | "backlog"
  | "inbox"
  | "planned"
  | "todo"
  | "in_progress"
  | "waiting_third_party"
  | "review"
  | "done"
  | "blocked"
  | "canceled"

export type WorkItemPriority = "low" | "medium" | "high" | "urgent"
export type WorkItemScope = "general" | "team" | "personal"
export type WorkspaceView = "board" | "table" | "list"
export type WorkItemApprovalState = "not_required" | "pending" | "approved" | "changes_requested" | "reopened"

export interface WorkBoard {
  id: number
  name: string
  description?: string
  created_at: string
  updated_at: string
}

export interface WorkBoardCreate {
  name: string
  description?: string
}

export interface WorkTag {
  id: number
  title: string
  color: string
  created_at: string
  updated_at: string
}

export interface WorkItemAssignee {
  id: string
  name: string
  avatar?: string
  role?: "primary" | "collaborator" | "supervisor"
}

export interface TaskResponsibility {
  id: number
  name: string
  description?: string | null
  team_id?: number | null
  function_id?: number | null
}

export interface WorkItemSubtask {
  id: string
  title: string
  completed: boolean
}

export interface WorkItemChecklistItem {
  id?: number | null
  title: string
  position: number
  required: boolean
  completed: boolean
  completed_by?: string | null
  completed_at?: string | null
}

export interface WorkItemDependency {
  id?: number | null
  task_id: number
  depends_on_task_id: number
  dependency_type: string
  title?: string | null
  status?: WorkItemStatus | string | null
  is_satisfied: boolean
}

export interface WorkItem {
  id: number
  version: number
  title: string
  board_id?: number
  description?: string
  status: WorkItemStatus
  priority: WorkItemPriority
  approval_state: WorkItemApprovalState
  approval_requested_by?: string
  approval_requested_at?: string
  approval_decided_by?: string
  approval_decided_at?: string
  approval_reason?: string
  archived_at?: string | null
  archived_by?: string | null
  archive_reason?: string | null
  blocked_from_status?: string | null
  blocked_at?: string | null
  blocked_by?: string | null
  blocked_reason?: string | null
  start_date?: string
  due_date?: string
  completed_at?: string
  project?: string
  visibility_scope: WorkItemScope
  owner_id?: string
  team_id?: string
  responsibility_id?: number | null
  edit_lock_user_id?: string
  edit_lock_at?: string
  tags: string[]
  assignees: WorkItemAssignee[]
  subtasks: WorkItemSubtask[]
  requires_evidence?: boolean
  waiting_third_party_since?: string | null
  waiting_third_party_entity?: string | null
  evidence_text?: string | null
  evidence_url?: string | null
  evidence_protocol?: string | null
  evidence_registered_by?: string | null
  evidence_registered_at?: string | null
  created_at: string
  updated_at: string
}

export interface WorkItemCreate {
  title: string
  board_id?: number
  description?: string
  status: WorkItemStatus
  priority: WorkItemPriority
  start_date?: string
  due_date?: string
  project?: string
  visibility_scope: WorkItemScope
  owner_id?: string
  team_id?: string
  responsibility_id?: number | null
  tags?: string[]
  assignees?: WorkItemAssignee[]
  subtasks?: WorkItemSubtask[]
  requires_evidence?: boolean
  waiting_third_party_since?: string | null
  waiting_third_party_entity?: string | null
  evidence_text?: string | null
  evidence_url?: string | null
  evidence_protocol?: string | null
}

export type WorkItemUpdate = Partial<WorkItemCreate> & {
  expected_version?: number
}

export interface WorkItemContextAction {
  key: string
  label: string
  allowed: boolean
  reason?: string | null
}

export interface WorkItemContextApproval {
  state: WorkItemApprovalState | string
  request_id?: number | null
  requested_by?: string | null
  requested_at?: string | null
  submitted_task_version?: number | null
  latest_decision?: Record<string, unknown> | null
  decisions: Record<string, unknown>[]
}

export interface WorkItemContext {
  context_version: string
  generated_at: string
  task_version: number
  task: WorkItem
  focus_plan?: Record<string, unknown> | null
  next_action?: string | null
  subtasks: WorkItemSubtask[]
  assignees: WorkItemAssignee[]
  responsibility?: TaskResponsibility | null
  approval?: WorkItemContextApproval | null
  checklist: WorkItemChecklistItem[]
  dependencies: WorkItemDependency[]
  risks: { code: string; label: string; severity: "info" | "warning" | "critical" }[]
  missing_context: string[]
  next_actions: WorkItemContextAction[]
  allowed_actions: WorkItemContextAction[]
  recent_activity: WorkItemActivity[]
}

export interface WorkTeam {
  id: number
  name: string
  description?: string
  member_count: number
}

export interface TaskWorkload {
  user_id: string
  name: string
  avatar?: string
  active_tasks: number
  overdue_tasks: number
  due_soon_tasks: number
  workload_score: number
}

export interface TaskRedistributionSuggestion {
  task_id: number
  task_title: string
  team_id?: string
  reason: string
  candidates: TaskWorkload[]
  generated_at: string
}

export interface WorkItemActivity {
  id: number
  task_id: number
  actor_id: string
  event_type: string
  source_client: string
  reason?: string
  from_status?: string
  to_status?: string
  payload?: Record<string, unknown>
  created_at: string
}

export interface WorkItemActivityFeed extends WorkItemActivity {
  task_title: string
}

export interface WorkFilters {
  search: string
  scope: "all" | WorkItemScope
  priority: "all" | WorkItemPriority
  tag: "all" | string
  ownership: "all" | "mine"
  hideCompleted: boolean
}

export interface TaskResourceLinkCreate {
  resource_type: "financial_period" | "financial_posting" | "purchase_operation" | string
  resource_id?: string | null
  parameters?: Record<string, unknown>
  purpose?: string
}

export interface TaskResourceLinkResponse {
  id: number
  task_id: number
  company_id: number
  resource_type: string
  resource_id?: string | null
  parameters: Record<string, unknown>
  purpose: string
  created_by: string
  created_at: string
  updated_at: string
}

export interface ExecutionFinding {
  code: string
  severity: "info" | "warning" | "critical"
  status: "confirmed" | "suspect" | "insufficient_info"
  title: string
  message: string
  resource_type: string
  resource_id?: string | null
  deep_link?: string | null
  suggested_action?: string | null
}

export interface ExecutionProposal {
  id: string
  task_id: number
  finding_code: string
  action_type: "create_subtask" | "add_checklist_item" | string
  title: string
  description: string
  payload: Record<string, unknown>
  status: "pending" | "applied" | "dismissed"
}

export interface ApplyProposalRequest {
  proposal_id?: string
  parameters?: Record<string, unknown>
}

export interface ApplyProposalResponse {
  success: boolean
  proposal_id: string
  created_task_id?: number | null
  created_checklist_id?: number | null
  message: string
}

export interface OperationalFactSummary {
  resource_type: string
  queried_at: string
  fingerprint: string
  metrics: {
    period_start?: string
    period_end?: string
    date_basis?: string
    count?: number
    receivable_total?: number | string
    payable_total?: number | string
    pending_count?: number
    is_partial?: boolean
    container_count?: number
    container_type?: string
    approved_total_fob?: number | string
    approved_total_landed_cost?: number | string
    exchange_rate?: number | string
    [key: string]: unknown
  }
  summary_text: string
  access_granted: boolean
  error?: string | null
}

export interface ExecutionAction {
  code: string
  title: string
  is_executable: boolean
  blocked_reason?: string | null
  navigation_url?: string | null
  parameters?: Record<string, unknown> | null
}

export interface TaskEvidenceState {
  user_evidence: Record<string, unknown>
  system_observation: Record<string, unknown>
  review_status: Record<string, unknown>
}

export interface TaskExecutionContextResponse {
  context_version: string
  generated_at: string
  task_id: number
  task_version: number
  company_id: number
  objective: string
  resource_links: TaskResourceLinkResponse[]
  operational_facts: OperationalFactSummary[]
  findings: ExecutionFinding[]
  proposals: ExecutionProposal[]
  pending_summary: Record<string, number>
  next_action?: ExecutionAction | null
  checklist: WorkItemChecklistItem[]
  evidence_state: TaskEvidenceState
  is_stale: boolean
}

