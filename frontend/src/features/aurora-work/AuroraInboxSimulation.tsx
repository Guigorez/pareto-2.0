"use client"

import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react"
import {
  ArrowUpRight,
  AtSign,
  Bookmark,
  BookmarkCheck,
  Boxes,
  CalendarDays,
  ChartNoAxesCombined,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  CircleCheck,
  CircleDashed,
  CircleDot,
  Clock3,
  FlaskConical,
  Hash,
  Inbox,
  Info,
  Landmark,
  Mail,
  MailOpen,
  Megaphone,
  MessageSquare,
  Plus,
  Reply,
  Send,
  Ship,
  SquareCheckBig,
  Truck,
  X,
} from "lucide-react"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

import { AuroraWorkBanner, AuroraWorkBannerButton } from "./AuroraWorkBanner"
import { TaskCoverIllustration, type TaskCoverVariant } from "./AuroraWorkVisuals"
import inboxStyles from "./AuroraInbox.module.css"
import styles from "./AuroraInboxSimulation.module.css"
import type {
  AuroraPerson,
  AuroraReply,
  AuroraTask,
  AuroraTaskStatus,
} from "./types"
import {
  AURORA_INBOX_SIMULATION,
  appendAuroraInboxSimulationReply,
  auroraInboxSimulationReplyTimestamp,
  buildAuroraInboxSimulation,
  buildAuroraInboxSimulationReply,
  type AuroraInboxSimulationEntry,
  type AuroraInboxSimulationFilter,
  type AuroraInboxSimulationKind,
} from "./aurora-inbox-simulation"

/**
 * O cenário é fixo em 11/12/2026 no fuso de São Paulo; formatar com o fuso do
 * cenário evita que a demonstração mude de horário conforme a máquina.
 */
const SIMULATION_TIME_ZONE = "America/Sao_Paulo"

function simulationFormatTime(iso: string): string {
  if (!iso) return ""
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: SIMULATION_TIME_ZONE,
  }).format(date)
}

function simulationFormatDate(
  iso: string,
  options: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short" },
): string {
  if (!iso) return ""
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  return new Intl.DateTimeFormat("pt-BR", { ...options, timeZone: SIMULATION_TIME_ZONE }).format(date)
}

const TASK_STATUS_META: Record<
  AuroraTaskStatus,
  { label: string; icon: typeof CircleDashed; tone: string }
> = {
  todo: { label: "A fazer", icon: CircleDashed, tone: "" },
  doing: { label: "Em andamento", icon: CircleDot, tone: "text-[#7753d9] dark:text-[#b095ff]" },
  waiting: { label: "Aguardando", icon: Clock3, tone: "text-amber-600 dark:text-amber-300" },
  done: { label: "Concluído", icon: CircleCheck, tone: "text-emerald-600 dark:text-emerald-400" },
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "?"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function rowTimestamp(iso: string): string {
  return simulationFormatTime(iso)
}

function detailTimestamp(iso: string): string {
  const day = simulationFormatDate(iso, { day: "2-digit", month: "long" })
  const time = simulationFormatTime(iso)
  return time ? `${day} às ${time}` : day
}

function formatDueDate(value: string | null | undefined): string {
  if (!value) return "Sem prazo"
  const [year, month, day] = value.split("-")
  if (!year || !month || !day) return value
  return `${day}/${month}/${year}`
}

function renderMessageBody(body: string): ReactNode {
  const pattern = /(@[\p{L}\p{N}._-]+)/gu
  const parts = body.split(pattern)
  return parts.map((part, index) =>
    part.startsWith("@") && part.length > 1 ? (
      <span key={index} className={inboxStyles.mentionPill}>
        {part}
      </span>
    ) : (
      <span key={index}>{part}</span>
    ),
  )
}

function taskStageProgress(task: AuroraTask): { done: number; total: number } {
  const total = Array.isArray(task.steps) ? task.steps.length : 0
  const done = Array.isArray(task.checked) ? Math.min(total, task.checked.length) : 0
  return { done, total }
}

interface TaskAreaMeta {
  label: string
  icon: typeof Boxes
  color: string
  cover: TaskCoverVariant
}

function taskAreaMeta(task: AuroraTask): TaskAreaMeta {
  const label = task.areaLabel ?? task.origin.label ?? "Tarefa"
  const normalized = label
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")

  if (/import|embarque|conteiner|comex/.test(normalized)) {
    return { label, icon: Ship, color: "#528cce", cover: "importacoes" }
  }
  if (/financ|fechamento|concilia|nota fiscal|frete/.test(normalized)) {
    return { label, icon: Landmark, color: "#3daf90", cover: "financeiro" }
  }
  if (/\bads\b|marketing|campanha|roas|anuncio/.test(normalized)) {
    return { label, icon: Megaphone, color: "#ed8a67", cover: "marketing" }
  }
  if (/operac|expedi|pedido|entrega|estoque|logist/.test(normalized)) {
    return { label, icon: Truck, color: "#cd749b", cover: "operacoes" }
  }
  if (/comercial|venda|cliente|proposta/.test(normalized)) {
    return { label, icon: ChartNoAxesCombined, color: "#7753d9", cover: "comercial" }
  }
  return { label, icon: Boxes, color: "#9282e4", cover: "sop" }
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

function KindIcon({
  kind,
  className,
}: {
  kind: AuroraInboxSimulationKind
  className?: string
}) {
  switch (kind) {
    case "mention":
      return <AtSign className={className} aria-hidden="true" />
    case "indicator":
      return <ChartNoAxesCombined className={className} aria-hidden="true" />
    case "shipment":
      return <Ship className={className} aria-hidden="true" />
    default:
      return <MessageSquare className={className} aria-hidden="true" />
  }
}

export interface AuroraInboxSimulationProps {
  onExit: () => void
  className?: string
}

/**
 * Caixa de entrada em modo Simulação.
 *
 * O componente não recebe o workspace, não importa dados reais e não chama
 * nenhuma action de escrita. Todo o estado (leitura, filtros, marcadores,
 * respostas e prévia de tarefa) é efêmero e morre ao sair.
 */
export function AuroraInboxSimulation({ onExit, className }: AuroraInboxSimulationProps) {
  const dataset = AURORA_INBOX_SIMULATION
  const [filter, setFilter] = useState<AuroraInboxSimulationFilter>("all")
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false)
  const [readIds, setReadIds] = useState<Set<string>>(() => new Set())
  const [savedIds, setSavedIds] = useState<Set<string>>(() => new Set())
  const [replies, setReplies] = useState<Record<string, AuroraReply[]>>({})
  const [replyOpen, setReplyOpen] = useState(false)
  const [replyDraft, setReplyDraft] = useState("")
  const [expandedThreadIds, setExpandedThreadIds] = useState<Set<string>>(() => new Set())
  const [taskPreviewId, setTaskPreviewId] = useState<string | null>(null)
  const [statusMessage, setStatusMessage] = useState("")
  const replyInputRef = useRef<HTMLTextAreaElement | null>(null)
  const replyCounter = useRef(0)

  const model = useMemo(
    () => buildAuroraInboxSimulation({ dataset, filter, readIds, savedIds, replies }),
    [dataset, filter, readIds, savedIds, replies],
  )

  const peopleById = useMemo(
    () => new Map(dataset.people.map((person) => [person.id, person])),
    [dataset.people],
  )

  const activeEntry = useMemo(() => {
    if (model.visible.length === 0) return null
    if (selectedId) {
      const found = model.visible.find((entry) => entry.id === selectedId)
      if (found) return found
    }
    return model.visible[0]
  }, [model.visible, selectedId])

  const activeTask = useMemo(
    () => (taskPreviewId ? dataset.tasks.find((task) => task.id === taskPreviewId) ?? null : null),
    [dataset.tasks, taskPreviewId],
  )

  const simulatedReplyIds = useMemo(
    () => new Set(Object.values(replies).flat().map((reply) => reply.id)),
    [replies],
  )

  const bannerAvatars = useMemo(() => {
    const memberSet = activeEntry ? new Set(activeEntry.channel.memberIds) : null
    const pool = memberSet
      ? dataset.people.filter((person) => memberSet.has(person.id))
      : dataset.people
    return (pool.length > 0 ? pool : dataset.people).slice(0, 3)
  }, [activeEntry, dataset.people])

  const filterTabs: ReadonlyArray<{
    id: AuroraInboxSimulationFilter
    label: string
    icon: typeof Inbox
  }> = [
    { id: "all", label: "Tudo", icon: Inbox },
    { id: "mentions", label: "Menções", icon: AtSign },
    { id: "threads", label: "Conversas", icon: MessageSquare },
    { id: "saved", label: "Salvos", icon: Bookmark },
  ]

  function selectEntry(entry: AuroraInboxSimulationEntry) {
    setSelectedId(entry.id)
    setMobileDetailOpen(true)
    setReadIds((prev) => {
      if (prev.has(entry.id)) return prev
      const next = new Set(prev)
      next.add(entry.id)
      return next
    })
    setReplyOpen(false)
    setReplyDraft("")
    setStatusMessage("")
  }

  function handleMarkAllRead() {
    setReadIds(new Set(dataset.notices.map((notice) => notice.id)))
    setStatusMessage("Leitura simulada: todos os avisos foram marcados como lidos só nesta tela.")
  }

  function handleToggleRead(entry: AuroraInboxSimulationEntry) {
    setReadIds((prev) => {
      const next = new Set(prev)
      if (next.has(entry.id)) next.delete(entry.id)
      else next.add(entry.id)
      return next
    })
    setStatusMessage(
      entry.unread
        ? "Aviso marcado como lido na simulação."
        : "Aviso marcado como não lido na simulação.",
    )
  }

  function handleToggleSaved(entry: AuroraInboxSimulationEntry) {
    setSavedIds((prev) => {
      const next = new Set(prev)
      if (next.has(entry.id)) next.delete(entry.id)
      else next.add(entry.id)
      return next
    })
    setStatusMessage(
      entry.saved
        ? "Aviso removido dos salvos da simulação."
        : "Aviso salvo apenas nesta simulação.",
    )
  }

  function handleOpenReply() {
    if (!activeEntry) return
    setReplyOpen(true)
    setStatusMessage("")
    setTimeout(() => replyInputRef.current?.focus(), 20)
  }

  function handleSendReply() {
    if (!activeEntry) return
    const text = replyDraft.trim()
    if (!text) return
    replyCounter.current += 1
    const reply = buildAuroraInboxSimulationReply({
      id: `sim-reply-${activeEntry.message.id}-${replyCounter.current}`,
      messageId: activeEntry.message.id,
      body: text,
      createdAt: auroraInboxSimulationReplyTimestamp(replyCounter.current),
      viewer: dataset.viewer,
    })
    if (!reply) return

    setReplies((prev) => appendAuroraInboxSimulationReply(prev, reply))
    setReadIds((prev) => {
      if (prev.has(activeEntry.id)) return prev
      const next = new Set(prev)
      next.add(activeEntry.id)
      return next
    })
    setExpandedThreadIds((prev) => {
      if (prev.has(activeEntry.message.id)) return prev
      const next = new Set(prev)
      next.add(activeEntry.message.id)
      return next
    })
    setReplyDraft("")
    setReplyOpen(false)
    setStatusMessage("Resposta simulada adicionada. Nada foi enviado para a equipe.")
  }

  function toggleThread(messageId: string) {
    setExpandedThreadIds((prev) => {
      const next = new Set(prev)
      if (next.has(messageId)) next.delete(messageId)
      else next.add(messageId)
      return next
    })
  }

  return (
    <div className={cn(inboxStyles.shell, styles.simulationShell, className)}>
      <AuroraWorkBanner
        scene="entrada"
        layout="workspace"
        primary
        title="Caixa de entrada"
        badge={
          <span className={styles.bannerBadge} title="As respostas ficam nesta tela e nada será enviado à equipe.">
            <FlaskConical className="size-3" aria-hidden="true" />
            Simulação local
          </span>
        }
        channelSlot={
          activeEntry ? (
            <span
              key={activeEntry.channel.id}
              className={styles.bannerChannel}
              title="Canal do cenário local"
            >
              <span className={styles.bannerAvatarStack} aria-hidden="true">
                {bannerAvatars.map((person, index) => (
                  <span
                    key={`${person.id}-${index}`}
                    className={styles.bannerAvatar}
                    style={{ backgroundColor: person.color }}
                  >
                    {person.initials}
                  </span>
                ))}
              </span>
              <span className={styles.bannerChannelLabel}>
                <Hash className="size-3.5" aria-hidden="true" />
                {activeEntry.channel.name}
              </span>
            </span>
          ) : undefined
        }
        tools={
          <>
            <AuroraWorkBannerButton
              onClick={handleMarkAllRead}
              disabled={model.unread === 0}
            >
              <CheckCheck className="size-4" aria-hidden="true" />
              <span>Marcar tudo como lido</span>
            </AuroraWorkBannerButton>
            <AuroraWorkBannerButton
              onClick={onExit}
              title="Sair da simulação e voltar à caixa de entrada real"
            >
              <X className="size-4" aria-hidden="true" />
              <span>Sair da simulação</span>
            </AuroraWorkBannerButton>
          </>
        }
      />

      <div className={inboxStyles.body}>
        <div className={inboxStyles.filterBar}>
          <div
            role="group"
            aria-label="Filtrar simulação da caixa de entrada"
            className={inboxStyles.segmented}
          >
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
                  className={cn(
                    inboxStyles.segmentButton,
                    styles.filterTab,
                    active && inboxStyles.segmentButtonActive,
                  )}
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              )
            })}
          </div>

          <div className={inboxStyles.tallyCluster} role="status">
            <span className={styles.localPill} title="Nenhum dado real é consultado nesta tela.">
              <span className={styles.localDot} aria-hidden="true" />
              Dados locais
            </span>
            <span key={model.unread} className={cn("tabular-nums", styles.tallyValue)}>
              {model.unread > 0
                ? `${model.unread} ${model.unread === 1 ? "não lida" : "não lidas"}`
                : "Tudo lido"}
            </span>
          </div>
        </div>

        {statusMessage ? (
          <p key={statusMessage} className={styles.statusNote} role="status" aria-live="polite">
            <Info className="size-3.5" aria-hidden="true" />
            <span>{statusMessage}</span>
          </p>
        ) : null}

        {model.visible.length === 0 ? (
          <div key={filter} className={cn(inboxStyles.emptyState, styles.simEmpty)}>
            {filter === "saved" ? (
              <Bookmark className={inboxStyles.emptyIcon} aria-hidden="true" />
            ) : (
              <Inbox className={inboxStyles.emptyIcon} aria-hidden="true" />
            )}
            <p className={inboxStyles.emptyTitle}>
              {filter === "saved"
                ? "Nenhum aviso salvo na simulação"
                : filter === "mentions"
                  ? "Nenhuma menção neste cenário"
                  : filter === "threads"
                    ? "Nenhuma conversa pendente"
                    : "Nenhum aviso no cenário"}
            </p>
            <p className={inboxStyles.emptyCopy}>
              {filter === "saved"
                ? "Use o marcador no leitor para guardar um aviso apenas nesta simulação."
                : "Não há itens neste filtro no cenário local."}
            </p>
            {filter !== "all" ? (
              <button
                type="button"
                onClick={() => setFilter("all")}
                className={cn(inboxStyles.secondaryCta, styles.simCta, "mt-2")}
              >
                Voltar à simulação
              </button>
            ) : null}
          </div>
        ) : (
          <div
            className={inboxStyles.columns}
            data-mobile-detail={mobileDetailOpen ? "true" : "false"}
          >
            <section
              key={`list-${filter}`}
              aria-label="Lista de avisos simulados"
              className={inboxStyles.listColumn}
            >
              {model.visible.map((entry, index) => {
                const selected = activeEntry?.id === entry.id
                return (
                  <button
                    key={entry.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => selectEntry(entry)}
                    style={{ "--sim-index": index } as CSSProperties}
                    className={cn(
                      inboxStyles.row,
                      styles.simRow,
                      selected && inboxStyles.rowSelected,
                      !entry.unread && inboxStyles.rowRead,
                    )}
                  >
                    <PersonAvatar
                      initials={entry.author.initials}
                      color={entry.author.color}
                      size={37}
                    />
                    <span className={inboxStyles.rowLines}>
                      <span className={inboxStyles.rowAuthorLine}>
                        <span className={inboxStyles.rowAuthor}>{entry.author.name}</span>
                        {entry.saved ? (
                          <BookmarkCheck
                            className={inboxStyles.rowSavedIcon}
                            aria-hidden="true"
                          />
                        ) : null}
                        <time className={inboxStyles.rowTime}>{rowTimestamp(entry.createdAt)}</time>
                      </span>

                      <strong className={inboxStyles.rowTitle} title={entry.title}>
                        {entry.title}
                      </strong>

                      <small className={inboxStyles.rowPreview}>
                        <KindIcon kind={entry.kind} className={inboxStyles.rowPreviewIcon} />
                        <span className={inboxStyles.rowPreviewText}>{entry.actionLabel}</span>
                      </small>
                    </span>

                    {entry.unread ? (
                      <span
                        className={cn(inboxStyles.unreadDot, styles.unreadDot)}
                        aria-label="Não lida"
                      />
                    ) : null}
                  </button>
                )
              })}
            </section>

            {activeEntry ? (
              <section
                key={`detail-${activeEntry.id}`}
                aria-label="Visualização do aviso simulado"
                className={cn(inboxStyles.detailPane, styles.simDetailPane)}
                data-reply-open={replyOpen ? "true" : "false"}
              >
                <div className={inboxStyles.readerTools}>
                  <button
                    type="button"
                    className={inboxStyles.mobileBack}
                    onClick={() => setMobileDetailOpen(false)}
                    aria-label="Voltar para a caixa de entrada"
                    title="Voltar"
                  >
                    <ChevronLeft className="size-5" aria-hidden="true" />
                    <span>Voltar</span>
                  </button>
                  <span
                    className={inboxStyles.channelHeading}
                    title="Canal do cenário local"
                  >
                    <Hash className="size-[17px]" aria-hidden="true" />
                    <span>{activeEntry.channel.name}</span>
                    <span className={styles.channelSimTag}>simulado</span>
                  </span>

                  <div className="ml-auto flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleRead(activeEntry)}
                      className={cn(inboxStyles.iconAction, styles.readerAction)}
                      title={activeEntry.unread ? "Marcar como lida" : "Marcar como não lida"}
                      aria-label={activeEntry.unread ? "Marcar como lida" : "Marcar como não lida"}
                    >
                      {activeEntry.unread ? (
                        <MailOpen className="size-[17px]" />
                      ) : (
                        <Mail className="size-[17px]" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleSaved(activeEntry)}
                      className={cn(
                        inboxStyles.iconAction,
                        styles.readerAction,
                        activeEntry.saved && inboxStyles.iconActionActive,
                        activeEntry.saved && styles.actionPop,
                      )}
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

                <div className={inboxStyles.sender}>
                  <PersonAvatar
                    initials={activeEntry.author.initials}
                    color={activeEntry.author.color}
                    size={40}
                  />
                  <div className={inboxStyles.senderCopy}>
                    <div className={inboxStyles.senderName}>{activeEntry.author.name}</div>
                    <div className={inboxStyles.senderTime}>
                      {detailTimestamp(activeEntry.createdAt)}
                    </div>
                  </div>
                </div>

                <p className={inboxStyles.messageBody}>
                  {renderMessageBody(activeEntry.message.body)}
                </p>

                {activeEntry.linkedTask ? (
                  <SimulationTaskCard
                    task={activeEntry.linkedTask}
                    peopleById={peopleById}
                    onOpen={() => setTaskPreviewId(activeEntry.linkedTask?.id ?? null)}
                  />
                ) : null}

                {activeEntry.replies.length > 0 ? (
                  <div className={styles.threadBlock}>
                    <button
                      type="button"
                      onClick={() => toggleThread(activeEntry.message.id)}
                      className={cn(inboxStyles.threadLink, styles.threadLink)}
                      aria-expanded={expandedThreadIds.has(activeEntry.message.id)}
                    >
                      <span className="flex -space-x-1.5">
                        {activeEntry.replies.slice(0, 3).map((reply) => {
                          const person = peopleById.get(reply.authorId)
                          const name = person?.name || reply.authorName || "Colega"
                          return (
                            <span
                              key={reply.id}
                              className={cn(
                                "inline-flex size-6 items-center justify-center rounded-full border-2 border-card text-[9px] font-semibold text-white",
                                styles.threadAvatar,
                              )}
                              style={{ backgroundColor: person?.color || "#7753d9" }}
                              aria-hidden="true"
                            >
                              {person?.initials || initialsOf(name)}
                            </span>
                          )
                        })}
                      </span>
                      <span>
                        {activeEntry.replies.length}{" "}
                        {activeEntry.replies.length === 1
                          ? "resposta na conversa"
                          : "respostas na conversa"}
                      </span>
                      <ChevronDown
                        className={cn(
                          "size-3.5",
                          styles.threadChevron,
                          expandedThreadIds.has(activeEntry.message.id) &&
                            styles.threadChevronOpen,
                        )}
                        aria-hidden="true"
                      />
                    </button>

                    {expandedThreadIds.has(activeEntry.message.id) ? (
                      <ul className={styles.threadReplies}>
                        {activeEntry.replies.map((reply, index) => {
                          const person = peopleById.get(reply.authorId)
                          const name = person?.name || reply.authorName || "Colega"
                          return (
                            <li
                              key={reply.id}
                              className={styles.threadReply}
                              style={{ "--sim-index": index } as CSSProperties}
                            >
                              <PersonAvatar
                                initials={person?.initials || initialsOf(name)}
                                color={person?.color || "#7753d9"}
                                size={26}
                              />
                              <div className={styles.threadReplyCopy}>
                                <div className={styles.threadReplyMeta}>
                                  <strong>{name}</strong>
                                  {simulatedReplyIds.has(reply.id) ? (
                                    <span className={styles.simulatedTag}>simulada</span>
                                  ) : null}
                                  <time>{rowTimestamp(reply.createdAt)}</time>
                                </div>
                                <p className={styles.threadReplyBody}>
                                  {renderMessageBody(reply.body)}
                                </p>
                              </div>
                            </li>
                          )
                        })}
                      </ul>
                    ) : null}
                  </div>
                ) : null}

                {replyOpen ? (
                  <div className={cn(inboxStyles.replyBox, styles.replyBox)}>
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
                      aria-label={`Responder na simulação para ${activeEntry.author.name} em #${activeEntry.channel.name}`}
                      placeholder={`Responder na simulação para ${activeEntry.author.name}…`}
                      className={inboxStyles.replyInput}
                    />
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2">
                      <span className={styles.replyHint}>
                        Resposta local · nada é enviado · Ctrl+Enter
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setReplyOpen(false)
                            setReplyDraft("")
                          }}
                          className={cn(
                            "rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground",
                            styles.ghostButton,
                          )}
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={handleSendReply}
                          disabled={!replyDraft.trim()}
                          className={cn(
                            inboxStyles.primaryCta,
                            styles.simCta,
                            "h-8 px-3 text-xs disabled:pointer-events-none disabled:opacity-45",
                          )}
                        >
                          <Send className="size-3.5" aria-hidden="true" />
                          <span>Enviar simulação</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}

                <div className={inboxStyles.actionFooter}>
                  {!replyOpen ? (
                    <button
                      type="button"
                      onClick={handleOpenReply}
                      className={cn(inboxStyles.primaryCta, styles.simCta)}
                    >
                      <Reply className="size-4" aria-hidden="true" />
                      <span>Responder na simulação</span>
                    </button>
                  ) : null}

                  {activeEntry.linkedTask ? (
                    <button
                      type="button"
                      onClick={() => setTaskPreviewId(activeEntry.linkedTask?.id ?? null)}
                      className={cn(inboxStyles.secondaryCta, styles.simCta)}
                    >
                      <SquareCheckBig className="size-[15px]" aria-hidden="true" />
                      <span>Ver prévia da tarefa</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      title="A simulação não cria tarefas reais."
                      className={cn(inboxStyles.secondaryCta, styles.simCta, styles.disabledAction)}
                    >
                      <Plus className="size-4" aria-hidden="true" />
                      <span>Criar tarefa</span>
                    </button>
                  )}


                </div>
              </section>
            ) : null}
          </div>
        )}
      </div>

      <Dialog
        open={Boolean(activeTask)}
        onOpenChange={(open) => {
          if (!open) setTaskPreviewId(null)
        }}
      >
        <DialogContent className={cn(inboxStyles.taskDialog, styles.taskDialog, "sm:max-w-md")}>
          <DialogHeader>
            <DialogTitle>Prévia da tarefa</DialogTitle>
            <DialogDescription>
              Somente leitura. A simulação não cria, altera nem conclui tarefas reais.
            </DialogDescription>
          </DialogHeader>
          {activeTask ? (
            <SimulationTaskPreview task={activeTask} peopleById={peopleById} />
          ) : null}
          <DialogFooter>
            <button
              type="button"
              className={cn(inboxStyles.secondaryCta, styles.simCta)}
              onClick={() => setTaskPreviewId(null)}
            >
              Fechar prévia
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function SimulationTaskCard({
  task,
  peopleById,
  onOpen,
}: {
  task: AuroraTask
  peopleById: Map<string, AuroraPerson>
  onOpen: () => void
}) {
  const area = taskAreaMeta(task)
  const AreaIcon = area.icon
  const statusMeta = TASK_STATUS_META[task.status] ?? TASK_STATUS_META.todo
  const StatusIcon = statusMeta.icon
  const assignee = task.assigneeId ? peopleById.get(task.assigneeId) : undefined
  const assigneeName = assignee?.name || task.assigneeName || "Sem responsável"
  const progress = taskStageProgress(task)
  const progressPercent =
    progress.total > 0 ? Math.min(100, Math.max(0, (progress.done / progress.total) * 100)) : 0

  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(inboxStyles.taskCard, styles.taskCardButton)}
      aria-label={`Abrir prévia da tarefa ${task.title}`}
    >
      <span className={cn(inboxStyles.taskCover, styles.block)}>
        <TaskCoverIllustration variant={area.cover} />
      </span>
      <span className={inboxStyles.taskBody}>
        <span className={inboxStyles.taskAreaRow}>
          <span className={inboxStyles.taskAreaLabel}>
            <AreaIcon
              className="size-[14px] shrink-0"
              style={{ color: area.color }}
              aria-hidden="true"
            />
            <span>{area.label}</span>
          </span>
          <ArrowUpRight
            className={cn(inboxStyles.taskAreaArrow, styles.taskCardArrow)}
            aria-hidden="true"
          />
        </span>

        <strong className={inboxStyles.taskTitle}>{task.title}</strong>

        <span className={inboxStyles.taskMeta}>
          {assignee ? (
            <PersonAvatar initials={assignee.initials} color={assignee.color} size={24} />
          ) : null}
          <span className={inboxStyles.taskAssignee} title={assigneeName}>
            {assigneeName}
          </span>
          <span className={cn(inboxStyles.taskStatus, statusMeta.tone)}>
            <StatusIcon className="size-[15px] shrink-0" aria-hidden="true" />
            {statusMeta.label}
          </span>
        </span>

        <span className={inboxStyles.taskSteps} hidden={!progress.total}>
          <span className={cn(inboxStyles.progressTrack, styles.progressTrack)} aria-hidden="true">
            <span
              className={cn(inboxStyles.progressFill, styles.progressFill)}
              style={{ width: `${progressPercent}%` }}
            />
          </span>
          <span className="tabular-nums">
            {progress.done}/{progress.total} etapas
          </span>
        </span>
      </span>
    </button>
  )
}

function SimulationTaskPreview({
  task,
  peopleById,
}: {
  task: AuroraTask
  peopleById: Map<string, AuroraPerson>
}) {
  const area = taskAreaMeta(task)
  const AreaIcon = area.icon
  const statusMeta = TASK_STATUS_META[task.status] ?? TASK_STATUS_META.todo
  const StatusIcon = statusMeta.icon
  const assignee = task.assigneeId ? peopleById.get(task.assigneeId) : undefined
  const assigneeName = assignee?.name || task.assigneeName || "Sem responsável"
  const progress = taskStageProgress(task)
  const progressPercent =
    progress.total > 0 ? Math.min(100, Math.max(0, (progress.done / progress.total) * 100)) : 0

  return (
    <div className={styles.taskPreview}>
      <div className={styles.taskPreviewMeta}>
        <span className={styles.taskPreviewArea}>
          <AreaIcon className="size-[14px] shrink-0" style={{ color: area.color }} aria-hidden="true" />
          {area.label}
        </span>
        <span className={cn(styles.taskPreviewStatus, statusMeta.tone)}>
          <StatusIcon className="size-[15px] shrink-0" aria-hidden="true" />
          {statusMeta.label}
        </span>
      </div>

      <h3 className={styles.taskPreviewTitle}>{task.title}</h3>

      <div className={styles.taskPreviewAssignee}>
        {assignee ? (
          <PersonAvatar initials={assignee.initials} color={assignee.color} size={26} />
        ) : null}
        <span>{assigneeName}</span>
        <span className={styles.taskPreviewDue}>
          <CalendarDays className="size-3.5" aria-hidden="true" />
          {formatDueDate(task.dueDate)}
        </span>
      </div>

      {task.description ? (
        <p className={styles.taskPreviewDescription}>{task.description}</p>
      ) : null}

      {progress.total > 0 ? (
        <div className={styles.taskPreviewSteps}>
          <div className={styles.taskPreviewStepHeader}>
            <strong>Etapas</strong>
            <span>
              {progress.done} de {progress.total}
            </span>
          </div>
          <span className={cn(inboxStyles.progressTrack, styles.progressTrack)} aria-hidden="true">
            <span
              className={cn(inboxStyles.progressFill, styles.progressFill)}
              style={{ width: `${progressPercent}%` }}
            />
          </span>
          <ul className={styles.taskStepList}>
            {task.steps?.map((step, index) => {
              const done = task.checked?.includes(index) ?? false
              return (
                <li
                  key={`${task.id}-step-${index}`}
                  className={cn(styles.taskStep, done && styles.taskStepDone)}
                >
                  <span className={styles.taskStepCheck} aria-hidden="true">
                    {done ? <Check className="size-3" /> : null}
                  </span>
                  <span>{step}</span>
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}

      <p className={styles.taskPreviewNote}>
        <Info className="size-3.5" aria-hidden="true" />
        <span>Dados do cenário local. Nenhuma tarefa real é consultada ou alterada.</span>
      </p>
    </div>
  )
}
