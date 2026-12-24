"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type Transition,
} from "framer-motion"
import {
  Check,
  CheckCircle2,
  ChevronDown,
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

/** Curva orgânica do GoalDial: acelera no início e desacelera com suavidade. */
const GOAL_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]
const GOAL_DIAL_MS = 520

const ENTER_SPRING: Transition = {
  type: "spring",
  stiffness: 300,
  damping: 28,
  mass: 0.85,
}

const TACTILE_SPRING: Transition = {
  type: "spring",
  stiffness: 480,
  damping: 26,
  mass: 0.6,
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

/**
 * Interpola um valor em cubic ease-out (520 ms), no mesmo ritmo do GoalDial.
 * Mudanças durante a animação partem do valor intermediário atual.
 */
function useGoalDialNumber(value: number, reduced: boolean): number {
  const safeTarget = Number.isFinite(value) ? value : 0
  const [display, setDisplay] = useState(safeTarget)
  const displayRef = useRef(safeTarget)
  const frameRef = useRef<number | null>(null)

  useEffect(() => {
    const target = safeTarget
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current)
      frameRef.current = null
    }

    const from = displayRef.current
    if (reduced || from === target) {
      displayRef.current = target
      return
    }

    const start = performance.now()
    const step = (now: number) => {
      const elapsed = Math.min(1, (now - start) / GOAL_DIAL_MS)
      if (elapsed >= 1) {
        displayRef.current = target
        setDisplay(target)
        frameRef.current = null
        return
      }
      const eased = 1 - Math.pow(1 - elapsed, 3)
      const next = from + (target - from) * eased
      displayRef.current = next
      setDisplay(next)
      frameRef.current = requestAnimationFrame(step)
    }

    frameRef.current = requestAnimationFrame(step)

    return () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current)
        frameRef.current = null
      }
    }
  }, [safeTarget, reduced])

  return reduced ? safeTarget : display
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
  const reduced = useReducedMotion() ?? false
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

  const animatedProgress = useGoalDialNumber(progress, reduced)
  const barPercent = progressItems > 0 ? Math.min(100, Math.max(animatedProgress, 3)) : 100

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
    if (!task) return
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
    <AnimatePresence>
      {activeSession && task ? (
        <motion.section
          key="global-focus-bar"
          aria-label="Modo Foco ativo"
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: -18, scale: 0.985 }}
          animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
          exit={
            reduced
              ? { opacity: 0 }
              : {
                  opacity: 0,
                  y: -14,
                  scale: 0.985,
                  transition: { duration: 0.22, ease: GOAL_EASE },
                }
          }
          transition={reduced ? { duration: 0 } : ENTER_SPRING}
          className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] md:top-14 z-20 border-b border-indigo-500/25 bg-zinc-950 dark:bg-[#131316] text-white shadow-sm origin-top"
        >
          <div className="relative h-0.5 bg-white/10">
            <div
              className="absolute inset-y-0 left-0 w-full origin-left overflow-hidden bg-gradient-to-r from-indigo-500 via-indigo-400 to-indigo-300"
              style={{ transform: `scaleX(${barPercent / 100})` }}
            >
              {!reduced ? (
                <motion.span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/35 to-transparent"
                  initial={{ x: "-120%" }}
                  animate={{ x: "220%" }}
                  transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut", repeatDelay: 1.2 }}
                />
              ) : null}
            </div>
            {!reduced ? (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${barPercent}%` }}
              >
                <motion.span
                  className="block size-2 rounded-full bg-indigo-300 shadow-[0_0_10px_2px_rgba(129,140,248,0.65)]"
                  animate={{ opacity: [0.45, 1, 0.45], scale: [0.85, 1.2, 0.85] }}
                  transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
                />
              </span>
            ) : null}
          </div>

          <div className="flex min-h-14 items-center gap-2 sm:gap-3 px-3 py-2 sm:px-4 md:px-6">
            <div className="relative hidden size-8 shrink-0 items-center justify-center rounded-lg border border-indigo-400/30 bg-indigo-500/15 text-indigo-300 sm:flex">
              {!reduced ? (
                <motion.span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-lg bg-indigo-500/35 blur-md"
                  animate={{ opacity: [0.25, 0.7, 0.25], scale: [0.9, 1.15, 0.9] }}
                  transition={{ duration: 3.6, repeat: Infinity, ease: "easeInOut" }}
                />
              ) : null}
              <Target className="relative size-4" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="relative flex size-1.5 shrink-0 items-center justify-center" aria-hidden="true">
                  {!reduced ? (
                    <motion.span
                      className="absolute inline-flex size-1.5 rounded-full bg-indigo-400/70"
                      animate={{ scale: [1, 2.4, 1], opacity: [0.7, 0, 0.7] }}
                      transition={{ duration: 2.4, repeat: Infinity, ease: "easeOut" }}
                    />
                  ) : null}
                  <span className="relative inline-flex size-1.5 rounded-full bg-indigo-300" />
                </span>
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

              <motion.div
                className="inline-flex"
                whileHover={reduced ? undefined : { scale: 1.04 }}
                whileTap={reduced ? undefined : { scale: 0.94 }}
                transition={TACTILE_SPRING}
              >
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setExpanded((current) => !current)}
                  className="h-8 gap-1 border border-white/10 bg-white/5 px-2 text-[11px] text-white hover:bg-white/10 hover:text-white active:scale-100"
                  aria-expanded={expanded}
                >
                  <span className="hidden sm:inline">Caminho</span>
                  <motion.span
                    className="inline-flex"
                    animate={{ rotate: expanded ? 180 : 0 }}
                    transition={reduced ? { duration: 0 } : TACTILE_SPRING}
                  >
                    <ChevronDown className="size-3.5" />
                  </motion.span>
                </Button>
              </motion.div>

              <motion.div
                className="inline-flex"
                whileHover={busy || reduced ? undefined : { scale: 1.05 }}
                whileTap={busy || reduced ? undefined : { scale: 0.92 }}
                transition={TACTILE_SPRING}
              >
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  onClick={handlePause}
                  disabled={busy}
                  className="size-9 sm:size-8 border border-white/10 bg-white/5 text-white hover:bg-white/10 hover:text-white active:scale-100"
                  aria-label="Pausar foco"
                >
                  {pauseMutation.isPending ? <Spinner size="xs" variant="current" /> : <Pause className="size-3.5" />}
                </Button>
              </motion.div>

              {openRequiredCriteria.length > 0 ? (
                <motion.div
                  className="inline-flex"
                  whileHover={busy || reduced ? undefined : { scale: 1.04 }}
                  whileTap={busy || reduced ? undefined : { scale: 0.95 }}
                  transition={TACTILE_SPRING}
                >
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => {
                      setExpanded(true)
                      toast.error(`Verifique ${openRequiredCriteria.length} ${openRequiredCriteria.length === 1 ? "critério obrigatório" : "critérios obrigatórios"}.`)
                    }}
                    className="h-8 gap-1.5 bg-white px-2.5 text-[11px] text-zinc-950 hover:bg-zinc-200 active:scale-100"
                    title="Existem critérios obrigatórios pendentes"
                  >
                    <Check className="size-3.5" />
                    <span className="hidden sm:inline">Concluir</span>
                  </Button>
                </motion.div>
              ) : (
                <motion.div
                  className="inline-flex"
                  whileHover={busy || reduced ? undefined : { scale: 1.04 }}
                  whileTap={busy || reduced ? undefined : { scale: 0.95 }}
                  transition={TACTILE_SPRING}
                >
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={busy}
                        className="h-8 gap-1.5 bg-white px-2.5 text-[11px] text-zinc-950 hover:bg-zinc-200 active:scale-100"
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
                  </AlertDialog>
                </motion.div>
              )}
            </div>
          </div>

          <div
            className={cn(
              "grid transition-[grid-template-rows] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
              expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
            )}
            inert={!expanded}
          >
            <div className="overflow-hidden">
              <div
                className={cn(
                  "transition-[opacity,transform] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                  expanded ? "translate-y-0 opacity-100" : "-translate-y-2 opacity-0",
                )}
              >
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
                      {progressItems > 0 ? (
                        <span className="font-mono tabular-nums text-[10px] text-white/50">
                          {Math.round(animatedProgress)}%
                        </span>
                      ) : null}
                    </div>

                    {subtasks.length > 0 ? (
                      <ol className="mt-2 grid gap-1.5 sm:grid-cols-2">
                        {subtasks.map((subtask) => (
                          <li key={subtask.id} className="flex min-w-0 items-center gap-2 text-xs text-white/70">
                            <motion.span
                              key={`${subtask.id}-${subtask.completed ? "done" : "open"}`}
                              className="inline-flex shrink-0"
                              initial={reduced ? false : { scale: 0.65, opacity: 0.5 }}
                              animate={{ scale: 1, opacity: 1 }}
                              transition={reduced ? { duration: 0 } : TACTILE_SPRING}
                            >
                              {subtask.completed ? (
                                <CheckCircle2 className="size-3.5 shrink-0 text-emerald-400" />
                              ) : (
                                <Circle className={cn("size-3.5 shrink-0", subtask.id === nextSubtask?.id ? "text-indigo-400" : "text-white/25")} />
                              )}
                            </motion.span>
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
                          <motion.div
                            key={criterion.id}
                            className="min-w-0"
                            whileTap={planMutation.isPending || reduced ? undefined : { scale: 0.975 }}
                            transition={TACTILE_SPRING}
                          >
                            <BareButton
                              type="button"
                              onClick={() => toggleCriterion(criterion.id)}
                              disabled={planMutation.isPending}
                              className="flex w-full min-w-0 items-center gap-2 rounded-md px-1 py-1 text-left text-xs text-white/70 transition-colors hover:bg-white/10 disabled:cursor-wait disabled:opacity-60"
                              aria-pressed={criterion.completed}
                              aria-label={`${criterion.completed ? "Desmarcar" : "Marcar"} critério: ${criterion.title}`}
                            >
                              <motion.span
                                key={`${criterion.id}-${criterion.completed ? "done" : "open"}`}
                                className="inline-flex shrink-0"
                                initial={reduced ? false : { scale: 0.65, opacity: 0.5 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={reduced ? { duration: 0 } : TACTILE_SPRING}
                              >
                                {criterion.completed ? (
                                  <CheckCircle2 className="size-3.5 shrink-0 text-emerald-400" />
                                ) : (
                                  <Circle className={cn("size-3.5 shrink-0", criterion.required ? "text-amber-300" : "text-white/25")} />
                                )}
                              </motion.span>
                              <span className={cn("truncate", criterion.completed && "text-white/35 line-through")}>{criterion.title}</span>
                            </BareButton>
                          </motion.div>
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
          </div>
        </motion.section>
      ) : null}
    </AnimatePresence>
  )
}
