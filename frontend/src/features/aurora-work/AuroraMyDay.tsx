"use client"

import { PersonPhoto } from "./PersonPhoto"
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import { createPortal } from "react-dom"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowLeftRight,
  ArrowUpRight,
  Boxes,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleDashed,
  CircleDot,
  Clock3,
  Columns3,
  ExternalLink,
  Landmark,
  ListChecks,
  ListTodo,
  MapPin,
  Maximize2,
  Megaphone,
  Pencil,
  Play,
  Plus,
  Settings2,
  Ship,
  Square,
  Store,
  Sunrise,
  Timer,
  Truck,
  X,
  type LucideIcon,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"

import {
  AuroraWorkBanner,
  AuroraWorkBannerButton,
  type AuroraWorkBannerAvatar,
} from "./AuroraWorkBanner"
import {
  AuroraNewTaskDialog,
  type AuroraNewTaskDialogValues,
  type AuroraNewTaskInitialValues,
} from "./AuroraNewTaskDialog"
import { FocusDeskIllustration } from "./AuroraWorkVisuals"
import styles from "./AuroraMyDay.module.css"
import { formatMobileWeekRange } from "./AuroraMyDay.mobile"
import { formatFocusTime, startFocusSession, useAuroraFocusSession, useAuroraFocusTimer } from "./focus-session-store"
import type {
  AuroraCalendarEvent,
  AuroraCalendarEventKind,
  AuroraChecklistItem,
  AuroraEventInput,
  AuroraPerson,
  AuroraTask,
  AuroraTaskStatus,
} from "./types"
import {
  auroraDateKey,
  auroraFormatTime,
  auroraTimeKey,
  auroraTodayKey,
  useAuroraPeopleMap,
  useAuroraWorkspace,
} from "./use-aurora-work"

/* -------------------------------------------------------------------------- */
/*  Domain helpers                                                            */
/* -------------------------------------------------------------------------- */

type DayScope = "all" | "me"

type TaskAreaKey =
  | "sop"
  | "finance"
  | "imports"
  | "ops"
  | "sales"
  | "ads"
  | "admin"
  | "work"

interface TaskAreaMeta {
  label: string
  icon: LucideIcon
  color: string
}

const AREA_META: Record<TaskAreaKey, TaskAreaMeta> = {
  sop: { label: "S&OP", icon: Boxes, color: "#9282e4" },
  finance: { label: "Financeiro", icon: Landmark, color: "#3daf90" },
  imports: { label: "Importações", icon: Ship, color: "#528cce" },
  ops: { label: "Operações", icon: Truck, color: "#cd749b" },
  sales: { label: "Comercial", icon: Store, color: "#7753d9" },
  ads: { label: "Central de Ads", icon: Megaphone, color: "#ed8a67" },
  admin: { label: "Administração", icon: Settings2, color: "#7753d9" },
  work: { label: "Trabalho", icon: ListTodo, color: "#7753d9" },
}

const FOCUS_DURATIONS = [15, 25, 45, 50, 60] as const

const EVENT_KIND_OPTIONS: ReadonlyArray<{ value: AuroraCalendarEventKind; label: string }> = [
  { value: "team", label: "Equipe" },
  { value: "shipment", label: "Embarque" },
  { value: "campaign", label: "Campanha" },
  { value: "decision", label: "Decisão" },
]

type LegacyTask = AuroraTask & {
  checklist?: AuroraChecklistItem[] | null
  steps?: unknown
  checked?: unknown
}

function deriveTaskArea(
  task: AuroraTask,
  channelsById: Map<string, { slug: string; name: string; sector: string }>,
): TaskAreaKey {
  const channelId = task.channelId ?? task.origin.channelId ?? null
  const channel = channelId ? channelsById.get(channelId) : undefined
  const haystack = [
    task.origin.label,
    task.origin.kind,
    channel?.slug ?? "",
    channel?.name ?? "",
    channel?.sector ?? "",
  ]
    .join(" ")
    .toLowerCase()

  if (/s&op|\bsop\b|curva abc|planejamento/.test(haystack)) return "sop"
  if (/import|embarque|cont[eê]iner|container|desembara|comex|c[aâ]mbio/.test(haystack)) {
    return "imports"
  }
  if (/financ|fechamento|concilia|nota fiscal|\bnf\b|frete|contas a (pagar|receber)/.test(haystack)) {
    return "finance"
  }
  if (/\bads\b|marketing|campanha|roas|an[uú]ncio|m[ií]dia/.test(haystack)) return "ads"
  if (/opera[cç]|expedi|pedido|entrega|estoque|log[ií]st|romaneio|doca/.test(haystack)) {
    return "ops"
  }
  if (/comercial|venda|cliente|proposta|negocia/.test(haystack)) return "sales"
  if (/admin|geral|configura/.test(haystack)) return "admin"
  return "work"
}

function taskChecklist(task: AuroraTask): AuroraChecklistItem[] {
  const extended = task as LegacyTask
  if (Array.isArray(extended.checklist)) {
    return extended.checklist
      .filter(
        (item): item is AuroraChecklistItem =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as { text?: unknown }).text === "string",
      )
      .map((item, index) => ({
        id: typeof item.id === "string" && item.id ? item.id : `checklist-${index}`,
        text: item.text,
        done: Boolean(item.done),
        doneBy: item.doneBy ?? null,
      }))
  }
  if (Array.isArray(extended.steps)) {
    const checked = Array.isArray(extended.checked) ? extended.checked : []
    const booleanMode = checked.some((value) => typeof value === "boolean")
    return extended.steps.map((step, index) => ({
      id: `step-${index}`,
      text: String(step),
      done: booleanMode ? Boolean(checked[index]) : checked.includes(index),
      doneBy: null,
    }))
  }
  return []
}

function taskOriginHref(
  task: AuroraTask,
  channelSlugById: Map<string, string>,
): string | null {
  if (task.origin.href?.startsWith("/")) return task.origin.href
  const channelId = task.origin.channelId ?? task.channelId ?? null
  const slug = channelId ? channelSlugById.get(channelId) ?? null : null
  if (!slug) return null
  const messageId = task.origin.messageId ?? task.messageId ?? null
  const params = new URLSearchParams({ tab: "colaboracao", canal: slug })
  if (messageId) params.set("mensagem", messageId)
  return `/tarefas?${params.toString()}`
}

function eventDurationLabel(event: AuroraCalendarEvent): string {
  if (event.allDay) return "dia inteiro"
  const start = new Date(event.startAt).getTime()
  const end = new Date(event.endAt).getTime()
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return ""
  const minutes = Math.round((end - start) / 60_000)
  return minutes > 0 ? `${minutes} min` : ""
}

/* -------------------------------------------------------------------------- */
/*  Date helpers                                                              */
/* -------------------------------------------------------------------------- */

function parseDateKey(dateKey: string): Date {
  const [year, month, day] = dateKey.split("-").map(Number)
  if (!year || !month || !day) return new Date()
  return new Date(year, month - 1, day, 12, 0, 0, 0)
}

function addDays(value: Date, amount: number): Date {
  const next = new Date(value.getFullYear(), value.getMonth(), value.getDate(), 12, 0, 0, 0)
  next.setDate(next.getDate() + amount)
  return next
}

function startOfMondayWeek(value: Date): Date {
  const day = new Date(value.getFullYear(), value.getMonth(), value.getDate(), 12, 0, 0, 0)
  const offset = (day.getDay() + 6) % 7
  day.setDate(day.getDate() - offset)
  return day
}

function normalizeTaskDateKey(dueDate: string | null): string {
  if (!dueDate) return ""
  if (/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return dueDate
  return auroraDateKey(dueDate)
}

function capitalize(value: string): string {
  if (!value) return value
  return value.charAt(0).toUpperCase() + value.slice(1)
}

function formatDayCaption(dateKey: string): string {
  const formatted = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(parseDateKey(dateKey))
  return capitalize(formatted)
}

function eventDateTime(dateKey: string, time: string): string {
  return new Date(`${dateKey}T${time}:00`).toISOString()
}

/* -------------------------------------------------------------------------- */
/*  Composer state                                                            */
/* -------------------------------------------------------------------------- */

interface ComposerState {
  kind: "event"
  mode: "create" | "edit"
  eventId?: string
  title: string
  date: string
  startTime: string
  endTime: string
  allDay: boolean
  location: string
  description: string
  eventKind: AuroraCalendarEventKind
  ownerId: string
}

function FocusStepComposer({ onAdd }: { onAdd: (step: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  if (draft === null) {
    return (
      <button type="button" className={styles.footLink} onClick={() => setDraft("")}>
        <Plus size={14} aria-hidden="true" /> Adicionar etapa
      </button>
    )
  }
  return (
    <form
      className="my-2 flex flex-wrap items-center gap-2 text-sm"
      onSubmit={(event) => {
        event.preventDefault()
        if (!draft.trim()) return
        onAdd(draft.trim())
        setDraft(null)
      }}
    >
      <input
        autoFocus
        aria-label="Nova etapa"
        placeholder="Descreva a próxima etapa"
        className="min-w-0 flex-1 rounded-lg border bg-transparent px-3 py-2"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setDraft(null)
        }}
      />
      <button type="submit" disabled={!draft.trim()} className={styles.footLink}>Adicionar</button>
      <button type="button" onClick={() => setDraft(null)}>Cancelar</button>
    </form>
  )
}

function PersonAvatar({
  person,
  fallbackName,
}: {
  person?: AuroraPerson
  fallbackName?: string | null
}) {
  const title = person?.name || fallbackName || "Sem responsável"
  return (
    <span
      className={styles.assigneeAvatar}
      style={{ backgroundColor: person?.color || "#7753d9" }}
      title={title}
      aria-label={title}
      role="img"
    >
      <PersonPhoto src={person?.avatarUrl}>{person?.initials || "?"}</PersonPhoto>
    </span>
  )
}

function FocusDeskPicture({
  hasSession,
  running,
  hasSelectedTask,
  fallbackLabel,
  onClick,
}: {
  hasSession: boolean
  running: boolean
  hasSelectedTask: boolean
  fallbackLabel: string
  onClick: () => void
}) {
  const { formattedTime } = useAuroraFocusTimer()
  const timeLabel = hasSession ? formattedTime : fallbackLabel
  return (
    <button
      type="button"
      className={styles.deskPictureBtn}
      onClick={onClick}
      aria-label={
        hasSession
          ? `Abrir foco · ${formattedTime}`
          : hasSelectedTask
            ? `Iniciar foco · ${timeLabel}`
            : "Criar tarefa"
      }
      title={
        hasSession
          ? `Abrir foco · ${formattedTime}`
          : hasSelectedTask
            ? `Em foco · ${timeLabel}`
            : "Criar tarefa"
      }
    >
      <FocusDeskIllustration
        liveFocusTime
        fallbackTimeLabel={fallbackLabel}
        running={running}
      />
    </button>
  )
}

export function AuroraMyDay() {
  const router = useRouter()
  const {
    tasks,
    events,
    channels,
    people,
    viewer,
    actions,
    companySlug,
  } = useAuroraWorkspace()
  const peopleMap = useAuroraPeopleMap(people)
  const focus = useAuroraFocusSession()

  const [now, setNow] = useState(() => new Date())
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() => auroraTodayKey())
  const [scope, setScope] = useState<DayScope>("all")
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)
  const [taskDialogOpen, setTaskDialogOpen] = useState(false)
  const [editTaskId, setEditTaskId] = useState<string | null>(null)
  const [focusPickerOpen, setFocusPickerOpen] = useState(false)
  const [durationMinutes, setDurationMinutes] = useState<number>(25)
  const [durationOpen, setDurationOpen] = useState(false)
  const [dateOpen, setDateOpen] = useState(false)
  const [dateJumpValue, setDateJumpValue] = useState(selectedDateKey)
  const [datePopoverPos, setDatePopoverPos] = useState<{ top: number; left: number } | null>(
    null,
  )
  const [composer, setComposer] = useState<ComposerState | null>(null)
  const [hydratedDate, setHydratedDate] = useState(false)

  const dateWrapRef = useRef<HTMLDivElement>(null)
  const datePopoverRef = useRef<HTMLFormElement>(null)
  const durationWrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const todayKey = auroraDateKey(now)

  // Selected day persistence (hydration-safe, scoped to company + viewer).
  const selectedDateStorageKey =
    companySlug && viewer.id ? `aurora-my-day-date:${companySlug}:${viewer.id}` : ""

  useEffect(() => {
    if (!selectedDateStorageKey) return
    const timer = window.setTimeout(() => {
      try {
        const stored = window.localStorage.getItem(selectedDateStorageKey)
        if (
          stored &&
          /^\d{4}-\d{2}-\d{2}$/.test(stored) &&
          !Number.isNaN(new Date(`${stored}T12:00:00`).getTime())
        ) {
          setSelectedDateKey(stored)
        }
      } catch {
        // Ignore storage failures (private mode / quota).
      }
      setHydratedDate(true)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [selectedDateStorageKey])

  useEffect(() => {
    if (!hydratedDate || !selectedDateStorageKey) return
    try {
      window.localStorage.setItem(selectedDateStorageKey, selectedDateKey)
    } catch {
      // Ignore storage failures.
    }
  }, [hydratedDate, selectedDateKey, selectedDateStorageKey])

  useEffect(() => {
    if (!dateOpen) return
    function getPopoverPosition() {
      const rect = dateWrapRef.current?.getBoundingClientRect()
      if (!rect) return null
      const width = 252
      const estimatedHeight = 166
      const viewportWidth = window.innerWidth
      const viewportHeight = window.innerHeight
      return {
        left: Math.max(12, Math.min(rect.left, viewportWidth - width - 12)),
        top: Math.max(12, Math.min(rect.bottom + 6, viewportHeight - estimatedHeight - 12)),
      }
    }
    function updatePosition() {
      const next = getPopoverPosition()
      if (next) setDatePopoverPos(next)
    }
    function handlePointerDown(event: PointerEvent) {
      const target = event.target
      if (!(target instanceof Node)) return
      if (dateWrapRef.current?.contains(target)) return
      if (datePopoverRef.current?.contains(target)) return
      setDateOpen(false)
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setDateOpen(false)
    }
    window.addEventListener("resize", updatePosition)
    window.addEventListener("scroll", updatePosition, true)
    document.addEventListener("pointerdown", handlePointerDown)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      window.removeEventListener("resize", updatePosition)
      window.removeEventListener("scroll", updatePosition, true)
      document.removeEventListener("pointerdown", handlePointerDown)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [dateOpen])

  useEffect(() => {
    if (!durationOpen) return
    function handlePointerDown(event: PointerEvent) {
      const target = event.target
      if (
        target instanceof Node &&
        durationWrapRef.current &&
        !durationWrapRef.current.contains(target)
      ) {
        setDurationOpen(false)
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setDurationOpen(false)
    }
    document.addEventListener("pointerdown", handlePointerDown)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [durationOpen])

  useEffect(() => {
    if (!composer) return
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setComposer(null)
      }
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [composer])

  const channelsById = useMemo(
    () => new Map(channels.map((channel) => [channel.id, channel])),
    [channels],
  )
  const channelSlugById = useMemo(
    () => new Map(channels.map((channel) => [channel.id, channel.slug])),
    [channels],
  )

  const areaByTask = useMemo(() => {
    const map = new Map<string, TaskAreaKey>()
    for (const task of tasks) {
      map.set(task.id, deriveTaskArea(task, channelsById))
    }
    return map
  }, [channelsById, tasks])

  const peopleOptions = useMemo(() => {
    const list = people.length > 0 ? people : [viewer]
    return list.some((person) => person.id === viewer.id) ? list : [viewer, ...list]
  }, [people, viewer])

  const bannerAvatars = useMemo<AuroraWorkBannerAvatar[]>(() => {
    const source = (people.length > 0 ? people : [viewer]).slice(0, 3)
    return source.map((person) => ({
      name: person.name,
      initials: person.initials,
      src: person.avatarUrl,
      color: person.color,
    }))
  }, [people, viewer])

  const itemCountByDay = useMemo(() => {
    const map = new Map<string, number>()
    for (const task of tasks) {
      if (scope === "me" && task.assigneeId !== viewer.id) continue
      const key = normalizeTaskDateKey(task.dueDate)
      if (!key) continue
      map.set(key, (map.get(key) ?? 0) + 1)
    }
    for (const event of events) {
      if (scope === "me" && event.ownerId !== viewer.id) continue
      const key = auroraDateKey(event.startAt)
      if (!key) continue
      map.set(key, (map.get(key) ?? 0) + 1)
    }
    return map
  }, [events, scope, tasks, viewer.id])

  const weekDays = useMemo(() => {
    const start = startOfMondayWeek(parseDateKey(selectedDateKey))
    return Array.from({ length: 7 }, (_, index) => {
      const date = addDays(start, index)
      const key = auroraDateKey(date)
      return {
        key,
        dayNumber: String(date.getDate()).padStart(2, "0"),
        weekdayLabel: new Intl.DateTimeFormat("pt-BR", { weekday: "short" })
          .format(date)
          .replace(".", ""),
        isToday: key === todayKey,
        count: itemCountByDay.get(key) ?? 0,
      }
    })
  }, [itemCountByDay, selectedDateKey, todayKey])
  const weekRangeLabel = useMemo(() => formatMobileWeekRange(weekDays), [weekDays])

  const dayTasks = useMemo(() => {
    return tasks
      .filter((task) => {
        if (normalizeTaskDateKey(task.dueDate) !== selectedDateKey) return false
        if (scope === "me" && task.assigneeId !== viewer.id) return false
        return true
      })
      .toSorted((a, b) => (a.dueTime ?? "99:99").localeCompare(b.dueTime ?? "99:99"))
  }, [scope, selectedDateKey, tasks, viewer.id])

  const dayEvents = useMemo(() => {
    return events
      .filter((event) => {
        if (auroraDateKey(event.startAt) !== selectedDateKey) return false
        if (scope === "me" && event.ownerId !== viewer.id) return false
        return true
      })
  }, [events, scope, selectedDateKey, viewer.id])

  const agenda = useMemo(() => {
    const entries = [
      ...dayEvents.map((event) => ({
        event,
        time: event.allDay ? "" : auroraTimeKey(event.startAt) || "99:99",
      })),
      ...dayTasks.map((task) => ({ task, time: task.dueTime || "99:99" })),
    ]
    return entries.sort((a, b) => a.time.localeCompare(b.time, "pt-BR", { numeric: true }))
  }, [dayEvents, dayTasks])
  const itemCount = agenda.length
  const completedTasks = dayTasks.filter((task) => task.status === "done").length
  const progressPercent = dayTasks.length
    ? Math.round((completedTasks / dayTasks.length) * 100)
    : 0
  const pendingDayTasks = dayTasks.filter((task) => task.status !== "done")

  const sessionTask = focus.session
    ? tasks.find((task) => task.id === focus.session?.taskId) ?? null
    : null
  const selectedTask =
    sessionTask ??
    pendingDayTasks.find((task) => task.id === selectedTaskId) ??
    pendingDayTasks[0] ??
    null
  const selectedChecklist = selectedTask ? taskChecklist(selectedTask) : []
  const selectedOriginHref = selectedTask
    ? taskOriginHref(selectedTask, channelSlugById)
    : null
  const activeSessionOnSelected = Boolean(
    focus.session && selectedTask && focus.session.taskId === selectedTask.id,
  )

  const editTask = editTaskId
    ? tasks.find((task) => task.id === editTaskId) ?? null
    : null
  const editTaskInitialValues: AuroraNewTaskInitialValues | undefined = editTask
    ? {
        title: editTask.title,
        area: areaByTask.get(editTask.id) ?? "work",
        assigneeId: editTask.assigneeId ?? "",
        date: normalizeTaskDateKey(editTask.dueDate) || selectedDateKey,
        time: editTask.dueTime ?? "",
        description: editTask.description ?? "",
      }
    : undefined

  function applyDateJump(nextKey: string) {
    if (!nextKey || !/^\d{4}-\d{2}-\d{2}$/.test(nextKey)) return
    if (Number.isNaN(new Date(`${nextKey}T12:00:00`).getTime())) return
    setSelectedDateKey(nextKey)
    setDateJumpValue(nextKey)
    setDateOpen(false)
  }

  function shiftWeek(days: number) {
    const next = addDays(parseDateKey(selectedDateKey), days)
    setSelectedDateKey(auroraDateKey(next))
  }

  function openCreateTask() {
    setTaskDialogOpen(true)
  }

  function toggleNewTask() {
    setTaskDialogOpen((open) => !open)
  }

  function submitNewTask(values: AuroraNewTaskDialogValues) {
    const created = actions.createTask({
      title: values.title,
      description: values.description,
      status: "todo",
      priority: "medium",
      assigneeId: values.assigneeId || null,
      dueDate: values.date || null,
      dueTime: values.time || null,
      origin: { kind: "manual", label: AREA_META[values.area].label },
    })
    if (!created) return
    setTaskDialogOpen(false)
    setSelectedTaskId(created.id)
    if (values.date && values.date !== selectedDateKey) setSelectedDateKey(values.date)
    toast.success("Tarefa criada.")
  }

  function openEditTask(task: AuroraTask) {
    setFocusPickerOpen(false)
    setEditTaskId(task.id)
  }

  function submitEditTask(values: AuroraNewTaskDialogValues) {
    if (!editTask) return
    const patch: Partial<AuroraTask> = {
      title: values.title,
      description: values.description,
      assigneeId: values.assigneeId || null,
      dueDate: values.date || null,
      dueTime: values.time || null,
    }
    if ((areaByTask.get(editTask.id) ?? "work") !== values.area) {
      patch.origin = { kind: "manual", label: AREA_META[values.area].label }
    }
    actions.updateTask(editTask.id, patch)
    setEditTaskId(null)
    toast.success("Tarefa atualizada.")
  }

  function openEditEvent(event: AuroraCalendarEvent) {
    setComposer({
      kind: "event",
      mode: "edit",
      eventId: event.id,
      title: event.title,
      date: auroraDateKey(event.startAt) || selectedDateKey,
      startTime: auroraTimeKey(event.startAt) || "09:00",
      endTime: auroraTimeKey(event.endAt) || "10:00",
      allDay: event.allDay,
      location: event.location ?? "",
      description: event.description ?? "",
      eventKind: event.kind,
      ownerId: event.ownerId || viewer.id,
    })
  }

  function updateEventDraft(patch: Partial<ComposerState>) {
    setComposer((prev) => (prev ? { ...prev, ...patch } : prev))
  }

  function startFocusForTask(task: AuroraTask) {
    const areaKey = areaByTask.get(task.id) ?? "work"
    setSelectedTaskId(task.id)
    startFocusSession({
      taskId: task.id,
      title: task.title,
      areaLabel: AREA_META[areaKey].label,
      durationMinutes,
    })
  }

  function handleDeskPictureClick() {
    if (focus.session) {
      focus.reopenFullscreen()
      return
    }
    if (selectedTask) {
      startFocusForTask(selectedTask)
      return
    }
    openCreateTask()
  }

  function handlePrimaryFocus() {
    if (!selectedTask) return
    if (focus.session && focus.session.taskId === selectedTask.id) {
      focus.reopenFullscreen()
      return
    }
    startFocusForTask(selectedTask)
  }

  function selectForFocus(nextTask: AuroraTask) {
    if (nextTask.id === selectedTask?.id) return
    if (focus.session) {
      const canSwitch =
        typeof window === "undefined" ||
        window.confirm(`Encerrar a sessão atual e trocar para “${nextTask.title}”?`)
      if (!canSwitch) return
      focus.endFocus()
    }
    setSelectedTaskId(nextTask.id)
  }

  function toggleTaskDone(task: AuroraTask) {
    const nextStatus: AuroraTaskStatus = task.status === "done" ? "todo" : "done"
    actions.updateTask(task.id, { status: nextStatus })
    toast.success(nextStatus === "done" ? "Tarefa concluída." : "Tarefa reaberta.")
  }

  function toggleTaskChecklistItem(task: AuroraTask, item: AuroraChecklistItem) {
    const extended = task as LegacyTask
    const patch: Record<string, unknown> = {}

    if (Array.isArray(extended.checklist)) {
      patch.checklist = taskChecklist(task).map((entry) =>
        entry.id === item.id
          ? {
              ...entry,
              done: !entry.done,
              doneBy: !entry.done ? viewer.id : null,
            }
          : entry,
      )
    } else if (Array.isArray(extended.steps)) {
      const checked = Array.isArray(extended.checked) ? extended.checked : []
      const index = Number(item.id.replace(/^step-/, ""))
      if (!Number.isInteger(index) || index < 0) return
      if (checked.some((value) => typeof value === "boolean")) {
        const nextChecked = Array.from({ length: extended.steps.length }, (_, i) =>
          Boolean(checked[i]),
        )
        nextChecked[index] = !nextChecked[index]
        patch.checked = nextChecked
      } else {
        const selected = new Set(
          checked.filter((value): value is number => typeof value === "number"),
        )
        if (selected.has(index)) selected.delete(index)
        else selected.add(index)
        patch.checked = [...selected].sort((a, b) => a - b)
      }
    } else {
      return
    }

    actions.updateTask(task.id, patch as Partial<AuroraTask>)
  }

  function submitComposer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!composer) return

    const title = composer.title.trim()
    if (!title || !composer.date) return
    if (!composer.allDay && (!composer.startTime || !composer.endTime)) return
    if (!composer.allDay && composer.endTime <= composer.startTime) {
      toast.error("O horário final precisa ser depois do inicial.")
      return
    }

    const startAt = composer.allDay
      ? new Date(`${composer.date}T00:00:00`).toISOString()
      : eventDateTime(composer.date, composer.startTime)
    const endAt = composer.allDay
      ? new Date(`${composer.date}T23:59:59`).toISOString()
      : eventDateTime(composer.date, composer.endTime)

    const payload: AuroraEventInput = {
      title,
      kind: composer.eventKind,
      startAt,
      endAt,
      allDay: composer.allDay,
      location: composer.location.trim(),
      description: composer.description.trim(),
      ownerId: composer.ownerId || null,
    }

    if (composer.mode === "edit" && composer.eventId) {
      actions.updateEvent(composer.eventId, payload)
      toast.success("Compromisso atualizado.")
    } else {
      const created = actions.createEvent(payload)
      if (!created) return
      if (composer.date !== selectedDateKey) setSelectedDateKey(composer.date)
      toast.success("Compromisso adicionado à agenda.")
    }
    setComposer(null)
  }

  const composerTitle = composer
    ? composer.mode === "create"
      ? "Novo compromisso"
      : "Editar compromisso"
    : ""

  return (
    <div className={styles.page}>
      <AuroraWorkBanner
        scene="trabalho"
        layout="workspace"
        title="Meu dia"
        channel={{
          label: "geral",
          avatars: bannerAvatars,
          onClick: () => router.push("/tarefas?tab=colaboracao&canal=geral"),
          title: "Conversar em #geral",
        }}
        tools={
          <>
            <div className={styles.bannerDateWrapper} ref={dateWrapRef}>
              <AuroraWorkBannerButton
                active={dateOpen}
                onClick={() => {
                  if (!dateOpen) {
                    const rect = dateWrapRef.current?.getBoundingClientRect()
                    if (rect) {
                      const width = 252
                      const estimatedHeight = 166
                      setDatePopoverPos({
                        left: Math.max(
                          12,
                          Math.min(rect.left, window.innerWidth - width - 12),
                        ),
                        top: Math.max(
                          12,
                          Math.min(
                            rect.bottom + 6,
                            window.innerHeight - estimatedHeight - 12,
                          ),
                        ),
                      })
                    }
                    setDateJumpValue(selectedDateKey)
                  }
                  setDateOpen((prev) => !prev)
                }}
                aria-haspopup="dialog"
                aria-expanded={dateOpen}
                title="Ir para a data"
              >
                <CalendarDays className="size-3.5" aria-hidden="true" />
                <span className="hidden md:inline">{formatDayCaption(selectedDateKey)}</span>
                <span className="md:hidden">
                  {capitalize(parseDateKey(selectedDateKey).toLocaleDateString("pt-BR", {
                    weekday: "short", day: "numeric", month: "short",
                  }).replaceAll(".", "").replace(" de ", " "))}
                </span>
                <ChevronDown className="size-3.5 opacity-70" aria-hidden="true" />
              </AuroraWorkBannerButton>
            </div>

            {dateOpen && datePopoverPos && typeof document !== "undefined"
              ? createPortal(
                  <form
                    ref={datePopoverRef}
                    className={styles.datePopover}
                    role="dialog"
                    aria-label="Ir para a data"
                    style={{
                      position: "fixed",
                      top: datePopoverPos.top,
                      left: datePopoverPos.left,
                      zIndex: 80,
                    }}
                    onSubmit={(event) => {
                      event.preventDefault()
                      applyDateJump(dateJumpValue)
                    }}
                  >
                    <p className="text-[11px] font-medium text-muted-foreground">
                      Ir para a data
                    </p>
                    <Input
                      type="date"
                      value={dateJumpValue}
                      onChange={(event) => setDateJumpValue(event.target.value)}
                      className="h-8 text-xs"
                      aria-label="Escolher data"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        onClick={() => applyDateJump(todayKey)}
                      >
                        Hoje
                      </Button>
                      <Button
                        type="submit"
                        size="xs"
                        className="bg-[#6d4aff] text-white hover:bg-[#5e3be8] dark:bg-[#b095ff] dark:text-[#22163f] dark:hover:bg-[#a386ff]"
                      >
                        Mostrar
                      </Button>
                    </div>
                  </form>,
                  document.body,
                )
              : null}

            <AuroraWorkBannerButton
              active={taskDialogOpen}
              onClick={toggleNewTask}
              aria-expanded={taskDialogOpen}
              aria-haspopup="dialog"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              <span>Nova tarefa</span>
            </AuroraWorkBannerButton>

            {selectedDateKey !== todayKey ? (
              <AuroraWorkBannerButton onClick={() => setSelectedDateKey(todayKey)}>
                Hoje
              </AuroraWorkBannerButton>
            ) : null}
          </>
        }
      />

      <div className={styles.body}>
        {composer ? (
          <section className={styles.newTaskCard} aria-label={composerTitle}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[13px] font-semibold tracking-tight text-foreground">
                {composerTitle}
              </h2>
              <button
                type="button"
                onClick={() => setComposer(null)}
                className="inline-flex size-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-black/5 hover:text-foreground dark:hover:bg-white/10"
                aria-label="Fechar formulário"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={submitComposer} className="mt-3 grid gap-3">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="grid gap-1 text-[11px] font-medium text-muted-foreground sm:col-span-2 lg:col-span-4">
                  Título
                  <Input
                    value={composer.title}
                    onChange={(event) => updateEventDraft({ title: event.target.value })}
                    placeholder="Nome do compromisso"
                    maxLength={115}
                    required
                    autoFocus
                    className="h-9 text-xs"
                    aria-label="Título do compromisso"
                  />
                </label>
                <label className="grid gap-1 text-[11px] font-medium text-muted-foreground">
                  Data
                  <Input
                    type="date"
                    value={composer.date}
                    onChange={(event) => updateEventDraft({ date: event.target.value })}
                    required
                    className="h-9 text-xs"
                    aria-label="Data do compromisso"
                  />
                </label>
                <label className="grid gap-1 text-[11px] font-medium text-muted-foreground">
                  Tipo
                  <NativeSelect
                    value={composer.eventKind}
                    onChange={(event) =>
                      updateEventDraft({
                        eventKind: event.target.value as AuroraCalendarEventKind,
                      })
                    }
                    className="h-9 text-xs"
                    aria-label="Tipo do compromisso"
                  >
                    {EVENT_KIND_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </NativeSelect>
                </label>
                <label className="grid gap-1 text-[11px] font-medium text-muted-foreground">
                  Início
                  <Input
                    type="time"
                    value={composer.startTime}
                    onChange={(event) =>
                      updateEventDraft({ startTime: event.target.value })
                    }
                    disabled={composer.allDay}
                    className="h-9 text-xs"
                    aria-label="Horário de início"
                  />
                </label>
                <label className="grid gap-1 text-[11px] font-medium text-muted-foreground">
                  Fim
                  <Input
                    type="time"
                    value={composer.endTime}
                    onChange={(event) => updateEventDraft({ endTime: event.target.value })}
                    disabled={composer.allDay}
                    className="h-9 text-xs"
                    aria-label="Horário de término"
                  />
                </label>
                <label className="grid gap-1 text-[11px] font-medium text-muted-foreground">
                  Responsável
                  <NativeSelect
                    value={composer.ownerId}
                    onChange={(event) => updateEventDraft({ ownerId: event.target.value })}
                    className="h-9 text-xs"
                    aria-label="Responsável pelo compromisso"
                  >
                    {peopleOptions.map((person) => (
                      <option key={person.id} value={person.id}>
                        {person.name}
                      </option>
                    ))}
                  </NativeSelect>
                </label>
                <label className="grid gap-1 text-[11px] font-medium text-muted-foreground">
                  Local
                  <Input
                    value={composer.location}
                    onChange={(event) => updateEventDraft({ location: event.target.value })}
                    placeholder="Sala, vídeo, porto…"
                    className="h-9 text-xs"
                    aria-label="Local do compromisso"
                  />
                </label>
                <label className="flex items-center gap-2 self-end pb-2 text-[11.5px] font-medium text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={composer.allDay}
                    onChange={(event) =>
                      updateEventDraft({ allDay: event.target.checked })
                    }
                    className="size-3.5 accent-[#6d4aff]"
                  />
                  Dia inteiro
                </label>
                <label className="grid gap-1 text-[11px] font-medium text-muted-foreground sm:col-span-2 lg:col-span-4">
                  Descrição · opcional
                  <Textarea
                    value={composer.description}
                    onChange={(event) =>
                      updateEventDraft({ description: event.target.value })
                    }
                    placeholder="Pauta ou observações do compromisso"
                    rows={2}
                    maxLength={1600}
                    className="min-h-[60px] resize-y text-xs"
                    aria-label="Descrição do compromisso"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setComposer(null)}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  className="bg-[#6d4aff] text-white hover:bg-[#5e3be8] dark:bg-[#b095ff] dark:text-[#22163f] dark:hover:bg-[#a386ff]"
                >
                  {composer.mode === "edit" ? "Salvar" : "Adicionar"}
                </Button>
              </div>
            </form>
          </section>
        ) : null}

        <nav className={styles.weekNav} aria-label="Navegação entre semanas">
          <button
            type="button"
            className={styles.weekNavBtn}
            onClick={() => shiftWeek(-7)}
            aria-label="Semana anterior"
          >
            <ChevronLeft className="size-[18px]" aria-hidden="true" />
          </button>
          <span className={styles.weekNavLabel}>{weekRangeLabel}</span>
          <button
            type="button"
            className={styles.weekNavBtn}
            onClick={() => shiftWeek(7)}
            aria-label="Próxima semana"
          >
            <ChevronRight className="size-[18px]" aria-hidden="true" />
          </button>
        </nav>

        <div className={styles.dayRibbon} role="group" aria-label="Dias da semana">
          <button
            type="button"
            className={styles.ribbonArrow}
            onClick={() => shiftWeek(-7)}
            aria-label="Semana anterior"
            title="Semana anterior"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>

          {weekDays.map((day) => {
            const active = day.key === selectedDateKey
            return (
              <button
                key={day.key}
                type="button"
                className={cn(styles.ribbonSlot, active && styles.ribbonSlotActive)}
                onClick={() => setSelectedDateKey(day.key)}
                aria-pressed={active}
                title={`${formatDayCaption(day.key)}${day.count ? ` · ${day.count} na agenda` : ""}`}
              >
                <span>{day.weekdayLabel}</span>
                <span className={styles.ribbonDayNum}>{day.dayNumber}</span>
                {day.count > 0 && !active ? (
                  <span className={styles.ribbonDot} aria-hidden="true" />
                ) : null}
              </button>
            )
          })}

          <button
            type="button"
            className={styles.ribbonArrow}
            onClick={() => shiftWeek(7)}
            aria-label="Próxima semana"
            title="Próxima semana"
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className={styles.dailyGrid}>
          <section className={styles.scheduleMain} aria-labelledby="my-day-schedule-heading">
            <div className={styles.sectionHead}>
              <div className={styles.sectionTitleGroup}>
                <h2 id="my-day-schedule-heading" className={styles.sectionTitle}>
                  Compromissos
                </h2>
                <span className={styles.countBadge} aria-label={`${itemCount} itens`}>
                  {itemCount}
                </span>
              </div>
              <div
                className={styles.segmented}
                role="group"
                aria-label="Escopo dos compromissos"
              >
                <button
                  type="button"
                  className={cn(styles.segmentedBtn, scope === "all" && styles.segmentedBtnActive)}
                  onClick={() => setScope("all")}
                  aria-pressed={scope === "all"}
                >
                  Equipe
                </button>
                <button
                  type="button"
                  className={cn(styles.segmentedBtn, scope === "me" && styles.segmentedBtnActive)}
                  onClick={() => setScope("me")}
                  aria-pressed={scope === "me"}
                >
                  Para mim
                </button>
              </div>
            </div>

            {dayTasks.length > 0 ? (
              <div className={styles.dailyProgress}>
                <div
                  className={styles.progressTrack}
                  role="progressbar"
                  aria-label="Progresso do dia"
                  aria-valuemin={0}
                  aria-valuemax={dayTasks.length}
                  aria-valuenow={completedTasks}
                >
                  <div
                    className={styles.progressFill}
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <span>
                  {completedTasks} de {dayTasks.length} concluídas
                </span>
              </div>
            ) : null}

            {itemCount === 0 ? (
              <div key={`empty-${selectedDateKey}`} className={styles.workFree}>
                <Sunrise
                  className="size-8"
                  style={{ color: "var(--aurora-purple, #7753d9)" }}
                  aria-hidden="true"
                />
                <span className={styles.workFreeTitle}>Dia livre</span>
                <span>Nenhum compromisso para esta data.</span>
                <button
                  type="button"
                  onClick={openCreateTask}
                  className={styles.plainButton}
                >
                  Planejar tarefa
                </button>
              </div>
            ) : (
              <div key={selectedDateKey} className={styles.dayRail}>
                {agenda.map((entry) => {
                  if ("event" in entry) {
                    const { event } = entry
                    const owner = event.ownerId ? peopleMap.get(event.ownerId) : undefined
                    const duration = eventDurationLabel(event)
                    return (
                      <div key={`event-${event.id}`} className={styles.dayRow}>
                        <time className={styles.rowTime}>
                          {event.allDay ? "Dia" : auroraFormatTime(event.startAt)}
                        </time>
                        <button
                          type="button"
                          className={cn(styles.checkBtn, styles.checkBtnMeeting)}
                          onClick={() => openEditEvent(event)}
                          aria-label={`Editar compromisso ${event.title}`}
                          title="Ver compromisso"
                        >
                          <CalendarDays className="size-[17px]" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className={styles.taskBodyBtn}
                          onClick={() => openEditEvent(event)}
                          aria-label={`Abrir compromisso ${event.title}`}
                        >
                          <span className={styles.taskTitle}>{event.title}</span>
                          <span className={styles.taskMeta}>
                            <span className={styles.metaChip}>
                              <CalendarDays
                                className="size-3.5 shrink-0"
                                style={{ color: "#e68a5c" }}
                                aria-hidden="true"
                              />
                              Compromisso{duration ? ` · ${duration}` : ""}
                            </span>
                            {event.location ? (
                              <span className={styles.metaChip}>
                                <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                                {event.location}
                              </span>
                            ) : null}
                          </span>
                        </button>
                        <PersonAvatar person={owner} fallbackName={event.ownerId ? undefined : "Sem responsável"} />
                        <button
                          type="button"
                          className={styles.rowActionBtn}
                          onClick={() => openEditEvent(event)}
                          aria-label={`Editar compromisso ${event.title}`}
                          title="Editar compromisso"
                        >
                          <Pencil className="size-[15px]" aria-hidden="true" />
                        </button>
                      </div>
                    )
                  }

                  const { task } = entry
                  const done = task.status === "done"
                  const isSelected = selectedTask?.id === task.id
                  const areaKey = areaByTask.get(task.id) ?? "work"
                  const areaMeta = AREA_META[areaKey]
                  const AreaIcon = areaMeta.icon
                  const assignee = task.assigneeId ? peopleMap.get(task.assigneeId) : undefined
                  const checklist = taskChecklist(task)
                  const checklistDone = checklist.filter((item) => item.done).length

                  return (
                    <div
                      key={`task-${task.id}`}
                      className={cn(
                        styles.dayRow,
                        done && styles.dayRowFinished,
                        isSelected && styles.dayRowPicked,
                      )}
                    >
                      <time className={styles.rowTime}>{task.dueTime || "Livre"}</time>
                      <button
                        type="button"
                        className={cn(styles.checkBtn, done && styles.checkBtnDone)}
                        onClick={() => toggleTaskDone(task)}
                        aria-label={done ? `Reabrir tarefa ${task.title}` : `Concluir tarefa ${task.title}`}
                        title={done ? "Reabrir tarefa" : "Concluir tarefa"}
                      >
                        {done ? (
                          <CircleCheck className="size-[18px]" aria-hidden="true" />
                        ) : task.status === "doing" ? (
                          <CircleDot className="size-[18px]" aria-hidden="true" />
                        ) : (
                          <CircleDashed className="size-[18px]" aria-hidden="true" />
                        )}
                      </button>
                      <button
                        type="button"
                        className={styles.taskBodyBtn}
                        onClick={() => openEditTask(task)}
                        aria-label={`Abrir tarefa ${task.title}`}
                      >
                        <span className={styles.taskTitle}>{task.title}</span>
                        <span className={styles.taskMeta}>
                          <span className={styles.metaChip}>
                            <AreaIcon
                              className="size-3.5 shrink-0"
                              style={{ color: areaMeta.color }}
                              aria-hidden="true"
                            />
                            {areaMeta.label}
                          </span>
                          {checklist.length > 0 ? (
                            <span className={styles.metaChip}>
                              <ListChecks className="size-3.5 shrink-0" aria-hidden="true" />
                              {checklistDone}/{checklist.length}
                            </span>
                          ) : null}
                        </span>
                      </button>
                      <PersonAvatar
                        person={assignee}
                        fallbackName={task.assigneeName ?? (task.assigneeId ? undefined : "Sem responsável")}
                      />
                      <button
                        type="button"
                        className={cn(
                          styles.rowActionBtn,
                          isSelected && !done && styles.rowActionBtnReady,
                        )}
                        onClick={() =>
                          done ? openEditTask(task) : selectForFocus(task)
                        }
                        aria-label={
                          done
                            ? `Editar tarefa ${task.title}`
                            : `Selecionar para foco: ${task.title}`
                        }
                        title={
                          done ? "Editar tarefa" : isSelected ? "Em foco" : "Selecionar para foco"
                        }
                      >
                        {done ? (
                          <Pencil className="size-[15px]" aria-hidden="true" />
                        ) : isSelected ? (
                          <Timer className="size-[16px]" aria-hidden="true" />
                        ) : (
                          <Play className="size-[15px] fill-current" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  )
                })}
              </div>
            )}

            <div className={styles.dayFoot}>
              <Link href="/tarefas" className={styles.footLink}>
                <Columns3 className="size-3.5" aria-hidden="true" />
                Ver Kanban
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </Link>
              <Link href="/tarefas/calendario" className={styles.footLink}>
                <CalendarDays className="size-3.5" aria-hidden="true" />
                Calendário
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
          </section>

          <aside className={styles.focusPane} aria-labelledby="my-day-focus-heading">
            <div className={styles.sectionHead}>
              <h2 id="my-day-focus-heading" className={styles.sectionTitle}>
                Sessão de foco
              </h2>

              <div className={styles.durationMenuWrap} ref={durationWrapRef}>
                {focus.session ? (
                  <button
                    type="button"
                    className={styles.durationBtn}
                    onClick={() => {
                      setDurationOpen(false)
                      focus.endFocus()
                    }}
                    title="Encerrar sessão atual"
                  >
                    <Square className="size-3" aria-hidden="true" />
                    <span>Encerrar</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className={styles.durationBtn}
                      onClick={() => setDurationOpen((prev) => !prev)}
                      aria-haspopup="menu"
                      aria-expanded={durationOpen}
                      title="Duração do foco"
                    >
                      <Clock3 className="size-3.5" aria-hidden="true" />
                      <span>{durationMinutes} min</span>
                      <ChevronDown className="size-3.5" aria-hidden="true" />
                    </button>
                    {durationOpen ? (
                      <div
                        className={styles.durationDropdown}
                        role="menu"
                        aria-label="Duração do foco"
                      >
                        {FOCUS_DURATIONS.map((option) => (
                          <button
                            key={option}
                            type="button"
                            role="menuitemradio"
                            aria-checked={durationMinutes === option}
                            className={cn(
                              styles.durationOption,
                              durationMinutes === option && styles.durationOptionActive,
                            )}
                            onClick={() => {
                              setDurationMinutes(option)
                              setDurationOpen(false)
                            }}
                          >
                            <span>{option} minutos</span>
                            {durationMinutes === option ? (
                              <Check className="size-3.5" aria-hidden="true" />
                            ) : null}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </>
                )}
              </div>
            </div>

            <FocusDeskPicture
              hasSession={Boolean(focus.session)}
              running={Boolean(focus.session?.isRunning)}
              hasSelectedTask={Boolean(selectedTask)}
              fallbackLabel={formatFocusTime(durationMinutes * 60)}
              onClick={handleDeskPictureClick}
            />

            {selectedTask ? (
              <>
                <span className={styles.deskOverline}>
                  {activeSessionOnSelected ? "Sessão atual" : "Tarefa selecionada"}
                </span>
                <button
                  type="button"
                  className={styles.focusTaskTitle}
                  onClick={() => openEditTask(selectedTask)}
                  style={{ textAlign: "left", background: "none", border: 0, padding: 0 }}
                  title="Abrir tarefa"
                >
                  {selectedTask.title}
                </button>

                <div className={styles.deskBtns}>
                  <button
                    type="button"
                    className={styles.primaryFocusBtn}
                    onClick={handlePrimaryFocus}
                    title={activeSessionOnSelected ? "Abrir foco" : "Iniciar foco"}
                  >
                    {activeSessionOnSelected ? (
                      <Maximize2 className="size-4" aria-hidden="true" />
                    ) : (
                      <Play className="size-4 fill-current" aria-hidden="true" />
                    )}
                    <span>{activeSessionOnSelected ? "Abrir foco" : "Iniciar foco"}</span>
                  </button>
                  <button
                    type="button"
                    className={styles.secondaryFocusBtn}
                    onClick={() => setFocusPickerOpen(true)}
                    disabled={!pendingDayTasks.some((task) => task.id !== selectedTask.id)}
                    aria-label="Trocar tarefa em foco"
                    aria-haspopup="dialog"
                    aria-expanded={focusPickerOpen}
                    title="Trocar tarefa em foco"
                  >
                    <ArrowLeftRight className="size-4" aria-hidden="true" />
                    <span>Trocar</span>
                  </button>
                </div>

                {selectedChecklist.length > 0 ? (
                  <div
                    className={styles.deskChecks}
                    style={{ marginTop: selectedTask.description ? 12 : 0 }}
                  >
                    {selectedChecklist.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className={cn(
                          styles.deskCheckItem,
                          item.done && styles.deskCheckItemTicked,
                        )}
                        onClick={() => toggleTaskChecklistItem(selectedTask, item)}
                        aria-pressed={item.done}
                      >
                        {item.done ? (
                          <CircleCheck
                            className="mt-0.5 size-[15px] shrink-0 text-[#10b981]"
                            aria-hidden="true"
                          />
                        ) : (
                          <CircleDashed
                            className="mt-0.5 size-[15px] shrink-0"
                            style={{ color: "var(--aurora-soft, #8a8696)" }}
                            aria-hidden="true"
                          />
                        )}
                        <span>{item.text}</span>
                      </button>
                    ))}
                  </div>
                ) : null}

                {!Array.isArray((selectedTask as LegacyTask).checklist) && (
                  <FocusStepComposer
                    key={selectedTask.id}
                    onAdd={(step) => actions.updateTask(selectedTask.id, {
                      steps: [...(selectedTask.steps ?? []), step],
                    })}
                  />
                )}
                {selectedOriginHref ? (
                  <div className="mb-3">
                    <Link
                      href={selectedOriginHref}
                      className={styles.footLink}
                      title={`Abrir origem · ${selectedTask.origin.label}`}
                    >
                      <ExternalLink className="size-3.5" aria-hidden="true" />
                      Abrir origem
                    </Link>
                  </div>
                ) : null}

                {selectedTask.description ? (
                  <div className={styles.deskNote}>{selectedTask.description}</div>
                ) : null}
              </>
            ) : (
              <div className={styles.deskEmpty}>
                <CircleCheck className="size-5" aria-hidden="true" />
                <span>Sem tarefas em aberto</span>
                <button
                  type="button"
                  onClick={openCreateTask}
                  className={styles.linkButton}
                >
                  Nova tarefa
                </button>
              </div>
            )}
          </aside>
        </div>
      <AuroraNewTaskDialog
        open={taskDialogOpen}
        onOpenChange={setTaskDialogOpen}
        people={people}
        defaultArea="work"
        defaultAssigneeId={viewer.id}
        defaultDate={selectedDateKey}
        onSubmit={submitNewTask}
      />
      <AuroraNewTaskDialog
        mode="edit"
        open={editTaskId !== null && editTask !== null}
        onOpenChange={(open) => {
          if (!open) setEditTaskId(null)
        }}
        people={people}
        defaultArea={editTask ? (areaByTask.get(editTask.id) ?? "work") : "work"}
        defaultAssigneeId={editTask ? (editTask.assigneeId ?? viewer.id) : viewer.id}
        defaultDate={
          editTask
            ? normalizeTaskDateKey(editTask.dueDate) || selectedDateKey
            : selectedDateKey
        }
        onBack={() => setEditTaskId(null)}
        initialValues={editTaskInitialValues}
        onSubmit={submitEditTask}
      />
      <Dialog open={focusPickerOpen} onOpenChange={setFocusPickerOpen}>
        <DialogContent
          showCloseButton={false}
          overlayClassName="bg-[#160f2b]/[0.34] backdrop-blur-[3px] dark:bg-[#0b0814]/60"
          className={cn(
            "max-h-[75dvh] gap-0 overflow-y-auto rounded-[20px] border border-[#eae8ee] bg-white p-0 text-[#24212e] shadow-[0_22px_70px_#1d103536] [scrollbar-width:thin] sm:max-h-[75vh] sm:max-w-[360px] sm:p-0",
            "dark:border-[#3c384c] dark:bg-[#242132] dark:text-[#f1edf9] dark:shadow-[0_22px_70px_rgba(0,0,0,0.45)]",
          )}
        >
          <div className={styles.swapPanel}>
            <div className={styles.swapHeader}>
              <DialogTitle className={styles.swapTitle}>Escolher tarefa</DialogTitle>
              <DialogDescription className="sr-only">
                Selecione a tarefa que deve ficar em foco.
              </DialogDescription>
              <button
                type="button"
                className={styles.swapClose}
                onClick={() => setFocusPickerOpen(false)}
                aria-label="Fechar"
                title="Fechar"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className={styles.swapOptions} role="menu" aria-label="Escolher tarefa">
              {pendingDayTasks.map((task) => {
                const active = selectedTask?.id === task.id
                return (
                  <button
                    key={task.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    className={cn(styles.swapOption, active && styles.swapOptionActive)}
                    onClick={() => {
                      setFocusPickerOpen(false)
                      selectForFocus(task)
                    }}
                  >
                    <CircleDot className={styles.swapOptionIcon} size={17} aria-hidden="true" />
                    <span className={styles.swapOptionLabel}>
                      {task.dueTime || "Sem horário"} · {task.title}
                    </span>
                    <ChevronRight
                      className={styles.swapOptionChevron}
                      size={14}
                      aria-hidden="true"
                    />
                  </button>
                )
              })}
            </div>
          </div>
        </DialogContent>
      </Dialog>
      </div>
    </div>
  )
}
