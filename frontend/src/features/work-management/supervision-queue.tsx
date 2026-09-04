"use client"

import { AlertCircle, CalendarClock, CheckCircle2, CircleAlert, UserRound } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

import type { TaskRedistributionSuggestion, WorkItem } from "./types"
import { formatDueDate, isOverdue } from "./work-config"

interface SupervisionQueueProps {
  items: WorkItem[]
  suggestions?: TaskRedistributionSuggestion[]
  onOpen: (item: WorkItem) => void
}

function reasonFor(item: WorkItem): { label: string; icon: typeof AlertCircle; className: string } {
  if (item.approval_state === "pending") {
    return { label: "Aguardando revisão", icon: CheckCircle2, className: "text-primary" }
  }
  if (item.status === "blocked") {
    return { label: "Bloqueada", icon: CircleAlert, className: "text-rose-600 dark:text-rose-400" }
  }
  if (item.assignees.length === 0) {
    return { label: "Sem responsável", icon: UserRound, className: "text-amber-600 dark:text-amber-400" }
  }
  return { label: "Atrasada", icon: CalendarClock, className: "text-rose-600 dark:text-rose-400" }
}

export function SupervisionQueue({ items, suggestions = [], onOpen }: SupervisionQueueProps) {
  if (items.length === 0) return null

  const suggestionsByTask = new Map(suggestions.map((suggestion) => [suggestion.task_id, suggestion]))

  const pending = items.filter((item) => item.approval_state === "pending").length
  const blocked = items.filter((item) => item.status === "blocked").length
  const unassigned = items.filter((item) => item.assignees.length === 0).length
  const overdue = items.filter((item) => isOverdue(item)).length

  return (
    <section className="overflow-hidden rounded-xl border border-primary/20 bg-primary/[0.025] shadow-2xs" aria-label="Fila de supervisão">
      <div className="flex flex-col gap-3 border-b border-primary/10 px-4 py-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Fila de supervisão</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">Ações que pedem atenção dentro dos seus times.</p>
        </div>
        <div className="flex flex-wrap gap-1.5 text-[11px]">
          {pending > 0 ? <span className="rounded-full border border-primary/20 bg-primary/10 px-2 py-1 font-medium text-primary">{pending} em revisão</span> : null}
          {blocked > 0 ? <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-1 font-medium text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">{blocked} bloqueada{blocked === 1 ? "" : "s"}</span> : null}
          {unassigned > 0 ? <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-1 font-medium text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">{unassigned} sem responsável</span> : null}
          {overdue > 0 ? <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-1 font-medium text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">{overdue} atrasada{overdue === 1 ? "" : "s"}</span> : null}
        </div>
      </div>
      <div className="divide-y divide-primary/10">
        {items.slice(0, 5).map((item) => {
          const reason = reasonFor(item)
          const Icon = reason.icon
          const suggestion = suggestionsByTask.get(item.id)
          const suggestedCandidates = suggestion?.candidates.slice(0, 2) ?? []
          return (
            <Button
              key={item.id}
              type="button"
              variant="ghost"
              onClick={() => onOpen(item)}
              className="flex h-auto w-full items-center justify-between gap-3 rounded-none px-4 py-3 text-left hover:bg-primary/[0.04]"
            >
              <span className="min-w-0">
                <span className="block truncate text-xs font-semibold text-foreground">{item.title}</span>
                <span className={cn("mt-1 inline-flex items-center gap-1.5 text-[11px] font-medium", reason.className)}>
                  <Icon className="size-3" /> {reason.label}
                  {item.due_date ? <span className="font-normal text-muted-foreground">· {formatDueDate(item.due_date)}</span> : null}
                </span>
                {suggestedCandidates.length > 0 ? (
                  <span className="mt-1 block truncate text-[11px] font-normal text-muted-foreground">
                    Sugestão de distribuição: {suggestedCandidates.map((candidate) => `${candidate.name} (${candidate.active_tasks})`).join(" · ")}
                  </span>
                ) : null}
              </span>
              <span className="shrink-0 text-[11px] font-medium text-muted-foreground">Abrir →</span>
            </Button>
          )
        })}
      </div>
      {items.length > 5 ? <p className="border-t border-primary/10 px-4 py-2 text-[11px] text-muted-foreground">Mostrando 5 de {items.length} itens. Use os filtros do Kanban para ver o restante.</p> : null}
    </section>
  )
}
