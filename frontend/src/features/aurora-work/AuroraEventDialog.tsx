"use client"

import { PersonPhoto } from "./PersonPhoto"
import { useEffect, useId, useRef, useState, type FormEvent } from "react"
import {
  ArrowRight,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Clock3,
  Info,
  Pencil,
  Trash2,
  X,
} from "lucide-react"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

import styles from "./AuroraEventDialog.module.css"
import type { AuroraCalendarEvent, AuroraPerson } from "./types"

export interface AuroraEventFormValues {
  title: string
  date: string
  startTime: string
  durationMinutes: number
  participantIds: string[]
}

export interface AuroraEventInitialValues {
  title?: string
  date?: string
  startTime?: string
  durationMinutes?: number
  participantIds?: string[]
}

export interface AuroraEventDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode?: "create" | "edit"
  people: AuroraPerson[]
  defaultDate?: string
  defaultStartTime?: string
  defaultDurationMinutes?: number
  defaultParticipantIds?: string[]
  initialValues?: AuroraEventInitialValues
  onSubmit: (values: AuroraEventFormValues) => void
}

export interface AuroraEventDetailDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  event: AuroraCalendarEvent | null
  people: AuroraPerson[]
  onEdit: () => void
  onDelete: () => void
}

const MODAL_OVERLAY_CLASS = cn(
  "bg-[#160f2b]/[0.34] backdrop-blur-[3px] dark:bg-[#0b0814]/60",
  styles.overlay,
)

const MODAL_CONTENT_CLASS = cn(
  styles.dialog,
  "max-h-[75dvh] gap-0 overflow-y-auto rounded-[20px] border border-[#eae8ee] bg-white p-0 text-[#24212e] shadow-[0_22px_70px_#1d103536] [scrollbar-width:thin] sm:max-h-[75vh] sm:max-w-[500px] sm:p-0",
  "dark:border-[#3c384c] dark:bg-[#242132] dark:text-[#f1edf9] dark:shadow-[0_22px_70px_rgba(0,0,0,0.45)]",
)

const DURATION_OPTIONS = [15, 25, 30, 45, 60, 90] as const

function normalizeDuration(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return 30
  }
  return Math.round(value)
}

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return "?"
  return `${parts[0]?.[0] ?? ""}${
    parts.length > 1 ? parts[parts.length - 1]?.[0] ?? "" : ""
  }`.toUpperCase()
}

function personName(person: AuroraPerson): string {
  return person.name?.trim() || person.shortName?.trim() || ""
}

function personInitials(person: AuroraPerson): string {
  return person.initials?.trim() || initialsFromName(personName(person))
}

function parseEventDate(value: string): Date | null {
  const trimmed = value?.trim()
  if (!trimmed) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [year, month, day] = trimmed.split("-").map(Number)
    const date = new Date(year, month - 1, day, 12, 0, 0, 0)
    return Number.isNaN(date.getTime()) ? null : date
  }
  const date = new Date(trimmed)
  return Number.isNaN(date.getTime()) ? null : date
}

function formatEventDate(date: Date): string {
  const dayAndMonth = new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "short",
  })
    .format(date)
    .replace(" de ", " ")
    .replace(".", "")
  return `${dayAndMonth} ${date.getFullYear()}`
}

function formatClock(date: Date): string {
  const hours = String(date.getHours()).padStart(2, "0")
  const minutes = String(date.getMinutes()).padStart(2, "0")
  return `${hours}:${minutes}`
}

function AuroraEventForm({
  people,
  defaultDate,
  defaultStartTime,
  defaultDurationMinutes,
  defaultParticipantIds,
  initialValues,
  onClose,
  onSubmit,
}: {
  people: AuroraPerson[]
  defaultDate?: string
  defaultStartTime?: string
  defaultDurationMinutes?: number
  defaultParticipantIds?: string[]
  initialValues?: AuroraEventInitialValues
  onClose: () => void
  onSubmit: (values: AuroraEventFormValues) => void
}) {
  const titleInputId = useId()
  const dateInputId = useId()
  const startInputId = useId()
  const durationInputId = useId()
  const titleRef = useRef<HTMLInputElement>(null)
  const dateRef = useRef<HTMLInputElement>(null)
  const startRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      titleRef.current?.focus()
    })
    return () => window.cancelAnimationFrame(frame)
  }, [])

  const [title, setTitle] = useState(() => initialValues?.title ?? "")
  const [date, setDate] = useState(
    () => initialValues?.date ?? defaultDate ?? "",
  )
  const [startTime, setStartTime] = useState(
    () => initialValues?.startTime ?? defaultStartTime ?? "",
  )
  const [durationMinutes, setDurationMinutes] = useState(() =>
    normalizeDuration(
      initialValues?.durationMinutes ?? defaultDurationMinutes ?? 30,
    ),
  )
  const [participantIds, setParticipantIds] = useState<string[]>(() => {
    const raw =
      initialValues?.participantIds ?? defaultParticipantIds ?? []
    const validIds = new Set(people.map((person) => person.id))
    return Array.from(new Set(raw.filter((id) => validIds.has(id))))
  })

  const durationOptions: number[] = (DURATION_OPTIONS as readonly number[]).includes(
    durationMinutes,
  )
    ? [...DURATION_OPTIONS]
    : [...DURATION_OPTIONS, durationMinutes].sort((a, b) => a - b)

  function toggleParticipant(id: string, checked: boolean) {
    setParticipantIds((current) => {
      if (checked) {
        if (current.includes(id)) return current
        return [...current, id]
      }
      return current.filter((item) => item !== id)
    })
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextTitle = title.trim()
    if (!nextTitle) {
      titleRef.current?.focus()
      return
    }
    if (!date) {
      dateRef.current?.focus()
      return
    }
    if (!startTime) {
      startRef.current?.focus()
      return
    }
    const selected = new Set(participantIds)
    const nextParticipants = people
      .filter((person) => selected.has(person.id))
      .map((person) => person.id)
    onSubmit({
      title: nextTitle,
      date,
      startTime,
      durationMinutes: Number(durationMinutes),
      participantIds: nextParticipants,
    })
  }

  return (
    <form className={styles.orgForm} onSubmit={handleSubmit}>
      <div className={styles.fieldGroup}>
        <label htmlFor={titleInputId} className={styles.label}>
          Compromisso
        </label>
        <input
          ref={titleRef}
          id={titleInputId}
          type="text"
          className={styles.field}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Dê um nome ao compromisso"
          required
          maxLength={42}
          autoComplete="off"
          autoFocus
        />
      </div>

      <div className={styles.pair}>
        <div className={styles.fieldGroup}>
          <label htmlFor={dateInputId} className={styles.label}>
            Data
          </label>
          <span className={styles.control}>
            <input
              ref={dateRef}
              id={dateInputId}
              type="date"
              className={cn(styles.field, styles.dateInput)}
              value={date}
              onChange={(event) => setDate(event.target.value)}
              required
            />
            <CalendarDays
              className={styles.icon}
              size={16}
              aria-hidden="true"
            />
          </span>
        </div>

        <div className={styles.fieldGroup}>
          <label htmlFor={startInputId} className={styles.label}>
            Início
          </label>
          <span className={styles.control}>
            <input
              ref={startRef}
              id={startInputId}
              type="time"
              className={cn(styles.field, styles.timeInput)}
              value={startTime}
              onChange={(event) => setStartTime(event.target.value)}
              required
            />
            <Clock3 className={styles.icon} size={16} aria-hidden="true" />
          </span>
        </div>
      </div>

      <div className={styles.fieldGroup}>
        <label htmlFor={durationInputId} className={styles.label}>
          Duração
        </label>
        <span className={styles.control}>
          <select
            id={durationInputId}
            className={cn(styles.field, styles.select)}
            value={String(durationMinutes)}
            onChange={(event) =>
              setDurationMinutes(Number(event.target.value))
            }
          >
            {durationOptions.map((minutes) => (
              <option key={minutes} value={String(minutes)}>
                {minutes} min
              </option>
            ))}
          </select>
          <ChevronDown className={styles.icon} size={16} aria-hidden="true" />
        </span>
      </div>

      {people.length > 0 ? (
        <>
          <div className={styles.orgSmall}>Participantes</div>
          <div className={styles.people}>
            {people.map((person) => {
              const checked = participantIds.includes(person.id)
              const name = personName(person)
              return (
                <label
                  key={person.id}
                  className={cn(styles.check, checked && styles.checkChecked)}
                >
                  <input
                    type="checkbox"
                    name="participants"
                    value={person.id}
                    className={styles.checkbox}
                    checked={checked}
                    onChange={(event) =>
                      toggleParticipant(person.id, event.target.checked)
                    }
                  />
                  <span
                    className={cn(
                      styles.avatar,
                      !person.color && styles.avatarEmpty,
                    )}
                    style={
                      person.color
                        ? { backgroundColor: person.color }
                        : undefined
                    }
                    aria-hidden="true"
                  >
                    <PersonPhoto src={person?.avatarUrl}>{personInitials(person)}</PersonPhoto>
                  </span>
                  <span className={styles.checkName}>{name}</span>
                </label>
              )
            })}
          </div>
        </>
      ) : null}

      <div className={styles.hubNote}>
        <Info size={15} aria-hidden="true" />
        <span>Visível na agenda da equipe. Nenhum convite será enviado.</span>
      </div>

      <div className={styles.dialogActions}>
        <button type="button" className={styles.plain} onClick={onClose}>
          Cancelar
        </button>
        <span className={styles.push} />
        <button type="submit" className={styles.primary}>
          Guardar na agenda
          <ArrowRight
            className={styles.arrowIcon}
            size={15}
            aria-hidden="true"
          />
        </button>
      </div>
    </form>
  )
}

export function AuroraEventDialog({
  open,
  onOpenChange,
  mode = "create",
  people,
  defaultDate,
  defaultStartTime,
  defaultDurationMinutes,
  defaultParticipantIds,
  initialValues,
  onSubmit,
}: AuroraEventDialogProps) {
  const isEdit = mode === "edit"
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        overlayClassName={MODAL_OVERLAY_CLASS}
        className={MODAL_CONTENT_CLASS}
      >
        <div className={styles.panel}>
          <div className={styles.header}>
            <DialogTitle className={styles.title}>
              {isEdit ? "Editar compromisso" : "Novo compromisso"}
            </DialogTitle>
            <DialogDescription className="sr-only">
              {isEdit
                ? "Edite os dados do compromisso."
                : "Defina nome, data, início, duração e participantes do novo compromisso."}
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

          <AuroraEventForm
            people={people}
            defaultDate={defaultDate}
            defaultStartTime={defaultStartTime}
            defaultDurationMinutes={defaultDurationMinutes}
            defaultParticipantIds={defaultParticipantIds}
            initialValues={initialValues}
            onClose={() => onOpenChange(false)}
            onSubmit={onSubmit}
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function AuroraEventDetailDialog({
  open,
  onOpenChange,
  event,
  people,
  onEdit,
  onDelete,
}: AuroraEventDetailDialogProps) {
  if (!event) return null

  const startDate = parseEventDate(event.startAt)
  const endDate = parseEventDate(event.endAt)
  const dateLabel = startDate ? formatEventDate(startDate) : event.startAt

  let timeLabel = "Dia inteiro"
  if (!event.allDay) {
    const clock = startDate ? formatClock(startDate) : ""
    let minutes = 0
    if (startDate && endDate) {
      const diff = Math.round(
        (endDate.getTime() - startDate.getTime()) / 60000,
      )
      if (Number.isFinite(diff)) minutes = Math.max(1, diff)
    }
    const parts = [clock, minutes > 0 ? `${minutes} min` : ""].filter(Boolean)
    if (parts.length > 0) timeLabel = parts.join(" · ")
  }

  const rawParticipantIds =
    event.participantIds ?? (event.ownerId ? [event.ownerId] : [])
  const participants = Array.from(new Set(rawParticipantIds))
    .map((id) => people.find((person) => person.id === id))
    .filter((person): person is AuroraPerson => Boolean(person))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        overlayClassName={MODAL_OVERLAY_CLASS}
        className={MODAL_CONTENT_CLASS}
      >
        <div className={styles.panel}>
          <div className={styles.header}>
            <DialogTitle className={styles.title}>Compromisso</DialogTitle>
            <DialogDescription className="sr-only">
              Detalhes do compromisso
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

          <h3 className={styles.eventTitle}>{event.title}</h3>

          <div className={styles.infoRow}>
            <span className={styles.infoGroup}>
              <CalendarDays size={16} aria-hidden="true" />
              <span>{dateLabel}</span>
            </span>
            <span className={styles.infoTime}>
              <Clock3 size={16} aria-hidden="true" />
              <span>{timeLabel}</span>
            </span>
          </div>

          {participants.length > 0 ? (
            <div className={styles.options}>
              {participants.map((person) => (
                <div key={person.id} className={styles.option}>
                  <span
                    className={cn(
                      styles.optionAvatar,
                      !person.color && styles.avatarEmpty,
                    )}
                    style={
                      person.color
                        ? { backgroundColor: person.color }
                        : undefined
                    }
                    aria-hidden="true"
                  >
                    <PersonPhoto src={person?.avatarUrl}>{personInitials(person)}</PersonPhoto>
                  </span>
                  <span className={styles.optionName}>
                    {personName(person)}
                  </span>
                  <span className={styles.push} />
                  <ChevronRight
                    className={styles.optionChevron}
                    size={15}
                    aria-hidden="true"
                  />
                </div>
              ))}
            </div>
          ) : null}

          <div className={styles.dialogActions}>
            <button type="button" className={styles.plain} onClick={onDelete}>
              <Trash2 size={14} aria-hidden="true" />
              Retirar da agenda
            </button>
            <span className={styles.push} />
            <button type="button" className={styles.primary} onClick={onEdit}>
              <Pencil size={15} aria-hidden="true" />
              Editar
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
