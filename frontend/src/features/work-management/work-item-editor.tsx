"use client"

import { useState, type FormEvent } from "react"
import {
  CircleAlert,
  CheckCircle2,
  FileCheck,
  History,
  ListChecks,
  LockOpen,
  Plus,
  RotateCcw,
  Send,
  ShieldAlert,
  Tag,
  Target,
  Trash2,
  X,
} from "lucide-react"
import { toast } from "sonner"

import { BareButton, Button } from "@/components/ui/button"
import { StatusBadge } from "@/components/ui/status-badge"
import { Checkbox } from "@/components/ui/checkbox"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { RichTextEditor } from "@/components/ui/rich-text-editor"
import { TagBadge, TagBadgeButton } from "@/components/ui/tag-badge"
import { useUserContext } from "@/context/UserContext"
import { useMyEffectiveAccess } from "@/hooks/use-organization"
import { cn } from "@/lib/utils"
import { FocusPlanEditor } from "./focus-plan-editor"
import { TaskChecklistPanel } from "./task-checklist-panel"
import { TaskExecutionPanel } from "./task-execution-panel"

import {
  useBlockWorkItem,
  useCreateWorkItem,
  useDeleteWorkItem,
  useDecideWorkItemApproval,
  useSubmitWorkItemReview,
  useTaskAssignees,
  useTaskResponsibilities,
  useUnblockWorkItem,
  useUpdateWorkItem,
  useWorkItemActivity,
  useWorkItemContext,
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
  supervisorsEnabled: boolean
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
    task_review_requested: "Enviada para revisão",
    task_approved: "Revisão aprovada",
    task_changes_requested: "Ajustes solicitados",
    task_reopened: "Revisão reaberta",
    task_responsibility_changed: "Responsabilidade alterada",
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

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase()
}

function EditorForm({ item, boardId, initialStatus, initialScope, allowedScopes, teams, tagDefinitions = [], statusCounts, supervisorsEnabled, onOpenChange }: EditorFormProps) {
  const { currentUser } = useUserContext()
  const accessQuery = useMyEffectiveAccess(Boolean(currentUser))
  const createMutation = useCreateWorkItem()
  const updateMutation = useUpdateWorkItem()
  const deleteMutation = useDeleteWorkItem()
  const reviewMutation = useSubmitWorkItemReview()
  const approvalMutation = useDecideWorkItemApproval()
  const blockMutation = useBlockWorkItem()
  const unblockMutation = useUnblockWorkItem()
  const activityQuery = useWorkItemActivity(item?.id ?? null)
  const contextQuery = useWorkItemContext(item?.id ?? null)
  const focusPlanQuery = useFocusPlan(item?.id ?? null)
  const actorId = currentUser?.db_id || currentUser?.id || ""
  const actorName = currentUser?.name || "Usuário"
  const actorAvatar = currentUser?.avatar
  const contextActionAllowed = (key: string) => contextQuery.data?.allowed_actions.find((action) => action.key === key)?.allowed === true
  const canEditItem = Boolean(
    !item
      ? currentUser?.is_superuser || accessQuery.data?.capabilities.includes("tasks.create")
      : contextQuery.data
        ? contextActionAllowed("edit_task")
        : false,
  )
  const isReadOnly = Boolean(item && !canEditItem)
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
  const [responsibilityId, setResponsibilityId] = useState(item?.responsibility_id ? String(item.responsibility_id) : "")
  const assignmentGrants = accessQuery.data?.grants?.filter((grant) => grant.capability === "tasks.assign") ?? []
  const canAssignByScope = assignmentGrants.length === 0 || assignmentGrants.some((grant) =>
    grant.scope === "company" || (grant.scope === "team" && Boolean(teamId) && String(grant.team_id) === String(teamId)),
  )
  const canAssign = Boolean(
    item
      ? contextActionAllowed("assign_task")
      : canEditItem && (currentUser?.is_superuser || (accessQuery.data?.capabilities.includes("tasks.assign") && canAssignByScope)),
  )
  const canApprove = Boolean(
    item
      ? contextActionAllowed("approve_review") || contextActionAllowed("reopen_review")
      : currentUser?.is_superuser || accessQuery.data?.capabilities.includes("tasks.approve"),
  )
  const [dueDate, setDueDate] = useState(item?.due_date ?? "")
  const [assignedToMe, setAssignedToMe] = useState(
    item ? item.assignees.some((assignee) => assignee.id === actorId) : true,
  )
  const [supervisorId, setSupervisorId] = useState(
    item?.assignees.find((assignee) => assignee.role === "supervisor")?.id ?? "",
  )
  const [assignedUserIds, setAssignedUserIds] = useState<string[]>(
    item?.assignees
      .filter((assignee) => assignee.role !== "supervisor" && assignee.id !== actorId)
      .map((assignee) => assignee.id) ?? [],
  )
  const supervisorsQuery = useWorkSupervisors(supervisorsEnabled, teamId || undefined)
  const supervisors = supervisorsQuery.data ?? []
  const assigneesQuery = useTaskAssignees(canAssign, teamId || undefined)
  const responsibilitiesQuery = useTaskResponsibilities(Boolean(item || canEditItem), teamId || undefined)
  const responsibilities = responsibilitiesQuery.data ?? []
  const assigneeOptions = (() => {
    const byId = new Map<string, WorkItemAssignee>()
    for (const assignee of assigneesQuery.data ?? []) byId.set(assignee.id, assignee)
    for (const assignee of item?.assignees ?? []) {
      if (assignee.role !== "supervisor" && assignee.id !== actorId && !byId.has(assignee.id)) {
        byId.set(assignee.id, assignee)
      }
    }
    return [...byId.values()]
  })()
  const otherAssigneeOptions = assigneeOptions.filter((assignee) => assignee.id !== actorId)
  const [tags, setTags] = useState(item?.tags ?? [])
  const [requiresEvidence, setRequiresEvidence] = useState(item?.requires_evidence ?? false)
  const [waitingThirdPartyEntity, setWaitingThirdPartyEntity] = useState(item?.waiting_third_party_entity ?? "")
  const [evidenceText, setEvidenceText] = useState(item?.evidence_text ?? "")
  const [evidenceUrl, setEvidenceUrl] = useState(item?.evidence_url ?? "")
  const [evidenceProtocol, setEvidenceProtocol] = useState(item?.evidence_protocol ?? "")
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
    if (!canEditItem) {
      toast.error("Você tem acesso de consulta a este trabalho.")
      return
    }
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

    const self: WorkItemAssignee[] = assignedToMe && actorId
      ? [{ id: actorId, name: actorName, avatar: actorAvatar, role: "primary" }]
      : []
    const selectedAssignees = assigneeOptions.filter((assignee) => assignedUserIds.includes(assignee.id))
      .map((assignee) => ({ ...assignee, role: assignee.role === "supervisor" ? "collaborator" : (assignee.role ?? "collaborator") }))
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
      responsibility_id: responsibilityId ? Number(responsibilityId) : null,
      tags,
      assignees: [...selectedAssignees, ...self, ...supervisorAssignee],
      subtasks: item?.subtasks ?? [],
      requires_evidence: requiresEvidence || status === "waiting_third_party",
      waiting_third_party_entity: waitingThirdPartyEntity.trim() || undefined,
      evidence_text: evidenceText.trim() || undefined,
      evidence_url: evidenceUrl.trim() || undefined,
      evidence_protocol: evidenceProtocol.trim() || undefined,
      expected_version: item?.version,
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
    if (!item || !window.confirm(`Arquivar “${item.title}”? O histórico será preservado e poderá ser restaurado.`)) return
    try {
      await deleteMutation.mutateAsync(item.id)
      toast.success("Trabalho arquivado.")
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
      toast.success("Trabalho desbloqueado e devolvido ao estado anterior.")
      onOpenChange(false)
    } catch {
      toast.error("Não foi possível remover o bloqueio.")
    }
  }

  const handleSubmitReview = async () => {
    if (!item || !canEditItem) return
    try {
      await reviewMutation.mutateAsync(item.id)
      toast.success("Trabalho enviado para revisão.")
    } catch {
      toast.error("Não foi possível enviar o trabalho para revisão.")
    }
  }

  const handleApprovalDecision = async (decision: "approve" | "changes_requested" | "reopen") => {
    if (!item) return
    const reason = decision === "changes_requested"
      ? window.prompt("Descreva os ajustes necessários:")
      : undefined
    if (decision === "changes_requested" && reason === null) return
    try {
      await approvalMutation.mutateAsync({ id: item.id, decision, reason: reason ?? undefined })
      toast.success(
        decision === "approve"
          ? "Trabalho aprovado."
          : decision === "reopen"
            ? "Trabalho reaberto."
            : "Ajustes solicitados.",
      )
    } catch {
      toast.error("Não foi possível registrar a decisão.")
    }
  }

  const latestBlock = activityQuery.data?.find((activity) => activity.event_type === "task_blocked")

  return (
    <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col bg-white dark:bg-[#131316]">
      {/* ── Dialog/Sheet Header: Amarelo suave quando for privada ── */}
      <div
        className={cn(
          "shrink-0 border-b px-4 py-4 transition-colors duration-300 sm:px-6",
          isPrivate
            ? "border-amber-200/90 bg-amber-100/75 dark:border-amber-900/60 dark:bg-amber-950/40"
            : "border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]",
        )}
      >
        <SheetHeader className="p-0">
          <div className="flex flex-wrap items-start justify-between gap-3 pr-11 sm:items-center sm:gap-4">
            <div className="min-w-0 flex-1 basis-56">
              <SheetTitle
                className={cn(
                  "text-sm font-semibold tracking-tight truncate transition-colors",
                  isPrivate ? "text-amber-950 dark:text-amber-100" : "text-foreground",
                )}
              >
                {item ? "Detalhes da Tarefa" : "Nova Tarefa"}
              </SheetTitle>
              <SheetDescription
                className={cn(
                  "mt-0.5 text-xs transition-colors",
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
                  : "border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] text-foreground hover:bg-zinc-50 dark:hover:bg-[#18181b]",
              )}
            >
              <Switch
                checked={isPrivate}
                disabled={isReadOnly}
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

      {isReadOnly ? (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-[11px] text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200 sm:px-6">
          Você tem acesso de consulta a este trabalho. A edição está bloqueada pela sua função.
        </div>
      ) : null}

      {/* ── Form Body ── */}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain bg-white dark:bg-[#131316] px-4 py-4 sm:px-6 sm:py-5">
        {/* Título */}
        <div className="space-y-1.5">
          <Label htmlFor="work-title" className="text-xs font-medium text-foreground">
            O que precisa ser entregue?
          </Label>
          <Input
            id="work-title"
            value={title}
            disabled={isReadOnly}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Ex.: Aprovar orçamento de fornecedor"
            autoFocus
            className="h-9 w-full rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] px-3 text-sm text-foreground outline-none transition-colors focus:border-ring focus:ring-1 focus:ring-ring/30 placeholder:text-muted-foreground/50"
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
            disabled={isReadOnly}
            onChange={(val) => setDescription(val)}
            placeholder="Critérios de aceite, links de apoio e decisões..."
            minHeight="100px"
          />
        </div>

        {item ? (
          <section className="space-y-3 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.03] p-3.5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <Target className="size-3.5 text-indigo-600 dark:text-indigo-400" /> Plano de execução
                </h3>
                <p className="mt-1 text-[11px] text-muted-foreground">O mesmo plano usado pelo Meu Dia e pelo Modo Foco.</p>
              </div>
              {focusPlanQuery.data ? <FocusPlanEditor date={localDateKey()} plan={focusPlanQuery.data} dark={false} /> : null}
            </div>
            {focusPlanQuery.isLoading ? (
              <p className="text-[11px] text-muted-foreground">Carregando plano...</p>
            ) : focusPlanQuery.data ? (
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] px-3 py-2">
                  <p className="text-[11px] font-medium text-muted-foreground">Resultado esperado</p>
                  <p className="mt-1 line-clamp-2 text-xs font-medium text-foreground">{focusPlanQuery.data.objective}</p>
                </div>
                <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] px-3 py-2">
                  <p className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground"><ListChecks className="size-3" /> Critérios</p>
                  <p className="mt-1 text-xs font-medium font-mono tabular-nums text-foreground">
                    {focusPlanQuery.data.completion_criteria.filter((criterion) => criterion.completed).length}/{focusPlanQuery.data.completion_criteria.length} verificados
                  </p>
                </div>
                <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] px-3 py-2 sm:col-span-2">
                  <p className="text-[11px] font-medium text-muted-foreground">Próxima ação</p>
                  <p className="mt-1 line-clamp-2 text-xs text-foreground">{focusPlanQuery.data.next_action || "Nenhuma ação definida."}</p>
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-muted-foreground">Este trabalho ainda não possui um plano de execução.</p>
            )}
          </section>
        ) : null}

        {item ? <TaskChecklistPanel taskId={item.id} expectedVersion={contextQuery.data?.task_version ?? item.version} canEdit={canEditItem} dependencies={contextQuery.data?.dependencies} /> : null}

        {item ? <TaskExecutionPanel taskId={item.id} canEdit={canEditItem} /> : null}

        {/* Etapa & Prioridade */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-foreground">Etapa</Label>
            <Select value={status} onValueChange={(value) => setStatus(value as WorkItemStatus)} disabled={isReadOnly}>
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
            <Select value={priority} onValueChange={(value) => setPriority(value as WorkItemPriority)} disabled={isReadOnly}>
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
              disabled={isReadOnly}
              onValueChange={(val) => {
                if (val === "all") {
                  setTeamId("")
                  setResponsibilityId("")
                  if (canUseGeneral) setScope("general")
                } else {
                  setTeamId(val)
                  setResponsibilityId("")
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

        {/* Responsabilidade operacional */}
        <div className="space-y-1.5">
          <Label className="text-xs font-medium text-foreground">Responsabilidade <span className="font-normal text-muted-foreground">(Opcional)</span></Label>
          <Select
            value={responsibilityId || "none"}
            onValueChange={(value) => setResponsibilityId(value === "none" ? "" : value)}
            disabled={isReadOnly || responsibilitiesQuery.isLoading}
          >
            <SelectTrigger className="h-9 w-full rounded-lg border border-border bg-card px-3 text-xs text-foreground outline-none transition-colors focus:border-ring focus:ring-1 focus:ring-ring/30">
              <SelectValue placeholder="Sem responsabilidade" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Sem responsabilidade</SelectItem>
              {responsibilities.map((responsibility) => (
                <SelectItem key={responsibility.id} value={String(responsibility.id)}>
                  {responsibility.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-[11px] text-muted-foreground">
            Identifica o trabalho executado e ajuda a distribuir ou cobrir a demanda.
            {teamId ? " A lista combina responsabilidades do time e responsabilidades gerais." : " Selecione uma equipe para filtrar responsabilidades específicas."}
          </p>
        </div>

        {/* Atividades Externas & Evidências */}
        <div className="card-surface-elevated rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-0.5">
              <Label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <FileCheck className="size-3.5 text-amber-500" />
                Dependência Externa / Registro de Evidência
              </Label>
              <p className="text-[11px] text-muted-foreground">
                Exige comprovante ou protocolo para conclusão (contabilidade, bancos, despachantes).
              </p>
            </div>
            <Switch
              checked={requiresEvidence || status === "waiting_third_party"}
              disabled={isReadOnly || status === "waiting_third_party"}
              onCheckedChange={(checked) => setRequiresEvidence(checked)}
            />
          </div>

          {(requiresEvidence || status === "waiting_third_party") && (
            <div className="space-y-2.5 pt-1">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">Entidade / Terceiro</Label>
                  <Input
                    placeholder="Ex: Contabilidade, Banco, Despachante"
                    value={waitingThirdPartyEntity}
                    disabled={isReadOnly}
                    onChange={(e) => setWaitingThirdPartyEntity(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">Protocolo / Identificador</Label>
                  <Input
                    placeholder="Ex: PROTO-2026-08819"
                    value={evidenceProtocol}
                    disabled={isReadOnly}
                    onChange={(e) => setEvidenceProtocol(e.target.value)}
                    className="h-9 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Link do Comprovante / Anexo (Opcional)</Label>
                <Input
                  placeholder="https://..."
                  value={evidenceUrl}
                  disabled={isReadOnly}
                  onChange={(e) => setEvidenceUrl(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Parecer / Comentário da Evidência</Label>
                <Textarea
                  placeholder="Descreva o retorno ou comprovação recebida do terceiro..."
                  value={evidenceText}
                  disabled={isReadOnly}
                  onChange={(e) => setEvidenceText(e.target.value)}
                  className="min-h-[60px] text-xs resize-none"
                />
              </div>

              {item?.evidence_registered_by && (
                <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
                  ✓ Evidência registrada por {item.evidence_registered_by} em {item.evidence_registered_at ? new Date(item.evidence_registered_at).toLocaleString("pt-BR") : "data recente"}.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Prazo de Entrega */}
        <div className="space-y-1.5">
          <Label htmlFor="work-due-date" className="text-xs font-medium text-foreground">Prazo de Entrega</Label>
          <Input
            id="work-due-date"
            type="date"
            value={dueDate}
            disabled={isReadOnly}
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
              disabled={isReadOnly}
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
              disabled={isReadOnly || !tagInput.trim()}
              className="size-11 sm:size-10 shrink-0 rounded-lg border-border"
              aria-label="Adicionar etiqueta"
            >
              <Plus className="size-3.5" />
            </Button>
          </div>
          {tags.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {tags.map((tag, index) => (
                <TagBadge
                  key={`${tag}-${index}`}
                  color={tagDefinitions.find((candidate) => candidate.title.toLocaleLowerCase("pt-BR") === tag.toLocaleLowerCase("pt-BR"))?.color}
                  className="max-w-full px-2 py-1 text-[11px]"
                >
                  <span className="max-w-48 truncate">{tag}</span>
                  <BareButton
                    type="button"
                    onClick={() => setTags((current) => current.filter((_, currentIndex) => currentIndex !== index))}
                    disabled={isReadOnly}
                    className="rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={`Remover etiqueta ${tag}`}
                  >
                    <X className="size-3" />
                  </BareButton>
                </TagBadge>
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
                    <TagBadgeButton
                      key={definition.id}
                      onClick={() => toggleTag(definition.title)}
                      disabled={isReadOnly}
                      color={definition.color}
                      className={cn(
                        "px-2 py-1 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        selected ? "font-semibold ring-1 ring-current/20" : "hover:brightness-95",
                      )}
                      aria-pressed={selected}
                    >
                      {definition.title}
                    </TagBadgeButton>
                  )
                })}
              </div>
            </div>
          ) : null}
          <p className="text-[11px] text-muted-foreground">Classifique a demanda para facilitar buscas e filtros no Kanban.</p>
        </div>

        {/* Atribuir a mim */}
        <label className={cn("flex items-center gap-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-3 transition-colors", !isReadOnly && "cursor-pointer hover:bg-zinc-50 dark:hover:bg-[#18181b]")}>
          <Checkbox checked={assignedToMe} disabled={isReadOnly} onCheckedChange={(checked) => setAssignedToMe(checked === true)} />
          <div className="min-w-0">
            <span className="block text-xs font-semibold text-foreground">Atribuir a mim</span>
            <span className="block text-[11px] text-muted-foreground">Define você como responsável direto pela entrega desta demanda.</span>
          </div>
        </label>

        {/* Distribuição para outras pessoas: somente supervisão autorizada */}
        {canAssign ? (
          <div className="card-surface-elevated space-y-2 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-3">
            <div>
              <p className="text-xs font-semibold text-foreground">Distribuir para</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">Escolha uma ou mais pessoas do time para executar esta demanda.</p>
            </div>
            {assigneesQuery.isLoading ? (
              <p className="flex items-center gap-2 text-[11px] text-muted-foreground"><Spinner size="xs" variant="muted" /> Carregando pessoas elegíveis...</p>
            ) : otherAssigneeOptions.length > 0 ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {otherAssigneeOptions.map((assignee) => (
                  <label key={assignee.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] px-3 py-2 text-xs transition-colors hover:bg-zinc-100/70 dark:hover:bg-zinc-800/60">
                    <Checkbox
                      checked={assignedUserIds.includes(assignee.id)}
                      onCheckedChange={(checked) => setAssignedUserIds((current) => checked === true ? [...new Set([...current, assignee.id])] : current.filter((id) => id !== assignee.id))}
                    />
                    <Avatar className="size-5 shrink-0">
                      <AvatarImage src={assignee.avatar} alt={assignee.name} />
                      <AvatarFallback className="text-[9px] font-semibold">{getInitials(assignee.name)}</AvatarFallback>
                    </Avatar>
                    <span className="min-w-0 truncate">{assignee.name}</span>
                  </label>
                ))}
              </div>
            ) : (
              <p className="rounded-lg border border-dashed border-zinc-200/80 dark:border-zinc-800/80 p-3 text-[11px] text-muted-foreground">Nenhuma outra pessoa elegível foi encontrada para este time.</p>
            )}
            <p className="text-[11px] text-muted-foreground">A distribuição exige autoridade de supervisão e fica registrada no histórico.</p>
          </div>
        ) : item?.assignees.some((assignee) => assignee.id !== actorId && assignee.role !== "supervisor") ? (
          <div className="card-surface-elevated space-y-2 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] p-3">
            <p className="text-xs font-semibold text-foreground">Responsáveis adicionais</p>
            <div className="flex flex-wrap gap-1.5">
              {item.assignees.filter((assignee) => assignee.id !== actorId && assignee.role !== "supervisor").map((assignee) => (
                <TagBadge key={assignee.id}>
                  <Avatar className="size-4 shrink-0">
                    <AvatarImage src={assignee.avatar} alt={assignee.name} />
                    <AvatarFallback className="text-[7px] font-semibold">{getInitials(assignee.name)}</AvatarFallback>
                  </Avatar>
                  {assignee.name}
                </TagBadge>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground">Você pode acompanhar a demanda, mas não tem autoridade para redistribuí-la.</p>
          </div>
        ) : null}

        {/* Supervisor opcional */}
        <div className="space-y-1.5">
          <Label className="text-xs font-medium text-foreground">
            Supervisor <span className="font-normal text-muted-foreground">(Opcional)</span>
          </Label>
          <Select
            value={supervisorId || "none"}
            onValueChange={(value) => setSupervisorId(value === "none" ? "" : value)}
            disabled={!canAssign}
          >
            <SelectTrigger className="h-9 w-full rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] px-3 text-xs text-foreground outline-none transition-colors focus:border-ring focus:ring-1 focus:ring-ring/30">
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
            {canAssign
              ? "Acompanhará a demanda sem assumir a execução."
              : "Apenas pessoas com a capacidade de distribuição podem definir um supervisor."}
          </p>
        </div>

        {/* Bloqueio / Impedimento */}
        {item && item.status !== "done" ? (
          <div className={cn(
            "rounded-xl border p-4 transition-colors",
            item.status === "blocked"
              ? "border-rose-500/30 bg-rose-500/5"
              : "border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316]",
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
                  disabled={isReadOnly || unblockMutation.isPending}
                >
                  {unblockMutation.isPending ? <Spinner size="xs" variant="current" /> : <LockOpen className="size-3.5" />}
                  Desbloquear e devolver ao estado anterior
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
                  disabled={isReadOnly}
                  onChange={(event) => setBlockReason(event.target.value)}
                  placeholder="Ex.: Aguardando validação do time Fiscal para emissão da nota..."
                  className="min-h-20 w-full resize-y rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-3 text-xs text-foreground outline-none transition-colors focus:border-ring focus:ring-1 focus:ring-ring/30 placeholder:text-muted-foreground/50"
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
                    disabled={isReadOnly || blockMutation.isPending}
                    className="h-8 text-xs gap-1.5 cursor-pointer"
                  >
                    {blockMutation.isPending ? <Spinner size="xs" variant="current" /> : <ShieldAlert className="size-3.5" />}
                    Confirmar Bloqueio
                  </Button>
                </div>
              </div>
            ) : (
              <BareButton
                type="button"
                onClick={() => setShowBlockForm(true)}
                disabled={isReadOnly}
                className="flex w-full items-center gap-3 text-left text-muted-foreground hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
              >
                <ShieldAlert className="size-4 text-amber-500 shrink-0" />
                <div>
                  <span className="block text-xs font-semibold text-foreground">A demanda está impedida?</span>
                  <span className="block text-[11px] text-muted-foreground">Registre o bloqueio para que fique visível no fluxo e no painel.</span>
                </div>
              </BareButton>
            )}
          </div>
        ) : null}

        {/* Revisão da supervisão: decisão separada da etapa Kanban */}
        {item ? (
          <div className="card-surface-elevated space-y-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-4 text-primary" />
                <div>
                  <p className="text-xs font-semibold text-foreground">Revisão da supervisão</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">Aprovação é independente da coluna do Kanban.</p>
                </div>
              </div>
              <StatusBadge size="xs" status={item.approval_state === "approved" ? "approved" : item.approval_state === "pending" ? "pending" : item.approval_state === "changes_requested" ? "changes_requested" : item.approval_state === "reopened" ? "reopened" : "not_required"}>
                {item.approval_state === "pending"
                  ? "Aguardando"
                  : item.approval_state === "approved"
                    ? "Aprovado"
                    : item.approval_state === "changes_requested"
                      ? "Ajustes"
                      : item.approval_state === "reopened"
                        ? "Reaberto"
                        : "Não solicitado"}
              </StatusBadge>
            </div>
            {item.approval_reason ? <p className="text-[11px] text-muted-foreground">{item.approval_reason}</p> : null}
            <div className="flex flex-wrap gap-2">
              {canEditItem && (!item.approval_state || item.approval_state === "not_required" || item.approval_state === "changes_requested" || item.approval_state === "reopened") ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleSubmitReview}
                  disabled={reviewMutation.isPending}
                  className="h-8 gap-1.5 text-xs"
                >
                  {reviewMutation.isPending ? <Spinner size="xs" variant="current" /> : <Send className="size-3.5" />}
                  Enviar para revisão
                </Button>
              ) : null}
              {item.approval_state === "pending" && canApprove ? (
                <>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleApprovalDecision("approve")}
                    disabled={approvalMutation.isPending}
                    className="h-8 gap-1.5 text-xs"
                  >
                    {approvalMutation.isPending ? <Spinner size="xs" variant="current" /> : <CheckCircle2 className="size-3.5" />}
                    Aprovar
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleApprovalDecision("changes_requested")}
                    disabled={approvalMutation.isPending}
                    className="h-8 gap-1.5 text-xs"
                  >
                    Solicitar ajustes
                  </Button>
                </>
              ) : null}
              {item.approval_state === "approved" && canApprove ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleApprovalDecision("reopen")}
                  disabled={approvalMutation.isPending}
                  className="h-8 gap-1.5 text-xs"
                >
                  <RotateCcw className="size-3.5" /> Reabrir revisão
                </Button>
              ) : null}
            </div>
            {item.approval_state === "pending" && !canApprove ? (
              <p className="text-[11px] text-muted-foreground">A decisão ficará disponível para a supervisão autorizada.</p>
            ) : null}
          </div>
        ) : null}

        {/* Histórico Recente */}
        {item ? (
          <div className="card-surface-elevated space-y-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <History className="size-3.5 text-muted-foreground" /> Histórico Recente
            </div>
            {activityQuery.isLoading ? (
              <p className="text-[10px] text-muted-foreground">Carregando histórico...</p>
            ) : activityQuery.data && activityQuery.data.length > 0 ? (
              <div className="space-y-2 border-l border-zinc-200/80 dark:border-zinc-800/80 pl-3">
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
                    <span className="mt-0.5 block font-mono tabular-nums text-[10px] text-muted-foreground/80">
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
      <SheetFooter className="shrink-0 flex-row flex-wrap items-center justify-between border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b] px-4 py-3.5 sm:px-6">
        {item && !isReadOnly ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive h-8 px-2.5 text-xs gap-1.5 cursor-pointer"
            onClick={handleDelete}
            disabled={deleteMutation.isPending}
          >
            <Trash2 className="size-3.5" /> Arquivar
          </Button>
        ) : <span />}

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="px-3"
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={isSaving || isReadOnly}
            className="px-3.5"
          >
            {isSaving ? <Spinner size="xs" variant="current" /> : null}
            {item ? (isReadOnly ? "Somente visualização" : "Salvar Alterações") : "Criar Tarefa"}
          </Button>
        </div>
      </SheetFooter>
    </form>
  )
}

export function WorkItemEditor({ item, boardId, initialStatus, initialScope, allowedScopes, teams, tagDefinitions = [], statusCounts, open, onOpenChange }: WorkItemEditorProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 p-0 sm:max-w-xl shadow-2xl border-l border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] overflow-hidden" showCloseButton>
        <EditorForm item={item} boardId={boardId} initialStatus={initialStatus} initialScope={initialScope} allowedScopes={allowedScopes} teams={teams} tagDefinitions={tagDefinitions} statusCounts={statusCounts} supervisorsEnabled={open} onOpenChange={onOpenChange} />
      </SheetContent>
    </Sheet>
  )
}
