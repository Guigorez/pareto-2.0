"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  Check,
  CircleAlert,
  Clock3,
  Focus,
  Loader2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  SquareCheckBig,
  Target,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

import { localDateKey } from "./my-day-api"
import { useCompleteFocus, useMyDay, usePauseFocus, useQuickCapture, useStartFocus } from "./use-my-day"
import { useTaskExecutionContext } from "./use-task-execution"
import { formatDueDate, isOverdue, PRIORITY_META } from "./work-config"

function formatElapsed(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60

  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
    : `${minutes}:${String(seconds).padStart(2, "0")}`
}

function formatWidgetDate(value: string): string {
  return new Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "numeric", month: "short" })
    .format(new Date(`${value}T12:00:00`))
    .replace(".", "")
}

function formatWidgetTime(value?: string): string | null {
  if (!value) return null
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return null
  return new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(parsed)
}

export default function WidgetWorkspace() {
  const date = localDateKey()
  const stateQuery = useMyDay(date, { refetchInterval: 15_000, refetchOnWindowFocus: true })
  const startMutation = useStartFocus(date)
  const pauseMutation = usePauseFocus(date)
  const completeMutation = useCompleteFocus(date)
  const quickCaptureMutation = useQuickCapture(date)
  const [captureTitle, setCaptureTitle] = useState("")
  const [clock, setClock] = useState(() => Date.now())

  const state = stateQuery.data
  const activeSession = state?.active_session ?? null
  const activeTaskId = activeSession?.task_id
  const commitments = state?.next_items ?? []
  const busy = startMutation.isPending || pauseMutation.isPending || completeMutation.isPending || quickCaptureMutation.isPending

  const {
    context: activeContext,
    runChecks: runActiveChecks,
    isRunningChecks: isRunningActiveChecks,
  } = useTaskExecutionContext(activeTaskId ?? null)

  useEffect(() => {
    if (!activeSession) return
    const timer = window.setInterval(() => setClock(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [activeSession])

  const activeElapsed = useMemo(
    () => activeSession
      ? activeSession.elapsed_seconds + Math.max(0, Math.floor((clock - stateQuery.dataUpdatedAt) / 1_000))
      : 0,
    [activeSession, clock, stateQuery.dataUpdatedAt],
  )

  const handleStart = (taskId: number) => {
    if (activeTaskId === taskId) return
    startMutation.mutate(taskId, {
      onError: () => toast.error("Não foi possível iniciar o foco."),
    })
  }

  const handleComplete = (taskId: number) => {
    completeMutation.mutate(taskId, {
      onSuccess: () => toast.success("Compromisso concluído."),
      onError: () => toast.error("Não foi possível concluir este compromisso."),
    })
  }

  const handleQuickCapture = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const title = captureTitle.trim()
    if (!title) return

    quickCaptureMutation.mutate({ title, priority: "medium" }, {
      onSuccess: () => {
        setCaptureTitle("")
        toast.success("Adicionado ao seu dia.")
      },
      onError: () => toast.error("Não foi possível adicionar a demanda."),
    })
  }

  if (stateQuery.isLoading) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#0b0d11] p-3 text-white">
        <div className="flex items-center gap-2 text-sm text-white/60"><Loader2 className="size-4 animate-spin" /> Carregando seu dia…</div>
      </main>
    )
  }

  if (stateQuery.isError) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#0b0d11] p-3 text-white">
        <section className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#14171d] p-5 text-center shadow-2xl">
          <CircleAlert className="mx-auto size-5 text-amber-400" />
          <h1 className="mt-3 text-sm font-semibold">Não foi possível carregar o widget</h1>
          <p className="mt-1 text-xs text-white/55">Confira sua conexão e tente novamente.</p>
          <Button className="mt-4" size="sm" onClick={() => stateQuery.refetch()}><RefreshCw className="size-3.5" /> Tentar novamente</Button>
        </section>
      </main>
    )
  }

  return (
    <main className="min-h-dvh bg-[#0b0d11] p-3 pb-[calc(1rem+env(safe-area-inset-bottom))] text-white sm:p-5">
      <section className="mx-auto w-full max-w-[420px] overflow-hidden rounded-[22px] border border-white/10 bg-[#14171d] shadow-[0_24px_70px_rgba(0,0,0,0.38)]">
        <header className="flex items-center justify-between border-b border-white/8 px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-blue-500/15 text-blue-300"><Target className="size-4" /></div>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45">Meu dia</p>
              <h1 className="truncate text-sm font-semibold">{formatWidgetDate(date)}</h1>
            </div>
          </div>
          <Link href="/tarefas/meu-dia" className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium text-white/55 transition-colors hover:bg-white/7 hover:text-white">
            Abrir <ArrowUpRight className="size-3.5" />
          </Link>
        </header>

        {activeSession ? (
          <div className="border-b border-white/8 bg-gradient-to-br from-blue-500/18 via-blue-500/5 to-transparent px-4 py-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-blue-200/70"><Focus className="size-3" /> Em foco agora</p>
                <p className="mt-1 truncate text-sm font-semibold text-white">{activeSession.task.title}</p>
              </div>
              <span className="shrink-0 font-mono text-lg font-semibold tabular-nums text-blue-200">{formatElapsed(activeElapsed)}</span>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <Button type="button" size="sm" variant="secondary" className="min-h-11 md:min-h-0 md:h-8 bg-white/10 text-white hover:bg-white/15" onClick={() => pauseMutation.mutate(undefined, { onError: () => toast.error("Não foi possível pausar o foco.") })} disabled={busy}>
                {pauseMutation.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Pause className="size-3.5" />} Pausar
              </Button>
              <Button type="button" size="sm" className="min-h-11 md:min-h-0 md:h-8 bg-blue-500 text-white hover:bg-blue-400" onClick={() => handleComplete(activeTaskId!)} disabled={busy}>
                {completeMutation.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />} Concluir
              </Button>
            </div>

            {activeContext?.next_action && (
              <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.04] p-3 text-xs">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-blue-300 flex items-center gap-1">
                    <Target className="size-3" /> Próximo Passo
                  </span>
                  {activeContext.is_stale ? (
                    <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold text-amber-300">
                      <AlertTriangle className="size-2.5" /> Defasado
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => runActiveChecks()}
                      disabled={isRunningActiveChecks}
                      title="Reavaliar verificações operacionais"
                      className="text-white/40 hover:text-white transition-colors p-0.5"
                    >
                      <RefreshCw className={cn("size-3", isRunningActiveChecks && "animate-spin text-blue-400")} />
                    </button>
                  )}
                </div>
                <p className="mt-1 font-medium text-white/90 text-[11px] leading-snug">
                  {activeContext.next_action.title}
                </p>
                {activeContext.next_action.navigation_url && (
                  <Link
                    href={activeContext.next_action.navigation_url}
                    className="mt-1.5 inline-flex items-center gap-1 text-[10px] text-blue-300 hover:text-blue-200"
                  >
                    <span>Tratar no módulo</span>
                    <ArrowRight className="size-2.5" />
                  </Link>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="border-b border-white/8 px-4 py-4">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45"><Clock3 className="size-3" /> Sem foco ativo</p>
            <p className="mt-1 text-sm font-medium text-white/75">Escolha uma demanda para começar.</p>
          </div>
        )}

        <div className="px-4 py-4">
          <div className="mb-2.5 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/40">Fila protegida</p>
              <p className="mt-0.5 text-xs text-white/60">{commitments.length} de 3 compromissos</p>
            </div>
            <Link href="/tarefas/meu-dia" className="text-[11px] font-medium text-blue-300 hover:text-blue-200">Gerenciar</Link>
          </div>

          <div className="space-y-2">
            {commitments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/12 px-3 py-5 text-center text-xs text-white/45">Nenhum compromisso planejado.</div>
            ) : commitments.slice(0, 3).map((commitment) => {
              const task = commitment.task
              const priority = PRIORITY_META[task.priority]
              const overdue = isOverdue(task)
              const isActive = task.id === activeTaskId

              return (
                <div key={commitment.id} className={cn("flex items-center gap-2.5 rounded-xl border px-2.5 py-2.5 transition-colors", isActive ? "border-blue-400/40 bg-blue-500/10" : "border-white/8 bg-white/[0.025] hover:border-white/15")}>
                  <button type="button" onClick={() => handleComplete(task.id)} disabled={busy} aria-label={`Concluir ${task.title}`} className={cn("flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border transition-colors md:min-h-0 md:min-w-0 md:size-5", isActive ? "border-blue-300/80" : "border-white/25 hover:border-blue-300")}>
                    {isActive ? <span className="size-1.5 rounded-full bg-blue-300" /> : null}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-white/90">{task.title}</p>
                    <div className="mt-1 flex items-center gap-2 text-[10px] text-white/45">
                      <span className={cn("rounded px-1.5 py-0.5 font-semibold", priority.className)}>{priority.label}</span>
                      <span className={cn("inline-flex items-center gap-1", overdue && "font-semibold text-rose-300")}><CalendarDays className="size-3" />{overdue ? "Atrasada" : formatDueDate(task.due_date)}</span>
                      {formatWidgetTime(commitment.scheduled_start_at) ? (
                        <span className="inline-flex items-center gap-1 text-violet-200/80"><CalendarClock className="size-3" />{formatWidgetTime(commitment.scheduled_start_at)}{formatWidgetTime(commitment.scheduled_end_at) ? `–${formatWidgetTime(commitment.scheduled_end_at)}` : ""}</span>
                      ) : null}
                    </div>
                  </div>
                  <Button type="button" size="icon-xs" variant="ghost" className="min-h-11 min-w-11 md:min-h-0 md:min-w-0 md:size-5 text-white/45 hover:bg-white/8 hover:text-white" onClick={() => handleStart(task.id)} disabled={busy || isActive} aria-label={isActive ? "Foco ativo" : `Iniciar ${task.title}`}>
                    {startMutation.isPending && startMutation.variables === task.id ? <Loader2 className="size-3 animate-spin" /> : isActive ? <Clock3 className="size-3" /> : <Play className="size-3" />}
                  </Button>
                </div>
              )
            })}
          </div>

          <form onSubmit={handleQuickCapture} className="mt-3 flex items-center gap-2">
            <Input value={captureTitle} onChange={(event) => setCaptureTitle(event.target.value)} placeholder="Capturar uma demanda…" className="h-9 border-white/10 bg-white/[0.04] text-xs text-white placeholder:text-white/35 focus-visible:border-blue-400/50 focus-visible:ring-blue-400/20" disabled={quickCaptureMutation.isPending} />
            <Button type="submit" size="icon" className="size-11 shrink-0 bg-blue-500 text-white hover:bg-blue-400" disabled={!captureTitle.trim() || quickCaptureMutation.isPending} aria-label="Adicionar demanda">
              {quickCaptureMutation.isPending ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
            </Button>
          </form>
        </div>

        <footer className="flex items-center justify-between border-t border-white/8 px-4 py-3 text-[10px] text-white/35">
          <span className="inline-flex items-center gap-1.5"><SquareCheckBig className="size-3.5" /> Compartilhado com o Kanban</span>
          <Link href="/tarefas" className="hover:text-white/70">Ver Kanban</Link>
        </footer>
      </section>
    </main>
  )
}
