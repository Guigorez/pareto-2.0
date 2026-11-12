"use client"

/* eslint-disable react-hooks/refs -- dnd-kit exposes reactive drag state and callback refs through hooks. */

import Link from "next/link"
import { useMemo, useState } from "react"
import {
  ArrowLeft,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Clock3,
  GripVertical,
  Play,
  Plus,
  RotateCcw,
  Target,
  Trash2,
} from "lucide-react"
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { toast } from "sonner"

import { BareButton, Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"

import type { WorkItem } from "./types"
import { PRIORITY_BADGE_VARIANT, PRIORITY_META, formatDueDate, isOverdue } from "./work-config"
import { TasksHeader } from "./tasks-header"
import { WorkItemEditor } from "./work-item-editor"
import {
  useAddMyDayItem,
  useCompleteFocus,
  useMyDay,
  useMyDayCandidates,
  useQuickCapture,
  useRemoveMyDayItem,
  useReorderMyDay,
  useStartFocus,
  useUpdateMyDayItemSchedule,
} from "./use-my-day"
import { localDateKey } from "./my-day-api"
import { useMyWorkTeams, useWorkItems, useWorkTags } from "./use-work-items"
import type { DailyCommitment } from "./my-day-types"

function shiftDate(value: string, days: number): string {
  const next = new Date(`${value}T12:00:00`)
  next.setDate(next.getDate() + days)
  return localDateKey(next)
}

function formatLongDate(value: string): string {
  return new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" })
    .format(new Date(`${value}T12:00:00`))
}

interface SortableCommitmentProps {
  commitment: DailyCommitment
  active: boolean
  onStart: (taskId: number) => void
  onComplete: (taskId: number) => void
  onRemove: (taskId: number) => void
  onOpen: (item: WorkItem) => void
  onSchedule?: (taskId: number, scheduledStartAt: string | null, scheduledEndAt: string | null) => void
  busy: boolean
}

function localDateTimeValue(value?: string): string {
  if (!value) return ""
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return ""
  const offset = parsed.getTimezoneOffset() * 60_000
  return new Date(parsed.getTime() - offset).toISOString().slice(0, 16)
}

function formatSchedule(value?: string): string | null {
  if (!value) return null
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return null
  return new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(parsed)
}

function SortableCommitment({ commitment, active, onStart, onComplete, onRemove, onOpen, onSchedule, busy }: SortableCommitmentProps) {
  const sortable = useSortable({ id: commitment.task_id })
  const { task } = commitment
  const priority = PRIORITY_META[task.priority]
  const overdue = isOverdue(task)
  const [showSchedule, setShowSchedule] = useState(false)
  const [scheduledStart, setScheduledStart] = useState(() => localDateTimeValue(commitment.scheduled_start_at))
  const [scheduledEnd, setScheduledEnd] = useState(() => localDateTimeValue(commitment.scheduled_end_at))
  const scheduleStartLabel = formatSchedule(commitment.scheduled_start_at)
  const scheduleEndLabel = formatSchedule(commitment.scheduled_end_at)

  return (
    <article
      ref={sortable.setNodeRef}
      style={{ transform: CSS.Transform.toString(sortable.transform), transition: sortable.transition }}
      className={cn(
        "group flex flex-col items-stretch gap-3 rounded-xl border bg-white dark:bg-[#131316] shadow-xs p-3 transition-all duration-150",
        active
          ? "border-primary/50 bg-primary/[0.03] ring-1 ring-primary/20"
          : "border-zinc-200/80 dark:border-zinc-800/80 hover:border-zinc-300 dark:hover:border-zinc-700",
        sortable.isDragging && "z-10 opacity-70 shadow-xl border-primary/50 scale-[1.02] rotate-[1deg]",
      )}
    >
      <div className="flex w-full min-w-0 items-center gap-3">
      <BareButton
        type="button"
        className="cursor-grab rounded p-0.5 text-muted-foreground/40 transition-colors hover:text-foreground active:cursor-grabbing shrink-0"
        aria-label={`Reordenar ${task.title}`}
        {...sortable.attributes}
        {...sortable.listeners}
      >
        <GripVertical className="size-4" />
      </BareButton>

      <BareButton
        type="button"
        onClick={() => onComplete(task.id)}
        disabled={busy}
        className={cn(
          "flex size-5 shrink-0 items-center justify-center rounded-full border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] transition-colors cursor-pointer hover:border-primary",
          active && "border-primary bg-primary/10 text-primary",
        )}
        aria-label={`Concluir ${task.title}`}
      >
        {active ? <span className="size-2 rounded-full bg-primary" /> : null}
      </BareButton>

      <BareButton type="button" onClick={() => onOpen(task)} className="min-w-0 flex-1 text-left cursor-pointer">
        <span className="block truncate text-xs font-semibold text-foreground group-hover:text-primary transition-colors">
          {task.title}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
          <Badge variant={PRIORITY_BADGE_VARIANT[task.priority]} size="xs" dot>{priority.label}</Badge>
          {task.due_date ? (
            <span className={cn("inline-flex items-center gap-1 font-mono tabular-nums", overdue && "font-semibold text-rose-600 dark:text-rose-400")}>
              <CalendarDays className="size-3" /> {overdue ? "Atrasada" : formatDueDate(task.due_date)}
            </span>
          ) : null}
          {scheduleStartLabel ? (
            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
              <CalendarClock className="size-3" /> {scheduleStartLabel}{scheduleEndLabel ? `–${scheduleEndLabel}` : ""}
            </span>
          ) : null}
        </span>
      </BareButton>

      <div className="flex shrink-0 items-center gap-1">
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          onClick={() => setShowSchedule((current) => !current)}
          disabled={busy}
          aria-label={showSchedule ? "Fechar agendamento" : `Agendar ${task.title}`}
          className="cursor-pointer text-muted-foreground hover:text-foreground"
        >
          <CalendarClock className="size-3.5" />
        </Button>
        <Button
          type="button"
          size="icon-xs"
          variant={active ? "secondary" : "ghost"}
          onClick={() => onStart(task.id)}
          disabled={busy}
          aria-label={active ? "Em foco" : `Iniciar ${task.title}`}
          className="cursor-pointer"
        >
          {active ? <Clock3 className="size-3.5 text-primary" /> : <Play className="size-3.5" />}
        </Button>
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          onClick={() => onRemove(task.id)}
          disabled={busy}
          aria-label={`Remover ${task.title} do Meu dia`}
          className="text-muted-foreground hover:text-destructive cursor-pointer"
        >
          <Trash2 className="size-3.5" />
        </Button>
      </div>
      </div>

      {showSchedule ? (
        <div className="grid gap-2 border-t border-border pt-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
          <label className="space-y-1 text-[10px] font-medium text-muted-foreground">
            Início
            <Input type="datetime-local" value={scheduledStart} onChange={(event) => setScheduledStart(event.target.value)} className="h-8 text-xs" />
          </label>
          <label className="space-y-1 text-[10px] font-medium text-muted-foreground">
            Fim
            <Input type="datetime-local" value={scheduledEnd} onChange={(event) => setScheduledEnd(event.target.value)} className="h-8 text-xs" />
          </label>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              if (!scheduledStart || !scheduledEnd || new Date(scheduledEnd) <= new Date(scheduledStart)) {
                toast.error("Informe um intervalo válido para o bloco.")
                return
              }
              onSchedule?.(commitment.task_id, new Date(scheduledStart).toISOString(), new Date(scheduledEnd).toISOString())
              setShowSchedule(false)
            }}
            disabled={busy}
            className="gap-1 text-xs"
          >
            <CheckCircle2 className="size-3.5" /> Salvar
          </Button>
          {commitment.scheduled_start_at ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                onSchedule?.(commitment.task_id, null, null)
                setShowSchedule(false)
              }}
              disabled={busy}
              className="text-xs text-muted-foreground hover:text-destructive"
            >
              Limpar
            </Button>
          ) : null}
          <Button type="button" size="sm" variant="ghost" onClick={() => setShowSchedule(false)} className="text-xs">Cancelar</Button>
        </div>
      ) : null}
    </article>
  )
}

export default function MyDayWorkspace() {
  const [date, setDate] = useState(localDateKey)
  const [captureTitle, setCaptureTitle] = useState("")
  const [captureDescription, setCaptureDescription] = useState("")
  const [editorItem, setEditorItem] = useState<WorkItem | null>(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const stateQuery = useMyDay(date)
  const candidatesQuery = useMyDayCandidates(date, Boolean(stateQuery.data))
  const workItemsQuery = useWorkItems()
  const teamsQuery = useMyWorkTeams()
  const workTagsQuery = useWorkTags()
  const addMutation = useAddMyDayItem(date)
  const reorderMutation = useReorderMyDay(date)
  const removeMutation = useRemoveMyDayItem(date)
  const scheduleMutation = useUpdateMyDayItemSchedule(date)
  const quickCaptureMutation = useQuickCapture(date)
  const startMutation = useStartFocus(date)
  const completeMutation = useCompleteFocus(date)

  const state = stateQuery.data
  const commitments = state?.next_items ?? []
  const activeTaskId = state?.active_session?.task_id
  const busy = addMutation.isPending || reorderMutation.isPending || removeMutation.isPending || startMutation.isPending || completeMutation.isPending || scheduleMutation.isPending
  const dateIsToday = date === localDateKey()

  const openEditor = (item: WorkItem) => {
    setEditorItem(item)
    setEditorOpen(true)
  }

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

  const handleRemove = (taskId: number) => {
    removeMutation.mutate(taskId, {
      onSuccess: () => toast.success("Removido do Meu dia. A demanda continua no Kanban."),
      onError: () => toast.error("Pause o foco antes de remover este compromisso."),
    })
  }

  const handleSchedule = (taskId: number, scheduledStartAt: string | null, scheduledEndAt: string | null) => {
    scheduleMutation.mutate({ taskId, scheduledStartAt, scheduledEndAt }, {
      onSuccess: () => toast.success("Bloco planejado atualizado no calendário."),
      onError: () => toast.error("Não foi possível salvar o bloco planejado."),
    })
  }

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = commitments.findIndex((item) => item.task_id === active.id)
    const newIndex = commitments.findIndex((item) => item.task_id === over.id)
    if (oldIndex < 0 || newIndex < 0) return
    const reordered = arrayMove(commitments, oldIndex, newIndex)
    reorderMutation.mutate(reordered.map((item) => item.task_id), {
      onError: () => toast.error("Não foi possível salvar a ordem do dia."),
    })
  }

  const handleAdd = (taskId: number) => {
    addMutation.mutate({ taskId, position: commitments.length }, {
      onSuccess: () => toast.success("Adicionado aos compromissos de hoje."),
      onError: () => toast.error("O Meu dia aceita no máximo três compromissos."),
    })
  }

  const handleQuickCapture = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const title = captureTitle.trim()
    if (!title) return
    quickCaptureMutation.mutate({ title, description: captureDescription.trim() || undefined, position: commitments.length }, {
      onSuccess: () => {
        setCaptureTitle("")
        setCaptureDescription("")
        toast.success("Capturado e adicionado ao Meu dia.")
      },
      onError: () => toast.error("Não foi possível capturar. Verifique se já existem três compromissos."),
    })
  }

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const item of workItemsQuery.data ?? []) counts[item.status] = (counts[item.status] ?? 0) + 1
    return counts
  }, [workItemsQuery.data])

  const completed = state?.completed_items ?? []
  const blocked = state?.blocked_items ?? []

  return (
    <div className="space-y-4 animate-in fade-in duration-500 md:space-y-6">
      {/* ── 1. Top Header Executivo & Submodule Navigation ── */}
      <TasksHeader
        activeTab="my-day"
        title="To Do / Meu Dia"
        description="Foque no que é essencial: proteja até 3 compromissos estratégicos hoje e acompanhe o tempo de execução."
        statusLabel="EXECUÇÃO PESSOAL"
        actions={
          <div className="flex w-full flex-wrap items-center justify-end gap-2 md:w-auto">
            <div className="flex h-8 min-w-0 flex-1 items-center gap-1 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] px-1.5 py-0.5 md:flex-none">
              <Button variant="ghost" size="icon-xs" onClick={() => setDate((value) => shiftDate(value, -1))} aria-label="Dia anterior" className="size-7">
                <ChevronLeft className="size-3.5" />
              </Button>
              <div className="min-w-0 flex-1 px-1 text-center md:min-w-36 md:flex-none leading-tight">
                <p className="text-xs font-semibold capitalize text-foreground leading-none">{dateIsToday ? "Hoje" : formatLongDate(date)}</p>
                <p className="font-mono text-[10px] tabular-nums text-muted-foreground leading-none mt-0.5">{date}</p>
              </div>
              <Button variant="ghost" size="icon-xs" onClick={() => setDate((value) => shiftDate(value, 1))} aria-label="Próximo dia" className="size-7">
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
            {!dateIsToday ? (
              <Button variant="outline" size="sm" onClick={() => setDate(localDateKey())} className="gap-1 text-xs cursor-pointer border-zinc-200/80 dark:border-zinc-800/80 h-8">
                <RotateCcw className="size-3" /> Hoje
              </Button>
            ) : null}
          </div>
        }
      />

      {/* ── 2. Error / Loading State ── */}
      {stateQuery.isError ? (
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/20 dark:text-rose-200">
          <span className="inline-flex items-center gap-2">
            <CircleAlert className="size-4" /> Não foi possível carregar seu plano do dia.
          </span>
          <Button variant="outline" size="sm" onClick={() => stateQuery.refetch()} className="h-8 text-xs">
            Tentar novamente
          </Button>
        </div>
      ) : null}

      {stateQuery.isLoading ? (
        <div className="flex min-h-[420px] items-center justify-center text-xs text-muted-foreground">
          <Spinner size="sm" variant="muted" className="mr-2" /> Carregando compromissos do dia...
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] md:gap-6">
          <div className="space-y-6">
            {/* Active Focus Session Banner */}
            {!state?.active_session ? <section className="card-surface-elevated rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs p-4 transition-colors md:p-5">
              <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
                <div className="flex items-start gap-3.5">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-900 text-muted-foreground">
                    <Target className="size-5" />
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-muted-foreground">Em foco agora</p>
                    <h2 className="mt-0.5 text-base font-semibold text-foreground tracking-tight">Nenhum foco ativo no momento</h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Selecione uma das prioridades protegidas abaixo para iniciar o Modo Foco em todo o Pareto.
                    </p>
                  </div>
                </div>
              </div>
            </section> : null}

            {/* Protected Commitments (Max 3) */}
            <section className="space-y-3">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold text-foreground">Compromissos do Dia</h2>
                <Badge variant="secondary" size="xs" className="tabular-nums">
                  {commitments.length} de 3
                </Badge>
              </div>
              {commitments.length > 0 ? (
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                  <SortableContext items={commitments.map((item) => item.task_id)} strategy={verticalListSortingStrategy}>
                    <div className="space-y-2.5">
                      {commitments.map((commitment) => (
                        <SortableCommitment
                          key={commitment.task_id}
                          commitment={commitment}
                          active={activeTaskId === commitment.task_id}
                          onStart={handleStart}
                          onComplete={handleComplete}
                          onRemove={handleRemove}
                          onOpen={openEditor}
                          onSchedule={handleSchedule}
                          busy={busy}
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>
              ) : (
                <div className="card-surface-elevated rounded-xl border border-dashed border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] px-5 py-12 text-center">
                  <Target className="mx-auto mb-3 size-7 text-muted-foreground/60" />
                  <p className="text-sm font-medium text-foreground">Seu dia está aberto.</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Adicione até três compromissos da fila lateral ou faça uma captura rápida.
                  </p>
                </div>
              )}
            </section>

            {/* Completed Tasks Today */}
            {completed.length > 0 ? (
              <section className="space-y-3">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold text-foreground">Concluídas Hoje</h2>
                  <Badge variant="secondary" size="xs" className="tabular-nums">
                    {completed.length}
                  </Badge>
                </div>
                <div className="space-y-2">
                  {completed.map((item) => (
                    <div
                      key={item.task_id}
                      className="card-surface-elevated flex min-h-14 items-center gap-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs px-3 py-3 md:px-4"
                    >
                      <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground line-through">
                        {item.task.title}
                      </span>
                      {item.task.due_date ? (
                        <span className="font-mono tabular-nums text-[10px] text-muted-foreground">
                          {formatDueDate(item.task.due_date)}
                        </span>
                      ) : null}
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {/* Blocked Items */}
            {blocked.length > 0 ? (
              <section className="space-y-3">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold text-foreground">Bloqueios e Impedimentos</h2>
                  <Badge variant="secondary" size="xs" className="tabular-nums">
                    {blocked.length}
                  </Badge>
                </div>
                <div className="space-y-2">
                  {blocked.slice(0, 4).map((item) => (
                    <BareButton
                      type="button"
                      key={item.id}
                      onClick={() => openEditor(item)}
                      className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs px-3 py-3 text-left transition-colors hover:border-rose-400 dark:hover:border-rose-800 cursor-pointer md:px-4"
                    >
                      <CircleAlert className="size-4 shrink-0 text-rose-600 dark:text-rose-400" />
                      <span className="min-w-0 flex-1 truncate text-xs font-semibold text-foreground">
                        {item.title}
                      </span>
                      <ArrowLeft className="size-3.5 rotate-180 text-muted-foreground" />
                    </BareButton>
                  ))}
                </div>
              </section>
            ) : null}
          </div>

          {/* Sidebar Panel: Quick Capture & Candidates */}
          <aside className="space-y-6">
            {/* Quick Capture */}
            <section className="card-surface-elevated rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs p-4">
              <div className="mb-3">
                <h2 className="text-xs font-semibold text-foreground">Tarefa Rápida</h2>
              </div>
              <form onSubmit={handleQuickCapture} className="space-y-3">
                <Input
                  value={captureTitle}
                  onChange={(event) => setCaptureTitle(event.target.value)}
                  placeholder="Ex.: Revisar orçamento de frete"
                  aria-label="Título da nova tarefa"
                  className="h-8 text-xs border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316]"
                />
                <Textarea
                  value={captureDescription}
                  onChange={(event) => setCaptureDescription(event.target.value)}
                  placeholder="Contexto opcional (links, requisitos)..."
                  className="min-h-20 resize-none text-xs border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] md:min-h-16"
                />
                <Button
                  type="submit"
                  size="sm"
                  className="w-full h-8 gap-1.5 text-xs font-medium cursor-pointer"
                  disabled={!captureTitle.trim() || quickCaptureMutation.isPending}
                >
                  <Plus className="size-3.5" />
                  {quickCaptureMutation.isPending ? "Capturando..." : "Captura Rápida"}
                </Button>
              </form>
            </section>

            {/* Candidates Pool */}
            <section className="card-surface-elevated rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold text-foreground">Tarefas Pendentes</h2>
                <Badge variant="secondary" size="xs" className="tabular-nums">
                  {candidatesQuery.data?.length ?? 0}
                </Badge>
              </div>
              {candidatesQuery.isLoading ? (
                <div className="flex items-center justify-center py-8 text-xs text-muted-foreground">
                  <Spinner size="sm" variant="muted" className="mr-2" /> Buscando demandas...
                </div>
              ) : candidatesQuery.data && candidatesQuery.data.length > 0 ? (
                <div className="space-y-2">
                  {candidatesQuery.data.slice(0, 8).map((item) => {
                    const priority = PRIORITY_META[item.priority]
                    const canAdd = commitments.length < 3
                    return (
                      <div
                        key={item.id}
                        className="flex items-center gap-2.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] p-2.5 transition-colors hover:border-zinc-300 dark:hover:border-zinc-700"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-foreground">{item.title}</p>
                          <p className="mt-1 flex items-center gap-2 text-[10px] text-muted-foreground">
                            <Badge variant={PRIORITY_BADGE_VARIANT[item.priority]} size="xs" dot>{priority.label}</Badge>
                            {item.due_date ? (
                              <span className="font-mono tabular-nums">{formatDueDate(item.due_date)}</span>
                            ) : null}
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="icon-xs"
                          variant="ghost"
                          onClick={() => handleAdd(item.id)}
                          disabled={!canAdd || addMutation.isPending}
                          aria-label={`Adicionar ${item.title}`}
                          className="size-7 cursor-pointer text-muted-foreground hover:text-foreground"
                        >
                          <Plus className="size-3.5" />
                        </Button>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  Nenhuma demanda pendente disponível para puxar.
                </div>
              )}

              {commitments.length >= 3 ? (
                <p className="mt-3 rounded-lg bg-muted/40 p-2.5 text-[11px] leading-relaxed text-muted-foreground border border-border">
                  Limite de 3 compromissos atingido. Conclua ou remova uma tarefa antes de adicionar outra.
                </p>
              ) : null}

              <Link
                href="/tarefas"
                className="mt-3.5 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                Ver todo o fluxo Kanban <ArrowLeft className="size-3 rotate-180" />
              </Link>
            </section>
          </aside>
        </div>
      )}

      {/* Editor Sheet */}
      <WorkItemEditor
        item={editorItem}
        initialStatus={editorItem?.status ?? "todo"}
        initialScope={editorItem?.visibility_scope ?? "personal"}
        teams={teamsQuery.data ?? []}
        tagDefinitions={workTagsQuery.data ?? []}
        statusCounts={statusCounts}
        open={editorOpen}
        onOpenChange={setEditorOpen}
      />
    </div>
  )
}
