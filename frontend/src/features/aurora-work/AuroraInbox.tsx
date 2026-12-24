"use client"

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react"
import dynamic from "next/dynamic"
import Link from "next/link"
import {
  ArrowUpRight,
  AtSign,
  Bookmark,
  BookmarkCheck,
  Boxes,
  CalendarDays,
  ChartNoAxesCombined,
  CheckCheck,
  ChevronLeft,
  CircleCheck,
  CircleDashed,
  CircleDot,
  Clock3,
  FlaskConical,
  Hash,
  Inbox,
  Landmark,
  Mail,
  MailOpen,
  Megaphone,
  MessageSquare,
  Pin,
  Plus,
  Reply,
  Send,
  Ship,
  SquareCheckBig,
  SquarePen,
  Truck,
  Zap,
} from "lucide-react"

import { buildTarefasHref } from "@/app/tarefas/tarefas-url"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { cn } from "@/lib/utils"

import { AuroraWorkBanner, AuroraWorkBannerButton, type AuroraWorkBannerAvatar } from "./AuroraWorkBanner"
import { buildAuroraInbox, type AuroraInboxModel } from "./aurora-inbox-model"
import { TaskCoverIllustration, type TaskCoverVariant } from "./AuroraWorkVisuals"
import styles from "./AuroraInbox.module.css"
import type { AuroraChannel, AuroraMessage, AuroraPerson, AuroraTask, AuroraTaskStatus } from "./types"
import {
  auroraDayHeading,
  auroraFormatDate,
  auroraFormatTime,
  auroraIsToday,
  useAuroraPeopleMap,
  useAuroraWorkspace,
} from "./use-aurora-work"

export { buildAuroraInbox, type AuroraInboxModel }

const AuroraInboxSimulation = dynamic(
  () => import("./AuroraInboxSimulation").then((module) => module.AuroraInboxSimulation),
  { ssr: false, loading: () => null },
)

export interface AuroraInboxProps {
  onOpenChannel: (channelSlug: string, messageId?: string | null) => void
  className?: string
}

/**
 * Alterna entre a caixa de entrada real e o cenário de Simulação.
 *
 * Enquanto a simulação está aberta, o componente real nem é montado: assim os
 * hooks do workspace, o armazenamento local e as actions ficam inativos e a
 * demonstração não lê nem grava nada da empresa.
 */
export function AuroraInbox({ onOpenChannel, className }: AuroraInboxProps) {
  const [simulationOpen, setSimulationOpen] = useState(false)

  if (simulationOpen) {
    return <AuroraInboxSimulation onExit={() => setSimulationOpen(false)} className={className} />
  }

  return (
    <AuroraInboxWorkspace
      onOpenChannel={onOpenChannel}
      onOpenSimulation={() => setSimulationOpen(true)}
      className={className}
    />
  )
}

/* -------------------------------------------------------------------------- */
/*  Local bookmark persistence (hydration-safe)                               */
/* -------------------------------------------------------------------------- */

const SAVED_EVENT = "aurora-inbox-saved-change"
const EMPTY_SAVED: string[] = []
const savedSnapshotCache = new Map<string, { raw: string | null; parsed: string[] }>()

function readSavedIds(storageKey: string): string[] {
  if (typeof window === "undefined" || !storageKey) return EMPTY_SAVED
  try {
    const raw = window.localStorage.getItem(storageKey)
    const cached = savedSnapshotCache.get(storageKey)
    if (cached && cached.raw === raw) return cached.parsed
    const parsed = raw ? (JSON.parse(raw) as unknown) : []
    const list = Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : EMPTY_SAVED
    savedSnapshotCache.set(storageKey, { raw, parsed: list })
    return list
  } catch {
    return EMPTY_SAVED
  }
}

function writeSavedIds(storageKey: string, ids: string[]) {
  if (typeof window === "undefined" || !storageKey) return
  try {
    const raw = JSON.stringify(ids)
    window.localStorage.setItem(storageKey, raw)
    savedSnapshotCache.set(storageKey, { raw, parsed: ids })
    window.dispatchEvent(new CustomEvent(SAVED_EVENT, { detail: storageKey }))
  } catch {
    // Ignore storage quota / private mode failures.
  }
}

function useSavedInboxIds(storageKey: string): [Set<string>, (itemId: string) => void] {
  const list = useSyncExternalStore(
    (onStoreChange) => {
      if (typeof window === "undefined") return () => {}
      const handleStorage = (event: StorageEvent) => {
        if (!event.key || event.key === storageKey) onStoreChange()
      }
      const handleCustom = (event: Event) => {
        const detail = (event as CustomEvent<string>).detail
        if (!detail || detail === storageKey) onStoreChange()
      }
      window.addEventListener("storage", handleStorage)
      window.addEventListener(SAVED_EVENT, handleCustom)
      return () => {
        window.removeEventListener("storage", handleStorage)
        window.removeEventListener(SAVED_EVENT, handleCustom)
      }
    },
    () => readSavedIds(storageKey),
    () => EMPTY_SAVED,
  )

  const savedSet = useMemo(() => new Set(list), [list])

  function toggleSaved(itemId: string) {
    const current = readSavedIds(storageKey)
    const next = current.includes(itemId) ? current.filter((id) => id !== itemId) : [itemId, ...current]
    writeSavedIds(storageKey, next)
  }

  return [savedSet, toggleSaved]
}

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                   */
/* -------------------------------------------------------------------------- */

type InboxFilter = "all" | "mentions" | "threads" | "saved"
type InboxItemKind = "mention" | "thread" | "pinned" | "channel"

interface InboxEntry {
  id: string
  kind: InboxItemKind
  title: string
  actionLabel: string
  createdAt: string
  unread: boolean
  saved: boolean
  authorName: string
  authorInitials: string
  authorColor: string
  channel: AuroraChannel | null
  channelLabel: string
  message: AuroraMessage | null
  linkedTask: AuroraTask | null
  replyCount: number
}

const AVATAR_PALETTE = ["#7753d9", "#c66b5d", "#2f8c7a", "#528cce", "#b46b94", "#c58242"]

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "?"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function colorForSeed(seed: string): string {
  let hash = 0
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length]
}

function subjectFromBody(body: string, fallback: string): string {
  const clean = body
    .replace(/^@[\p{L}\p{N}._-]+\s*/u, "")
    .replace(/\s+/g, " ")
    .trim()
  if (!clean) return fallback
  const firstSentence = clean.split(/(?<=[.!?])\s+/)[0] ?? clean
  const candidate = firstSentence.length >= 16 ? firstSentence : clean
  return candidate.length > 78 ? `${candidate.slice(0, 77)}…` : candidate
}

function rowTimestamp(iso: string): string {
  if (!iso) return ""
  if (auroraIsToday(iso)) return auroraFormatTime(iso)
  return auroraFormatDate(iso, { day: "2-digit", month: "short" })
}

function detailTimestamp(iso: string): string {
  if (!iso) return ""
  const day = auroraDayHeading(iso)
  const time = auroraFormatTime(iso)
  return time ? `${day} às ${time}` : day
}

interface TaskAreaMeta {
  label: string
  icon: typeof Boxes
  color: string
  cover: TaskCoverVariant
}

/**
 * Mesma heurística de área usada pelo Kanban (`deriveTaskArea`), considerando
 * também o título da tarefa e mantendo uma capa para o card da caixa de entrada.
 */
function taskAreaMeta(task: AuroraTask, channel: AuroraChannel | null): TaskAreaMeta {
  const haystack = [
    task.title,
    task.origin.label,
    task.origin.kind,
    channel?.slug ?? "",
    channel?.sector ?? "",
    channel?.name ?? "",
  ]
    .join(" ")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")

  if (/s&op|\bsop\b|curva abc|planejamento/.test(haystack)) {
    return { label: "S&OP", icon: Boxes, color: "#9282e4", cover: "sop" }
  }
  if (/import|embarque|conteiner|container|desembara|comex|cambio/.test(haystack)) {
    return { label: "Importações", icon: Ship, color: "#528cce", cover: "importacoes" }
  }
  if (/financ|fechamento|concilia|nota fiscal|\bnf\b|frete|contas a (pagar|receber)/.test(haystack)) {
    return { label: "Financeiro", icon: Landmark, color: "#3daf90", cover: "financeiro" }
  }
  if (/\bads\b|marketing|campanha|marketplace|roas|anuncio|midia/.test(haystack)) {
    return { label: "Central de Ads", icon: Megaphone, color: "#ed8a67", cover: "marketing" }
  }
  if (/operac|expedi|pedido|entrega|estoque|logist|romaneio|doca/.test(haystack)) {
    return { label: "Operações", icon: Truck, color: "#cd749b", cover: "operacoes" }
  }
  if (/comercial|venda|cliente|proposta|negocia/.test(haystack)) {
    return { label: "Comercial", icon: ChartNoAxesCombined, color: "#7753d9", cover: "comercial" }
  }
  if (/alerta|alert/.test(haystack)) {
    return { label: "Alerta", icon: Zap, color: "#ed8a67", cover: "sop" }
  }
  if (/calendar|agenda/.test(haystack)) {
    return { label: "Calendário", icon: CalendarDays, color: "#7753d9", cover: "sop" }
  }
  if (/admin|geral|configura/.test(haystack)) {
    return { label: "Administração", icon: Boxes, color: "#9282e4", cover: "sop" }
  }
  return {
    label: channel?.sector || task.origin.label || "Tarefa",
    icon: Boxes,
    color: "#9282e4",
    cover: "sop",
  }
}

const TASK_STATUS_META: Record<
  AuroraTaskStatus,
  { label: string; icon: typeof CircleDashed; tone: string; stage: number }
> = {
  todo: { label: "A fazer", icon: CircleDashed, tone: "", stage: 0 },
  doing: { label: "Em andamento", icon: CircleDot, tone: "text-[#7753d9] dark:text-[#b095ff]", stage: 1 },
  waiting: { label: "Aguardando", icon: Clock3, tone: "text-amber-600 dark:text-amber-300", stage: 1 },
  done: { label: "Concluído", icon: CircleCheck, tone: "text-emerald-600 dark:text-emerald-400", stage: 2 },
}

function countCheckedSteps(value: unknown): number {
  if (!Array.isArray(value)) return 0
  if (value.some((item) => typeof item === "boolean")) {
    return value.filter((item) => item === true).length
  }
  return value.length
}

function taskStageProgress(task: AuroraTask): { done: number; total: number } {
  const extended = task as AuroraTask & { steps?: unknown; checked?: unknown }
  if (Array.isArray(extended.steps) && extended.steps.length > 0) {
    const total = extended.steps.length
    return { done: Math.min(total, countCheckedSteps(extended.checked)), total }
  }
  return { done: 0, total: 0 }
}

function renderMessageBody(body: string): ReactNode {
  const pattern = /(@[\p{L}\p{N}._-]+)/gu
  const parts = body.split(pattern)
  return parts.map((part, index) =>
    part.startsWith("@") && part.length > 1 ? (
      <span key={index} className={styles.mentionPill}>
        {part}
      </span>
    ) : (
      <span key={index}>{part}</span>
    ),
  )
}

function PersonAvatar({
  initials,
  color,
  size = 38,
}: {
  initials: string
  color: string
  size?: number
}) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white select-none"
      style={{
        width: size,
        height: size,
        backgroundColor: color,
        fontSize: size >= 40 ? 13 : size >= 32 ? 12 : 10,
      }}
      aria-hidden="true"
    >
      {initials}
    </span>
  )
}

function KindIcon({ kind, className }: { kind: InboxItemKind; className?: string }) {
  switch (kind) {
    case "mention":
      return <AtSign className={className} aria-hidden="true" />
    case "pinned":
      return <Pin className={className} aria-hidden="true" />
    case "channel":
      return <Hash className={className} aria-hidden="true" />
    default:
      return <MessageSquare className={className} aria-hidden="true" />
  }
}

function InboxRowContent({ entry }: { entry: InboxEntry }) {
  return (
    <>
      <PersonAvatar initials={entry.authorInitials} color={entry.authorColor} size={37} />
      <span className={styles.rowLines}>
        <span className={styles.rowAuthorLine}>
          <span className={styles.rowAuthor}>{entry.authorName}</span>
          {entry.saved ? (
            <BookmarkCheck className={styles.rowSavedIcon} aria-hidden="true" />
          ) : null}
          <time className={styles.rowTime}>{rowTimestamp(entry.createdAt)}</time>
        </span>

        <strong className={styles.rowTitle} title={entry.title}>{entry.title}</strong>

        <small className={styles.rowPreview}>
          <KindIcon kind={entry.kind} className={styles.rowPreviewIcon} />
          <span className={styles.rowPreviewText}>{entry.actionLabel}</span>
        </small>
      </span>

      {entry.unread ? (
        <span className={styles.unreadDot} aria-label="Não lida" />
      ) : (
        <span className={cn(styles.unreadDot, styles.unreadDotHidden)} aria-hidden="true" />
      )}
    </>
  )
}

/**
 * Mantém itens removidos montados por alguns instantes para animar a saída.
 * A lista visível continua sendo a fonte da verdade; os itens em saída são
 * apenas fantasmas não interativos.
 */
function usePresenceList<T extends { id: string }>(items: T[], resetKey: string, exitMs = 190): T[] {
  const [exiting, setExiting] = useState<{ resetKey: string; entries: T[] }>({
    resetKey,
    entries: [],
  })
  const previousRef = useRef<T[]>(items)
  const previousResetRef = useRef(resetKey)
  const timersRef = useRef(new Map<string, number>())

  useEffect(() => {
    const previous = previousRef.current
    previousRef.current = items
    if (previousResetRef.current !== resetKey) {
      previousResetRef.current = resetKey
      timersRef.current.forEach((timer) => window.clearTimeout(timer))
      timersRef.current.clear()
      return
    }
    const liveIds = new Set(items.map((entry) => entry.id))
    const removed = previous.filter((entry) => !liveIds.has(entry.id))
    if (removed.length === 0) return
    const removedIds = new Set(removed.map((entry) => entry.id))
    setExiting((current) => {
      const base = current.resetKey === resetKey ? current.entries : []
      return {
        resetKey,
        entries: [...base.filter((entry) => !removedIds.has(entry.id)), ...removed],
      }
    })
    for (const entry of removed) {
      const existingTimer = timersRef.current.get(entry.id)
      if (existingTimer !== undefined) window.clearTimeout(existingTimer)
      const timer = window.setTimeout(() => {
        timersRef.current.delete(entry.id)
        setExiting((current) => ({
          resetKey: current.resetKey,
          entries: current.entries.filter((item) => item.id !== entry.id),
        }))
      }, exitMs)
      timersRef.current.set(entry.id, timer)
    }
  }, [exitMs, items, resetKey])

  useEffect(() => {
    const timers = timersRef.current
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer))
      timers.clear()
    }
  }, [])

  const liveIds = useMemo(() => new Set(items.map((entry) => entry.id)), [items])
  return useMemo(
    () =>
      (exiting.resetKey === resetKey ? exiting.entries : []).filter(
        (entry) => !liveIds.has(entry.id),
      ),
    [exiting, liveIds, resetKey],
  )
}

/* -------------------------------------------------------------------------- */
/*  Component                                                                 */
/* -------------------------------------------------------------------------- */

export function AuroraInboxWorkspace({
  onOpenChannel,
  onOpenSimulation,
  className,
}: {
  onOpenChannel: (channelSlug: string, messageId?: string | null) => void
  onOpenSimulation: () => void
  className?: string
}) {
  const {
    companySlug,
    channels,
    messages,
    tasks,
    people,
    viewer,
    actions,
    isLive,
    syncStatus,
    isLoading,
  } = useAuroraWorkspace()
  const peopleMap = useAuroraPeopleMap(people)

  const [filter, setFilter] = useState<InboxFilter>("all")
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false)
  const [openedIds, setOpenedIds] = useState<Set<string>>(() => new Set())
  const [manualUnreadIds, setManualUnreadIds] = useState<Set<string>>(() => new Set())
  const [replyOpen, setReplyOpen] = useState(false)
  const [replyDraft, setReplyDraft] = useState("")
  const replyInputRef = useRef<HTMLTextAreaElement | null>(null)

  const [taskDialogMessage, setTaskDialogMessage] = useState<AuroraMessage | null>(null)
  const [taskDialogTitle, setTaskDialogTitle] = useState("")
  const [taskDialogDueDate, setTaskDialogDueDate] = useState("")
  const [taskDialogAssigneeId, setTaskDialogAssigneeId] = useState(viewer.id)

  const savedStorageKey = companySlug ? `aurora-inbox-saved:${companySlug}:${viewer.id}` : ""
  const [savedIds, toggleSavedId] = useSavedInboxIds(savedStorageKey)

  const channelById = useMemo(() => new Map(channels.map((channel) => [channel.id, channel])), [channels])
  const taskById = useMemo(() => new Map(tasks.map((task) => [task.id, task])), [tasks])
  const taskByMessageId = useMemo(() => {
    const map = new Map<string, AuroraTask>()
    for (const task of tasks) {
      const msgId = task.messageId ?? task.origin.messageId
      if (msgId && !map.has(msgId)) map.set(msgId, task)
    }
    return map
  }, [tasks])

  const inbox = useMemo(
    () => buildAuroraInbox({ channels, messages, viewerId: viewer.id }),
    [channels, messages, viewer.id],
  )

  const connection: "live" | "pending" | "offline" =
    isLive || syncStatus === "synced"
      ? "live"
      : syncStatus === "pending" || syncStatus === "partial" || syncStatus === "checking"
        ? "pending"
        : "offline"

  const allEntries = useMemo<InboxEntry[]>(() => {
    const entries: InboxEntry[] = []
    const coveredChannelIds = new Set<string>()
    const unreadChannelIds = new Set(inbox.unreadChannels.map((channel) => channel.id))

    const candidateIds = new Set<string>()
    for (const message of inbox.mentions) candidateIds.add(message.id)
    for (const message of inbox.pinned) candidateIds.add(message.id)
    for (const message of messages) {
      const isMention = message.mentions.includes(viewer.id)
      const isUnreadByStore = !message.readBy.includes(viewer.id) && message.authorId !== viewer.id
      const channel = channelById.get(message.channelId)
      const linkedTask =
        (message.taskId ? taskById.get(message.taskId) : undefined) ?? taskByMessageId.get(message.id)
      const pendingInChannel = isUnreadByStore && (isMention || (channel ? unreadChannelIds.has(channel.id) : false))
      if (
        isMention ||
        message.pinned ||
        message.replies.length > 0 ||
        Boolean(linkedTask) ||
        savedIds.has(message.id) ||
        pendingInChannel ||
        openedIds.has(message.id)
      ) {
        candidateIds.add(message.id)
      }
    }

    const sortedMessages = messages
      .filter((message) => channelById.has(message.channelId) && candidateIds.has(message.id))
      .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))

    for (const message of sortedMessages) {
      const isMention = message.mentions.includes(viewer.id)
      const isPinned = message.pinned
      const hasReplies = message.replies.length > 0
      const linkedTask =
        (message.taskId ? taskById.get(message.taskId) : undefined) ?? taskByMessageId.get(message.id) ?? null
      const isUnreadByStore = !message.readBy.includes(viewer.id) && message.authorId !== viewer.id
      const isBookmarked = savedIds.has(message.id)
      const channel = channelById.get(message.channelId) ?? null
      if (channel && isUnreadByStore) coveredChannelIds.add(channel.id)
      const author = peopleMap.get(message.authorId)
      const authorName = author?.name || message.authorName || "Colega"
      const authorInitials = author?.initials || initialsOf(authorName)
      const authorColor = author?.color || colorForSeed(authorName)
      const channelLabel = channel ? (channel.kind === "dm" ? channel.name : `#${channel.name}`) : "Canal"

      const kind: InboxItemKind = isMention ? "mention" : isPinned ? "pinned" : "thread"
      const actionLabel = isMention
        ? `mencionou você · ${channelLabel}`
        : isPinned
          ? `fixou uma mensagem · ${channelLabel}`
          : hasReplies
            ? `${message.replies.length} ${message.replies.length === 1 ? "resposta" : "respostas"} · ${channelLabel}`
            : linkedTask
              ? `vinculou uma tarefa · ${channelLabel}`
              : `enviou uma mensagem · ${channelLabel}`

      const unread =
        manualUnreadIds.has(message.id) ||
        (isUnreadByStore && (isMention || (channel ? unreadChannelIds.has(channel.id) : false)))

      entries.push({
        id: message.id,
        kind,
        title: linkedTask?.title || subjectFromBody(message.body, `Mensagem em ${channelLabel}`),
        actionLabel,
        createdAt: message.createdAt,
        unread,
        saved: isPinned || isBookmarked,
        authorName,
        authorInitials,
        authorColor,
        channel,
        channelLabel,
        message,
        linkedTask,
        replyCount: message.replies.length,
      })
    }

    const unreadChannelSet = new Set(inbox.unreadChannels.map((channel) => channel.id))
    for (const channel of channels) {
      const entryId = `channel:${channel.id}`
      const isUnread = unreadChannelSet.has(channel.id)
      if (coveredChannelIds.has(channel.id)) continue
      if (!isUnread && !openedIds.has(entryId)) continue
      const channelLabel = channel.kind === "dm" ? channel.name : `#${channel.name}`
      entries.push({
        id: entryId,
        kind: "channel",
        title: channel.description || `Novas mensagens em ${channelLabel}`,
        actionLabel:
          channel.unreadCount > 0
            ? `${channel.unreadCount} ${channel.unreadCount === 1 ? "não lida" : "não lidas"} · ${channelLabel}`
            : `Canal ${channelLabel}`,
        createdAt: channel.lastActivityAt,
        unread: isUnread || manualUnreadIds.has(entryId),
        saved: savedIds.has(entryId),
        authorName: channel.sector || channel.name,
        authorInitials: initialsOf(channel.name),
        authorColor: colorForSeed(channel.slug),
        channel,
        channelLabel,
        message: null,
        linkedTask: null,
        replyCount: 0,
      })
    }

    return entries.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))
  }, [
    channelById,
    channels,
    inbox,
    manualUnreadIds,
    messages,
    openedIds,
    peopleMap,
    savedIds,
    taskById,
    taskByMessageId,
    viewer.id,
  ])

  const visibleEntries = useMemo(() => {
    switch (filter) {
      case "mentions":
        return allEntries.filter((entry) => entry.kind === "mention")
      case "threads":
        return allEntries.filter((entry) => entry.kind === "thread" || entry.kind === "channel" || entry.replyCount > 0)
      case "saved":
        return allEntries.filter((entry) => entry.saved)
      default:
        return allEntries
    }
  }, [allEntries, filter])

  const exitingEntries = usePresenceList(visibleEntries, filter)

  const activeEntry = useMemo(() => {
    if (visibleEntries.length === 0) return null
    if (selectedId) {
      const found = visibleEntries.find((entry) => entry.id === selectedId)
      if (found) return found
    }
    return visibleEntries[0]
  }, [selectedId, visibleEntries])

  const unreadCount = Math.max(inbox.total, allEntries.filter((entry) => entry.unread).length)

  const activeChannel = activeEntry?.channel ?? channels[0] ?? null
  const activeChannelSlug = activeChannel?.slug ?? "geral"

  const bannerAvatars = useMemo<AuroraWorkBannerAvatar[]>(() => {
    const memberSet = activeChannel ? new Set(activeChannel.memberIds) : null
    const pool = memberSet && memberSet.size > 0
      ? people.filter((person) => memberSet.has(person.id))
      : people
    const chosen = (pool.length > 0 ? pool : people).slice(0, 3)
    return chosen.map((person) => ({
      name: person.name,
      initials: person.initials,
      src: person.avatarUrl,
      color: person.color,
    }))
  }, [activeChannel, people])

  function rememberOpened(entryId: string) {
    setOpenedIds((prev) => {
      if (prev.has(entryId)) return prev
      const next = new Set(prev)
      next.add(entryId)
      return next
    })
  }

  function clearManualUnread(entryId: string) {
    setManualUnreadIds((prev) => {
      if (!prev.has(entryId)) return prev
      const next = new Set(prev)
      next.delete(entryId)
      return next
    })
  }

  /**
   * Marca no workspace somente o que ainda está pendente no store. Um item
   * marcado como não lido apenas nesta sessão não pode decrementar de novo a
   * contagem do canal.
   */
  function applyReadState(entry: InboxEntry) {
    if (entry.message) {
      if (!entry.message.readBy.includes(viewer.id)) {
        actions.markMentionRead(entry.message.id)
      }
    } else if (entry.channel && entry.channel.unreadCount > 0) {
      actions.markChannelRead(entry.channel.id)
    }
  }

  function selectEntry(entry: InboxEntry) {
    setSelectedId(entry.id)
    setMobileDetailOpen(true)
    rememberOpened(entry.id)
    setReplyOpen(false)
    setReplyDraft("")
    if (entry.unread) {
      applyReadState(entry)
      clearManualUnread(entry.id)
    }
  }

  function handleMarkAllRead() {
    const handledChannelIds = new Set<string>()
    for (const channel of channels) {
      if (channel.unreadCount > 0) {
        actions.markChannelRead(channel.id)
        handledChannelIds.add(channel.id)
      }
    }
    for (const entry of allEntries) {
      if (!entry.unread || !entry.message) continue
      if (handledChannelIds.has(entry.message.channelId)) continue
      if (!entry.message.readBy.includes(viewer.id)) {
        actions.markMentionRead(entry.message.id)
      }
    }
    if (activeEntry) rememberOpened(activeEntry.id)
    setManualUnreadIds(new Set())
  }

  function handleToggleRead(entry: InboxEntry) {
    rememberOpened(entry.id)
    if (entry.unread) {
      applyReadState(entry)
      clearManualUnread(entry.id)
    } else {
      setManualUnreadIds((prev) => {
        const next = new Set(prev)
        next.add(entry.id)
        return next
      })
    }
  }

  function handleToggleBookmark(entry: InboxEntry) {
    const isPinned = Boolean(entry.message?.pinned)
    const isBookmarked = savedIds.has(entry.id)
    if (isPinned && entry.message) {
      actions.togglePin(entry.message.id)
    }
    if (isBookmarked) {
      toggleSavedId(entry.id)
    } else if (!isPinned) {
      toggleSavedId(entry.id)
    }
  }

  function handleOpenReply() {
    if (!activeEntry) return
    if (!activeEntry.message || !activeEntry.channel) {
      onOpenChannel(activeEntry.channel?.slug ?? activeChannelSlug)
      return
    }
    setReplyOpen(true)
    setTimeout(() => replyInputRef.current?.focus(), 20)
  }

  function handleSendReply() {
    if (!activeEntry?.message || !activeEntry.channel) return
    const text = replyDraft.trim()
    if (!text) return
    actions.sendMessage(activeEntry.channel.id, text, activeEntry.message.id)
    setReplyDraft("")
    setReplyOpen(false)
  }

  function openCreateTaskDialog(entry: InboxEntry) {
    if (!entry.message) return
    setTaskDialogMessage(entry.message)
    setTaskDialogTitle(entry.title)
    setTaskDialogDueDate("")
    setTaskDialogAssigneeId(viewer.id)
  }

  function handleCreateTaskFromMessage() {
    if (!taskDialogMessage) return
    const title = taskDialogTitle.trim()
    if (!title) return
    actions.createTaskFromMessage(taskDialogMessage.id, {
      title,
      dueDate: taskDialogDueDate || null,
      assigneeId: taskDialogAssigneeId || null,
    })
    setTaskDialogMessage(null)
  }

  const assigneeOptions = useMemo(() => {
    if (people.some((person) => person.id === viewer.id)) return people
    return [viewer, ...people]
  }, [people, viewer])

  const loadingInbox = isLoading || (syncStatus === "checking" && !allEntries.length)
  const filterTabs: ReadonlyArray<{ id: InboxFilter; label: string; icon: typeof Inbox }> = [
    { id: "all", label: "Tudo", icon: Inbox },
    { id: "mentions", label: "Menções", icon: AtSign },
    { id: "threads", label: "Conversas", icon: MessageSquare },
    { id: "saved", label: "Salvos", icon: Bookmark },
  ]

  return (
    <div className={cn(styles.shell, className)}>
      <AuroraWorkBanner
        scene="entrada"
        layout="workspace"
        primary
        title="Caixa de entrada"
        channel={
          activeChannel
            ? {
                label: activeChannel.name,
                avatars: bannerAvatars,
                onClick: () => onOpenChannel(activeChannel.slug),
                title: `Abrir #${activeChannel.name}`,
              }
            : undefined
        }
        tools={
          <>
            <AuroraWorkBannerButton onClick={handleMarkAllRead} disabled={unreadCount === 0}
              aria-label="Marcar tudo como lido" title="Marcar tudo como lido">
              <CheckCheck className="size-4" aria-hidden="true" />
              <span className="hidden md:inline">Marcar tudo como lido</span>
              <span className="md:hidden">Ler tudo</span>
            </AuroraWorkBannerButton>
            <AuroraWorkBannerButton onClick={() => onOpenChannel(activeChannelSlug)}>
              <SquarePen className="size-3.5" aria-hidden="true" />
              <span>Conversar</span>
            </AuroraWorkBannerButton>
            <AuroraWorkBannerButton
              onClick={onOpenSimulation}
              aria-label="Simulação"
              title="Abrir um cenário local, sem dados reais e sem enviar nada"
            >
              <FlaskConical className="size-3.5" aria-hidden="true" />
              <span>Simulação</span>
            </AuroraWorkBannerButton>
          </>
        }
      />

      <div className={styles.body}>
        {/* Filter Bar */}
        <div className={styles.filterBar}>
          <div role="group" aria-label="Filtrar caixa de entrada" className={styles.segmented}>
            {filterTabs.map((tab) => {
              const Icon = tab.icon
              const active = filter === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setFilter(tab.id)
                    setMobileDetailOpen(false)
                  }}
                  className={cn(styles.segmentButton, active && styles.segmentButtonActive)}
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              )
            })}
          </div>

          <div className={styles.tallyCluster} role="status">
            {connection !== "live" ? (
              <span
                className={styles.offlinePill}
                title={
                  syncStatus === "partial"
                    ? "Alguns dados não foram carregados."
                    : connection === "pending"
                    ? "Há alterações aguardando confirmação do servidor."
                    : "Sem conexão com a API; exibindo dados salvos neste dispositivo."
                }
              >
                <span className={styles.offlineDot} aria-hidden="true" />
                <span>{syncStatus === "partial" ? "Sincronização parcial" : connection === "pending" ? "Sincronizando" : "Offline"}</span>
              </span>
            ) : null}
            <span hidden={loadingInbox || (connection !== "live" && !unreadCount)} className="tabular-nums">
              {unreadCount > 0
                ? `${unreadCount} ${unreadCount === 1 ? "não lida" : "não lidas"}`
                : "Tudo lido"}
            </span>
          </div>
        </div>

        {/* Main Content */}
        {loadingInbox ? (
          <div className={styles.emptyState} role="status">
            <p className="text-sm">Carregando caixa de entrada…</p>
          </div>
        ) : visibleEntries.length === 0 ? (
          <div className={styles.emptyState}>
            {filter === "saved" ? (
              <Bookmark className={styles.emptyIcon} aria-hidden="true" />
            ) : (
              <Inbox className={styles.emptyIcon} aria-hidden="true" />
            )}
            <p className={styles.emptyTitle}>
              {filter === "saved"
                ? "Nenhuma mensagem salva"
                : filter === "mentions"
                  ? "Nenhuma menção por aqui"
                  : filter === "threads"
                    ? "Nenhuma conversa pendente"
                    : connection === "live" ? "Tudo em dia por aqui" : "Nenhuma mensagem disponível"}
            </p>
            <p className={styles.emptyCopy}>
              {filter === "all"
                ? "Quando alguém mencionar você, fixar uma mensagem ou atualizar uma conversa nos canais, ela aparece aqui."
                : "Não há itens neste filtro no momento."}
            </p>
            {filter !== "all" ? (
              <button type="button" onClick={() => setFilter("all")} className={cn(styles.secondaryCta, "mt-2")}>
                Voltar à caixa de entrada
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenChannel(activeChannelSlug)}
                className={cn(styles.secondaryCta, "mt-2")}
              >
                Abrir colaboração
              </button>
            )}
          </div>
        ) : (
          <div className={styles.columns} data-mobile-detail={mobileDetailOpen ? "true" : "false"}>
            {/* Left — Notification List */}
            <section aria-label="Lista de notificações" className={styles.listColumn}>
              {visibleEntries.map((entry, index) => {
                const selected = activeEntry?.id === entry.id
                return (
                  <button
                    key={entry.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => selectEntry(entry)}
                    style={{ "--ai-row-index": Math.min(index, 8) } as CSSProperties}
                    className={cn(
                      styles.row,
                      selected && styles.rowSelected,
                      !entry.unread && styles.rowRead,
                    )}
                  >
                    <InboxRowContent entry={entry} />
                  </button>
                )
              })}
              {exitingEntries.map((entry) => (
                <div
                  key={`exit:${entry.id}`}
                  className={cn(styles.row, styles.rowExit, !entry.unread && styles.rowRead)}
                  aria-hidden="true"
                >
                  <InboxRowContent entry={entry} />
                </div>
              ))}
            </section>

            {/* Right — Detail Preview Pane */}
            {activeEntry ? (
              <section
                key={activeEntry.id}
                aria-label="Visualização da mensagem"
                className={styles.detailPane}
                data-reply-open={replyOpen ? "true" : "false"}
              >
                {/* Header */}
                <div className={styles.readerTools}>
                  <button
                    type="button"
                    className={styles.mobileBack}
                    onClick={() => setMobileDetailOpen(false)}
                    aria-label="Voltar para a caixa de entrada"
                    title="Voltar"
                  >
                    <ChevronLeft className="size-5" aria-hidden="true" />
                    <span>Voltar</span>
                  </button>
                  <Link
                    href={buildTarefasHref({
                      tab: "colaboracao",
                      canal: activeEntry.channel?.slug ?? activeChannelSlug,
                      mensagem: activeEntry.message?.id ?? null,
                    })}
                    onClick={(event) => {
                      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
                      event.preventDefault()
                      onOpenChannel(
                        activeEntry.channel?.slug ?? activeChannelSlug,
                        activeEntry.message?.id ?? null,
                      )
                    }}
                    className={styles.channelHeading}
                    title="Abrir mensagem no canal"
                  >
                    {activeEntry.channel?.kind === "dm" ? (
                      <AtSign className="size-[17px]" aria-hidden="true" />
                    ) : (
                      <Hash className="size-[17px]" aria-hidden="true" />
                    )}
                    <span>{activeEntry.channel?.name ?? "geral"}</span>
                    <ArrowUpRight className={cn("size-[15px]", styles.channelArrow)} aria-hidden="true" />
                  </Link>

                  <div className="ml-auto flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleRead(activeEntry)}
                      className={styles.iconAction}
                      title={activeEntry.unread ? "Marcar como lida" : "Marcar como não lida"}
                      aria-label={activeEntry.unread ? "Marcar como lida" : "Marcar como não lida"}
                    >
                      {activeEntry.unread ? <MailOpen className="size-[17px]" /> : <Mail className="size-[17px]" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleBookmark(activeEntry)}
                      className={cn(styles.iconAction, activeEntry.saved && styles.iconActionActive)}
                      title={activeEntry.saved ? "Remover dos salvos" : "Salvar para depois"}
                      aria-label={activeEntry.saved ? "Remover dos salvos" : "Salvar para depois"}
                    >
                      {activeEntry.saved ? (
                        <BookmarkCheck className="size-[17px]" />
                      ) : (
                        <Bookmark className="size-[17px]" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Sender */}
                <div className={styles.sender}>
                  <PersonAvatar initials={activeEntry.authorInitials} color={activeEntry.authorColor} size={40} />
                  <div className={styles.senderCopy}>
                    <div className={styles.senderName}>{activeEntry.authorName}</div>
                    <div className={styles.senderTime}>{detailTimestamp(activeEntry.createdAt)}</div>
                  </div>
                </div>

                {/* Rich Message Body */}
                <p className={styles.messageBody}>
                  {activeEntry.message
                    ? renderMessageBody(activeEntry.message.body)
                    : activeEntry.title}
                </p>

                {/* Embedded Task Preview Card */}
                {activeEntry.linkedTask ? (
                  <LinkedTaskCard
                    task={activeEntry.linkedTask}
                    channel={activeEntry.channel}
                    peopleMap={peopleMap}
                  />
                ) : null}

                {/* Thread Replies Preview */}
                {activeEntry.message && activeEntry.message.replies.length > 0 ? (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenChannel(
                        activeEntry.channel?.slug ?? activeChannelSlug,
                        activeEntry.message?.id ?? null,
                      )
                    }
                    className={styles.threadLink}
                  >
                    <span className="flex -space-x-1.5">
                      {activeEntry.message.replies.slice(0, 3).map((reply) => {
                        const person = peopleMap.get(reply.authorId)
                        const name = person?.name || reply.authorName || "Colega"
                        return (
                          <span
                            key={reply.id}
                            className="inline-flex size-6 items-center justify-center rounded-full border-2 border-card text-[9px] font-semibold text-white"
                            style={{ backgroundColor: person?.color || colorForSeed(name) }}
                            aria-hidden="true"
                          >
                            {person?.initials || initialsOf(name)}
                          </span>
                        )
                      })}
                    </span>
                    <span>
                      {activeEntry.message.replies.length}{" "}
                      {activeEntry.message.replies.length === 1 ? "resposta na conversa" : "respostas na conversa"}
                    </span>
                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                  </button>
                ) : null}

                {/* Inline Quick-Reply Composer */}
                {replyOpen && activeEntry.message && activeEntry.channel ? (
                  <div className={styles.replyBox}>
                    <textarea
                      ref={replyInputRef}
                      value={replyDraft}
                      onChange={(event) => setReplyDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                          event.preventDefault()
                          handleSendReply()
                        }
                      }}
                      aria-label={`Responder para ${activeEntry.authorName} em ${
                        activeEntry.channel.kind === "dm" ? activeEntry.channel.name : `#${activeEntry.channel.name}`
                      }`}
                      placeholder={`Responder para ${activeEntry.authorName} em ${
                        activeEntry.channel.kind === "dm" ? activeEntry.channel.name : `#${activeEntry.channel.name}`
                      }…`}
                      className={styles.replyInput}
                    />
                    <div className="mt-2 flex items-center justify-between gap-2 border-t border-border/60 pt-2">
                      <span className="text-[11px] text-muted-foreground">Ctrl+Enter para enviar</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setReplyOpen(false)
                            setReplyDraft("")
                          }}
                          className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={handleSendReply}
                          disabled={!replyDraft.trim()}
                          className={cn(
                            styles.primaryCta,
                            "h-8 px-3 text-xs disabled:pointer-events-none disabled:opacity-45",
                          )}
                        >
                          <Send className="size-3.5" aria-hidden="true" />
                          <span>Enviar</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}

                {/* Action Footer */}
                <div className={styles.actionFooter}>
                  {activeEntry.message && (activeEntry.channel ? !replyOpen : activeEntry.linkedTask) ? (
                    <button type="button" onClick={handleOpenReply} className={styles.primaryCta}>
                      {activeEntry.channel ? (
                        <Reply className="size-4" aria-hidden="true" />
                      ) : (
                        <ArrowUpRight className="size-4" aria-hidden="true" />
                      )}
                      <span>{activeEntry.channel ? "Responder" : "Abrir conversa"}</span>
                    </button>
                  ) : null}

                  {activeEntry.linkedTask ? (
                    <Link
                      href={buildTarefasHref({ taskId: activeEntry.linkedTask.id })}
                      className={styles.secondaryCta}
                    >
                      <SquareCheckBig className="size-[15px]" aria-hidden="true" />
                      <span>Ver tarefa</span>
                    </Link>
                  ) : activeEntry.message ? (
                    <>
                      <button
                        type="button"
                        onClick={() => openCreateTaskDialog(activeEntry)}
                        className={styles.secondaryCta}
                      >
                        <Plus className="size-4" aria-hidden="true" />
                        <span>Criar tarefa</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenChannel(
                            activeEntry.channel?.slug ?? activeChannelSlug,
                            activeEntry.message?.id ?? null,
                          )
                        }
                        className={styles.secondaryCta}
                      >
                        <ArrowUpRight className="size-4" aria-hidden="true" />
                        <span>Abrir conversa</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenChannel(activeEntry.channel?.slug ?? activeChannelSlug)}
                      className={styles.primaryCta}
                    >
                      <ArrowUpRight className="size-4" aria-hidden="true" />
                      <span>Abrir conversa</span>
                    </button>
                  )}
                </div>
              </section>
            ) : null}
          </div>
        )}
      </div>

      <Dialog
        open={Boolean(taskDialogMessage)}
        onOpenChange={(open) => {
          if (!open) setTaskDialogMessage(null)
        }}
      >
        <DialogContent className={cn(styles.taskDialog, "sm:max-w-md")}>
          <DialogHeader>
            <DialogTitle>Criar tarefa da mensagem</DialogTitle>
            <DialogDescription>
              Defina título, prazo e responsável. A tarefa fica vinculada à mensagem no canal.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              handleCreateTaskFromMessage()
            }}
            className="space-y-3"
          >
            <label className="block text-[11px] font-medium text-muted-foreground">
              Título
              <Input
                value={taskDialogTitle}
                onChange={(event) => setTaskDialogTitle(event.target.value)}
                placeholder="O que precisa ser feito?"
                maxLength={115}
                className="mt-1 h-9 text-xs"
                autoFocus
              />
            </label>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="block text-[11px] font-medium text-muted-foreground">
                Prazo
                <Input
                  type="date"
                  value={taskDialogDueDate}
                  onChange={(event) => setTaskDialogDueDate(event.target.value)}
                  className="mt-1 h-9 text-xs"
                />
              </label>
              <label className="block text-[11px] font-medium text-muted-foreground">
                Responsável
                <NativeSelect
                  value={taskDialogAssigneeId}
                  onChange={(event) => setTaskDialogAssigneeId(event.target.value)}
                  className="mt-1 h-9 w-full text-xs"
                >
                  {assigneeOptions.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.name}
                    </option>
                  ))}
                </NativeSelect>
              </label>
            </div>
            <DialogFooter>
              <button
                type="button"
                className={styles.secondaryCta}
                onClick={() => setTaskDialogMessage(null)}
              >
                Cancelar
              </button>
              <button type="submit" className={styles.primaryCta} disabled={!taskDialogTitle.trim()}>
                <Plus className="size-4" aria-hidden="true" />
                <span>Criar tarefa</span>
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function LinkedTaskCard({
  task,
  channel,
  peopleMap,
}: {
  task: AuroraTask
  channel: AuroraChannel | null
  peopleMap: Map<string, AuroraPerson>
}) {
  const assignee = task.assigneeId ? peopleMap.get(task.assigneeId) : undefined
  const assigneeName = assignee?.name || task.assigneeName || "Sem responsável"
  const assigneeInitials = assignee?.initials || initialsOf(assigneeName)
  const assigneeColor = assignee?.color || colorForSeed(assigneeName)
  const statusMeta = TASK_STATUS_META[task.status] ?? TASK_STATUS_META.todo
  const StatusIcon = statusMeta.icon
  const area = taskAreaMeta(task, channel)
  const AreaIcon = area.icon
  const progress = taskStageProgress(task)
  const progressPercent = progress.total > 0 ? Math.min(100, Math.max(0, (progress.done / progress.total) * 100)) : 0

  return (
    <Link href={buildTarefasHref({ taskId: task.id })} className={styles.taskCard}>
      <div className={styles.taskCover}>
        <TaskCoverIllustration variant={area.cover} />
      </div>
      <div className={styles.taskBody}>
        <div className={styles.taskAreaRow}>
          <span className={styles.taskAreaLabel}>
            <AreaIcon className="size-[14px] shrink-0" style={{ color: area.color }} aria-hidden="true" />
            <span>{area.label}</span>
          </span>
          <ArrowUpRight className={styles.taskAreaArrow} aria-hidden="true" />
        </div>

        <strong className={styles.taskTitle}>{task.title}</strong>

        <div className={styles.taskMeta}>
          {task.assigneeId || task.assigneeName ? (
            <PersonAvatar initials={assigneeInitials} color={assigneeColor} size={24} />
          ) : null}
          <span className={styles.taskAssignee} title={assigneeName}>{assigneeName}</span>
          <span className={cn(styles.taskStatus, statusMeta.tone)}>
            <StatusIcon className="size-[15px] shrink-0" aria-hidden="true" />
            {statusMeta.label}
          </span>
        </div>

        <div className={styles.taskSteps} hidden={!progress.total}>
          <div className={styles.progressTrack} aria-hidden="true">
            <div className={styles.progressFill} style={{ width: `${progressPercent}%` }} />
          </div>
          <span className="tabular-nums">
            {progress.done}/{progress.total} etapas
          </span>
        </div>
      </div>
    </Link>
  )
}
