"use client"

import { useEffect, useMemo, useState } from "react"
import {
  Bell,
  CalendarDays,
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Clock,
  ExternalLink,
  Layers,
  Link2,
  ListTodo,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Users,
  UserPlus,
  Video,
  X,
} from "lucide-react"
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  getHours,
  getMinutes,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
} from "date-fns"
import { ptBR } from "date-fns/locale"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"

import type { WorkItem } from "./types"
import { TasksHeader } from "./tasks-header"
import { useUnifiedCalendar } from "./use-calendar"
import type { CalendarEntry, VideoPlatform } from "./calendar-types"
import { createCalendarEvent, fetchMicrosoftStatus, syncMicrosoftCalendar, type MicrosoftStatus } from "./calendar-api"
import { WorkItemEditor } from "./work-item-editor"
import { MeetingPreviewCard } from "./meeting-preview-card"
import { useMyWorkTeams, useWorkItems, useWorkTags } from "./use-work-items"

const WEEKDAYS_SHORT = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"]
const START_HOUR = 8
const END_HOUR = 18
const HOUR_HEIGHT = 100 // pixels per hour row
const HOURS = Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, i) => START_HOUR + i)
type CalendarView = "day" | "week" | "month"

interface CategoryFilter {
  id: string
  label: string
  dotClass: string
  enabled: boolean
}

const DEFAULT_CATEGORIES: CategoryFilter[] = [
  { id: "meetings", label: "Reuniões (Teams & Meet)", dotClass: "bg-blue-500", enabled: true },
  { id: "tasks", label: "Prazos de Tarefas", dotClass: "bg-emerald-500", enabled: true },
  { id: "product", label: "Produto & Operações", dotClass: "bg-purple-500", enabled: true },
  { id: "marketing", label: "Marketing & Growth", dotClass: "bg-amber-500", enabled: true },
  { id: "finance", label: "Financeiro & Fiscal", dotClass: "bg-rose-500", enabled: true },
]

function dateKey(date: Date): string {
  return format(date, "yyyy-MM-dd")
}

function entryRangeContains(entry: CalendarEntry, date: Date): boolean {
  const day = dateKey(date)
  const start = entry.start_at.slice(0, 10)
  const end = entry.end_at.slice(0, 10)
  return start <= day && day <= end
}

function entriesOverlap(left: CalendarEntry, right: CalendarEntry): boolean {
  if (left.all_day || right.all_day) return false
  const leftStart = parseISO(left.start_at).getTime()
  const leftEnd = parseISO(left.end_at).getTime()
  const rightStart = parseISO(right.start_at).getTime()
  const rightEnd = parseISO(right.end_at).getTime()
  return leftStart < rightEnd && rightStart < leftEnd
}

function entryTimeRange(entry: CalendarEntry): string {
  if (entry.all_day) return "Dia todo"
  const start = format(parseISO(entry.start_at), "HH:mm")
  const end = format(parseISO(entry.end_at), "HH:mm")
  return `${start} - ${end}`
}

function cleanDescription(desc?: string): string {
  if (!desc) return ""
  return desc.replace(/<[^>]*>?/gm, "").trim()
}

function getEntryCategory(entry: CalendarEntry): string {
  if (entry.category) return entry.category
  if (entry.source === "event" || entry.meet_url || entry.platform) return "meetings"
  if (entry.priority === "urgent" || entry.priority === "high") return "product"
  return "tasks"
}


export default function CalendarWorkspace() {
  const [currentDate, setCurrentDate] = useState(() => new Date())
  const [selectedDate, setSelectedDate] = useState(() => dateKey(new Date()))
  const [view, setView] = useState<CalendarView>(() => (
    typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches ? "day" : "week"
  ))
  const [categories, setCategories] = useState<CategoryFilter[]>(DEFAULT_CATEGORIES)
  const [activeCardId, setActiveCardId] = useState<string | null>(null)
  const [activeCardTab, setActiveCardTab] = useState<"detail" | "participants">("detail")
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 767px)")
    const syncViewport = () => {
      setView((currentView) => (mediaQuery.matches && currentView === "week" ? "day" : currentView))
    }
    syncViewport()
    mediaQuery.addEventListener("change", syncViewport)
    return () => mediaQuery.removeEventListener("change", syncViewport)
  }, [])

  // Modals state
  const [createEventOpen, setCreateEventOpen] = useState(false)
  const [syncIntegrationsOpen, setSyncIntegrationsOpen] = useState(false)
  const [isSyncingTeams, setIsSyncingTeams] = useState(false)
  const [isSyncingGoogle, setIsSyncingGoogle] = useState(false)
  const [lastSyncTime, setLastSyncTime] = useState<string>("Agora há pouco")

  // Preview Card state
  const [previewEntry, setPreviewEntry] = useState<CalendarEntry | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)

  // Event creation form
  const [newEventTitle, setNewEventTitle] = useState("")
  const [newEventDate, setNewEventDate] = useState(() => dateKey(new Date()))
  const [newEventStartTime, setNewEventStartTime] = useState("10:00")
  const [newEventEndTime, setNewEventEndTime] = useState("10:30")
  const [newEventCategory, setNewEventCategory] = useState("meetings")
  const [newEventPlatform, setNewEventPlatform] = useState<VideoPlatform>("microsoft_teams")
  const [newEventDescription, setNewEventDescription] = useState("")
  const [newEventRecording, setNewEventRecording] = useState(true)
  const [newEventAiNotetaking, setNewEventAiNotetaking] = useState(true)
  const [newEventParticipants, setNewEventParticipants] = useState<string[]>(["Clara Mendes", "Guilherme Rezende"])

  const createDurationText = useMemo(() => {
    try {
      const [sh, sm] = newEventStartTime.split(":").map(Number)
      const [eh, em] = newEventEndTime.split(":").map(Number)
      const diffMin = (eh * 60 + em) - (sh * 60 + sm)
      if (diffMin <= 0) return "Horário inválido"
      if (diffMin >= 60) {
        const h = Math.floor(diffMin / 60)
        const m = diffMin % 60
        return m > 0 ? `${h}h ${m}m` : `${h}h`
      }
      return `${diffMin}m`
    } catch {
      return "30m"
    }
  }, [newEventStartTime, newEventEndTime])

  // Task Editor integration
  const [editorItem, setEditorItem] = useState<WorkItem | null>(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const workItemsQuery = useWorkItems()
  const teamsQuery = useMyWorkTeams()
  const workTagsQuery = useWorkTags()

  // Live timer for current time marker
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const selectedDateObj = useMemo(() => new Date(`${selectedDate}T12:00:00`), [selectedDate])

  // Week calculation
  const weekStart = useMemo(() => startOfWeek(selectedDateObj, { weekStartsOn: 1 }), [selectedDateObj])
  const weekEnd = useMemo(() => endOfWeek(selectedDateObj, { weekStartsOn: 1 }), [selectedDateObj])

  // Query ranges
  const rangeStart = useMemo(() => {
    if (view === "month") return startOfWeek(startOfMonth(currentDate), { weekStartsOn: 1 })
    if (view === "week") return weekStart
    return selectedDateObj
  }, [view, currentDate, weekStart, selectedDateObj])

  const rangeEnd = useMemo(() => {
    if (view === "month") return endOfWeek(endOfMonth(currentDate), { weekStartsOn: 1 })
    if (view === "week") return weekEnd
    return selectedDateObj
  }, [view, currentDate, weekEnd, selectedDateObj])

  const startKey = dateKey(rangeStart)
  const endKey = dateKey(rangeEnd)

  const calendarQuery = useUnifiedCalendar(startKey, endKey, "all")
  const refetchCalendar = calendarQuery.refetch

  // Combine backend items + synchronized Teams/Meet corporate events + user created events
  const enrichedEntries = useMemo(() => {
    const rawEntries = calendarQuery.data?.entries ?? []
    const enabledCategoryIds = new Set(categories.filter((c) => c.enabled).map((c) => c.id))

    // Base entries from API
    const baseList: CalendarEntry[] = rawEntries.map((item) => ({
      ...item,
      category: getEntryCategory(item),
    }))

    // The API is the source of truth for tasks and persisted events.
    const all = baseList

    const uniqueMap = new Map<string, CalendarEntry>()
    for (const item of all) {
      uniqueMap.set(item.id, item)
    }

    return Array.from(uniqueMap.values()).filter((e) => enabledCategoryIds.has(e.category || "tasks"))
  }, [calendarQuery.data?.entries, categories])

  const conflictIds = useMemo(() => {
    const conflicts = new Set<string>()
    const timedEntries = enrichedEntries.filter((entry) => !entry.all_day)
    for (let index = 0; index < timedEntries.length; index += 1) {
      for (let next = index + 1; next < timedEntries.length; next += 1) {
        if (entriesOverlap(timedEntries[index], timedEntries[next])) {
          conflicts.add(timedEntries[index].id)
          conflicts.add(timedEntries[next].id)
        }
      }
    }
    return conflicts
  }, [enrichedEntries])

  // Week days list
  const weekDays = useMemo(() => {
    const days: Date[] = []
    for (let i = 0; i < 7; i++) {
      days.push(addDays(weekStart, i))
    }
    return days
  }, [weekStart])

  // Month days list
  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(currentDate), { weekStartsOn: 1 })
    const end = endOfWeek(endOfMonth(currentDate), { weekStartsOn: 1 })
    const days: Date[] = []
    for (let cur = start; cur <= end; cur = addDays(cur, 1)) {
      days.push(cur)
    }
    return days
  }, [currentDate])

  const toggleCategory = (id: string) => {
    setCategories((prev) =>
      prev.map((cat) => (cat.id === id ? { ...cat, enabled: !cat.enabled } : cat)),
    )
  }

  const navigatePeriod = (delta: number) => {
    if (view === "month") {
      const next = addMonths(currentDate, delta)
      setCurrentDate(next)
      setSelectedDate(dateKey(next))
    } else if (view === "week") {
      const next = addDays(selectedDateObj, delta * 7)
      setSelectedDate(dateKey(next))
      setCurrentDate(next)
    } else {
      const next = addDays(selectedDateObj, delta)
      setSelectedDate(dateKey(next))
      setCurrentDate(next)
    }
  }

  const handleGoToday = () => {
    const today = new Date()
    setCurrentDate(today)
    setSelectedDate(dateKey(today))
  }

  // Microsoft Graph OAuth & Sync state
  const [msStatus, setMsStatus] = useState<MicrosoftStatus | null>(null)

  // Load Microsoft connection status and handle OAuth callback query params
  useEffect(() => {
    fetchMicrosoftStatus()
      .then((st) => setMsStatus(st))
      .catch(() => setMsStatus(null))

    // Handle OAuth redirect return in URL
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search)
      if (urlParams.get("sync") === "success") {
        toast.success("Conta Microsoft conectada e reuniões sincronizadas com sucesso!")
        refetchCalendar()
        window.history.replaceState({}, document.title, window.location.pathname)
      } else if (urlParams.get("error")) {
        toast.error(`Erro na autenticação Microsoft: ${urlParams.get("error_description") || urlParams.get("error")}`)
        window.history.replaceState({}, document.title, window.location.pathname)
      }
    }
  }, [refetchCalendar])

  const handleSyncTeams = async () => {
    if (!msStatus?.connected) {
      if (msStatus?.auth_url) {
        window.location.href = msStatus.auth_url
      } else {
        toast.error("URL de autorização da Microsoft não disponível.")
      }
      return
    }

    setIsSyncingTeams(true)
    try {
      const result = await syncMicrosoftCalendar()
      await refetchCalendar()
      const updatedStatus = await fetchMicrosoftStatus()
      setMsStatus(updatedStatus)
      setLastSyncTime("Hoje às " + format(new Date(), "HH:mm"))
      toast.success(result.message || "Microsoft Teams sincronizado com sucesso!")
    } catch (err: unknown) {
      const responseDetail = (err as { response?: { data?: { detail?: string } } }).response?.data?.detail
      const msg = responseDetail || "Erro ao sincronizar com Microsoft Graph."
      toast.error(msg)
    } finally {
      setIsSyncingTeams(false)
    }
  }

  const handleSyncGoogle = async () => {
    setIsSyncingGoogle(true)
    await refetchCalendar()
    setLastSyncTime("Hoje às " + format(new Date(), "HH:mm"))
    setIsSyncingGoogle(false)
    toast.success("Calendário atualizado. Conecte o Google Calendar para sincronização externa.")
  }

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newEventTitle.trim()) {
      toast.error("Informe o título do evento.")
      return
    }

    if (newEventEndTime <= newEventStartTime) {
      toast.error("O término deve ser posterior ao início.")
      return
    }

    const startDateTime = `${newEventDate}T${newEventStartTime}:00`
    const endDateTime = `${newEventDate}T${newEventEndTime}:00`

    try {
      await createCalendarEvent({
        title: newEventTitle.trim(),
        description: newEventDescription.trim() || undefined,
        start_date: startDateTime,
        end_date: endDateTime,
        event_type: newEventCategory === "meetings" ? "meeting" : "other",
        platform: newEventPlatform === "none" ? undefined : newEventPlatform,
      })
      await refetchCalendar()
      setSelectedDate(newEventDate)
      toast.success("Evento salvo no calendário compartilhado.")
      setCreateEventOpen(false)
      setNewEventTitle("")
      setNewEventDescription("")
    } catch {
      toast.error("Não foi possível salvar o evento.")
    }
  }

  const handleOpenTaskEditor = (taskId?: number) => {
    if (!taskId) return
    const item = workItemsQuery.data?.find((t) => t.id === taskId)
    if (item) {
      setEditorItem(item)
      setEditorOpen(true)
    }
  }

  // Selected period header title
  const periodHeaderLabel = useMemo(() => {
    if (view === "month") {
      return format(currentDate, "MMMM 'de' yyyy", { locale: ptBR })
    }
    if (view === "week") {
      return `${format(weekStart, "d 'de' MMMM", { locale: ptBR })} – ${format(weekEnd, "d 'de' MMMM, yyyy", { locale: ptBR })}`
    }
    return format(selectedDateObj, "EEEE, d 'de' MMMM 'de' yyyy", { locale: ptBR })
  }, [view, currentDate, weekStart, weekEnd, selectedDateObj])

  // Mini calendar month days
  const miniCalendarDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(currentDate), { weekStartsOn: 1 })
    const end = endOfWeek(endOfMonth(currentDate), { weekStartsOn: 1 })
    const days: Date[] = []
    for (let cur = start; cur <= end; cur = addDays(cur, 1)) {
      days.push(cur)
    }
    return days
  }, [currentDate])

  // Mini calendar weeks grouped for week row highlighting
  const miniCalendarWeeks = useMemo(() => {
    const weeks: Date[][] = []
    for (let i = 0; i < miniCalendarDays.length; i += 7) {
      weeks.push(miniCalendarDays.slice(i, i + 7))
    }
    return weeks
  }, [miniCalendarDays])

  // "Heads up!" items (upcoming key events in next 7 days)
  const upcomingHighlights = useMemo(() => {
    return enrichedEntries
      .filter((e) => {
        const itemDate = e.start_at.slice(0, 10)
        return itemDate >= dateKey(new Date())
      })
      .slice(0, 5)
  }, [enrichedEntries])

  // Current time position calculation
  const currentHour = getHours(now)
  const currentMinute = getMinutes(now)
  const isTimeInView = currentHour >= START_HOUR && currentHour <= END_HOUR
  const currentTopPixels = isTimeInView ? (currentHour - START_HOUR + currentMinute / 60) * HOUR_HEIGHT : null

  return (
    <div className="space-y-4 animate-in fade-in duration-500 md:space-y-6">
      {/* ── 1. Top Header Executivo ── */}
      <TasksHeader
        activeTab="calendar"
        title="Schedule & Linha do Tempo"
        description="Acompanhe prazos, blocos planejados e eventos compartilhados em uma única linha do tempo."
        statusLabel="AGENDA SINCRONIZADA"
        actions={
          <div className="flex w-full flex-wrap items-center justify-end gap-2 md:w-auto">
            <Button
              variant="outline"
              size="touch"
              onClick={() => setSyncIntegrationsOpen(true)}
              className="gap-2 border-border bg-card text-xs font-medium shadow-2xs hover:bg-muted/30 cursor-pointer md:h-8 md:min-h-0 md:px-3 md:py-2"
            >
              <RefreshCw className="size-3.5 text-primary" />
              <span>Sincronizar Teams & Google</span>
            </Button>

            <Button
              size="touch"
              onClick={() => {
                setNewEventDate(selectedDate)
                setCreateEventOpen(true)
              }}
              className="gap-1.5 text-xs font-semibold shadow-2xs cursor-pointer md:h-8 md:min-h-0 md:px-3 md:py-2"
            >
              <Plus className="size-4" />
              <span>Novo Evento</span>
            </Button>
          </div>
        }
      />

      {/* ── 2. Grid Principal (75% Schedule + 25% Sidebar) ── */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* ── COLUNA ESQUERDA: Timeline / Agenda ── */}
        <div className="space-y-4 min-w-0">
          {/* Toolbar de Controle da Linha do Tempo */}
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 shadow-2xs md:flex-row md:flex-wrap md:items-center md:justify-between md:p-3.5">
            {/* Navegação de Datas */}
            <div className="flex min-w-0 items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-xs font-bold capitalize text-foreground md:min-w-44 md:flex-none">
                {periodHeaderLabel}
              </span>
              <div className="flex items-center gap-1 rounded-lg border border-border bg-card p-0.5 shadow-2xs">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => navigatePeriod(-1)}
                  aria-label="Período anterior"
                  className="size-10 cursor-pointer md:size-7"
                >
                  <ChevronLeft className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => navigatePeriod(1)}
                  aria-label="Próximo período"
                  className="size-10 cursor-pointer md:size-7"
                >
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>
              <Button
                variant="outline"
                size="touch"
                onClick={handleGoToday}
                className="text-xs font-medium cursor-pointer border-border md:h-8 md:min-h-0 md:px-3 md:py-2"
              >
                Hoje
              </Button>
            </div>

            {/* Alternância de Visão (Dia / Semana / Mês) */}
            <div className="inline-flex w-full rounded-lg border border-border bg-muted/40 p-1 md:w-auto">
              {(
                [
                  ["day", "Dia"],
                  ["week", "Semana"],
                  ["month", "Mês"],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setView(val)}
                  className={cn(
                    "min-h-11 flex-1 rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer md:min-h-8 md:flex-none",
                    view === val
                      ? "bg-card text-foreground shadow-2xs font-semibold"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* ── VISÃO SEMANAL DE HORÁRIOS (TIMELINE GRID) ── */}
          {view === "week" ? (
            <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-2xs">
              {/* 1. Cabeçalho dos Dias da Semana */}
              <div className="grid min-w-[760px] grid-cols-[64px_repeat(7,minmax(0,1fr))] border-b border-border bg-slate-50/70 dark:bg-muted/25">
                <div className="flex items-center justify-center border-r border-border p-2.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  GMT-3
                </div>
                {weekDays.map((day) => {
                  const isToday = isSameDay(day, now)
                  const isSelected = dateKey(day) === selectedDate
                  return (
                    <button
                      key={dateKey(day)}
                      type="button"
                      onClick={() => setSelectedDate(dateKey(day))}
                      className={cn(
                        "flex flex-col items-center justify-center border-r border-border last:border-r-0 py-2.5 px-1 text-center transition-colors cursor-pointer",
                        isSelected && "bg-primary/[0.04]",
                        isToday && "font-bold",
                      )}
                    >
                      <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        {format(day, "EEE", { locale: ptBR })}
                      </span>
                      <span
                        className={cn(
                          "mt-0.5 flex size-6 items-center justify-center rounded-full text-xs",
                          isToday
                            ? "bg-primary text-primary-foreground font-bold shadow-2xs"
                            : "text-foreground font-semibold",
                        )}
                      >
                        {format(day, "d")}
                      </span>
                    </button>
                  )
                })}
              </div>

              {/* 2. Barra de Tarefas / Eventos "Dia Todo" (All Day) */}
              <div className="grid min-w-[760px] grid-cols-[64px_repeat(7,minmax(0,1fr))] border-b border-border/80 bg-muted/15 min-h-10 divide-x divide-border">
                <div className="flex items-center justify-end pr-2 text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
                  Dia todo
                </div>
                {weekDays.map((day) => {
                  const allDayEntries = enrichedEntries.filter((e) => entryRangeContains(e, day) && e.all_day)
                  return (
                    <div key={dateKey(day)} className="p-1 space-y-1">
                      {allDayEntries.map((entry) => (
                        <div
                          key={entry.id}
                          onClick={() => {
                            if (entry.task_id) handleOpenTaskEditor(entry.task_id)
                          }}
                          className={cn(
                            "flex items-center gap-1.5 rounded-md border bg-card px-2 py-1 text-[10px] font-medium text-foreground shadow-2xs hover:border-primary/40 cursor-pointer truncate",
                            entry.kind === "deadline" ? "border-emerald-500/30" : "border-border",
                          )}
                        >
                          <span className={cn("size-1.5 rounded-full shrink-0", entry.kind === "deadline" ? "bg-emerald-500" : "bg-primary")} />
                          {entry.kind === "deadline" ? <span className="font-mono text-[9px] text-emerald-700 dark:text-emerald-300">Prazo</span> : null}
                          <span className="truncate">{entry.title}</span>
                        </div>
                      ))}
                    </div>
                  )
                })}
              </div>

              {/* 3. Corpo da Linha do Tempo com Posicionamento Real por Horário */}
              <div className="relative grid min-w-[760px] grid-cols-[64px_repeat(7,minmax(0,1fr))] divide-x divide-border">
                {/* Linha do Tempo Atual (Marcador ao vivo horizontal) */}
                {currentTopPixels !== null && isSameDay(selectedDateObj, now) ? (
                  <div
                    style={{ top: `${currentTopPixels}px` }}
                    className="absolute left-0 right-0 z-20 pointer-events-none flex items-center"
                  >
                    <span className="rounded-full bg-primary px-1.5 py-0.5 font-mono text-[9px] font-bold text-primary-foreground shadow-2xs">
                      {format(now, "HH:mm")}
                    </span>
                    <div className="h-[2px] flex-1 bg-primary shadow-xs" />
                  </div>
                ) : null}

                {/* Eixo Lateral de Horários (08:00 às 18:00) */}
                <div className="flex flex-col">
                  {HOURS.map((hour) => (
                    <div
                      key={hour}
                      style={{ height: `${HOUR_HEIGHT}px` }}
                      className="flex items-start justify-end border-b border-border/60 pr-2 pt-1 font-mono text-[10px] text-muted-foreground"
                    >
                      {String(hour).padStart(2, "0")}:00
                    </div>
                  ))}
                </div>

                {/* Colunas dos 7 Dias */}
                {weekDays.map((day) => {
                  const dayTimedEntries = enrichedEntries.filter((e) => entryRangeContains(e, day) && !e.all_day)
                  const isSelected = dateKey(day) === selectedDate

                  return (
                    <div
                      key={dateKey(day)}
                      style={{ height: `${HOURS.length * HOUR_HEIGHT}px` }}
                      className={cn(
                        "relative flex flex-col transition-colors",
                        isSelected && "bg-primary/[0.015]",
                      )}
                    >
                      {/* Linhas de Grade por hora (clicáveis para criar evento naquela hora) */}
                      {HOURS.map((hour) => (
                        <div
                          key={hour}
                          style={{ height: `${HOUR_HEIGHT}px` }}
                          className="border-b border-border/40 hover:bg-muted/10 transition-colors cursor-pointer"
                          onClick={() => {
                            setSelectedDate(dateKey(day))
                            setNewEventDate(dateKey(day))
                            setNewEventStartTime(`${String(hour).padStart(2, "0")}:00`)
                            setNewEventEndTime(`${String(hour + 1).padStart(2, "0")}:00`)
                            setCreateEventOpen(true)
                          }}
                        />
                      ))}

                      {/* Cards de Eventos Posicionados Matematicamente pela Hora */}
                      {dayTimedEntries.map((entry) => {
                        const isActive = activeCardId === entry.id
                        const isTeams = entry.platform === "microsoft_teams" || entry.meet_url?.includes("teams")
                        const isMeet = entry.platform === "google_meet" || entry.meet_url?.includes("meet.google")

                        // Calculate top and height in pixels based on start/end hour
                        const startParsed = parseISO(entry.start_at)
                        const startDecimal = getHours(startParsed) + getMinutes(startParsed) / 60
                        const endParsed = parseISO(entry.end_at)
                        const endDecimal = getHours(endParsed) + getMinutes(endParsed) / 60

                        const clampedStart = Math.max(START_HOUR, Math.min(END_HOUR, startDecimal))
                        const clampedEnd = Math.max(clampedStart + 0.9, Math.min(END_HOUR + 1, endDecimal || clampedStart + 1))

                        const topPos = (clampedStart - START_HOUR) * HOUR_HEIGHT + 2
                        const calculatedHeight = Math.max(88, (clampedEnd - clampedStart) * HOUR_HEIGHT - 6)

                        const plainDescription = cleanDescription(entry.description)

                        return (
                          <div
                            key={entry.id}
                            style={{
                              top: `${topPos}px`,
                              height: `${calculatedHeight}px`,
                            }}
                            className={cn(
                              "group absolute inset-x-1 z-10 flex flex-col justify-between overflow-hidden rounded-xl border bg-card p-2 shadow-2xs transition-all select-none",
                              isActive
                                ? "border-primary ring-2 ring-primary/30 shadow-md"
                                : "border-border hover:border-primary/50 hover:shadow-xs",
                              entry.kind === "planned_block" && !isActive && "border-violet-500/45 bg-violet-500/[0.04]",
                              entry.kind === "planned_block" && isActive && "border-violet-500 ring-violet-500/30",
                              conflictIds.has(entry.id) && "border-rose-500/70 bg-rose-500/[0.05]",
                              isTeams && "border-indigo-500/40 bg-indigo-500/[0.025]",
                              isMeet && "border-blue-500/40 bg-blue-500/[0.02]",
                            )}
                            onClick={() => {
                              if (entry.task_id) {
                                handleOpenTaskEditor(entry.task_id)
                              } else {
                                setPreviewEntry(entry)
                                setPreviewOpen(true)
                              }
                            }}
                          >
                            {/* Top Header do Card: Ícone + Título + Horário */}
                            <div className="min-w-0">
                              <div className="flex items-start gap-1.5 min-w-0">
                                <div
                                  className={cn(
                                    "flex size-5 shrink-0 items-center justify-center rounded-md border border-border bg-card mt-0.5",
                                    isTeams && "border-indigo-500/30 text-indigo-600 dark:text-indigo-400",
                                    isMeet && "border-blue-500/30 text-primary",
                                  )}
                                >
                                  {isTeams ? (
                                    <Video className="size-2.5 text-indigo-600 dark:text-indigo-400" />
                                  ) : isMeet ? (
                                    <Video className="size-2.5 text-primary" />
                                  ) : (
                                    <ListTodo className="size-2.5 text-foreground" />
                                  )}
                                </div>

                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-1">
                                    <p className="truncate text-xs font-semibold text-foreground group-hover:text-primary transition-colors leading-tight">
                                      {entry.title}
                                    </p>
                                    {entry.participants && entry.participants.length > 0 && (
                                      <div className="flex items-center -space-x-1.5 shrink-0">
                                        {entry.participants.slice(0, 2).map((p, idx) => (
                                          <div
                                            key={p.id || idx}
                                            className="size-4 rounded-full border border-card bg-muted text-[7px] font-bold text-foreground flex items-center justify-center uppercase shadow-2xs"
                                            title={p.name}
                                          >
                                            {p.name.charAt(0)}
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1.5 flex-wrap mt-0.5 text-[9px] font-mono text-muted-foreground">
                                    <span>{entryTimeRange(entry)}</span>
                                    {isTeams ? (
                                      <span className="inline-flex items-center gap-0.5 font-sans font-semibold text-indigo-600 dark:text-indigo-400">
                                        · Teams
                                      </span>
                                    ) : isMeet ? (
                                      <span className="inline-flex items-center gap-0.5 font-sans font-semibold text-blue-600 dark:text-blue-400">
                                        · Meet
                                      </span>
                                    ) : null}
                                    {entry.category === "meetings" || entry.kind === "meeting" ? (
                                      <span className="font-sans text-muted-foreground">· Reunião</span>
                                    ) : null}
                                    {entry.kind === "planned_block" ? (
                                      <span className="rounded bg-violet-500/10 px-1 py-0.2 font-sans font-semibold text-violet-700 dark:text-violet-300">
                                        Bloco
                                      </span>
                                    ) : null}
                                    {entry.kind === "deadline" ? (
                                      <span className="rounded bg-emerald-500/10 px-1 py-0.2 font-sans font-semibold text-emerald-700 dark:text-emerald-300">
                                        Prazo
                                      </span>
                                    ) : null}
                                    {conflictIds.has(entry.id) ? (
                                      <span className="rounded bg-rose-500/10 px-1 py-0.2 font-sans font-semibold text-rose-700 dark:text-rose-300">
                                        Conflito
                                      </span>
                                    ) : null}
                                  </div>
                                </div>
                              </div>

                              {/* Descrição limpa se houver espaço e estiver ativo */}
                              {isActive && plainDescription ? (
                                <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-muted-foreground">
                                  {plainDescription}
                                </p>
                              ) : null}
                            </div>

                            {/* Ações inferiores: Tabs e Botão Entrar no Teams/Meet */}
                            <div className="mt-1 space-y-1">
                              {/* Tabs de Detalhes / Participantes (quando expandido) */}
                              {isActive && entry.participants?.length ? (
                                <div className="space-y-1 border-t border-border pt-1">
                                  <div className="flex rounded border border-border bg-muted/40 p-0.5">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        setActiveCardTab("detail")
                                      }}
                                      className={cn(
                                        "flex-1 rounded py-0.5 text-[9px] font-medium transition-colors cursor-pointer",
                                        activeCardTab === "detail"
                                          ? "bg-card text-foreground font-semibold shadow-2xs"
                                          : "text-muted-foreground",
                                      )}
                                    >
                                      Detalhes
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        setActiveCardTab("participants")
                                      }}
                                      className={cn(
                                        "flex-1 rounded py-0.5 text-[9px] font-medium transition-colors cursor-pointer",
                                        activeCardTab === "participants"
                                          ? "bg-card text-foreground font-semibold shadow-2xs"
                                          : "text-muted-foreground",
                                      )}
                                    >
                                      Participantes ({entry.participants.length})
                                    </button>
                                  </div>

                                  {activeCardTab === "participants" ? (
                                    <div className="max-h-20 overflow-y-auto space-y-1">
                                      {entry.participants.map((p) => (
                                        <div key={p.id} className="flex items-center justify-between text-[10px]">
                                          <span className="text-foreground font-medium truncate">{p.name}</span>
                                          <span className="text-[9px] text-muted-foreground">
                                            {p.status === "confirmed" ? "Confirmado" : "Pendente"}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  ) : null}
                                </div>
                              ) : null}

                              {/* Botão de Entrar na reunião (Microsoft Teams ou Google Meet) */}
                              {entry.meet_url ? (
                                <Button
                                  size="sm"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    window.open(entry.meet_url, "_blank")
                                  }}
                                  className={cn(
                                    "w-full h-6 text-[10px] font-semibold gap-1 cursor-pointer shadow-2xs px-2 shrink-0",
                                    isTeams
                                      ? "bg-indigo-600 hover:bg-indigo-700 text-white"
                                      : "bg-primary text-primary-foreground",
                                  )}
                                >
                                  <Video className="size-3" />
                                  <span>{isTeams ? "Entrar no Teams" : "Entrar no Google Meet"}</span>
                                </Button>
                              ) : null}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )
                })}
              </div>
            </div>
          ) : null}

          {/* ── VISÃO MENSAL (MONTH GRID) ── */}
          {view === "month" ? (
            <div className="overflow-hidden rounded-xl border border-border bg-card shadow-2xs">
              <div className="grid grid-cols-7 border-b border-border bg-slate-50/70 dark:bg-muted/25">
                {WEEKDAYS_SHORT.map((wd) => (
                  <div key={wd} className="px-2 py-2.5 text-center text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {wd}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {monthDays.map((day) => {
                  const dayEntries = enrichedEntries.filter((e) => entryRangeContains(e, day))
                  const isCurrentMonth = isSameMonth(day, currentDate)
                  const isToday = isSameDay(day, now)
                  const isSelected = dateKey(day) === selectedDate

                  return (
                    <button
                      key={dateKey(day)}
                      type="button"
                      onClick={() => setSelectedDate(dateKey(day))}
                      className={cn(
                        "min-h-20 border-b border-r border-border bg-card p-1.5 text-left align-top transition-colors hover:bg-muted/20 cursor-pointer md:min-h-28 md:p-2",
                        !isCurrentMonth && "bg-muted/15 text-muted-foreground/60",
                        isSelected && "bg-primary/[0.03] ring-1 ring-inset ring-primary/40",
                      )}
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <span
                          className={cn(
                            "flex size-6 items-center justify-center rounded-full text-xs font-semibold",
                            isToday && "bg-primary text-primary-foreground shadow-2xs font-bold",
                            !isToday && isCurrentMonth && "text-foreground",
                            !isToday && !isCurrentMonth && "font-normal text-muted-foreground/60",
                          )}
                        >
                          {format(day, "d")}
                        </span>
                        {dayEntries.length > 0 ? (
                          <span className="font-mono text-[9px] text-muted-foreground">
                            {dayEntries.length}
                          </span>
                        ) : null}
                      </div>

                      <div className="space-y-1">
                        {dayEntries.slice(0, 3).map((entry) => (
                          <div
                            key={entry.id}
                            onClick={(e) => {
                              e.stopPropagation()
                              if (entry.task_id) {
                                handleOpenTaskEditor(entry.task_id)
                              } else {
                                setPreviewEntry(entry)
                                setPreviewOpen(true)
                              }
                            }}
                            className="truncate rounded-md border border-border bg-card px-1.5 py-0.5 text-[10px] font-medium text-foreground shadow-2xs flex items-center gap-1 hover:border-primary/50 cursor-pointer transition-colors"
                          >
                            <span className={cn("size-1.5 shrink-0 rounded-full", entry.platform === "microsoft_teams" ? "bg-indigo-500" : entry.meet_url ? "bg-blue-500" : "bg-emerald-500")} />
                            <span className="truncate">{entry.title}</span>
                          </div>
                        ))}
                        {dayEntries.length > 3 ? (
                          <span className="block px-1 font-mono text-[9px] font-medium text-muted-foreground">
                            +{dayEntries.length - 3} mais
                          </span>
                        ) : null}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}

          {/* ── VISÃO DIÁRIA (DAY TIMELINE) ── */}
          {view === "day" ? (
            <div className="overflow-hidden rounded-xl border border-border bg-card shadow-2xs">
              <div className="border-b border-border bg-slate-50/70 p-4 dark:bg-muted/25">
                <h2 className="text-xs font-bold uppercase tracking-wider text-foreground">
                  {format(selectedDateObj, "EEEE, d 'de' MMMM 'de' yyyy", { locale: ptBR })}
                </h2>
              </div>
              <div className="p-4 space-y-3">
                {enrichedEntries
                  .filter((e) => entryRangeContains(e, selectedDateObj))
                  .map((entry) => {
                    const isTeams = entry.platform === "microsoft_teams" || entry.meet_url?.includes("teams")
                    return (
                      <div
                        key={entry.id}
                        onClick={() => {
                          if (entry.task_id) {
                            handleOpenTaskEditor(entry.task_id)
                          } else {
                            setPreviewEntry(entry)
                            setPreviewOpen(true)
                          }
                        }}
                        className={cn(
                          "flex items-start gap-2 rounded-xl border border-border bg-card p-3 shadow-2xs hover:border-primary/40 transition-colors cursor-pointer md:gap-4 md:p-4",
                          entry.kind === "planned_block" && "border-violet-500/40 bg-violet-500/[0.025]",
                          conflictIds.has(entry.id) && "border-rose-500/60 bg-rose-500/[0.04]",
                        )}
                      >
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/30">
                          {isTeams ? (
                            <Video className="size-5 text-indigo-600" />
                          ) : entry.meet_url ? (
                            <Video className="size-5 text-primary" />
                          ) : (
                            <ListTodo className="size-5 text-foreground" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                            <h3 className="min-w-0 text-sm font-bold text-foreground">{entry.title}</h3>
                            <span className="shrink-0 font-mono text-xs font-semibold text-muted-foreground">
                              {entryTimeRange(entry)}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            {entry.kind === "planned_block" ? <span className="rounded bg-violet-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-violet-700 dark:text-violet-300">Bloco planejado</span> : null}
                            {entry.kind === "deadline" ? <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700 dark:text-emerald-300">Prazo</span> : null}
                            {conflictIds.has(entry.id) ? <span className="rounded bg-rose-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-rose-700 dark:text-rose-300">Conflito de agenda</span> : null}
                          </div>
                          {entry.description ? (
                            <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                              {cleanDescription(entry.description)}
                            </p>
                          ) : null}
                          {entry.meet_url ? (
                            <div className="mt-3">
                              <Button
                                size="touch"
                                onClick={() => window.open(entry.meet_url, "_blank")}
                                className={cn(
                                  "gap-2 text-xs font-semibold cursor-pointer md:h-8 md:min-h-0 md:px-3 md:py-2",
                                  isTeams ? "bg-indigo-600 hover:bg-indigo-700 text-white" : "",
                                )}
                              >
                                <Video className="size-4" /> {isTeams ? "Entrar no Microsoft Teams" : "Entrar no Google Meet"}
                              </Button>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    )
                  })}
              </div>
            </div>
          ) : null}
        </div>

        {/* ── COLUNA DIREITA: Mini Calendário + Heads Up + Filtros ── */}
        <aside className="space-y-6">
          {/* Mini Calendário Mensal */}
          <section className="rounded-xl border border-border bg-card p-4 shadow-2xs">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-bold capitalize text-foreground">
                {format(currentDate, "MMMM yyyy", { locale: ptBR })}
              </span>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setCurrentDate((prev) => addMonths(prev, -1))}
                  aria-label="Mês anterior"
                  className="cursor-pointer"
                >
                  <ChevronLeft className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setCurrentDate((prev) => addMonths(prev, 1))}
                  aria-label="Próximo mês"
                  className="cursor-pointer"
                >
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>
            </div>

            {/* Dias da semana */}
            <div className="grid grid-cols-7 mb-1 text-center font-mono text-[10px] text-muted-foreground">
              {WEEKDAYS_SHORT.map((wd) => (
                <div key={wd} className="py-1">
                  {wd[0]}
                </div>
              ))}
            </div>

            {/* Grade de semanas e dias */}
            <div className="space-y-0.5">
              {miniCalendarWeeks.map((week, wIdx) => {
                const isSelectedWeek = week.some((day) => isSameDay(day, selectedDateObj))

                return (
                  <div
                    key={wIdx}
                    className={cn(
                      "grid grid-cols-7 gap-0 rounded-lg p-0.5 transition-colors",
                      isSelectedWeek && (view === "week" ? "bg-primary/[0.08] dark:bg-primary/[0.18]" : "bg-muted/40"),
                    )}
                  >
                    {week.map((day) => {
                      const isSelected = dateKey(day) === selectedDate
                      const isToday = isSameDay(day, now)
                      const isCurrent = isSameMonth(day, currentDate)
                      const hasEvents = enrichedEntries.some((e) => entryRangeContains(e, day))

                      return (
                        <button
                          key={dateKey(day)}
                          type="button"
                          onClick={() => {
                            setSelectedDate(dateKey(day))
                            setCurrentDate(day)
                          }}
                          className={cn(
                            "relative flex size-7 items-center justify-center rounded-full text-xs transition-colors cursor-pointer mx-auto",
                            isSelected && "bg-primary text-primary-foreground font-bold shadow-2xs",
                            !isSelected && isToday && "border border-primary text-primary font-bold",
                            !isSelected && !isToday && isCurrent && hasEvents && "text-primary font-semibold hover:bg-muted/40",
                            !isSelected && !isToday && isCurrent && !hasEvents && "text-foreground hover:bg-muted/40",
                            !isSelected && !isCurrent && "text-muted-foreground/35",
                          )}
                        >
                          {format(day, "d")}
                          {hasEvents && !isSelected && (
                            <span className="absolute bottom-0.5 size-1 rounded-full bg-primary/70" />
                          )}
                        </button>
                      )
                    })}
                  </div>
                )
              })}
            </div>
          </section>

          {/* Heads Up! (Próximos Compromissos & Marcos) */}
          <section className="rounded-xl border border-border bg-card p-4 shadow-2xs">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-foreground">Heads Up!</h2>
              <span className="rounded-md border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground shadow-2xs">
                {upcomingHighlights.length}
              </span>
            </div>

            <div className="space-y-2.5">
              {upcomingHighlights.map((entry) => {
                const isTeams = entry.platform === "microsoft_teams" || entry.meet_url?.includes("teams")
                return (
                  <div
                    key={entry.id}
                    className="rounded-lg border border-border bg-card p-2.5 shadow-2xs transition-colors hover:border-primary/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-semibold text-foreground">{entry.title}</p>
                      <span className="rounded-md border border-border bg-muted/40 px-1.5 py-0.5 text-[9px] font-medium text-foreground">
                        {isTeams ? "Teams" : entry.category === "meetings" ? "Reunião" : entry.category === "finance" ? "Financeiro" : "Produto"}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[10px] text-muted-foreground">
                      {format(parseISO(entry.start_at), "d 'de' MMM · HH:mm", { locale: ptBR })}
                    </p>
                  </div>
                )
              })}
            </div>
          </section>

          {/* Categorias & Filtros com Toggles */}
          <section className="rounded-xl border border-border bg-card p-4 shadow-2xs">
            <div className="mb-3.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-foreground">Categorias</h2>
            </div>

            <div className="space-y-3">
              {categories.map((cat) => (
                <div key={cat.id} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={cn("size-2 rounded-full", cat.dotClass)} />
                    <span className="text-xs font-medium text-foreground">{cat.label}</span>
                  </div>
                  <Switch
                    checked={cat.enabled}
                    onCheckedChange={() => toggleCategory(cat.id)}
                  />
                </div>
              ))}
            </div>
          </section>
        </aside>
      </div>

      {/* ── DIALOG DE NOVO EVENTO / REUNIÃO (TEAMS & GOOGLE MEET) ── */}
      <Dialog open={createEventOpen} onOpenChange={setCreateEventOpen}>
        <DialogContent className="w-full max-w-[440px] p-0 overflow-hidden border-border bg-card text-foreground rounded-2xl shadow-2xl gap-0">
          <DialogHeader className="sr-only">
            <DialogTitle>Novo Evento ou Reunião</DialogTitle>
            <DialogDescription>Agende um compromisso corporativo</DialogDescription>
          </DialogHeader>

          {/* 1. TOP HEADER (Icon + Inline Title + Subtitle + Attendee Stack + Close) */}
          <div className="p-4 border-b border-border/50 bg-card">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {/* Platform Icon */}
                <div
                  className={cn(
                    "size-10 rounded-xl flex items-center justify-center shrink-0 shadow-2xs transition-colors",
                    newEventPlatform === "microsoft_teams"
                      ? "bg-indigo-600 text-white shadow-indigo-500/20"
                      : newEventPlatform === "google_meet"
                      ? "bg-blue-600 text-white shadow-blue-500/20"
                      : "bg-purple-600 text-white shadow-purple-500/20"
                  )}
                >
                  {newEventPlatform === "microsoft_teams" ? (
                    <img src="/logos/microsoft-teams.svg" alt="Teams" className="size-5 brightness-0 invert" />
                  ) : newEventPlatform === "google_meet" ? (
                    <img src="/logos/google-meet.svg" alt="Meet" className="size-5 brightness-0 invert" />
                  ) : (
                    <CalendarIcon className="size-5 text-white" />
                  )}
                </div>

                {/* Title & Subtitle */}
                <div className="min-w-0 flex-1">
                  <Input
                    value={newEventTitle}
                    onChange={(e) => setNewEventTitle(e.target.value)}
                    placeholder="Product demo with FinPay"
                    className="h-6 border-none shadow-none text-sm font-bold p-0 focus-visible:ring-0 bg-transparent placeholder:text-muted-foreground/60 text-foreground"
                    autoFocus
                  />
                  <p className="text-xs text-muted-foreground mt-0.5 capitalize">
                    {newEventDate ? format(parseISO(`${newEventDate}T12:00:00`), "dd MMM", { locale: ptBR }) : "Hoje"}, {newEventStartTime}
                  </p>
                </div>
              </div>

              {/* Right: Avatar Stack & Close */}
              <div className="flex items-center gap-2 shrink-0">
                <div className="flex items-center -space-x-2 overflow-hidden py-1">
                  {newEventParticipants.slice(0, 3).map((name, idx) => (
                    <div
                      key={idx}
                      className="inline-flex size-6 items-center justify-center rounded-full border-2 border-card bg-muted text-[10px] font-bold text-foreground shadow-2xs ring-1 ring-border/40 uppercase"
                      title={name}
                    >
                      {name.charAt(0)}
                    </div>
                  ))}
                  {newEventParticipants.length > 3 && (
                    <div className="inline-flex size-6 items-center justify-center rounded-full border-2 border-card bg-muted text-[9px] font-bold text-muted-foreground">
                      +{newEventParticipants.length - 3}
                    </div>
                  )}
                </div>

                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setCreateEventOpen(false)}
                  className="size-7 rounded-lg text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="size-4" />
                </Button>
              </div>
            </div>
          </div>

          <form onSubmit={handleCreateEvent} className="p-4 space-y-2.5 text-xs">
            {/* Row 1: Data (Lateral) */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-muted-foreground font-medium shrink-0">
                <CalendarIcon className="size-3.5" />
                <span>Data</span>
              </div>
              <Input
                type="date"
                value={newEventDate}
                onChange={(e) => setNewEventDate(e.target.value)}
                className="h-7 text-xs font-medium rounded-lg border border-border/80 bg-muted/30 px-2 py-1 w-auto font-sans shadow-2xs"
              />
            </div>

            {/* Row 2: Horário (Lateral) */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-muted-foreground font-medium shrink-0">
                <Clock className="size-3.5" />
                <span>Horário</span>
              </div>
              <div className="flex items-center gap-1.5 font-mono text-xs">
                <Input
                  type="time"
                  value={newEventStartTime}
                  onChange={(e) => setNewEventStartTime(e.target.value)}
                  className="h-7 w-18 px-1.5 font-mono text-xs rounded-lg border border-border/80 bg-muted/30 shadow-2xs"
                />
                <span className="text-muted-foreground text-[10px]">às</span>
                <Input
                  type="time"
                  value={newEventEndTime}
                  onChange={(e) => setNewEventEndTime(e.target.value)}
                  className="h-7 w-18 px-1.5 font-mono text-xs rounded-lg border border-border/80 bg-muted/30 shadow-2xs"
                />
                <span className="text-muted-foreground text-[11px] font-sans">
                  ({createDurationText})
                </span>
              </div>
            </div>

            {/* Row 3: Plataforma (Lateral: Reunião | Meet | Teams | Presencial) */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-muted-foreground font-medium shrink-0">
                <Link2 className="size-3.5" />
                <span>Plataforma</span>
              </div>
              <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-0.5 shadow-2xs">
                {[
                  { key: "microsoft_teams" as VideoPlatform, label: "Teams", icon: "/logos/microsoft-teams.svg" },
                  { key: "google_meet" as VideoPlatform, label: "Meet", icon: "/logos/google-meet.svg" },
                  { key: "none" as VideoPlatform, label: "Presencial", icon: null },
                ].map((item) => {
                  const isSelected = newEventPlatform === item.key
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setNewEventPlatform(item.key)}
                      className={cn(
                        "inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer",
                        isSelected
                          ? item.key === "microsoft_teams"
                            ? "bg-indigo-600 text-white shadow-2xs"
                            : item.key === "google_meet"
                            ? "bg-blue-600 text-white shadow-2xs"
                            : "bg-primary text-primary-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
                      )}
                    >
                      {item.icon ? (
                        <img
                          src={item.icon}
                          alt={item.label}
                          className={cn("size-3.5 object-contain", isSelected && "brightness-0 invert")}
                        />
                      ) : (
                        <CalendarIcon className="size-3.5" />
                      )}
                      <span>{item.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Row 4: Notificação (Lateral) */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-muted-foreground font-medium shrink-0">
                <Bell className="size-3.5" />
                <span>Notificação</span>
              </div>
              <div className="rounded-lg border border-border/80 bg-muted/30 px-2.5 py-1 text-xs font-medium text-foreground shadow-2xs">
                30 minutos antes
              </div>
            </div>

            {/* Row 5: Gravação (Lateral) */}
            <div className="flex items-center justify-between gap-3 pt-0.5">
              <div className="flex items-center gap-2 text-muted-foreground font-medium shrink-0">
                <Video className="size-3.5" />
                <span>Gravação</span>
              </div>
              <div className="flex items-center gap-2">
                <span className={cn("text-[11px] font-semibold", newEventRecording ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground")}>
                  {newEventRecording ? "On" : "Off"}
                </span>
                <Switch
                  checked={newEventRecording}
                  onCheckedChange={setNewEventRecording}
                  className="scale-85 data-[state=checked]:bg-emerald-500 cursor-pointer"
                />
              </div>
            </div>

            {/* Row 6: AI Notetaking (Lateral) */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-muted-foreground font-medium shrink-0">
                <Sparkles className="size-3.5 text-amber-500" />
                <span>AI Notetaking</span>
              </div>
              <div className="flex items-center gap-2">
                <span className={cn("text-[11px] font-semibold", newEventAiNotetaking ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground")}>
                  {newEventAiNotetaking ? "On" : "Off"}
                </span>
                <Switch
                  checked={newEventAiNotetaking}
                  onCheckedChange={setNewEventAiNotetaking}
                  className="scale-85 data-[state=checked]:bg-emerald-500 cursor-pointer"
                />
              </div>
            </div>

            {/* Row 7: Categoria (Lateral) */}
            <div className="flex items-center justify-between gap-3 pt-0.5">
              <div className="flex items-center gap-2 text-muted-foreground font-medium shrink-0">
                <Layers className="size-3.5" />
                <span>Categoria</span>
              </div>
              <Select value={newEventCategory} onValueChange={setNewEventCategory}>
                <SelectTrigger className="h-7 w-auto min-w-[150px] text-xs font-mono rounded-lg border-border/80 bg-muted/40 shadow-2xs">
                  <SelectValue placeholder="Selecione a categoria" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="meetings">Reuniões & Alinhamentos</SelectItem>
                  <SelectItem value="tasks">Prazos de Tarefas</SelectItem>
                  <SelectItem value="product">Produto & Operações</SelectItem>
                  <SelectItem value="marketing">Marketing & Growth</SelectItem>
                  <SelectItem value="finance">Financeiro & Fiscal</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Participantes */}
            <div className="pt-2 border-t border-border/50 space-y-2">
              <p className="text-xs font-semibold text-foreground tracking-tight">
                Participantes ({newEventParticipants.length})
              </p>
              <div className="flex items-center gap-1.5 flex-wrap">
                {newEventParticipants.map((name) => (
                  <div
                    key={name}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/30 pl-1 pr-1.5 py-0.5 text-xs font-medium text-foreground shadow-2xs"
                  >
                    <div className="size-4.5 rounded-full bg-primary/15 text-primary flex items-center justify-center text-[9px] font-bold uppercase">
                      {name.charAt(0)}
                    </div>
                    <span className="text-[11px] truncate max-w-[110px]">{name}</span>
                    <button
                      type="button"
                      onClick={() => setNewEventParticipants(prev => prev.filter(n => n !== name))}
                      className="size-3.5 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center cursor-pointer"
                    >
                      <X className="size-2.5" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    const promptName = prompt("Nome do participante ou email:")
                    if (promptName && promptName.trim() && !newEventParticipants.includes(promptName.trim())) {
                      setNewEventParticipants(prev => [...prev, promptName.trim()])
                    }
                  }}
                  className="size-6 rounded-full border border-dashed border-border hover:border-primary/50 text-muted-foreground hover:text-primary flex items-center justify-center text-xs cursor-pointer transition-colors shadow-2xs"
                  title="Adicionar participante"
                >
                  <UserPlus className="size-3" />
                </button>
              </div>
            </div>

            {/* Pauta & Descrição */}
            <div className="pt-2 border-t border-border/50 space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Pauta & Descrição (Opcional)</label>
              <Textarea
                value={newEventDescription}
                onChange={(e) => setNewEventDescription(e.target.value)}
                placeholder="Objetivo da reunião, tópicos de discussão ou contexto..."
                className="min-h-16 resize-none text-xs rounded-xl"
              />
            </div>

            <DialogFooter className="pt-3 border-t border-border flex items-center justify-between">
              <Button type="button" variant="outline" size="sm" onClick={() => setCreateEventOpen(false)} className="text-xs">
                Cancelar
              </Button>
              <Button type="submit" size="sm" disabled={!newEventTitle.trim()} className="text-xs font-semibold shadow-2xs">
                Criar Evento
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── DIALOG DE SINCRONIZAÇÃO (MICROSOFT TEAMS & GOOGLE WORKSPACE) ── */}
      <Dialog open={syncIntegrationsOpen} onOpenChange={setSyncIntegrationsOpen}>
        <DialogContent className="max-w-lg border-border bg-card text-foreground">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-semibold">
              <RefreshCw className="size-4 text-primary" /> Integrações de Videoconferência & Agenda
            </DialogTitle>
            <DialogDescription className="text-xs">
              Conecte suas contas corporativas (@animoshop.com.br) para rastrear compromissos e agendar chamadas no Microsoft Teams e Google Meet.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3.5 py-2">
            {/* Card Microsoft Teams / 365 */}
            <div className="flex items-center justify-between rounded-xl border border-border bg-card p-4 shadow-2xs">
              <div className="flex items-start gap-3">
                <div className="flex size-9 items-center justify-center rounded-lg border border-indigo-500/30 bg-indigo-500/10 p-1.5">
                  <img src="/logos/microsoft-teams.svg" alt="Microsoft Teams" className="size-5 object-contain" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-foreground">Microsoft 365 / Teams</h4>
                  <p className="text-[11px] text-muted-foreground">Sincroniza reuniões do Teams e Outlook da AnimoShop</p>
                  {msStatus?.connected ? (
                    <span className="mt-1 inline-flex items-center gap-1 font-mono text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                      <Check className="size-3" /> Conectado ({msStatus.email || "Microsoft Graph"})
                    </span>
                  ) : (
                    <span className="mt-1 inline-flex items-center gap-1 font-mono text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                      <CircleAlert className="size-3" /> Requer conexão via Entra ID
                    </span>
                  )}
                </div>
              </div>

              <Button
                variant={msStatus?.connected ? "outline" : "default"}
                size="sm"
                onClick={handleSyncTeams}
                disabled={isSyncingTeams}
                className={cn(
                  "gap-1.5 text-xs font-semibold border-border cursor-pointer",
                  !msStatus?.connected && "bg-indigo-600 hover:bg-indigo-700 text-white shadow-2xs",
                )}
              >
                {isSyncingTeams ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : msStatus?.connected ? (
                  <RefreshCw className="size-3.5" />
                ) : (
                  <ExternalLink className="size-3.5" />
                )}
                {msStatus?.connected ? "Sincronizar" : "Conectar Microsoft 365"}
              </Button>
            </div>

            {/* Card Google Workspace / Meet */}
            <div className="flex items-center justify-between rounded-xl border border-border bg-card p-4 shadow-2xs">
              <div className="flex items-start gap-3">
                <div className="flex size-9 items-center justify-center rounded-lg border border-blue-500/30 bg-blue-500/10 p-1.5">
                  <img src="/logos/google-meet.svg" alt="Google Meet" className="size-5 object-contain" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-foreground">Google Workspace / Meet</h4>
                  <p className="text-[11px] text-muted-foreground">Prepare a conexão com o Google Calendar e Google Meet</p>
                  <span className="mt-1 inline-flex items-center gap-1 font-mono text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                    <CircleAlert className="size-3" /> Integração pendente
                  </span>
                </div>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={handleSyncGoogle}
                disabled={isSyncingGoogle}
                className="gap-1.5 text-xs font-semibold border-border cursor-pointer"
              >
                {isSyncingGoogle ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
                Atualizar calendário
              </Button>
            </div>
          </div>

          <div className="rounded-lg bg-muted/40 p-2.5 text-[11px] text-muted-foreground border border-border flex items-center justify-between">
            <span>Última sincronização completa:</span>
            <span className="font-mono font-medium text-foreground">{lastSyncTime}</span>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setSyncIntegrationsOpen(false)}>
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── WORK ITEM EDITOR SHEET (QUANDO CLICAR EM UMA TAREFA) ── */}
      <WorkItemEditor
        item={editorItem}
        initialStatus={editorItem?.status ?? "todo"}
        initialScope={editorItem?.visibility_scope ?? "personal"}
        teams={teamsQuery.data ?? []}
        tagDefinitions={workTagsQuery.data ?? []}
        statusCounts={{}}
        open={editorOpen}
        onOpenChange={setEditorOpen}
      />

      {/* ── MEETING PREVIEW CARD (MODAL EXECUTIVO DE DETALHES DE REUNIÃO) ── */}
      <MeetingPreviewCard
        entry={previewEntry}
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        onEdit={(entry) => {
          setNewEventTitle(entry.title)
          setNewEventDate(entry.start_at.slice(0, 10))
          setNewEventStartTime(entry.start_at.slice(11, 16) || "10:00")
          setNewEventEndTime(entry.end_at.slice(11, 16) || "10:30")
          setNewEventDescription(entry.description || "")
          setNewEventPlatform(entry.platform || "microsoft_teams")
          setCreateEventOpen(true)
        }}
        onDelete={() => {
          toast.success("Evento removido da agenda.")
          refetchCalendar()
        }}
      />
    </div>
  )
}
