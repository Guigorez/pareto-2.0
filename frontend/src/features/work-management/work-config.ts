import type { TaskResponsibility, WorkItem, WorkItemPriority, WorkItemScope, WorkItemStatus } from "./types"

export type BoardWorkItemStatus = Exclude<WorkItemStatus, "blocked" | "inbox" | "planned" | "canceled">

export interface WorkflowColumn {
  id: BoardWorkItemStatus
  label: string
  description: string
  dotClassName: string
  wipLimit?: number
}

export const WORKFLOW_COLUMNS: WorkflowColumn[] = [
  {
    id: "backlog",
    label: "Entrada",
    description: "Capturado, ainda não priorizado",
    dotClassName: "bg-zinc-500",
  },
  {
    id: "todo",
    label: "A fazer",
    description: "Priorizado e pronto para começar",
    dotClassName: "bg-blue-500",
  },
  {
    id: "in_progress",
    label: "Em andamento",
    description: "Trabalho ativo agora",
    dotClassName: "bg-amber-500",
    wipLimit: 5,
  },
  {
    id: "waiting_third_party",
    label: "Aguardando terceiro",
    description: "Aguardando resposta ou retorno externo",
    dotClassName: "bg-orange-500",
  },
  {
    id: "review",
    label: "Em revisão",
    description: "Aguardando validação ou aprovação",
    dotClassName: "bg-indigo-500",
    wipLimit: 4,
  },
  {
    id: "done",
    label: "Concluído",
    description: "Entregue e validado",
    dotClassName: "bg-emerald-500",
  },
]

export const PRIORITY_META: Record<
  WorkItemPriority,
  { label: string; className: string; dotClassName: string }
> = {
  urgent: {
    label: "Urgente",
    className: "border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] text-foreground",
    dotClassName: "bg-rose-500",
  },
  high: {
    label: "Alta",
    className: "border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] text-foreground",
    dotClassName: "bg-rose-500",
  },
  medium: {
    label: "Média",
    className: "border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] text-foreground",
    dotClassName: "bg-amber-500",
  },
  low: {
    label: "Baixa",
    className: "border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] text-foreground",
    dotClassName: "bg-zinc-500",
  },
}

export const PRIORITY_BADGE_VARIANT: Record<WorkItemPriority, "danger" | "warning" | "secondary"> = {
  urgent: "danger",
  high: "danger",
  medium: "warning",
  low: "secondary",
}

export const SCOPE_META: Record<WorkItemScope, { label: string; shortLabel: string }> = {
  general: { label: "Módulo geral", shortLabel: "Geral" },
  team: { label: "Módulo de equipe", shortLabel: "Equipe" },
  personal: { label: "Privado e individual", shortLabel: "Privado" },
}

export function boardStatus(status: WorkItemStatus): BoardWorkItemStatus {
  if (status === "blocked") return "in_progress"
  if (status === "inbox") return "backlog"
  if (status === "planned") return "todo"
  if (status === "canceled") return "backlog"
  return status
}

export function isOverdue(item: WorkItem, now = new Date()): boolean {
  if (!item.due_date || item.status === "done") return false
  const due = new Date(`${item.due_date}T23:59:59`)
  return due.getTime() < now.getTime()
}

export function responsibilityName(item: WorkItem, definitions: TaskResponsibility[]): string | null {
  if (item.responsibility_id == null) return null
  return definitions.find((definition) => definition.id === item.responsibility_id)?.name ?? null
}

export function formatDueDate(value?: string): string {
  if (!value) return "Sem prazo"
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short" })
    .format(new Date(`${value}T12:00:00`))
    .replace(" de ", " ")
}
