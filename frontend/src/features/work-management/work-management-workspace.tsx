"use client"

import { useMemo, useState } from "react"
import {
  AlertCircle,
  Archive,
  Check,
  ChevronDown,
  FilterX,
  Kanban,
  LayoutList,
  Loader2,
  Plus,
  Search,
  Tag,
  Table2,
  UserRound,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useUserContext } from "@/context/UserContext"
import { cn } from "@/lib/utils"

import { KanbanBoard } from "./kanban-board"
import { BoardCreator } from "./board-creator"
import { TasksHeader } from "./tasks-header"
import type { WorkFilters, WorkItem, WorkItemPriority, WorkItemScope, WorkItemStatus, WorkspaceView } from "./types"
import { useMyWorkTeams, useUpdateWorkItem, useWorkItems, useWorkTags } from "./use-work-items"
import { WorkItemEditor } from "./work-item-editor"
import { WorkList } from "./work-list"
import { WorkTable } from "./work-table"
import { boardStatus, PRIORITY_META, SCOPE_META, WORKFLOW_COLUMNS } from "./work-config"
import { TagCreator } from "./tag-creator"

const DEFAULT_FILTERS: WorkFilters = {
  search: "",
  scope: "all",
  priority: "all",
  tag: "all",
  ownership: "all",
  hideCompleted: false,
}

const KANBAN_SCOPE_OPTIONS: readonly WorkItemScope[] = ["team", "personal"]

const PRIORITY_ORDER: Record<WorkItemPriority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
}

const VIEW_OPTIONS: Array<{ id: WorkspaceView; label: string; icon: typeof Kanban }> = [
  { id: "board", label: "Quadro", icon: Kanban },
  { id: "table", label: "Tabela", icon: Table2 },
  { id: "list", label: "Lista", icon: LayoutList },
]

function filterWorkItems(items: WorkItem[], filters: WorkFilters, actorIds: Set<string>, boardId: number | null): WorkItem[] {
  const query = filters.search.trim().toLocaleLowerCase("pt-BR")
  const selectedTag = filters.tag === "all" ? null : filters.tag.toLocaleLowerCase("pt-BR")
  return items
    .filter((item) => {
      if ((item.board_id ?? null) !== boardId) return false
      if (filters.scope !== "all" && item.visibility_scope !== filters.scope) return false
      if (filters.priority !== "all" && item.priority !== filters.priority) return false
      if (selectedTag && !item.tags.some((tag) => tag.toLocaleLowerCase("pt-BR") === selectedTag)) return false
      if (filters.hideCompleted && item.status === "done") return false
      if (filters.ownership === "mine" && !item.assignees.some((assignee) => actorIds.has(assignee.id))) return false
      if (!query) return true
      const searchable = [item.title, item.description, item.project, ...item.tags].filter(Boolean).join(" ").toLocaleLowerCase("pt-BR")
      return searchable.includes(query)
    })
    .toSorted((a, b) => {
      const priorityDifference = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]
      if (priorityDifference !== 0) return priorityDifference
      if (!a.due_date) return 1
      if (!b.due_date) return -1
      return a.due_date.localeCompare(b.due_date)
    })
}

export default function WorkManagementWorkspace() {
  const { currentUser } = useUserContext()
  const workItemsQuery = useWorkItems()
  const workTagsQuery = useWorkTags()
  const teamsQuery = useMyWorkTeams()
  const updateMutation = useUpdateWorkItem()
  const [view, setView] = useState<WorkspaceView>("board")
  const [filters, setFilters] = useState<WorkFilters>(DEFAULT_FILTERS)
  const [editorOpen, setEditorOpen] = useState(false)
  const [selectedItem, setSelectedItem] = useState<WorkItem | null>(null)
  const [initialStatus, setInitialStatus] = useState<WorkItemStatus>("backlog")
  const [editorVersion, setEditorVersion] = useState(0)
  const [selectedBoardId, setSelectedBoardId] = useState<number | null>(null)
  const [boardDialogOpen, setBoardDialogOpen] = useState(false)
  const [tagDialogOpen, setTagDialogOpen] = useState(false)

  const actorIds = useMemo(
    () => new Set([currentUser?.id, currentUser?.db_id].filter((id): id is string => Boolean(id))),
    [currentUser?.db_id, currentUser?.id],
  )
  const items = useMemo(() => workItemsQuery.data ?? [], [workItemsQuery.data])
  const tagDefinitions = workTagsQuery.data ?? []
  const availableTags = useMemo(() => {
    const tagsByKey = new Map<string, string>()
    items.forEach((item) => {
      if ((item.board_id ?? null) !== selectedBoardId) return
      item.tags.forEach((tag) => {
        const cleanedTag = tag.trim()
        const key = cleanedTag.toLocaleLowerCase("pt-BR")
        if (cleanedTag && !tagsByKey.has(key)) tagsByKey.set(key, cleanedTag)
      })
    })
    return [...tagsByKey.values()].toSorted((a, b) => a.localeCompare(b, "pt-BR"))
  }, [items, selectedBoardId])
  const filteredItems = useMemo(() => filterWorkItems(items, filters, actorIds, selectedBoardId), [actorIds, filters, items, selectedBoardId])
  const boardItems = useMemo(() => items.filter((item) => (item.board_id ?? null) === selectedBoardId), [items, selectedBoardId])

  const statusCounts = useMemo(() => {
    const counts: Partial<Record<WorkItemStatus, number>> = {}
    boardItems.forEach((item) => {
      const status = boardStatus(item.status)
      counts[status] = (counts[status] ?? 0) + 1
    })
    return counts
  }, [boardItems])

  const activeFilterCount = [
    Boolean(filters.search),
    filters.scope !== "all",
    filters.priority !== "all",
    filters.tag !== "all",
    filters.ownership !== "all",
    filters.hideCompleted,
  ].filter(Boolean).length

  const openCreate = (status: WorkItemStatus = "backlog") => {
    setSelectedItem(null)
    setInitialStatus(status)
    setEditorVersion((version) => version + 1)
    setEditorOpen(true)
  }

  const openItem = (item: WorkItem) => {
    setSelectedItem(item)
    setInitialStatus(item.status)
    setEditorVersion((version) => version + 1)
    setEditorOpen(true)
  }

  const moveItem = (item: WorkItem, status: WorkItemStatus) => {
    const targetColumn = WORKFLOW_COLUMNS.find((column) => column.id === status)
    const alreadyInTarget = boardStatus(item.status) === status
    if (targetColumn?.wipLimit && !alreadyInTarget && (statusCounts[status] ?? 0) >= targetColumn.wipLimit) {
      toast.error(`“${targetColumn.label}” atingiu o limite de ${targetColumn.wipLimit} trabalhos. Termine algo antes de puxar mais.`)
      return
    }
    updateMutation.mutate(
      { id: item.id, payload: { status } },
      { onError: () => toast.error("Não foi possível mover o trabalho. A alteração foi revertida.") },
    )
  }

  const updateFilter = <Key extends keyof WorkFilters>(key: Key, value: WorkFilters[Key]) => {
    setFilters((current) => ({ ...current, [key]: value }))
  }

  const initialScope: WorkItemScope = filters.scope === "personal" ? "personal" : (filters.scope === "team" ? "team" : "general")
  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* ── 1. Top Header Executivo & Submodule Navigation ── */}
      <TasksHeader
        activeTab="kanban"
        title="Kanban de Tarefas & Fluxo"
        description="Priorize com clareza, acompanhe o trabalho em andamento e elimine impedimentos operacionais."
        statusLabel="FLUXO ATIVO"
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setTagDialogOpen(true)} className="gap-1.5 border-border text-xs font-medium shadow-2xs cursor-pointer">
              <Tag className="size-3.5" /> Etiqueta
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" className="gap-1.5 font-medium shadow-2xs cursor-pointer">
                  <Plus className="size-4" /> Adicionar <ChevronDown className="size-3.5 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-[var(--radix-dropdown-menu-trigger-width)] min-w-[var(--radix-dropdown-menu-trigger-width)] max-w-[var(--radix-dropdown-menu-trigger-width)] bg-card border-border shadow-lg p-1"
              >
                <DropdownMenuItem onClick={() => openCreate()} className="cursor-pointer py-1.5 px-2 text-xs font-medium text-foreground">
                  Tarefa
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setBoardDialogOpen(true)} className="cursor-pointer py-1.5 px-2 text-xs font-medium text-foreground">
                  Quadro
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        }
      />

      {/* ── 2. Toolbar de Filtros e Busca (Padrão Pareto 2.0) ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 shadow-2xs">
        <div className="flex flex-1 flex-wrap items-center gap-2.5 min-w-0">
          {/* Busca textual */}
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground/60" />
            <Input
              value={filters.search}
              onChange={(event) => updateFilter("search", event.target.value)}
              placeholder="Buscar trabalho, projeto ou etiqueta..."
              className="h-9 w-full rounded-lg border border-border bg-card pl-9 text-xs text-foreground outline-none transition-colors focus:border-ring focus:ring-1 focus:ring-ring/30 placeholder:text-muted-foreground/50"
              aria-label="Buscar trabalho"
            />
          </div>

          {/* Filtro de Escopo */}
          <div className="inline-flex rounded-lg border border-border bg-muted/40 p-1" aria-label="Escopo do trabalho">
            {(["all", "team", "personal"] as const).map((scope) => (
              <button
                key={scope}
                type="button"
                onClick={() => updateFilter("scope", scope)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                  filters.scope === scope
                    ? "bg-card text-foreground shadow-2xs font-semibold"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {scope === "all" ? "Todos" : SCOPE_META[scope].shortLabel}
              </button>
            ))}
          </div>

          {/* Filtro de Prioridade */}
          <Select value={filters.priority} onValueChange={(value) => updateFilter("priority", value as WorkFilters["priority"])}>
            <SelectTrigger className="h-9 w-full sm:w-36 rounded-lg border border-border bg-card px-3 text-xs text-foreground outline-none transition-colors focus:border-ring focus:ring-1 focus:ring-ring/30">
              <SelectValue placeholder="Prioridades">
                {filters.priority === "all" ? (
                  <span className="truncate text-xs text-foreground">
                    Prioridades
                  </span>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className={cn("size-2 shrink-0 rounded-full", PRIORITY_META[filters.priority].dotClassName)} />
                    <span className="truncate text-xs text-foreground">{PRIORITY_META[filters.priority].label}</span>
                  </div>
                )}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as prioridades</SelectItem>
              {(Object.keys(PRIORITY_META) as WorkItemPriority[]).map((priority) => (
                <SelectItem key={priority} value={priority}>
                  <div className="flex items-center gap-2">
                    <span className={cn("size-2 shrink-0 rounded-full", PRIORITY_META[priority].dotClassName)} />
                    <span>{PRIORITY_META[priority].label}</span>
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Filtro de Etiquetas */}
          <Select value={filters.tag} onValueChange={(value) => updateFilter("tag", value)}>
            <SelectTrigger className="h-9 w-full sm:w-40 rounded-lg border border-border bg-card px-3 text-xs text-foreground outline-none transition-colors focus:border-ring focus:ring-1 focus:ring-ring/30">
              <SelectValue placeholder="Etiquetas">
                <span className="truncate text-xs text-foreground">
                  {filters.tag === "all" ? "Etiquetas" : filters.tag}
                </span>
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as etiquetas</SelectItem>
              {availableTags.map((tag) => (
                <SelectItem key={tag} value={tag}>
                  {tag}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Botão Minhas Demandas */}
          <Button
            variant={filters.ownership === "mine" ? "secondary" : "outline"}
            size="sm"
            onClick={() => updateFilter("ownership", filters.ownership === "mine" ? "all" : "mine")}
            className="h-9 gap-1.5 text-xs cursor-pointer border-border"
          >
            <UserRound className="size-3.5" />
            <span>Minhas</span>
            {filters.ownership === "mine" ? <Check className="ml-0.5 size-3 text-primary" /> : null}
          </Button>

          {/* Limpar Filtros */}
          {activeFilterCount > 0 ? (
            <Button variant="ghost" size="sm" onClick={() => setFilters(DEFAULT_FILTERS)} className="h-9 gap-1 text-xs text-muted-foreground hover:text-foreground cursor-pointer">
              <FilterX className="size-3.5" /> Limpar ({activeFilterCount})
            </Button>
          ) : null}
        </div>

        {/* Lado Direito: Seletor de Visão & Contador */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="inline-flex rounded-lg border border-border bg-muted/40 p-1" aria-label="Visualização">
            {VIEW_OPTIONS.map((option) => {
              const Icon = option.icon
              const isSelected = view === option.id
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setView(option.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                    isSelected ? "bg-card text-foreground shadow-2xs font-semibold" : "text-muted-foreground hover:text-foreground",
                  )}
                  aria-pressed={isSelected}
                >
                  <Icon className="size-3.5" />
                  <span>{option.label}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* ── 3. Tratamento de Erro e Loading ── */}
      {workItemsQuery.isError ? (
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/20 dark:text-rose-200">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="size-4" /> Não foi possível carregar as tarefas do servidor.
          </span>
          <Button variant="outline" size="sm" onClick={() => workItemsQuery.refetch()}>
            Tentar novamente
          </Button>
        </div>
      ) : null}

      {workItemsQuery.isLoading ? (
        <div className="flex min-h-[420px] items-center justify-center text-xs text-muted-foreground">
          <Loader2 className="mr-2 size-4 animate-spin" /> Carregando fluxo de trabalho...
        </div>
      ) : (
        <>
          {view === "board" ? <KanbanBoard items={filteredItems} tagDefinitions={tagDefinitions} onCreate={openCreate} onOpen={openItem} onMove={moveItem} /> : null}
          {view === "table" ? <WorkTable items={filteredItems} tagDefinitions={tagDefinitions} onOpen={openItem} onMove={moveItem} /> : null}
          {view === "list" ? <WorkList items={filteredItems} tagDefinitions={tagDefinitions} onOpen={openItem} /> : null}

          {filteredItems.length === 0 && items.length > 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card py-16 text-center shadow-2xs">
              <Archive className="mb-3 size-6 text-muted-foreground" />
              <p className="text-sm font-medium">Nenhum trabalho corresponde aos filtros.</p>
              <Button variant="ghost" size="sm" className="mt-2" onClick={() => setFilters(DEFAULT_FILTERS)}>
                <FilterX className="size-3.5 mr-1" /> Limpar filtros
              </Button>
            </div>
          ) : null}
        </>
      )}

      {/* ── 4. Drawer de Edição / Criação ── */}
      <WorkItemEditor
        key={`${selectedItem?.id ?? "new"}-${editorVersion}`}
        item={selectedItem}
        boardId={selectedBoardId}
        initialStatus={initialStatus}
        initialScope={initialScope}
        allowedScopes={KANBAN_SCOPE_OPTIONS}
        teams={teamsQuery.data ?? []}
        tagDefinitions={tagDefinitions}
        statusCounts={statusCounts}
        open={editorOpen}
        onOpenChange={setEditorOpen}
      />
      <BoardCreator open={boardDialogOpen} onOpenChange={setBoardDialogOpen} onCreated={(board) => setSelectedBoardId(board.id)} />
      <TagCreator open={tagDialogOpen} onOpenChange={setTagDialogOpen} />
    </div>
  )
}
