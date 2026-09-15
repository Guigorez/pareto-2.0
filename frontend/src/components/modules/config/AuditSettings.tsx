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
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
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
      <section className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-5 text-foreground shadow-2xs">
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
    <section className="space-y-5 rounded-xl border border-border bg-card p-5 shadow-2xs">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-base font-bold tracking-tight text-foreground">
              Auditoria do Sistema
            </h2>
            <Badge variant="outline" className="gap-1.5 text-[10px] font-mono border-muted-foreground/30">
              <ShieldAlert className="size-3" /> SOMENTE LEITURA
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
          className="gap-2 h-9 shrink-0"
        >
          <RefreshCw className={cn("size-3.5", eventsQuery.isFetching && "animate-spin")} />
          Atualizar
        </Button>
      </div>

      {/* Structured Filter Bar */}
      <div className="rounded-xl border border-border bg-muted/20 p-3.5 space-y-3">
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
              className="h-7 text-xs text-muted-foreground hover:text-foreground gap-1 px-2"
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
              className="h-8.5 text-xs bg-card"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-muted-foreground">
              Tipo de Ator
            </label>
            <select
              value={filters.actor_type}
              onChange={(event) => updateFilter("actor_type", event.target.value)}
              className="h-8.5 w-full rounded-md border border-input bg-card px-2.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring text-foreground"
            >
              <option value="">Todos os atores</option>
              <option value="user">Usuário</option>
              <option value="agent">Agente IA</option>
              <option value="system">Sistema</option>
              <option value="cron">Rotina Cron</option>
              <option value="integration">Integração</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-muted-foreground">
              Resultado
            </label>
            <select
              value={filters.outcome}
              onChange={(event) => updateFilter("outcome", event.target.value)}
              className="h-8.5 w-full rounded-md border border-input bg-card px-2.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring text-foreground"
            >
              <option value="">Todos os resultados</option>
              <option value="success">Sucesso</option>
              <option value="denied">Negado</option>
              <option value="failed">Falhou</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-muted-foreground">
              Request ID
            </label>
            <Input
              value={filters.request_id}
              onChange={(event) => updateFilter("request_id", event.target.value)}
              placeholder="UUID ou ID da requisição"
              className="h-8.5 text-xs font-mono bg-card"
            />
          </div>
        </div>
      </div>

      {eventsQuery.isError ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-destructive/20 bg-destructive/5 p-4 text-sm text-foreground">
          <span className="inline-flex items-center gap-2 text-destructive">
            <CircleAlert className="size-4" /> Não foi possível carregar a lista de eventos.
          </span>
          <Button type="button" variant="outline" size="sm" onClick={() => eventsQuery.refetch()}>
            Tentar novamente
          </Button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-2xs">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/20 border-b border-border hover:bg-muted/20">
                <TableHead className="w-[220px] text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Ação / Evento</TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Ator</TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Entidade</TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Resultado</TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Quando</TableHead>
                <TableHead className="text-right text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Request ID</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {eventsQuery.isPending ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-32 text-center text-muted-foreground">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="size-4 animate-spin text-muted-foreground" />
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
                          <button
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
                          </button>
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
                            <button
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
                            </button>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                      </TableRow>

                      {expanded && (
                        <TableRow className="bg-muted/15 hover:bg-muted/15 border-t-0">
                          <TableCell colSpan={6} className="p-4 whitespace-normal">
                            <div className="grid gap-4 text-xs lg:grid-cols-3">
                              <div className="space-y-1.5">
                                <p className="text-xs font-semibold text-foreground">Alterações Registradas (Diff)</p>
                                <pre className="max-h-56 overflow-auto rounded-lg border border-border bg-background p-3 text-[11px] leading-relaxed font-mono text-foreground">
                                  {formatJson(event.changes)}
                                </pre>
                              </div>

                              <div className="space-y-1.5">
                                <p className="text-xs font-semibold text-foreground">Metadados de Contexto</p>
                                <pre className="max-h-56 overflow-auto rounded-lg border border-border bg-background p-3 text-[11px] leading-relaxed font-mono text-foreground">
                                  {formatJson(event.metadata)}
                                </pre>
                              </div>

                              <div className="space-y-3 rounded-lg border border-border bg-background p-3.5">
                                <div>
                                  <p className="text-xs font-semibold text-foreground">Motivo / Justificativa</p>
                                  <p className="mt-1 text-xs text-muted-foreground">
                                    {event.reason || "Nenhum motivo informado"}
                                  </p>
                                </div>
                                <div className="border-t border-border pt-2.5">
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

      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-border pt-3">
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

