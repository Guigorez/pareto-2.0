"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import {
  AlertCircle,
  Archive,
  Check,
  ChevronDown,
  Filter,
  FilterX,
  Kanban,
  LayoutList,
  Plus,
  Tag,
  Table2,
  UserRound,
} from "lucide-react"
import { toast } from "sonner"

import { BareButton, Button } from "@/components/ui/button"
import { useSearchParams } from "next/navigation"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { SearchInput } from "@/components/ui/search-input"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetClose, SheetContent, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Spinner } from "@/components/ui/spinner"
import { useUserContext } from "@/context/UserContext"
import { useMyEffectiveAccess, type AccessGrant } from "@/hooks/use-organization"
import { cn } from "@/lib/utils"

import { KanbanBoard } from "./kanban-board"
import { BoardCreator } from "./board-creator"
import { TasksHeader } from "./tasks-header"
import type { WorkFilters, WorkItem, WorkItemPriority, WorkItemScope, WorkItemStatus, WorkspaceView } from "./types"
import { useMyWorkTeams, useRedistributionSuggestions, useSupervisionQueue, useTaskResponsibilities, useUpdateWorkItem, useWorkItems, useWorkTags } from "./use-work-items"
import { WorkItemEditor } from "./work-item-editor"
import { WorkList } from "./work-list"
import { WorkTable } from "./work-table"
import { SupervisionQueue } from "./supervision-queue"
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

function hasScopedTaskCapability(
  item: WorkItem,
  capability: string,
  grants: AccessGrant[],
  actorIds: Set<string>,
): boolean {
  if (item.visibility_scope === "personal" && item.owner_id && actorIds.has(item.owner_id)) {
    return capability === "tasks.edit"
  }
  return grants.some((grant) => (
    grant.capability === capability
      && (grant.scope === "company" || (grant.scope === "team" && Boolean(item.team_id) && String(grant.team_id) === String(item.team_id)))
  ))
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
      // No board selected means the consolidated workspace: include both
      // legacy unassigned work and tasks already attached to a board. A board
      // created in this session can still be selected to narrow the view.
      if (boardId !== null && (item.board_id ?? null) !== boardId) return false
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
  const accessQuery = useMyEffectiveAccess(Boolean(currentUser))
  const workItemsQuery = useWorkItems()
  const workTagsQuery = useWorkTags()
  const responsibilitiesQuery = useTaskResponsibilities()
  const teamsQuery = useMyWorkTeams()
  const updateMutation = useUpdateWorkItem()
  const [view, setView] = useState<WorkspaceView>(() => (
    typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches ? "list" : "board"
  ))
  const [filters, setFilters] = useState<WorkFilters>(DEFAULT_FILTERS)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [editorOpen, setEditorOpen] = useState(false)
  const [selectedItem, setSelectedItem] = useState<WorkItem | null>(null)
  const [initialStatus, setInitialStatus] = useState<WorkItemStatus>("backlog")
  const [editorVersion, setEditorVersion] = useState(0)
  const [selectedBoardId, setSelectedBoardId] = useState<number | null>(null)
  const [boardDialogOpen, setBoardDialogOpen] = useState(false)
  const [tagDialogOpen, setTagDialogOpen] = useState(false)
  const searchParams = useSearchParams()
  const taskIdParam = searchParams.get("task_id") || searchParams.get("selected_task_id")
  const openedInitialTaskIdRef = useRef<string | null>(null)

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 767px)")
    const syncViewport = () => {
      setView((currentView) => (mediaQuery.matches && currentView === "board" ? "list" : currentView))
    }
    syncViewport()
    mediaQuery.addEventListener("change", syncViewport)
    return () => mediaQuery.removeEventListener("change", syncViewport)
  }, [])

  const capabilitySet = useMemo(
    () => new Set(accessQuery.data?.capabilities ?? []),
    [accessQuery.data?.capabilities],
  )
  const canCreateTask = currentUser?.is_superuser || capabilitySet.has("tasks.create")
  const canManageBoards = currentUser?.is_superuser || capabilitySet.has("tasks.boards_manage")
  const canManageTags = currentUser?.is_superuser || capabilitySet.has("tasks.tags_manage")
  const canSupervise = Boolean(currentUser?.is_superuser || capabilitySet.has("tasks.assign") || capabilitySet.has("tasks.approve"))
  const supervisionQueueQuery = useSupervisionQueue(canSupervise)
  const redistributionSuggestionsQuery = useRedistributionSuggestions(canSupervise)

  const actorIds = useMemo(
    () => new Set([currentUser?.id, currentUser?.db_id].filter((id): id is string => Boolean(id))),
    [currentUser?.db_id, currentUser?.id],
  )
  const canEditItem = (item: WorkItem) => Boolean(
    currentUser?.is_superuser
      || hasScopedTaskCapability(item, "tasks.edit", accessQuery.data?.grants ?? [], actorIds),
  )
  const items = useMemo(() => workItemsQuery.data ?? [], [workItemsQuery.data])
  const tagDefinitions = workTagsQuery.data ?? []
  const responsibilityDefinitions = responsibilitiesQuery.data ?? []
  const availableTags = useMemo(() => {
    const tagsByKey = new Map<string, string>()
    items.forEach((item) => {
      if (selectedBoardId !== null && (item.board_id ?? null) !== selectedBoardId) return
      item.tags.forEach((tag) => {
        const cleanedTag = tag.trim()
        const key = cleanedTag.toLocaleLowerCase("pt-BR")
        if (cleanedTag && !tagsByKey.has(key)) tagsByKey.set(key, cleanedTag)
      })
    })
    return [...tagsByKey.values()].toSorted((a, b) => a.localeCompare(b, "pt-BR"))
  }, [items, selectedBoardId])
  const filteredItems = useMemo(() => filterWorkItems(items, filters, actorIds, selectedBoardId), [actorIds, filters, items, selectedBoardId])
  const boardItems = useMemo(
    () => selectedBoardId === null ? items : items.filter((item) => item.board_id === selectedBoardId),
    [items, selectedBoardId],
  )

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
    if (!canCreateTask) {
      toast.error("Você não tem permissão para criar trabalhos.")
      return
    }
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

  const handleEditorOpenChange = (open: boolean) => {
    setEditorOpen(open)
    if (!open && taskIdParam && typeof window !== "undefined") {
      const url = new URL(window.location.href)
      url.searchParams.delete("task_id")
      url.searchParams.delete("selected_task_id")
      window.history.replaceState({}, "", url.pathname + (url.search ? url.search : ""))
    }
  }

  useEffect(() => {
    if (!taskIdParam || openedInitialTaskIdRef.current === taskIdParam || !items.length) return
    const numericId = parseInt(taskIdParam, 10)
    if (isNaN(numericId)) return
    const targetItem = items.find((i) => i.id === numericId)
    if (targetItem) {
      openedInitialTaskIdRef.current = taskIdParam
      const timer = setTimeout(() => {
        openItem(targetItem)
      }, 0)
      return () => clearTimeout(timer)
    }
  }, [taskIdParam, items])

  const moveItem = (item: WorkItem, status: WorkItemStatus) => {
    if (!canEditItem(item)) {
      toast.error("Você tem acesso de consulta a este trabalho.")
      return
    }
    const targetColumn = WORKFLOW_COLUMNS.find((column) => column.id === status)
    const alreadyInTarget = boardStatus(item.status) === status
    if (targetColumn?.wipLimit && !alreadyInTarget && (statusCounts[status] ?? 0) >= targetColumn.wipLimit) {
      toast.error(`“${targetColumn.label}” atingiu o limite de ${targetColumn.wipLimit} trabalhos. Termine algo antes de puxar mais.`)
      return
    }
    updateMutation.mutate(
      { id: item.id, payload: { status, expected_version: item.version } },
      { onError: () => toast.error("Não foi possível mover o trabalho. A alteração foi revertida.") },
    )
  }

  const updateFilter = <Key extends keyof WorkFilters>(key: Key, value: WorkFilters[Key]) => {
    setFilters((current) => ({ ...current, [key]: value }))
  }

  const initialScope: WorkItemScope = filters.scope === "personal" ? "personal" : (filters.scope === "team" ? "team" : "general")
  return (
    <div className="space-y-5 animate-in fade-in duration-500 md:space-y-6">
      {/* ── 1. Top Header Executivo & Submodule Navigation ── */}
      <TasksHeader
        activeTab="kanban"
        title="Kanban de Tarefas & Fluxo"
        description="Priorize com clareza, acompanhe o trabalho em andamento e elimine impedimentos operacionais."
        statusLabel="FLUXO ATIVO"
        actions={
          <div data-slot="page-actions" className="flex w-full items-center justify-end gap-2 md:w-auto">
            {canManageTags ? (
              <Button variant="outline" size="sm" onClick={() => setTagDialogOpen(true)}>
                <Tag className="size-3.5" /> Etiqueta
              </Button>
            ) : null}
            {canCreateTask || canManageBoards ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm">
                    <Plus className="size-4" /> Adicionar <ChevronDown className="size-3.5 opacity-60" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-[var(--radix-dropdown-menu-trigger-width)] min-w-[140px]"
                >
                  {canCreateTask ? (
                    <DropdownMenuItem onClick={() => openCreate()}>
                      Tarefa
                    </DropdownMenuItem>
                  ) : null}
                  {canManageBoards ? (
                    <DropdownMenuItem onClick={() => setBoardDialogOpen(true)}>
                      Quadro
                    </DropdownMenuItem>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        }
      />

      {/* ── 2. Toolbar de Filtros e Busca (Padrão Pareto 2.0) ── */}
      <div data-slot="table-toolbar" className="card-surface-elevated flex flex-col gap-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs p-4 md:flex-row md:flex-wrap md:items-center md:justify-between md:p-4">
        <div className="flex min-w-0 flex-1 flex-col gap-2.5 md:flex-row md:flex-wrap md:items-center">
          {/* Busca textual */}
          <div className="w-full md:w-72">
            <SearchInput
              size="sm"
              value={filters.search}
              onChange={(event) => updateFilter("search", event.target.value)}
              onClear={() => updateFilter("search", "")}
              placeholder="Buscar trabalho, projeto ou etiqueta..."
              aria-label="Buscar trabalho"
            />
          </div>

          {/* Filtro de Escopo */}
          <div className="hidden md:inline-flex" aria-label="Escopo do trabalho">
            <SegmentedControl
              size="sm"
              value={filters.scope}
              onChange={(scope) => updateFilter("scope", scope)}
              items={[
                { id: "all", label: "Todos" },
                { id: "team", label: SCOPE_META.team.shortLabel },
                { id: "personal", label: SCOPE_META.personal.shortLabel },
              ]}
            />
          </div>

          {/* Filtro de Prioridade */}
          <div className="hidden md:block">
            <Select value={filters.priority} onValueChange={(value) => updateFilter("priority", value as WorkFilters["priority"])}>
            <SelectTrigger size="sm" className="w-36">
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
          </div>

          {/* Filtro de Etiquetas */}
          <div className="hidden md:block">
            <Select value={filters.tag} onValueChange={(value) => updateFilter("tag", value)}>
            <SelectTrigger size="sm" className="w-40">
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
          </div>

          {/* Botão Minhas Demandas */}
          <div className="hidden items-center gap-2 md:flex">
            <Button
              variant={filters.ownership === "mine" ? "secondary" : "outline"}
              size="sm"
              onClick={() => updateFilter("ownership", filters.ownership === "mine" ? "all" : "mine")}
              aria-pressed={filters.ownership === "mine"}
            >
              <UserRound className="size-3.5" />
              <span>Minhas</span>
              {filters.ownership === "mine" ? <Check className="ml-0.5 size-3 text-primary" /> : null}
            </Button>
            <Button
              variant={filters.hideCompleted ? "secondary" : "outline"}
              size="sm"
              onClick={() => updateFilter("hideCompleted", !filters.hideCompleted)}
              aria-pressed={filters.hideCompleted}
            >
              <Check className="size-3.5" />
              <span>Ocultar concluídas</span>
            </Button>
          </div>

          {/* Limpar Filtros */}
          {activeFilterCount > 0 ? (
            <Button variant="ghost" size="sm" onClick={() => setFilters(DEFAULT_FILTERS)} className="gap-1 text-muted-foreground hover:text-foreground">
              <FilterX className="size-3.5" /> Limpar ({activeFilterCount})
            </Button>
          ) : null}

          <div className="flex gap-2 md:hidden">
            <Button
              variant={activeFilterCount > 0 ? "secondary" : "outline"}
              size="sm"
              onClick={() => setFiltersOpen(true)}
              className="flex-1 justify-center gap-2 text-xs"
            >
              <Filter className="size-4" />
              Filtros{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
            </Button>
            {activeFilterCount > 0 ? (
              <Button variant="ghost" size="sm" onClick={() => setFilters(DEFAULT_FILTERS)} className="gap-1 text-xs text-muted-foreground">
                <FilterX className="size-4" /> Limpar
              </Button>
            ) : null}
          </div>
        </div>

        {/* Lado Direito: Seletor de Visão & Contador */}
        <div className="flex w-full items-center gap-3 md:w-auto md:shrink-0" aria-label="Visualização">
          <SegmentedControl
            size="sm"
            value={view}
            onChange={(val) => setView(val as WorkspaceView)}
            items={VIEW_OPTIONS.map((option) => ({
              id: option.id,
              label: option.label,
              icon: option.icon,
            }))}
          />
        </div>
      </div>

      <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
        <SheetContent side="bottom" className="max-h-[88dvh] rounded-t-2xl p-0 bg-white dark:bg-[#131316] md:hidden">
          <SheetHeader className="border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b] px-4 pb-3 pt-5">
            <SheetTitle>Filtrar tarefas</SheetTitle>
          </SheetHeader>
          <div className="flex-1 space-y-5 overflow-y-auto px-4 py-5">
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Escopo</p>
              <div className="grid grid-cols-3 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-100 dark:bg-[#18181b] p-1" aria-label="Escopo do trabalho">
                {(["all", "team", "personal"] as const).map((scope) => (
                  <BareButton
                    key={scope}
                    type="button"
                    onClick={() => updateFilter("scope", scope)}
                    className={cn(
                      "h-8 rounded-md px-2 text-xs font-medium transition-colors cursor-pointer",
                      filters.scope === scope ? "bg-white dark:bg-[#131316] text-foreground font-semibold shadow-xs" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {scope === "all" ? "Todos" : SCOPE_META[scope].shortLabel}
                  </BareButton>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Prioridade</p>
              <Select value={filters.priority} onValueChange={(value) => updateFilter("priority", value as WorkFilters["priority"])}>
                <SelectTrigger size="sm" className="h-8 w-full rounded-lg border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] px-3 text-xs">
                  <SelectValue placeholder="Prioridades" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as prioridades</SelectItem>
                  {(Object.keys(PRIORITY_META) as WorkItemPriority[]).map((priority) => (
                    <SelectItem key={priority} value={priority}>{PRIORITY_META[priority].label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Etiqueta</p>
              <Select value={filters.tag} onValueChange={(value) => updateFilter("tag", value)}>
                <SelectTrigger size="sm" className="h-8 w-full rounded-lg border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] px-3 text-xs">
                  <SelectValue placeholder="Etiquetas" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as etiquetas</SelectItem>
                  {availableTags.map((tag) => <SelectItem key={tag} value={tag}>{tag}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Button
                variant={filters.ownership === "mine" ? "secondary" : "outline"}
                size="sm"
                onClick={() => updateFilter("ownership", filters.ownership === "mine" ? "all" : "mine")}
                className="h-8 text-xs justify-center gap-2 border-border"
              >
                <UserRound className="size-3.5" /> Minhas demandas
                {filters.ownership === "mine" ? <Check className="size-3.5 text-primary" /> : null}
              </Button>
              <Button
                variant={filters.hideCompleted ? "secondary" : "outline"}
                size="sm"
                onClick={() => updateFilter("hideCompleted", !filters.hideCompleted)}
                className="h-8 text-xs justify-center gap-2 border-border"
              >
                <Check className="size-3.5" /> Ocultar concluídas
              </Button>
            </div>
          </div>
          <SheetFooter className="border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b] px-4 py-3">
            <SheetClose asChild>
              <Button size="sm" className="w-full h-8 text-xs">Aplicar filtros</Button>
            </SheetClose>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {canSupervise && !supervisionQueueQuery.isError ? (
        <SupervisionQueue
          items={supervisionQueueQuery.data ?? []}
          suggestions={redistributionSuggestionsQuery.data ?? []}
          onOpen={openItem}
        />
      ) : null}

      {/* ── 3. Tratamento de Erro e Loading ── */}
      {workItemsQuery.isError ? (
        <div className="flex items-center justify-between rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="size-4" /> Não foi possível carregar as tarefas do servidor.
          </span>
          <Button variant="outline" size="sm" onClick={() => workItemsQuery.refetch()} className="h-8 text-xs">
            Tentar novamente
          </Button>
        </div>
      ) : null}

      {workItemsQuery.isLoading ? (
        <div className="flex min-h-[420px] items-center justify-center text-xs text-muted-foreground">
          <Spinner size="sm" variant="muted" className="mr-2" /> Carregando fluxo de trabalho...
        </div>
      ) : (
        <>
          {view === "board" ? <KanbanBoard items={filteredItems} tagDefinitions={tagDefinitions} responsibilityDefinitions={responsibilityDefinitions} onCreate={openCreate} canCreate={canCreateTask} canMove={canEditItem} onOpen={openItem} onMove={moveItem} /> : null}
          {view === "table" ? <WorkTable items={filteredItems} tagDefinitions={tagDefinitions} responsibilityDefinitions={responsibilityDefinitions} onOpen={openItem} onMove={moveItem} canMove={canEditItem} /> : null}
          {view === "list" ? <WorkList items={filteredItems} tagDefinitions={tagDefinitions} responsibilityDefinitions={responsibilityDefinitions} onOpen={openItem} /> : null}

          {filteredItems.length === 0 && items.length > 0 ? (
            <div className="card-surface-elevated flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs py-16 text-center">
              <Archive className="mb-3 size-6 text-muted-foreground" />
              <p className="text-sm font-medium">Nenhum trabalho corresponde aos filtros.</p>
              <Button variant="ghost" size="sm" className="mt-2 h-8 text-xs" onClick={() => setFilters(DEFAULT_FILTERS)}>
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
        onOpenChange={handleEditorOpenChange}
      />
      <BoardCreator open={boardDialogOpen} onOpenChange={setBoardDialogOpen} onCreated={(board) => setSelectedBoardId(board.id)} />
      <TagCreator open={tagDialogOpen} onOpenChange={setTagDialogOpen} />
    </div>
  )
}
