"use client"

import {
  AlertCircle,
  CalendarDays,
  MoreHorizontal,
  Package,
  Trash2,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"

import {
  ASSISTENCIA_COLUMNS,
  COLUMN_META_MAP,
  formatTicketDate,
  isTicketOverdue,
} from "./assistencia-config"
import type {
  AssistenciaTag,
  AssistenciaTicket,
  AssistenciaTicketStatus,
} from "./types"

interface TicketTableProps {
  tickets: AssistenciaTicket[]
  tags?: AssistenciaTag[]
  onOpenTicket: (ticket: AssistenciaTicket) => void
  onMoveTicket: (ticketId: number, status: AssistenciaTicketStatus) => void
  onDeleteTicket?: (ticketId: number) => void
}

export function TicketTable({
  tickets,
  tags = [],
  onOpenTicket,
  onMoveTicket,
  onDeleteTicket,
}: TicketTableProps) {
  const tagColorMap = new Map(tags.map((t) => [t.name.toLowerCase(), t.color]))

  if (tickets.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-card p-12 text-center shadow-2xs">
        <Package className="size-10 text-muted-foreground/50 mb-3" />
        <h3 className="text-sm font-semibold text-foreground">Nenhum atendimento encontrado</h3>
        <p className="mt-1 text-xs text-muted-foreground max-w-sm leading-relaxed">
          Tente ajustar os filtros ou a busca para localizar atendimentos de assistência técnica.
        </p>
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-2xs">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="border-b border-border bg-muted/30 hover:bg-muted/30">
              <TableHead className="min-w-[260px] text-xs font-semibold text-foreground">
                SKU & Peça / Produto
              </TableHead>
              <TableHead className="w-[180px] text-xs font-semibold text-foreground">
                Etapa (Status)
              </TableHead>
              <TableHead className="w-[80px] text-xs font-semibold text-foreground">
                Qtd
              </TableHead>
              <TableHead className="min-w-[160px] text-xs font-semibold text-foreground">
                Cliente / Pedido
              </TableHead>
              <TableHead className="min-w-[140px] text-xs font-semibold text-foreground">
                Técnico
              </TableHead>
              <TableHead className="min-w-[130px] text-xs font-semibold text-foreground">
                Prazo / SLA
              </TableHead>
              <TableHead className="min-w-[160px] text-xs font-semibold text-foreground">
                Etiquetas
              </TableHead>
              <TableHead className="w-[50px] text-right text-xs font-semibold text-foreground" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {tickets.map((ticket) => {
              const overdue = isTicketOverdue(ticket)
              const currentColumn = COLUMN_META_MAP[ticket.status] || COLUMN_META_MAP.estoque

              return (
                <TableRow
                  key={ticket.id}
                  className="group border-b border-border/70 hover:bg-muted/30 transition-colors"
                >
                  {/* SKU & Produto */}
                  <TableCell className="py-3">
                    <button
                      type="button"
                      onClick={() => onOpenTicket(ticket)}
                      className="block w-full text-left outline-none cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-foreground group-hover:text-primary transition-colors">
                          {ticket.product_sku}
                        </span>
                      </div>
                      <span className="mt-0.5 block max-w-sm truncate text-[11px] text-muted-foreground">
                        {ticket.product_name || "Sem descrição comercial"}
                      </span>
                    </button>
                  </TableCell>

                  {/* Etapa (Select inline) */}
                  <TableCell className="py-3">
                    <Select
                      value={ticket.status}
                      onValueChange={(val) => onMoveTicket(ticket.id, val as AssistenciaTicketStatus)}
                    >
                      <SelectTrigger className="h-8 w-38 rounded-lg border border-border bg-card px-2.5 text-xs text-foreground outline-none transition-colors focus:border-ring focus:ring-1 focus:ring-ring/30">
                        <SelectValue>
                          <div className="flex items-center gap-1.5 truncate">
                            <span className={cn("size-2 shrink-0 rounded-full", currentColumn.dotClassName)} />
                            <span className="truncate">{currentColumn.label}</span>
                          </div>
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {ASSISTENCIA_COLUMNS.map((col) => (
                          <SelectItem key={col.id} value={col.id}>
                            <div className="flex items-center gap-2 text-xs">
                              <span className={cn("size-2 shrink-0 rounded-full", col.dotClassName)} />
                              <span>{col.label}</span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>

                  {/* Quantidade */}
                  <TableCell className="py-3 font-mono text-xs text-foreground">
                    {ticket.quantity} {ticket.quantity === 1 ? "un" : "uns"}
                  </TableCell>

                  {/* Cliente / Pedido */}
                  <TableCell className="py-3">
                    <div className="max-w-[180px]">
                      <span className="block truncate text-xs font-medium text-foreground">
                        {ticket.customer_info || "—"}
                      </span>
                      {ticket.order_id && (
                        <span className="block truncate font-mono text-[10px] text-muted-foreground">
                          Pedido #{ticket.order_id}
                        </span>
                      )}
                    </div>
                  </TableCell>

                  {/* Técnico */}
                  <TableCell className="py-3">
                    {ticket.technician ? (
                      <span className="inline-flex items-center gap-1.5 text-xs text-foreground">
                        <Wrench className="size-3 text-muted-foreground" />
                        <span className="truncate max-w-[120px]">{ticket.technician}</span>
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground/60">Não atribuído</span>
                    )}
                  </TableCell>

                  {/* Prazo */}
                  <TableCell className="py-3">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 font-mono text-xs",
                        overdue
                          ? "font-semibold text-rose-600 dark:text-rose-400"
                          : "text-muted-foreground",
                      )}
                    >
                      {overdue ? (
                        <AlertCircle className="size-3 text-rose-600 dark:text-rose-400 shrink-0" />
                      ) : (
                        <CalendarDays className="size-3 text-muted-foreground/70 shrink-0" />
                      )}
                      <span>{overdue ? "Atrasado" : formatTicketDate(ticket.due_date)}</span>
                    </span>
                  </TableCell>

                  {/* Etiquetas */}
                  <TableCell className="py-3">
                    {ticket.tags && ticket.tags.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1 max-w-[200px]">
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
                              <span className="truncate max-w-[90px]">{tag}</span>
                            </span>
                          )
                        })}
                      </div>
                    ) : (
                      <span className="text-[11px] text-muted-foreground/50">—</span>
                    )}
                  </TableCell>

                  {/* Ações */}
                  <TableCell className="py-3 text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7 text-muted-foreground hover:text-foreground cursor-pointer"
                        >
                          <MoreHorizontal className="size-3.5" />
                          <span className="sr-only">Ações</span>
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-44 text-xs">
                        <DropdownMenuItem
                          onClick={() => onOpenTicket(ticket)}
                          className="cursor-pointer"
                        >
                          Abrir atendimento
                        </DropdownMenuItem>
                        {onDeleteTicket && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() => onDeleteTicket(ticket.id)}
                              className="text-rose-600 focus:text-rose-600 cursor-pointer gap-2"
                            >
                              <Trash2 className="size-3.5" />
                              <span>Excluir</span>
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
