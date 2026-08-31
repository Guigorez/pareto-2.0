export type WorkItemStatus =
  | "backlog"
  | "todo"
  | "in_progress"
  | "review"
  | "done"
  | "blocked"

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

export interface WorkItem {
  id: number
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
}

export type WorkItemUpdate = Partial<WorkItemCreate>

export interface WorkTeam {
  id: number
  name: string
  description?: string
  member_count: number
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
