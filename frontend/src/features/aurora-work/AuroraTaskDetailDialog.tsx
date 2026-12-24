"use client"

import { PersonPhoto } from "./PersonPhoto"
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react"
import Link from "next/link"
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CircleDashed,
  CircleDot,
  Clock3,
  Pencil,
  Play,
  Plus,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

import styles from "./AuroraTaskDetailDialog.module.css"
import type { AuroraPerson, AuroraTask, AuroraTaskStatus } from "./types"

export interface AuroraTaskDetailLink {
  key: string
  label: string
  icon?: LucideIcon
  href?: string
  onClick?: () => void
  title?: string
}

export interface AuroraTaskDetailDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  task: AuroraTask | null
  people: AuroraPerson[]
  areaLabel: string
  areaIcon: LucideIcon
  areaColor?: string
  links?: AuroraTaskDetailLink[]
  onToggleComplete: () => void
  onChangeStatus: (status: AuroraTaskStatus) => void
  onToggleStep: (index: number) => void
  onAddStep: (text: string) => void
  onEdit: () => void
  onFocus: () => void
}

const MODAL_OVERLAY_CLASS =
  "bg-[#160f2b]/[0.34] backdrop-blur-[3px] dark:bg-[#0b0814]/60"

const MODAL_CONTENT_CLASS = cn(
  "max-h-[75dvh] gap-0 overflow-y-auto rounded-[20px] border border-[#eae8ee] bg-white p-0 text-[#24212e] shadow-[0_22px_70px_#1d103536] [scrollbar-width:thin] sm:max-h-[75vh] sm:max-w-[500px] sm:p-0",
  "dark:border-[#3c384c] dark:bg-[#242132] dark:text-[#f1edf9] dark:shadow-[0_22px_70px_rgba(0,0,0,0.45)]",
)

const STATUS_OPTIONS: ReadonlyArray<{
  value: AuroraTaskStatus
  label: string
  icon: LucideIcon
}> = [
  { value: "todo", label: "A fazer", icon: CircleDashed },
  { value: "doing", label: "Em andamento", icon: CircleDot },
  { value: "waiting", label: "Aguardando", icon: Clock3 },
  { value: "done", label: "Concluído", icon: CircleCheck },
]

function statusOption(status: AuroraTaskStatus) {
  return (
    STATUS_OPTIONS.find((option) => option.value === status) ??
    STATUS_OPTIONS[0]
  )
}

function formatShortDate(value: string | null | undefined): string {
  if (!value) return ""
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value.trim())
  const date = dateOnly ? new Date(`${value.trim()}T12:00:00`) : new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short" })
    .format(date)
    .replace(" de ", " ")
    .replace(".", "")
}

function formatDueLabel(task: AuroraTask): string {
  const dateLabel = formatShortDate(task.dueDate)
  const timeLabel = task.dueTime?.trim() ?? ""
  if (!dateLabel && !timeLabel) return "Sem prazo"
  if (!dateLabel) return timeLabel
  return `${dateLabel} · ${timeLabel || "Sem horário"}`
}

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return "?"
  return `${parts[0]?.[0] ?? ""}${
    parts.length > 1 ? parts[parts.length - 1]?.[0] ?? "" : ""
  }`.toUpperCase()
}

interface ResolvedAssignee {
  avatarUrl?: string
  name: string
  initials: string
  color: string | null
}

function resolveAssignee(
  task: AuroraTask,
  people: AuroraPerson[]
): ResolvedAssignee | null {
  const byId = task.assigneeId
    ? people.find((person) => person.id === task.assigneeId)
    : undefined
  if (byId) {
    return {
      name: byId.name,
      initials: byId.initials || initialsFromName(byId.name),
      color: byId.color || null,
      avatarUrl: byId.avatarUrl,
    }
  }
  const assigneeName = task.assigneeName?.trim()
  if (assigneeName) {
    const normalized = assigneeName.toLowerCase()
    const byName = people.find(
      (person) => person.name.trim().toLowerCase() === normalized
    )
    if (byName) {
      return {
        name: byName.name,
        initials: byName.initials || initialsFromName(byName.name),
        color: byName.color || null,
      }
    }
    return {
      name: assigneeName,
      initials: initialsFromName(assigneeName),
      color: null,
    }
  }
  return null
}

function AuroraTaskDetailContent({
  task,
  people,
  areaLabel,
  areaIcon: AreaIcon,
  areaColor,
  links,
  onToggleComplete,
  onChangeStatus,
  onToggleStep,
  onAddStep,
  onEdit,
  onFocus,
  onOpenChange,
}: Omit<AuroraTaskDetailDialogProps, "open" | "task"> & {
  task: AuroraTask
}) {
  const statusMenuId = useId()
  const stepInputId = useId()
  const statusWrapRef = useRef<HTMLDivElement>(null)
  const statusTriggerRef = useRef<HTMLButtonElement>(null)
  const statusItemRefs = useRef<Array<HTMLButtonElement | null>>([])
  const [statusOpen, setStatusOpen] = useState(false)
  const [addStepOpen, setAddStepOpen] = useState(false)
  const [stepText, setStepText] = useState("")
  const stepTextareaRef = useRef<HTMLTextAreaElement>(null)

  const currentStatus = statusOption(task.status)
  const CurrentStatusIcon = currentStatus.icon

  const assignee = resolveAssignee(task, people)
  const dueLabel = formatDueLabel(task)
  const note = task.description?.trim() ? task.description : ""

  const steps = task.steps ?? []
  const checkedIndexes = Array.from(
    new Set(
      (task.checked ?? []).filter(
        (index) => Number.isInteger(index) && index >= 0 && index < steps.length
      )
    )
  )
  const checkedSet = new Set(checkedIndexes)
  const progress =
    steps.length > 0 ? (checkedIndexes.length / steps.length) * 100 : 0

  const hasLinks = Boolean(links && links.length > 0)
  const areaIconColor =
    areaColor ||
    "color-mix(in srgb, var(--aurora-purple, #7753d9) 85%, var(--aurora-ink, #24212e))"

  useEffect(() => {
    if (!statusOpen) return
    const selectedIndex = Math.max(
      0,
      STATUS_OPTIONS.findIndex((option) => option.value === task.status)
    )
    statusItemRefs.current[selectedIndex]?.focus()

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node | null
      if (target && statusWrapRef.current?.contains(target)) return
      setStatusOpen(false)
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return
      event.preventDefault()
      event.stopPropagation()
      setStatusOpen(false)
      statusTriggerRef.current?.focus()
    }

    document.addEventListener("pointerdown", handlePointerDown, true)
    document.addEventListener("keydown", handleKeyDown, true)
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true)
      document.removeEventListener("keydown", handleKeyDown, true)
    }
  }, [statusOpen, task.status])

  function handleStatusTriggerKeyDown(
    event: ReactKeyboardEvent<HTMLButtonElement>
  ) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault()
      setStatusOpen(true)
    }
  }

  function handleStatusMenuKeyDown(
    event: ReactKeyboardEvent<HTMLDivElement>
  ) {
    if (event.key === "Tab") {
      setStatusOpen(false)
      return
    }
    if (
      event.key !== "ArrowDown" &&
      event.key !== "ArrowUp" &&
      event.key !== "Home" &&
      event.key !== "End"
    ) {
      return
    }
    event.preventDefault()
    const items = statusItemRefs.current.filter(
      (item): item is HTMLButtonElement => Boolean(item)
    )
    if (!items.length) return
    const activeIndex = items.indexOf(
      document.activeElement as HTMLButtonElement
    )
    let nextIndex = 0
    if (event.key === "ArrowDown") {
      nextIndex = activeIndex < 0 ? 0 : (activeIndex + 1) % items.length
    } else if (event.key === "ArrowUp") {
      nextIndex = activeIndex <= 0 ? items.length - 1 : activeIndex - 1
    } else if (event.key === "Home") {
      nextIndex = 0
    } else {
      nextIndex = items.length - 1
    }
    items[nextIndex]?.focus()
  }

  function selectStatus(status: AuroraTaskStatus) {
    setStatusOpen(false)
    onChangeStatus(status)
    statusTriggerRef.current?.focus()
  }

  function openAddStep() {
    setStepText("")
    setAddStepOpen(true)
  }

  function handleAddStepOpenChange(next: boolean) {
    setAddStepOpen(next)
    if (!next) setStepText("")
  }

  function handleAddStepSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = stepText.trim()
    if (!text) return
    onAddStep(text)
    setStepText("")
    setAddStepOpen(false)
  }

  return (
    <>
      <div className={styles.panel}>
        <div className={styles.header}>
          <DialogTitle className={styles.title}>Tarefa</DialogTitle>
          <DialogDescription className="sr-only">
            Detalhes da tarefa
          </DialogDescription>
          <button
            type="button"
            className={styles.close}
            onClick={() => onOpenChange(false)}
            aria-label="Fechar"
            title="Fechar"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.metaRow}>
          <span className={styles.areaLabel}>
            <AreaIcon
              size={15}
              aria-hidden="true"
              style={{ color: areaIconColor }}
            />
            <span className={styles.areaLabelText}>{areaLabel}</span>
          </span>

          <div className={styles.statusWrap} ref={statusWrapRef}>
            <button
              ref={statusTriggerRef}
              type="button"
              className={cn(styles.plain, styles.statusTrigger)}
              onClick={() => setStatusOpen((previous) => !previous)}
              onKeyDown={handleStatusTriggerKeyDown}
              aria-haspopup="menu"
              aria-expanded={statusOpen}
              aria-controls={statusOpen ? statusMenuId : undefined}
            >
              <CurrentStatusIcon size={14} aria-hidden="true" />
              <span>{currentStatus.label}</span>
              <ChevronDown
                size={13}
                aria-hidden="true"
                className={styles.statusChevron}
              />
            </button>

            {statusOpen ? (
              <div
                id={statusMenuId}
                role="menu"
                aria-label="Etapa da tarefa"
                className={styles.statusMenu}
                onKeyDown={handleStatusMenuKeyDown}
              >
                {STATUS_OPTIONS.map((option, index) => {
                  const OptionIcon = option.icon
                  const checked = option.value === task.status
                  return (
                    <button
                      key={option.value}
                      ref={(node) => {
                        statusItemRefs.current[index] = node
                      }}
                      type="button"
                      role="menuitemradio"
                      aria-checked={checked}
                      tabIndex={-1}
                      className={styles.statusOption}
                      onClick={() => selectStatus(option.value)}
                    >
                      <OptionIcon
                        size={14}
                        aria-hidden="true"
                        className={styles.statusOptionIcon}
                      />
                      <span>{option.label}</span>
                      {checked ? (
                        <Check
                          size={13}
                          aria-hidden="true"
                          className={styles.statusOptionCheck}
                        />
                      ) : null}
                    </button>
                  )
                })}
              </div>
            ) : null}
          </div>
        </div>

        <h3 className={styles.taskTitle}>{task.title}</h3>

        <div className={styles.infoRow}>
          <span className={styles.assignee}>
            {assignee ? (
              <span
                className={cn(
                  styles.avatar,
                  !assignee.color && styles.avatarEmpty
                )}
                style={
                  assignee.color
                    ? { backgroundColor: assignee.color }
                    : undefined
                }
                aria-hidden="true"
              >
                <PersonPhoto src={assignee?.avatarUrl}>{assignee.initials}</PersonPhoto>
              </span>
            ) : (
              <span
                className={cn(styles.avatar, styles.avatarEmpty)}
                aria-hidden="true"
              >
                <UserRound size={13} aria-hidden="true" />
              </span>
            )}
            <span className={styles.assigneeName}>
              {assignee?.name ?? "Sem responsável"}
            </span>
          </span>
          <button
            type="button"
            className={styles.editJob}
            onClick={onEdit}
            title="Editar tarefa"
            aria-label="Editar tarefa"
          >
            <CalendarDays size={15} aria-hidden="true" />
            <span>{dueLabel}</span>
            <Pencil size={13} aria-hidden="true" />
          </button>
        </div>

        {note ? <p className={styles.note}>{note}</p> : null}

        {steps.length > 0 ? (
          <>
            <div className={styles.jobMeta}>
              <b>Etapas</b>
              <span className={styles.push} />
              <span>
                {checkedIndexes.length} de {steps.length}
              </span>
            </div>
            <span
              className={styles.progressBar}
              role="progressbar"
              aria-label="Progresso das etapas"
              aria-valuemin={0}
              aria-valuemax={steps.length}
              aria-valuenow={checkedIndexes.length}
            >
              <i
                className={styles.progressFill}
                style={{ width: `${progress}%` }}
              />
            </span>
            <div className={styles.steps}>
              {steps.map((step, index) => {
                const done = checkedSet.has(index)
                return (
                  <button
                    key={index}
                    type="button"
                    className={cn(styles.step, done && styles.stepDone)}
                    aria-pressed={done}
                    onClick={() => onToggleStep(index)}
                  >
                    <span className={styles.check} aria-hidden="true">
                      {done ? <Check size={13} aria-hidden="true" /> : null}
                    </span>
                    <span className={styles.stepText}>{step}</span>
                  </button>
                )
              })}
            </div>
          </>
        ) : null}

        <button
          type="button"
          className={styles.addStep}
          onClick={openAddStep}
        >
          <Plus size={14} aria-hidden="true" />
          Adicionar etapa
        </button>

        {hasLinks ? (
          <div className={styles.jobLinks}>
            {links!.map((link) => {
              const LinkIcon = link.icon
              const content = (
                <>
                  {LinkIcon ? <LinkIcon size={15} aria-hidden="true" /> : null}
                  <span>{link.label}</span>
                  <ChevronRight size={15} aria-hidden="true" />
                </>
              )
              if (link.href) {
                return (
                  <Link
                    key={link.key}
                    href={link.href}
                    className={styles.jobDest}
                    title={link.title}
                    onClick={link.onClick}
                  >
                    {content}
                  </Link>
                )
              }
              if (link.onClick) {
                return (
                  <button
                    key={link.key}
                    type="button"
                    className={styles.jobDest}
                    title={link.title}
                    onClick={link.onClick}
                  >
                    {content}
                  </button>
                )
              }
              return (
                <span
                  key={link.key}
                  className={cn(styles.jobDest, styles.jobDestStatic)}
                  title={link.title}
                >
                  {content}
                </span>
              )
            })}
          </div>
        ) : null}

        <div className={styles.dialogActions}>
          <button
            type="button"
            className={styles.plain}
            onClick={onToggleComplete}
          >
            <CircleCheck size={16} aria-hidden="true" />
            {task.status === "done" ? "Reabrir" : "Concluir"}
          </button>
          <button type="button" className={styles.plain} onClick={onEdit}>
            <Pencil size={14} aria-hidden="true" />
            Editar
          </button>
          <span className={styles.push} />
          {task.status !== "done" ? (
            <button type="button" className={styles.primary} onClick={onFocus}>
              <Play size={13} aria-hidden="true" fill="currentColor" />
              Foco
            </button>
          ) : null}
        </div>
      </div>

      <Dialog open={addStepOpen} onOpenChange={handleAddStepOpenChange}>
        <DialogContent
          showCloseButton={false}
          overlayClassName={MODAL_OVERLAY_CLASS}
          className={MODAL_CONTENT_CLASS}
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            stepTextareaRef.current?.focus()
          }}
        >
          <div className={styles.panel}>
            <div className={styles.header}>
              <DialogTitle className={styles.title}>
                Adicionar etapa
              </DialogTitle>
              <DialogDescription className="sr-only">
                Descreva a nova etapa da tarefa.
              </DialogDescription>
              <button
                type="button"
                className={styles.close}
                onClick={() => handleAddStepOpenChange(false)}
                aria-label="Fechar"
                title="Fechar"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <form className={styles.orgForm} onSubmit={handleAddStepSubmit}>
              <div className={styles.fieldGroup}>
                <label htmlFor={stepInputId} className={styles.label}>
                  Etapa da tarefa
                </label>
                <textarea
                  ref={stepTextareaRef}
                  id={stepInputId}
                  className={styles.stepTextarea}
                  value={stepText}
                  onChange={(event) => setStepText(event.target.value)}
                  placeholder="O que precisa ser feito?"
                  rows={3}
                  required
                  autoFocus
                />
              </div>

              <div className={styles.dialogActions}>
                <button
                  type="button"
                  className={styles.plain}
                  onClick={() => handleAddStepOpenChange(false)}
                >
                  Cancelar
                </button>
                <span className={styles.push} />
                <button type="submit" className={styles.primary}>
                  Adicionar
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>
            </form>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

export function AuroraTaskDetailDialog({
  open,
  onOpenChange,
  task,
  ...rest
}: AuroraTaskDetailDialogProps) {
  if (!task) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        overlayClassName={MODAL_OVERLAY_CLASS}
        className={MODAL_CONTENT_CLASS}
      >
        <AuroraTaskDetailContent
          key={task.id}
          task={task}
          onOpenChange={onOpenChange}
          {...rest}
        />
      </DialogContent>
    </Dialog>
  )
}
