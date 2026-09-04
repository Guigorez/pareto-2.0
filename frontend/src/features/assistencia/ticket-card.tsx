"use client"

/* eslint-disable react-hooks/refs -- dnd-kit exposes reactive drag state and callback refs through hooks. */

import { memo } from "react"
import { useSortable } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import {
  AlertCircle,
  CalendarDays,
  MoreHorizontal,
  Package,
  Trash2,
  User,
  Wrench,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

import {
  ASSISTENCIA_COLUMNS,
  formatTicketDate,
  isTicketOverdue,
} from "./assistencia-config"
import type {
  AssistenciaTag,
  AssistenciaTicket,
  AssistenciaTicketStatus,
} from "./types"

interface TicketCardProps {
  ticket: AssistenciaTicket
  tags?: AssistenciaTag[]
  onOpen?: (ticket: AssistenciaTicket) => void
  onMove?: (ticketId: number, to: AssistenciaTicketStatus) => void
  onDelete?: (ticketId: number) => void
  isOverlay?: boolean
}

function stripHtml(html?: string | null): string {
  if (!html) return ""
  return html.replace(/<[^>]*>?/gm, "").trim()
}

/**
 * Pure visual representation of an RMA Ticket card.
 * Used inside column lists and inside the DragOverlay.
 */
export const TicketCardView = memo(function TicketCardView({
  ticket,
  tags = [],
  onOpen,
  onMove,
  onDelete,
  isOverlay = false,
}: TicketCardProps) {
  const overdue = isTicketOverdue(ticket)
  const plainNotes = stripHtml(ticket.notes)
  const otherColumns = ASSISTENCIA_COLUMNS.filter((c) => c.id !== ticket.status)

  // Map tag names to color if defined
  const tagColorMap = new Map(tags.map((t) => [t.name.toLowerCase(), t.color]))

  return (
    <div
      className={cn(
        "group relative select-none rounded-xl border bg-card p-3.5 transition-all",
        isOverlay
          ? "cursor-grabbing border-primary/40 shadow-xl bg-card ring-2 ring-primary/20 rotate-1 scale-[1.02]"
          : "border-border shadow-2xs hover:border-primary/40 hover:shadow-xs cursor-grab active:cursor-grabbing",
        overdue && "border-rose-300/80 bg-rose-50/20 dark:border-rose-900/60 dark:bg-rose-950/15",
      )}
      onClick={() => {
        if (!isOverlay && onOpen) {
          onOpen(ticket)
        }
      }}
    >
      {/* ── Top Bar: SKU, Qtd e Menu de Ações ── */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/70 px-2 py-0.5 font-mono text-[11px] font-bold text-foreground">
            <Package className="size-3 text-muted-foreground" />
            <span className="truncate max-w-[140px]">{ticket.product_sku}</span>
          </span>
          <span className="rounded-md border border-border bg-muted/40 px-1.5 py-0.5 font-mono text-[10px] font-bold text-muted-foreground">
            {ticket.quantity} {ticket.quantity === 1 ? "un" : "uns"}
          </span>
        </div>

        {/* Menu rápido (evita propagar clique para não abrir o card acidentalmente) */}
        {!isOverlay && (onOpen || onMove || onDelete) && (
          <div onClick={(e) => e.stopPropagation()}>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-6 text-muted-foreground/60 hover:text-foreground hover:bg-muted/60 -mr-1 -mt-1 cursor-pointer"
                >
                  <MoreHorizontal className="size-3.5" />
                  <span className="sr-only">Ações do atendimento</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48 text-xs">
                {onOpen && (
                  <DropdownMenuItem onClick={() => onOpen(ticket)} className="cursor-pointer">
                    Abrir atendimento
                  </DropdownMenuItem>
                )}
                {onMove && otherColumns.length > 0 && (
                  <>
                    <DropdownMenuSeparator />
                    {otherColumns.map((col) => (
                      <DropdownMenuItem
                        key={col.id}
                        onClick={() => onMove(ticket.id, col.id)}
                        className="cursor-pointer gap-2"
                      >
                        <span className={cn("size-2 rounded-full", col.dotClassName)} />
                        <span>Mover para {col.label}</span>
                      </DropdownMenuItem>
                    ))}
                  </>
                )}
                {onDelete && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => onDelete(ticket.id)}
                      className="text-rose-600 focus:text-rose-600 cursor-pointer gap-2"
                    >
                      <Trash2 className="size-3.5" />
                      <span>Excluir</span>
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>

      {/* ── Título do Produto & Observações ── */}
      <div className="mt-2 space-y-1">
        <h3 className="text-xs font-semibold leading-snug text-foreground group-hover:text-primary transition-colors line-clamp-1">
          {ticket.product_name || "Peça / Produto sem descrição"}
        </h3>

        {plainNotes ? (
          <p className="text-[11px] leading-relaxed text-muted-foreground line-clamp-2">
            {plainNotes}
          </p>
        ) : null}
      </div>

      {/* ── Etiquetas ── */}
      {ticket.tags && ticket.tags.length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1">
          {ticket.tags.map((tag) => {
            const color = tagColorMap.get(tag.toLowerCase()) || "#64748b"
            return (
              <span
                key={tag}
                className="inline-flex items-center gap-1 rounded-md border border-border/80 bg-muted/40 px-1.5 py-0.5 text-[9px] font-medium text-foreground"
              >
                <span
                  className="size-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: color }}
                />
                <span className="truncate max-w-[120px]">{tag}</span>
              </span>
            )
          })}
        </div>
      )}

      {/* ── Divisória Sutil ── */}
      <div className="my-2.5 border-t border-border/60" />

      {/* ── Rodapé: Cliente/Pedido, Técnico e Prazo ── */}
      <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
        <div className="flex items-center gap-2 truncate min-w-0">
          {/* Cliente ou Pedido */}
          <span className="truncate max-w-[130px] font-medium text-foreground/80" title={ticket.customer_info || ticket.order_id || undefined}>
            {ticket.customer_info || (ticket.order_id ? `#${ticket.order_id}` : "Sem cliente")}
          </span>

          {/* Técnico */}
          {ticket.technician ? (
            <span
              className="inline-flex items-center gap-1 shrink-0 text-muted-foreground font-medium"
              title={`Técnico: ${ticket.technician}`}
            >
              <Wrench className="size-3 text-muted-foreground/70" />
              <span className="truncate max-w-[80px]">{ticket.technician}</span>
            </span>
          ) : null}
        </div>

        {/* Prazo */}
        <span
          className={cn(
            "inline-flex items-center gap-1 font-mono shrink-0",
            overdue
              ? "font-semibold text-rose-600 dark:text-rose-400"
              : "text-muted-foreground",
          )}
          title={ticket.due_date ? `Prazo: ${ticket.due_date}` : "Sem prazo definido"}
        >
          {overdue ? (
            <AlertCircle className="size-3 text-rose-600 dark:text-rose-400 shrink-0" />
          ) : (
            <CalendarDays className="size-3 text-muted-foreground/70 shrink-0" />
          )}
          <span>{overdue ? "Atrasado" : formatTicketDate(ticket.due_date)}</span>
        </span>
      </div>
    </div>
  )
})

export function TicketCard({
  ticket,
  tags = [],
  onOpen,
  onMove,
  onDelete,
}: TicketCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: ticket.id,
    data: {
      type: "ticket",
      ticket,
    },
  })

  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
  }

  if (isDragging) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className="h-32 rounded-xl border border-dashed border-primary/50 bg-primary/[0.03] opacity-40"
      />
    )
  }

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <TicketCardView
        ticket={ticket}
        tags={tags}
        onOpen={onOpen}
        onMove={onMove}
        onDelete={onDelete}
      />
    </div>
  )
}
