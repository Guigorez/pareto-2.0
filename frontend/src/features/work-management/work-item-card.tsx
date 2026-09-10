"use client"

/* eslint-disable react-hooks/refs -- dnd-kit exposes reactive drag state and callback refs through hooks. */

import { memo } from "react"
import { useSortable } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { BriefcaseBusiness, CalendarDays, CheckCircle2, CircleAlert, Clock, FileCheck, LockKeyhole } from "lucide-react"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { cn } from "@/lib/utils"

import type { TaskResponsibility, WorkItem, WorkTag } from "./types"
import { boardStatus, formatDueDate, isOverdue, PRIORITY_META, responsibilityName, SCOPE_META } from "./work-config"
import { WorkTags } from "./work-tags"

interface WorkItemCardProps {
  item: WorkItem
  onOpen?: (item: WorkItem) => void
  isOverlay?: boolean
  tagDefinitions?: WorkTag[]
  responsibilityDefinitions?: TaskResponsibility[]
  canMove?: boolean
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase()
}

/**
 * Pure visual representation of a work item card.
 * Used both directly inside columns and as a floating DragOverlay element.
 */
export const WorkItemCardView = memo(function WorkItemCardView({
  item,
  isOverlay = false,
  tagDefinitions = [],
  responsibilityDefinitions = [],
  canMove = true,
}: {
  item: WorkItem
  isOverlay?: boolean
  tagDefinitions?: WorkTag[]
  responsibilityDefinitions?: TaskResponsibility[]
  canMove?: boolean
}) {
  const completedSubtasks = item.subtasks.filter((subtask) => subtask.completed).length
  const overdue = isOverdue(item)
  const priority = PRIORITY_META[item.priority]
  const scope = SCOPE_META[item.visibility_scope]
  const responsibility = responsibilityName(item, responsibilityDefinitions)

  return (
    <div
      className={cn(
        "relative select-none rounded-lg border bg-card p-3 transition-all duration-150",
        isOverlay
          ? "cursor-grabbing border-primary/40 shadow-2xl bg-card ring-2 ring-primary/20 rotate-[1.5deg] scale-[1.02]"
          : canMove
            ? "border-border shadow-2xs hover:border-primary/40 hover:shadow-sm cursor-grab active:cursor-grabbing"
            : "border-border shadow-2xs",
        item.status === "blocked" && "border-rose-300/80 bg-rose-50/40 dark:border-rose-900/80 dark:bg-rose-950/20",
      )}
    >
      {/* ── 1. Top: Título & Bloqueio & Descrição ── */}
      <div className="space-y-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <span className="line-clamp-2 text-xs font-semibold leading-snug text-foreground transition-colors group-hover:text-primary">
            {item.title}
          </span>
          {item.status === "blocked" ? (
            <span className="inline-flex items-center gap-1 shrink-0 rounded-md border border-rose-300 bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
              <CircleAlert className="size-3" /> Bloqueada
            </span>
          ) : item.status === "waiting_third_party" ? (
            <span className="inline-flex items-center gap-1 shrink-0 rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
              <Clock className="size-3" /> {item.waiting_third_party_entity || "Terceiro"}
            </span>
          ) : null}
        </div>
        {item.description ? (
          <p className="line-clamp-2 text-[11px] text-muted-foreground leading-relaxed">
            {item.description.replace(/<[^>]*>?/gm, "").trim()}
          </p>
        ) : null}
        {item.project ? (
          <p className="truncate text-[10px] text-muted-foreground/80 font-medium">
            {item.project}
          </p>
        ) : null}
        {responsibility ? (
          <p className="flex min-w-0 items-center gap-1 truncate text-[10px] font-medium text-primary/75" title={responsibility}>
            <BriefcaseBusiness className="size-3 shrink-0" />
            <span className="truncate">{responsibility}</span>
          </p>
        ) : null}
        <WorkTags tags={item.tags} definitions={tagDefinitions} className="pt-1" />
      </div>

      {/* ── 2. Divisória Elegante ── */}
      <div className="my-2.5 border-t border-border" />

      {/* ── 3. Rodapé: Prioridade & Data & Metadados ── */}
      <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {/* Prioridade */}
          <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2 py-0.5 text-[10px] font-medium text-foreground">
            <span className={cn("size-1.5 shrink-0 rounded-full", priority.dotClassName)} />
            <span>{priority.label}</span>
          </span>

          {/* Data */}
          <span className={cn("inline-flex items-center gap-1 font-mono", overdue && "font-semibold text-rose-600 dark:text-rose-400")}>
            <CalendarDays className="size-3" />
            <span>{overdue ? "Atrasada" : formatDueDate(item.due_date)}</span>
          </span>

          {/* Privado */}
          {item.visibility_scope === "personal" ? (
            <span className="inline-flex items-center gap-1" title={scope.label}>
              <LockKeyhole className="size-3" />
              <span>Privado</span>
            </span>
          ) : null}

          {/* Evidência / Protocolo */}
          {item.evidence_protocol ? (
            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-mono" title={`Protocolo: ${item.evidence_protocol}`}>
              <FileCheck className="size-3" /> {item.evidence_protocol}
            </span>
          ) : null}

          {/* Subtarefas */}
          {item.subtasks.length > 0 ? (
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="size-3 text-emerald-600 dark:text-emerald-400" /> {completedSubtasks}/{item.subtasks.length}
            </span>
          ) : null}
        </div>

        {/* Assignees */}
        {item.assignees.length > 0 ? (
          <div className="flex -space-x-1.5 shrink-0">
            {item.assignees.slice(0, 3).map((assignee) => (
              <Avatar key={assignee.id} className="size-5 border border-card shadow-2xs">
                <AvatarImage src={assignee.avatar} alt={assignee.name} />
                <AvatarFallback className="text-[8px] font-semibold">{getInitials(assignee.name)}</AvatarFallback>
              </Avatar>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
})

export const WorkItemCard = memo(function WorkItemCard({ item, onOpen, tagDefinitions = [], responsibilityDefinitions = [], canMove = true }: WorkItemCardProps) {
  const sortable = useSortable({
    id: item.id,
    data: { type: "work-item", status: boardStatus(item.status) },
    disabled: !canMove,
  })

  return (
    <article
      ref={sortable.setNodeRef}
      style={{
        transform: CSS.Translate.toString(sortable.transform),
        transition: sortable.transition,
      }}
      onClick={() => onOpen?.(item)}
      className={cn(
        "group outline-none",
        sortable.isDragging && "opacity-30 border-dashed border-primary/50 bg-primary/5 shadow-none rounded-lg",
      )}
      {...sortable.attributes}
      {...sortable.listeners}
    >
      <WorkItemCardView item={item} tagDefinitions={tagDefinitions} responsibilityDefinitions={responsibilityDefinitions} canMove={canMove} />
    </article>
  )
})
