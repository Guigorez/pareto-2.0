"use client"

import { useId, useState, type FormEvent } from "react"
import { ArrowRight, CalendarDays, ChevronDown, Clock3, X } from "lucide-react"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

import styles from "./AuroraNewTaskDialog.module.css"
import type { AuroraPerson } from "./types"
import { auroraTodayKey } from "./use-aurora-work"

export type AuroraTaskAreaKey =
  | "work"
  | "sales"
  | "sop"
  | "ads"
  | "imports"
  | "ops"
  | "finance"
  | "admin"

/** Order mirrors the `Nova tarefa` dialog of the Aurora prototype. */
export const AURORA_TASK_AREA_ORDER: AuroraTaskAreaKey[] = [
  "work",
  "sales",
  "sop",
  "ads",
  "imports",
  "ops",
  "finance",
  "admin",
]

export const AURORA_TASK_AREA_LABELS: Record<AuroraTaskAreaKey, string> = {
  work: "Trabalho",
  sales: "Comercial",
  sop: "S&OP",
  ads: "Central de Ads",
  imports: "Importações",
  ops: "Operações",
  finance: "Financeiro",
  admin: "Administração",
}

export interface AuroraNewTaskDialogValues {
  title: string
  area: AuroraTaskAreaKey
  assigneeId: string
  date: string
  time: string
  description: string
}

export interface AuroraNewTaskInitialValues {
  title?: string
  area?: AuroraTaskAreaKey
  assigneeId?: string | null
  date?: string | null
  time?: string | null
  description?: string | null
}

export type AuroraNewTaskDialogMode = "create" | "edit"

export interface AuroraNewTaskDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  people: AuroraPerson[]
  defaultArea?: AuroraTaskAreaKey
  defaultAssigneeId?: string | null
  defaultDate?: string | null
  mode?: AuroraNewTaskDialogMode
  initialValues?: AuroraNewTaskInitialValues
  onBack?: () => void
  onSubmit: (values: AuroraNewTaskDialogValues) => void
}

function isAuroraTaskAreaKey(value: unknown): value is AuroraTaskAreaKey {
  return (
    typeof value === "string" &&
    (AURORA_TASK_AREA_ORDER as string[]).includes(value)
  )
}

function AuroraNewTaskForm({
  people,
  defaultArea,
  defaultAssigneeId,
  defaultDate,
  mode,
  initialValues,
  onClose,
  onSubmit,
}: {
  people: AuroraPerson[]
  defaultArea: AuroraTaskAreaKey
  defaultAssigneeId: string | null
  defaultDate: string | null
  mode: AuroraNewTaskDialogMode
  initialValues?: AuroraNewTaskInitialValues
  onClose: () => void
  onSubmit: (values: AuroraNewTaskDialogValues) => void
}) {
  const titleInputId = useId()
  const [title, setTitle] = useState(() => initialValues?.title ?? "")
  const [area, setArea] = useState<AuroraTaskAreaKey>(() =>
    initialValues?.area && isAuroraTaskAreaKey(initialValues.area)
      ? initialValues.area
      : defaultArea,
  )
  const [assigneeId, setAssigneeId] = useState(
    () => initialValues?.assigneeId ?? defaultAssigneeId ?? "",
  )
  const [date, setDate] = useState(
    () => initialValues?.date ?? defaultDate ?? auroraTodayKey(),
  )
  const [time, setTime] = useState(() => initialValues?.time ?? "")
  const [description, setDescription] = useState(
    () => initialValues?.description ?? "",
  )
  const isEdit = mode === "edit"
  const hasUnknownAssignee =
    assigneeId !== "" && !people.some((person) => person.id === assigneeId)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextTitle = title.trim()
    if (!nextTitle) return
    onSubmit({
      title: nextTitle,
      area,
      assigneeId,
      date,
      time,
      description: description.trim(),
    })
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <label htmlFor={titleInputId} className="sr-only">
        Título da tarefa
      </label>
      <input
        id={titleInputId}
        type="text"
        className={cn(styles.field, styles.titleInput)}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="O que precisa ser feito?"
        maxLength={160}
        required
        autoComplete="off"
        autoFocus
        aria-label="Título da tarefa"
      />

      <div className={styles.row}>
        <label className={styles.fieldGroup}>
          <span className={styles.label}>Área</span>
          <span className={styles.control}>
            <select
              className={cn(styles.field, styles.select)}
              value={area}
              onChange={(event) =>
                setArea(event.target.value as AuroraTaskAreaKey)
              }
              aria-label="Área da tarefa"
            >
              {AURORA_TASK_AREA_ORDER.map((key) => (
                <option key={key} value={key}>
                  {AURORA_TASK_AREA_LABELS[key]}
                </option>
              ))}
            </select>
            <ChevronDown className={styles.icon} size={16} aria-hidden="true" />
          </span>
        </label>

        <label className={styles.fieldGroup}>
          <span className={styles.label}>Responsável</span>
          <span className={styles.control}>
            <select
              className={cn(styles.field, styles.select)}
              value={assigneeId}
              onChange={(event) => setAssigneeId(event.target.value)}
              aria-label="Responsável pela tarefa"
            >
              <option value="">Sem responsável</option>
              {hasUnknownAssignee ? (
                <option value={assigneeId}>{assigneeId}</option>
              ) : null}
              {people.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
            <ChevronDown className={styles.icon} size={16} aria-hidden="true" />
          </span>
        </label>
      </div>

      <div className={styles.row}>
        <label className={styles.fieldGroup}>
          <span className={styles.label}>Data</span>
          <span className={styles.control}>
            <input
              type="date"
              className={cn(styles.field, styles.dateInput)}
              value={date}
              onChange={(event) => setDate(event.target.value)}
              required
              aria-label="Data da tarefa"
            />
            <CalendarDays className={styles.icon} size={16} aria-hidden="true" />
          </span>
        </label>

        <label className={styles.fieldGroup}>
          <span className={styles.label}>Horário</span>
          <span className={styles.control}>
            <input
              type="time"
              className={cn(styles.field, styles.timeInput)}
              value={time}
              onChange={(event) => setTime(event.target.value)}
              aria-label="Horário da tarefa"
            />
            <Clock3 className={styles.icon} size={16} aria-hidden="true" />
          </span>
        </label>
      </div>

      <label className={styles.fieldGroup}>
        <span className={styles.label}>Contexto · opcional</span>
        <textarea
          className={cn(styles.field, styles.textarea)}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Anotação para a equipe"
          rows={2}
          maxLength={1600}
          aria-label="Contexto da tarefa"
        />
      </label>

      <div className={styles.footer}>
        <button type="button" className={styles.cancel} onClick={onClose}>
          {isEdit ? "Voltar" : "Cancelar"}
        </button>
        <button type="submit" className={styles.submit}>
          {isEdit ? "Salvar" : "Adicionar"}
          <ArrowRight size={15} aria-hidden="true" />
        </button>
      </div>
    </form>
  )
}

export function AuroraNewTaskDialog({
  open,
  onOpenChange,
  people,
  defaultArea = "work",
  defaultAssigneeId = null,
  defaultDate = null,
  mode = "create",
  initialValues,
  onBack,
  onSubmit,
}: AuroraNewTaskDialogProps) {
  const isEdit = mode === "edit"
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        overlayClassName="bg-[#160f2b]/[0.34] backdrop-blur-[3px]"
        className={cn(
          styles.dialog,
          "max-h-[75dvh] gap-0 overflow-y-auto rounded-[20px] border border-[#eae8ee] bg-white p-0 text-[#24212e] shadow-[0_22px_70px_#1d103536] [scrollbar-width:thin] sm:max-h-[75vh] sm:max-w-[500px] sm:p-0",
          "dark:border-[#3c384c] dark:bg-[#242132] dark:text-[#f1edf9] dark:shadow-[0_22px_70px_rgba(0,0,0,0.45)]",
        )}
      >
        <div className={styles.panel}>
          <div className={styles.header}>
            <DialogTitle className={styles.title}>
              {isEdit ? "Editar tarefa" : "Nova tarefa"}
            </DialogTitle>
            <DialogDescription className="sr-only">
              {isEdit
                ? "Edite os dados da tarefa."
                : "Defina título, área, responsável, data, horário e contexto da nova tarefa."}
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

          <AuroraNewTaskForm
            people={people}
            defaultArea={defaultArea}
            defaultAssigneeId={defaultAssigneeId}
            defaultDate={defaultDate}
            mode={mode}
            initialValues={initialValues}
            onClose={() => {
              if (isEdit && onBack) {
                onBack()
                return
              }
              onOpenChange(false)
            }}
            onSubmit={onSubmit}
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}
