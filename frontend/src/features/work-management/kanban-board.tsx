"use client"

/* eslint-disable react-hooks/refs -- dnd-kit exposes reactive drag state and callback refs through hooks. */

import { useEffect, useMemo, useRef, useState } from "react"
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
  arrayMove,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { GripVertical, Maximize2, Minimize2, Plus } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

import type { TaskResponsibility, WorkItem, WorkItemStatus, WorkTag } from "./types"
import { WorkItemCard, WorkItemCardView } from "./work-item-card"
import { boardStatus, WORKFLOW_COLUMNS, type WorkflowColumn } from "./work-config"

interface KanbanBoardProps {
  items: WorkItem[]
  tagDefinitions?: WorkTag[]
  responsibilityDefinitions?: TaskResponsibility[]
  onCreate: (status: WorkItemStatus) => void
  canCreate?: boolean
  canMove?: (item: WorkItem) => boolean
  onOpen: (item: WorkItem) => void
  onMove: (item: WorkItem, status: WorkItemStatus) => void
}

interface KanbanColumnProps {
  column: WorkflowColumn
  items: WorkItem[]
  tagDefinitions?: WorkTag[]
  responsibilityDefinitions?: TaskResponsibility[]
  onCreate: (status: WorkItemStatus) => void
  canCreate: boolean
  canMove: (item: WorkItem) => boolean
  onOpen: (item: WorkItem) => void
  isCollapsed?: boolean
  onToggle: () => void
}

function KanbanColumn({
  column,
  items,
  tagDefinitions = [],
  responsibilityDefinitions = [],
  onCreate,
  canCreate,
  canMove,
  onOpen,
  isCollapsed = false,
  onToggle,
}: KanbanColumnProps) {
  const sortable = useSortable({
    id: column.id,
    data: { type: "column", status: column.id },
  })

  if (isCollapsed) {
    return (
      <section
        ref={sortable.setNodeRef}
        style={{
          transform: CSS.Translate.toString(sortable.transform),
          transition: sortable.transition,
        }}
        onClick={onToggle}
        data-collapsed="true"
        className={cn(
          "flex w-[56px] min-w-[56px] shrink-0 grow-0 basis-[56px] cursor-pointer flex-col rounded-xl border border-border bg-muted/25 p-2 transition-all hover:bg-muted/40 min-h-[540px]",
          sortable.isOver && "border-primary/50 bg-primary/[0.05] ring-1 ring-primary/20",
          sortable.isDragging && "opacity-40 border-dashed border-primary/50",
        )}
        aria-labelledby={`column-title-${column.id}`}
        title={`Clique para expandir ${column.label}`}
      >
        <div className="[writing-mode:vertical-rl] rotate-180 flex items-center gap-3 py-3 h-full w-full mx-auto select-none">
          <button
            type="button"
            className="cursor-grab text-muted-foreground/40 hover:text-foreground transition-colors p-0.5 rounded focus-visible:outline-none active:cursor-grabbing shrink-0"
            aria-label={`Mover coluna ${column.label}`}
            onClick={(e) => e.stopPropagation()}
            {...sortable.attributes}
            {...sortable.listeners}
          >
            <GripVertical className="size-3.5" />
          </button>

          <span className={cn("size-2 rounded-full shrink-0", column.dotClassName)} />

          <h2 id={`column-title-${column.id}`} className="text-xs font-bold uppercase tracking-wider text-foreground whitespace-nowrap">
            {column.label}
          </h2>

          <span className="rounded-md border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-muted-foreground">
            {items.length}
          </span>

          <Button
            variant="ghost"
            size="icon-xs"
            className="mt-auto text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
            onClick={(e) => {
              e.stopPropagation()
              onToggle()
            }}
            title="Expandir coluna"
            aria-label={`Expandir coluna ${column.label}`}
          >
            <Maximize2 className="size-3.5" />
          </Button>
        </div>
      </section>
    )
  }

  return (
    <section
      ref={sortable.setNodeRef}
      style={{
        transform: CSS.Translate.toString(sortable.transform),
        transition: sortable.transition,
      }}
      className={cn(
        "flex w-[300px] shrink-0 flex-col rounded-xl border border-border bg-muted/25 p-2.5 transition-colors min-h-[540px]",
        sortable.isOver && "border-primary/50 bg-primary/[0.05] ring-1 ring-primary/20",
        sortable.isDragging && "opacity-40 border-dashed border-primary/50",
      )}
      aria-labelledby={`column-title-${column.id}`}
    >
      {/* ── 1. Cabeçalho Integrado com Handle de Reordenação ── */}
      <div className="mb-2.5 flex h-8 items-center justify-between px-1">
        <div className="flex items-center gap-2 min-w-0">
          {/* Handle de 6 pontinhos para mover a coluna/board de lugar */}
          <button
            type="button"
            className="cursor-grab text-muted-foreground/40 hover:text-foreground transition-colors p-0.5 rounded focus-visible:outline-none active:cursor-grabbing shrink-0"
            aria-label={`Mover coluna ${column.label}`}
            {...sortable.attributes}
            {...sortable.listeners}
          >
            <GripVertical className="size-3.5" />
          </button>

          <h2 id={`column-title-${column.id}`} className="text-xs font-bold uppercase tracking-wider text-foreground truncate">
            {column.label}
          </h2>
          <span className="rounded-md border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-muted-foreground">
            {items.length}
          </span>
        </div>

        <div className="flex items-center gap-0.5">
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={onToggle}
            aria-label={`Recolher coluna ${column.label}`}
            title="Recolher coluna"
            className="text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <Minimize2 className="size-3.5" />
          </Button>

          {canCreate ? (
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() => onCreate(column.id)}
              aria-label={`Adicionar em ${column.label}`}
              title="Adicionar tarefa"
              className="text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <Plus className="size-3.5" />
            </Button>
          ) : null}
        </div>
      </div>

      {/* ── 2. Lista de Cards Sortable ── */}
      <div className="flex flex-1 flex-col gap-2">
        <SortableContext items={items.map((item) => item.id)} strategy={verticalListSortingStrategy}>
          {items.map((item) => (
            <WorkItemCard key={item.id} item={item} tagDefinitions={tagDefinitions} responsibilityDefinitions={responsibilityDefinitions} onOpen={onOpen} canMove={canMove(item)} />
          ))}
        </SortableContext>

        {canCreate && items.length === 0 ? (
          <button
            type="button"
            onClick={() => onCreate(column.id)}
            className="flex min-h-24 items-center justify-center rounded-lg border border-dashed border-border bg-card/40 px-4 text-center text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:bg-card hover:text-foreground cursor-pointer"
          >
            <Plus className="mr-1.5 size-3.5" /> Adicionar trabalho
          </button>
        ) : canCreate ? (
          <Button
            variant="ghost"
            size="sm"
            className="h-8 justify-start text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
            onClick={() => onCreate(column.id)}
          >
            <Plus className="size-3.5 mr-1.5" /> Adicionar
          </Button>
        ) : null}
      </div>
    </section>
  )
}

export function KanbanBoard({ items, tagDefinitions = [], responsibilityDefinitions = [], onCreate, canCreate = true, canMove = () => true, onOpen, onMove }: KanbanBoardProps) {
  const [columns, setColumns] = useState<WorkflowColumn[]>(WORKFLOW_COLUMNS)
  const [collapsedColumns, setCollapsedColumns] = useState<Set<string>>(new Set())
  const [activeItem, setActiveItem] = useState<WorkItem | null>(null)
  const [activeColumn, setActiveColumn] = useState<WorkflowColumn | null>(null)
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const [isPanning, setIsPanning] = useState(false)
  const panStartRef = useRef({ startX: 0, scrollLeft: 0 })

  useEffect(() => {
    try {
      const saved = localStorage.getItem("kanban-collapsed-columns")
      if (saved) {
        // Hydrate browser-only localStorage after SSR; this state intentionally updates on mount.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setCollapsedColumns(new Set(JSON.parse(saved)))
      }
    } catch {}
  }, [])

  const toggleColumn = (columnId: string) => {
    setCollapsedColumns((prev) => {
      const next = new Set(prev)
      if (next.has(columnId)) {
        next.delete(columnId)
      } else {
        next.add(columnId)
      }
      try {
        localStorage.setItem("kanban-collapsed-columns", JSON.stringify(Array.from(next)))
      } catch {}
      return next
    })
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const itemsByStatus = useMemo(() => {
    const grouped = new Map<WorkItemStatus, WorkItem[]>()
    columns.forEach((column) => grouped.set(column.id, []))
    items.forEach((item) => grouped.get(boardStatus(item.status))?.push(item))
    return grouped
  }, [items, columns])

  const handleDragStart = ({ active }: DragStartEvent) => {
    setIsPanning(false)
    if (active.data.current?.type === "column") {
      const col = columns.find((c) => c.id === active.id)
      if (col) setActiveColumn(col)
      return
    }
    const item = items.find((candidate) => candidate.id === active.id)
    if (item) {
      setActiveItem(item)
    }
  }

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveItem(null)
    setActiveColumn(null)
    if (!over) return

    if (active.data.current?.type === "column") {
      if (active.id !== over.id) {
        setColumns((current) => {
          const oldIndex = current.findIndex((c) => c.id === active.id)
          const newIndex = current.findIndex((c) => c.id === over.id)
          if (oldIndex !== -1 && newIndex !== -1) {
            return arrayMove(current, oldIndex, newIndex)
          }
          return current
        })
      }
      return
    }

    const item = items.find((candidate) => candidate.id === active.id)
    const targetStatus = over.data.current?.status as WorkItemStatus | undefined
    if (!item || !targetStatus || boardStatus(item.status) === targetStatus) return
    if (!canMove(item)) return
    onMove(item, targetStatus)
  }

  const handleDragCancel = () => {
    setActiveItem(null)
    setActiveColumn(null)
  }

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    // Ignorar cliques em artigos/cards, botões, drag handles, inputs ou colunas recolhidas
    if (target.closest("article") || target.closest("button") || target.closest("input") || target.closest("select") || target.closest("[data-collapsed='true']")) {
      return
    }
    if (!scrollContainerRef.current) return
    setIsPanning(true)
    panStartRef.current = {
      startX: e.pageX - scrollContainerRef.current.offsetLeft,
      scrollLeft: scrollContainerRef.current.scrollLeft,
    }
  }

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isPanning || activeItem || activeColumn || !scrollContainerRef.current) return
    e.preventDefault()
    const x = e.pageX - scrollContainerRef.current.offsetLeft
    const walk = (x - panStartRef.current.startX) * 1.3
    scrollContainerRef.current.scrollLeft = panStartRef.current.scrollLeft - walk
  }

  const handleMouseUpOrLeave = () => {
    setIsPanning(false)
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <div
        ref={scrollContainerRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUpOrLeave}
        onMouseLeave={handleMouseUpOrLeave}
        className={cn(
          "overflow-x-auto pb-4 select-none",
          isPanning ? "cursor-grabbing" : "cursor-grab",
        )}
      >
        <SortableContext items={columns.map((c) => c.id)} strategy={horizontalListSortingStrategy}>
          <div className="flex min-w-max gap-3.5">
            {columns.map((column) => (
              <KanbanColumn
                key={column.id}
                column={column}
                items={itemsByStatus.get(column.id) ?? []}
                tagDefinitions={tagDefinitions}
                responsibilityDefinitions={responsibilityDefinitions}
                onCreate={onCreate}
                canCreate={canCreate}
                canMove={canMove}
                onOpen={onOpen}
                isCollapsed={collapsedColumns.has(column.id)}
                onToggle={() => toggleColumn(column.id)}
              />
            ))}
          </div>
        </SortableContext>
      </div>

      {/* Overlay para drag de card */}
      <DragOverlay dropAnimation={null}>
        {activeItem ? <WorkItemCardView item={activeItem} tagDefinitions={tagDefinitions} responsibilityDefinitions={responsibilityDefinitions} isOverlay /> : null}
      </DragOverlay>
    </DndContext>
  )
}
