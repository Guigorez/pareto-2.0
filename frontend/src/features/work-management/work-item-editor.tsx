"use client"

import { useState, type FormEvent } from "react"
import {
  CircleAlert,
  History,
  ListChecks,
  Loader2,
  LockOpen,
  Plus,
  ShieldAlert,
  Tag,
  Target,
  Trash2,
  X,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { RichTextEditor } from "@/components/ui/rich-text-editor"
import { useUserContext } from "@/context/UserContext"
import { cn } from "@/lib/utils"
import { FocusPlanEditor } from "./focus-plan-editor"

import {
  useBlockWorkItem,
  useCreateWorkItem,
  useDeleteWorkItem,
  useUnblockWorkItem,
  useUpdateWorkItem,
  useWorkItemActivity,
  useWorkSupervisors,
} from "./use-work-items"
import { useFocusPlan } from "./use-my-day"
import { localDateKey } from "./my-day-api"
import type { WorkItem, WorkItemAssignee, WorkItemPriority, WorkItemScope, WorkItemStatus, WorkTag, WorkTeam } from "./types"
import { PRIORITY_META, WORKFLOW_COLUMNS } from "./work-config"

interface WorkItemEditorProps {
  item: WorkItem | null
  boardId?: number | null
  initialStatus: WorkItemStatus
  initialScope: WorkItemScope
  allowedScopes?: readonly WorkItemScope[]
  teams: WorkTeam[]
  tagDefinitions?: WorkTag[]
  statusCounts: Partial<Record<WorkItemStatus, number>>
  open: boolean
  onOpenChange: (open: boolean) => void
}

type EditorFormProps = Omit<WorkItemEditorProps, "open"> & {
  supervisors: WorkItemAssignee[]
}

const ALL_SCOPE_OPTIONS: readonly WorkItemScope[] = ["general", "team", "personal"]

function activityStatusLabel(status?: string | null): string {
  if (!status) return "—"
  if (status === "blocked") return "Bloqueado"
  return WORKFLOW_COLUMNS.find((column) => column.id === status)?.label ?? status
}

function activityLabel(eventType: string): string {
  const labels: Record<string, string> = {
    task_created: "Trabalho criado",
    task_status_changed: "Etapa alterada",
    task_priority_changed: "Prioridade alterada",
    task_ownership_changed: "Escopo ou propriedade alterados",
    task_assignees_changed: "Responsáveis alterados",
    task_blocked: "Bloqueio registrado",
    task_unblocked: "Bloqueio removido",
    task_completed: "Entrega concluída",
    focus_started: "Foco iniciado",
    focus_paused: "Foco pausado",
    focus_interrupted: "Foco interrompido por outra demanda",
    focus_ended_blocked: "Foco encerrado por bloqueio",
    focus_plan_updated: "Plano de execução atualizado",
    daily_plan_schedule_updated: "Bloco de execução agendado",
  }
  return labels[eventType] ?? "Atividade registrada"
}

function EditorForm({ item, boardId, initialStatus, initialScope, allowedScopes, teams, tagDefinitions = [], statusCounts, supervisors, onOpenChange }: EditorFormProps) {
  const { currentUser } = useUserContext()
  const createMutation = useCreateWorkItem()
  const updateMutation = useUpdateWorkItem()
  const deleteMutation = useDeleteWorkItem()
  const blockMutation = useBlockWorkItem()
  const unblockMutation = useUnblockWorkItem()
  const activityQuery = useWorkItemActivity(item?.id ?? null)
  const focusPlanQuery = useFocusPlan(item?.id ?? null)
  const actorId = currentUser?.db_id || currentUser?.id || ""
  const actorName = currentUser?.name || "Usuário"
  const actorAvatar = currentUser?.avatar
  const scopeOptions = allowedScopes?.length ? allowedScopes : ALL_SCOPE_OPTIONS
  const requestedScope = item?.visibility_scope ?? initialScope
  const initialEditorScope = scopeOptions.includes(requestedScope)
    ? requestedScope
    : scopeOptions.includes("team")
      ? "team"
      : scopeOptions[0]
  const canUseGeneral = scopeOptions.includes("general")
  const sharedScope = scopeOptions.includes("team") ? "team" : canUseGeneral ? "general" : "personal"

  const [title, setTitle] = useState(item?.title ?? "")
  const [description, setDescription] = useState(item?.description ?? "")
  const [status, setStatus] = useState<WorkItemStatus>(item?.status ?? initialStatus)
  const [priority, setPriority] = useState<WorkItemPriority>(item?.priority ?? "medium")
  const [scope, setScope] = useState<WorkItemScope>(initialEditorScope)
  const [teamId, setTeamId] = useState(item?.team_id ?? "")
  const [dueDate, setDueDate] = useState(item?.due_date ?? "")
  const [assignedToMe, setAssignedToMe] = useState(
    item ? item.assignees.some((assignee) => assignee.id === actorId) : true,
  )
  const [supervisorId, setSupervisorId] = useState(
    item?.assignees.find((assignee) => assignee.role === "supervisor")?.id ?? "",
  )
  const [tags, setTags] = useState(item?.tags ?? [])
  const [tagInput, setTagInput] = useState("")
  const [showBlockForm, setShowBlockForm] = useState(false)
  const [blockReason, setBlockReason] = useState("")

  const isSaving = createMutation.isPending || updateMutation.isPending
  const isPrivate = scope === "personal"

  const addTagValue = (value: string) => {
    const nextTag = value.trim().replace(/\s+/g, " ")
    if (!nextTag) return
    if (tags.some((tag) => tag.toLocaleLowerCase("pt-BR") === nextTag.toLocaleLowerCase("pt-BR"))) {
      setTagInput("")
      return
    }
    if (tags.length >= 12) {
      toast.info("Uma tarefa pode ter no máximo 12 etiquetas.")
      return
    }
    setTags((current) => [...current, nextTag])
    setTagInput("")
  }

  const addTag = () => addTagValue(tagInput)

  const toggleTag = (title: string) => {
    const existingIndex = tags.findIndex((tag) => tag.toLocaleLowerCase("pt-BR") === title.toLocaleLowerCase("pt-BR"))
    if (existingIndex >= 0) {
      setTags((current) => current.filter((_, index) => index !== existingIndex))
      return
    }
    addTagValue(title)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const cleanTitle = title.trim()
    if (!cleanTitle) {
      toast.error("Informe o título da entrega.")
      return
    }
    if (scope === "team" && !teamId) {
      toast.error("Selecione a equipe responsável.")
      return
    }
    const targetColumn = WORKFLOW_COLUMNS.find((column) => column.id === status)
    const itemAlreadyInTarget = item?.status === status || (item?.status === "blocked" && status === "in_progress")
    if (targetColumn?.wipLimit && !itemAlreadyInTarget && (statusCounts[status] ?? 0) >= targetColumn.wipLimit) {
      toast.error(`A etapa “${targetColumn.label}” atingiu o limite de ${targetColumn.wipLimit} trabalhos.`)
      return
    }

    const existingOthers = (item?.assignees ?? []).filter(
      (assignee) => assignee.id !== actorId && assignee.id !== supervisorId && assignee.role !== "supervisor",
    )
    const self: WorkItemAssignee[] = assignedToMe && actorId
      ? [{ id: actorId, name: actorName, avatar: actorAvatar, role: "primary" }]
      : []
    const selectedSupervisor = supervisorId
      ? supervisors.find((supervisor) => supervisor.id === supervisorId)
        ?? item?.assignees.find((assignee) => assignee.id === supervisorId && assignee.role === "supervisor")
      : undefined
    const supervisorAssignee: WorkItemAssignee[] = selectedSupervisor
      ? [{ ...selectedSupervisor, role: "supervisor" }]
      : []
    const payload = {
      title: cleanTitle,
      // A board is selected by the workspace for new work. Existing work
      // keeps its board even if the user changes the workspace selector while
      // the editor is open.
      board_id: item ? item.board_id : (boardId ?? undefined),
      description: description.trim() || undefined,
      status,
      priority,
      due_date: dueDate || undefined,
      project: item?.project,
      visibility_scope: scope,
      owner_id: scope === "personal" ? actorId : undefined,
      team_id: scope === "team" ? teamId : undefined,
      tags,
      assignees: [...existingOthers, ...self, ...supervisorAssignee],
      subtasks: item?.subtasks ?? [],
    }

    try {
      if (item) {
        await updateMutation.mutateAsync({ id: item.id, payload })
        toast.success("Trabalho atualizado com sucesso.")
      } else {
        await createMutation.mutateAsync(payload)
        toast.success("Trabalho criado com sucesso.")
      }
      onOpenChange(false)
    } catch {
      toast.error("Não foi possível salvar. Revise os campos e tente novamente.")
    }
  }

  const handleDelete = async () => {
    if (!item || !window.confirm(`Excluir “${item.title}”? Esta ação não pode ser desfeita.`)) return
    try {
      await deleteMutation.mutateAsync(item.id)
      toast.success("Trabalho excluído.")
      onOpenChange(false)
    } catch {
      toast.error("Não foi possível excluir este trabalho.")
    }
  }

  const handleBlock = async () => {
    if (!item || blockReason.trim().length < 3) {
      toast.error("Explique o impedimento em pelo menos três caracteres.")
      return
    }
    try {
      await blockMutation.mutateAsync({ id: item.id, reason: blockReason.trim() })
      toast.success("Bloqueio registrado e visível para a equipe.")
      onOpenChange(false)
    } catch {
      toast.error("Não foi possível registrar o bloqueio.")
    }
  }

  const handleUnblock = async () => {
    if (!item) return
    try {
      await unblockMutation.mutateAsync(item.id)
      toast.success("Trabalho desbloqueado e devolvido para A fazer.")
      onOpenChange(false)
    } catch {
      toast.error("Não foi possível remover o bloqueio.")
    }
  }

  const latestBlock = activityQuery.data?.find((activity) => activity.event_type === "task_blocked")

  return (
    <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col bg-card">
      {/* ── Dialog/Sheet Header: Amarelo suave quando for privada ── */}
      <div
        className={cn(
          "border-b px-6 py-4.5 transition-colors duration-300",
          isPrivate
            ? "border-amber-200/90 bg-amber-100/75 dark:border-amber-900/60 dark:bg-amber-950/40"
            : "border-border bg-slate-50/60 dark:bg-muted/20",
        )}
      >
        <SheetHeader>
          <div className="flex items-center justify-between gap-4 pr-6">
            <div className="min-w-0">
              <SheetTitle
                className={cn(
                  "font-display text-sm font-semibold tracking-tight truncate transition-colors",
                  isPrivate ? "text-amber-950 dark:text-amber-100" : "text-foreground",
                )}
              >
                {item ? "Detalhes da Tarefa" : "Nova Tarefa"}
              </SheetTitle>
              <SheetDescription
                className={cn(
                  "mt-0.5 text-xs truncate transition-colors",
                  isPrivate ? "text-amber-800/80 dark:text-amber-300/80" : "text-muted-foreground",
                )}
              >
                {isPrivate
                  ? "Esta tarefa é privada e visível apenas para você e os responsáveis."
                  : "Defina critérios, prazos e responsabilidade no fluxo de trabalho."}
              </SheetDescription>
            </div>

            {/* Seletor de Privacidade (Header Switch) */}
            <label
              className={cn(
                "flex shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 transition-colors",
                isPrivate
                  ? "border-amber-300/90 bg-amber-50/90 text-amber-900 hover:bg-amber-100/90 dark:border-amber-800/90 dark:bg-amber-900/50 dark:text-amber-100 dark:hover:bg-amber-900/70"
                  : "border-border bg-card text-foreground hover:bg-muted/30",
              )}
            >
              <Switch
                checked={isPrivate}
                onCheckedChange={(checked) => {
                  if (checked) {
                    setScope("personal")
                  } else {
                    setScope(sharedScope)
                  }
                }}
              />
              <span className="text-xs font-medium select-none">
                Privada
              </span>
            </label>
          </div>
        </SheetHeader>
      </div>

      {/* ── Form Body ── */}
      <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5 bg-card">
        {/* Título */}
        <div className="space-y-1.5">
          <Label htmlFor="work-title" className="text-xs font-medium text-foreground">
            O que precisa ser entregue?
          </Label>
          <Input
            id="work-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Ex.: Aprovar orçamento de fornecedor"
            autoFocus
            className="h-9 w-full rounded-lg border border-border bg-card px-3 text-xs text-foreground outline-none transition-colors focus:border-ring focus:ring-1 focus:ring-ring/30 placeholder:text-muted-foreground/50"
          />
          <p className="text-[11px] text-muted-foreground">Comece com um verbo e descreva uma entrega observável.</p>
        </div>

        {/* Contexto / Descrição */}
        <div className="space-y-1.5">
          <Label htmlFor="work-description" className="text-xs font-medium text-foreground">
            Contexto & Critérios
          </Label>
          <RichTextEditor
            value={description}
            onChange={(val) => setDescription(val)}
            placeholder="Critérios de aceite, links de apoio e decisões..."
            minHeight="100px"
          />
        </div>

        {item ? (
          <section className="space-y-3 rounded-lg border border-primary/20 bg-primary/[0.025] p-3.5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-foreground">
                  <Target className="size-3.5 text-primary" /> Plano de execução
                </h3>
                <p className="mt-1 text-[11px] text-muted-foreground">O mesmo plano usado pelo Meu Dia e pelo Modo Foco.</p>
              </div>
              {focusPlanQuery.data ? <FocusPlanEditor date={localDateKey()} plan={focusPlanQuery.data} dark={false} /> : null}
            </div>
            {focusPlanQuery.isLoading ? (
              <p className="text-[11px] text-muted-foreground">Carregando plano...</p>
            ) : focusPlanQuery.data ? (
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="rounded-md border border-border bg-card px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Resultado esperado</p>
                  <p className="mt-1 line-clamp-2 text-xs font-medium text-foreground">{focusPlanQuery.data.objective}</p>
                </div>
                <div className="rounded-md border border-border bg-card px-3 py-2">
                  <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"><ListChecks className="size-3" /> Critérios</p>
                  <p className="mt-1 text-xs font-medium text-foreground">
                    {focusPlanQuery.data.completion_criteria.filter((criterion) => criterion.completed).length}/{focusPlanQuery.data.completion_criteria.length} verificados
                  </p>
                </div>
                <div className="rounded-md border border-border bg-card px-3 py-2 sm:col-span-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Próxima ação</p>
                  <p className="mt-1 line-clamp-2 text-xs text-foreground">{focusPlanQuery.data.next_action || "Nenhuma ação definida."}</p>
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-muted-foreground">Este trabalho ainda não possui um plano de execução.</p>
            )}
          </section>
        ) : null}

        {/* Etapa & Prioridade */}
        <div className="grid grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-foreground">Etapa</Label>
            <Select value={status} onValueChange={(value) => setStatus(value as WorkItemStatus)}>
              <SelectTrigger className="h-9 w-full rounded-lg border border-border bg-card px-3 text-xs text-foreground outline-none transition-colors focus:border-ring focus:ring-1 focus:ring-ring/30">
                <SelectValue placeholder="Selecione a etapa">
                  <span className="truncate text-xs text-foreground">{WORKFLOW_COLUMNS.find((c) => c.id === status)?.label ?? (status === "blocked" ? "Bloqueada" : status)}</span>
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {WORKFLOW_COLUMNS.map((column) => (
                  <SelectItem key={column.id} value={column.id}>
                    <span className="text-xs">{column.label}</span>
                  </SelectItem>
                ))}
                {status === "blocked" ? <SelectItem value="blocked" disabled>Bloqueada</SelectItem> : null}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-foreground">Prioridade</Label>
            <Select value={priority} onValueChange={(value) => setPriority(value as WorkItemPriority)}>
              <SelectTrigger className="h-9 w-full rounded-lg border border-border bg-card px-3 text-xs text-foreground outline-none transition-colors focus:border-ring focus:ring-1 focus:ring-ring/30">
                <SelectValue placeholder="Selecione a prioridade">
                  <div className="flex items-center gap-2">
                    <span className={cn("size-2 shrink-0 rounded-full", PRIORITY_META[priority].dotClassName)} />
                    <span className="truncate text-xs text-foreground">{PRIORITY_META[priority].label}</span>
                  </div>
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(PRIORITY_META) as WorkItemPriority[]).map((value) => (
                  <SelectItem key={value} value={value}>
                    <div className="flex items-center gap-2">
                      <span className={cn("size-2 shrink-0 rounded-full", PRIORITY_META[value].dotClassName)} />
                      <span>{PRIORITY_META[value].label}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Seleção de Equipe (se não for privada e houver equipes) */}
        {scope !== "personal" && teams.length > 0 ? (
          <div className="space-y-1.5 animate-in fade-in duration-200">
            <Label className="text-xs font-medium text-foreground">Equipe Responsável (Opcional)</Label>
            <Select
              value={teamId || (canUseGeneral ? "all" : undefined)}
              onValueChange={(val) => {
                if (val === "all") {
                  setTeamId("")
                  if (canUseGeneral) setScope("general")
                } else {
                  setTeamId(val)
                  setScope("team")
                }
              }}
            >
              <SelectTrigger className="h-9 w-full rounded-lg border border-border bg-card px-3 text-xs text-foreground outline-none transition-colors focus:border-ring focus:ring-1 focus:ring-ring/30">
                <SelectValue placeholder={canUseGeneral ? "Geral (Toda a empresa)" : "Escolha uma equipe"} />
              </SelectTrigger>
              <SelectContent>
                {canUseGeneral ? <SelectItem value="all">Geral (Toda a empresa)</SelectItem> : null}
                {teams.map((team) => (
                  <SelectItem key={team.id} value={String(team.id)}>
                    {team.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}

        {/* Prazo de Entrega */}
        <div className="space-y-1.5">
          <Label htmlFor="work-due-date" className="text-xs font-medium text-foreground">Prazo de Entrega</Label>
          <Input
            id="work-due-date"
            type="date"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
            className="h-9 w-full rounded-lg border border-border bg-card px-3 text-xs font-mono text-foreground outline-none transition-colors focus:border-ring focus:ring-1 focus:ring-ring/30"
          />
        </div>

        {/* Etiquetas */}
        <div className="space-y-1.5">
          <Label htmlFor="work-tag-input" className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
            <Tag className="size-3.5 text-muted-foreground" /> Etiquetas
            <span className="font-normal text-muted-foreground">(Opcional)</span>
          </Label>
          <div className="flex items-center gap-2">
            <Input
              id="work-tag-input"
              value={tagInput}
              onChange={(event) => setTagInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === ",") {
                  event.preventDefault()
                  addTag()
                }
              }}
              placeholder="Digite uma etiqueta e pressione Enter"
              className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-card px-3 text-xs text-foreground outline-none transition-colors focus:border-ring focus:ring-1 focus:ring-ring/30 placeholder:text-muted-foreground/50"
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={addTag}
              disabled={!tagInput.trim()}
              className="size-9 shrink-0 rounded-lg border-border"
              aria-label="Adicionar etiqueta"
            >
              <Plus className="size-3.5" />
            </Button>
          </div>
          {tags.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {tags.map((tag, index) => (
                <span
                  key={`${tag}-${index}`}
                  className="inline-flex max-w-full items-center gap-1 rounded-md border bg-muted/40 px-2 py-1 text-[11px] font-medium"
                  style={(() => {
                    const definition = tagDefinitions.find((candidate) => candidate.title.toLocaleLowerCase("pt-BR") === tag.toLocaleLowerCase("pt-BR"))
                    return definition ? { borderColor: definition.color, color: definition.color } : undefined
                  })()}
                >
                  <span className="max-w-48 truncate">{tag}</span>
                  <button
                    type="button"
                    onClick={() => setTags((current) => current.filter((_, currentIndex) => currentIndex !== index))}
                    className="rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={`Remover etiqueta ${tag}`}
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))}
            </div>
          ) : null}
          {tagDefinitions.length > 0 ? (
            <div className="space-y-1.5 pt-1">
              <span className="block text-[11px] text-muted-foreground">Etiquetas disponíveis</span>
              <div className="flex flex-wrap gap-1.5">
                {tagDefinitions.map((definition) => {
                  const selected = tags.some((tag) => tag.toLocaleLowerCase("pt-BR") === definition.title.toLocaleLowerCase("pt-BR"))
                  return (
                    <button
                      key={definition.id}
                      type="button"
                      onClick={() => toggleTag(definition.title)}
                      className={cn(
                        "rounded-md border px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        selected ? "bg-muted/70" : "bg-card hover:bg-muted/30",
                      )}
                      style={{ borderColor: definition.color, color: definition.color }}
                      aria-pressed={selected}
                    >
                      {definition.title}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}
          <p className="text-[11px] text-muted-foreground">Classifique a demanda para facilitar buscas e filtros no Kanban.</p>
        </div>

        {/* Atribuir a mim */}
        <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-border bg-card p-3 hover:bg-muted/15 transition-colors">
          <Checkbox checked={assignedToMe} onCheckedChange={(checked) => setAssignedToMe(checked === true)} />
          <div className="min-w-0">
            <span className="block text-xs font-semibold text-foreground">Atribuir a mim</span>
            <span className="block text-[11px] text-muted-foreground">Define você como responsável direto pela entrega desta demanda.</span>
          </div>
        </label>

        {/* Supervisor opcional */}
        <div className="space-y-1.5">
          <Label className="text-xs font-medium text-foreground">
            Supervisor <span className="font-normal text-muted-foreground">(Opcional)</span>
          </Label>
          <Select value={supervisorId || "none"} onValueChange={(value) => setSupervisorId(value === "none" ? "" : value)}>
            <SelectTrigger className="h-9 w-full rounded-lg border border-border bg-card px-3 text-xs text-foreground outline-none transition-colors focus:border-ring focus:ring-1 focus:ring-ring/30">
              <SelectValue placeholder="Sem supervisor" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Sem supervisor</SelectItem>
              {supervisors
                .filter((supervisor) => supervisor.id !== actorId)
                .map((supervisor) => (
                  <SelectItem key={supervisor.id} value={supervisor.id}>
                    {supervisor.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
          <p className="text-[11px] text-muted-foreground">
            Acompanhará a demanda sem assumir a execução.
          </p>
        </div>

        {/* Bloqueio / Impedimento */}
        {item && item.status !== "done" ? (
          <div className={cn(
            "rounded-lg border p-4 transition-colors",
            item.status === "blocked"
              ? "border-rose-300/80 bg-rose-50/60 dark:border-rose-900/80 dark:bg-rose-950/20"
              : "border-border bg-card",
          )}>
            {item.status === "blocked" ? (
              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <CircleAlert className="mt-0.5 size-4 shrink-0 text-rose-600 dark:text-rose-400" />
                  <div>
                    <p className="text-xs font-bold text-rose-800 dark:text-rose-200">Trabalho Bloqueado</p>
                    <p className="mt-1 text-xs text-rose-700/90 dark:text-rose-300/90">
                      {latestBlock?.reason || "O motivo do bloqueio não foi informado."}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full h-8 text-xs gap-1.5 cursor-pointer"
                  onClick={handleUnblock}
                  disabled={unblockMutation.isPending}
                >
                  {unblockMutation.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <LockOpen className="size-3.5" />}
                  Desbloquear e Devolver para A Fazer
                </Button>
              </div>
            ) : showBlockForm ? (
              <div className="space-y-3">
                <div>
                  <p className="text-xs font-bold text-foreground">Registrar Impedimento</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">Descreva claramente o motivo que impede o andamento desta tarefa.</p>
                </div>
                <Textarea
                  value={blockReason}
                  onChange={(event) => setBlockReason(event.target.value)}
                  placeholder="Ex.: Aguardando validação do time Fiscal para emissão da nota..."
                  className="min-h-20 w-full resize-y rounded-lg border border-border bg-card p-3 text-xs text-foreground outline-none transition-colors focus:border-ring focus:ring-1 focus:ring-ring/30 placeholder:text-muted-foreground/50"
                />
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setShowBlockForm(false)} className="h-8 text-xs">
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={handleBlock}
                    disabled={blockMutation.isPending}
                    className="h-8 text-xs gap-1.5 cursor-pointer"
                  >
                    {blockMutation.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <ShieldAlert className="size-3.5" />}
                    Confirmar Bloqueio
                  </Button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowBlockForm(true)}
                className="flex w-full items-center gap-3 text-left text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <ShieldAlert className="size-4 text-amber-500 shrink-0" />
                <div>
                  <span className="block text-xs font-semibold text-foreground">A demanda está impedida?</span>
                  <span className="block text-[11px] text-muted-foreground">Registre o bloqueio para que fique visível no fluxo e no painel.</span>
                </div>
              </button>
            )}
          </div>
        ) : null}

        {/* Histórico Recente */}
        {item ? (
          <div className="space-y-2.5 rounded-lg border border-border bg-card p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-foreground">
              <History className="size-3.5 text-muted-foreground" /> Histórico Recente
            </div>
            {activityQuery.isLoading ? (
              <p className="text-[10px] text-muted-foreground">Carregando histórico...</p>
            ) : activityQuery.data && activityQuery.data.length > 0 ? (
              <div className="space-y-2 border-l border-border pl-3">
                {activityQuery.data.slice(0, 5).map((activity) => (
                  <div
                    key={activity.id}
                    className="relative text-[11px] text-muted-foreground before:absolute before:-left-[15px] before:top-1.5 before:size-1 before:rounded-full before:bg-muted-foreground"
                  >
                    <span className="font-semibold text-foreground">
                      {activity.event_type === "task_status_changed"
                        ? `Etapa: ${activityStatusLabel(activity.from_status)} → ${activityStatusLabel(activity.to_status)}`
                        : activityLabel(activity.event_type)}
                    </span>
                    {activity.reason ? <span> — {activity.reason}</span> : null}
                    <span className="mt-0.5 block font-mono text-[10px] text-muted-foreground/80">
                      {new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(activity.created_at))}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-muted-foreground">Nenhuma atividade registrada ainda.</p>
            )}
          </div>
        ) : null}
      </div>

      {/* ── Footer ── */}
      <SheetFooter className="flex-row items-center justify-between border-t border-border bg-slate-50/60 px-6 py-3.5 dark:bg-muted/20">
        {item ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive h-8 px-2.5 text-xs gap-1.5 cursor-pointer"
            onClick={handleDelete}
            disabled={deleteMutation.isPending}
          >
            <Trash2 className="size-3.5" /> Excluir
          </Button>
        ) : <span />}

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="h-8 px-3 text-xs"
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={isSaving}
            className="h-8 px-3.5 gap-1.5 text-xs font-medium cursor-pointer shadow-2xs"
          >
            {isSaving ? <Loader2 className="size-3.5 animate-spin" /> : null}
            {item ? "Salvar Alterações" : "Criar Tarefa"}
          </Button>
        </div>
      </SheetFooter>
    </form>
  )
}

export function WorkItemEditor({ item, boardId, initialStatus, initialScope, allowedScopes, teams, tagDefinitions = [], statusCounts, open, onOpenChange }: WorkItemEditorProps) {
  const supervisorsQuery = useWorkSupervisors(open)

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 p-0 sm:max-w-xl shadow-2xl border-l border-border bg-card overflow-hidden" showCloseButton>
        <EditorForm item={item} boardId={boardId} initialStatus={initialStatus} initialScope={initialScope} allowedScopes={allowedScopes} teams={teams} tagDefinitions={tagDefinitions} statusCounts={statusCounts} supervisors={supervisorsQuery.data ?? []} onOpenChange={onOpenChange} />
      </SheetContent>
    </Sheet>
  )
}
