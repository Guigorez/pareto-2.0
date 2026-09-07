"use client"

import { useEffect, useMemo, useState } from "react"
import {
  AlertCircle,
  Check,
  Filter,
  FilterX,
  Kanban,
  LayoutList,
  Loader2,
  Package,
  Plus,
  Search,
  Table2,
  Wrench,
} from "lucide-react"

import { PageShell } from "@/components/layout/page"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { TagBadge } from "@/components/ui/tag-badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { cn } from "@/lib/utils"

import {
  ASSISTENCIA_COLUMNS,
  isTicketOverdue,
} from "./assistencia-config"
import { AssistenciaHeader } from "./assistencia-header"
import { KanbanBoard } from "./kanban-board"
import { TagManagerDialog } from "./tag-manager-dialog"
import { TicketEditor } from "./ticket-editor"
import { TicketList } from "./ticket-list"
import { TicketTable } from "./ticket-table"
import type {
  AssistenciaFilters,
  AssistenciaTicket,
  AssistenciaTicketPayload,
  AssistenciaTicketStatus,
  AssistenciaWorkspaceView,
} from "./types"
import {
  useAssistenciaData,
  useAssistenciaTags,
  useAssistenciaTechnicians,
} from "./use-assistencia"

const DEFAULT_FILTERS: AssistenciaFilters = {
  search: "",
  status: "all",
  technician: "all",
  tag: "all",
  hideFinalized: false,
  overdueOnly: false,
}

const VIEW_OPTIONS: Array<{
  id: AssistenciaWorkspaceView
  label: string
  icon: typeof Kanban
}> = [
  { id: "board", label: "Quadro", icon: Kanban },
  { id: "table", label: "Tabela", icon: Table2 },
  { id: "list", label: "Lista", icon: LayoutList },
]

export default function AssistenciaWorkspace() {
  const {
    tickets,
    isLoading,
    moveTicket,
    createTicket,
    updateTicket,
    deleteTicket,
  } = useAssistenciaData()

  const { tags, addTag, deleteTag } = useAssistenciaTags()
  const { technicians, registerTechnician } = useAssistenciaTechnicians(tickets)

  const [view, setView] = useState<AssistenciaWorkspaceView>(() => {
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches) {
      return "list"
    }
    return "board"
  })

  const [filters, setFilters] = useState<AssistenciaFilters>(DEFAULT_FILTERS)
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)

  // Drawer / Editor state
  const [editorOpen, setEditorOpen] = useState(false)
  const [selectedTicket, setSelectedTicket] = useState<AssistenciaTicket | null>(null)
  const [initialColumnStatus, setInitialColumnStatus] = useState<AssistenciaTicketStatus>("estoque")

  // Tag Manager state
  const [tagManagerOpen, setTagManagerOpen] = useState(false)

  // Sincronização de viewport mobile (muda para lista em telas pequenas)
  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 767px)")
    const syncViewport = () => {
      if (mediaQuery.matches) {
        setView((curr) => (curr === "board" ? "list" : curr))
      }
    }
    syncViewport()
    mediaQuery.addEventListener("change", syncViewport)
    return () => mediaQuery.removeEventListener("change", syncViewport)
  }, [])

  const updateFilter = <K extends keyof AssistenciaFilters>(key: K, value: AssistenciaFilters[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }))
  }

  const activeFilterCount = useMemo(() => {
    let count = 0
    if (filters.search.trim()) count++
    if (filters.status !== "all") count++
    if (filters.technician !== "all") count++
    if (filters.tag !== "all") count++
    if (filters.hideFinalized) count++
    if (filters.overdueOnly) count++
    return count
  }, [filters])

  // Filtragem e ordenação
  const filteredTickets = useMemo(() => {
    const query = filters.search.trim().toLowerCase()
    const selectedTag = filters.tag === "all" ? null : filters.tag.toLowerCase()

    return tickets
      .filter((ticket) => {
        // Status filter
        if (filters.status !== "all" && ticket.status !== filters.status) {
          return false
        }

        // Technician filter
        if (filters.technician !== "all" && ticket.technician !== filters.technician) {
          return false
        }

        // Tag filter
        if (selectedTag && !ticket.tags?.some((t) => t.toLowerCase() === selectedTag)) {
          return false
        }

        // Hide finalized
        if (filters.hideFinalized && (ticket.status === "finalizado" || ticket.status === "sucata")) {
          return false
        }

        // Overdue only
        if (filters.overdueOnly && !isTicketOverdue(ticket)) {
          return false
        }

        // Search text
        if (query) {
          const searchable = [
            ticket.product_sku,
            ticket.product_name,
            ticket.customer_info,
            ticket.order_id,
            ticket.technician,
            ticket.notes ? ticket.notes.replace(/<[^>]*>?/gm, "") : "",
            ...(ticket.tags || []),
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()

          if (!searchable.includes(query)) return false
        }

        return true
      })
      .sort((a, b) => {
        // Prioritize active, sort by updated or ID descending
        return (b.id || 0) - (a.id || 0)
      })
  }, [tickets, filters])

  // Handlers para criação e edição
  const handleOpenCreate = (status: AssistenciaTicketStatus = "estoque") => {
    setSelectedTicket(null)
    setInitialColumnStatus(status)
    setEditorOpen(true)
  }

  const handleOpenDetail = (ticket: AssistenciaTicket) => {
    setSelectedTicket(ticket)
    setInitialColumnStatus(ticket.status)
    setEditorOpen(true)
  }

  const handleSaveTicket = async (payload: AssistenciaTicketPayload) => {
    if (selectedTicket) {
      await updateTicket(selectedTicket.id, payload)
    } else {
      await createTicket(payload)
    }
  }

  const handleDeleteTicket = async (ticketId: number) => {
    await deleteTicket(ticketId)
  }

  return (
    <PageShell className="space-y-5 sm:space-y-6">
      {/* ── 1. Cabeçalho Executivo Unificado ── */}
      <AssistenciaHeader
        tickets={tickets}
        onOpenCreate={() => handleOpenCreate("estoque")}
        onOpenTagManager={() => setTagManagerOpen(true)}
      />

      {/* ── 2. Toolbar de Filtros, Busca e Seletor de Visualização (Padrão Pareto 2.0) ── */}
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-2xs md:flex-row md:flex-wrap md:items-center md:justify-between md:p-4">
        <div className="flex min-w-0 flex-1 flex-col gap-2.5 md:flex-row md:flex-wrap md:items-center">
          {/* Busca textual */}
          <div className="relative w-full md:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground/60" />
            <Input
              value={filters.search}
              onChange={(e) => updateFilter("search", e.target.value)}
              placeholder="Buscar SKU, produto, cliente, pedido..."
              aria-label="Buscar atendimento"
              className="h-11 md:h-10 w-full rounded-lg border border-border bg-card pl-9 text-xs text-foreground outline-none transition-colors focus:border-ring focus:ring-1 focus:ring-ring/30 placeholder:text-muted-foreground/50"
            />
          </div>

          {/* Filtro de Etapa (Desktop) */}
          <div className="hidden md:block">
            <Select
              value={filters.status}
              onValueChange={(val) => updateFilter("status", val as AssistenciaFilters["status"])}
            >
              <SelectTrigger className="h-11 md:h-10 w-38 rounded-lg border border-border bg-card px-3 text-xs text-foreground">
                <SelectValue placeholder="Todas as etapas">
                  {filters.status === "all" ? (
                    "Todas as etapas"
                  ) : (
                    <div className="flex items-center gap-1.5 truncate">
                      <span
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          ASSISTENCIA_COLUMNS.find((c) => c.id === filters.status)?.dotClassName,
                        )}
                      />
                      <span className="truncate">
                        {ASSISTENCIA_COLUMNS.find((c) => c.id === filters.status)?.label}
                      </span>
                    </div>
                  )}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as etapas</SelectItem>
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
          </div>

          {/* Filtro de Técnico (Desktop) */}
          <div className="hidden md:block">
            <Select
              value={filters.technician}
              onValueChange={(val) => updateFilter("technician", val)}
            >
              <SelectTrigger className="h-11 md:h-10 w-38 rounded-lg border border-border bg-card px-3 text-xs text-foreground">
                <SelectValue placeholder="Técnico">
                  {filters.technician === "all" ? "Todos os técnicos" : filters.technician}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os técnicos</SelectItem>
                {technicians.map((tech) => (
                  <SelectItem key={tech} value={tech}>
                    {tech}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Filtro de Etiquetas (Desktop) */}
          <div className="hidden md:block">
            <Select
              value={filters.tag}
              onValueChange={(val) => updateFilter("tag", val)}
            >
              <SelectTrigger className="h-11 md:h-10 w-36 rounded-lg border border-border bg-card px-3 text-xs text-foreground">
                <SelectValue placeholder="Etiquetas">
                  {filters.tag === "all" ? "Todas etiquetas" : filters.tag}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas etiquetas</SelectItem>
                {tags.map((tag) => (
                  <SelectItem key={tag.name} value={tag.name}>
                    <TagBadge color={tag.color} className="text-xs">
                      {tag.name}
                    </TagBadge>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Toggles Rápidos (Desktop) */}
          <div className="hidden items-center gap-1.5 md:flex">
            <Button
              type="button"
              variant={filters.hideFinalized ? "secondary" : "outline"}
              size="sm"
              onClick={() => updateFilter("hideFinalized", !filters.hideFinalized)}
              aria-pressed={filters.hideFinalized}
              className="h-11 md:h-10 gap-1.5 border-border text-xs cursor-pointer"
            >
              <Check className={cn("size-3.5", filters.hideFinalized ? "text-primary" : "opacity-40")} />
              <span>Ocultar concluídos</span>
            </Button>

            <Button
              type="button"
              variant={filters.overdueOnly ? "secondary" : "outline"}
              size="sm"
              onClick={() => updateFilter("overdueOnly", !filters.overdueOnly)}
              aria-pressed={filters.overdueOnly}
              className={cn(
                "h-11 md:h-10 gap-1.5 border-border text-xs cursor-pointer",
                filters.overdueOnly && "border-rose-300 text-rose-700 dark:text-rose-300 bg-rose-50/50 dark:bg-rose-950/30",
              )}
            >
              <AlertCircle className="size-3.5 text-rose-600" />
              <span>Atrasados</span>
            </Button>
          </div>

          {/* Botão Limpar Filtros */}
          {activeFilterCount > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setFilters(DEFAULT_FILTERS)}
              className="h-11 md:h-10 gap-1 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <FilterX className="size-3.5" /> Limpar ({activeFilterCount})
            </Button>
          ) : null}

          {/* Botão Filtros Mobile */}
          <div className="flex gap-2 md:hidden">
            <Button
              type="button"
              variant={activeFilterCount > 0 ? "secondary" : "outline"}
              size="sm"
              onClick={() => setMobileFiltersOpen(true)}
              className="h-11 md:h-10 flex-1 gap-1.5 text-xs cursor-pointer border-border"
            >
              <Filter className="size-3.5" /> Filtros
              {activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
            </Button>
          </div>
        </div>

        {/* ── Seletor de Modo de Visualização (Quadro / Tabela / Lista) ── */}
        <div className="flex w-full items-center gap-1 md:w-auto rounded-lg border border-border bg-muted/40 p-1 md:self-auto shadow-2xs">
          {VIEW_OPTIONS.map((opt) => {
            const Icon = opt.icon
            const isActive = view === opt.id
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setView(opt.id)}
                aria-pressed={isActive}
                className={cn(
                  "flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer md:h-7.5 md:min-h-0 md:flex-none",
                  isActive
                    ? "bg-card text-foreground shadow-xs font-bold"
                    : "text-muted-foreground hover:text-foreground",
                )}
                title={`Visualizar em ${opt.label}`}
              >
                <Icon className="size-3.5" />
                <span>{opt.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* ── 3. Área de Visualização Ativa ── */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-card p-16 text-center shadow-2xs">
          <Loader2 className="size-8 text-primary animate-spin mb-3" />
          <p className="text-xs font-medium text-foreground">Carregando atendimentos de assistência...</p>
          <p className="text-[11px] text-muted-foreground mt-1">Sincronizando com o banco de dados</p>
        </div>
      ) : view === "board" ? (
        <KanbanBoard
          tickets={filteredTickets}
          tags={tags}
          onCreateTicket={handleOpenCreate}
          onOpenTicket={handleOpenDetail}
          onMoveTicket={moveTicket}
          onDeleteTicket={handleDeleteTicket}
        />
      ) : view === "table" ? (
        <TicketTable
          tickets={filteredTickets}
          tags={tags}
          onOpenTicket={handleOpenDetail}
          onMoveTicket={moveTicket}
          onDeleteTicket={handleDeleteTicket}
        />
      ) : (
        <TicketList
          tickets={filteredTickets}
          tags={tags}
          onOpenTicket={handleOpenDetail}
        />
      )}

      {/* ── 4. Drawer de Edição / Criação de Atendimento ── */}
      <TicketEditor
        open={editorOpen}
        onOpenChange={setEditorOpen}
        ticket={selectedTicket}
        initialStatus={initialColumnStatus}
        tags={tags}
        technicians={technicians}
        onSave={handleSaveTicket}
        onDelete={handleDeleteTicket}
        onRegisterTechnician={registerTechnician}
      />

      {/* ── 5. Modal de Gerenciamento de Etiquetas ── */}
      <TagManagerDialog
        open={tagManagerOpen}
        onOpenChange={setTagManagerOpen}
        tags={tags}
        onAddTag={addTag}
        onDeleteTag={deleteTag}
      />

      {/* ── 6. Sheet de Filtros Mobile ── */}
      <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
        <SheetContent side="bottom" className="max-h-[88dvh] rounded-t-xl border-t border-border bg-card p-4 gap-4">
          <SheetHeader className="p-0 pr-11 text-left">
            <SheetTitle className="text-base font-bold">Filtrar Atendimentos</SheetTitle>
          </SheetHeader>

          <div className="space-y-3">
            <div className="space-y-1">
              <span className="text-xs font-semibold text-foreground">Etapa</span>
              <Select
                value={filters.status}
                onValueChange={(val) => updateFilter("status", val as AssistenciaFilters["status"])}
              >
                <SelectTrigger className="h-11 md:h-10 w-full text-xs">
                  <SelectValue placeholder="Todas as etapas" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as etapas</SelectItem>
                  {ASSISTENCIA_COLUMNS.map((col) => (
                    <SelectItem key={col.id} value={col.id}>
                      {col.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <span className="text-xs font-semibold text-foreground">Técnico</span>
              <Select
                value={filters.technician}
                onValueChange={(val) => updateFilter("technician", val)}
              >
                <SelectTrigger className="h-11 md:h-10 w-full text-xs">
                  <SelectValue placeholder="Todos os técnicos" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os técnicos</SelectItem>
                  {technicians.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <span className="text-xs font-semibold text-foreground">Etiqueta</span>
              <Select
                value={filters.tag}
                onValueChange={(val) => updateFilter("tag", val)}
              >
                <SelectTrigger className="h-11 md:h-10 w-full text-xs">
                  <SelectValue placeholder="Todas etiquetas" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas etiquetas</SelectItem>
                  {tags.map((t) => (
                    <SelectItem key={t.name} value={t.name}>
                      <TagBadge color={t.color} className="text-xs">
                        {t.name}
                      </TagBadge>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <Button
                type="button"
                variant={filters.hideFinalized ? "secondary" : "outline"}
                size="action"
                onClick={() => updateFilter("hideFinalized", !filters.hideFinalized)}
              aria-pressed={filters.hideFinalized}
                className="justify-between text-xs"
              >
                <span>Ocultar concluídos</span>
                {filters.hideFinalized && <Check className="size-3.5 text-primary" />}
              </Button>

              <Button
                type="button"
                variant={filters.overdueOnly ? "secondary" : "outline"}
                size="action"
                onClick={() => updateFilter("overdueOnly", !filters.overdueOnly)}
              aria-pressed={filters.overdueOnly}
                className="justify-between text-xs"
              >
                <span>Apenas atrasados</span>
                {filters.overdueOnly && <Check className="size-3.5 text-primary" />}
              </Button>
            </div>

            <div className="flex gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="action"
                onClick={() => setFilters(DEFAULT_FILTERS)}
                className="flex-1 text-xs"
              >
                Limpar
              </Button>
              <Button
                type="button"
                size="action"
                onClick={() => setMobileFiltersOpen(false)}
                className="flex-1 text-xs"
              >
                Ver resultados
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </PageShell>
  )
}
