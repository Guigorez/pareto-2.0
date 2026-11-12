"use client"

/* eslint-disable react-hooks/refs -- dnd-kit exposes reactive drag state and callback refs through hooks. */

import { useState, useMemo } from "react"
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core"
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import {
  Maximize2,
  Minimize2,
  Plus,
} from "lucide-react"

import { BareButton, Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"

import {
  ASSISTENCIA_COLUMNS,
  type AssistenciaColumn,
} from "./assistencia-config"
import { TicketCard, TicketCardView } from "./ticket-card"
import type {
  AssistenciaTag,
  AssistenciaTicket,
  AssistenciaTicketStatus,
} from "./types"

interface KanbanBoardProps {
  tickets: AssistenciaTicket[]
  tags?: AssistenciaTag[]
  onCreateTicket: (status: AssistenciaTicketStatus) => void
  onOpenTicket: (ticket: AssistenciaTicket) => void
  onMoveTicket: (ticketId: number, status: AssistenciaTicketStatus) => void
  onDeleteTicket?: (ticketId: number) => void
}

interface KanbanColumnProps {
  column: AssistenciaColumn
  tickets: AssistenciaTicket[]
  tags?: AssistenciaTag[]
  onCreateTicket: (status: AssistenciaTicketStatus) => void
  onOpenTicket: (ticket: AssistenciaTicket) => void
  onMoveTicket: (ticketId: number, status: AssistenciaTicketStatus) => void
  onDeleteTicket?: (ticketId: number) => void
  isCollapsed?: boolean
  onToggleCollapse: () => void
}

function KanbanColumn({
  column,
  tickets,
  tags = [],
  onCreateTicket,
  onOpenTicket,
  onMoveTicket,
  onDeleteTicket,
  isCollapsed = false,
  onToggleCollapse,
}: KanbanColumnProps) {
  const { setNodeRef, isOver } = useSortable({
    id: column.id,
    data: {
      type: "column",
      status: column.id,
    },
  })

  const ticketIds = useMemo(() => tickets.map((t) => t.id), [tickets])
  const Icon = column.icon

  if (isCollapsed) {
    return (
      <section
        ref={setNodeRef}
        onClick={onToggleCollapse}
        data-collapsed="true"
        className={cn(
          "flex w-[56px] min-w-[56px] shrink-0 grow-0 basis-[56px] cursor-pointer flex-col rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] p-2 transition-all hover:bg-zinc-100/70 dark:hover:bg-zinc-900/60 min-h-[580px]",
          isOver && "border-primary/50 bg-primary/[0.05] ring-1 ring-primary/20",
        )}
        title={`Clique para expandir a coluna "${column.label}"`}
      >
        <div className="[writing-mode:vertical-rl] rotate-180 flex flex-1 items-center gap-3 py-3 w-full mx-auto select-none">
          <span className={cn("size-2 rounded-full shrink-0", column.dotClassName)} />

          <h2 className="text-xs font-semibold text-foreground whitespace-nowrap">
            {column.label}
          </h2>

          <Badge variant="secondary" size="xs" className="font-mono tabular-nums">
            {tickets.length}
          </Badge>

          <Button
            variant="ghost"
            size="icon"
            className="size-7 mt-auto text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
            onClick={(e) => {
              e.stopPropagation()
              onToggleCollapse()
            }}
            title="Expandir coluna"
          >
            <Maximize2 className="size-3.5" />
          </Button>
        </div>
      </section>
    )
  }

  return (
    <section
      ref={setNodeRef}
      className={cn(
        "flex w-[310px] min-w-[310px] shrink-0 flex-col rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] p-2.5 transition-colors min-h-[580px]",
        isOver && "border-primary/50 bg-primary/[0.05] ring-1 ring-primary/20",
      )}
    >
      {/* ── Top Header da Coluna ── */}
      <div className="mb-2.5 flex h-8 items-center justify-between px-1">
        <div className="flex items-center gap-2 min-w-0">
          <span className={cn("size-2 rounded-full shrink-0", column.dotClassName)} />
          <h2 className="text-xs font-semibold text-foreground truncate" title={column.tooltip}>
            {column.label}
          </h2>
          <Badge variant="secondary" size="xs" className="font-mono tabular-nums">
            {tickets.length}
          </Badge>
        </div>

        <div className="flex items-center gap-0.5">
          <Button
            variant="ghost"
            size="icon"
            className="size-6 text-muted-foreground hover:text-foreground cursor-pointer"
            onClick={() => onCreateTicket(column.id)}
            title={`Adicionar atendimento em ${column.label}`}
          >
            <Plus className="size-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-6 text-muted-foreground hover:text-foreground cursor-pointer"
            onClick={onToggleCollapse}
            title={`Recolher coluna ${column.label}`}
          >
            <Minimize2 className="size-3.5" />
          </Button>
        </div>
      </div>

      {/* ── Lista Ordenável de Cards ── */}
      <SortableContext items={ticketIds} strategy={verticalListSortingStrategy}>
        <div className="flex-1 space-y-2 overflow-y-auto pr-0.5 min-h-[120px]">
          {tickets.length > 0 ? (
            <>
              {tickets.map((ticket) => (
                <TicketCard
                  key={ticket.id}
                  ticket={ticket}
                  tags={tags}
                  onOpen={onOpenTicket}
                  onMove={onMoveTicket}
                  onDelete={onDeleteTicket}
                />
              ))}
              <BareButton
                type="button"
                onClick={() => onCreateTicket(column.id)}
                className="flex h-9 w-full items-center justify-center rounded-lg border border-dashed border-zinc-200/80 dark:border-zinc-800/80 bg-white/70 dark:bg-[#131316]/70 px-4 text-center text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:bg-white dark:hover:bg-[#131316] hover:text-foreground cursor-pointer"
              >
                <Plus className="mr-1.5 size-3.5" /> Novo atendimento
              </BareButton>
            </>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-zinc-200/80 dark:border-zinc-800/80 bg-white/70 dark:bg-[#131316]/70 p-6 text-center my-auto min-h-[220px]">
              <div className="rounded-full bg-muted/60 p-2.5 text-muted-foreground/60 mb-2">
                <Icon className="size-5" />
              </div>
              <p className="text-xs font-medium text-foreground">{column.emptyTitle}</p>
              <p className="mt-1 text-[11px] text-muted-foreground max-w-[200px] leading-relaxed">
                {column.emptyDescription}
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-3.5 h-7 text-[11px] gap-1 cursor-pointer border-border"
                onClick={() => onCreateTicket(column.id)}
              >
                <Plus className="size-3" />
                <span>Novo atendimento</span>
              </Button>
            </div>
          )}
        </div>
      </SortableContext>
    </section>
  )
}

export function KanbanBoard({
  tickets,
  tags = [],
  onCreateTicket,
  onOpenTicket,
  onMoveTicket,
  onDeleteTicket,
}: KanbanBoardProps) {
  const [collapsedColumns, setCollapsedColumns] = useState<Set<AssistenciaTicketStatus>>(new Set())
  const [activeTicket, setActiveTicket] = useState<AssistenciaTicket | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8, // Exige arrastar 8px antes de ativar para não conflitar com cliques
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  )

  const toggleCollapse = (columnId: AssistenciaTicketStatus) => {
    setCollapsedColumns((prev) => {
      const next = new Set(prev)
      if (next.has(columnId)) {
        next.delete(columnId)
      } else {
        next.add(columnId)
      }
      return next
    })
  }

  const handleDragStart = (event: DragStartEvent) => {
    const activeData = event.active.data.current
    if (activeData?.type === "ticket" && activeData.ticket) {
      setActiveTicket(activeData.ticket as AssistenciaTicket)
    }
  }

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    setActiveTicket(null)

    if (!over) return

    const activeId = Number(active.id)
    const activeTicketItem = tickets.find((t) => t.id === activeId)
    if (!activeTicketItem) return

    const overData = over.data.current

    let destinationStatus: AssistenciaTicketStatus | null = null

    if (overData?.type === "column") {
      destinationStatus = overData.status as AssistenciaTicketStatus
    } else if (overData?.type === "ticket" && overData.ticket) {
      destinationStatus = (overData.ticket as AssistenciaTicket).status
    }

    if (destinationStatus && activeTicketItem.status !== destinationStatus) {
      onMoveTicket(activeId, destinationStatus)
    }
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="flex gap-3 overflow-x-auto pb-4 pt-1 scrollbar-thin">
        {ASSISTENCIA_COLUMNS.map((column) => {
          const colTickets = tickets.filter((t) => t.status === column.id)
          const isCollapsed = collapsedColumns.has(column.id)

          return (
            <KanbanColumn
              key={column.id}
              column={column}
              tickets={colTickets}
              tags={tags}
              onCreateTicket={onCreateTicket}
              onOpenTicket={onOpenTicket}
              onMoveTicket={onMoveTicket}
              onDeleteTicket={onDeleteTicket}
              isCollapsed={isCollapsed}
              onToggleCollapse={() => toggleCollapse(column.id)}
            />
          )
        })}
      </div>

      {/* ── Overlay flutuante durante o arrasto ── */}
      <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }}>
        {activeTicket ? (
          <div className="w-[300px]">
            <TicketCardView ticket={activeTicket} tags={tags} isOverlay />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}
