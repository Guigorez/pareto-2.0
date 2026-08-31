"use client"

import { useMemo, useState } from "react"
import { CalendarClock, CheckCircle2, CircleAlert, Flag, History, Loader2, Pause, RefreshCw, ShieldAlert, Target, UserRound } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

import { useWorkActivityFeed } from "./use-work-items"
import type { WorkItemActivityFeed } from "./types"

type ActivityFilter = "all" | "focus" | "blocks" | "priority"

const FILTERS: Array<{ id: ActivityFilter; label: string }> = [
  { id: "all", label: "Tudo" },
  { id: "focus", label: "Foco" },
  { id: "blocks", label: "Bloqueios" },
  { id: "priority", label: "Prioridade" },
]

function activityIcon(eventType: string) {
  if (eventType === "task_blocked" || eventType === "focus_ended_blocked") return ShieldAlert
  if (eventType === "task_priority_changed") return Flag
  if (eventType === "daily_plan_schedule_updated") return CalendarClock
  if (eventType.startsWith("focus_")) return eventType === "focus_paused" ? Pause : Target
  if (eventType === "task_completed") return CheckCircle2
  if (eventType.includes("assignee") || eventType.includes("ownership")) return UserRound
  return History
}

function activityLabel(activity: WorkItemActivityFeed): string {
  if (activity.event_type === "task_status_changed") {
    return `Etapa: ${activity.from_status ?? "—"} → ${activity.to_status ?? "—"}`
  }
  const labels: Record<string, string> = {
    task_created: "Trabalho criado",
    task_priority_changed: "Prioridade alterada",
    task_ownership_changed: "Escopo ou propriedade alterados",
    task_assignees_changed: "Responsáveis alterados",
    task_blocked: "Bloqueio registrado",
    task_unblocked: "Bloqueio removido",
    task_completed: "Entrega concluída",
    focus_started: "Foco iniciado",
    focus_paused: "Foco pausado",
    focus_interrupted: "Foco interrompido por outra demanda",
    focus_ended_blocked: "Foco encerrado por bloqueio",
    focus_plan_updated: "Plano de execução atualizado",
    daily_plan_schedule_updated: "Bloco de execução agendado",
  }
  return labels[activity.event_type] ?? "Atividade registrada"
}

function belongsToFilter(activity: WorkItemActivityFeed, filter: ActivityFilter): boolean {
  if (filter === "all") return true
  if (filter === "focus") return activity.event_type.startsWith("focus_")
  if (filter === "blocks") return activity.event_type.includes("block")
  return activity.event_type === "task_priority_changed"
}

function activityDetail(activity: WorkItemActivityFeed): string | null {
  if (activity.reason) return activity.reason
  const elapsed = activity.payload?.elapsed_seconds
  if (typeof elapsed === "number") {
    const minutes = Math.floor(elapsed / 60)
    return `Tempo investido: ${minutes} min`
  }
  if (activity.event_type === "daily_plan_schedule_updated") {
    const start = activity.payload?.scheduled_start_at
    const end = activity.payload?.scheduled_end_at
    if (typeof start === "string" && typeof end === "string") {
      return `Janela: ${new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date(start))}–${new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date(end))}`
    }
    return "Janela removida do calendário"
  }
  return null
}

export function ActivityFeed() {
  const [filter, setFilter] = useState<ActivityFilter>("all")
  const feedQuery = useWorkActivityFeed()
  const activities = useMemo(
    () => (feedQuery.data ?? []).filter((activity) => belongsToFilter(activity, filter)),
    [feedQuery.data, filter],
  )

  return (
    <section className="rounded-xl border border-border bg-card p-4 shadow-2xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-foreground"><History className="size-3.5 text-primary" /> Histórico operacional</h2>
          <p className="mt-1 text-[11px] text-muted-foreground">Bloqueios, foco, mudanças de prioridade e decisões recentes nos trabalhos que você pode visualizar.</p>
        </div>
        <Button type="button" variant="ghost" size="icon-xs" onClick={() => feedQuery.refetch()} disabled={feedQuery.isFetching} aria-label="Atualizar histórico" className="size-10 md:size-7">
          <RefreshCw className={cn("size-3.5", feedQuery.isFetching && "animate-spin")} />
        </Button>
      </div>

      <div className="mt-3 flex flex-wrap gap-1 rounded-lg border border-border bg-muted/30 p-1">
        {FILTERS.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => setFilter(option.id)}
            className={cn("min-h-10 flex-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors md:min-h-7 md:flex-none", filter === option.id ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground hover:text-foreground")}
            aria-pressed={filter === option.id}
          >
            {option.label}
          </button>
        ))}
      </div>

      {feedQuery.isLoading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-xs text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Carregando histórico...</div>
      ) : feedQuery.isError ? (
        <div className="flex items-center justify-between gap-3 py-8 text-xs text-rose-700 dark:text-rose-300"><span className="inline-flex items-center gap-2"><CircleAlert className="size-4" /> Não foi possível carregar o histórico.</span><Button size="sm" variant="outline" onClick={() => feedQuery.refetch()}>Tentar novamente</Button></div>
      ) : activities.length === 0 ? (
        <p className="py-10 text-center text-xs text-muted-foreground">Nenhuma atividade encontrada neste filtro.</p>
      ) : (
        <div className="mt-4 space-y-3 border-l border-border pl-3 md:pl-4">
          {activities.map((activity) => {
            const Icon = activityIcon(activity.event_type)
            const detail = activityDetail(activity)
            return (
              <article key={activity.id} className="relative rounded-lg border border-border bg-background p-3 before:absolute before:-left-[21px] before:top-4 before:size-2 before:rounded-full before:border-2 before:border-card before:bg-primary">
                <div className="flex items-start gap-2.5">
                  <Icon className="mt-0.5 size-4 shrink-0 text-primary" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-foreground">{activityLabel(activity)}</p>
                    <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{activity.task_title}</p>
                    {detail ? <p className="mt-1 text-[11px] text-muted-foreground">{detail}</p> : null}
                    <time className="mt-1.5 block font-mono text-[10px] text-muted-foreground/70" dateTime={activity.created_at}>
                      {new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(activity.created_at))}
                    </time>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
