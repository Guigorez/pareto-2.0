"use client"

import { Fragment, useDeferredValue, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode, type RefObject } from "react"
import {
  ArrowRight,
  ArrowUpRight,
  AtSign,
  Bold,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Clock3,
  FileText,
  Hash,
  Inbox,
  Italic,
  LineChart,
  MessageSquare,
  Link2,
  ListChecks,
  Maximize2,
  MessageSquareReply,
  NotebookPen,
  PanelRightClose,
  PanelRightOpen,
  Paperclip,
  Pencil,
  Pin,
  Plus,
  Reply,
  Search,
  SendHorizontal,
  Smile,
  SmilePlus,
  Square,
  SquareCheckBig,
  X,
  Zap,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"

import { PersonPhoto } from "./PersonPhoto"
import styles from "./CollaborationChannel.module.css"
import type {
  AuroraChannel,
  AuroraDocument,
  AuroraDocumentKind,
  AuroraGraphSnapshot,
  AuroraMessage,
  AuroraPerson,
  AuroraTask,
} from "./types"
import {
  auroraDateKey,
  auroraDayHeading,
  auroraFormatDate,
  auroraFormatTime,
  useAuroraWorkspace,
} from "./use-aurora-work"

type AuroraActions = ReturnType<typeof useAuroraWorkspace>["actions"]

export type CollaborationTab = "conversa" | "documentos" | "vinculos" | "fixados" | "grafico"

export type CollaborationConnection = "live" | "pending" | "offline"

export interface CollaborationChannelProps {
  channel: AuroraChannel
  channels: AuroraChannel[]
  channelMessages: AuroraMessage[]
  documents: AuroraDocument[]
  tasks: AuroraTask[]
  snapshots: AuroraGraphSnapshot[]
  people: AuroraPerson[]
  peopleMap: Map<string, AuroraPerson>
  viewer: AuroraPerson
  actions: AuroraActions
  connection: CollaborationConnection
  tab: CollaborationTab
  onTabChange: (tab: CollaborationTab) => void
  search: string
  onSearchChange: (value: string) => void
  threadMessage: AuroraMessage | null
  onOpenThread: (messageId: string | null) => void
  onSelectChannel: (channelId: string) => void
  onCreateChannel: (input: { name: string; sector: string }) => void
  onTurnIntoTask: (message: AuroraMessage) => void
  onOpenLinkedTask: (taskId: string | null | undefined) => void
  onOpenTasks: () => void
  className?: string
}

const QUICK_REACTIONS = ["👍", "✅", "👀", "🚀", "⚠️", "❤️", "🎉", "👏", "🔥", "💜", "🙌", "🤝", "☕", "😊", "🚢", "💡", "✈️"]

const COMPOSER_EMOJIS = ["👏", "🔥", "👍", "☕", "😊", "👀", "🙌", "🚀", "💜", "🎉", "🤝", "✅", "🚢", "❤️", "💡", "✨", "😅", "🙏"]

const DOCUMENT_KIND_META: Record<AuroraDocumentKind, { label: string; icon: typeof FileText }> = {
  checklist: { label: "Checklist", icon: ListChecks },
  receipt_notebook: { label: "Caderno de recebimento", icon: NotebookPen },
  meeting_notes: { label: "Ata de reunião", icon: BookOpen },
  free: { label: "Documento", icon: FileText },
}

const CONNECTION_COPY: Record<CollaborationConnection, { label: string; title: string }> = {
  live: { label: "Ao vivo", title: "A API Aurora respondeu e não há pendência de sincronização" },
  pending: { label: "Pendente", title: "Há alterações aguardando confirmação do servidor" },
  offline: { label: "Sem conexão", title: "Sem resposta da API · dados salvos neste dispositivo" },
}

/* -------------------------------------------------------------------------- */
/*  Shared helpers                                                             */
/* -------------------------------------------------------------------------- */

function PersonAvatar({
  person,
  size = "md",
  online,
  className,
}: {
  person?: AuroraPerson
  size?: "xs" | "sm" | "md" | "lg"
  online?: boolean
  className?: string
}) {
  const dimension =
    size === "xs"
      ? "size-5 text-[8px]"
      : size === "sm"
        ? "size-6 text-[9px]"
        : size === "lg"
          ? "size-10 text-xs"
          : "size-8 text-[10px]"
  return (
    <span className={cn("relative inline-flex shrink-0", className)}>
      <span
        className={cn("inline-flex items-center justify-center overflow-hidden rounded-full font-semibold text-white ring-1 ring-black/5 dark:ring-white/10", dimension)}
        style={{ backgroundColor: person?.color || "#71727a" }}
        aria-hidden="true"
      >
        <PersonPhoto src={person?.avatarUrl}>{person?.initials || person?.shortName?.slice(0, 2).toUpperCase() || "?"}</PersonPhoto>
      </span>
      {online ? (
        <span
          className="absolute -bottom-0.5 -right-0.5 size-2 rounded-full border-2 border-card bg-[#118366] dark:bg-[#72d8b2]"
          role="img"
          aria-label="Online"
        />
      ) : null}
    </span>
  )
}

const peopleLookupCache = new WeakMap<AuroraPerson[], Map<string, AuroraPerson>>()

function peopleLookup(people: AuroraPerson[]): Map<string, AuroraPerson> {
  let lookup = peopleLookupCache.get(people)
  if (!lookup) {
    lookup = new Map()
    for (const person of people) {
      lookup.set(person.shortName.toLowerCase(), person)
      lookup.set(person.name.toLowerCase(), person)
      lookup.set(person.name.toLowerCase().replace(/\s+/g, ""), person)
    }
    peopleLookupCache.set(people, lookup)
  }
  return lookup
}

/** Formatação herdada do protótipo: **negrito**, _itálico_ e @menções. */
function renderRichText(body: string, people: AuroraPerson[]) {
  const lookup = peopleLookup(people)
  const tokens = body.split(/(\*\*[^*]+\*\*|_[^_\n]+_|@[^\s,.;:!?]+)/g)
  return tokens.map((token, index) => {
    if (!token) return null
    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      return <strong key={index}>{token.slice(2, -2)}</strong>
    }
    if (token.startsWith("_") && token.endsWith("_") && token.length > 2) {
      return <em key={index}>{token.slice(1, -1)}</em>
    }
    if (token.startsWith("@") && token.length > 1) {
      const name = token.slice(1).toLowerCase()
      const person = lookup.get(name) ?? lookup.get(name.replace(/\s+/g, ""))
      if (person) {
        return (
          <span key={index} className={styles.mention}>
            @{person.shortName}
          </span>
        )
      }
    }
    return <Fragment key={index}>{token}</Fragment>
  })
}

function useDismiss(open: boolean, onClose: () => void, ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) return
    function handlePointer(event: PointerEvent) {
      const target = event.target
      if (target instanceof Node && ref.current?.contains(target)) return
      onClose()
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose()
    }
    document.addEventListener("pointerdown", handlePointer)
    document.addEventListener("keydown", handleKey)
    return () => {
      document.removeEventListener("pointerdown", handlePointer)
      document.removeEventListener("keydown", handleKey)
    }
  }, [open, onClose, ref])
}

/* -------------------------------------------------------------------------- */
/*  Selo e carimbo postal dos documentos                                       */
/* -------------------------------------------------------------------------- */

const FOLIO_SLUGS = ["importacoes", "marketing", "planejamento", "financeiro", "operacoes", "geral", "comercial"]

const FOLIO_PALETTES: [paper: string, ridge: string, water: string, ink: string][] = [
  ["#ffb780", "#945976", "#47818c", "#313756"],
  ["#ffc79b", "#da7163", "#a06990", "#513258"],
  ["#c4dbf3", "#766796", "#656398", "#30325b"],
  ["#ffda9e", "#b58869", "#4b979b", "#174866"],
  ["#bfe3dd", "#667996", "#37798b", "#243b64"],
  ["#ffcb9f", "#aa6974", "#8c6496", "#4b365a"],
  ["#f9c9c5", "#9372b4", "#587bab", "#39365a"],
]

function folioMarker(variant: number, ink: string): ReactNode {
  if (variant === 0 || variant === 5) {
    return (
      <g>
        <path fill="#fff8df" d="M45 68L49 29H59L64 68Z" />
        <path fill="#e75535" d="M46 55L47 46H61L62 55ZM48 37L49 29H59L60 37Z" />
        <path fill={ink} d="M46 28H62V31H46ZM48 29V20H60V29ZM45 20L54 12L63 20ZM51 65V59H55V65Z" />
        <path fill="#ffe37c" d="M50 22H53V27H50ZM55 22H58V27H55Z" />
      </g>
    )
  }
  if (variant === 1 || variant === 6) {
    return (
      <g>
        <path d="M33 25a16 16 0 1 1 31 0Q64 34 52 45H45Q33 34 33 25" fill="#cd4934" />
        <path d="M48 10Q31 21 48 45Q66 20 48 10Z" fill="#ffeda8" />
        <path d="M45 46H53L52 51H46Z" fill={ink} />
      </g>
    )
  }
  if (variant === 2) {
    return (
      <g>
        <path d="M6 49L27 29L35 36L51 17L75 43V56H6Z" fill="#766796" />
        <path d="M12 44L27 29L35 36L51 17L72 40L55 30L60 38L46 29L31 42L25 36Z" fill="#fff8ce" />
      </g>
    )
  }
  if (variant === 3) {
    return (
      <g>
        <path fill="#fffbea" d="M42 59H14Q30 50 42 26ZM45 34L64 58H45Z" />
        <path fill={ink} d="M12 61H67L59 67H22ZM41 26V60H43V26ZM42 26H25L42 21Z" />
      </g>
    )
  }
  return (
    <g>
      {[0, 1, 2, 3].map((house) => (
        <g key={house} transform={`translate(${6 + house * 13} ${48 + (house % 2) * 4})`}>
          <rect width="14" height="16" fill="#fff0b9" />
          <path d="M-1 0H15L6-9Z M3 5H6V12H3Z M8 4H11V8H8Z" fill={ink} />
        </g>
      ))}
    </g>
  )
}

function FolioStamp({ slug, className }: { slug: string; className?: string }) {
  const found = FOLIO_SLUGS.indexOf(slug)
  const variant = found >= 0 ? found : 4
  const [paper, ridge, water, ink] = FOLIO_PALETTES[variant] ?? FOLIO_PALETTES[4]
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 80 100">
      <rect x="2" y="2" width="76" height="96" fill="#fffcec" stroke="#fffcec" strokeWidth="4" strokeDasharray="4 2" />
      <rect x="6" y="6" width="68" height="88" fill={paper} />
      <circle cx="28" cy="36" r="15" fill="#fff1b6" />
      <path d="M6 39L16 37L32 46L46 42L55 46L74 28V64H6Z" fill={ridge} />
      <path d="M6 52H74V84H6Z" fill={water} />
      <path d="M8 56H36M22 63H56M11 69H27M42 71H58M30 76H69" fill="none" stroke="#ffe7ac" strokeWidth="1.2" />
      {folioMarker(variant, ink)}
      <path d="M6 82L26 79L43 66L48 63L58 61L74 44V94H6Z" fill={ink} />
      <path d="M10 17q4 0 6 4 2-5 6-5M21 14q3 0 4 3 2-4 5-4" fill="none" stroke={ink} strokeWidth="1.5" />
      <text x="41" y="90" fontFamily="Georgia" fontSize="9" textAnchor="middle" letterSpacing="2" fill="#fff3cf">
        PARETO
      </text>
    </svg>
  )
}

function Postmark({ date }: { date: string }) {
  const label = auroraFormatDate(date, { day: "2-digit", month: "short" }).replace(/\./g, "").toUpperCase()
  return (
    <svg viewBox="0 0 110 66" className={styles.postmark} aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1.3">
        {[0, 1, 2, 3, 4].map((index) => (
          <path key={index} d={`M0 ${26 + index * 6}c20-13 29 16 61 0`} />
        ))}
        <circle cx="79" cy="32" r="26" />
        <circle cx="79" cy="32" r="22" strokeDasharray="1.5 2" />
      </g>
      <text x="80" y="36" fill="currentColor" textAnchor="middle" fontFamily="Georgia" fontSize="11">
        {label}
      </text>
    </svg>
  )
}

/* -------------------------------------------------------------------------- */
/*  Mensagem                                                                   */
/* -------------------------------------------------------------------------- */

function MessageLetter({
  message,
  author,
  viewer,
  people,
  peopleMap,
  task,
  active,
  inThread,
  onReply,
  onReact,
  onPin,
  onTask,
  onOpenTask,
}: {
  message: AuroraMessage
  author?: AuroraPerson
  viewer: AuroraPerson
  people: AuroraPerson[]
  peopleMap: Map<string, AuroraPerson>
  task?: AuroraTask
  active?: boolean
  inThread?: boolean
  onReply: () => void
  onReact: (emoji: string) => void
  onPin: () => void
  onTask: () => void
  onOpenTask?: () => void
}) {
  const [emojiMenu, setEmojiMenu] = useState<"tool" | "pills" | null>(null)
  const toolEmojiRef = useRef<HTMLDivElement>(null)
  const pillsEmojiRef = useRef<HTMLDivElement>(null)
  useDismiss(emojiMenu === "tool", () => setEmojiMenu(null), toolEmojiRef)
  useDismiss(emojiMenu === "pills", () => setEmojiMenu(null), pillsEmojiRef)

  const mine = message.authorId === viewer.id
  const displayName = mine ? "Você" : author?.name || message.authorName || "Colega"
  const replyAuthorIds = [...new Set(message.replies.map((reply) => reply.authorId))].slice(0, 3)

  const emojiMenuContent =
    emojiMenu !== null ? (
      <div className={styles.emojiMenu}>
        {QUICK_REACTIONS.map((emoji) => {
          const selected = message.reactions.some((reaction) => reaction.emoji === emoji && reaction.userIds.includes(viewer.id))
          return (
            <button
              key={emoji}
              type="button"
              className={cn(styles.emojiOption, selected && styles.emojiOptionMine)}
              onClick={() => {
                onReact(emoji)
                setEmojiMenu(null)
              }}
              aria-label={`Reagir com ${emoji}`}
              aria-pressed={selected}
            >
              {emoji}
            </button>
          )
        })}
      </div>
    ) : null

  return (
    <article className={cn(styles.letter, active && styles.letterActive, mine && styles.letterMine)} data-mine={mine ? "true" : undefined}>
      <PersonAvatar person={author} size="md" online={author?.online} className={styles.letterAvatar} />
      <div className={styles.bubble}>
        <div className={styles.authorLine}>
          <span className={styles.authorName}>{displayName}</span>
          <span className={styles.time}>{auroraFormatTime(message.createdAt)}</span>
          {message.pinned ? (
            <span className={styles.pinTag}>
              <Pin size={11} aria-hidden="true" /> Fixada
            </span>
          ) : null}
          {message.editedAt ? <span className={styles.editedTag}>editada</span> : null}
        </div>
        <p className={styles.body}>{renderRichText(message.body, people)}</p>

        {task ? (
          <button
            type="button"
            className={styles.linkChip}
            onClick={onOpenTask}
            title={`Abrir tarefa ${task.title}`}
          >
            <SquareCheckBig size={14} aria-hidden="true" />
            <span className={styles.linkChipLabel}>Tarefa: {task.title}</span>
            <ArrowUpRight size={13} aria-hidden="true" />
          </button>
        ) : message.taskId ? (
          <span className={styles.linkChip}>
            <SquareCheckBig size={14} aria-hidden="true" />
            <span className={styles.linkChipLabel}>Tarefa vinculada</span>
          </span>
        ) : null}

        {message.reactions.length ? (
          <div className={styles.reacts}>
            {message.reactions.map((reaction) => {
              const selected = reaction.userIds.includes(viewer.id)
              return (
                <button
                  key={reaction.emoji}
                  type="button"
                  className={cn(styles.reaction, selected && styles.reactionMine)}
                  onClick={() => onReact(reaction.emoji)}
                  aria-pressed={selected}
                  title={selected ? "Remover sua reação" : "Reagir"}
                >
                  <span>{reaction.emoji}</span>
                  <b>{reaction.userIds.length}</b>
                </button>
              )
            })}
            <div className={styles.emojiWrap} ref={pillsEmojiRef}>
              <button
                type="button"
                className={styles.reactionAdd}
                onClick={() => setEmojiMenu((value) => (value === "pills" ? null : "pills"))}
                aria-label="Adicionar reação"
                aria-expanded={emojiMenu === "pills"}
              >
                <SmilePlus size={14} aria-hidden="true" />
              </button>
              {emojiMenu === "pills" ? emojiMenuContent : null}
            </div>
          </div>
        ) : null}

        {!inThread && message.replies.length ? (
          <button type="button" className={styles.threadLink} onClick={onReply}>
            <span className={styles.threadFaces}>
              {replyAuthorIds.map((authorId) => (
                <PersonAvatar key={authorId} person={peopleMap.get(authorId)} size="xs" />
              ))}
            </span>
            {message.replies.length} {message.replies.length === 1 ? "resposta" : "respostas"}
          </button>
        ) : null}
      </div>

      <div className={styles.tools}>
        <div className={styles.emojiWrap} ref={toolEmojiRef}>
          <button
            type="button"
            className={styles.tool}
            onClick={() => setEmojiMenu((value) => (value === "tool" ? null : "tool"))}
            aria-label="Reagir com emoji"
            aria-expanded={emojiMenu === "tool"}
          >
            <SmilePlus size={15} aria-hidden="true" />
          </button>
          {emojiMenu === "tool" ? emojiMenuContent : null}
        </div>
        <button type="button" className={styles.tool} onClick={onReply} title="Responder em thread" aria-label="Responder em thread">
          <Reply size={15} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={cn(styles.tool, message.pinned && styles.toolOn)}
          onClick={onPin}
          title={message.pinned ? "Desafixar mensagem" : "Fixar mensagem"}
          aria-label={message.pinned ? "Desafixar mensagem" : "Fixar mensagem"}
        >
          <Pin size={15} aria-hidden="true" />
        </button>
        <button type="button" className={styles.tool} onClick={onTask} title="Criar tarefa a partir da mensagem" aria-label="Criar tarefa a partir da mensagem">
          <Zap size={15} aria-hidden="true" />
        </button>
      </div>
    </article>
  )
}

/* -------------------------------------------------------------------------- */
/*  Compositor                                                                 */
/* -------------------------------------------------------------------------- */

function Composer({
  people,
  viewer,
  documents,
  tasks,
  onSend,
  placeholder,
  ariaLabel,
  hint,
  autoFocus,
}: {
  people: AuroraPerson[]
  viewer: AuroraPerson
  documents: AuroraDocument[]
  tasks: AuroraTask[]
  onSend: (body: string) => void
  placeholder: string
  ariaLabel: string
  hint?: string
  autoFocus?: boolean
}) {
  const [draft, setDraft] = useState("")
  const [menu, setMenu] = useState<"mention" | "attach" | "emoji" | "format" | null>(null)
  const [mentionQuery, setMentionQuery] = useState<string | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const composeRef = useRef<HTMLDivElement>(null)

  useDismiss(
    menu !== null || mentionQuery !== null,
    () => {
      setMenu(null)
      setMentionQuery(null)
    },
    composeRef,
  )

  useEffect(() => {
    if (!autoFocus) return
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches) return
    textareaRef.current?.focus()
  }, [autoFocus])

  const mentionOpen = menu === "mention" || mentionQuery !== null
  const mentionSuggestions = useMemo(() => {
    const query = mentionQuery !== null ? mentionQuery.toLowerCase() : ""
    return people
      .filter((person) => person.id !== viewer.id)
      .filter(
        (person) =>
          !query ||
          person.shortName.toLowerCase().includes(query) ||
          person.name.toLowerCase().includes(query) ||
          person.role.toLowerCase().includes(query),
      )
      .slice(0, 7)
  }, [mentionQuery, people, viewer.id])

  function focusTextarea(position?: number) {
    requestAnimationFrame(() => {
      const element = textareaRef.current
      if (!element) return
      element.focus()
      const cursor = position ?? element.value.length
      element.setSelectionRange(cursor, cursor)
    })
  }

  function updateDraft(value: string) {
    setDraft(value)
    const match = value.match(/(?:^|\s)@([^\s@]*)$/)
    setMentionQuery(match ? match[1] : null)
    if (match) setMenu(null)
  }

  function chooseMention(person: AuroraPerson) {
    if (mentionQuery !== null) {
      setDraft((value) => value.replace(/@([^\s@]*)$/, `@${person.shortName} `))
    } else {
      setDraft((value) => `${value}${value && !/\s$/.test(value) ? " " : ""}@${person.shortName} `)
    }
    setMentionQuery(null)
    setMenu(null)
    focusTextarea()
  }

  function insertAtCursor(text: string) {
    const element = textareaRef.current
    const start = element?.selectionStart ?? draft.length
    const end = element?.selectionEnd ?? draft.length
    const next = `${draft.slice(0, start)}${text}${draft.slice(end)}`
    setDraft(next)
    setMentionQuery(null)
    setMenu(null)
    focusTextarea(start + text.length)
  }

  function applyFormat(marker: "**" | "_") {
    const element = textareaRef.current
    const start = element?.selectionStart ?? draft.length
    const end = element?.selectionEnd ?? draft.length
    const hasSelection = end > start
    const selected = hasSelection ? draft.slice(start, end) : "texto"
    const next = `${draft.slice(0, start)}${marker}${selected}${marker}${draft.slice(end)}`
    setDraft(next)
    setMenu(null)
    requestAnimationFrame(() => {
      const current = textareaRef.current
      if (!current) return
      current.focus()
      current.setSelectionRange(start + marker.length, start + marker.length + selected.length)
    })
  }

  function toggleMenu(next: "mention" | "attach" | "emoji" | "format") {
    setMentionQuery(null)
    setMenu((value) => (value === next ? null : next))
  }

  function submit() {
    const body = draft.trim()
    if (!body) return
    onSend(body)
    setDraft("")
    setMentionQuery(null)
    setMenu(null)
    focusTextarea(0)
  }

  return (
    <div className={styles.compose} ref={composeRef}>
      {mentionOpen ? (
        <div className={cn(styles.composeMenu, styles.mentionMenu)} role="listbox" aria-label="Mencionar pessoa">
          <div className={styles.mentionHeader}>{mentionQuery !== null ? "Sugestões" : "Mencionar alguém"}</div>
          {mentionSuggestions.length ? (
            mentionSuggestions.map((person) => (
              <button key={person.id} type="button" className={styles.mentionRow} role="option" aria-selected={false} onClick={() => chooseMention(person)}>
                <PersonAvatar person={person} size="sm" online={person.online} />
                <span className="min-w-0">
                  <span className={styles.mentionName}>{person.name}</span>
                  <span className={styles.mentionRole}>{person.role}</span>
                </span>
              </button>
            ))
          ) : (
            <p className={styles.composeMenuEmpty}>Ninguém encontrado com esse nome.</p>
          )}
        </div>
      ) : null}

      {menu === "attach" ? (
        <div className={styles.composeMenu} role="menu" aria-label="Vincular à mensagem">
          <div className={styles.composeMenuTitle}>Vincular à mensagem</div>
          {documents.length === 0 && tasks.length === 0 ? (
            <p className={styles.composeMenuEmpty}>Nenhum documento ou tarefa neste canal ainda.</p>
          ) : null}
          {documents.map((document) => {
            const meta = DOCUMENT_KIND_META[document.kind]
            const Icon = meta.icon
            return (
              <button
                key={document.id}
                type="button"
                role="menuitem"
                className={styles.composeMenuItem}
                onClick={() => insertAtCursor(`Documento: ${document.title} `)}
              >
                <Icon size={14} aria-hidden="true" /> <span className="min-w-0 truncate">{document.title}</span>
              </button>
            )
          })}
          {tasks.length ? <div className={styles.composeMenuTitle}>Tarefas</div> : null}
          {tasks.map((task) => (
            <button
              key={task.id}
              type="button"
              role="menuitem"
              className={styles.composeMenuItem}
              onClick={() => insertAtCursor(`Tarefa: ${task.title} `)}
            >
              <SquareCheckBig size={14} aria-hidden="true" /> <span className="min-w-0 truncate">{task.title}</span>
            </button>
          ))}
        </div>
      ) : null}

      {menu === "emoji" ? (
        <div className={styles.composeMenu} role="menu" aria-label="Escolher emoji">
          <div className={styles.composeMenuTitle}>Emoji</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 30px)", gap: 2, padding: 2 }}>
            {COMPOSER_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                className={styles.emojiOption}
                onClick={() => insertAtCursor(emoji)}
                aria-label={`Inserir ${emoji}`}
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {menu === "format" ? (
        <div className={styles.composeMenu} style={{ width: "min(190px, 100%)" }} role="menu" aria-label="Formatar mensagem">
          <div className={styles.composeMenuTitle}>Formatar mensagem</div>
          <button type="button" role="menuitem" className={styles.composeMenuItem} onClick={() => applyFormat("**")}>
            <Bold size={14} aria-hidden="true" /> Negrito
          </button>
          <button type="button" role="menuitem" className={styles.composeMenuItem} onClick={() => applyFormat("_")}>
            <Italic size={14} aria-hidden="true" /> Itálico
          </button>
        </div>
      ) : null}

      <textarea
        ref={textareaRef}
        className={styles.composeInput}
        value={draft}
        onChange={(event) => updateDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault()
            submit()
          } else if (event.key === "Escape") {
            setMenu(null)
            setMentionQuery(null)
          }
        }}
        placeholder={placeholder}
        rows={1}
        aria-label={ariaLabel}
        enterKeyHint="send"
      />

      <div className={styles.composeTools}>
        <button
          type="button"
          className={cn(styles.composeTool, styles.addAttachment, menu === "attach" && styles.composeToolActive)}
          onClick={() => toggleMenu("attach")}
          aria-label="Vincular documento ou tarefa à mensagem"
          aria-haspopup="menu"
          aria-expanded={menu === "attach"}
          title="Vincular à mensagem"
        >
          <Paperclip size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={cn(styles.composeTool, styles.formatButton, menu === "format" && styles.composeToolActive)}
          onClick={() => toggleMenu("format")}
          aria-label="Formatar mensagem"
          aria-haspopup="menu"
          aria-expanded={menu === "format"}
          title="Formatar mensagem"
        >
          Aa
        </button>
        <button
          type="button"
          className={cn(styles.composeTool, menu === "emoji" && styles.composeToolActive)}
          onClick={() => toggleMenu("emoji")}
          aria-label="Inserir emoji"
          aria-haspopup="menu"
          aria-expanded={menu === "emoji"}
          title="Emoji"
        >
          <Smile size={17} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={cn(styles.composeTool, menu === "mention" && styles.composeToolActive)}
          onClick={() => toggleMenu("mention")}
          aria-label="Mencionar alguém"
          aria-haspopup="listbox"
          aria-expanded={menu === "mention"}
          title="Mencionar"
        >
          <AtSign size={17} aria-hidden="true" />
        </button>
        <span className={styles.composeHint}>{hint || "Enter envia · Shift+Enter quebra linha"}</span>
        <button
          type="button"
          className={styles.sendButton}
          onClick={submit}
          disabled={!draft.trim()}
          aria-label="Enviar mensagem"
          title="Enviar mensagem"
        >
          <SendHorizontal size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Documento (painel lateral e diálogo de leitura)                            */
/* -------------------------------------------------------------------------- */

function DocumentPaper({
  document,
  channel,
  peopleMap,
  actions,
  variant,
  onShare,
}: {
  document: AuroraDocument
  channel: AuroraChannel
  peopleMap: Map<string, AuroraPerson>
  actions: AuroraActions
  variant: "side" | "reading"
  onShare: (document: AuroraDocument) => void
}) {
  const [editing, setEditing] = useState(false)
  const [draftTitle, setDraftTitle] = useState(document.title)
  const [draftBody, setDraftBody] = useState(document.body)
  const [newItem, setNewItem] = useState("")

  const meta = DOCUMENT_KIND_META[document.kind]
  const author = peopleMap.get(document.updatedBy)
  const done = document.checklist.filter((item) => item.done).length
  const total = document.checklist.length

  function startEditing() {
    setDraftTitle(document.title)
    setDraftBody(document.body)
    setEditing(true)
  }

  function cancelEditing() {
    setDraftTitle(document.title)
    setDraftBody(document.body)
    setNewItem("")
    setEditing(false)
  }

  function saveDocument() {
    const title = draftTitle.trim()
    const patch: Partial<Pick<AuroraDocument, "title" | "body">> = {}
    if (title && title !== document.title) patch.title = title
    if (draftBody !== document.body) patch.body = draftBody
    if (Object.keys(patch).length) actions.updateDocument(document.id, patch)
    setEditing(false)
  }

  function addCheckItem() {
    const text = newItem.trim()
    if (!text) return
    actions.addChecklistItem(document.id, text)
    setNewItem("")
  }

  const article = (
    <article className={cn(styles.paper, variant === "reading" && styles.reading)}>
      <div className={styles.paperTitle}>
        <span className={styles.postage} aria-hidden="true">
          <Postmark date={document.updatedAt} />
          <FolioStamp slug={channel.slug} className={styles.stamp} />
        </span>
        {editing ? (
          <input
            className={styles.editTitle}
            value={draftTitle}
            onChange={(event) => setDraftTitle(event.target.value)}
            placeholder="Título do documento"
            aria-label="Título do documento"
          />
        ) : (
          <h2 className={styles.paperTitleText}>{document.title}</h2>
        )}
        <div className={styles.archiveByline}>
          <PersonAvatar person={author} size="xs" />
          <span>Editado por {author?.shortName || author?.name || "equipe"}</span>
          <span aria-hidden="true">·</span>
          <span>{meta.label}</span>
          <span aria-hidden="true">·</span>
          <span>{auroraFormatDate(document.updatedAt, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
          {document.version ? <span className={styles.editedTag}>v{document.version}</span> : null}
        </div>
      </div>

      {editing ? (
        <div className={styles.editBlock}>
          <textarea
            className={styles.editBody}
            value={draftBody}
            onChange={(event) => setDraftBody(event.target.value)}
            placeholder="Escreva a ata, o caderno ou as notas compartilhadas…"
            aria-label="Conteúdo do documento"
          />
          <p className={styles.editHint}>As alterações ficam salvas neste dispositivo e sincronizam quando a API responder.</p>
        </div>
      ) : document.body ? (
        <p className={styles.docBody}>{document.body}</p>
      ) : (
        <p className={styles.docNote}>Sem anotações neste documento.</p>
      )}

      {document.kind === "checklist" || total > 0 ? (
        <section className={styles.checklist} aria-label="Checklist do documento">
          <div className={styles.checklistHead}>
            <span>Checklist</span>
            <span className={styles.checklistCount}>
              {done}/{total}
            </span>
          </div>
          {total === 0 ? <p className={styles.checkListEmpty}>Nenhum item ainda.</p> : null}
          {document.checklist.map((item) => (
            <button
              key={item.id}
              type="button"
              className={cn(styles.checkItem, item.done && styles.checkDone)}
              onClick={() => actions.toggleChecklistItem(document.id, item.id)}
              aria-pressed={item.done}
            >
              {item.done ? <SquareCheckBig size={16} aria-hidden="true" /> : <Square size={16} aria-hidden="true" />}
              <span>{item.text}</span>
            </button>
          ))}
          {editing || document.kind === "checklist" ? (
            <div className={styles.checkAddRow}>
              <input
                className={styles.field}
                value={newItem}
                onChange={(event) => setNewItem(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault()
                    addCheckItem()
                  }
                }}
                placeholder="Adicionar item…"
                aria-label="Adicionar item ao checklist"
              />
              <button
                type="button"
                className={cn(styles.smallButton, styles.smallButtonPrimary)}
                onClick={addCheckItem}
                disabled={!newItem.trim()}
                aria-label="Adicionar item ao checklist"
              >
                <Plus size={14} aria-hidden="true" />
              </button>
            </div>
          ) : null}
        </section>
      ) : null}
    </article>
  )

  const footer = (
    <div className={styles.paperTools}>
      {editing ? (
        <>
          <button type="button" className={styles.paperButton} onClick={cancelEditing}>
            Cancelar
          </button>
          <button type="button" className={cn(styles.paperButton, styles.paperButtonPrimary)} onClick={saveDocument}>
            <Check size={15} aria-hidden="true" /> Salvar
          </button>
        </>
      ) : (
        <>
          <button type="button" className={styles.paperButton} onClick={startEditing}>
            <Pencil size={14} aria-hidden="true" /> Editar
          </button>
          <button
            type="button"
            className={cn(styles.paperButton, styles.paperButtonPrimary)}
            onClick={() => onShare(document)}
          >
            <ArrowUpRight size={15} aria-hidden="true" /> Compartilhar
          </button>
        </>
      )}
    </div>
  )

  if (variant === "reading") {
    return (
      <div className={styles.readingScroll}>
        {article}
        {footer}
      </div>
    )
  }

  return (
    <>
      <div className={styles.sideScroll}>{article}</div>
      {footer}
    </>
  )
}

/* -------------------------------------------------------------------------- */
/*  Estante de documentos                                                      */
/* -------------------------------------------------------------------------- */

function DocumentsShelf({
  channel,
  channelDocs,
  peopleMap,
  actions,
  activeDocId,
  onSelectDocument,
  onOpenDocument,
}: {
  channel: AuroraChannel
  channelDocs: AuroraDocument[]
  peopleMap: Map<string, AuroraPerson>
  actions: AuroraActions
  activeDocId: string | null
  onSelectDocument: (documentId: string | null) => void
  onOpenDocument: (documentId: string) => void
}) {
  const [creating, setCreating] = useState(false)
  const [newTitle, setNewTitle] = useState("")
  const [newKind, setNewKind] = useState<AuroraDocumentKind>("checklist")

  function submitCreate(event?: FormEvent) {
    event?.preventDefault()
    const title = newTitle.trim()
    if (!title) return
    const created = actions.createDocument({ channelId: channel.id, title, kind: newKind })
    if (!created) return
    setNewTitle("")
    setCreating(false)
    onSelectDocument(created.id)
  }

  return (
    <div className={styles.shelf}>
      <div className={styles.shelfHead}>
        <div className="min-w-0">
          <h2 className={styles.shelfHeading}>Documentos do canal</h2>
          <p className={styles.shelfSub}>
            {channelDocs.length === 0
              ? "Notas e checklists compartilhados pela equipe"
              : `${channelDocs.length} ${channelDocs.length === 1 ? "documento" : "documentos"} · notas e checklists compartilhados`}
          </p>
        </div>
        <button
          type="button"
          className={styles.newDocButton}
          onClick={() => setCreating((value) => !value)}
          aria-expanded={creating}
        >
          <Plus size={15} aria-hidden="true" /> Novo documento
        </button>
      </div>

      {creating ? (
        <form className={styles.newDocForm} onSubmit={submitCreate}>
          <input
            className={styles.field}
            value={newTitle}
            onChange={(event) => setNewTitle(event.target.value)}
            placeholder="Título do documento"
            aria-label="Título do documento"
            autoFocus
          />
          <select
            className={styles.selectField}
            value={newKind}
            onChange={(event) => setNewKind(event.target.value as AuroraDocumentKind)}
            aria-label="Tipo do documento"
          >
            {(Object.keys(DOCUMENT_KIND_META) as AuroraDocumentKind[]).map((kind) => (
              <option key={kind} value={kind}>
                {DOCUMENT_KIND_META[kind].label}
              </option>
            ))}
          </select>
          <button type="submit" className={cn(styles.smallButton, styles.smallButtonPrimary)} disabled={!newTitle.trim()}>
            Criar documento
          </button>
          <button
            type="button"
            className={styles.smallButton}
            onClick={() => {
              setCreating(false)
              setNewTitle("")
            }}
          >
            Cancelar
          </button>
        </form>
      ) : null}

      {channelDocs.length === 0 ? (
        <div className={styles.blank}>
          <FileText size={28} aria-hidden="true" />
          <p className={styles.blankTitle}>Nenhum documento neste canal</p>
          <p className={styles.blankText}>Crie um checklist de recebimento, um caderno vivo ou a ata da próxima reunião.</p>
          <button type="button" className={styles.blankAction} onClick={() => setCreating(true)}>
            Criar primeiro documento
          </button>
        </div>
      ) : (
        <div className={styles.docGrid}>
          {channelDocs.map((document) => {
            const excerpt = document.body || document.checklist.map((item) => item.text).join(" · ")
            return (
              <button
                key={document.id}
                type="button"
                className={cn(styles.docCard, activeDocId === document.id && styles.docCardActive)}
                onClick={() => onOpenDocument(document.id)}
                title={`Abrir ${document.title}`}
              >
                <span className={styles.postage} aria-hidden="true">
                  <Postmark date={document.updatedAt} />
                  <FolioStamp slug={channel.slug} className={cn(styles.stamp, styles.stampSmall)} />
                </span>
                <span className={styles.docCardChannel}>{channel.kind === "dm" ? "Mensagem direta" : `#${channel.name}`}</span>
                <b className={styles.docCardTitle}>{document.title}</b>
                <span className={styles.docCardExcerpt}>{shortSnippet(excerpt || "Sem anotações ainda.", 150)}</span>
                <span className={styles.docCardOwner}>
                  <PersonAvatar person={peopleMap.get(document.updatedBy)} size="xs" />
                  {peopleMap.get(document.updatedBy)?.shortName || "Equipe"}
                  <ArrowUpRight size={15} aria-hidden="true" />
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

function shortSnippet(value: string, length = 116) {
  const clean = value.replace(/\s+/g, " ").trim()
  return clean.length > length ? `${clean.slice(0, length).trimEnd()}…` : clean
}

/* -------------------------------------------------------------------------- */
/*  Vínculos                                                                   */
/* -------------------------------------------------------------------------- */

function LinksPane({
  channel,
  channelMessages,
  channelDocs,
  tasks,
  taskById,
  snapshots,
  peopleMap,
  onOpenDocument,
  onOpenLinkedTask,
  onOpenGraph,
}: {
  channel: AuroraChannel
  channelMessages: AuroraMessage[]
  channelDocs: AuroraDocument[]
  tasks: AuroraTask[]
  taskById: Map<string, AuroraTask>
  snapshots: AuroraGraphSnapshot[]
  peopleMap: Map<string, AuroraPerson>
  onOpenDocument: (documentId: string) => void
  onOpenLinkedTask: (taskId: string | null | undefined) => void
  onOpenGraph: () => void
}) {
  const linkedTasks = useMemo(() => {
    const byId = new Map<string, { task: AuroraTask; message?: AuroraMessage }>()
    for (const message of channelMessages) {
      if (!message.taskId) continue
      const task = taskById.get(message.taskId)
      if (task && !byId.has(task.id)) byId.set(task.id, { task, message })
    }
    for (const task of tasks) {
      if (task.channelId === channel.id && !byId.has(task.id)) byId.set(task.id, { task })
    }
    return [...byId.values()].toSorted((a, b) => b.task.updatedAt.localeCompare(a.task.updatedAt))
  }, [channel.id, channelMessages, taskById, tasks])

  const channelSnapshots = useMemo(
    () => snapshots.filter((snapshot) => snapshot.channelId === channel.id).toSorted((a, b) => b.capturedAt.localeCompare(a.capturedAt)),
    [channel.id, snapshots],
  )

  if (!linkedTasks.length && !channelDocs.length && !channelSnapshots.length) {
    return (
      <div className={styles.linksPane}>
        <div className={styles.blank}>
          <Link2 size={28} aria-hidden="true" />
          <p className={styles.blankTitle}>Nada vinculado neste canal ainda</p>
          <p className={styles.blankText}>Tarefas criadas a partir de mensagens, documentos do canal e reuniões registradas aparecem aqui.</p>
        </div>
      </div>
    )
  }

  return (
    <div className={styles.linksPane}>
      <div className={styles.linksInner}>
        {linkedTasks.length ? (
          <section className={styles.linkSection} aria-labelledby="channel-links-tasks">
            <h3 id="channel-links-tasks" className={styles.linkSectionTitle}>
              <SquareCheckBig size={13} aria-hidden="true" /> Tarefas vinculadas
            </h3>
            <div className={styles.linkGrid}>
              {linkedTasks.map(({ task, message }) => {
                const author = message ? peopleMap.get(message.authorId) : task.assigneeId ? peopleMap.get(task.assigneeId) : undefined
                return (
                  <div key={task.id} className={styles.taskLinkCard}>
                    <div className={styles.taskLinkAuthor}>
                      <PersonAvatar person={author} size="xs" />
                      <span className="min-w-0 truncate">
                        {message ? author?.name || message.authorName || "Equipe" : `Tarefa de ${channel.kind === "dm" ? channel.name : `#${channel.name}`}`}
                      </span>
                      <time>{auroraFormatTime(message ? message.createdAt : task.createdAt)}</time>
                    </div>
                    {message ? <p className={styles.docBody}>{shortSnippet(message.body, 170)}</p> : null}
                    <button
                      type="button"
                      className={styles.linkChip}
                      onClick={() => onOpenLinkedTask(task.id)}
                      title={`Abrir tarefa ${task.title}`}
                    >
                      <SquareCheckBig size={13} aria-hidden="true" />
                      <span className={styles.linkChipLabel}>{task.title}</span>
                      <ArrowUpRight size={13} aria-hidden="true" />
                    </button>
                  </div>
                )
              })}
            </div>
          </section>
        ) : null}

        {channelDocs.length ? (
          <section className={styles.linkSection} aria-labelledby="channel-links-docs">
            <h3 id="channel-links-docs" className={styles.linkSectionTitle}>
              <FileText size={13} aria-hidden="true" /> Documentos do canal
            </h3>
            <div className={styles.linkGrid}>
              {channelDocs.map((document) => {
                const meta = DOCUMENT_KIND_META[document.kind]
                const Icon = meta.icon
                return (
                  <button
                    key={document.id}
                    type="button"
                    className={styles.docLinkRow}
                    onClick={() => onOpenDocument(document.id)}
                    title={`Abrir ${document.title}`}
                  >
                    <span className={styles.docLinkIcon}>
                      <Icon size={16} aria-hidden="true" />
                    </span>
                    <span className={styles.docLinkText}>
                      <span className={styles.docLinkTitle}>{document.title}</span>
                      <span className={styles.docLinkMeta}>
                        {meta.label} · atualizado em {auroraFormatDate(document.updatedAt, { day: "2-digit", month: "short" })}
                      </span>
                    </span>
                    <ArrowUpRight size={15} className={styles.linkArrow} aria-hidden="true" />
                  </button>
                )
              })}
            </div>
          </section>
        ) : null}

        {channelSnapshots.length ? (
          <section className={styles.linkSection} aria-labelledby="channel-links-meetings">
            <h3 id="channel-links-meetings" className={styles.linkSectionTitle}>
              <LineChart size={13} aria-hidden="true" /> Reuniões e decisões
            </h3>
            <div className={styles.linkGrid}>
              {channelSnapshots.map((snapshot) => (
                <button
                  key={snapshot.id}
                  type="button"
                  className={styles.docLinkRow}
                  onClick={onOpenGraph}
                  title={`Abrir ${snapshot.title} em Reunião no gráfico`}
                >
                  <span className={styles.docLinkIcon}>
                    <LineChart size={16} aria-hidden="true" />
                  </span>
                  <span className={styles.docLinkText}>
                    <span className={styles.docLinkTitle}>{snapshot.title}</span>
                    <span className={styles.docLinkMeta}>
                      Recorte de {auroraFormatDate(snapshot.capturedAt, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })} ·{" "}
                      {snapshot.decision ? "decisão registrada" : "decisão pendente"}
                    </span>
                    {snapshot.decision ? (
                      <span className={styles.docLinkMeta}>Decisão: {shortSnippet(snapshot.decision, 90)}</span>
                    ) : null}
                  </span>
                  <ArrowUpRight size={15} className={styles.linkArrow} aria-hidden="true" />
                </button>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Fixados                                                                    */
/* -------------------------------------------------------------------------- */

function PinsPane({
  channelMessages,
  people,
  peopleMap,
  viewer,
  taskById,
  activeMessageId,
  onOpenThread,
  onReact,
  onPin,
  onTask,
  onOpenTask,
  onBack,
}: {
  channelMessages: AuroraMessage[]
  people: AuroraPerson[]
  peopleMap: Map<string, AuroraPerson>
  viewer: AuroraPerson
  taskById: Map<string, AuroraTask>
  activeMessageId: string | null
  onOpenThread: (messageId: string) => void
  onReact: (messageId: string, emoji: string) => void
  onPin: (messageId: string) => void
  onTask: (message: AuroraMessage) => void
  onOpenTask: (taskId: string | null | undefined) => void
  onBack: () => void
}) {
  const pinnedMessages = useMemo(
    () => channelMessages.filter((message) => message.pinned).toSorted((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [channelMessages],
  )

  return (
    <div className={styles.pinsPane}>
      {pinnedMessages.length === 0 ? (
        <div className={styles.blank}>
          <Pin size={28} aria-hidden="true" />
          <p className={styles.blankTitle}>Nenhuma mensagem fixada</p>
          <p className={styles.blankText}>Use o alfinete em uma mensagem para guardá-la aqui e consultar depois.</p>
          <button type="button" className={styles.blankAction} onClick={onBack}>
            Voltar às mensagens
          </button>
        </div>
      ) : (
        pinnedMessages.map((message) => {
          const author = peopleMap.get(message.authorId)
          const task = message.taskId ? taskById.get(message.taskId) : undefined
          return (
            <div key={message.id} className={styles.letterWrap}>
              <MessageLetter
                message={message}
                author={author}
                viewer={viewer}
                people={people}
                peopleMap={peopleMap}
                task={task}
                active={activeMessageId === message.id}
                onReply={() => onOpenThread(message.id)}
                onReact={(emoji) => onReact(message.id, emoji)}
                onPin={() => onPin(message.id)}
                onTask={() => onTask(message)}
                onOpenTask={() => onOpenTask(task?.id)}
              />
            </div>
          )
        })
      )}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Reunião no gráfico                                                         */
/* -------------------------------------------------------------------------- */

function DecisionSection({
  snapshot,
  people,
  peopleMap,
  viewer,
  onRegister,
}: {
  snapshot: AuroraGraphSnapshot
  people: AuroraPerson[]
  peopleMap: Map<string, AuroraPerson>
  viewer: AuroraPerson
  onRegister: (decision: string, ownerId: string | null, dueDate: string | null) => void
}) {
  const [editing, setEditing] = useState(!snapshot.decision)
  const [decision, setDecision] = useState(snapshot.decision || "")
  const [ownerId, setOwnerId] = useState(snapshot.ownerId || viewer.id)
  const [dueDate, setDueDate] = useState(snapshot.dueDate || "")

  function submitDecision() {
    if (!decision.trim()) return
    onRegister(decision, ownerId, dueDate || null)
    setEditing(false)
    toast.success("Decisão registrada.", { description: "Responsável e prazo ficaram vinculados ao recorte." })
  }

  return (
    <div className="mt-3 rounded-xl border border-border bg-muted/20 p-3">
      {snapshot.decision && !editing ? (
        <div>
          <div className="flex items-center justify-between gap-2">
            <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#0d6b53] dark:text-[#72d8b2]">
              <CheckCircle2 className="size-3.5" /> Decisão registrada
            </p>
            <Button size="xs" variant="ghost" onClick={() => setEditing(true)}>
              Revisar
            </Button>
          </div>
          <p className="mt-2 text-[12px] leading-relaxed text-foreground/90">{snapshot.decision}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
            <span>
              Responsável:{" "}
              <strong className="font-medium text-foreground">
                {(snapshot.ownerId ? peopleMap.get(snapshot.ownerId) : undefined)?.name || snapshot.ownerName || "não informado"}
              </strong>
            </span>
            <span>
              Prazo:{" "}
              <strong className="font-medium text-foreground">
                {snapshot.dueDate ? auroraFormatDate(snapshot.dueDate, { day: "2-digit", month: "short" }) : "não informado"}
              </strong>
            </span>
            {snapshot.decidedAt ? (
              <span>
                Registrada em {auroraFormatDate(snapshot.decidedAt, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
              </span>
            ) : null}
          </div>
        </div>
      ) : (
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Registrar decisão da reunião</p>
          <Textarea
            value={decision}
            onChange={(event) => setDecision(event.target.value)}
            placeholder="O que ficou decidido? Ex.: cobrar o adicional do fornecedor antes de liberar a NF."
            rows={2}
            className="mt-2 min-h-[60px] resize-none bg-card text-[12px]"
            aria-label="Decisão da reunião"
          />
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <label className="min-w-[150px] flex-1 text-[10px] text-muted-foreground">
              Responsável
              <NativeSelect value={ownerId} onChange={(event) => setOwnerId(event.target.value)} className="mt-1 h-8 w-full text-[11px]">
                {people.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <label className="min-w-[130px] flex-1 text-[10px] text-muted-foreground">
              Prazo
              <Input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} className="mt-1 h-8 text-[11px]" />
            </label>
            <Button
              size="sm"
              onClick={submitDecision}
              disabled={!decision.trim()}
              className="bg-[#118366] text-white hover:bg-[#0d6b53] dark:bg-[#72d8b2] dark:text-[#0b3d31] dark:hover:bg-[#63c9a5]"
            >
              <Check className="size-3.5" /> Registrar
            </Button>
            {editing && snapshot.decision ? (
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                Cancelar
              </Button>
            ) : null}
          </div>
        </div>
      )}
    </div>
  )
}

function GraphPanel({
  channel,
  snapshots,
  people,
  peopleMap,
  viewer,
  actions,
  onOpenTasks,
}: {
  channel: AuroraChannel
  snapshots: AuroraGraphSnapshot[]
  people: AuroraPerson[]
  peopleMap: Map<string, AuroraPerson>
  viewer: AuroraPerson
  actions: AuroraActions
  onOpenTasks: () => void
}) {
  const channelSnapshots = snapshots.filter((snapshot) => snapshot.channelId === channel.id).toSorted((a, b) => b.capturedAt.localeCompare(a.capturedAt))
  const [selectedId, setSelectedId] = useState<string | null>(channelSnapshots[0]?.id ?? null)
  const snapshot = channelSnapshots.find((candidate) => candidate.id === selectedId) ?? channelSnapshots[0] ?? null

  if (!snapshot) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center p-6 text-center">
        <div className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-[#118366]/10 text-[#118366] dark:bg-[#72d8b2]/10 dark:text-[#72d8b2]">
          <LineChart className="size-5" />
        </div>
        <h3 className="text-sm font-semibold">Nenhum recorte de reunião neste canal</h3>
        <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
          Congele os números vistos na reunião e compare com os valores atuais antes de registrar uma decisão.
        </p>
        <Button
          size="sm"
          className="mt-4 bg-[#118366] text-white hover:bg-[#0d6b53] dark:bg-[#72d8b2] dark:text-[#0b3d31] dark:hover:bg-[#63c9a5]"
          onClick={() => {
            const created = actions.createSnapshot(channel.id, `Reunião — #${channel.name}`)
            if (created) setSelectedId(created.id)
          }}
        >
          <LineChart className="size-3.5" /> Criar recorte
        </Button>
      </div>
    )
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-3 @3xl:p-4">
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="overflow-hidden rounded-2xl border border-[#118366]/25 bg-card shadow-sm dark:border-[#72d8b2]/25">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#118366]/15 bg-[#118366]/[0.045] px-4 py-3 dark:border-[#72d8b2]/15 dark:bg-[#72d8b2]/[0.04]">
            <div className="flex items-start gap-2.5">
              <span className="flex size-8 items-center justify-center rounded-lg bg-[#118366] text-white dark:bg-[#72d8b2] dark:text-[#0b3d31]">
                <LineChart className="size-4" />
              </span>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#0d6b53] dark:text-[#72d8b2]">Reunião no gráfico</p>
                <h3 className="mt-0.5 text-sm font-semibold tracking-tight">{snapshot.title}</h3>
                <p className="mt-0.5 text-[10px] text-muted-foreground">
                  Recorte congelado em{" "}
                  {auroraFormatDate(snapshot.capturedAt, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })} · #{channel.name}
                </p>
              </div>
            </div>
            {channelSnapshots.length > 1 ? (
              <NativeSelect
                value={snapshot.id}
                onChange={(event) => setSelectedId(event.target.value)}
                className="h-8 max-w-[230px] text-[11px]"
                aria-label="Escolher recorte"
              >
                {channelSnapshots.map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {candidate.title}
                  </option>
                ))}
              </NativeSelect>
            ) : null}
          </div>

          <div className="px-4 py-3">
            <p className="text-[11px] leading-relaxed text-muted-foreground">{snapshot.context}</p>
            <div className="mt-3 overflow-hidden rounded-xl border border-border">
              <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)] gap-2 bg-muted/45 px-3 py-1.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                <span>Indicador</span>
                <span>Na reunião</span>
                <span>Agora</span>
              </div>
              {snapshot.metrics.map((metric, index) => (
                <div
                  key={`${metric.label}-${index}`}
                  className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)] items-center gap-2 border-t border-border/70 px-3 py-2"
                >
                  <span className="min-w-0 text-[11px] font-medium leading-tight [overflow-wrap:anywhere]">{metric.label}</span>
                  <span className="text-[11px] tabular-nums text-muted-foreground">{metric.before || "—"}</span>
                  <span className="flex min-w-0 items-center gap-1 text-[11px] font-semibold tabular-nums">
                    <ArrowRight className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className={cn(metric.tone === "negative" && "text-rose-700 dark:text-rose-300", metric.tone === "positive" && "text-[#0d6b53] dark:text-[#72d8b2]")}>
                      {metric.now || "—"}
                    </span>
                  </span>
                </div>
              ))}
            </div>

            <DecisionSection
              key={snapshot.id}
              snapshot={snapshot}
              people={people}
              peopleMap={peopleMap}
              viewer={viewer}
              onRegister={(decision, ownerId, dueDate) => actions.registerDecision(snapshot.id, { decision, ownerId, dueDate })}
            />

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-[10px] text-muted-foreground">
                <Clock3 className="size-3" /> O recorte não muda. Os valores de “Agora” acompanham a operação.
              </p>
              <Button size="xs" variant="outline" onClick={onOpenTasks}>
                Ver tarefas <ArrowUpRight className="size-3" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Tela do canal                                                               */
/* -------------------------------------------------------------------------- */

export function CollaborationChannel({
  channel,
  channels,
  channelMessages,
  documents,
  tasks,
  snapshots,
  people,
  peopleMap,
  viewer,
  actions,
  connection,
  tab,
  onTabChange,
  search,
  onSearchChange,
  threadMessage,
  onOpenThread,
  onSelectChannel,
  onCreateChannel,
  onTurnIntoTask,
  onOpenLinkedTask,
  onOpenTasks,
  className,
}: CollaborationChannelProps) {
  const [switcherOpen, setSwitcherOpen] = useState(false)
  const [creatingChannel, setCreatingChannel] = useState(false)
  const [newChannelName, setNewChannelName] = useState("")
  const [newChannelSector, setNewChannelSector] = useState("Geral")
  const [searchOpen, setSearchOpen] = useState(search.length > 0)
  const [sideClosed, setSideClosed] = useState(false)
  const [activeDocId, setActiveDocId] = useState<string | null>(null)
  const [expandedDocId, setExpandedDocId] = useState<string | null>(null)
  const [mobileDocOpen, setMobileDocOpen] = useState(false)
  const [peopleOpen, setPeopleOpen] = useState(false)
  const deferredSearch = useDeferredValue(search)
  const taskById = useMemo(() => new Map(tasks.map((task) => [task.id, task])), [tasks])

  const peopleRef = useRef<HTMLDivElement>(null)
  const switcherRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const streamScrollRef = useRef<HTMLDivElement>(null)
  const threadScrollRef = useRef<HTMLDivElement>(null)

  useDismiss(peopleOpen, () => setPeopleOpen(false), peopleRef)
  useDismiss(
    switcherOpen,
    () => {
      setSwitcherOpen(false)
      setCreatingChannel(false)
    },
    switcherRef,
  )

  const channelDocs = useMemo(
    () => documents.filter((document) => document.channelId === channel.id).toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [channel.id, documents],
  )
  const activeDoc = channelDocs.find((document) => document.id === activeDocId) ?? channelDocs[0] ?? null
  const expandedDoc = expandedDocId ? channelDocs.find((document) => document.id === expandedDocId) ?? null : null
  const threadMessageId = threadMessage?.id ?? null
  const threadReplyCount = threadMessage?.replies.length ?? 0
  const showThread = tab === "conversa" && threadMessage !== null
  const showDoc = tab === "conversa" && !showThread && !sideClosed && activeDoc !== null
  const sideVisible = showThread || showDoc
  const mainSolo = !sideVisible
  const participantIds = channel.memberIds.length ? channel.memberIds : Array.from(new Set(channelMessages.map(message => message.authorId))).filter(id => peopleMap.has(id))
  const connectionCopy = CONNECTION_COPY[connection]
  const dmPeerId = channel.memberIds.find((memberId) => memberId !== viewer.id)
  const dmPeer = dmPeerId ? peopleMap.get(dmPeerId) : undefined

  const filteredMessages = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase()
    if (!query) return channelMessages
    return channelMessages.filter((message) => {
      const author = peopleMap.get(message.authorId)
      const haystack = `${message.body} ${author?.name || ""} ${author?.shortName || ""} ${message.authorName || ""}`.toLowerCase()
      return haystack.includes(query)
    })
  }, [channelMessages, deferredSearch, peopleMap])

  const pinnedMessages = useMemo(() => channelMessages.filter((message) => message.pinned), [channelMessages])
  const pendingDecisions = useMemo(
    () => snapshots.filter((snapshot) => snapshot.channelId === channel.id && !snapshot.decision).length,
    [channel.id, snapshots],
  )
  const linkedTaskCount = useMemo(() => {
    const ids = new Set<string>()
    for (const message of channelMessages) {
      if (message.taskId && taskById.has(message.taskId)) ids.add(message.taskId)
    }
    for (const task of tasks) {
      if (task.channelId === channel.id) ids.add(task.id)
    }
    return ids.size
  }, [channel.id, channelMessages, taskById, tasks])
  const attachTasks = useMemo(() => tasks.filter((task) => task.channelId === channel.id), [channel.id, tasks])
  const channelEntries = useMemo(
    () => channels.filter((candidate) => candidate.kind === "channel").toSorted((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [channels],
  )
  const dmEntries = useMemo(
    () => channels.filter((candidate) => candidate.kind === "dm").toSorted((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt)),
    [channels],
  )

  useEffect(() => {
    if (tab !== "conversa" || search.trim()) return
    const element = streamScrollRef.current
    if (element) element.scrollTop = element.scrollHeight
  }, [channel.id, channelMessages.length, search, tab])

  useEffect(() => {
    if (tab !== "conversa" || !threadMessageId) return
    const frame = requestAnimationFrame(() => {
      const root = streamScrollRef.current
      if (!root) return
      const target = root.querySelector<HTMLElement>(`[data-letter="${CSS.escape(threadMessageId)}"]`)
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      target?.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" })
    })
    return () => cancelAnimationFrame(frame)
  }, [tab, threadMessageId])

  useEffect(() => {
    if (!showThread || !threadMessageId) return
    const element = threadScrollRef.current
    if (element) element.scrollTop = element.scrollHeight
  }, [showThread, threadMessageId, threadReplyCount])

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus()
  }, [searchOpen])

  function changeTab(next: CollaborationTab) {
    setSwitcherOpen(false)
    setPeopleOpen(false)
    setMobileDocOpen(false)
    onTabChange(next)
  }

  function openDocument(documentId: string) {
    setActiveDocId(documentId)
    setSideClosed(false)
    onOpenThread(null)
    changeTab("conversa")
    setMobileDocOpen(true)
  }

  function openMessageThread(messageId: string) {
    setMobileDocOpen(false)
    onOpenThread(messageId)
  }

  function closeDocumentPanel() {
    setSideClosed(true)
    setMobileDocOpen(false)
  }

  function selectFromSwitcher(channelId: string) {
    setSwitcherOpen(false)
    setCreatingChannel(false)
    if (channelId !== channel.id) onSelectChannel(channelId)
  }

  function submitChannel(event: FormEvent) {
    event.preventDefault()
    const name = newChannelName.trim()
    if (!name) return
    onCreateChannel({ name, sector: newChannelSector.trim() || "Geral" })
    setNewChannelName("")
    setNewChannelSector("Geral")
    setCreatingChannel(false)
    setSwitcherOpen(false)
  }

  function shareDocument(document: AuroraDocument) {
    const url = `${window.location.origin}/tarefas?tab=colaboracao&canal=${encodeURIComponent(channel.slug)}`
    const share = async () => {
      try {
        await navigator.clipboard.writeText(url)
        toast.success("Link copiado.", {
          description: `“${shortSnippet(document.title, 46)}” está em ${channel.kind === "dm" ? channel.name : `#${channel.name}`}.`,
        })
      } catch {
        toast.message("Link do canal", { description: url })
      }
    }
    void share()
  }

  const tabs: { id: CollaborationTab; label: string; badge?: number }[] = [
    { id: "conversa", label: "Mensagens" },
    { id: "documentos", label: "Documentos", badge: channelDocs.length || undefined },
    { id: "vinculos", label: "Vínculos", badge: linkedTaskCount || undefined },
    { id: "fixados", label: "Fixados", badge: pinnedMessages.length || undefined },
    { id: "grafico", label: "Reunião no gráfico", badge: pendingDecisions || undefined },
  ]

  return (
    <div className={cn(styles.shell, className)}>
      <header className={styles.coast}>
        <span className={styles.vista} style={{ backgroundImage: "url(/aurora/paisagens/colaboracao-claro.svg)" }} aria-hidden="true" />
        <span className={styles.vistaNight} style={{ backgroundImage: "url(/aurora/paisagens/colaboracao-escuro.svg)" }} aria-hidden="true" />
        <button
          type="button"
          className={styles.mobileBack}
          onClick={() => {
            setPeopleOpen(false)
            setCreatingChannel(false)
            setSwitcherOpen((value) => !value)
          }}
          onPointerDown={(event) => event.stopPropagation()}
          aria-label="Voltar aos canais"
          title="Canais"
          aria-haspopup="menu"
          aria-expanded={switcherOpen}
        >
          <ChevronLeft size={20} aria-hidden="true" />
        </button>
        <div className={styles.coastCopy}>
          <div className={styles.coastTitle}>
            <h1 className={styles.title}>
              <span className={styles.typeHash}>{channel.kind === "dm" ? "@" : "#"}</span>
              <span className={styles.titleText}>{channel.name}</span>
            </h1>
            {channel.kind === "dm" ? (
              <PersonAvatar person={dmPeer} size="md" online={dmPeer?.online} className={styles.titleAvatar} />
            ) : (
              <div className={styles.peopleWrap} ref={peopleRef}>
                <button
                  type="button"
                  className={styles.peopleButton}
                  onClick={() => setPeopleOpen((value) => !value)}
                  aria-label={`Ver ${participantIds.length} pessoas do canal`}
                  aria-haspopup="menu"
                  aria-expanded={peopleOpen}
                >
                  <span className={styles.peopleAvatars}>
                    {participantIds.slice(0, 4).map((memberId) => (
                      <PersonAvatar key={memberId} person={peopleMap.get(memberId)} size="sm" online={peopleMap.get(memberId)?.online} />
                    ))}
                  </span>
                  <span className={styles.peopleLabel}>
                    {participantIds.length ? (participantIds.length === 1 ? "1 pessoa" : participantIds.length + " pessoas") : "Pessoas"}
                  </span>
                  <ChevronDown size={13} className={styles.peopleChevron} aria-hidden="true" />
                </button>
                {peopleOpen ? (
                  <div className={cn(styles.menu, styles.menuLeft)} role="menu" aria-label="Pessoas do canal" style={{ width: 255 }}>
                    <div className={styles.menuHeader}>
                      <span>Pessoas do canal</span>
                      <span>{participantIds.length}</span>
                    </div>
                    <div className={styles.menuSection}>
                      {participantIds.map((memberId) => {
                        const person = peopleMap.get(memberId)
                        return (
                          <div key={memberId} className={styles.menuRow} role="menuitem" aria-disabled="true" style={{ cursor: "default" }}>
                            <PersonAvatar person={person} size="sm" online={person?.online} />
                            <span className={styles.menuRowLabel}>{person?.name || "Colega"}</span>
                            <span className={styles.menuRowMeta}>{person?.role}</span>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </div>
          <div className={styles.topic}>
            <span className={styles.topicText}>{channel.description || "Conversa da equipe"}</span>
            {channel.kind === "channel" && channel.sector ? (
              <>
                <span className={styles.coastDivider} aria-hidden="true" />
                <span className={styles.sectorChip}>{channel.sector}</span>
              </>
            ) : null}
            {connection !== "live" ? (
              <>
                <span className={styles.coastDivider} aria-hidden="true" />
                <span className={styles.syncWarn} title={connectionCopy.title}>
                  {connectionCopy.label}
                </span>
              </>
            ) : null}
          </div>
        </div>
      </header>

      <div className={styles.split}>
        <main className={cn(styles.main, mainSolo && styles.mainSolo)}>
      <div className={cn(styles.tabsBar, searchOpen && styles.tabsBarSearching)}>
        <div className={styles.tabsScroll} role="tablist" aria-label="Seções do canal">
          {tabs.map((entry) => {
            const active = tab === entry.id
            const TabIcon = { conversa: MessageSquare, documentos: FileText, vinculos: Link2, fixados: Pin, grafico: LineChart }[entry.id]
            return (
              <button
                key={entry.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={entry.label}
                title={entry.label}
                className={cn(styles.tab, active && styles.tabActive)}
                onClick={() => changeTab(entry.id)}
              >
                <TabIcon size={15} aria-hidden="true" />
                <span className={styles.tabLabel}>{entry.label}</span>
                <span className={styles.tabShortLabel} aria-hidden="true">
                  {{ conversa: "Mensagens", documentos: "Docs", vinculos: "Vínculos", fixados: "Fixados", grafico: "Gráfico" }[entry.id]}
                </span>
                {entry.badge ? <span className={styles.tabBadge}>{entry.badge}</span> : null}
              </button>
            )
          })}
        </div>

        <div className={styles.tabTools}>
          {tab === "conversa" ? (
            <>
              <button
                type="button"
                className={cn(styles.toolButton, (searchOpen || search.trim()) && styles.toolButtonActive)}
                onClick={() => {
                  if (searchOpen) {
                    onSearchChange("")
                    setSearchOpen(false)
                  } else {
                    setSearchOpen(true)
                  }
                }}
                aria-label={searchOpen ? "Fechar busca" : "Buscar no canal"}
                aria-expanded={searchOpen}
                title={searchOpen ? "Fechar busca" : "Buscar no canal"}
              >
                {searchOpen ? <X size={15} aria-hidden="true" /> : <Search size={15} aria-hidden="true" />}
              </button>
              {searchOpen ? (
                <div className={styles.searchBox}>
                  <Search size={13} aria-hidden="true" />
                  <input
                    ref={searchInputRef}
                    type="search"
                    className={styles.searchInput}
                    value={search}
                    onChange={(event) => onSearchChange(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") {
                        onSearchChange("")
                        setSearchOpen(false)
                      }
                    }}
                    placeholder="Buscar no canal"
                    aria-label={`Buscar em ${channel.kind === "dm" ? channel.name : `#${channel.name}`}`}
                  />
                  {search ? (
                    <button
                      type="button"
                      className={styles.toolButton}
                      style={{ width: 20, height: 20 }}
                      onClick={() => onSearchChange("")}
                      aria-label="Limpar busca"
                      title="Limpar busca"
                    >
                      <X size={12} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              ) : null}
              {!showThread && activeDoc && (sideClosed || !mobileDocOpen) ? (
                <button
                  type="button"
                  className={cn(styles.toolButton, styles.toolButtonActive, !sideClosed && styles.mobileDocShortcut)}
                  onClick={() => {
                    setSideClosed(false)
                    setMobileDocOpen(true)
                  }}
                  aria-label="Mostrar documento"
                  title={`Mostrar ${activeDoc.title}`}
                >
                  <PanelRightOpen size={15} aria-hidden="true" />
                </button>
              ) : null}
            </>
          ) : null}

          <div className={cn(styles.peopleWrap, styles.switcherWrap)} ref={switcherRef}>
            <button
              type="button"
              className={cn(styles.toolButton, styles.switcherTool, switcherOpen && styles.toolButtonActive)}
              onClick={() => {
                setSwitcherOpen((value) => !value)
                setCreatingChannel(false)
              }}
              aria-label="Trocar de canal"
              aria-haspopup="menu"
              aria-expanded={switcherOpen}
              title="Trocar de canal"
            >
              {channel.kind === "dm" ? <AtSign size={14} aria-hidden="true" /> : <Hash size={14} aria-hidden="true" />}
              <span className={styles.switcherLabel}>{channel.name}</span>
              <ChevronDown size={12} aria-hidden="true" />
            </button>

            {switcherOpen ? (
              <div className={cn(styles.menu, styles.menuRight)} role="menu" aria-label="Trocar de canal">
                <div className={styles.menuHeader}>
                  <span>Trocar de canal</span>
                  <span>{channels.length}</span>
                </div>
                <div className={styles.menuSection}>
                  <p className={styles.menuLabel}>Canais</p>
                  {channelEntries.map((candidate) => {
                    const active = candidate.id === channel.id
                    return (
                      <button
                        key={candidate.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        className={cn(styles.menuRow, active && styles.menuRowActive)}
                        onClick={() => selectFromSwitcher(candidate.id)}
                      >
                        <span className={styles.menuRowIcon}>
                          <Hash size={14} aria-hidden="true" />
                        </span>
                        <span className={styles.menuRowLabel}>{candidate.name}</span>
                        {candidate.sector ? <span className={styles.menuRowMeta}>{candidate.sector}</span> : null}
                        {candidate.unreadCount > 0 ? <span className={styles.menuRowBadge}>{candidate.unreadCount}</span> : null}
                      </button>
                    )
                  })}
                  <p className={styles.menuLabel}>Mensagens diretas</p>
                  {dmEntries.map((candidate) => {
                    const active = candidate.id === channel.id
                    const peerId = candidate.memberIds.find((memberId) => memberId !== viewer.id)
                    const peer = peerId ? peopleMap.get(peerId) : undefined
                    return (
                      <button
                        key={candidate.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        className={cn(styles.menuRow, active && styles.menuRowActive)}
                        onClick={() => selectFromSwitcher(candidate.id)}
                      >
                        <PersonAvatar person={peer} size="xs" online={peer?.online} />
                        <span className={styles.menuRowLabel}>{peer?.name || candidate.name}</span>
                        {candidate.unreadCount > 0 ? <span className={styles.menuRowBadge}>{candidate.unreadCount}</span> : null}
                      </button>
                    )
                  })}
                </div>
                <div className={styles.menuSection}>
                  {creatingChannel ? (
                    <form className={styles.menuForm} onSubmit={submitChannel}>
                      <input
                        className={styles.field}
                        value={newChannelName}
                        onChange={(event) => setNewChannelName(event.target.value)}
                        placeholder="Nome do canal"
                        aria-label="Nome do canal"
                        autoFocus
                      />
                      <div className={styles.menuFormRow}>
                        <input
                          className={styles.field}
                          value={newChannelSector}
                          onChange={(event) => setNewChannelSector(event.target.value)}
                          placeholder="Setor"
                          aria-label="Setor do canal"
                        />
                        <button type="submit" className={cn(styles.smallButton, styles.smallButtonPrimary)} disabled={!newChannelName.trim()}>
                          Criar
                        </button>
                      </div>
                      <button
                        type="button"
                        className={styles.ghostLink}
                        onClick={() => {
                          setCreatingChannel(false)
                          setNewChannelName("")
                          setNewChannelSector("Geral")
                        }}
                      >
                        Cancelar
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      className={styles.ghostLink}
                      onClick={() => {
                        setCreatingChannel(true)
                        setNewChannelName("")
                        setNewChannelSector("Geral")
                      }}
                    >
                      <Plus size={13} aria-hidden="true" /> Novo canal
                    </button>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>


          {tab === "conversa" ? (
            <>
              <div className={styles.streamScroll} ref={streamScrollRef}>
                <div className={styles.stream}>
                  {search.trim() ? (
                    <div className={styles.searchNote}>
                      <span>
                        {filteredMessages.length} {filteredMessages.length === 1 ? "resultado" : "resultados"} para “{search.trim()}”
                      </span>
                      <button type="button" className={styles.searchClear} onClick={() => onSearchChange("")}>
                        Limpar
                      </button>
                    </div>
                  ) : null}

                  {filteredMessages.length === 0 ? (
                    <div className={styles.blank}>
                      <Inbox size={28} aria-hidden="true" />
                      <p className={styles.blankTitle}>{search.trim() ? "Nada encontrado neste canal" : "Este canal ainda está em silêncio"}</p>
                      <p className={styles.blankText}>
                        {search.trim()
                          ? "Tente outro termo ou limpe a busca."
                          : "Envie a primeira mensagem e transforme a conversa em trabalho."}
                      </p>
                      {search.trim() ? (
                        <button type="button" className={styles.blankAction} onClick={() => onSearchChange("")}>
                          Limpar busca
                        </button>
                      ) : null}
                    </div>
                  ) : (
                    filteredMessages.map((message, index) => {
                      const author = peopleMap.get(message.authorId)
                      const previous = filteredMessages[index - 1]
                      const showDay = !previous || auroraDateKey(previous.createdAt) !== auroraDateKey(message.createdAt)
                      const task = message.taskId ? taskById.get(message.taskId) : undefined
                      return (
                        <Fragment key={message.id}>
                          {showDay ? <div className={styles.dayDivider}>{auroraDayHeading(message.createdAt)}</div> : null}
                          <div className={styles.letterWrap} data-letter={message.id}>
                            <MessageLetter
                              message={message}
                              author={author}
                              viewer={viewer}
                              people={people}
                              peopleMap={peopleMap}
                              task={task}
                              active={threadMessageId === message.id}
                              onReply={() => openMessageThread(message.id)}
                              onReact={(emoji) => actions.toggleReaction(message.id, emoji)}
                              onPin={() => actions.togglePin(message.id)}
                              onTask={() => onTurnIntoTask(message)}
                              onOpenTask={() => onOpenLinkedTask(task?.id)}
                            />
                          </div>
                        </Fragment>
                      )
                    })
                  )}
                </div>
              </div>

              <div className={styles.composeArea}>
                <Composer
                  key={`composer-${channel.id}`}
                  people={people}
                  viewer={viewer}
                  documents={channelDocs}
                  tasks={attachTasks}
                  onSend={(body) => actions.sendMessage(channel.id, body)}
                  placeholder={channel.kind === "dm" ? `Mensagem para ${channel.name}…` : `Mensagem em #${channel.name}…`}
                  ariaLabel={channel.kind === "dm" ? `Mensagem para ${channel.name}` : `Mensagem em #${channel.name}`}
                />
              </div>
            </>
          ) : null}

          {tab === "documentos" ? (
            <DocumentsShelf
              channel={channel}
              channelDocs={channelDocs}
              peopleMap={peopleMap}
              actions={actions}
              activeDocId={activeDoc?.id ?? null}
              onSelectDocument={setActiveDocId}
              onOpenDocument={openDocument}
            />
          ) : null}

          {tab === "vinculos" ? (
            <LinksPane
              channel={channel}
              channelMessages={channelMessages}
              channelDocs={channelDocs}
              tasks={tasks}
              taskById={taskById}
              snapshots={snapshots}
              peopleMap={peopleMap}
              onOpenDocument={openDocument}
              onOpenLinkedTask={onOpenLinkedTask}
              onOpenGraph={() => changeTab("grafico")}
            />
          ) : null}

          {tab === "fixados" ? (
            <PinsPane
              channelMessages={channelMessages}
              people={people}
              peopleMap={peopleMap}
              viewer={viewer}
              taskById={taskById}
              activeMessageId={threadMessageId}
              onOpenThread={(messageId) => {
                changeTab("conversa")
                openMessageThread(messageId)
              }}
              onReact={(messageId, emoji) => actions.toggleReaction(messageId, emoji)}
              onPin={(messageId) => actions.togglePin(messageId)}
              onTask={(message) => onTurnIntoTask(message)}
              onOpenTask={(taskId) => onOpenLinkedTask(taskId)}
              onBack={() => changeTab("conversa")}
            />
          ) : null}

          {tab === "grafico" ? (
            <div className={styles.graphPane}>
              <GraphPanel
                key={channel.id}
                channel={channel}
                snapshots={snapshots}
                people={people}
                peopleMap={peopleMap}
                viewer={viewer}
                actions={actions}
                onOpenTasks={onOpenTasks}
              />
            </div>
          ) : null}
        </main>

        {sideVisible ? (
          <aside
            className={cn(styles.side, showThread ? styles.sideThread : styles.sideDoc)}
            data-mobile-open={showThread ? "true" : mobileDocOpen ? "true" : "false"}
            aria-label={showThread ? "Thread da mensagem" : "Documento do canal"}
          >
            {showThread && threadMessage ? (
              <>
                <header className={styles.sideHead}>
                  <button
                    type="button"
                    className={cn(styles.toolButton, styles.sideBack)}
                    onClick={() => {
                      setSideClosed(true)
                      setMobileDocOpen(false)
                      onOpenThread(null)
                    }}
                    aria-label="Voltar às mensagens"
                    title="Voltar às mensagens"
                  >
                    <ChevronLeft size={18} aria-hidden="true" />
                  </button>
                  <MessageSquareReply size={16} className={styles.sideHeadIcon} aria-hidden="true" />
                  <span>Conversa</span>
                  <span className={styles.sideHeadSpacer} />
                  {activeDoc ? (
                    <button
                      type="button"
                      className={styles.ghostLink}
                      onClick={() => {
                        setSideClosed(false)
                        setMobileDocOpen(true)
                        onOpenThread(null)
                      }}
                    >
                      <FileText size={13} aria-hidden="true" /> Documento
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className={cn(styles.toolButton, styles.sideCollapse)}
                    onClick={() => {
                      setSideClosed(true)
                      setMobileDocOpen(false)
                      onOpenThread(null)
                    }}
                    aria-label="Recolher painel"
                    title="Recolher painel"
                  >
                    <PanelRightClose size={16} aria-hidden="true" />
                  </button>
                </header>
                <div className={cn(styles.sideScroll, styles.threadScroll)} ref={threadScrollRef}>
                  <div className={styles.threadRoot}>
                    <MessageLetter
                      message={threadMessage}
                      author={peopleMap.get(threadMessage.authorId)}
                      viewer={viewer}
                      people={people}
                      peopleMap={peopleMap}
                      task={threadMessage.taskId ? taskById.get(threadMessage.taskId) : undefined}
                      inThread
                      onReply={() => undefined}
                      onReact={(emoji) => actions.toggleReaction(threadMessage.id, emoji)}
                      onPin={() => actions.togglePin(threadMessage.id)}
                      onTask={() => onTurnIntoTask(threadMessage)}
                      onOpenTask={() => onOpenLinkedTask(threadMessage.taskId)}
                    />
                  </div>
                  <div className={styles.threadDivider}>
                    {threadMessage.replies.length === 0
                      ? "Sem respostas"
                      : `${threadMessage.replies.length} ${threadMessage.replies.length === 1 ? "resposta" : "respostas"}`}
                  </div>
                  <div className={styles.threadReplies}>
                    {threadMessage.replies.length === 0 ? (
                      <p className={styles.threadEmpty}>Ainda sem respostas. Continue a conversa aqui.</p>
                    ) : (
                      threadMessage.replies.map((reply) => {
                        const replyAuthor = peopleMap.get(reply.authorId)
                        return (
                          <div key={reply.id} className={styles.reply}>
                            <PersonAvatar person={replyAuthor} size="sm" online={replyAuthor?.online} className={styles.replyAvatar} />
                            <div className={styles.replyBubble}>
                              <div className={styles.replyAuthorLine}>
                                <span>{reply.authorId === viewer.id ? "Você" : replyAuthor?.name || reply.authorName || "Colega"}</span>
                                <span className={styles.replyTime}>{auroraFormatTime(reply.createdAt)}</span>
                              </div>
                              <p className={styles.replyBody}>{renderRichText(reply.body, people)}</p>
                            </div>
                          </div>
                        )
                      })
                    )}
                  </div>
                </div>
                <div className={styles.threadComposeArea}>
                  <Composer
                    key={`thread-${threadMessage.id}`}
                    people={people}
                    viewer={viewer}
                    documents={channelDocs}
                    tasks={attachTasks}
                    onSend={(body) => actions.sendMessage(channel.id, body, threadMessage.id)}
                    placeholder={`Responder em ${channel.kind === "dm" ? channel.name : `#${channel.name}`}…`}
                    ariaLabel="Responder na thread"
                    autoFocus
                  />
                </div>
              </>
            ) : activeDoc ? (
              <>
                <header className={styles.sideHead}>
                  <button
                    type="button"
                    className={cn(styles.toolButton, styles.sideBack)}
                    onClick={closeDocumentPanel}
                    aria-label="Voltar às mensagens"
                    title="Voltar às mensagens"
                  >
                    <ChevronLeft size={18} aria-hidden="true" />
                  </button>
                  <FileText size={16} className={styles.sideHeadIcon} aria-hidden="true" />
                  <span>Documento</span>
                  <span className={styles.sideHeadSpacer} />
                  <button
                    type="button"
                    className={styles.toolButton}
                    onClick={() => setExpandedDocId(activeDoc.id)}
                    aria-label="Expandir documento"
                    title="Expandir documento"
                  >
                    <Maximize2 size={15} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className={cn(styles.toolButton, styles.sideCollapse)}
                    onClick={closeDocumentPanel}
                    aria-label="Recolher painel"
                    title="Recolher painel"
                  >
                    <PanelRightClose size={16} aria-hidden="true" />
                  </button>
                </header>
                <DocumentPaper
                  key={activeDoc.id}
                  document={activeDoc}
                  channel={channel}
                  peopleMap={peopleMap}
                  actions={actions}
                  variant="side"
                  onShare={shareDocument}
                />
              </>
            ) : null}
          </aside>
        ) : null}
      </div>
      <Dialog
        open={expandedDoc !== null}
        onOpenChange={(open) => {
          if (!open) setExpandedDocId(null)
        }}
      >
        {expandedDoc ? (
          <DialogContent
            showCloseButton={false}
            className={styles.readingDialog}
            style={{ maxWidth: "min(650px, calc(100vw - 1.5rem))" }}
          >
            <DialogTitle className="sr-only">{expandedDoc.title}</DialogTitle>
            <DialogDescription className="sr-only">
              Leitura do documento {expandedDoc.title} do canal {channel.kind === "dm" ? channel.name : `#${channel.name}`}
            </DialogDescription>
            <header className={styles.sideHead}>
              <FileText size={16} className={styles.sideHeadIcon} aria-hidden="true" />
              <span>{DOCUMENT_KIND_META[expandedDoc.kind].label}</span>
              <span className={styles.sideHeadSpacer} />
              <DialogClose asChild>
                <button type="button" className={styles.toolButton} aria-label="Fechar documento" title="Fechar documento">
                  <X size={16} aria-hidden="true" />
                </button>
              </DialogClose>
            </header>
            <DocumentPaper
              key={expandedDoc.id}
              document={expandedDoc}
              channel={channel}
              peopleMap={peopleMap}
              actions={actions}
              variant="reading"
              onShare={shareDocument}
            />
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  )
}
