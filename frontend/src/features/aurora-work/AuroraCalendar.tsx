"use client"

import { PersonPhoto } from "./PersonPhoto"
import { useQuery } from "@tanstack/react-query"
import { useUserContext } from "@/context/UserContext"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import api from "@/services/api"
import type { UnifiedCalendarState } from "../work-management/calendar-types"
import { calendarSources } from "./calendar-sources"
import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowUpRight,
  Boxes,
  CalendarCheck,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Landmark,
  LineChart,
  ListFilter,
  ListTodo,
  Megaphone,
  MessageSquare,
  Plus,
  Settings2,
  Ship,
  Store,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

import {
  AuroraEventDetailDialog,
  AuroraEventDialog,
  type AuroraEventFormValues,
  type AuroraEventInitialValues,
} from "./AuroraEventDialog"
import { AuroraTaskDetailDialog, type AuroraTaskDetailLink } from "./AuroraTaskDetailDialog"
import { AuroraWorkBanner, AuroraWorkBannerButton } from "./AuroraWorkBanner"
import {
  AuroraNewTaskDialog,
  type AuroraNewTaskDialogValues,
  type AuroraNewTaskInitialValues,
  type AuroraTaskAreaKey,
} from "./AuroraNewTaskDialog"
import styles from "./AuroraCalendar.module.css"
import { startFocusSession } from "./focus-session-store"
import type {
  AuroraCalendarEvent,
  AuroraCalendarEventKind,
  AuroraChannel,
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

type CalendarView = "month" | "week" | "day"
type SourceKey = "holiday" | "task" | AuroraCalendarEventKind
type SourceFilter = "all" | SourceKey
type TaskAreaKey = AuroraTaskAreaKey

interface ScheduleItem {
  id: string
  itemType: "task" | "event"
  source: SourceKey
  dateKey: string
  sortTime: string
  timeLabel: string
  title: string
  subtitle: string
  completed?: boolean
  person?: AuroraPerson
  task?: AuroraTask
  event?: AuroraCalendarEvent
}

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

const AREA_ROUTES: Record<TaskAreaKey, string> = {
  sop: "/vendas/luneta",
  finance: "/financeiro",
  imports: "/compras",
  ops: "/operacoes/inventario",
  sales: "/vendas",
  ads: "/marketing",
  admin: "/configuracoes?tab=geral",
  work: "/tarefas/meu-dia",
}

const SOURCE_ORDER: SourceKey[] = ["task", "team", "campaign", "shipment", "decision", "holiday"]

const SOURCE_META: Record<
  SourceKey,
  {
    label: string
    pluralLabel: string
    eyebrow: string
    icon: typeof Users
    className: string
    dotColor: string
  }
> = {
  task: {
    label: "Tarefas",
    pluralLabel: "tarefas",
    eyebrow: "Tarefas",
    icon: CheckCircle2,
    className: styles.srcTask,
    dotColor: "bg-[#6842c2] dark:bg-[#c3aafa]",
  },
  team: {
    label: "Compromissos",
    pluralLabel: "compromissos",
    eyebrow: "Compromissos",
    icon: Users,
    className: styles.srcTeam,
    dotColor: "bg-[#ab602c] dark:bg-[#ffc597]",
  },
  campaign: {
    label: "Marketing",
    pluralLabel: "campanhas",
    eyebrow: "Marketing",
    icon: Megaphone,
    className: styles.srcCampaign,
    dotColor: "bg-[#b84e61] dark:bg-[#ff9d9f]",
  },
  shipment: {
    label: "Importações",
    pluralLabel: "importações",
    eyebrow: "Importações",
    icon: Ship,
    className: styles.srcShipment,
    dotColor: "bg-[#227c9c] dark:bg-[#90d9f7]",
  },
  holiday: {
    label: "Feriados",
    pluralLabel: "feriados",
    eyebrow: "Feriados",
    icon: CalendarDays,
    className: styles.srcTeam,
    dotColor: "bg-[#ab602c] dark:bg-[#ffc597]",
  },
  decision: {
    label: "Financeiro",
    pluralLabel: "lançamentos",
    eyebrow: "Financeiro",
    icon: LineChart,
    className: styles.srcDecision,
    dotColor: "bg-[#118366] dark:bg-[#72d8b2]",
  },
}

const TASK_STATUS_LABEL: Record<AuroraTaskStatus, string> = {
  todo: "A fazer",
  doing: "Em andamento",
  waiting: "Aguardando",
  done: "Concluído",
}

const WEEKDAYS_MON_FIRST = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"]
const EVENT_DURATION_OPTIONS = [15, 25, 30, 45, 60, 90] as const

function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number)
  if (!y || !m || !d) return new Date()
  return new Date(y, m - 1, d, 12, 0, 0, 0)
}

function addDays(value: Date, amount: number): Date {
  const next = new Date(value.getFullYear(), value.getMonth(), value.getDate(), 12, 0, 0, 0)
  next.setDate(next.getDate() + amount)
  return next
}

function startOfMondayWeek(value: Date): Date {
  const d = new Date(value.getFullYear(), value.getMonth(), value.getDate(), 12, 0, 0, 0)
  const offset = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - offset)
  return d
}

function capitalize(value: string): string {
  if (!value) return value
  return value.charAt(0).toUpperCase() + value.slice(1)
}

function normalizeTaskDateKey(dueDate: string | null): string {
  if (!dueDate) return ""
  if (/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return dueDate
  return auroraDateKey(dueDate)
}

const DAY_CAPTION_FORMATTER = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  day: "numeric",
  month: "long",
})

const SHORT_DAY_FORMATTER = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "short",
})

const MONTH_YEAR_FORMATTER = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  year: "numeric",
})

function formatDayCaption(dateKey: string): string {
  return capitalize(DAY_CAPTION_FORMATTER.format(parseDateKey(dateKey)))
}

function formatShortDay(dateKey: string): string {
  return SHORT_DAY_FORMATTER.format(parseDateKey(dateKey))
    .replace(" de ", " ")
    .replace(/\.$/, "")
}

function deriveTaskArea(
  task: AuroraTask,
  channelsById: Map<string, AuroraChannel>,
): TaskAreaKey {
  if (task.origin.kind === "manual") {
    const label = task.origin.label.trim().toLowerCase()
    const direct = (Object.keys(AREA_META) as TaskAreaKey[]).find(
      (key) => AREA_META[key].label.toLowerCase() === label,
    )
    if (direct) return direct
  }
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
  if (/opera[cç]|expedi|pedido|entrega|estoque|log[ií]stic|romaneio|doca/.test(haystack)) {
    return "ops"
  }
  if (/comercial|venda|cliente|proposta|negocia/.test(haystack)) return "sales"
  if (/admin|geral|configura/.test(haystack)) return "admin"
  return "work"
}

function eventSpanMinutes(event: AuroraCalendarEvent): number {
  const start = new Date(event.startAt).getTime()
  const end = new Date(event.endAt).getTime()
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 30
  return Math.max(1, Math.round((end - start) / 60000))
}

function nearestEventDuration(minutes: number): number {
  if (!Number.isFinite(minutes) || minutes <= 0) return 30
  return EVENT_DURATION_OPTIONS.reduce((best, option) =>
    Math.abs(option - minutes) < Math.abs(best - minutes) ? option : best,
  )
}

export function AuroraCalendar() {
  const router = useRouter()
  const { events, tasks, people, channels, viewer, actions, isLoading } = useAuroraWorkspace()
  const peopleMap = useAuroraPeopleMap(people)

  const todayKey = auroraTodayKey()
  const [view, setView] = useState<CalendarView>("month")
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey)
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all")
  const [dateJumpOpen, setDateJumpOpen] = useState(false)
  const [dateJumpValue, setDateJumpValue] = useState<string>(todayKey)

  // Event create/edit/detail modal state
  const [eventDialogOpen, setEventDialogOpen] = useState(false)
  const [eventDialogDate, setEventDialogDate] = useState(todayKey)
  const [editingEventId, setEditingEventId] = useState<string | null>(null)
  const [detailEventId, setDetailEventId] = useState<string | null>(null)

  // Task create modal state (calendar "+ Adicionar" menu → Tarefa)
  const [taskDialogOpen, setTaskDialogOpen] = useState(false)
  const [taskDialogDate, setTaskDialogDate] = useState(todayKey)

  // Task detail/edit dialogs (opened from agenda rows / week blocks / month chips)
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null)
  const [editTaskId, setEditTaskId] = useState<string | null>(null)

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

  const selectedDate = useMemo(() => parseDateKey(selectedDateKey), [selectedDateKey])
  const { activeCompanySlug, currentUser, isLoading: resolvingUser } = useUserContext()
  const company = activeCompanySlug?.trim()
  const actor = currentUser?.db_id || currentUser?.id
  const ready = Boolean(company && actor && !resolvingUser)
  const first = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1, 12)
  const start = auroraDateKey(addDays(first, -6))
  const end = auroraDateKey(addDays(first, 36))
  const [externalId, setExternalId] = useState<string | null>(null)
  const external = useQuery({
    queryKey: ["aurora-calendar-sources", company, actor, start, end],
    enabled: ready,
    retry: false,
    queryFn: async ({ signal }) => {
      // Send both inclusive date keys and timestamp filters for compatibility.
      const { data } = await api.get<UnifiedCalendarState>("/tasks/calendar", {
        headers: { "X-Company-Slug": company },
        params: { start, end, start_date: start + "T00:00:00Z", end_date: end + "T23:59:59.999Z" },
        signal,
      })
      return calendarSources(data.entries)
    },
  })
  const externalEntries = ready && external.isSuccess && !external.isPlaceholderData ? external.data : undefined

  const editingEvent = editingEventId
    ? events.find((candidate) => candidate.id === editingEventId) ?? null
    : null
  const detailEvent = detailEventId
    ? events.find((candidate) => candidate.id === detailEventId) ?? null
    : null
  const detailTask = detailTaskId
    ? tasks.find((candidate) => candidate.id === detailTaskId) ?? null
    : null
  const editTask = editTaskId
    ? tasks.find((candidate) => candidate.id === editTaskId) ?? null
    : null

  // Unified chronological schedule items (tasks + calendar events)
  const allScheduleItems = useMemo<ScheduleItem[]>(() => {
    const items: ScheduleItem[] = []

    for (const task of tasks) {
      const key = normalizeTaskDateKey(task.dueDate)
      if (!key) continue
      const person = task.assigneeId ? peopleMap.get(task.assigneeId) : undefined
      const areaKey = areaByTask.get(task.id) ?? "work"
      items.push({
        id: `task:${task.id}`,
        itemType: "task",
        source: "task",
        dateKey: key,
        sortTime: task.dueTime || "99:00",
        timeLabel: task.dueTime || "",
        title: task.title,
        subtitle: `${AREA_META[areaKey].label} · ${TASK_STATUS_LABEL[task.status]}`,
        completed: task.status === "done",
        person,
        task,
      })
    }

    for (const event of events) {
      const key = auroraDateKey(event.startAt)
      if (!key) continue
      const timeRange = event.allDay
        ? "Dia inteiro"
        : `${auroraFormatTime(event.startAt)}${event.endAt ? ` – ${auroraFormatTime(event.endAt)}` : ""}`
      let subtitle: string
      if (event.kind === "team") {
        const participantIds = event.participantIds ?? (event.ownerId ? [event.ownerId] : [])
        const participantCount = new Set(participantIds).size
        subtitle = `${eventSpanMinutes(event)} min · ${participantCount} ${
          participantCount === 1 ? "participante" : "participantes"
        }`
      } else {
        const detailParts = [event.location, event.description].filter(Boolean)
        subtitle = detailParts.length > 0 ? detailParts.join(" · ") : timeRange
      }
      items.push({
        id: `event:${event.id}`,
        itemType: "event",
        source: event.kind,
        dateKey: key,
        sortTime: event.allDay ? "98:00" : auroraTimeKey(event.startAt) || "99:00",
        timeLabel: event.allDay ? "Dia inteiro" : auroraFormatTime(event.startAt),
        title: event.title,
        subtitle,
        event,
      })
    }

    for (const { entry, id, source } of externalEntries ?? []) {
      const dateKey = entry.all_day ? entry.start_at.slice(0, 10) : auroraDateKey(entry.start_at)
      if (dateKey < start || dateKey > end) continue
      items.push({
        id: `external:${company}:${actor}:${id}`,
        itemType: "event",
        source,
        dateKey,
        sortTime: entry.all_day ? "98:00" : auroraTimeKey(entry.start_at) || "99:00",
        timeLabel: entry.all_day ? "Dia inteiro" : auroraFormatTime(entry.start_at),
        title: entry.title,
        subtitle: [SOURCE_META[source].label, entry.description].filter(Boolean).join(" · "),
      })
    }
    return items.sort(
      (a, b) =>
        a.dateKey.localeCompare(b.dateKey) ||
        a.sortTime.localeCompare(b.sortTime) ||
        a.title.localeCompare(b.title, "pt-BR"),
    )
  }, [areaByTask, events, peopleMap, tasks, externalEntries, start, end, company, actor])
  const externalDetail = allScheduleItems.find(item => item.id === externalId)

  const filteredItems = useMemo(() => {
    if (sourceFilter === "all") return allScheduleItems
    return allScheduleItems.filter((item) => item.source === sourceFilter)
  }, [allScheduleItems, sourceFilter])

  const itemsByDay = useMemo(() => {
    const map = new Map<string, ScheduleItem[]>()
    for (const item of filteredItems) {
      const list = map.get(item.dateKey)
      if (list) list.push(item)
      else map.set(item.dateKey, [item])
    }
    return map
  }, [filteredItems])

  // Month grid cells (Monday-first, 35 or 42 cells)
  const monthCells = useMemo(() => {
    const year = selectedDate.getFullYear()
    const month = selectedDate.getMonth()
    const firstOfMonth = new Date(year, month, 1, 12, 0, 0, 0)
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const leadingOffset = (firstOfMonth.getDay() + 6) % 7
    const totalCells = Math.ceil((daysInMonth + leadingOffset) / 7) * 7
    const gridStart = addDays(firstOfMonth, -leadingOffset)

    return Array.from({ length: totalCells }, (_, index) => {
      const day = addDays(gridStart, index)
      const key = auroraDateKey(day)
      return {
        date: day,
        key,
        dayNumber: day.getDate(),
        inMonth: day.getMonth() === month,
        isToday: key === todayKey,
        isSelected: key === selectedDateKey,
      }
    })
  }, [selectedDate, selectedDateKey, todayKey])

  // Week grid days (Monday-first, 7 days)
  const weekDays = useMemo(() => {
    const start = startOfMondayWeek(selectedDate)
    return Array.from({ length: 7 }, (_, index) => {
      const day = addDays(start, index)
      const key = auroraDateKey(day)
      return {
        date: day,
        key,
        dayNumber: day.getDate(),
        weekdayLabel: WEEKDAYS_MON_FIRST[index],
        isSelected: key === selectedDateKey,
      }
    })
  }, [selectedDate, selectedDateKey])

  const selectedDayItems = useMemo(
    () => itemsByDay.get(selectedDateKey) ?? [],
    [itemsByDay, selectedDateKey],
  )

  const upcomingItems = useMemo(
    () => filteredItems.filter((item) => item.dateKey > selectedDateKey).slice(0, 5),
    [filteredItems, selectedDateKey],
  )

  // Period title for navigation bar
  const periodTitle = useMemo(() => {
    if (view === "month") {
      return capitalize(MONTH_YEAR_FORMATTER.format(selectedDate))
    }
    if (view === "day") {
      return formatDayCaption(selectedDateKey)
    }
    const start = weekDays[0]
    const end = weekDays[6]
    if (!start || !end) return ""
    return `${formatShortDay(start.key)} – ${formatShortDay(end.key)} ${end.date.getFullYear()}`
  }, [selectedDate, selectedDateKey, view, weekDays])

  const bannerAvatars = useMemo(() => {
    const list = people.length > 0 ? people : [viewer]
    return list.slice(0, 3).map((person) => ({
      name: person.name,
      initials: person.initials,
      src: person.avatarUrl,
      color: person.color,
    }))
  }, [people, viewer])

  function movePeriod(step: number) {
    if (view === "month") {
      const year = selectedDate.getFullYear()
      const month = selectedDate.getMonth() + step
      const lastDay = new Date(year, month + 1, 0, 12, 0, 0, 0).getDate()
      const clampedDay = Math.min(selectedDate.getDate(), lastDay)
      setSelectedDateKey(auroraDateKey(new Date(year, month, clampedDay, 12, 0, 0, 0)))
    } else if (view === "week") {
      setSelectedDateKey(auroraDateKey(addDays(selectedDate, step * 7)))
    } else {
      setSelectedDateKey(auroraDateKey(addDays(selectedDate, step)))
    }
  }

  function jumpToDate(nextKey: string) {
    if (!nextKey || !/^\d{4}-\d{2}-\d{2}$/.test(nextKey)) return
    setSelectedDateKey(nextKey)
    setDateJumpValue(nextKey)
    setDateJumpOpen(false)
  }

  function openCreate(nextDate = selectedDateKey) {
    setEventDialogDate(nextDate)
    setEditingEventId(null)
    setEventDialogOpen(true)
  }

  function openEditEvent(event: AuroraCalendarEvent) {
    setEventDialogOpen(false)
    setEditingEventId(event.id)
  }

  function openCreateTask(nextDate = selectedDateKey) {
    setTaskDialogDate(nextDate)
    setTaskDialogOpen(true)
  }

  function submitNewTask(values: AuroraNewTaskDialogValues) {
    const created = actions.createTask({
      title: values.title,
      status: "todo",
      priority: "medium",
      assigneeId: values.assigneeId || null,
      dueDate: values.date || null,
      dueTime: values.time || null,
      description: values.description,
      origin: { kind: "manual", label: AREA_META[values.area].label },
    })
    if (!created) {
      toast.error("Não foi possível criar a tarefa.")
      return
    }
    if (values.date) setSelectedDateKey(values.date)
    setTaskDialogOpen(false)
    toast.success("Tarefa adicionada ao calendário.")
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

  function submitEvent(values: AuroraEventFormValues, existing: AuroraCalendarEvent | null) {
    const start = new Date(`${values.date}T${values.startTime}:00`)
    if (Number.isNaN(start.getTime())) return
    const end = new Date(start.getTime() + values.durationMinutes * 60000)
    const payload: AuroraEventInput = {
      title: values.title,
      description: existing?.description ?? "",
      kind: existing?.kind ?? "team",
      startAt: start.toISOString(),
      endAt: end.toISOString(),
      allDay: false,
      location: existing?.location ?? "",
      ownerId: existing?.ownerId ?? viewer.id,
      participantIds: values.participantIds,
    }

    if (existing) {
      actions.updateEvent(existing.id, payload)
      toast.success("Compromisso atualizado.")
    } else {
      actions.createEvent(payload)
      setSelectedDateKey(values.date)
      toast.success("Compromisso adicionado à agenda.")
    }
    setEventDialogOpen(false)
    setEditingEventId(null)
  }

  function handleItemClick(item: ScheduleItem) {
    if (item.id.startsWith("external:")) setExternalId(item.id)
    if (item.itemType === "event" && item.event) {
      setDetailEventId(item.event.id)
      return
    }
    if (item.itemType === "task" && item.task) {
      setDetailTaskId(item.task.id)
    }
  }

  function handleMonthChipClick(group: { key: SourceKey; items: ScheduleItem[] }, dateKey: string) {
    setSelectedDateKey(dateKey)
    if (group.items.length === 1) {
      const only = group.items[0]
      if (only.id.startsWith("external:")) setExternalId(only.id)
      if (only.event) setDetailEventId(only.event.id)
    }
  }

  function resolveOriginLink(task: AuroraTask): { href?: string } {
    const channelId = task.origin.channelId ?? task.channelId ?? null
    const slug = channelId ? channelSlugById.get(channelId) ?? null : null
    const messageId = task.origin.messageId ?? task.messageId ?? null
    if (task.origin.href?.startsWith("/")) return { href: task.origin.href }
    if (slug) {
      const params = new URLSearchParams({ tab: "colaboracao", canal: slug })
      if (messageId) params.set("mensagem", messageId)
      return { href: `/tarefas?${params.toString()}` }
    }
    return {}
  }

  function buildTaskLinks(task: AuroraTask): AuroraTaskDetailLink[] {
    const areaKey = areaByTask.get(task.id) ?? "work"
    const meta = AREA_META[areaKey]
    const originLink = resolveOriginLink(task)
    const originIsMessage = Boolean(
      originLink.href && originLink.href.startsWith("/tarefas?tab=colaboracao"),
    )
    const label = task.origin.label?.trim() || meta.label
    const links: AuroraTaskDetailLink[] = []
    let usedOrigin = false
    let firstDestination: string | undefined

    if (originLink.href && !originIsMessage) {
      usedOrigin = true
      firstDestination = originLink.href
      links.push({
        key: "area",
        label,
        icon: meta.icon,
        href: originLink.href,
        title: `Abrir ${label}`,
      })
    } else {
      const moduleHref = AREA_ROUTES[areaKey]
      if (moduleHref) {
        firstDestination = moduleHref
        links.push({
          key: "area",
          label,
          icon: meta.icon,
          href: moduleHref,
          title: `Abrir ${label}`,
        })
      } else if (originLink.href) {
        usedOrigin = true
        firstDestination = originLink.href
        links.push({
          key: "area",
          label,
          icon: meta.icon,
          href: originLink.href,
          title: `Abrir ${label}`,
        })
      }
    }

    if (!usedOrigin && originLink.href && originLink.href !== firstDestination) {
      links.push({
        key: "message-origin",
        label: "Mensagem original",
        icon: MessageSquare,
        href: originLink.href,
        title: "Abrir mensagem original",
      })
    }

    return links
  }

  const currentSourceLabel =
    sourceFilter === "all" ? "Todas as fontes" : SOURCE_META[sourceFilter].label

  function renderAgendaEntry(item: ScheduleItem, showDatePrefix = false) {
    const meta = SOURCE_META[item.source]
    const Icon = item.itemType === "task" ? (item.completed ? CheckCircle2 : Circle) : meta.icon
    const eyebrowText = showDatePrefix
      ? formatShortDay(item.dateKey)
      : item.timeLabel || meta.eyebrow

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          if (showDatePrefix) setSelectedDateKey(item.dateKey)
          handleItemClick(item)
        }}
        className={cn(styles.agendaEntry, meta.className)}
      >
        {item.itemType === "task" && item.person ? (
          <span className={styles.agendaPerson} aria-hidden="true">
            <span
              className={styles.agendaAvatar}
              style={{ backgroundColor: item.person.color || "#7753d9" }}
            >
              <PersonPhoto src={item.person?.avatarUrl}>{item.person.initials}</PersonPhoto>
            </span>
          </span>
        ) : (
          <span className={styles.agendaIcon} aria-hidden="true">
            <Icon width={17} height={17} />
          </span>
        )}
        <span className={styles.agendaCaption}>
          <small className={styles.agendaEyebrow}>{eyebrowText}</small>
          <b className={styles.agendaEntryTitle}>{item.title}</b>
          <span className={styles.agendaSub}>{item.subtitle}</span>
        </span>
        <ChevronRight className={cn("size-[15px]", styles.agendaChevron)} aria-hidden="true" />
      </button>
    )
  }

  function renderSourceLegend() {
    return (
      <div className={styles.sourceLegend} role="group" aria-label="Filtrar por fonte">
        {SOURCE_ORDER.map((key) => {
          const meta = SOURCE_META[key]
          const isDimmed = sourceFilter !== "all" && sourceFilter !== key
          return (
            <button
              key={key}
              type="button"
              onClick={() => setSourceFilter((prev) => (prev === key ? "all" : key))}
              className={cn(
                styles.legendButton,
                meta.className,
                isDimmed && styles.legendButtonDim,
              )}
              aria-pressed={sourceFilter === key}
            >
              <span className={styles.legendDot} aria-hidden="true" />
              <span>{meta.label}</span>
            </button>
          )
        })}
      </div>
    )
  }

  const detailAreaKey = detailTask ? areaByTask.get(detailTask.id) ?? "work" : "work"
  const detailAreaMeta = AREA_META[detailAreaKey]
  const detailLinks = detailTask ? buildTaskLinks(detailTask) : []
  const editInitialValues: AuroraNewTaskInitialValues | undefined = editTask
    ? {
        title: editTask.title,
        area: areaByTask.get(editTask.id) ?? "work",
        assigneeId: editTask.assigneeId ?? "",
        date: editTask.dueDate ? editTask.dueDate.slice(0, 10) : "",
        time: editTask.dueTime ?? "",
        description: editTask.description ?? "",
      }
    : undefined
  const eventInitialValues: AuroraEventInitialValues | undefined = editingEvent
    ? {
        title: editingEvent.title,
        date: auroraDateKey(editingEvent.startAt) || selectedDateKey,
        startTime: editingEvent.allDay
          ? "09:00"
          : auroraTimeKey(editingEvent.startAt) || "09:00",
        durationMinutes: editingEvent.allDay
          ? 30
          : nearestEventDuration(eventSpanMinutes(editingEvent)),
        participantIds:
          editingEvent.participantIds ?? (editingEvent.ownerId ? [editingEvent.ownerId] : []),
      }
    : undefined

  return (
    <div className={styles.page}>
      <AuroraWorkBanner
        scene="calendario"
        layout="workspace"
        title="Calendário"
        channel={{
          label: "geral",
          avatars: bannerAvatars,
          onClick: () => router.push("/tarefas?tab=colaboracao&canal=geral"),
          title: "Abrir canal #geral",
        }}
        tools={
          <>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <AuroraWorkBannerButton active={sourceFilter !== "all"}>
                  <ListFilter className="size-3.5" aria-hidden="true" />
                  <span>{currentSourceLabel}</span>
                  <ChevronDown className="size-3.5 opacity-75" aria-hidden="true" />
                </AuroraWorkBannerButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className={cn("w-52", styles.calendarMenu)}>
                <DropdownMenuItem
                  onClick={() => setSourceFilter("all")}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="flex items-center gap-2">
                    <CalendarDays className="size-3.5 text-muted-foreground" />
                    Todas as fontes
                  </span>
                  {sourceFilter === "all" ? (
                    <Check className="size-3.5 text-[#7753d9] dark:text-[#b095ff]" />
                  ) : null}
                </DropdownMenuItem>
                {SOURCE_ORDER.map((key) => {
                  const meta = SOURCE_META[key]
                  return (
                    <DropdownMenuItem
                      key={key}
                      onClick={() => setSourceFilter(key)}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="flex items-center gap-2">
                        <span className={cn("size-2 rounded-full", meta.dotColor)} />
                        {meta.label}
                      </span>
                      {sourceFilter === key ? (
                        <Check className="size-3.5 text-[#7753d9] dark:text-[#b095ff]" />
                      ) : null}
                    </DropdownMenuItem>
                  )
                })}
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <AuroraWorkBannerButton>
                  <Plus className="size-3.5" aria-hidden="true" />
                  <span>Adicionar</span>
                </AuroraWorkBannerButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className={cn("w-48", styles.calendarMenu)}>
                <DropdownMenuItem onClick={() => openCreate(selectedDateKey)}>
                  <CalendarDays className="size-3.5 text-muted-foreground" aria-hidden="true" />
                  Compromisso
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => openCreateTask(selectedDateKey)}>
                  <ListTodo className="size-3.5 text-muted-foreground" aria-hidden="true" />
                  Tarefa
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <Popover
              open={dateJumpOpen}
              onOpenChange={(open) => {
                setDateJumpOpen(open)
                if (open) setDateJumpValue(selectedDateKey)
              }}
            >
              <PopoverTrigger asChild>
                <AuroraWorkBannerButton active={dateJumpOpen} aria-label="Ir para data" title="Ir para data">
                  <CalendarDays className="size-3.5" aria-hidden="true" />
                  <span className="hidden md:inline">Ir para data</span>
                </AuroraWorkBannerButton>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                className={cn("w-64 max-w-[calc(100vw-36px)] p-3", styles.calendarMenu)}
              >
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-foreground">Ir para uma data</p>
                  <Input
                    type="date"
                    value={dateJumpValue}
                    onChange={(event) => {
                      const next = event.target.value
                      setDateJumpValue(next)
                      if (next) jumpToDate(next)
                    }}
                    className="h-9 text-xs"
                  />
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      onClick={() => jumpToDate(todayKey)}
                    >
                      Hoje
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      onClick={() => jumpToDate(dateJumpValue)}
                      className="bg-[#7753d9] text-white hover:bg-[#6842c2] dark:bg-[#b095ff] dark:text-[#1f143b] dark:hover:bg-[#c3aafa]"
                    >
                      Abrir data
                    </Button>
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          </>
        }
      />

      <div className={styles.body}>
        <div className={styles.calendarTop}>
          <h2 key={`${view}-${periodTitle}`} className={styles.periodTitle}>
            {periodTitle}
          </h2>
          <div className={styles.periodPair}>
            <button
              type="button"
              onClick={() => movePeriod(-1)}
              className={styles.periodTool}
              aria-label={
                view === "month"
                  ? "Mês anterior"
                  : view === "week"
                    ? "Semana anterior"
                    : "Dia anterior"
              }
            >
              <ChevronLeft className="size-[15px]" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => movePeriod(1)}
              className={styles.periodTool}
              aria-label={
                view === "month"
                  ? "Próximo mês"
                  : view === "week"
                    ? "Próxima semana"
                    : "Próximo dia"
              }
            >
              <ChevronRight className="size-[15px]" aria-hidden="true" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setSelectedDateKey(todayKey)}
            className={styles.todayButton}
          >
            Hoje
          </button>
          <span className={styles.push} aria-hidden="true" />
          <div
            className={styles.viewSwitch}
            role="tablist"
            aria-label="Visualização do calendário"
          >
            {(
              [
                ["month", "Mês"],
                ["week", "Semana"],
                ["day", "Dia"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={view === id}
                onClick={() => setView(id)}
                className={cn(styles.viewSwitchBtn, view === id && styles.viewSwitchBtnActive)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {view === "week" ? (
          <section aria-label="Planejamento semanal">
            <div
              key={`week-${weekDays[0]?.key ?? selectedDateKey}`}
              className={styles.plannerWeek}
            >
              {weekDays.map((day, index) => {
                const dayItems = itemsByDay.get(day.key) ?? []
                return (
                  <div
                    key={day.key}
                    className={cn(styles.weekCol, day.isSelected && styles.weekColActive)}
                    style={{ animationDelay: `${Math.min(index * 12, 84)}ms` }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDateKey(day.key)
                        setView("day")
                      }}
                      className={styles.weekHeading}
                      title={`Abrir ${formatDayCaption(day.key)}`}
                    >
                      <span>{day.weekdayLabel}</span>
                      <span className={styles.dateNumber}>{day.dayNumber}</span>
                    </button>

                    <div className="flex flex-1 flex-col gap-1.5">
                      {dayItems.map((item) => {
                        const meta = SOURCE_META[item.source]
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleItemClick(item)}
                            className={cn(styles.weekBlock, meta.className)}
                          >
                            <span className={styles.weekBlockMeta}>
                              {item.timeLabel || meta.eyebrow}
                            </span>
                            <span className={styles.weekBlockTitle}>{item.title}</span>
                          </button>
                        )
                      })}
                      <button
                        type="button"
                        onClick={() => openCreate(day.key)}
                        className={styles.addSlot}
                        aria-label={`Adicionar em ${formatDayCaption(day.key)}`}
                        title={`Adicionar em ${formatDayCaption(day.key)}`}
                      >
                        <Plus className="size-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
            {renderSourceLegend()}
          </section>
        ) : (
          <div className={styles.calendarMain}>
            {/* Left Column: Month Grid OR Focused Day Schedule */}
            {view === "month" ? (
              <section aria-label="Grade mensal">
                <div
                  key={`${selectedDate.getFullYear()}-${selectedDate.getMonth()}`}
                  className={styles.plannerGrid}
                >
                  {WEEKDAYS_MON_FIRST.map((dayLabel) => (
                    <div key={dayLabel} className={styles.columnLabel}>
                      {dayLabel}
                    </div>
                  ))}

                  {monthCells.map((cell, index) => {
                    const dayItems = itemsByDay.get(cell.key) ?? []
                    const grouped = SOURCE_ORDER.map((key) => ({
                      key,
                      items: dayItems.filter((item) => item.source === key),
                    })).filter((group) => group.items.length > 0)

                    const visibleGroups = grouped.slice(0, 2)
                    const overflowCount = grouped.length - visibleGroups.length

                    return (
                      <div
                        key={cell.key}
                        onDoubleClick={() => openCreate(cell.key)}
                        className={cn(
                          styles.dateTile,
                          !cell.inMonth && styles.dateTileSpill,
                          cell.isSelected && styles.dateTileSelected,
                        )}
                        style={{ animationDelay: `${Math.min(index * 12, 180)}ms` }}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedDateKey(cell.key)}
                          aria-pressed={cell.isSelected}
                          aria-label={`${formatDayCaption(cell.key)}${
                            dayItems.length > 0
                              ? `, ${dayItems.length} ${
                                  dayItems.length === 1 ? "item" : "itens"
                                }`
                              : ""
                          }`}
                          className={styles.dateTileSelect}
                        />
                        <span
                          className={cn(
                            styles.dateNumber,
                            cell.isToday && styles.dateNumberToday,
                          )}
                        >
                          {cell.dayNumber}
                        </span>

                        {overflowCount > 0 ? (
                          <span
                            className={cn(
                              styles.dateOverflow,
                              cell.isToday && styles.dateOverflowToday,
                            )}
                            aria-hidden="true"
                          >
                            +{overflowCount}
                          </span>
                        ) : null}

                        {visibleGroups.length > 0 ? (
                          <div className={styles.dateTags}>
                            {visibleGroups.map((group) => {
                              const meta = SOURCE_META[group.key]
                              const firstItem = group.items[0]
                              const count = group.items.length
                              const chipText =
                                count > 1 ? `${count} ${meta.pluralLabel}` : firstItem.title
                              const tooltip =
                                count > 1
                                  ? `${count} ${meta.label.toLowerCase()}: ${group.items
                                      .map((item) => item.title)
                                      .join(", ")}`
                                  : firstItem.title
                              return (
                                <button
                                  key={group.key}
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation()
                                    handleMonthChipClick(group, cell.key)
                                  }}
                                  onDoubleClick={(event) => event.stopPropagation()}
                                  title={tooltip}
                                  aria-label={tooltip}
                                  className={cn(styles.dateChip, meta.className)}
                                >
                                  {chipText}
                                </button>
                              )
                            })}
                          </div>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
                {isLoading ? (
                  <p className="mt-3 text-xs text-muted-foreground">Carregando agenda…</p>
                ) : null}
                {renderSourceLegend()}
              </section>
            ) : (
              <section
                key={`day-${selectedDateKey}`}
                className={styles.dayScheduleCard}
                aria-label="Agenda do dia"
              >
                <div className={styles.agendaHeader}>
                  <h3 className={styles.agendaTitle}>Agenda do dia</h3>
                  <span className={styles.agendaPush} aria-hidden="true" />
                  <button
                    type="button"
                    onClick={() => router.push("/tarefas/meu-dia")}
                    className={styles.agendaLinkBtn}
                    title="Abrir Meu dia"
                  >
                    Meu dia
                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                  </button>
                </div>

                {selectedDayItems.length > 0 ? (
                  <div key={selectedDateKey} className={styles.agendaList}>
                    {selectedDayItems.map((item) => renderAgendaEntry(item, false))}
                  </div>
                ) : (
                  <div className={styles.emptyState}>
                    <CalendarCheck size={27} className={styles.emptyStateIcon} aria-hidden="true" />
                    <b className={styles.emptyStateTitle}>Agenda livre</b>
                    <button
                      type="button"
                      className={styles.emptyAction}
                      onClick={() => openCreate(selectedDateKey)}
                    >
                      Marcar compromisso
                    </button>
                  </div>
                )}
              </section>
            )}

            {/* Right Column: Selected Day Agenda Panel (Month) OR Upcoming Panel (Day) */}
            <aside className={styles.agendaPanel} aria-label="Compromissos do dia selecionado">
              {view === "month" ? (
                <>
                  <div className={styles.agendaHeader}>
                    <h3 className={styles.agendaTitle}>{formatDayCaption(selectedDateKey)}</h3>
                    <span className={styles.agendaCount}>{selectedDayItems.length}</span>
                    <span className={styles.agendaPush} aria-hidden="true" />
                    <button
                      type="button"
                      onClick={() => openCreate(selectedDateKey)}
                      className={styles.agendaAddBtn}
                      title="Adicionar compromisso neste dia"
                      aria-label="Adicionar compromisso neste dia"
                    >
                      <Plus className="size-4" aria-hidden="true" />
                    </button>
                  </div>

                  {selectedDayItems.length > 0 ? (
                    <div key={selectedDateKey} className={styles.agendaList}>
                      {selectedDayItems.map((item) => renderAgendaEntry(item, false))}
                    </div>
                  ) : (
                    <div className={styles.emptyState}>
                      <CalendarCheck
                        size={27}
                        className={styles.emptyStateIcon}
                        aria-hidden="true"
                      />
                      <b className={styles.emptyStateTitle}>Agenda livre</b>
                      <button
                        type="button"
                        className={styles.emptyAction}
                        onClick={() => openCreate(selectedDateKey)}
                      >
                        Marcar compromisso
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className={styles.agendaHeader}>
                    <h3 className={styles.agendaTitle}>A seguir</h3>
                    <span className={styles.agendaCount}>{upcomingItems.length}</span>
                  </div>

                  {upcomingItems.length > 0 ? (
                    <div key={`upcoming-${selectedDateKey}`} className={styles.agendaList}>
                      {upcomingItems.map((item) => renderAgendaEntry(item, true))}
                    </div>
                  ) : (
                    <div className={styles.emptyState}>
                      <CalendarCheck
                        size={27}
                        className={styles.emptyStateIcon}
                        aria-hidden="true"
                      />
                      <b className={styles.emptyStateTitle}>Agenda livre</b>
                      <span>Nenhum próximo evento.</span>
                    </div>
                  )}
                </>
              )}
            </aside>
          </div>
        )}
      </div>

      {ready && external.isError && <p role="status">Fontes externas indisponíveis.</p>}
      <Dialog open={Boolean(externalDetail)} onOpenChange={open => { if (!open) setExternalId(null) }}>
        <DialogContent className={styles.externalDialog}>
          <DialogTitle>{externalDetail?.title}</DialogTitle>
          <DialogDescription>
            {externalDetail && formatShortDay(externalDetail.dateKey)} · {externalDetail?.timeLabel} · Somente leitura
          </DialogDescription>
          <p className="whitespace-pre-wrap break-words">{externalDetail?.subtitle}</p>
        </DialogContent>
      </Dialog>

      {/* Create Event Dialog */}
      <AuroraEventDialog
        open={eventDialogOpen}
        onOpenChange={setEventDialogOpen}
        mode="create"
        people={people}
        defaultDate={eventDialogDate}
        defaultStartTime=""
        defaultDurationMinutes={30}
        defaultParticipantIds={viewer.id ? [viewer.id] : []}
        onSubmit={(values) => submitEvent(values, null)}
      />

      {/* Edit Event Dialog */}
      <AuroraEventDialog
        open={editingEventId !== null && editingEvent !== null}
        onOpenChange={(open) => {
          if (!open) setEditingEventId(null)
        }}
        mode="edit"
        people={people}
        defaultDate={selectedDateKey}
        defaultDurationMinutes={30}
        initialValues={eventInitialValues}
        onSubmit={(values) => submitEvent(values, editingEvent)}
      />

      {/* Event Detail Dialog */}
      <AuroraEventDetailDialog
        open={Boolean(detailEvent)}
        onOpenChange={(open) => {
          if (!open) setDetailEventId(null)
        }}
        event={detailEvent}
        people={people}
        onEdit={() => {
          const event = detailEvent
          setDetailEventId(null)
          if (event) openEditEvent(event)
        }}
        onDelete={() => {
          if (!detailEvent) return
          if (
            typeof window !== "undefined" &&
            !window.confirm("Retirar o compromisso da agenda?")
          ) {
            return
          }
          actions.deleteEvent(detailEvent.id)
          setDetailEventId(null)
          toast.success("Compromisso excluído.")
        }}
      />

      {/* Task Detail Dialog */}
      <AuroraTaskDetailDialog
        open={detailTaskId !== null && editTaskId === null}
        onOpenChange={(open) => {
          if (!open) setDetailTaskId(null)
        }}
        task={detailTask}
        people={people}
        areaLabel={detailAreaMeta.label}
        areaIcon={detailAreaMeta.icon}
        areaColor={detailAreaMeta.color}
        links={detailLinks}
        onToggleComplete={() => {
          if (!detailTask) return
          actions.updateTask(detailTask.id, {
            status: detailTask.status === "done" ? "todo" : "done",
          })
        }}
        onChangeStatus={(status) => {
          if (!detailTask) return
          actions.updateTask(detailTask.id, { status })
        }}
        onToggleStep={(index) => {
          if (!detailTask) return
          const steps = detailTask.steps ?? []
          if (!Number.isInteger(index) || index < 0 || index >= steps.length) return
          const current = new Set(
            (detailTask.checked ?? []).filter(
              (item) => Number.isInteger(item) && item >= 0 && item < steps.length,
            ),
          )
          if (current.has(index)) current.delete(index)
          else current.add(index)
          actions.updateTask(detailTask.id, {
            checked: [...current].sort((a, b) => a - b),
          })
        }}
        onAddStep={(text) => {
          if (!detailTask) return
          const step = text.trim()
          if (!step) return
          const steps = [...(detailTask.steps ?? []), step]
          actions.updateTask(detailTask.id, {
            steps,
            checked: detailTask.checked ?? [],
          })
        }}
        onEdit={() => {
          if (!detailTask) return
          setEditTaskId(detailTask.id)
        }}
        onFocus={() => {
          if (!detailTask) return
          const areaKey = areaByTask.get(detailTask.id) ?? "work"
          startFocusSession({
            taskId: detailTask.id,
            title: detailTask.title,
            areaLabel: AREA_META[areaKey].label,
            durationMinutes: 25,
          })
          setDetailTaskId(null)
        }}
      />

      {/* Edit Task Dialog */}
      <AuroraNewTaskDialog
        mode="edit"
        open={editTaskId !== null && editTask !== null}
        onOpenChange={(open) => {
          if (!open) setEditTaskId(null)
        }}
        people={people}
        defaultArea={editTask ? areaByTask.get(editTask.id) ?? "work" : "work"}
        defaultAssigneeId={editTask ? editTask.assigneeId ?? viewer.id : viewer.id}
        defaultDate={editTask?.dueDate ? editTask.dueDate.slice(0, 10) : todayKey}
        onBack={() => setEditTaskId(null)}
        initialValues={editInitialValues}
        onSubmit={submitEditTask}
      />

      {/* Create Task Dialog */}
      <AuroraNewTaskDialog
        open={taskDialogOpen}
        onOpenChange={setTaskDialogOpen}
        people={people}
        defaultArea="work"
        defaultAssigneeId={viewer.id}
        defaultDate={taskDialogDate}
        onSubmit={submitNewTask}
      />
    </div>
  )
}
