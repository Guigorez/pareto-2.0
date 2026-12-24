"use client"

import { PersonPhoto } from "./PersonPhoto"
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react"
import { createPortal } from "react-dom"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Boxes,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CircleDashed,
  CircleDot,
  Clock3,
  Columns3,
  Ellipsis,
  Landmark,
  List,
  ListChecks,
  ListFilter,
  ListTodo,
  Megaphone,
  MessageSquare,
  Pencil,
  Play,
  Plus,
  Search,
  Settings2,
  Ship,
  Store,
  Table2,
  Trash2,
  Truck,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react"
import { toast } from "sonner"
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type Transition,
} from "framer-motion"

import { AURORA_EASE } from "@/components/aurora/AuroraMotion"
import { cn } from "@/lib/utils"

import { AuroraTaskDetailDialog, type AuroraTaskDetailLink } from "./AuroraTaskDetailDialog"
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
import { TaskCoverIllustration, type TaskCoverVariant } from "./AuroraWorkVisuals"
import styles from "./AuroraTasksWorkspace.module.css"
import { resolveMobileLane, shouldStartCardDrag } from "./AuroraTasksWorkspace.mobile"
import { startFocusSession } from "./focus-session-store"
import type {
  AuroraChannel,
  AuroraPerson,
  AuroraTask,
  AuroraTaskPriority,
  AuroraTaskStatus,
} from "./types"
import {
  auroraTodayKey,
  useAuroraPeopleMap,
  useAuroraWorkspace,
} from "./use-aurora-work"

type AuroraTaskView = "board" | "table" | "list"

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
  cover: TaskCoverVariant | null
}

const AREA_ORDER: TaskAreaKey[] = [
  "sop",
  "finance",
  "imports",
  "ops",
  "sales",
  "ads",
  "admin",
  "work",
]

const AREA_META: Record<TaskAreaKey, TaskAreaMeta> = {
  sop: { label: "S&OP", icon: Boxes, color: "#9282e4", cover: "sop" },
  finance: { label: "Financeiro", icon: Landmark, color: "#3daf90", cover: "financeiro" },
  imports: { label: "Importações", icon: Ship, color: "#528cce", cover: "importacoes" },
  ops: { label: "Operações", icon: Truck, color: "#cd749b", cover: null },
  sales: { label: "Comercial", icon: Store, color: "#7753d9", cover: null },
  ads: { label: "Central de Ads", icon: Megaphone, color: "#ed8a67", cover: null },
  admin: { label: "Administração", icon: Settings2, color: "#7753d9", cover: null },
  work: { label: "Trabalho", icon: ListTodo, color: "#7753d9", cover: null },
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

const ALL_STATUSES: AuroraTaskStatus[] = ["todo", "doing", "waiting", "done"]

/** A click only becomes a drag after this many pixels, so taps still open the card. */
const CARD_DRAG_THRESHOLD = 6

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  )
}

interface CardDragSession {
  task: AuroraTask
  areaKey: TaskAreaKey
  pointerId: number
  source: HTMLElement
  startX: number
  startY: number
  offsetX: number
  offsetY: number
  zoom: number
  started: boolean
}

interface DragGhostState {
  task: AuroraTask
  areaKey: TaskAreaKey
  dueText: string
  width: number
  height: number
  zoom: number
  x: number
  y: number
}

interface AreaMenuPosition {
  left: number
  top: number
  zoom: number
  maxHeight: number
}

/**
 * The desktop shell applies its fit scale through the CSS `zoom` property. Portals
 * live outside that zoomed subtree, so they need the factor both for sizing and
 * for translating viewport coordinates back into their own layout space.
 */
function resolveAuroraZoom(element: HTMLElement | null): number {
  if (typeof window === "undefined") return 1
  const rootValue = Number.parseFloat(
    window
      .getComputedStyle(document.documentElement)
      .getPropertyValue("--aurora-shell-zoom"),
  )
  if (Number.isFinite(rootValue) && rootValue > 0 && rootValue !== 1) {
    return rootValue
  }
  if (element) {
    const rect = element.getBoundingClientRect()
    if (rect.width > 0 && element.offsetWidth > 0) {
      const ratio = rect.width / element.offsetWidth
      if (Number.isFinite(ratio) && ratio > 0.5 && ratio < 3) return ratio
    }
  }
  return Number.isFinite(rootValue) && rootValue > 0 ? rootValue : 1
}

function laneStatusAt(clientX: number, clientY: number): AuroraTaskStatus | null {
  if (typeof document === "undefined") return null
  const element = document.elementFromPoint(clientX, clientY)
  const lane = element?.closest<HTMLElement>("[data-lane]")
  const value = lane?.dataset.lane
  if (!value || !(ALL_STATUSES as string[]).includes(value)) return null
  return value as AuroraTaskStatus
}

function autoScrollLane(lane: HTMLElement | null, clientY: number) {
  const scroller = lane?.querySelector<HTMLElement>("[data-lane-cards]")
  if (!scroller || scroller.scrollHeight <= scroller.clientHeight) return
  const rect = scroller.getBoundingClientRect()
  const edge = Math.min(48, rect.height / 4)
  const step = 12
  if (clientY < rect.top + edge) {
    scroller.scrollTop = Math.max(0, scroller.scrollTop - step)
  } else if (clientY > rect.bottom - edge) {
    scroller.scrollTop = Math.min(scroller.scrollHeight, scroller.scrollTop + step)
  }
}

function setDocumentCardDrag(active: boolean) {
  if (typeof document === "undefined") return
  if (active) {
    document.body.dataset.auroraCardDrag = "true"
    document.body.style.userSelect = "none"
    return
  }
  delete document.body.dataset.auroraCardDrag
  document.body.style.userSelect = ""
}

interface StatusMeta {
  label: string
  icon: LucideIcon
  laneClass: string
  stageClass: string
}

const STATUS_META: Record<AuroraTaskStatus, StatusMeta> = {
  todo: {
    label: "A fazer",
    icon: CircleDashed,
    laneClass: styles.laneTodo,
    stageClass: styles.stageTodo,
  },
  doing: {
    label: "Em andamento",
    icon: CircleDot,
    laneClass: styles.laneDoing,
    stageClass: styles.stageDoing,
  },
  waiting: {
    label: "Aguardando",
    icon: Clock3,
    laneClass: styles.laneWaiting,
    stageClass: styles.stageWaiting,
  },
  done: {
    label: "Concluído",
    icon: CircleCheck,
    laneClass: styles.laneDone,
    stageClass: styles.stageDone,
  },
}

const VIEW_OPTIONS: ReadonlyArray<{
  id: AuroraTaskView
  label: string
  icon: LucideIcon
}> = [
  { id: "board", label: "Quadro", icon: Columns3 },
  { id: "table", label: "Tabela", icon: Table2 },
  { id: "list", label: "Lista", icon: List },
]

const PRIORITY_RANK: Record<AuroraTaskPriority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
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
  if (/opera[cç]|expedi|pedido|entrega|estoque|log[ií]st|romaneio|doca/.test(haystack)) {
    return "ops"
  }
  if (/comercial|venda|cliente|proposta|negocia/.test(haystack)) return "sales"
  if (/admin|geral|configura/.test(haystack)) return "admin"
  return "work"
}

const CARD_DATE_FORMATTER = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "short",
})

function formatCardDate(task: AuroraTask): string {
  if (!task.dueDate) return "Sem prazo"
  const dateKey = task.dueDate.slice(0, 10)
  let when = dateKey
  if (dateKey === auroraTodayKey()) {
    when = "Hoje"
  } else {
    const parsed = new Date(`${dateKey}T12:00:00`)
    if (!Number.isNaN(parsed.getTime())) {
      when = CARD_DATE_FORMATTER.format(parsed)
        .replace(" de ", " ")
        .replace(".", "")
    }
  }
  return task.dueTime ? `${when} · ${task.dueTime}` : when
}

function taskChecklistProgress(task: AuroraTask): { done: number; total: number } | null {
  const steps = task.steps ?? []
  if (steps.length === 0) return null
  const total = steps.length
  const valid = (task.checked ?? []).filter(
    (index) => Number.isInteger(index) && index >= 0 && index < total,
  )
  return { done: new Set(valid).size, total }
}

function taskHasMessageSource(task: AuroraTask): boolean {
  return Boolean(task.messageId || task.origin.messageId)
}

function PersonAvatar({
  person,
  size = "sm",
}: {
  person?: AuroraPerson | null
  size?: "xs" | "sm" | "md"
}) {
  const dimension =
    size === "md"
      ? "size-6 text-[9px]"
      : size === "xs"
        ? "size-[21px] text-[8px]"
        : "size-[23px] text-[8px]"
  if (!person) {
    return (
      <span
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-full border border-dashed border-border text-muted-foreground",
          dimension,
        )}
        title="Sem responsável"
      >
        <UserRound className="size-2.5" aria-hidden="true" />
      </span>
    )
  }
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ring-1 ring-black/5 dark:ring-white/10",
        dimension,
      )}
      style={{ backgroundColor: person.color }}
      title={person.name}
    >
      <PersonPhoto src={person?.avatarUrl}>{person.initials}</PersonPhoto>
    </span>
  )
}

function AreaInline({ areaKey }: { areaKey: TaskAreaKey }) {
  const meta = AREA_META[areaKey]
  const Icon = meta.icon
  return (
    <span className={styles.areaInline}>
      <Icon
        className="size-3.5 shrink-0"
        style={{ color: meta.color }}
        aria-hidden="true"
      />
      <span className={styles.areaInlineLabel}>{meta.label}</span>
    </span>
  )
}

interface OriginLink {
  href?: string
  onOpen?: () => void
}

function revealCardMenu(menu: HTMLDivElement | null) {
  if (menu?.closest("[data-lane]")) {
    menu.scrollIntoView({ block: "nearest" })
  }
}

function TaskMenu({
  task,
  hasCover,
  className,
  originLink,
  onEdit,
  onFocus,
  onMove,
  onDelete,
  onClose,
}: {
  task: AuroraTask
  hasCover: boolean
  className?: string
  originLink: OriginLink
  onEdit: () => void
  onFocus: () => void
  onMove: (status: AuroraTaskStatus) => void
  onDelete: () => void
  onClose: () => void
}) {
  return (
    <div
      className={cn(
        styles.cardMenu,
        hasCover && styles.cardMenuWithCover,
        className,
      )}
      role="menu"
      aria-label={`Ações da tarefa ${task.title}`}
      data-task-menu
      ref={revealCardMenu}
    >
      <button
        type="button"
        role="menuitem"
        className={styles.cardMenuItem}
        onClick={() => {
          onEdit()
          onClose()
        }}
      >
        <Pencil className="size-3.5" aria-hidden="true" />
        Editar tarefa
      </button>
      <button
        type="button"
        role="menuitem"
        className={styles.cardMenuItem}
        onClick={() => {
          onFocus()
          onClose()
        }}
      >
        <Play className="size-3.5" aria-hidden="true" />
        Iniciar foco
      </button>
      {originLink.href ? (
        <Link
          href={originLink.href}
          role="menuitem"
          className={styles.cardMenuItem}
          onClick={onClose}
        >
          <MessageSquare className="size-3.5" aria-hidden="true" />
          Abrir origem
        </Link>
      ) : originLink.onOpen ? (
        <button
          type="button"
          role="menuitem"
          className={styles.cardMenuItem}
          onClick={() => {
            originLink.onOpen?.()
            onClose()
          }}
        >
          <MessageSquare className="size-3.5" aria-hidden="true" />
          Abrir origem
        </button>
      ) : null}
      <div className={styles.cardMenuDivider} role="separator" />
      <p className={styles.cardMenuSectionLabel}>Mover para</p>
      {ALL_STATUSES.filter((status) => status !== task.status).map((status) => {
        const meta = STATUS_META[status]
        const Icon = meta.icon
        return (
          <button
            key={status}
            type="button"
            role="menuitem"
            className={styles.cardMenuItem}
            onClick={() => {
              onMove(status)
              onClose()
            }}
          >
            <Icon className="size-3.5" aria-hidden="true" />
            {meta.label}
          </button>
        )
      })}
      <div className={styles.cardMenuDivider} role="separator" />
      <button
        type="button"
        role="menuitem"
        className={cn(styles.cardMenuItem, styles.cardMenuItemDanger)}
        onClick={() => {
          onDelete()
          onClose()
        }}
      >
        <Trash2 className="size-3.5" aria-hidden="true" />
        Excluir tarefa
      </button>
    </div>
  )
}

export function AuroraTasksWorkspace({
  initialTaskId = null,
  originHref,
  onOpenChannel,
}: {
  initialTaskId?: string | null
  originHref?: (task: AuroraTask, channelSlug: string | null) => string | null
  onOpenChannel?: (channelSlug: string, messageId?: string | null) => void
}) {
  const router = useRouter()
  const { tasks, people, channels, actions, viewer } = useAuroraWorkspace()
  const peopleMap = useAuroraPeopleMap(people)
  const taskById = useMemo(() => new Map(tasks.map((task) => [task.id, task])), [tasks])
  const reducedMotion = useReducedMotion()
  const collapseTransition: Transition = reducedMotion
    ? { duration: 0 }
    : { duration: 0.32, ease: AURORA_EASE }

  const [view, setView] = useState<AuroraTaskView>("board")
  const [search, setSearch] = useState("")
  const deferredSearch = useDeferredValue(search)
  const [areaFilter, setAreaFilter] = useState<"all" | TaskAreaKey>("all")
  const [onlyMine, setOnlyMine] = useState(false)
  const [folded, setFolded] = useState<Set<AuroraTaskStatus>>(() => new Set())
  const [areaMenuOpen, setAreaMenuOpen] = useState(false)
  const [areaMenuPosition, setAreaMenuPosition] = useState<AreaMenuPosition | null>(null)
  const [openMenuTaskId, setOpenMenuTaskId] = useState<string | null>(null)
  const [statusMenuTaskId, setStatusMenuTaskId] = useState<string | null>(null)
  const [mobileLaneChoice, setMobileLaneChoice] = useState<{
    key: string
    status: AuroraTaskStatus
  } | null>(null)
  const [dragTaskId, setDragTaskId] = useState<string | null>(null)
  const [dragOverStatus, setDragOverStatus] = useState<AuroraTaskStatus | null>(null)
  const [dragGhost, setDragGhost] = useState<DragGhostState | null>(null)
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null)
  const [editTaskId, setEditTaskId] = useState<string | null>(null)
  const [createStatus, setCreateStatus] = useState<AuroraTaskStatus | null>(null)

  const areaWrapRef = useRef<HTMLDivElement | null>(null)
  const mobileLaneNavRef = useRef<HTMLDivElement | null>(null)
  const dragGhostRef = useRef<HTMLDivElement | null>(null)
  const dragSessionRef = useRef<CardDragSession | null>(null)
  const dragCleanupRef = useRef<(() => void) | null>(null)
  const suppressCardClickRef = useRef(false)
  const suppressClickTimerRef = useRef<number | null>(null)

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

  const areaOptions = useMemo(() => {
    const present = AREA_ORDER.filter((key) =>
      tasks.some((task) => areaByTask.get(task.id) === key),
    )
    if (areaFilter !== "all" && !present.includes(areaFilter)) {
      return [...present, areaFilter]
    }
    return present
  }, [areaByTask, areaFilter, tasks])

  const updateAreaMenuPosition = useCallback(() => {
    const wrap = areaWrapRef.current
    if (!wrap || typeof window === "undefined") return
    const rect = wrap.getBoundingClientRect()
    const zoom = resolveAuroraZoom(wrap)
    const gap = 6
    const top = Math.max(
      8,
      Math.min(rect.bottom + gap, window.innerHeight - 96 * zoom - 8),
    )
    const menuWidth = 210 * zoom
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - menuWidth - 8))
    setAreaMenuPosition({
      left,
      top,
      zoom,
      maxHeight: Math.max(96, (window.innerHeight - top - 8) / zoom),
    })
  }, [])

  const filteredTasks = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase()
    return tasks
      .filter((task) => {
        if (onlyMine && task.assigneeId !== viewer.id) return false
        const taskArea = areaByTask.get(task.id) ?? "work"
        if (areaFilter !== "all" && taskArea !== areaFilter) return false
        if (query) {
          const assignee = task.assigneeId ? peopleMap.get(task.assigneeId) : undefined
          const haystack = [
            task.title,
            task.description,
            task.origin.label,
            AREA_META[taskArea].label,
            assignee?.name ?? task.assigneeName ?? "",
          ]
            .join(" ")
            .toLowerCase()
          if (!haystack.includes(query)) return false
        }
        return true
      })
      .toSorted((a, b) => {
        if (a.status === "done" && b.status !== "done") return 1
        if (b.status === "done" && a.status !== "done") return -1
        if (a.dueDate && b.dueDate) {
          if (a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate)
          const byTime = (a.dueTime ?? "99:99").localeCompare(b.dueTime ?? "99:99")
          if (byTime) return byTime
        }
        if (a.dueDate && !b.dueDate) return -1
        if (!a.dueDate && b.dueDate) return 1
        return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
      })
  }, [areaByTask, areaFilter, deferredSearch, onlyMine, peopleMap, tasks, viewer.id])

  const hasWaiting = useMemo(
    () => tasks.some((task) => task.status === "waiting"),
    [tasks],
  )

  const laneStatuses = useMemo<AuroraTaskStatus[]>(() => {
    return hasWaiting ? ["todo", "doing", "waiting", "done"] : ["todo", "doing", "done"]
  }, [hasWaiting])

  const initialTask = initialTaskId ? taskById.get(initialTaskId) : undefined
  const mobileLaneKey = `${initialTaskId ?? ""}:${initialTask?.status ?? ""}`
  const activeLane = resolveMobileLane(
    (mobileLaneChoice?.key === mobileLaneKey ? mobileLaneChoice.status : null) ??
      initialTask?.status ??
      "todo",
    laneStatuses,
  )

  function selectMobileLane(status: AuroraTaskStatus) {
    setMobileLaneChoice({ key: mobileLaneKey, status })
  }

  const hasFilters = Boolean(search.trim()) || areaFilter !== "all" || onlyMine

  const bannerAvatars = useMemo<AuroraWorkBannerAvatar[]>(() => {
    const source = (people.length > 0 ? people : [viewer]).slice(0, 3)
    return source.map((person) => ({
      name: person.name,
      initials: person.initials,
      src: person.avatarUrl,
      color: person.color,
    }))
  }, [people, viewer])

  useEffect(() => {
    if (!openMenuTaskId && !areaMenuOpen && !statusMenuTaskId) return

    function handlePointerDown(event: PointerEvent) {
      const target = event.target instanceof Element ? event.target : null
      if (
        openMenuTaskId &&
        !target?.closest("[data-task-menu], [data-task-menu-trigger]")
      ) {
        setOpenMenuTaskId(null)
      }
      if (
        statusMenuTaskId &&
        !target?.closest("[data-status-menu], [data-status-menu-trigger]")
      ) {
        setStatusMenuTaskId(null)
      }
      if (areaMenuOpen && !target?.closest("[data-area-menu]")) {
        setAreaMenuOpen(false)
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpenMenuTaskId(null)
        setStatusMenuTaskId(null)
        setAreaMenuOpen(false)
      }
    }

    document.addEventListener("pointerdown", handlePointerDown)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [areaMenuOpen, openMenuTaskId, statusMenuTaskId])

  useEffect(() => {
    if (!initialTaskId) return
    const escaped = initialTaskId.replace(/["\\]/g, "\\$&")
    const node = document.querySelector(`[data-task-id="${escaped}"]`)
    if (node instanceof HTMLElement) {
      node.scrollIntoView({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        block: "center",
      })
    }
  }, [initialTaskId, view])

  useEffect(() => {
    if (!areaMenuOpen) return
    updateAreaMenuPosition()
    const handleViewportChange = () => updateAreaMenuPosition()
    window.addEventListener("resize", handleViewportChange)
    window.addEventListener("scroll", handleViewportChange, true)
    return () => {
      window.removeEventListener("resize", handleViewportChange)
      window.removeEventListener("scroll", handleViewportChange, true)
    }
  }, [areaMenuOpen, updateAreaMenuPosition])

  useEffect(() => {
    const nav = mobileLaneNavRef.current
    if (!nav || nav.clientWidth === 0) return
    const activeTab = nav.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
    if (!activeTab) return
    const targetLeft = activeTab.offsetLeft - nav.clientWidth / 2 + activeTab.offsetWidth / 2
    nav.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    })
  }, [activeLane, view])

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.()
      dragCleanupRef.current = null
      if (suppressClickTimerRef.current !== null) {
        window.clearTimeout(suppressClickTimerRef.current)
        suppressClickTimerRef.current = null
      }
      setDocumentCardDrag(false)
    }
  }, [])

  function openChannel(channelSlug: string, messageId?: string | null) {
    if (onOpenChannel) {
      onOpenChannel(channelSlug, messageId ?? null)
      return
    }
    const params = new URLSearchParams({ tab: "colaboracao", canal: channelSlug })
    if (messageId) params.set("mensagem", messageId)
    router.push(`/tarefas?${params.toString()}`)
  }

  function resolveOriginLink(task: AuroraTask): OriginLink {
    const channelId = task.origin.channelId ?? task.channelId ?? null
    const slug = channelId ? channelSlugById.get(channelId) ?? null : null
    const messageId = task.origin.messageId ?? task.messageId ?? null

    if (originHref) {
      const href = originHref(task, slug)
      if (href) return { href }
    }
    if (task.origin.href?.startsWith("/")) return { href: task.origin.href }
    if (slug && onOpenChannel) {
      return { onOpen: () => openChannel(slug, messageId) }
    }
    if (slug) {
      const params = new URLSearchParams({ tab: "colaboracao", canal: slug })
      if (messageId) params.set("mensagem", messageId)
      return { href: `/tarefas?${params.toString()}` }
    }
    return {}
  }

  function clearFilters() {
    setSearch("")
    setAreaFilter("all")
    setOnlyMine(false)
  }

  function toggleFold(status: AuroraTaskStatus) {
    setFolded((prev) => {
      const next = new Set(prev)
      if (next.has(status)) next.delete(status)
      else next.add(status)
      return next
    })
  }

  function moveTask(taskId: string, status: AuroraTaskStatus) {
    const task = taskById.get(taskId)
    if (!task || task.status === status) return
    actions.updateTask(taskId, { status })
    selectMobileLane(status)
    setFolded((prev) => {
      if (!prev.has(status)) return prev
      const next = new Set(prev)
      next.delete(status)
      return next
    })
  }

  function detachCardDragListeners() {
    dragCleanupRef.current?.()
    dragCleanupRef.current = null
  }

  function finishCardDrag() {
    const session = dragSessionRef.current
    dragSessionRef.current = null
    detachCardDragListeners()
    if (session?.started) {
      try {
        if (session.source.hasPointerCapture(session.pointerId)) {
          session.source.releasePointerCapture(session.pointerId)
        }
      } catch {
        // The browser may already have released capture (e.g. pointercancel).
      }
      if (suppressClickTimerRef.current !== null) {
        window.clearTimeout(suppressClickTimerRef.current)
      }
      suppressClickTimerRef.current = window.setTimeout(() => {
        suppressCardClickRef.current = false
        suppressClickTimerRef.current = null
      }, 320)
    }
    setDragTaskId(null)
    setDragOverStatus(null)
    setDragGhost(null)
    setDocumentCardDrag(false)
  }

  function beginCardDrag(
    event: ReactPointerEvent<HTMLButtonElement>,
    task: AuroraTask,
  ) {
    if (event.button !== 0 || !event.isPrimary || !shouldStartCardDrag(event.pointerType)) return
    const source = event.currentTarget.closest<HTMLElement>("[data-task-id]")
    if (!source) return
    const rect = source.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return

    if (dragSessionRef.current) {
      finishCardDrag()
    } else {
      detachCardDragListeners()
    }
    if (suppressClickTimerRef.current !== null) {
      window.clearTimeout(suppressClickTimerRef.current)
      suppressClickTimerRef.current = null
    }
    suppressCardClickRef.current = false

    const zoom = resolveAuroraZoom(source)
    const session: CardDragSession = {
      task,
      areaKey: areaByTask.get(task.id) ?? "work",
      pointerId: event.pointerId,
      source,
      startX: event.clientX,
      startY: event.clientY,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      zoom,
      started: false,
    }
    dragSessionRef.current = session

    function handlePointerMove(moveEvent: PointerEvent) {
      if (moveEvent.pointerId !== session.pointerId) return
      if (!session.started) {
        const dx = moveEvent.clientX - session.startX
        const dy = moveEvent.clientY - session.startY
        if (Math.hypot(dx, dy) < CARD_DRAG_THRESHOLD) return
        session.started = true
        try {
          session.source.setPointerCapture(session.pointerId)
        } catch {
          // Pointer capture is a nicety; window listeners still track the drag.
        }
        suppressCardClickRef.current = true
        setOpenMenuTaskId(null)
        setStatusMenuTaskId(null)
        setDragTaskId(session.task.id)
        setDragGhost({
          task: session.task,
          areaKey: session.areaKey,
          dueText: formatCardDate(session.task),
          width: rect.width / session.zoom,
          height: rect.height / session.zoom,
          zoom: session.zoom,
          x: moveEvent.clientX - session.offsetX,
          y: moveEvent.clientY - session.offsetY,
        })
        setDocumentCardDrag(true)
      }

      moveEvent.preventDefault()

      const ghost = dragGhostRef.current
      if (ghost) {
        const x = moveEvent.clientX - session.offsetX
        const y = moveEvent.clientY - session.offsetY
        ghost.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${session.zoom})`
      }

      const target = document.elementFromPoint(moveEvent.clientX, moveEvent.clientY)
      const lane = target?.closest<HTMLElement>("[data-lane]") ?? null
      const laneValue = lane?.dataset.lane
      const status =
        laneValue && (ALL_STATUSES as string[]).includes(laneValue)
          ? (laneValue as AuroraTaskStatus)
          : null
      setDragOverStatus((prev) => (prev === status ? prev : status))
      autoScrollLane(lane, moveEvent.clientY)
    }

    function handlePointerUp(upEvent: PointerEvent) {
      if (upEvent.pointerId !== session.pointerId) return
      if (session.started) {
        const status = laneStatusAt(upEvent.clientX, upEvent.clientY)
        if (status) moveTask(session.task.id, status)
      }
      finishCardDrag()
    }

    function handlePointerCancel(cancelEvent: PointerEvent) {
      if (cancelEvent.pointerId !== session.pointerId) return
      finishCardDrag()
    }

    let lostCaptureTimer: number | null = null
    function handleLostPointerCapture(lostEvent: PointerEvent) {
      if (lostEvent.pointerId !== session.pointerId) return
      if (lostCaptureTimer !== null) window.clearTimeout(lostCaptureTimer)
      // pointerup may still be in flight; let it deliver the drop first.
      lostCaptureTimer = window.setTimeout(() => {
        lostCaptureTimer = null
        if (dragSessionRef.current === session) finishCardDrag()
      }, 0)
    }

    function handleWindowBlur() {
      finishCardDrag()
    }

    function handleDragKeyDown(keyEvent: KeyboardEvent) {
      if (keyEvent.key !== "Escape") return
      keyEvent.preventDefault()
      finishCardDrag()
    }

    window.addEventListener("pointermove", handlePointerMove, { passive: false })
    window.addEventListener("pointerup", handlePointerUp)
    window.addEventListener("pointercancel", handlePointerCancel)
    window.addEventListener("blur", handleWindowBlur)
    session.source.addEventListener("lostpointercapture", handleLostPointerCapture)
    window.addEventListener("keydown", handleDragKeyDown)
    dragCleanupRef.current = () => {
      if (lostCaptureTimer !== null) {
        window.clearTimeout(lostCaptureTimer)
        lostCaptureTimer = null
      }
      window.removeEventListener("pointermove", handlePointerMove)
      window.removeEventListener("pointerup", handlePointerUp)
      window.removeEventListener("pointercancel", handlePointerCancel)
      window.removeEventListener("blur", handleWindowBlur)
      session.source.removeEventListener("lostpointercapture", handleLostPointerCapture)
      window.removeEventListener("keydown", handleDragKeyDown)
    }
  }

  function openCreateComposer(status: AuroraTaskStatus) {
    setCreateStatus(status)
  }

  function submitNewTask(values: AuroraNewTaskDialogValues) {
    const status = createStatus ?? "todo"
    const created = actions.createTask({
      title: values.title,
      status,
      priority: "medium",
      assigneeId: values.assigneeId || null,
      dueDate: values.date || null,
      dueTime: values.time || null,
      description: values.description,
      origin: { kind: "manual", label: AREA_META[values.area].label },
    })
    if (!created) return
    setCreateStatus(null)
    setFolded((prev) => {
      if (!prev.has(status)) return prev
      const next = new Set(prev)
      next.delete(status)
      return next
    })
    toast.success("Tarefa criada.", {
      description: "Ela já aparece no quadro, na lista e na tabela.",
    })
  }

  function openDetail(taskId: string) {
    setStatusMenuTaskId(null)
    setOpenMenuTaskId(null)
    setDetailTaskId(taskId)
  }

  function openEditTask(task: AuroraTask) {
    setStatusMenuTaskId(null)
    setOpenMenuTaskId(null)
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
    setOpenMenuTaskId(null)
    setStatusMenuTaskId(null)
    toast.success("Tarefa atualizada.")
  }

  function removeTask(task: AuroraTask) {
    if (
      typeof window !== "undefined" &&
      !window.confirm(`Excluir a tarefa “${task.title}”?`)
    ) {
      return
    }
    actions.deleteTask(task.id)
    setDetailTaskId((prev) => (prev === task.id ? null : prev))
    setEditTaskId((prev) => (prev === task.id ? null : prev))
    setOpenMenuTaskId(null)
    setStatusMenuTaskId(null)
    toast.success("Tarefa excluída.")
  }

  function buildTaskLinks(task: AuroraTask): AuroraTaskDetailLink[] {
    const areaKey = areaByTask.get(task.id) ?? "work"
    const meta = AREA_META[areaKey]
    const originLink = resolveOriginLink(task)
    const originIsMessage = Boolean(
      originLink.onOpen ||
        (originLink.href &&
          originLink.href.startsWith("/tarefas?tab=colaboracao")),
    )
    const closeAfter = (handler: () => void) => () => {
      handler()
      setDetailTaskId(null)
    }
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
    } else if (originLink.onOpen && !originIsMessage) {
      usedOrigin = true
      const onOpen = originLink.onOpen
      links.push({
        key: "area",
        label,
        icon: meta.icon,
        onClick: closeAfter(onOpen),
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
      } else if (originLink.onOpen) {
        usedOrigin = true
        const onOpen = originLink.onOpen
        links.push({
          key: "area",
          label,
          icon: meta.icon,
          onClick: closeAfter(onOpen),
          title: `Abrir ${label}`,
        })
      }
    }

    if (!usedOrigin && (originLink.href || originLink.onOpen)) {
      if (originLink.href && originLink.href !== firstDestination) {
        links.push({
          key: "message-origin",
          label: "Mensagem original",
          icon: MessageSquare,
          href: originLink.href,
          title: "Abrir mensagem original",
        })
      } else if (originLink.onOpen) {
        const onOpen = originLink.onOpen
        links.push({
          key: "message-origin",
          label: "Mensagem original",
          icon: MessageSquare,
          onClick: closeAfter(onOpen),
          title: "Abrir mensagem original",
        })
      }
    }

    return links
  }

  function startFocus(task: AuroraTask) {
    const areaKey = areaByTask.get(task.id) ?? "work"
    startFocusSession({
      taskId: task.id,
      title: task.title,
      areaLabel: AREA_META[areaKey].label,
      durationMinutes: 25,
    })
  }

  const detailTask = detailTaskId ? (taskById.get(detailTaskId) ?? null) : null
  const editTask = editTaskId ? (taskById.get(editTaskId) ?? null) : null
  const detailAreaKey = detailTask
    ? (areaByTask.get(detailTask.id) ?? "work")
    : "work"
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

  const activeAreaLabel =
    areaFilter === "all" ? "Todas as áreas" : AREA_META[areaFilter].label
  const dragGhostMeta = dragGhost ? AREA_META[dragGhost.areaKey] : null
  const DragGhostAreaIcon = dragGhostMeta?.icon
  const dragGhostAssignee = dragGhost?.task.assigneeId
    ? peopleMap.get(dragGhost.task.assigneeId)
    : undefined

  return (
    <div className={styles.workspace}>
      <AuroraWorkBanner
        scene="kanban"
        layout="workspace"
        title="Kanban"
        channel={{
          label: "geral",
          avatars: bannerAvatars,
          onClick: () => openChannel("geral"),
          title: "Abrir canal #geral",
        }}
        tools={
          <>
            <div className={styles.areaDropdownWrap} data-area-menu ref={areaWrapRef}>
              <AuroraWorkBannerButton
                active={areaFilter !== "all"}
                onClick={() => {
                  if (areaMenuOpen) {
                    setAreaMenuOpen(false)
                    return
                  }
                  updateAreaMenuPosition()
                  setAreaMenuOpen(true)
                }}
                aria-haspopup="menu"
                aria-expanded={areaMenuOpen}
                title="Filtrar por área"
              >
                <ListFilter className="size-3.5" aria-hidden="true" />
                <span>{activeAreaLabel}</span>
                <ChevronDown className="size-3.5 opacity-70" aria-hidden="true" />
              </AuroraWorkBannerButton>
              {areaMenuOpen && areaMenuPosition && typeof document !== "undefined"
                ? createPortal(
                    <div
                      className={styles.areaDropdownMenu}
                      role="menu"
                      data-area-menu
                      style={{
                        transform: `translate3d(${areaMenuPosition.left}px, ${areaMenuPosition.top}px, 0) scale(${areaMenuPosition.zoom})`,
                        maxHeight: `${areaMenuPosition.maxHeight}px`,
                      }}
                    >
                      <button
                        type="button"
                        role="menuitemradio"
                        aria-checked={areaFilter === "all"}
                        className={cn(
                          styles.areaDropdownItem,
                          areaFilter === "all" && styles.areaDropdownItemActive,
                        )}
                        onClick={() => {
                          setAreaFilter("all")
                          setAreaMenuOpen(false)
                        }}
                      >
                        <Boxes
                          className="size-3.5 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                        Todas as áreas
                      </button>
                      {areaOptions.map((key) => {
                        const meta = AREA_META[key]
                        const Icon = meta.icon
                        const active = areaFilter === key
                        return (
                          <button
                            key={key}
                            type="button"
                            role="menuitemradio"
                            aria-checked={active}
                            className={cn(
                              styles.areaDropdownItem,
                              active && styles.areaDropdownItemActive,
                            )}
                            onClick={() => {
                              setAreaFilter(key)
                              setAreaMenuOpen(false)
                            }}
                          >
                            <Icon
                              className="size-3.5 shrink-0"
                              style={{ color: meta.color }}
                              aria-hidden="true"
                            />
                            {meta.label}
                          </button>
                        )
                      })}
                    </div>,
                    document.body,
                  )
                : null}
            </div>

            <AuroraWorkBannerButton onClick={() => openCreateComposer("todo")}>
              <Plus className="size-3.5" aria-hidden="true" />
              <span>Nova tarefa</span>
            </AuroraWorkBannerButton>
          </>
        }
      />

      <div className={styles.body}>
        <div className={styles.controls}>
          <div
            className={styles.viewSwitch}
            role="group"
            aria-label="Visualização de tarefas"
          >
            {VIEW_OPTIONS.map((option) => {
              const Icon = option.icon
              const active = view === option.id
              return (
                <button
                  key={option.id}
                  type="button"
                  className={cn(styles.viewBtn, active && styles.viewBtnActive)}
                  onClick={() => {
                    setView(option.id)
                    setOpenMenuTaskId(null)
                    setStatusMenuTaskId(null)
                  }}
                  aria-pressed={active}
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                  <span>{option.label}</span>
                </button>
              )
            })}
          </div>

          <span className={styles.spacer} />

          <button
            type="button"
            className={cn(
              styles.onlyMineBtn,
              onlyMine && styles.onlyMineSelected,
            )}
            onClick={() => setOnlyMine((prev) => !prev)}
            aria-pressed={onlyMine}
            title="Mostrar apenas minhas tarefas"
          >
            <PersonAvatar person={viewer} size="xs" />
            <span>Minhas</span>
          </button>

          <div className={styles.searchBox}>
            <Search className={cn(styles.searchIcon, "size-[15px]")} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar tarefas"
              aria-label="Buscar tarefas"
              className={styles.searchInput}
            />
            {search ? (
              <button
                type="button"
                className={styles.searchClear}
                onClick={() => setSearch("")}
                aria-label="Limpar busca"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        {filteredTasks.length === 0 ? (
          <div className={styles.emptyState}>
            <Search className={styles.emptyIcon} size={26} aria-hidden="true" />
            <p className={styles.emptyTitle}>
              {hasFilters ? "Nenhuma tarefa encontrada" : "Nenhuma tarefa ainda"}
            </p>
            <p className={styles.emptyText}>
              {hasFilters
                ? "Ajuste a busca ou limpe os filtros para ver as tarefas do quadro."
                : "Crie a primeira tarefa ou transforme uma mensagem em tarefa."}
            </p>
            {hasFilters ? (
              <button
                type="button"
                className={styles.emptyAction}
                onClick={clearFilters}
              >
                Limpar filtros
              </button>
            ) : (
              <button
                type="button"
                className={styles.emptyAction}
                onClick={() => openCreateComposer("todo")}
              >
                <Plus className="size-3.5" aria-hidden="true" />
                Nova tarefa
              </button>
            )}
          </div>
        ) : view === "board" ? (
          <>
            <div
              ref={mobileLaneNavRef}
              className={styles.mobileLaneNav}
              role="tablist"
              aria-label="Colunas do quadro"
            >
              {laneStatuses.map((status) => {
                const meta = STATUS_META[status]
                const LaneIcon = meta.icon
                const active = status === activeLane
                const count = filteredTasks.filter((task) => task.status === status).length
                return (
                  <button
                    key={status}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={cn(
                      styles.mobileLaneTab,
                      meta.stageClass,
                      active && styles.mobileLaneTabActive,
                    )}
                    onClick={() => selectMobileLane(status)}
                  >
                    <LaneIcon className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>{meta.label}</span>
                    <span className={styles.mobileLaneTabCount}>{count}</span>
                  </button>
                )
              })}
            </div>
            <div
              className={styles.board}
              style={{
                gridTemplateColumns: laneStatuses
                  .map((status) => (folded.has(status) ? "44px" : "minmax(0, 1fr)"))
                  .join(" "),
              }}
            >
            {laneStatuses.map((status, laneIndex) => {
              const meta = STATUS_META[status]
              const StageIcon = meta.icon
              const columnTasks = filteredTasks.filter(
                (task) => task.status === status,
              )
              const isFolded = folded.has(status)
              const isDropTarget = dragTaskId !== null && dragOverStatus === status
              const hiddenOnMobile = status !== activeLane

              return (
                <section
                  key={status}
                  style={{ animationDelay: `${Math.min(laneIndex * 55, 220)}ms` }}
                  className={cn(
                    styles.lane,
                    meta.laneClass,
                    isFolded && styles.laneFolded,
                    isDropTarget && styles.laneCanReceive,
                    hiddenOnMobile && styles.laneMobileHidden,
                  )}
                  data-lane={status}
                  aria-label={`Coluna ${meta.label}`}
                >
                  <div className={styles.laneHead}>
                    <button
                      type="button"
                      className={styles.laneTitleBtn}
                      onClick={() => toggleFold(status)}
                      aria-expanded={!isFolded}
                      aria-label={
                        isFolded ? `Expandir ${meta.label}` : `Recolher ${meta.label}`
                      }
                    >
                      <StageIcon
                        className={cn(styles.laneStageIcon, "size-4")}
                        aria-hidden="true"
                      />
                      <span>{meta.label}</span>
                      <span className={styles.laneCount}>{columnTasks.length}</span>
                      <ChevronDown
                        className={cn(
                          styles.laneChevron,
                          isFolded && styles.laneChevronFolded,
                          "size-3.5",
                        )}
                        aria-hidden="true"
                      />
                    </button>
                    {!isFolded ? (
                      <button
                        type="button"
                        className={styles.laneAddIcon}
                        onClick={() => openCreateComposer(status)}
                        aria-label={`Criar tarefa em ${meta.label}`}
                        title={`Adicionar em ${meta.label}`}
                      >
                        <Plus className="size-4" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>

                  <AnimatePresence initial={false}>
                    {!isFolded ? (
                      <motion.div
                        key="lane-body"
                        className={styles.laneCollapse}
                        initial={
                          reducedMotion
                            ? { opacity: 0 }
                            : { gridTemplateRows: "0fr", opacity: 0 }
                        }
                        animate={
                          reducedMotion
                            ? { opacity: 1 }
                            : { gridTemplateRows: "1fr", opacity: 1 }
                        }
                        exit={
                          reducedMotion
                            ? { opacity: 0 }
                            : { gridTemplateRows: "0fr", opacity: 0 }
                        }
                        transition={collapseTransition}
                      >
                        <div className={styles.laneCollapseInner}>
                          <div
                            className={styles.laneCards}
                            role="region"
                            aria-label={`Tarefas em ${meta.label}`}
                            tabIndex={0}
                            data-lane-cards
                          >
                            {columnTasks.map((task, cardIndex) => {
                              const assignee = task.assigneeId
                                ? peopleMap.get(task.assigneeId)
                                : undefined
                              const taskArea = areaByTask.get(task.id) ?? "work"
                              const areaMeta = AREA_META[taskArea]
                              const AreaIcon = areaMeta.icon
                              const cover = areaMeta.cover
                              const dueText = formatCardDate(task)
                              const checklist = taskChecklistProgress(task)
                              const messageSource = taskHasMessageSource(task)
                              const done = task.status === "done"
                              const menuOpen = openMenuTaskId === task.id
                              const highlighted = task.id === initialTaskId

                              return (
                                <article
                                  key={task.id}
                                  style={{ animationDelay: `${Math.min(cardIndex * 18, 144)}ms` }}
                                  data-task-id={task.id}
                                  onPointerDownCapture={() => {
                                    suppressCardClickRef.current = false
                                  }}
                                  onClickCapture={(event) => {
                                    if (!suppressCardClickRef.current) return
                                    suppressCardClickRef.current = false
                                    if (suppressClickTimerRef.current !== null) {
                                      window.clearTimeout(suppressClickTimerRef.current)
                                      suppressClickTimerRef.current = null
                                    }
                                    event.preventDefault()
                                    event.stopPropagation()
                                  }}
                                  className={cn(
                                    styles.card,
                                    done && styles.cardDone,
                                    dragTaskId === task.id && styles.cardDragging,
                                    highlighted && styles.cardHighlighted,
                                  )}
                                >
                                  <button
                                    type="button"
                                    className={styles.cardMain}
                                    data-card-main
                                    onPointerDown={(event) => beginCardDrag(event, task)}
                                    onClick={() => openDetail(task.id)}
                                    aria-label={`Abrir tarefa: ${task.title}`}
                                  >
                                    {cover ? (
                                      <span
                                        className={cn(
                                          styles.cardCoverWrap,
                                          styles.coverBlock,
                                        )}
                                      >
                                        <TaskCoverIllustration variant={cover} />
                                      </span>
                                    ) : null}
                                    <span className={styles.cardBody}>
                                      <span className={styles.cardAreaRow}>
                                        <AreaIcon
                                          className="size-3.5 shrink-0"
                                          style={{ color: areaMeta.color }}
                                          aria-hidden="true"
                                        />
                                        <span className="truncate">{areaMeta.label}</span>
                                      </span>
                                      <span className={styles.cardTitle}>{task.title}</span>
                                      <span className={styles.cardFooter}>
                                        <Clock3
                                          className="size-[13px] shrink-0"
                                          aria-hidden="true"
                                        />
                                        <span>{dueText}</span>
                                        {checklist ? (
                                          <span className={styles.cardMeta}>
                                            <ListChecks
                                              className="size-[15px] shrink-0"
                                              aria-hidden="true"
                                            />
                                            <span aria-label={`${checklist.done} de ${checklist.total} etapas concluídas`}>
                                              {checklist.done}/{checklist.total}
                                            </span>
                                          </span>
                                        ) : messageSource ? (
                                          <MessageSquare
                                            className="size-3.5 shrink-0"
                                            aria-hidden="true"
                                          />
                                        ) : null}
                                        <span className={styles.push} />
                                        <PersonAvatar person={assignee} />
                                      </span>
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    className={cn(
                                      styles.cardMoreBtn,
                                      cover && styles.cardMoreBtnWithCover,
                                    )}
                                    onClick={() =>
                                      setOpenMenuTaskId((prev) =>
                                        prev === task.id ? null : task.id,
                                      )
                                    }
                                    aria-label={`Ações da tarefa ${task.title}`}
                                    aria-haspopup="menu"
                                    aria-expanded={menuOpen}
                                    data-task-menu-trigger
                                  >
                                    <Ellipsis className="size-4" aria-hidden="true" />
                                  </button>
                                  {menuOpen ? (
                                    <TaskMenu
                                      task={task}
                                      hasCover={Boolean(cover)}
                                      originLink={resolveOriginLink(task)}
                                      onEdit={() => openEditTask(task)}
                                      onFocus={() => startFocus(task)}
                                      onMove={(next) => moveTask(task.id, next)}
                                      onDelete={() => removeTask(task)}
                                      onClose={() => setOpenMenuTaskId(null)}
                                    />
                                  ) : null}
                                </article>
                              )
                            })}
                          </div>
                          <button
                            type="button"
                            className={styles.addCardBtn}
                            onClick={() => openCreateComposer(status)}
                          >
                            <Plus className="size-3.5" aria-hidden="true" />
                            Adicionar
                          </button>
                        </div>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </section>
              )
            })}
          </div>
          </>
        ) : view === "table" ? (
          <div
            className={styles.tableWrap}
            role="region"
            aria-label="Tabela de tarefas"
            tabIndex={0}
          >
            <div className={styles.tableHeader} aria-hidden="true">
              <span>Tarefa</span>
              <span>Área</span>
              <span>Responsável</span>
              <span>Prazo</span>
              <span>Etapa</span>
              <span />
            </div>
            {filteredTasks.map((task, rowIndex) => {
              const assignee = task.assigneeId
                ? peopleMap.get(task.assigneeId)
                : undefined
              const assigneeLabel =
                assignee?.name?.split(" ")[0] ||
                task.assigneeName?.split(" ")[0] ||
                assignee?.shortName ||
                "—"
              const taskArea = areaByTask.get(task.id) ?? "work"
              const dueText = formatCardDate(task)
              const meta = STATUS_META[task.status]
              const StatusIcon = meta.icon
              const statusMenuOpen = statusMenuTaskId === task.id
              const highlighted = task.id === initialTaskId

              return (
                <div
                  key={task.id}
                  style={{ animationDelay: `${Math.min(rowIndex * 18, 216)}ms` }}
                  data-task-id={task.id}
                  className={cn(
                    styles.tableRow,
                    highlighted && styles.cardHighlighted,
                  )}
                >
                  <button
                    type="button"
                    className={cn(styles.jobCell, styles.tableTitleBtn)}
                    onClick={() => openDetail(task.id)}
                    title={task.title}
                  >
                    {task.title}
                  </button>
                  <span className={styles.tableCellStatic}>
                    <AreaInline areaKey={taskArea} />
                  </span>
                  <span className={styles.assigneeCell}>
                    <PersonAvatar person={assignee} />
                    <span className={styles.assigneeName}>{assigneeLabel}</span>
                  </span>
                  <span className={styles.tableCellStatic}>{dueText}</span>
                  <div className={styles.statusPicker}>
                    <button
                      type="button"
                      className={cn(styles.statusCellBtn, meta.stageClass)}
                      onClick={() =>
                        setStatusMenuTaskId((prev) =>
                          prev === task.id ? null : task.id,
                        )
                      }
                      aria-haspopup="menu"
                      aria-expanded={statusMenuOpen}
                      aria-label={`Etapa de ${task.title}: ${meta.label}`}
                      data-status-menu-trigger
                    >
                      <StatusIcon
                        className={cn(styles.statusIcon, "size-[15px]")}
                        aria-hidden="true"
                      />
                      <span>{meta.label}</span>
                    </button>
                    {statusMenuOpen ? (
                      <div
                        className={styles.statusMenu}
                        role="menu"
                        aria-label={`Mover tarefa ${task.title} para`}
                        data-status-menu
                      >
                        {ALL_STATUSES.map((status) => {
                          const optionMeta = STATUS_META[status]
                          const OptionIcon = optionMeta.icon
                          const active = status === task.status
                          return (
                            <button
                              key={status}
                              type="button"
                              role="menuitemradio"
                              aria-checked={active}
                              className={cn(
                                styles.cardMenuItem,
                                optionMeta.stageClass,
                              )}
                              onClick={() => {
                                moveTask(task.id, status)
                                setStatusMenuTaskId(null)
                              }}
                            >
                              <OptionIcon
                                className={cn(
                                  styles.statusMenuIcon,
                                  "size-3.5",
                                )}
                                aria-hidden="true"
                              />
                              {optionMeta.label}
                              {active ? (
                                <Check
                                  className={cn(
                                    styles.statusMenuCheck,
                                    "size-3.5",
                                  )}
                                  aria-hidden="true"
                                />
                              ) : null}
                            </button>
                          )
                        })}
                      </div>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    className={styles.rowChevron}
                    onClick={() => openDetail(task.id)}
                    aria-label={`Detalhes da tarefa ${task.title}`}
                    title="Detalhes da tarefa"
                  >
                    <ChevronRight className="size-[15px]" aria-hidden="true" />
                  </button>
                </div>
              )
            })}
          </div>
        ) : (
          laneStatuses.map((status, groupIndex) => {
            const meta = STATUS_META[status]
            const groupTasks = filteredTasks.filter(
              (task) => task.status === status,
            )
            if (groupTasks.length === 0 && status === "waiting") return null
            const groupFolded = folded.has(status)

            return (
              <section
                key={status}
                style={{ animationDelay: `${Math.min(groupIndex * 60, 180)}ms` }}
                className={styles.listGroup}
              >
                <div className={styles.sectionHead}>
                  <h2 className={styles.sectionTitle}>
                    <button
                      type="button"
                      className={styles.sectionToggle}
                      onClick={() => toggleFold(status)}
                      aria-expanded={!groupFolded}
                      aria-label={
                        groupFolded
                          ? `Expandir ${meta.label}`
                          : `Recolher ${meta.label}`
                      }
                    >
                      <span>{meta.label}</span>
                      <span className={styles.listCount}>{groupTasks.length}</span>
                      <ChevronDown
                        className={cn(
                          styles.sectionChevron,
                          groupFolded && styles.sectionChevronFolded,
                        )}
                        aria-hidden="true"
                      />
                    </button>
                  </h2>
                  <span className={styles.push} />
                  <button
                    type="button"
                    className={styles.addTaskBtn}
                    onClick={() => openCreateComposer(status)}
                  >
                    <Plus className="size-3.5" aria-hidden="true" />
                    Adicionar
                  </button>
                </div>
                <AnimatePresence initial={false}>
                  {!groupFolded ? (
                    <motion.div
                      key="group-body"
                      className={styles.groupCollapse}
                      initial={
                        reducedMotion
                          ? { opacity: 0 }
                          : { gridTemplateRows: "0fr", opacity: 0 }
                      }
                      animate={
                        reducedMotion
                          ? { opacity: 1 }
                          : { gridTemplateRows: "1fr", opacity: 1 }
                      }
                      exit={
                        reducedMotion
                          ? { opacity: 0 }
                          : { gridTemplateRows: "0fr", opacity: 0 }
                      }
                      transition={collapseTransition}
                    >
                      <div className={styles.groupCollapseInner}>
                        {groupTasks.map((task, itemIndex) => {
                          const assignee = task.assigneeId
                            ? peopleMap.get(task.assigneeId)
                            : undefined
                          const taskArea = areaByTask.get(task.id) ?? "work"
                          const dueText = formatCardDate(task)
                          const done = task.status === "done"
                          const highlighted = task.id === initialTaskId

                          return (
                            <div
                              key={task.id}
                              style={{ animationDelay: `${Math.min(itemIndex * 18, 144)}ms` }}
                              data-task-id={task.id}
                              className={cn(
                                styles.listRow,
                                highlighted && styles.cardHighlighted,
                              )}
                            >
                              <button
                                type="button"
                                className={cn(
                                  styles.listCheck,
                                  done && styles.listCheckDone,
                                )}
                                onClick={(event) => {
                                  event.stopPropagation()
                                  moveTask(task.id, done ? "todo" : "done")
                                }}
                                aria-label={
                                  done ? `Reabrir ${task.title}` : `Concluir ${task.title}`
                                }
                                aria-pressed={done}
                              >
                                {done ? (
                                  <Check className="size-[13px]" aria-hidden="true" />
                                ) : null}
                              </button>
                              <button
                                type="button"
                                className={cn(
                                  styles.listTitleBtn,
                                  done && styles.listTitleDone,
                                )}
                                onClick={() => openDetail(task.id)}
                              >
                                {task.title}
                              </button>
                              <span className={styles.listAreaCell}>
                                <AreaInline areaKey={taskArea} />
                              </span>
                              <time
                                className={styles.listDate}
                                dateTime={task.dueDate ?? undefined}
                              >
                                {dueText}
                              </time>
                              <PersonAvatar person={assignee} size="md" />
                            </div>
                          )
                        })}
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </section>
            )
          })
        )}
      </div>

      <AuroraNewTaskDialog
        open={createStatus !== null}
        onOpenChange={(open) => {
          if (!open) setCreateStatus(null)
        }}
        people={people}
        defaultArea={areaFilter !== "all" ? areaFilter : "work"}
        defaultAssigneeId={viewer.id}
        defaultDate={auroraTodayKey()}
        onSubmit={submitNewTask}
      />

      <AuroraNewTaskDialog
        mode="edit"
        open={editTaskId !== null && editTask !== null}
        onOpenChange={(open) => {
          if (!open) setEditTaskId(null)
        }}
        people={people}
        defaultArea={
          editTask ? (areaByTask.get(editTask.id) ?? "work") : "work"
        }
        defaultAssigneeId={
          editTask ? (editTask.assigneeId ?? viewer.id) : viewer.id
        }
        defaultDate={
          editTask?.dueDate ? editTask.dueDate.slice(0, 10) : auroraTodayKey()
        }
        onBack={() => setEditTaskId(null)}
        initialValues={editInitialValues}
        onSubmit={submitEditTask}
      />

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
          moveTask(detailTask.id, detailTask.status === "done" ? "todo" : "done")
        }}
        onChangeStatus={(status) => {
          if (!detailTask) return
          moveTask(detailTask.id, status)
        }}
        onToggleStep={(index) => {
          if (!detailTask) return
          const steps = detailTask.steps ?? []
          if (!Number.isInteger(index) || index < 0 || index >= steps.length) return
          const current = new Set(
            (detailTask.checked ?? []).filter(
              (item) =>
                Number.isInteger(item) && item >= 0 && item < steps.length,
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
          setOpenMenuTaskId(null)
        }}
        onFocus={() => {
          if (!detailTask) return
          startFocus(detailTask)
          setDetailTaskId(null)
        }}
      />

      {dragGhost &&
      dragGhostMeta &&
      DragGhostAreaIcon &&
      typeof document !== "undefined"
        ? createPortal(
            <div
              ref={dragGhostRef}
              className={styles.dragOverlay}
              data-drag-ghost
              aria-hidden="true"
              style={{
                width: `${dragGhost.width}px`,
                height: `${dragGhost.height}px`,
                transform: `translate3d(${dragGhost.x}px, ${dragGhost.y}px, 0) scale(${dragGhost.zoom})`,
              }}
            >
              <div className={styles.dragOverlayCard}>
                {dragGhostMeta.cover ? (
                  <span className={cn(styles.dragOverlayCover, styles.coverBlock)}>
                    <TaskCoverIllustration variant={dragGhostMeta.cover} />
                  </span>
                ) : null}
                <span className={styles.cardAreaRow}>
                  <DragGhostAreaIcon
                    className="size-3.5 shrink-0"
                    style={{ color: dragGhostMeta.color }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{dragGhostMeta.label}</span>
                </span>
                <span className={styles.cardTitle}>{dragGhost.task.title}</span>
                <span className={styles.cardFooter}>
                  <Clock3 className="size-[13px] shrink-0" aria-hidden="true" />
                  <span>{dragGhost.dueText}</span>
                  <span className={styles.push} />
                  <PersonAvatar person={dragGhostAssignee} />
                </span>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}
