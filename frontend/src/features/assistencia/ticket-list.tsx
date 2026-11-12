"use client"
import { BareButton } from "@/components/ui/button"

import {
  AlertCircle,
  CalendarDays,
  ChevronRight,
  Package,
  Wrench,
} from "lucide-react"

import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { TagBadge } from "@/components/ui/tag-badge"

import {
  ASSISTENCIA_COLUMNS,
  formatTicketDate,
  isTicketOverdue,
} from "./assistencia-config"
import type {
  AssistenciaTag,
  AssistenciaTicket,
} from "./types"

interface TicketListProps {
  tickets: AssistenciaTicket[]
  tags?: AssistenciaTag[]
  onOpenTicket: (ticket: AssistenciaTicket) => void
}

export function TicketList({
  tickets,
  tags = [],
  onOpenTicket,
}: TicketListProps) {
  const tagColorMap = new Map(tags.map((t) => [t.name.toLowerCase(), t.color]))

  if (tickets.length === 0) {
    return (
      <div className="card-surface-elevated flex flex-col items-center justify-center rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs p-12 text-center">
        <Package className="size-10 text-muted-foreground/50 mb-3" />
        <h3 className="text-sm font-semibold text-foreground">Nenhum atendimento encontrado</h3>
        <p className="mt-1 text-xs text-muted-foreground max-w-sm leading-relaxed">
          Tente ajustar os filtros ou a busca para localizar atendimentos de assistência técnica.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {ASSISTENCIA_COLUMNS.map((column) => {
        const columnTickets = tickets.filter((t) => t.status === column.id)
        if (columnTickets.length === 0) return null

        return (
          <section
            key={column.id}
            className="overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs"
          >
            {/* Cabeçalho da Seção */}
            <div className="flex items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] px-3 py-2.5 md:px-4">
              <div className="flex items-center gap-2">
                <span className={cn("size-2 rounded-full", column.dotClassName)} />
                <h2 className="text-xs font-semibold text-foreground">
                  {column.label}
                </h2>
              </div>
              <Badge variant="secondary" size="xs" className="font-mono tabular-nums">
                {columnTickets.length} {columnTickets.length === 1 ? "atendimento" : "atendimentos"}
              </Badge>
            </div>

            {/* Linhas de Atendimento */}
            <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
              {columnTickets.map((ticket) => {
                const overdue = isTicketOverdue(ticket)

                return (
                  <BareButton
                    key={ticket.id}
                    type="button"
                    onClick={() => onOpenTicket(ticket)}
                    className="group grid min-h-16 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-3 text-left transition-colors hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 cursor-pointer md:gap-4 md:px-4"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-foreground group-hover:text-primary transition-colors">
                          {ticket.product_sku}
                        </span>
                        <Badge variant="secondary" size="xs" className="tabular-nums">
                          {ticket.quantity} {ticket.quantity === 1 ? "un" : "uns"}
                        </Badge>
                        <span className="text-xs text-foreground font-medium truncate max-w-xs">
                          {ticket.product_name || "Sem descrição comercial"}
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                        <span>
                          {ticket.customer_info || (ticket.order_id ? `#${ticket.order_id}` : "Sem cliente")}
                        </span>

                        {ticket.technician && (
                          <span className="inline-flex items-center gap-1">
                            <Wrench className="size-3 text-muted-foreground/70" />
                            <span>{ticket.technician}</span>
                          </span>
                        )}

                        <span
                          className={cn(
                            "inline-flex items-center gap-1 font-mono tabular-nums",
                            overdue && "font-semibold text-rose-600 dark:text-rose-400",
                          )}
                        >
                          {overdue ? (
                            <AlertCircle className="size-3 text-rose-600 dark:text-rose-400" />
                          ) : (
                            <CalendarDays className="size-3 text-muted-foreground/70" />
                          )}
                          <span>{overdue ? "Atrasado" : formatTicketDate(ticket.due_date)}</span>
                        </span>
                      </div>

                      {ticket.tags && ticket.tags.length > 0 && (
                        <div className="mt-2 flex flex-wrap items-center gap-1">
                          {ticket.tags.map((tag) => {
                            const color = tagColorMap.get(tag.toLowerCase()) || "#71717a"
                            return (
                              <TagBadge key={tag} color={color}>
                                {tag}
                              </TagBadge>
                            )
                          })}
                        </div>
                      )}
                    </div>

                    <ChevronRight className="size-4 text-muted-foreground/40 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                  </BareButton>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}
