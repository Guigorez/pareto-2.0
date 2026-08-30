"use client"

import { Fragment, useState } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import {
  Bot,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Clock3,
  Database,
  Filter,
  RefreshCw,
  ShieldAlert,
  UserRound,
  XCircle,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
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
    return { label: "Sucesso", variant: "secondary" as const, icon: CheckCircle2 }
  }
  if (outcome === "denied") {
    return { label: "Negado", variant: "destructive" as const, icon: ShieldAlert }
  }
  return { label: "Falhou", variant: "destructive" as const, icon: XCircle }
}

function actorMeta(actorType: string) {
  if (actorType === "agent") return { label: "Agente", icon: Bot }
  if (actorType === "system" || actorType === "cron") {
    return { label: actorType === "cron" ? "Rotina" : "Sistema", icon: Database }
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
      <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-5 text-amber-950 shadow-2xs">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-amber-600" />
          <div>
            <h2 className="font-semibold">Auditoria restrita</h2>
            <p className="mt-1 text-sm text-amber-800">
              Esta área exige a permissão Sistema / Auditoria. Solicite acesso a um administrador.
            </p>
          </div>
        </div>
      </section>
    )
  }

  const events = eventsQuery.data?.items ?? []

  return (
    <section className="space-y-5 rounded-xl border border-border bg-card p-5 shadow-2xs">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-bold tracking-tight">Auditoria do sistema</h2>
            <Badge variant="secondary" className="gap-1.5">
              <ShieldAlert className="size-3" /> SOMENTE LEITURA
            </Badge>
          </div>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Consulte quem alterou dados importantes, o resultado da ação e a requisição que originou o evento.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => eventsQuery.refetch()}
          disabled={eventsQuery.isFetching}
        >
          <RefreshCw className={eventsQuery.isFetching ? "animate-spin" : ""} /> Atualizar
        </Button>
      </div>

      <div className="grid gap-3 rounded-lg border border-border bg-muted/20 p-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1.5 text-xs font-medium">
          Ação
          <input
            value={filters.action}
            onChange={(event) => updateFilter("action", event.target.value)}
            placeholder="ex.: finance.posting_updated"
            className="h-8 w-full rounded-md border border-input bg-background px-2.5 text-xs font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>
        <label className="space-y-1.5 text-xs font-medium">
          Ator
          <select
            value={filters.actor_type}
            onChange={(event) => updateFilter("actor_type", event.target.value)}
            className="h-8 w-full rounded-md border border-input bg-background px-2.5 text-xs font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">Todos os atores</option>
            <option value="user">Usuário</option>
            <option value="agent">Agente</option>
            <option value="system">Sistema</option>
            <option value="cron">Rotina</option>
            <option value="integration">Integração</option>
          </select>
        </label>
        <label className="space-y-1.5 text-xs font-medium">
          Resultado
          <select
            value={filters.outcome}
            onChange={(event) => updateFilter("outcome", event.target.value)}
            className="h-8 w-full rounded-md border border-input bg-background px-2.5 text-xs font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">Todos os resultados</option>
            <option value="success">Sucesso</option>
            <option value="denied">Negado</option>
            <option value="failed">Falhou</option>
          </select>
        </label>
        <label className="space-y-1.5 text-xs font-medium">
          Request ID
          <input
            value={filters.request_id}
            onChange={(event) => updateFilter("request_id", event.target.value)}
            placeholder="cole um request_id"
            className="h-8 w-full rounded-md border border-input bg-background px-2.5 text-xs font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>
      </div>

      {eventsQuery.isError ? (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <span className="inline-flex items-center gap-2">
            <CircleAlert className="size-4" /> Não foi possível carregar a auditoria.
          </span>
          <Button type="button" variant="outline" size="sm" onClick={() => eventsQuery.refetch()}>
            Tentar novamente
          </Button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30 hover:bg-muted/30">
                <TableHead>Ação</TableHead>
                <TableHead>Ator</TableHead>
                <TableHead>Entidade</TableHead>
                <TableHead>Resultado</TableHead>
                <TableHead>Quando</TableHead>
                <TableHead>Request ID</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {eventsQuery.isPending ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                    Carregando eventos…
                  </TableCell>
                </TableRow>
              ) : events.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                    Nenhum evento encontrado com esses filtros.
                  </TableCell>
                </TableRow>
              ) : (
                events.map((event) => {
                  const outcome = outcomeMeta(event.outcome)
                  const actor = actorMeta(event.actor_type)
                  const OutcomeIcon = outcome.icon
                  const ActorIcon = actor.icon
                  const expanded = expandedId === event.id
                  return (
                    <Fragment key={event.id}>
                      <TableRow>
                        <TableCell>
                          <button
                            type="button"
                            onClick={() => setExpandedId(expanded ? null : event.id)}
                            className="text-left font-semibold text-foreground hover:text-primary"
                            aria-expanded={expanded}
                          >
                            <span className="block">{event.action}</span>
                            <span className="text-[11px] font-normal text-muted-foreground">
                              {expanded ? "Ocultar detalhes" : "Ver detalhes"}
                            </span>
                          </button>
                        </TableCell>
                        <TableCell>
                          <span className="inline-flex items-center gap-1.5">
                            <ActorIcon className="size-3.5 text-muted-foreground" />
                            <span>{event.actor_name_snapshot || actor.label}</span>
                          </span>
                          {event.actor_id && (
                            <span className="mt-0.5 block text-[11px] text-muted-foreground">{event.actor_id}</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <span className="block font-medium">{event.entity_type}</span>
                          <span className="text-[11px] text-muted-foreground">
                            {event.entity_label_snapshot || event.entity_id || "—"}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge variant={outcome.variant}>
                            <OutcomeIcon /> {outcome.label}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                            <Clock3 className="size-3.5" /> {formatDate(event.occurred_at)}
                          </span>
                        </TableCell>
                        <TableCell className="max-w-[180px] truncate font-mono text-[11px] text-muted-foreground">
                          {event.request_id || "—"}
                        </TableCell>
                      </TableRow>
                      {expanded && (
                        <TableRow className="bg-muted/10 hover:bg-muted/10">
                          <TableCell colSpan={6} className="whitespace-normal">
                            <div className="grid gap-4 text-xs lg:grid-cols-3">
                              <div>
                                <p className="mb-1 font-semibold">Alterações</p>
                                <pre className="max-h-52 overflow-auto rounded-md bg-muted p-2 text-[11px] leading-relaxed">
                                  {formatJson(event.changes)}
                                </pre>
                              </div>
                              <div>
                                <p className="mb-1 font-semibold">Metadados</p>
                                <pre className="max-h-52 overflow-auto rounded-md bg-muted p-2 text-[11px] leading-relaxed">
                                  {formatJson(event.metadata)}
                                </pre>
                              </div>
                              <div className="space-y-2">
                                <div>
                                  <p className="font-semibold">Motivo</p>
                                  <p className="mt-1 text-muted-foreground">{event.reason || "Não informado"}</p>
                                </div>
                                <div>
                                  <p className="font-semibold">Deploy / origem</p>
                                  <p className="mt-1 text-muted-foreground">
                                    {event.deployment_sha || "—"} · {event.source_client}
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

      <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
        <div className="inline-flex items-center gap-2 text-xs text-muted-foreground">
          <Filter className="size-3.5" /> Mostrando até 50 eventos por página
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={goPrevious} disabled={cursorHistory.length === 0 || eventsQuery.isFetching}>
            <ChevronLeft /> Anteriores
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={goNext} disabled={!eventsQuery.data?.next_cursor || eventsQuery.isFetching}>
            Mais antigos <ChevronRight />
          </Button>
        </div>
      </div>
    </section>
  )
}
