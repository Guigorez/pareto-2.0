"use client"

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react"
import Link from "next/link"
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Play,
  Plus,
} from "lucide-react"

import { buildTarefasHref } from "@/app/tarefas/tarefas-url"
import { useUserContext } from "@/context/UserContext"
import { cn } from "@/lib/utils"
import type {
  DashboardResponse,
  DailyMetricPoint,
  KPISeries,
} from "@/types/dashboard"

import { AuroraWorkBanner, AuroraWorkFocusButton } from "./AuroraWorkBanner"
import {
  AURORA_TASK_AREA_LABELS,
  AuroraNewTaskDialog,
  type AuroraNewTaskDialogValues,
} from "./AuroraNewTaskDialog"
import styles from "./AuroraHomePage.module.css"
import { startFocusSession } from "./focus-session-store"
import type { AuroraChannel, AuroraTask } from "./types"
import {
  auroraFormatTime,
  auroraTodayKey,
  useAuroraPeopleMap,
  useAuroraWorkspace,
} from "./use-aurora-work"
import {
  AURORA_COMMERCIAL_MONTH_SHORT,
  commercialDateKey,
  commercialMonthFromKey,
  commercialMonthLabel,
  isFutureCommercialMonth,
  previousCommercialMonth,
  useAuroraHomeCommercial,
  type AuroraCommercialMonth,
} from "./use-aurora-home-commercial"

/* -------------------------------------------------------------------------- */
/*  Commercial metrics and trend chart                                        */
/* -------------------------------------------------------------------------- */

type MetricId = "faturamento" | "pedidos" | "margem"
type DeltaTone = "positive" | "negative" | "neutral"
type DeltaDirection = "up" | "down" | "flat"

interface CommercialMetric {
  id: MetricId
  label: string
  nowText: string
  beforeText: string
  nowValue: number | null
  beforeValue: number | null
  delta: {
    text: string
    tone: DeltaTone
    direction: DeltaDirection
  } | null
  isCurrency: boolean
  isPercent: boolean
}

interface DailySeriesPoint {
  date: string
  value: number
}

const COMMERCIAL_METRICS: ReadonlyArray<{ id: MetricId; label: string }> = [
  { id: "faturamento", label: "Faturamento" },
  { id: "pedidos", label: "Pedidos" },
  { id: "margem", label: "Margem" },
]

const PLOT_VIEWBOX_WIDTH = 600
const PLOT_VIEWBOX_HEIGHT = 130
const PLOT_BASELINE_Y = 126
const PLOT_TOP_Y = 5
const PLOT_MIDDLE_Y = 65
const PLOT_BOTTOM_Y = 125

interface ChartPoint {
  x: number
  y: number
  xPercent: number
  yPercent: number
  date: string
  value: number
}

interface CommercialChart {
  axisLabels: [string, string, string]
  dateAxisLabels: string[]
  axisMax: number
  linePoints: ChartPoint[]
  linePath: string
  areaPath: string
  comparisonPath: string | null
  comparisonPoints: ChartPoint[]
}

const PT_BR_NUMBER_FORMATTERS = new Map<number, Intl.NumberFormat>()
const PT_BR_CURRENCY_BRL_FORMATTER = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const PT_BR_ORDERS_FORMATTER = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 })
const PT_BR_MAX_ONE_DIGIT_FORMATTER = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 })
const PT_BR_COMPACT_FORMATTER = new Intl.NumberFormat("pt-BR", {
  notation: "compact",
  maximumFractionDigits: 1,
})
const DATE_TIME_FORMATTERS = new Map<string, Intl.DateTimeFormat>()

function ptBrNumberFormatter(digits: number): Intl.NumberFormat {
  let formatter = PT_BR_NUMBER_FORMATTERS.get(digits)
  if (!formatter) {
    formatter = new Intl.NumberFormat("pt-BR", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    })
    PT_BR_NUMBER_FORMATTERS.set(digits, formatter)
  }
  return formatter
}

function ptBrDateTimeFormatter(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}:${JSON.stringify(options)}`
  let formatter = DATE_TIME_FORMATTERS.get(key)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, options)
    DATE_TIME_FORMATTERS.set(key, formatter)
  }
  return formatter
}

function formatPtNumber(value: number, digits: number): string {
  return ptBrNumberFormatter(digits).format(value)
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function formatCurrencyBRL(value: number): string {
  return PT_BR_CURRENCY_BRL_FORMATTER.format(value)
}

function formatOrders(value: number): string {
  return PT_BR_ORDERS_FORMATTER.format(value)
}

function formatMarginPercent(value: number): string {
  return `${formatPtNumber(value, 1)}%`
}

function formatMetricValue(value: number, metricId: MetricId): string {
  if (metricId === "faturamento") return formatCurrencyBRL(value)
  if (metricId === "pedidos") return formatOrders(value)
  return formatMarginPercent(value)
}

function computeDelta(
  nowValue: number | null,
  beforeValue: number | null,
  isPercent: boolean,
): CommercialMetric["delta"] {
  if (nowValue === null || beforeValue === null) return null
  if (isPercent) {
    // Margins are already expressed in percentage points by /sales/dashboard.
    const diff = nowValue - beforeValue
    if (Math.abs(diff) < 0.05) {
      return { text: "0 p.p.", tone: "neutral", direction: "flat" }
    }
    return {
      text: `${formatPtNumber(Math.abs(diff), 1)} p.p.`,
      tone: diff > 0 ? "positive" : "negative",
      direction: diff > 0 ? "up" : "down",
    }
  }
  if (beforeValue === 0) return null
  const percent = ((nowValue - beforeValue) / Math.abs(beforeValue)) * 100
  if (Math.abs(percent) < 0.05) {
    return { text: "0,0%", tone: "neutral", direction: "flat" }
  }
  return {
    text: `${formatPtNumber(Math.abs(percent), 1)}%`,
    tone: percent > 0 ? "positive" : "negative",
    direction: percent > 0 ? "up" : "down",
  }
}

function buildCommercialMetrics(data: DashboardResponse | null): CommercialMetric[] {
  const kpis = data?.kpis
  const previousKpis = data?.previous?.kpis
  return COMMERCIAL_METRICS.map(({ id, label }) => {
    const isPercent = id === "margem"
    const isCurrency = id === "faturamento"
    let nowValue: number | null
    let beforeValue: number | null
    if (id === "faturamento") {
      nowValue = finiteNumber(kpis?.total_revenue)
      beforeValue = finiteNumber(previousKpis?.total_revenue)
    } else if (id === "pedidos") {
      nowValue = finiteNumber(kpis?.total_orders)
      beforeValue = finiteNumber(previousKpis?.total_orders)
    } else {
      nowValue = finiteNumber(kpis?.gross_margin_percent)
      beforeValue = finiteNumber(previousKpis?.gross_margin_percent)
    }
    const nowText = nowValue === null ? "—" : formatMetricValue(nowValue, id)
    const beforeText = beforeValue === null ? "—" : formatMetricValue(beforeValue, id)
    return {
      id,
      label,
      nowText,
      beforeText,
      nowValue,
      beforeValue,
      delta: computeDelta(nowValue, beforeValue, isPercent),
      isCurrency,
      isPercent,
    }
  })
}

function normaliseSeriesDate(value: string): string {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(String(value ?? ""))
  return match ? match[1] : ""
}

function toSeriesPoints(
  raw: ReadonlyArray<DailyMetricPoint> | null | undefined,
): DailySeriesPoint[] {
  if (!raw || raw.length === 0) return []
  return raw
    .map((point) => ({
      date: normaliseSeriesDate(point.date),
      value: Number(point.value),
    }))
    .filter((point) => Boolean(point.date) && Number.isFinite(point.value))
    .sort((left, right) => left.date.localeCompare(right.date))
}

/**
 * /sales/dashboard does not expose a daily margin series. Derive it from the
 * real daily fields it does return: (revenue - orders * average_cost) / revenue.
 */
function buildMarginSeries(series: KPISeries | null | undefined): DailySeriesPoint[] {
  if (!series) return []
  const revenueSeries = toSeriesPoints(series.total_revenue)
  const ordersByDate = new Map(
    toSeriesPoints(series.total_orders).map((point) => [point.date, point.value]),
  )
  const averageCostByDate = new Map(
    toSeriesPoints(series.average_cost).map((point) => [point.date, point.value]),
  )
  const points: DailySeriesPoint[] = []
  for (const point of revenueSeries) {
    if (point.value <= 0) continue
    const orders = ordersByDate.get(point.date) ?? 0
    if (orders <= 0) continue
    const averageCost = averageCostByDate.get(point.date) ?? 0
    const grossProfit = point.value - orders * averageCost
    points.push({
      date: point.date,
      value: (grossProfit / point.value) * 100,
    })
  }
  return points
}

function seriesForMetric(
  series: KPISeries | null | undefined,
  metricId: MetricId,
): DailySeriesPoint[] {
  if (!series) return []
  if (metricId === "faturamento") return toSeriesPoints(series.total_revenue)
  if (metricId === "pedidos") return toSeriesPoints(series.total_orders)
  return buildMarginSeries(series)
}

function niceStepCeil(value: number): number {
  if (value <= 0) return 0
  const magnitude = 10 ** Math.floor(Math.log10(value))
  const normalised = value / magnitude
  const nice =
    normalised <= 1 ? 1 : normalised <= 2 ? 2 : normalised <= 2.5 ? 2.5 : normalised <= 5 ? 5 : 10
  return nice * magnitude
}

function formatAxisValue(
  value: number,
  metric: Pick<CommercialMetric, "isCurrency" | "isPercent">,
): string {
  if (value === 0) return "0"
  if (metric.isPercent) return `${formatPtNumber(value, Number.isInteger(value) ? 0 : 1)}%`
  if (metric.isCurrency) {
    if (Math.abs(value) >= 1000) {
      return PT_BR_COMPACT_FORMATTER.format(value)
    }
    return formatPtNumber(value, 0)
  }
  return PT_BR_MAX_ONE_DIGIT_FORMATTER.format(value)
}

function buildAxis(metric: CommercialMetric, maxValue: number, minValue: number) {
  if (maxValue <= 0) return null
  let top: number
  if (metric.isPercent) {
    top = Math.ceil(maxValue / 2) * 2
  } else if (metric.isCurrency) {
    top = niceStepCeil(maxValue)
  } else {
    top = Math.ceil(maxValue / 10) * 10
  }
  if (top <= 0) return null
  const bottom = minValue < 0 ? -niceStepCeil(Math.abs(minValue)) : 0
  if (top <= bottom) return null
  const mid = (top + bottom) / 2
  return {
    axisMax: top,
    axisMin: bottom,
    labels: [
      formatAxisValue(top, metric),
      formatAxisValue(mid, metric),
      formatAxisValue(bottom, metric),
    ] as [string, string, string],
  }
}

function buildChartPoints(
  points: DailySeriesPoint[],
  axisMin: number,
  axisMax: number,
): ChartPoint[] {
  const count = points.length
  const axisRange = axisMax - axisMin
  return points.map((point, index) => {
    const x =
      count <= 1 ? PLOT_VIEWBOX_WIDTH : (index / (count - 1)) * PLOT_VIEWBOX_WIDTH
    const ratio = axisRange > 0 ? (point.value - axisMin) / axisRange : 0
    const y = PLOT_BASELINE_Y - ratio * (PLOT_BASELINE_Y - PLOT_TOP_Y)
    return {
      x,
      y,
      xPercent: (x / PLOT_VIEWBOX_WIDTH) * 100,
      yPercent: (y / PLOT_VIEWBOX_HEIGHT) * 100,
      date: point.date,
      value: point.value,
    }
  })
}

function formatChartDate(dateKey: string, options: Intl.DateTimeFormatOptions): string {
  const [year, month, day] = dateKey.split("-").map(Number)
  if (!year || !month || !day) return dateKey
  return ptBrDateTimeFormatter("pt-BR", {
    ...options,
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)))
}

function buildDateAxisLabels(points: DailySeriesPoint[], maxLabels = 4): string[] {
  const count = points.length
  if (count === 0) return []
  if (count === 1) {
    return [formatChartDate(points[0].date, { day: "2-digit", month: "2-digit" })]
  }
  const labelCount = Math.min(maxLabels, count)
  const indexes = new Set<number>()
  for (let index = 0; index < labelCount; index += 1) {
    indexes.add(Math.round((index * (count - 1)) / (labelCount - 1)))
  }
  return [...indexes]
    .sort((left, right) => left - right)
    .map((index) =>
      formatChartDate(points[index].date, { day: "2-digit", month: "2-digit" }),
    )
}

function smoothPath(points: ChartPoint[]): string {
  if (points.length === 0) return ""
  if (points.length === 1) return `M${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`
  let path = `M${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`
  for (let index = 0; index < points.length - 1; index += 1) {
    const p0 = points[index - 1] ?? points[index]
    const p1 = points[index]
    const p2 = points[index + 1]
    const p3 = points[index + 2] ?? p2
    const cp1x = p1.x + (p2.x - p0.x) / 6
    const cp1y = p1.y + (p2.y - p0.y) / 6
    const cp2x = p2.x - (p3.x - p1.x) / 6
    const cp2y = p2.y - (p3.y - p1.y) / 6
    path += ` C${cp1x.toFixed(1)} ${cp1y.toFixed(1)} ${cp2x.toFixed(1)} ${cp2y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`
  }
  return path
}

function buildCommercialChart(
  points: DailySeriesPoint[],
  comparisonPoints: DailySeriesPoint[],
  metric: CommercialMetric,
): CommercialChart | null {
  if (points.length === 0) return null
  const values = [...points, ...comparisonPoints]
    .map((point) => point.value)
    .filter((value) => Number.isFinite(value))
  if (values.length === 0) return null
  const maxValue = Math.max(...values, 0)
  const minValue = Math.min(...values, 0)
  if (maxValue <= 0) return null
  const axis = buildAxis(metric, maxValue, minValue)
  if (!axis) return null

  const linePoints = buildChartPoints(points, axis.axisMin, axis.axisMax)
  const linePath = smoothPath(linePoints)
  const firstPoint = linePoints[0]
  const lastPoint = linePoints[linePoints.length - 1]
  const areaPath =
    linePoints.length > 1
      ? `${linePath} L${lastPoint.x.toFixed(1)} ${PLOT_BASELINE_Y} L${firstPoint.x.toFixed(1)} ${PLOT_BASELINE_Y} Z`
      : ""
  const comparisonChartPoints =
    comparisonPoints.length > 0
      ? buildChartPoints(comparisonPoints, axis.axisMin, axis.axisMax)
      : []

  return {
    axisLabels: axis.labels,
    dateAxisLabels: buildDateAxisLabels(points),
    axisMax: axis.axisMax,
    linePoints,
    linePath,
    areaPath,
    comparisonPath:
      comparisonChartPoints.length > 0 ? smoothPath(comparisonChartPoints) : null,
    comparisonPoints: comparisonChartPoints,
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/* -------------------------------------------------------------------------- */
/*  Task areas                                                                */
/* -------------------------------------------------------------------------- */

type TaskAreaKey =
  | "sop"
  | "finance"
  | "imports"
  | "ops"
  | "sales"
  | "ads"
  | "admin"
  | "work"

const TASK_AREA_META: Record<TaskAreaKey, { label: string; color: string }> = {
  sop: { label: "S&OP", color: "#9282e4" },
  finance: { label: "Financeiro", color: "#3daf90" },
  imports: { label: "Importações", color: "#528cce" },
  ops: { label: "Operações", color: "#cd749b" },
  sales: { label: "Comercial", color: "#7753d9" },
  ads: { label: "Central de Ads", color: "#ed8a67" },
  admin: { label: "Administração", color: "#7753d9" },
  work: { label: "Trabalho", color: "#7753d9" },
}

function deriveTaskArea(
  task: AuroraTask,
  channelsById: Map<string, AuroraChannel>,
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

function initialsFromName(name?: string | null): string {
  if (!name) return "—"
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "—"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function taskTimeLabel(task: AuroraTask): string {
  if (task.dueTime) return task.dueTime
  if (task.dueDate && task.dueDate.length > 10) {
    const formatted = auroraFormatTime(task.dueDate)
    if (formatted) return formatted
  }
  return "-"
}

/* -------------------------------------------------------------------------- */
/*  Page                                                                      */
/* -------------------------------------------------------------------------- */

export function AuroraHomePage() {
  const { currentUser } = useUserContext()
  const { channels, people, tasks, viewer, actions, isLoading } =
    useAuroraWorkspace()
  const peopleMap = useAuroraPeopleMap(people)
  const rawGradientId = useId()
  const gradientId = `aurora-home-tint-${rawGradientId.replace(/[^a-zA-Z0-9_-]/g, "")}`

  const [now, setNow] = useState(() => new Date())
  const timezone = currentUser?.timezone || "America/Sao_Paulo"
  const todayKey = commercialDateKey(now, timezone)
  const currentMonth = useMemo(
    () => commercialMonthFromKey(todayKey),
    [todayKey],
  )
  const [chosenMonth, setChosenMonth] = useState<AuroraCommercialMonth | null>(
    null,
  )
  const [monthMenuOpen, setMonthMenuOpen] = useState(false)
  const [pickerYear, setPickerYear] = useState<number | null>(null)
  const [selectedMetric, setSelectedMetric] = useState(0)
  const [hoverIndex, setHoverIndex] = useState<number | null>(null)
  const [taskDialogOpen, setTaskDialogOpen] = useState(false)
  const monthPickerRef = useRef<HTMLDivElement>(null)

  const selection = useMemo(() => {
    const desired = chosenMonth ?? currentMonth
    return isFutureCommercialMonth(desired, currentMonth) ? currentMonth : desired
  }, [chosenMonth, currentMonth])
  const visiblePickerYear = pickerYear ?? selection.year

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!monthMenuOpen) return
    function handlePointerDown(event: PointerEvent) {
      if (
        monthPickerRef.current &&
        !monthPickerRef.current.contains(event.target as Node)
      ) {
        setMonthMenuOpen(false)
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMonthMenuOpen(false)
    }
    document.addEventListener("pointerdown", handlePointerDown)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [monthMenuOpen])

  const today = auroraTodayKey()

  const hour = Number(
    ptBrDateTimeFormatter("en", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: timezone,
    }).format(now),
  )
  const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite"
  const firstName = (
    viewer.shortName ||
    currentUser?.nickname ||
    currentUser?.name ||
    "você"
  )
    .trim()
    .split(/\s+/)[0]
  const rawDayLabel = ptBrDateTimeFormatter("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: timezone,
  }).format(now)
  const dayLabel = rawDayLabel.charAt(0).toUpperCase() + rawDayLabel.slice(1)

  const commercial = useAuroraHomeCommercial(now, selection)
  const commercialData = commercial.data
  const commercialMetrics = useMemo(
    () => buildCommercialMetrics(commercialData),
    [commercialData],
  )

  const isCommercialLoading = commercial.isLoading
  const hasSalesInPeriod = commercialData
    ? (finiteNumber(commercialData.kpis?.total_revenue) ?? 0) > 0 ||
      (finiteNumber(commercialData.kpis?.total_orders) ?? 0) > 0
    : false
  const commercialLoadFailed =
    !isCommercialLoading && commercial.isError && !commercialData

  const activeMetric = commercialMetrics[selectedMetric] ?? commercialMetrics[0]

  const chart = useMemo<CommercialChart | null>(() => {
    if (!activeMetric || !commercialData) return null
    const currentSeries = seriesForMetric(
      commercialData.kpi_series,
      activeMetric.id,
    )
    const comparisonSeries = seriesForMetric(
      commercialData.previous?.kpi_series,
      activeMetric.id,
    )
    return buildCommercialChart(currentSeries, comparisonSeries, activeMetric)
  }, [activeMetric, commercialData])

  const hoverPoint =
    chart && hoverIndex !== null ? chart.linePoints[hoverIndex] ?? null : null

  const channelsById = useMemo(
    () => new Map(channels.map((channel) => [channel.id, channel])),
    [channels],
  )

  const areaByTask = useMemo(() => {
    const map = new Map<string, TaskAreaKey>()
    for (const task of tasks) {
      map.set(task.id, deriveTaskArea(task, channelsById))
    }
    return map
  }, [channelsById, tasks])

  const todayOrOpenTasks = useMemo(() => {
    const filtered = tasks.filter((task) => {
      if (task.dueDate === today) return true
      if (task.status !== "done" && task.dueDate && task.dueDate < today) {
        return true
      }
      return false
    })
    return filtered.sort((a, b) =>
      Number(a.status === "done") - Number(b.status === "done") ||
      (a.dueDate ?? "").localeCompare(b.dueDate ?? "") ||
      (a.dueTime || "24:00").localeCompare(b.dueTime || "24:00", "pt-BR", {
        numeric: true,
      }),
    )
  }, [tasks, today])

  const openDayTasks = useMemo(
    () => todayOrOpenTasks.filter((task) => task.status !== "done"),
    [todayOrOpenTasks],
  )

  const nextFocusTask =
    openDayTasks[0] ?? tasks.find((task) => task.status !== "done") ?? null

  function startFocus(task: AuroraTask) {
    const areaKey = areaByTask.get(task.id) ?? "work"
    startFocusSession({
      taskId: task.id,
      title: task.title,
      areaLabel: TASK_AREA_META[areaKey].label,
      durationMinutes: 25,
    })
  }

  function handleStartFocus() {
    if (nextFocusTask) {
      startFocus(nextFocusTask)
      return
    }
    startFocusSession({
      taskId: "focus-livre",
      title: "Sessão de foco",
      areaLabel: "Meu dia",
      durationMinutes: 25,
    })
  }

  function handleToggleTask(task: AuroraTask) {
    actions.updateTask(task.id, {
      status: task.status === "done" ? "todo" : "done",
    })
  }

  function handleCreateTask(values: AuroraNewTaskDialogValues) {
    const created = actions.createTask({
      title: values.title,
      description: values.description,
      status: "todo",
      priority: "medium",
      assigneeId: values.assigneeId || null,
      dueDate: values.date || null,
      dueTime: values.time || null,
      origin: { kind: "manual", label: AURORA_TASK_AREA_LABELS[values.area] },
    })
    if (!created) return
    setTaskDialogOpen(false)
  }

  function toggleMonthMenu() {
    if (monthMenuOpen) {
      setMonthMenuOpen(false)
      return
    }
    setPickerYear(selection.year)
    setMonthMenuOpen(true)
  }

  function shiftPickerYear(delta: number) {
    const base = pickerYear ?? selection.year
    setPickerYear(Math.min(base + delta, currentMonth.year))
  }

  function selectMonth(month: number) {
    const next = { year: visiblePickerYear, month }
    if (isFutureCommercialMonth(next, currentMonth)) return
    setChosenMonth(next)
    setMonthMenuOpen(false)
    setHoverIndex(null)
  }

  function handlePlotPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!chart || chart.linePoints.length === 0) return
    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width <= 0) return
    const ratio = clamp((event.clientX - rect.left) / rect.width, 0, 1)
    const nextIndex = Math.round(ratio * (chart.linePoints.length - 1))
    setHoverIndex(nextIndex)
  }

  const avatarUrl = currentUser?.avatar?.trim() || null
  const selectionLabel = commercialMonthLabel(selection.year, selection.month)
  const monthShort = `${selectionLabel.slice(0, 3)} ${selection.year}`
  const previousSelection = previousCommercialMonth(selection)
  const comparisonLabel = commercialMonthLabel(
    previousSelection.year,
    previousSelection.month,
  )
  const showLegend = Boolean(chart?.comparisonPath)
  const hoverComparisonPoint =
    chart && hoverPoint
      ? (chart.comparisonPoints.find(
          (point) => point.date.slice(8, 10) === hoverPoint.date.slice(8, 10),
        ) ?? null)
      : null
  const hoverDateLabel = hoverPoint
    ? formatChartDate(hoverPoint.date, { day: "numeric", month: "long" })
    : ""
  const middlePoint = chart
    ? chart.linePoints[Math.floor((chart.linePoints.length - 1) / 2)]
    : null
  const lastPoint = chart
    ? chart.linePoints[chart.linePoints.length - 1]
    : null

  return (
    <div className={styles.page}>
      <AuroraWorkBanner
        scene="inicio"
        layout="home"
        eyebrow={dayLabel}
        title={
          <>
            {greeting}, <em>{firstName}.</em>
          </>
        }
        primaryAction={
          <AuroraWorkFocusButton
            type="button"
            onClick={handleStartFocus}
            title={
              nextFocusTask
                ? `Iniciar foco em ${nextFocusTask.title}`
                : "Iniciar sessão de foco"
            }
          >
            Iniciar foco
          </AuroraWorkFocusButton>
        }
      />

      <div className={styles.content}>
        <section
          className={styles.summary}
          aria-labelledby="aurora-home-commercial-title"
        >
          <div className={styles.sectionHead}>
            <Link
              id="aurora-home-commercial-title"
              href="/vendas"
              className={styles.sectionTitle}
              title="Abrir comercial"
            >
              <span>Visão comercial</span>
              <ArrowUpRight
                className={styles.sectionTitleIcon}
                size={16}
                strokeWidth={2}
                aria-hidden="true"
              />
            </Link>
            <div className={styles.push} />
            <div className={styles.sectionControls}>
              {showLegend ? (
                <span className={cn(styles.legend, styles.headerLegend)}>
                  <span className={styles.legendDash} aria-hidden="true" />
                  {comparisonLabel}
                </span>
              ) : null}
              <div className={styles.monthPicker} ref={monthPickerRef}>
                <button
                  type="button"
                  className={styles.filterButton}
                  onClick={toggleMonthMenu}
                  aria-haspopup="dialog"
                  aria-expanded={monthMenuOpen}
                  aria-label={`Selecionar mês — ${selectionLabel}`}
                  title="Selecionar mês"
                >
                  <CalendarDays
                    className={styles.filterButtonIcon}
                    size={14}
                    aria-hidden="true"
                  />
                  <span className={styles.fullMonth}>{selectionLabel}</span>
                  <span className={styles.shortMonth}>{monthShort}</span>
                  <ChevronDown size={14} aria-hidden="true" />
                </button>
                {monthMenuOpen ? (
                  <div
                    className={styles.monthMenu}
                    role="dialog"
                    aria-label="Selecionar mês e ano"
                  >
                    <div className={styles.monthMenuHeader}>
                      <button
                        type="button"
                        className={styles.yearNavButton}
                        onClick={() => shiftPickerYear(-1)}
                        aria-label="Ano anterior"
                        title="Ano anterior"
                      >
                        <ChevronLeft size={15} aria-hidden="true" />
                      </button>
                      <span className={styles.yearLabel} aria-live="polite">
                        {visiblePickerYear}
                      </span>
                      <button
                        type="button"
                        className={styles.yearNavButton}
                        onClick={() => shiftPickerYear(1)}
                        disabled={visiblePickerYear >= currentMonth.year}
                        aria-label="Próximo ano"
                        title="Próximo ano"
                      >
                        <ChevronRight size={15} aria-hidden="true" />
                      </button>
                    </div>
                    <div className={styles.monthGrid}>
                      {AURORA_COMMERCIAL_MONTH_SHORT.map((label, index) => {
                        const month = index + 1
                        const active =
                          selection.year === visiblePickerYear &&
                          selection.month === month
                        const future = isFutureCommercialMonth(
                          { year: visiblePickerYear, month },
                          currentMonth,
                        )
                        return (
                          <button
                            key={label}
                            type="button"
                            className={cn(
                              styles.monthOption,
                              active && styles.monthOptionActive,
                            )}
                            aria-pressed={active}
                            disabled={future}
                            title={commercialMonthLabel(
                              visiblePickerYear,
                              month,
                            )}
                            onClick={() => selectMonth(month)}
                          >
                            {label}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          <div
            className={styles.metrics}
            role="group"
            aria-label="Indicadores comerciais"
          >
            {isCommercialLoading
              ? COMMERCIAL_METRICS.map(({ id, label }, index) => (
                  <div
                    key={id}
                    className={styles.metric}
                    style={{ "--stagger": index } as CSSProperties}
                  >
                    <span className={styles.metricLabel}>{label}</span>
                    <span className={styles.metricNumber}>
                      <span
                        className={cn(
                          styles.skeletonValue,
                          index > 0 && styles.skeletonValueShort,
                        )}
                        aria-hidden="true"
                      />
                    </span>
                  </div>
                ))
              : commercialMetrics.map((metric, index) => {
                  const selected = index === selectedMetric
                  const displayValue = metric.nowText
                  const showDelta = metric.delta !== null
                  const delta = metric.delta
                  return (
                    <button
                      key={metric.id}
                      type="button"
                      className={styles.metric}
                      style={{ "--stagger": index } as CSSProperties}
                      aria-pressed={selected}
                      title={`Exibir ${metric.label.toLowerCase()} no comparativo`}
                      onClick={() => { setSelectedMetric(index); setHoverIndex(null) }}
                    >
                      <span className={styles.metricLabel}>
                        {selected ? (
                          <span
                            className={styles.metricDot}
                            aria-hidden="true"
                          />
                        ) : null}
                        {metric.label}
                      </span>
                      <span className={styles.metricNumber}>
                        <span className={styles.metricAmount} data-long={displayValue.length > 13}>
                          {displayValue}
                        </span>
                        {showDelta && delta ? (
                          <span
                            className={cn(
                              styles.deltaPill,
                              delta.tone === "positive"
                                ? styles.deltaPositive
                                : delta.tone === "negative"
                                  ? styles.deltaNegative
                                  : styles.deltaNeutral,
                            )}
                          >
                            {delta.direction === "up" ? (
                              <ArrowUpRight
                                size={12}
                                strokeWidth={2.2}
                                aria-hidden="true"
                              />
                            ) : delta.direction === "down" ? (
                              <ArrowDownRight
                                size={12}
                                strokeWidth={2.2}
                                aria-hidden="true"
                              />
                            ) : (
                              <ArrowRight
                                size={12}
                                strokeWidth={2.2}
                                aria-hidden="true"
                              />
                            )}
                            <span>{delta.text}</span>
                          </span>
                        ) : null}
                      </span>
                    </button>
                  )
                })}
          </div>

          {isCommercialLoading ? (
            <div
              className={styles.skeletonPlot}
              role="status"
              aria-label="Carregando indicadores comerciais"
            />
          ) : chart && activeMetric ? (
            <div className={styles.plot}>
              <div className={styles.labels} aria-hidden="true">
                <span
                  style={{
                    top: `${(PLOT_TOP_Y / PLOT_VIEWBOX_HEIGHT) * 100}%`,
                  }}
                >
                  {chart.axisLabels[0]}
                </span>
                <span
                  style={{
                    top: `${(PLOT_MIDDLE_Y / PLOT_VIEWBOX_HEIGHT) * 100}%`,
                  }}
                >
                  {chart.axisLabels[1]}
                </span>
                <span
                  style={{
                    top: `${(PLOT_BOTTOM_Y / PLOT_VIEWBOX_HEIGHT) * 100}%`,
                  }}
                >
                  {chart.axisLabels[2]}
                </span>
              </div>
              <div
                className={styles.plotArea}
                onPointerMove={handlePlotPointerMove}
                onPointerLeave={event => {
                  if (event.pointerType !== "touch") setHoverIndex(null)
                }}
              >
                <svg
                  viewBox="0 0 600 130"
                  preserveAspectRatio="none"
                  className={styles.plotSvg}
                  role="img"
                  aria-label={`${activeMetric.label} — ${selectionLabel}`}
                >
                  <defs>
                    <linearGradient id={gradientId} x2="0" y2="1">
                      <stop
                        stopColor="var(--aurora-purple, #7753d9)"
                        stopOpacity="0.27"
                      />
                      <stop
                        offset="1"
                        stopColor="var(--aurora-purple, #7753d9)"
                        stopOpacity="0.012"
                      />
                    </linearGradient>
                  </defs>
                  <path
                    d={`M0 ${PLOT_TOP_Y}H600M0 ${PLOT_MIDDLE_Y}H600M0 ${PLOT_BOTTOM_Y}H600`}
                    className={styles.guide}
                  />
                  {chart.areaPath ? (
                    <path
                      d={chart.areaPath}
                      fill={`url(#${gradientId})`}
                    />
                  ) : null}
                  {chart.comparisonPath ? (
                    <path
                      d={chart.comparisonPath}
                      className={styles.previousLine}
                    />
                  ) : null}
                  <path
                    d={chart.linePath}
                    className={styles.trendLine}
                    pathLength={1}
                  />
                  {hoverPoint ? (
                    <line
                      x1={hoverPoint.x}
                      y1="0"
                      x2={hoverPoint.x}
                      y2={PLOT_BASELINE_Y}
                      className={styles.hoverGuide}
                    />
                  ) : null}
                </svg>

                {middlePoint && !hoverPoint ? (
                  <span
                    className={styles.annotation}
                    style={{
                      left: `${middlePoint.xPercent}%`,
                      top: `${middlePoint.yPercent}%`,
                    }}
                    aria-hidden="true"
                  >
                    <span
                      className={styles.annotationAvatar}
                      style={
                        avatarUrl
                          ? undefined
                          : { backgroundColor: viewer.color || "#7753d9" }
                      }
                    >
                      {avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={avatarUrl} alt="" />
                      ) : (
                        viewer.initials
                      )}
                    </span>
                  </span>
                ) : null}

                {lastPoint ? (
                  <span
                    className={styles.lastPoint}
                    style={{
                      left: `${lastPoint.xPercent}%`,
                      top: `${lastPoint.yPercent}%`,
                    }}
                    aria-hidden="true"
                  />
                ) : null}

                {hoverPoint ? (
                  <>
                    <span
                      className={styles.hoverPoint}
                      style={{
                        left: `${hoverPoint.xPercent}%`,
                        top: `${hoverPoint.yPercent}%`,
                      }}
                      aria-hidden="true"
                    />
                    <div
                      className={styles.tooltip}
                      style={{
                        "--point-x": `${clamp(hoverPoint.xPercent, 14, 86)}%`,
                        top: `${hoverPoint.yPercent}%`,
                      } as CSSProperties}
                      aria-hidden="true"
                    >
                      <div className={styles.tooltipDate}>
                        {hoverDateLabel} · {activeMetric.label}
                      </div>
                      <div className={styles.tooltipValue}>
                        {formatMetricValue(hoverPoint.value, activeMetric.id)}
                      </div>
                      {hoverComparisonPoint ? (
                        <div className={styles.tooltipCompare}>
                          {comparisonLabel} ·{" "}
                          {formatMetricValue(
                            hoverComparisonPoint.value,
                            activeMetric.id,
                          )}
                        </div>
                      ) : null}
                    </div>
                  </>
                ) : null}

                <div className={styles.axis} aria-hidden="true">
                  {chart.dateAxisLabels.map((label, index) => (
                    <span key={`${label}-${index}`}>{label}</span>
                  ))}
                </div>
                <input
                  type="range"
                  className={styles.chartSlider}
                  aria-label={`Consultar ${activeMetric.label.toLowerCase()} por dia`}
                  min={0}
                  max={chart.linePoints.length - 1}
                  value={hoverIndex ?? chart.linePoints.length - 1}
                  aria-valuetext={hoverPoint
                    ? `${hoverDateLabel}, ${formatMetricValue(hoverPoint.value, activeMetric.id)}`
                    : lastPoint ? `${lastPoint.date}, ${formatMetricValue(lastPoint.value, activeMetric.id)}` : undefined}
                  onChange={event => setHoverIndex(event.currentTarget.valueAsNumber)}
                  onFocus={() => setHoverIndex(index => index ?? chart.linePoints.length - 1)}
                  onBlur={() => setHoverIndex(null)}
                  onPointerDown={event => {
                    event.currentTarget.focus({ preventScroll: true })
                  }}
                  onKeyDown={event => { if (event.key === "Escape") event.currentTarget.blur() }}
                />
              </div>
            </div>
          ) : commercialLoadFailed ? (
            <div className={styles.emptyPlot} role="status">
              <span>Não foi possível carregar os dados comerciais.</span>
              <span style={{ fontSize: 12 }}>
                Verifique a conexão e tente novamente.
              </span>
              <button
                type="button"
                className={styles.retryButton}
                onClick={() => void commercial.refetch()}
                disabled={commercial.isFetching}
              >
                {commercial.isFetching ? "Tentando…" : "Tentar novamente"}
              </button>
            </div>
          ) : !commercial.canView && commercial.ready ? (
            <div className={styles.emptyPlot} role="status">
              <span>Sem acesso aos dados comerciais.</span>
              <span style={{ fontSize: 12 }}>
                Seu perfil não tem permissão para visualizar o módulo
                Comercial.
              </span>
            </div>
          ) : commercialData && !hasSalesInPeriod ? (
            <div className={styles.emptyPlot} role="status">
              <span>Sem vendas registradas no período.</span>
              <span style={{ fontSize: 12 }}>
                Os indicadores aparecem quando houver vendas registradas em{" "}
                {selectionLabel.toLowerCase()}.
              </span>
            </div>
          ) : (
            <div className={styles.emptyPlot} role="status">
              <span>Sem série diária para este indicador no período.</span>
              <span style={{ fontSize: 12 }}>
                Selecione outro indicador ou outro mês para ver a curva.
              </span>
            </div>
          )}
          {showLegend && chart && !isCommercialLoading && !commercialLoadFailed && hasSalesInPeriod && (
            <div className={styles.chartKey}>
              <span className={styles.legend}><span className={styles.legendLine} />{selectionLabel}</span>
              <span className={styles.legend}><span className={styles.legendDash} />{comparisonLabel}</span>
            </div>
          )}
        </section>

        <section
          className={styles.priorities}
          aria-labelledby="aurora-home-my-day-title"
        >
          <div className={styles.sectionHead}>
            <Link
              id="aurora-home-my-day-title"
              href="/tarefas/meu-dia"
              className={styles.sectionTitle}
              title="Abrir Meu dia"
            >
              <span>Meu dia</span>
              <span
                className={styles.countBadge}
                aria-label={`${openDayTasks.length} tarefas abertas hoje`}
              >
                {openDayTasks.length}
              </span>
            </Link>
            <div className={styles.push} />
            <button
              type="button"
              className={styles.addTaskButton}
              onClick={() => setTaskDialogOpen(true)}
              aria-haspopup="dialog"
            >
              <Plus size={16} aria-hidden="true" />
              <span>Nova tarefa</span>
            </button>
          </div>


          {isLoading && tasks.length === 0 ? (
            <p className={styles.emptyTasks} role="status">
              Carregando tarefas…
            </p>
          ) : todayOrOpenTasks.length === 0 ? (
            <p className={styles.emptyTasks}>
              Nenhuma tarefa pendente para hoje. Use “Nova tarefa” para
              adicionar uma.
            </p>
          ) : (
            <div className={styles.taskList}>
              {todayOrOpenTasks.map((task, index) => {
                const done = task.status === "done"
                const areaKey = areaByTask.get(task.id) ?? "work"
                const areaMeta = TASK_AREA_META[areaKey]
                const assignee =
                  (task.assigneeId ? peopleMap.get(task.assigneeId) : undefined) ??
                  (task.assigneeName
                    ? people.find((person) => person.name === task.assigneeName)
                    : undefined)
                const assigneeName =
                  assignee?.name || task.assigneeName || "Sem responsável"
                const timeLabel = taskTimeLabel(task)
                return (
                  <div
                    key={task.id}
                    className={cn(
                      styles.taskRow,
                      done && styles.taskRowDone,
                    )}
                    style={{ "--stagger": index } as CSSProperties}
                    data-task-id={task.id}
                  >
                    <button
                      type="button"
                      className={styles.checkButton}
                      onClick={() => handleToggleTask(task)}
                      aria-label={
                        done
                          ? `Reabrir tarefa: ${task.title}`
                          : `Concluir tarefa: ${task.title}`
                      }
                      aria-pressed={done}
                    >
                      {done ? (
                        <Check size={12} strokeWidth={3} aria-hidden="true" />
                      ) : null}
                    </button>
                    <Link
                      href={buildTarefasHref({ tab: "tarefas", taskId: task.id })}
                      className={styles.taskTitle}
                    >
                      {task.title}
                    </Link>
                    <button
                      type="button"
                      className={styles.taskFocusBtn}
                      onClick={() => startFocus(task)}
                      title={`Focar em ${task.title}`}
                      aria-label={`Iniciar foco em ${task.title}`}
                    >
                      <Play
                        size={14}
                        fill="currentColor"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                    </button>
                    <span
                      className={styles.taskArea}
                      title={areaMeta.label}
                    >
                      <span
                        className={styles.taskAreaDot}
                        style={{ backgroundColor: areaMeta.color }}
                        aria-hidden="true"
                      />
                      {areaMeta.label}
                    </span>
                    <span
                      className={styles.taskTime}
                      title={
                        timeLabel === "—"
                          ? "Sem horário definido"
                          : `Horário: ${timeLabel}`
                      }
                    >
                      {timeLabel}
                    </span>
                    <span
                      className={styles.taskAvatar}
                      style={{
                        backgroundColor: assignee?.color || "#8a8696",
                      }}
                      title={assigneeName}
                      aria-label={assigneeName}
                    >
                      {avatarUrl && (task.assigneeId || assignee?.id) === viewer.id ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={avatarUrl} alt="" />
                      ) : (
                        assignee?.initials || initialsFromName(assigneeName)
                      )}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      <AuroraNewTaskDialog
        open={taskDialogOpen}
        onOpenChange={setTaskDialogOpen}
        people={people}
        defaultAssigneeId={viewer.id}
        defaultDate={today}
        onSubmit={handleCreateTask}
      />
      </div>
    </div>
  )
}
