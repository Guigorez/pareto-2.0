"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Clock3,
  ListChecks,
  Pause,
  ShieldCheck,
  Target,
} from "lucide-react"
import { toast } from "sonner"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { BareButton, Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"

import type { MyDayState } from "./my-day-types"
import { FocusPlanEditor } from "./focus-plan-editor"
import { useCompleteFocus, usePauseFocus, useUpdateFocusPlan } from "./use-my-day"

interface GlobalFocusBarProps {
  date: string
  state?: MyDayState
  dataUpdatedAt: number
}

function formatElapsed(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60

  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
    : `${minutes}:${String(seconds).padStart(2, "0")}`
}

function descriptionAsText(description?: string): string | undefined {
  if (!description) return undefined
  const text = description
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim()
  return text || undefined
}

function FocusElapsedClock({
  elapsedSeconds,
  dataUpdatedAt,
}: {
  elapsedSeconds: number
  dataUpdatedAt: number
}) {
  const [clock, setClock] = useState(() => Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 1_000)
    return () => window.clearInterval(timer)
  }, [])

  const elapsed = elapsedSeconds + Math.max(0, Math.floor((clock - dataUpdatedAt) / 1_000))

  return (
    <span className="mr-0.5 sm:mr-1 inline-flex min-w-[52px] items-center justify-end gap-1 sm:gap-1.5 font-mono text-xs sm:text-base font-semibold tabular-nums text-white sm:min-w-[72px]">
      <Clock3 className="size-3.5 text-white/45" />
      {formatElapsed(elapsed)}
    </span>
  )
}

export function GlobalFocusBar({ date, state, dataUpdatedAt }: GlobalFocusBarProps) {
  const activeSession = state?.active_session
  const [expanded, setExpanded] = useState(false)
  const pauseMutation = usePauseFocus(date)
  const completeMutation = useCompleteFocus(date)
  const planMutation = useUpdateFocusPlan(date)

  const task = activeSession?.task
  const focusPlan = activeSession?.focus_plan
  const subtasks = task?.subtasks ?? []
  const completedSubtasks = subtasks.reduce((total, subtask) => total + (subtask.completed ? 1 : 0), 0)
  const nextSubtask = subtasks.find((subtask) => !subtask.completed)
  const description = descriptionAsText(task?.description)
  const criteria = focusPlan?.completion_criteria ?? []
  const completedCriteria = criteria.reduce((total, item) => total + (item.completed ? 1 : 0), 0)
  const openRequiredCriteria = criteria.filter((item) => item.required && !item.completed)
  const nextAction = focusPlan?.next_action ?? nextSubtask?.title ?? description ?? "Defina o primeiro passo concreto para avançar esta entrega."
  const progressItems = criteria.length > 0 ? criteria.length : subtasks.length
  const completedProgressItems = criteria.length > 0 ? completedCriteria : completedSubtasks
  const progress = progressItems > 0 ? Math.round((completedProgressItems / progressItems) * 100) : 0
  const busy = pauseMutation.isPending || completeMutation.isPending || planMutation.isPending

  if (!activeSession || !task) return null

  const handlePause = () => {
    pauseMutation.mutate(undefined, {
      onSuccess: () => {
        setExpanded(false)
        toast.success("Foco pausado. A tarefa continua no seu dia.")
      },
      onError: () => toast.error("Não foi possível pausar o foco."),
    })
  }

  const handleComplete = () => {
    completeMutation.mutate(task.id, {
      onSuccess: () => {
        setExpanded(false)
        toast.success("Foco concluído e entrega atualizada.")
      },
      onError: () => toast.error("Não foi possível concluir esta entrega."),
    })
  }

  const toggleCriterion = (criterionId: string) => {
    if (!focusPlan || planMutation.isPending) return
    const nextCriteria = focusPlan.completion_criteria.map((criterion) =>
      criterion.id === criterionId ? { ...criterion, completed: !criterion.completed } : criterion,
    )
    planMutation.mutate({
      taskId: focusPlan.task_id,
      payload: { completion_criteria: nextCriteria, source: focusPlan.source },
    }, {
      onError: () => toast.error("Não foi possível atualizar este critério."),
    })
  }

  return (
    <section
      aria-label="Modo Foco ativo"
      className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] md:top-14 z-20 border-b border-indigo-500/25 bg-zinc-950 dark:bg-[#131316] text-white shadow-sm"
    >
      <div className="h-0.5 bg-white/10">
        <div
          className="h-full bg-indigo-500 transition-[width] duration-500"
          style={{ width: progressItems > 0 ? `${Math.max(progress, 3)}%` : "100%" }}
        />
      </div>

      <div className="flex min-h-14 items-center gap-2 sm:gap-3 px-3 py-2 sm:px-4 md:px-6">
        <div className="hidden size-8 shrink-0 items-center justify-center rounded-lg border border-indigo-400/30 bg-indigo-500/15 text-indigo-300 sm:flex">
          <Target className="size-4" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-semibold text-indigo-300">Foco ativo</span>
            {progressItems > 0 ? (
              <span className="text-[10px] font-medium font-mono tabular-nums text-white/50 truncate">
                {completedProgressItems}/{progressItems} {criteria.length > 0 ? "critérios" : "etapas"}
              </span>
            ) : null}
          </div>
          <p className="truncate text-xs font-semibold text-white sm:text-sm">{task.title}</p>
        </div>

        <div className="hidden min-w-0 flex-[1.2] border-l border-white/10 pl-4 lg:block">
          <p className="text-[10px] font-medium text-white/50">Próxima ação</p>
          <p className="mt-0.5 truncate text-xs text-white/75">{nextAction}</p>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <FocusElapsedClock
            key={activeSession.id}
            elapsedSeconds={activeSession.elapsed_seconds}
            dataUpdatedAt={dataUpdatedAt}
          />

          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setExpanded((current) => !current)}
            className="h-8 gap-1 border border-white/10 bg-white/5 px-2 text-[11px] text-white hover:bg-white/10 hover:text-white"
            aria-expanded={expanded}
          >
            <span className="hidden sm:inline">Caminho</span>
            {expanded ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </Button>

          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            onClick={handlePause}
            disabled={busy}
            className="size-9 sm:size-8 border border-white/10 bg-white/5 text-white hover:bg-white/10 hover:text-white"
            aria-label="Pausar foco"
          >
            {pauseMutation.isPending ? <Spinner size="xs" variant="current" /> : <Pause className="size-3.5" />}
          </Button>

          {openRequiredCriteria.length > 0 ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => {
                setExpanded(true)
                toast.error(`Verifique ${openRequiredCriteria.length} ${openRequiredCriteria.length === 1 ? "critério obrigatório" : "critérios obrigatórios"}.`)
              }}
              className="h-8 gap-1.5 bg-white px-2.5 text-[11px] text-zinc-950 hover:bg-zinc-200"
              title="Existem critérios obrigatórios pendentes"
            >
              <Check className="size-3.5" />
              <span className="hidden sm:inline">Concluir</span>
            </Button>
          ) : <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={busy}
                className="h-8 gap-1.5 bg-white px-2.5 text-[11px] text-zinc-950 hover:bg-zinc-200"
              >
                {completeMutation.isPending ? <Spinner size="xs" variant="current" /> : <Check className="size-3.5" />}
                <span className="hidden sm:inline">Concluir</span>
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent size="sm">
              <AlertDialogHeader>
                <AlertDialogTitle>Concluir esta entrega?</AlertDialogTitle>
                <AlertDialogDescription>
                  O foco será encerrado e “{task.title}” será movida para concluído.
                  {subtasks.length > completedSubtasks
                    ? ` Ainda existem ${subtasks.length - completedSubtasks} etapas abertas.`
                    : ""}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Continuar focando</AlertDialogCancel>
                <AlertDialogAction onClick={handleComplete}>Concluir entrega</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>}
        </div>
      </div>

      <div
        className={cn(
          "grid transition-[grid-template-rows] duration-200",
          expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="overflow-hidden">
          <div className="grid gap-3 border-t border-white/10 px-4 py-4 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)_auto] md:px-6">
            <div className="rounded-lg border border-white/10 bg-white/[0.04] p-3">
              <div className="flex items-center gap-2 text-[11px] font-semibold text-indigo-300">
                <ShieldCheck className="size-3.5" /> Resultado protegido
              </div>
              <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-white/70">
                {focusPlan?.objective ?? description ?? task.title}
              </p>
              {focusPlan?.evidence.length ? (
                <p className="mt-2 text-[10px] font-medium text-emerald-300">
                  {focusPlan.evidence.length} {focusPlan.evidence.length === 1 ? "evidência registrada" : "evidências registradas"}
                </p>
              ) : null}
            </div>

            <div className="rounded-lg border border-white/10 bg-white/[0.04] p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[11px] font-semibold text-indigo-300">
                  <ListChecks className="size-3.5" /> Caminho de conclusão
                </div>
                {progressItems > 0 ? <span className="font-mono tabular-nums text-[10px] text-white/50">{progress}%</span> : null}
              </div>

              {subtasks.length > 0 ? (
                <ol className="mt-2 grid gap-1.5 sm:grid-cols-2">
                  {subtasks.map((subtask) => (
                    <li key={subtask.id} className="flex min-w-0 items-center gap-2 text-xs text-white/70">
                      {subtask.completed ? (
                        <CheckCircle2 className="size-3.5 shrink-0 text-emerald-400" />
                      ) : (
                        <Circle className={cn("size-3.5 shrink-0", subtask.id === nextSubtask?.id ? "text-indigo-400" : "text-white/25")} />
                      )}
                      <span className={cn("truncate", subtask.completed && "text-white/35 line-through")}>{subtask.title}</span>
                    </li>
                  ))}
                </ol>
              ) : criteria.length === 0 ? (
                <p className="mt-2 text-xs text-white/55">
                  Esta tarefa ainda não possui etapas. A futura assistência de IA usará este espaço para propor um plano.
                </p>
              ) : null}

              {criteria.length > 0 ? (
                <div className={cn("grid gap-1.5 sm:grid-cols-2", subtasks.length > 0 && "mt-3 border-t border-white/10 pt-3")}>
                  {criteria.map((criterion) => (
                    <BareButton
                      key={criterion.id}
                      type="button"
                      onClick={() => toggleCriterion(criterion.id)}
                      disabled={planMutation.isPending}
                      className="flex min-w-0 items-center gap-2 rounded-md px-1 py-1 text-left text-xs text-white/70 transition-colors hover:bg-white/10 disabled:cursor-wait disabled:opacity-60"
                      aria-pressed={criterion.completed}
                      aria-label={`${criterion.completed ? "Desmarcar" : "Marcar"} critério: ${criterion.title}`}
                    >
                      {criterion.completed ? (
                        <CheckCircle2 className="size-3.5 shrink-0 text-emerald-400" />
                      ) : (
                        <Circle className={cn("size-3.5 shrink-0", criterion.required ? "text-amber-300" : "text-white/25")} />
                      )}
                      <span className={cn("truncate", criterion.completed && "text-white/35 line-through")}>{criterion.title}</span>
                    </BareButton>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              {focusPlan ? <FocusPlanEditor date={date} plan={focusPlan} /> : null}
              <Button asChild size="sm" variant="ghost" className="h-8 gap-1.5 border border-white/10 bg-white/5 text-[11px] text-white hover:bg-white/10 hover:text-white">
                <Link href="/tarefas/meu-dia">
                  Abrir Meu Dia <ChevronDown className="size-3.5 -rotate-90" />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
