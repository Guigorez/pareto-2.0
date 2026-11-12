"use client"

import { Fragment, useState } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import {
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleAlert,
  Clock3,
  Copy,
  Database,
  Filter,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  UserRound,
  XCircle,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { BareButton, Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { PERMISSIONS } from "@/config/permissions"
import { useRBAC } from "@/hooks/useRBAC"
import api from "@/services/api"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

type JsonObject = Record<string, unknown>

interface AuditEvent {
  id: number
  occurred_at: string
  actor_type: string
  actor_id: string | null
  actor_name_snapshot: string | null
  action: string
  entity_type: string
  entity_id: string | null
  entity_label_snapshot: string | null
  outcome: "success" | "denied" | "failed" | string
  reason: string | null
  changes: JsonObject | null
  metadata: JsonObject | null
  source_client: string
  request_id: string | null
  deployment_sha: string | null
  created_at: string
}

interface AuditPage {
  items: AuditEvent[]
  next_cursor: number | null
}

interface AuditFilters {
  action: string
  actor_type: string
  outcome: string
  request_id: string
}

const initialFilters: AuditFilters = {
  action: "",
  actor_type: "",
  outcome: "",
  request_id: "",
}

const dateFormatter = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
})

function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : dateFormatter.format(date)
}

function formatJson(value: JsonObject | null) {
  if (!value || Object.keys(value).length === 0) return "Sem detalhes adicionais"
  return JSON.stringify(value, null, 2)
}

function outcomeMeta(outcome: AuditEvent["outcome"]) {
  if (outcome === "success") {
    return {
      label: "Sucesso",
      className: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
      icon: CheckCircle2,
    }
  }
  if (outcome === "denied") {
    return {
      label: "Negado",
      className: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
      icon: ShieldAlert,
    }
  }
  return {
    label: "Falhou",
    className: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
    icon: XCircle,
  }
}

function actorMeta(actorType: string) {
  if (actorType === "agent") return { label: "Agente IA", icon: Bot }
  if (actorType === "system" || actorType === "cron") {
    return { label: actorType === "cron" ? "Rotina Cron" : "Sistema", icon: Database }
  }
  return { label: actorType === "integration" ? "Integração" : "Usuário", icon: UserRound }
}

export function AuditSettings() {
  const { hasPermission } = useRBAC()
  const canView = hasPermission(PERMISSIONS.PAGE_SYSTEM_AUDIT)
  const [filters, setFilters] = useState<AuditFilters>(initialFilters)
  const [beforeId, setBeforeId] = useState<number | undefined>()
  const [cursorHistory, setCursorHistory] = useState<Array<number | undefined>>([])
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const hasActiveFilters = Object.values(filters).some(Boolean)

  const eventsQuery = useQuery({
    queryKey: ["audit-events", filters, beforeId],
    enabled: canView,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const params: Record<string, string | number> = { limit: 50 }
      if (beforeId !== undefined) params.before_id = beforeId
      if (filters.action) params.action = filters.action
      if (filters.actor_type) params.actor_type = filters.actor_type
      if (filters.outcome) params.outcome = filters.outcome
      if (filters.request_id) params.request_id = filters.request_id
      return (await api.get<AuditPage>("/audit/events", { params })).data
    },
  })

  const updateFilter = (key: keyof AuditFilters, value: string) => {
    setFilters((current) => ({ ...current, [key]: value }))
    setBeforeId(undefined)
    setCursorHistory([])
    setExpandedId(null)
  }

  const resetFilters = () => {
    setFilters(initialFilters)
    setBeforeId(undefined)
    setCursorHistory([])
    setExpandedId(null)
  }

  const handleCopyRequestId = (requestId: string) => {
    navigator.clipboard.writeText(requestId)
    setCopiedId(requestId)
    toast.success("Request ID copiado para a área de transferência.")
    setTimeout(() => setCopiedId(null), 2000)
  }

  const goNext = () => {
    const nextCursor = eventsQuery.data?.next_cursor
    if (nextCursor == null) return
    setCursorHistory((history) => [...history, beforeId])
    setBeforeId(nextCursor)
    setExpandedId(null)
  }

  const goPrevious = () => {
    if (cursorHistory.length === 0) return
    const previous = cursorHistory[cursorHistory.length - 1]
    setCursorHistory((history) => history.slice(0, -1))
    setBeforeId(previous)
    setExpandedId(null)
  }

  if (!canView) {
    return (
      <section className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-5 text-foreground">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <h2 className="font-semibold text-sm">Acesso à Auditoria Restrito</h2>
            <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
              Esta área exige a permissão Sistema / Auditoria. Solicite acesso ao administrador da sua organização.
            </p>
          </div>
        </div>
      </section>
    )
  }

  const events = eventsQuery.data?.items ?? []

  return (
    <section className="card-surface-elevated space-y-5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-base font-semibold tracking-tight text-foreground">
              Auditoria do Sistema
            </h2>
            <Badge variant="outline" className="gap-1.5 text-[11px] font-medium border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] text-muted-foreground">
              <ShieldAlert className="size-3" /> Somente leitura
            </Badge>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Trilha de auditoria imutável registrando alterações em entidades sensíveis, origens de chamada e atores.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => eventsQuery.refetch()}
          disabled={eventsQuery.isFetching}
          className="gap-2 h-8 shrink-0"
        >
          {eventsQuery.isFetching ? <Spinner size="sm" variant="current" /> : <RefreshCw className="size-3.5" />}
          Atualizar
        </Button>
      </div>

      {/* Structured Filter Bar */}
      <div className="card-surface-elevated rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
            <Filter className="size-3.5 text-muted-foreground" />
            Filtros de Trilha
          </span>
          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={resetFilters}
              className="h-8 text-xs text-muted-foreground hover:text-foreground gap-1 px-2"
            >
              <RotateCcw className="size-3" />
              Limpar filtros
            </Button>
          )}
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-muted-foreground">
              Ação
            </label>
            <Input
              value={filters.action}
              onChange={(event) => updateFilter("action", event.target.value)}
              placeholder="ex: finance.posting_updated"
              className="h-8 text-xs bg-white dark:bg-[#131316]"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-muted-foreground">
              Tipo de Ator
            </label>
            <Select
              value={filters.actor_type || "__all__"}
              onValueChange={(value) => updateFilter("actor_type", value === "__all__" ? "" : value)}
            >
              <SelectTrigger className="h-8 w-full text-xs bg-white dark:bg-[#131316]">
                <SelectValue placeholder="Todos os atores" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__" className="text-xs">Todos os atores</SelectItem>
                <SelectItem value="user" className="text-xs">Usuário</SelectItem>
                <SelectItem value="agent" className="text-xs">Agente IA</SelectItem>
                <SelectItem value="system" className="text-xs">Sistema</SelectItem>
                <SelectItem value="cron" className="text-xs">Rotina Cron</SelectItem>
                <SelectItem value="integration" className="text-xs">Integração</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-muted-foreground">
              Resultado
            </label>
            <Select
              value={filters.outcome || "__all__"}
              onValueChange={(value) => updateFilter("outcome", value === "__all__" ? "" : value)}
            >
              <SelectTrigger className="h-8 w-full text-xs bg-white dark:bg-[#131316]">
                <SelectValue placeholder="Todos os resultados" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__" className="text-xs">Todos os resultados</SelectItem>
                <SelectItem value="success" className="text-xs">Sucesso</SelectItem>
                <SelectItem value="denied" className="text-xs">Negado</SelectItem>
                <SelectItem value="failed" className="text-xs">Falhou</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-muted-foreground">
              Request ID
            </label>
            <Input
              value={filters.request_id}
              onChange={(event) => updateFilter("request_id", event.target.value)}
              placeholder="UUID ou ID da requisição"
              className="h-8 text-xs font-mono bg-white dark:bg-[#131316]"
            />
          </div>
        </div>
      </div>

      {eventsQuery.isError ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/20 bg-rose-500/10 p-4 text-sm text-foreground">
          <span className="inline-flex items-center gap-2 text-rose-600 dark:text-rose-400">
            <CircleAlert className="size-4" /> Não foi possível carregar a lista de eventos.
          </span>
          <Button type="button" variant="outline" size="sm" onClick={() => eventsQuery.refetch()}>
            Tentar novamente
          </Button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
          <Table>
            <TableHeader>
              <TableRow className="bg-zinc-50/70 dark:bg-zinc-900/40 border-b border-zinc-200/80 dark:border-zinc-800/80 hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40">
                <TableHead className="w-[220px] text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Ação / Evento</TableHead>
                <TableHead className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Ator</TableHead>
                <TableHead className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Entidade</TableHead>
                <TableHead className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Resultado</TableHead>
                <TableHead className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Quando</TableHead>
                <TableHead className="text-right text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Request ID</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {eventsQuery.isPending ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-32 text-center text-muted-foreground">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Spinner size="md" variant="muted" />
                      <span className="text-xs">Carregando eventos de auditoria...</span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : events.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-32 text-center text-muted-foreground">
                    <div className="flex flex-col items-center justify-center gap-1">
                      <Search className="size-5 text-muted-foreground/60 mb-1" />
                      <p className="text-xs font-medium text-foreground">Nenhum evento encontrado</p>
                      <p className="text-[11px]">Tente redefinir os filtros acima.</p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                events.map((event) => {
                  const outcome = outcomeMeta(event.outcome)
                  const actor = actorMeta(event.actor_type)
                  const OutcomeIcon = outcome.icon
                  const ActorIcon = actor.icon
                  const expanded = expandedId === event.id
                  const isCopied = copiedId === event.request_id

                  return (
                    <Fragment key={event.id}>
                      <TableRow className={cn("transition-colors", expanded && "bg-muted/30")}>
                        <TableCell>
                          <BareButton
                            type="button"
                            onClick={() => setExpandedId(expanded ? null : event.id)}
                            className="group flex items-center gap-1.5 text-left font-semibold text-foreground hover:text-primary transition-colors"
                            aria-expanded={expanded}
                          >
                            {expanded ? (
                              <ChevronUp className="size-3.5 text-muted-foreground shrink-0" />
                            ) : (
                              <ChevronDown className="size-3.5 text-muted-foreground shrink-0 group-hover:text-primary" />
                            )}
                            <div>
                              <span className="block text-xs font-mono text-foreground group-hover:text-primary">
                                {event.action}
                              </span>
                              <span className="text-[10px] font-normal text-muted-foreground">
                                {expanded ? "Ocultar detalhes" : "Ver payload e diff"}
                              </span>
                            </div>
                          </BareButton>
                        </TableCell>
                        <TableCell>
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                            <ActorIcon className="size-3.5 text-muted-foreground" />
                            <span>{event.actor_name_snapshot || actor.label}</span>
                          </span>
                          {event.actor_id && (
                            <span className="mt-0.5 block text-[10px] font-mono text-muted-foreground">{event.actor_id}</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <span className="block text-xs font-medium text-foreground">{event.entity_type}</span>
                          <span className="text-[11px] text-muted-foreground">
                            {event.entity_label_snapshot || event.entity_id || "—"}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={cn("gap-1 text-[11px] font-medium", outcome.className)}>
                            <OutcomeIcon className="size-3" /> {outcome.label}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground font-mono tabular-nums">
                            <Clock3 className="size-3 text-muted-foreground" /> {formatDate(event.occurred_at)}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          {event.request_id ? (
                            <BareButton
                              type="button"
                              onClick={() => handleCopyRequestId(event.request_id!)}
                              title="Copiar Request ID"
                              className="inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground hover:text-foreground transition-colors group py-0.5 px-1.5 rounded hover:bg-muted"
                            >
                              <span className="max-w-[120px] truncate">{event.request_id}</span>
                              {isCopied ? (
                                <Check className="size-3 text-emerald-500" />
                              ) : (
                                <Copy className="size-3 opacity-40 group-hover:opacity-100 transition-opacity" />
                              )}
                            </BareButton>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                      </TableRow>

                      {expanded && (
                        <TableRow className="bg-zinc-50/70 dark:bg-[#18181b] hover:bg-zinc-50/70 dark:hover:bg-[#18181b] border-t-0">
                          <TableCell colSpan={6} className="p-4 whitespace-normal">
                            <div className="grid gap-4 text-xs lg:grid-cols-3">
                              <div className="space-y-1.5">
                                <p className="text-xs font-semibold text-foreground">Alterações Registradas (Diff)</p>
                                <pre className="max-h-56 overflow-auto rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-3 text-[11px] leading-relaxed font-mono text-foreground">
                                  {formatJson(event.changes)}
                                </pre>
                              </div>

                              <div className="space-y-1.5">
                                <p className="text-xs font-semibold text-foreground">Metadados de Contexto</p>
                                <pre className="max-h-56 overflow-auto rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-3 text-[11px] leading-relaxed font-mono text-foreground">
                                  {formatJson(event.metadata)}
                                </pre>
                              </div>

                              <div className="space-y-3 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-3.5">
                                <div>
                                  <p className="text-xs font-semibold text-foreground">Motivo / Justificativa</p>
                                  <p className="mt-1 text-xs text-muted-foreground">
                                    {event.reason || "Nenhum motivo informado"}
                                  </p>
                                </div>
                                <div className="border-t border-zinc-200/80 dark:border-zinc-800/80 pt-2.5">
                                  <p className="text-xs font-semibold text-foreground">Deploy & Origem</p>
                                  <p className="mt-1 text-xs text-muted-foreground font-mono">
                                    SHA: {event.deployment_sha || "—"}
                                  </p>
                                  <p className="mt-0.5 text-xs text-muted-foreground">
                                    Cliente: {event.source_client}
                                  </p>
                                </div>
                              </div>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      )}

      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-3">
        <div className="inline-flex items-center gap-2 text-xs text-muted-foreground">
          <Filter className="size-3.5" /> Mostrando até 50 eventos por página
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={goPrevious}
            disabled={cursorHistory.length === 0 || eventsQuery.isFetching}
            className="gap-1.5 h-8 text-xs"
          >
            <ChevronLeft className="size-3.5" /> Anteriores
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={goNext}
            disabled={!eventsQuery.data?.next_cursor || eventsQuery.isFetching}
            className="gap-1.5 h-8 text-xs"
          >
            Mais antigos <ChevronRight className="size-3.5" />
          </Button>
        </div>
      </div>
    </section>
  )
}

