"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  Layers,
  Link2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"
import type {
  ExecutionFinding,
  TaskResourceLinkCreate,
  TaskResourceLinkResponse,
} from "./types"
import { useTaskExecutionContext } from "./use-task-execution"

interface TaskExecutionPanelProps {
  taskId: number
  canEdit?: boolean
  className?: string
}

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
})

function formatBRL(value: number | string | undefined | null): string {
  if (value === undefined || value === null || value === "") return "R$ 0,00"
  const num = typeof value === "string" ? parseFloat(value) : value
  if (isNaN(num)) return "R$ 0,00"
  return brlFormatter.format(num)
}

function dateBasisLabel(basis?: string): string {
  switch (basis) {
    case "due_date":
      return "Vencimento"
    case "competence_date":
      return "Competência"
    case "payment_date":
      return "Pagamento"
    default:
      return basis || "Vencimento"
  }
}

function findingSeverityBadge(severity: ExecutionFinding["severity"]) {
  switch (severity) {
    case "critical":
      return (
        <Badge variant="destructive" size="sm">
          Crítico
        </Badge>
      )
    case "warning":
      return (
        <Badge
          variant="warning"
          size="sm"
        >
          Aviso
        </Badge>
      )
    case "info":
    default:
      return (
        <Badge
          variant="info"
          size="sm"
        >
          Informativo
        </Badge>
      )
  }
}

function findingStatusLabel(status: ExecutionFinding["status"]): string {
  switch (status) {
    case "confirmed":
      return "Confirmado"
    case "suspect":
      return "Suspeito"
    case "insufficient_info":
      return "Dados insuficientes"
    default:
      return status
  }
}

export function TaskExecutionPanel({ taskId, canEdit = true, className }: TaskExecutionPanelProps) {
  const router = useRouter()
  const {
    context,
    isLoading,
    isError,
    links,
    runChecks,
    isRunningChecks,
    addLink,
    isAddingLink,
    removeLink,
    isRemovingLink,
    applyProposal,
    isApplyingProposal,
  } = useTaskExecutionContext(taskId)

  const [isAddLinkOpen, setIsAddLinkOpen] = useState(false)
  const [resourceType, setResourceType] = useState<"financial_period" | "financial_posting" | "purchase_operation">("financial_period")
  const [startDate, setStartDate] = useState("")
  const [endDate, setEndDate] = useState("")
  const [dateBasis, setDateBasis] = useState<"due_date" | "competence_date" | "payment_date">("due_date")
  const [postingId, setPostingId] = useState("")
  const [operationId, setOperationId] = useState("")
  const [purpose, setPurpose] = useState("verification")

  const handleAddLinkSubmit = (e: React.FormEvent) => {
    e.preventDefault()

    if (resourceType === "financial_period") {
      if (!startDate || !endDate) {
        toast.error("Informe a data inicial e final do período.")
        return
      }
      if (startDate > endDate) {
        toast.error("A data inicial não pode ser posterior à data final.")
        return
      }

      const payload: TaskResourceLinkCreate = {
        resource_type: "financial_period",
        purpose: purpose.trim() || "verification",
        parameters: {
          start_date: startDate,
          end_date: endDate,
          date_basis: dateBasis,
        },
      }

      addLink(payload, {
        onSuccess: () => {
          setIsAddLinkOpen(false)
          setStartDate("")
          setEndDate("")
        },
      })
    } else if (resourceType === "purchase_operation") {
      if (!operationId.trim()) {
        toast.error("Informe o ID da operação de compras.")
        return
      }

      const payload: TaskResourceLinkCreate = {
        resource_type: "purchase_operation",
        resource_id: operationId.trim(),
        purpose: purpose.trim() || "verification",
      }

      addLink(payload, {
        onSuccess: () => {
          setIsAddLinkOpen(false)
          setOperationId("")
        },
      })
    } else {
      if (!postingId.trim()) {
        toast.error("Informe o identificador do lançamento financeiro.")
        return
      }

      const payload: TaskResourceLinkCreate = {
        resource_type: "financial_posting",
        resource_id: postingId.trim(),
        purpose: purpose.trim() || "verification",
        parameters: {
          date_basis: dateBasis,
        },
      }

      addLink(payload, {
        onSuccess: () => {
          setIsAddLinkOpen(false)
          setPostingId("")
        },
      })
    }
  }

  if (isLoading) {
    return (
      <div className={cn("flex flex-col items-center justify-center rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs p-8 text-center motion-safe:animate-enter-smooth", className)}>
        <Spinner size="md" variant="primary" />
        <p className="mt-2 text-xs text-muted-foreground">Carregando contexto de execução e fatos operacionais...</p>
      </div>
    )
  }

  if (isError || !context) {
    return (
      <div className={cn("rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs p-4 text-center motion-safe:animate-enter-smooth", className)}>
        <p className="text-xs text-muted-foreground">Não foi possível carregar o contexto de execução desta tarefa.</p>
        <Button
          variant="outline"
          size="sm"
          className="group mt-2 h-7 text-xs"
          onClick={() => runChecks()}
          disabled={isRunningChecks}
        >
          <RefreshCw className="size-3 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:rotate-180 motion-reduce:transform-none" />
          Tentar novamente
        </Button>
      </div>
    )
  }

  return (
    <div className={cn("space-y-4", className)}>
      {/* ── Barra Superior: Status & Botão de Reavaliação ── */}
      <div className="card-surface-elevated flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs p-3 transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-zinc-300 hover:shadow-sm dark:hover:border-zinc-700 motion-safe:animate-enter-smooth motion-reduce:transition-none">
        <div className="flex items-center gap-2">
          <Layers className="size-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
          <div className="min-w-0">
            <h4 className="text-xs font-semibold text-foreground">Assistência Operacional</h4>
            <p className="text-[11px] text-muted-foreground truncate">
              Regras determinísticas conectadas aos dados do negócio
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div
            key={context.is_stale ? "stale" : "verified"}
            className="motion-safe:animate-pop-in"
          >
            {context.is_stale ? (
              <Badge
                variant="warning"
                size="sm"
              >
                <AlertTriangle className="size-3" />
                Dados Defasados
              </Badge>
            ) : (
              <Badge
                variant="success"
                size="sm"
              >
                <CheckCircle2 className="size-3" />
                Verificado
              </Badge>
            )}
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => runChecks()}
            disabled={isRunningChecks}
            className="group h-8 gap-1.5 text-xs transition-[background-color,border-color,color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-indigo-500/30 hover:bg-indigo-500/5 motion-reduce:transition-none"
          >
            {isRunningChecks ? (
              <Spinner size="xs" variant="current" />
            ) : (
              <RefreshCw className="size-3.5 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:rotate-180 motion-reduce:transform-none" />
            )}
            Reavaliar
          </Button>
        </div>
      </div>

      {/* ── Alerta de Staleness (se os dados mudaram após submissão) ── */}
      {context.is_stale && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-800 dark:text-amber-200 transition-[border-color,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-amber-500/45 motion-safe:animate-enter-smooth motion-reduce:transition-none">
          <AlertTriangle className="size-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5 motion-safe:animate-pulse-soft motion-reduce:animate-none" />
          <div className="space-y-1">
            <p className="font-semibold">Os dados financeiros foram modificados após o envio</p>
            <p className="text-[11px] opacity-90">
              O snapshot operacional divergiu do momento da submissão. Uma nova reavaliação determinística é necessária para garantir que a revisão humana aprove informações íntegras.
            </p>
          </div>
        </div>
      )}

      {/* ── Card de Destaque: Próxima Ação Determinística ── */}
      {context.next_action && (
        <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/[0.04] p-3.5 transition-[border-color,background-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-indigo-500/30 hover:shadow-xs motion-safe:animate-enter-smooth [animation-delay:40ms] motion-reduce:transition-none">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                Próxima Ação Recomendada
              </span>
              <h5 className="text-xs font-semibold text-foreground">
                {context.next_action.title}
              </h5>
            </div>
            {context.next_action.is_executable ? (
              <Badge variant="default" size="sm" className="shrink-0 motion-safe:animate-pop-in">
                Executável
              </Badge>
            ) : (
              <Badge variant="danger" size="sm" className="shrink-0 motion-safe:animate-pop-in">
                Bloqueada
              </Badge>
            )}
          </div>

          {!context.next_action.is_executable && context.next_action.blocked_reason && (
            <div className="mt-2 flex items-start gap-1.5 rounded-md bg-rose-500/10 p-2 text-[11px] text-rose-700 dark:text-rose-300">
              <AlertCircle className="size-3.5 shrink-0 mt-0.5" />
              <span>{context.next_action.blocked_reason}</span>
            </div>
          )}

          {context.next_action.is_executable && context.next_action.navigation_url && (
            <div className="mt-3 flex justify-end">
              <Button
                type="button"
                size="sm"
                className="group h-8 gap-1.5 text-xs"
                onClick={() => router.push(context.next_action!.navigation_url!)}
              >
                <span>Avançar para Ação</span>
                <ArrowRight className="size-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:translate-x-0.5 motion-reduce:transform-none" />
              </Button>
            </div>
          )}
        </div>
      )}

      {/* ── Bloco de Recursos Operacionais e Fatos ── */}
      <div className="card-surface-elevated space-y-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs p-3.5 transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-zinc-300 dark:hover:border-zinc-700 motion-safe:animate-enter-smooth [animation-delay:80ms] motion-reduce:transition-none">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Link2 className="size-3.5 text-muted-foreground" />
            <span className="text-xs font-semibold text-foreground">
              Recursos Vinculados (<span className="font-mono tabular-nums">{links.length}</span>)
            </span>
          </div>

          {canEdit && (
            <Dialog open={isAddLinkOpen} onOpenChange={setIsAddLinkOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" size="sm" className="group h-7 gap-1 text-[11px]">
                  <Plus className="size-3 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:rotate-90 motion-reduce:transform-none" />
                  Vincular Recurso
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-md">
                <form onSubmit={handleAddLinkSubmit}>
                  <DialogHeader>
                    <DialogTitle className="text-sm font-semibold">Vincular Recurso Operacional</DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground">
                      Conecte esta tarefa a dados reais do sistema para habilitar verificações determinísticas.
                    </DialogDescription>
                  </DialogHeader>

                  <div className="space-y-3 py-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs">Tipo de Recurso</Label>
                      <Select
                        value={resourceType}
                        onValueChange={(val) =>
                          setResourceType(val as "financial_period" | "financial_posting" | "purchase_operation")
                        }
                      >
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="financial_period">Período Financeiro</SelectItem>
                          <SelectItem value="financial_posting">Lançamento Específico</SelectItem>
                          <SelectItem value="purchase_operation">Operação de Compras (Importação)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div key={resourceType} className="space-y-3 motion-safe:animate-enter-smooth">
                      {resourceType === "financial_period" ? (
                        <>
                          <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1.5">
                              <Label className="text-xs">Data Inicial</Label>
                              <Input
                                type="date"
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                                className="h-9 text-xs"
                                required
                              />
                            </div>
                            <div className="space-y-1.5">
                              <Label className="text-xs">Data Final</Label>
                              <Input
                                type="date"
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                                className="h-9 text-xs"
                                required
                              />
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <Label className="text-xs">Base Temporal</Label>
                            <Select
                              value={dateBasis}
                              onValueChange={(val) =>
                                setDateBasis(val as "due_date" | "competence_date" | "payment_date")
                              }
                            >
                              <SelectTrigger className="h-9 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="due_date">Data de Vencimento</SelectItem>
                                <SelectItem value="competence_date">Data de Competência</SelectItem>
                                <SelectItem value="payment_date">Data de Pagamento</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </>
                      ) : resourceType === "purchase_operation" ? (
                        <div className="space-y-1.5">
                          <Label className="text-xs">ID da Operação de Compras (Importação)</Label>
                          <Input
                            type="text"
                            placeholder="Ex.: 12 (ID numérico da pasta de importação)"
                            value={operationId}
                            onChange={(e) => setOperationId(e.target.value)}
                            className="h-9 text-xs"
                            required
                          />
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <Label className="text-xs">ID do Lançamento Financeiro</Label>
                          <Input
                            type="text"
                            placeholder="Ex.: 1042"
                            value={postingId}
                            onChange={(e) => setPostingId(e.target.value)}
                            className="h-9 text-xs"
                            required
                          />
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs">Finalidade</Label>
                      <Input
                        type="text"
                        placeholder="Ex.: Conferência mensal"
                        value={purpose}
                        onChange={(e) => setPurpose(e.target.value)}
                        className="h-9 text-xs"
                      />
                    </div>
                  </div>

                  <DialogFooter>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setIsAddLinkOpen(false)}
                      className="h-8 text-xs"
                    >
                      Cancelar
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={isAddingLink}
                      className="h-8 text-xs"
                    >
                      {isAddingLink ? <Spinner size="xs" variant="current" /> : "Vincular"}
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          )}
        </div>

        {/* Lista de Vínculos */}
        {links.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-200/80 dark:border-zinc-800/80 p-4 text-center transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:animate-enter-smooth motion-reduce:transition-none">
            <p className="text-xs text-muted-foreground">
              Nenhum recurso operacional vinculado. Vincule um período financeiro para executar checagens determinísticas.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {links.map((link: TaskResourceLinkResponse) => {
              const isPeriod = link.resource_type === "financial_period"
              const isPurchase = link.resource_type === "purchase_operation"
              const params = link.parameters || {}

              return (
                <div
                  key={link.id}
                  className="group flex items-center justify-between gap-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] p-2.5 text-xs transition-[border-color,background-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-zinc-300 hover:bg-white hover:shadow-xs dark:hover:border-zinc-700 dark:hover:bg-[#1c1c20] motion-safe:animate-enter-smooth motion-reduce:transition-none"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-[10px] font-semibold">
                        {isPeriod
                          ? "Período Financeiro"
                          : isPurchase
                          ? "Operação de Compras"
                          : "Lançamento"}
                      </Badge>
                      <span className="font-medium text-foreground truncate">
                        {isPeriod
                          ? `${params.start_date || "—"} até ${params.end_date || "—"}`
                          : isPurchase
                          ? `Operação #${link.resource_id}`
                          : `Lançamento #${link.resource_id}`}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {isPurchase ? (
                        <span>Importação Procurement {link.purpose && `• ${link.purpose}`}</span>
                      ) : (
                        <>
                          Base: <span className="font-semibold">{dateBasisLabel(params.date_basis as string)}</span>
                          {link.purpose && ` • ${link.purpose}`}
                        </>
                      )}
                    </p>
                  </div>

                  {canEdit && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="group/delete size-7 shrink-0 text-muted-foreground transition-[color,background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-rose-500/10 hover:text-destructive motion-reduce:transition-none"
                      disabled={isRemovingLink}
                      onClick={() => removeLink(link.id)}
                      title="Remover vínculo"
                    >
                      <Trash2 className="size-3.5 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover/delete:scale-110 motion-safe:group-active/delete:scale-90 motion-reduce:transform-none" />
                    </Button>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {/* Fatos Operacionais do Domínio */}
        {context.operational_facts && context.operational_facts.length > 0 && (
          <div className="pt-2 border-t border-zinc-200/80 dark:border-zinc-800/80 space-y-2">
            <span className="text-[11px] font-medium text-muted-foreground">
              Métricas Consolidadas
            </span>

            {context.operational_facts.map((fact, idx) => {
              const m = fact.metrics || {}
              if (!fact.access_granted) {
                return (
                  <div key={idx} className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-2.5 text-xs text-amber-700 dark:text-amber-300 motion-safe:animate-enter-smooth">
                    <p className="font-medium">Acesso Restrito ao Domínio Operacional</p>
                    <p className="text-[11px] opacity-80">{fact.summary_text}</p>
                  </div>
                )
              }

              const isPurchaseFact = fact.resource_type === "purchase_operation"

              return (
                <div
                  key={idx}
                  style={{ animationDelay: `${Math.min(idx, 5) * 40}ms` }}
                  className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] p-3 space-y-2 transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-zinc-300 hover:shadow-xs dark:hover:border-zinc-700 motion-safe:animate-enter-smooth motion-reduce:transition-none"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-foreground">{fact.summary_text}</p>
                    {m.is_partial && (
                      <Badge variant="warning" size="sm">
                        Amostra (&gt;1.000)
                      </Badge>
                    )}
                  </div>

                  {isPurchaseFact ? (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 pt-1">
                      <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-2">
                        <span className="block text-[11px] font-medium text-muted-foreground">Contêineres</span>
                        <span className="text-xs font-semibold font-mono tabular-nums text-foreground">{Number(m.container_count ?? 0)}</span>
                      </div>
                      <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-2">
                        <span className="block text-[11px] font-medium text-muted-foreground">Tipo / Câmbio</span>
                        <span className="text-xs font-semibold font-mono tabular-nums text-foreground">{String(m.container_type || "40_hc")} • R$ {String(m.exchange_rate || "1,00")}</span>
                      </div>
                      <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-2">
                        <span className="block text-[11px] font-medium text-muted-foreground">Total FOB</span>
                        <span className="text-xs font-semibold font-mono tabular-nums text-foreground">
                          {m.approved_total_fob ? `$ ${Number(m.approved_total_fob).toLocaleString("pt-BR")}` : "—"}
                        </span>
                      </div>
                      <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-2">
                        <span className="block text-[11px] font-medium text-muted-foreground">Landed Cost</span>
                        <span className="text-xs font-semibold font-mono tabular-nums text-foreground">
                          {m.approved_total_landed_cost
                            ? formatBRL(m.approved_total_landed_cost as number | string | undefined)
                            : "Pendente"}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 pt-1">
                      <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-2">
                        <span className="block text-[11px] font-medium text-muted-foreground">A Pagar</span>
                        <span className="text-xs font-semibold font-mono tabular-nums text-foreground">
                          {formatBRL(m.payable_total as number | string | undefined)}
                        </span>
                      </div>
                      <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-2">
                        <span className="block text-[11px] font-medium text-muted-foreground">A Receber</span>
                        <span className="text-xs font-semibold font-mono tabular-nums text-foreground">
                          {formatBRL(m.receivable_total as number | string | undefined)}
                        </span>
                      </div>
                      <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-2">
                        <span className="block text-[11px] font-medium text-muted-foreground">Lançamentos</span>
                        <span className="text-xs font-semibold font-mono tabular-nums text-foreground">{m.count ?? 0}</span>
                      </div>
                      <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-2">
                        <span className="block text-[11px] font-medium text-muted-foreground">Pendências</span>
                        <span className="text-xs font-semibold font-mono tabular-nums text-foreground">{m.pending_count ?? 0}</span>
                      </div>
                    </div>
                  )}

                  {fact.fingerprint && (
                    <p className="text-[10px] font-mono text-muted-foreground/70 truncate">
                      Hash do snapshot: {fact.fingerprint.slice(0, 24)}...
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* ── Propostas de Ação da Inteligência Operacional ── */}
      {context.proposals && context.proposals.length > 0 && (
        <div className="space-y-3 rounded-xl border border-indigo-500/20 bg-indigo-500/5 p-3.5 transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-indigo-500/30 motion-safe:animate-enter-smooth [animation-delay:100ms] motion-reduce:transition-none">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Bot className="size-3.5 text-indigo-600 dark:text-indigo-400" />
              <span className="text-xs font-semibold text-foreground">
                Propostas de Ação Sugeridas (<span className="font-mono tabular-nums">{context.proposals.length}</span>)
              </span>
            </div>
            <Badge variant="info" size="sm">
              Determinístico
            </Badge>
          </div>

          <div className="space-y-2">
            {context.proposals.map((prop, idx) => (
              <div
                key={prop.id}
                style={{ animationDelay: `${Math.min(idx, 5) * 40}ms` }}
                className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-3 text-xs transition-[border-color,background-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-indigo-500/30 hover:shadow-xs dark:hover:border-indigo-400/30 motion-safe:animate-enter-smooth motion-reduce:transition-none"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" size="sm">
                      {prop.action_type === "create_subtask" ? "Criar Sub-tarefa" : "Critério de Checklist"}
                    </Badge>
                    <span className="font-semibold text-foreground">{prop.title}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    {prop.description}
                  </p>
                </div>

                {canEdit && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => applyProposal({ proposalId: prop.id, parameters: prop.payload })}
                    disabled={isApplyingProposal}
                    className="group shrink-0 h-7 text-xs gap-1.5 font-medium cursor-pointer"
                  >
                    {isApplyingProposal ? (
                      <Spinner size="xs" variant="current" />
                    ) : (
                      <CheckCircle2 className="size-3 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:scale-110 motion-safe:group-active:scale-90 motion-reduce:transform-none" />
                    )}
                    <span>Aplicar Proposta</span>
                  </Button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Bloco de Achados e Inconsistências ── */}
      <div className="card-surface-elevated space-y-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs p-3.5 transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-zinc-300 dark:hover:border-zinc-700 motion-safe:animate-enter-smooth [animation-delay:120ms] motion-reduce:transition-none">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="size-3.5 text-muted-foreground" />
            <span className="text-xs font-semibold text-foreground">
              Achados das Checagens (<span className="font-mono tabular-nums">{context.findings.length}</span>)
            </span>
          </div>
        </div>

        {context.findings.length === 0 ? (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs text-emerald-700 transition-[border-color,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-emerald-500/35 dark:text-emerald-300 motion-safe:animate-enter-smooth motion-reduce:transition-none">
            <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400 motion-safe:animate-pop-in" />
            <div>
              <p className="font-semibold">Nenhuma inconsistência detectada</p>
              <p className="text-[11px] opacity-90">
                Os dados operacionais atendem a todas as regras determinísticas ativas para o período.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {context.findings.map((finding, idx) => (
              <div
                key={`${finding.code}-${idx}`}
                style={{ animationDelay: `${Math.min(idx, 6) * 40}ms` }}
                className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] p-3 text-xs space-y-1.5 transition-[border-color,background-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-zinc-300 hover:bg-white hover:shadow-xs dark:hover:border-zinc-700 dark:hover:bg-[#1c1c20] motion-safe:animate-enter-smooth motion-reduce:transition-none"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {findingSeverityBadge(finding.severity)}
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {finding.code}
                    </span>
                    <span className="text-[10px] text-muted-foreground/80">
                      ({findingStatusLabel(finding.status)})
                    </span>
                  </div>

                  {finding.deep_link && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => router.push(finding.deep_link!)}
                      className="group h-6 gap-1 px-2 text-[11px] text-primary hover:text-primary cursor-pointer"
                    >
                      <span>Tratar no Financeiro</span>
                      <ExternalLink className="size-3 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:translate-x-0.5 motion-reduce:transform-none" />
                    </Button>
                  )}
                </div>

                <div>
                  <h6 className="font-semibold text-foreground">{finding.title}</h6>
                  <p className="mt-0.5 text-[11px] text-muted-foreground leading-relaxed">
                    {finding.message}
                  </p>
                </div>

                {finding.suggested_action && (
                  <div className="pt-1 text-[11px] font-medium text-foreground/85 flex items-start gap-1">
                    <span className="text-primary font-bold">Ação:</span>
                    <span>{finding.suggested_action}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Modelo Tripartite de Evidências ── */}
      <div className="card-surface-elevated rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs p-3.5 space-y-2.5 transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-zinc-300 dark:hover:border-zinc-700 motion-safe:animate-enter-smooth [animation-delay:160ms] motion-reduce:transition-none">
        <div className="flex items-center gap-1.5">
          <FileCheck2 className="size-3.5 text-muted-foreground" />
          <span className="text-xs font-semibold text-foreground">
            Modelo Tripartite de Evidências
          </span>
        </div>

        <div className="grid gap-2 sm:grid-cols-3 text-xs">
          {/* 1. Usuário */}
          <div
            style={{ animationDelay: "40ms" }}
            className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] p-2.5 space-y-1 transition-[border-color,background-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-zinc-300 hover:shadow-xs dark:hover:border-zinc-700 motion-safe:animate-enter-smooth motion-reduce:transition-none"
          >
            <span className="block text-[11px] font-semibold text-muted-foreground">
              1. Usuário / Executor
            </span>
            <p className="text-[11px] text-foreground font-medium">
              {context.evidence_state.user_evidence && Object.keys(context.evidence_state.user_evidence).length > 0
                ? "Evidências registradas"
                : "Aguardando conclusão do executor"}
            </p>
          </div>

          {/* 2. Sistema */}
          <div
            style={{ animationDelay: "80ms" }}
            className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] p-2.5 space-y-1 transition-[border-color,background-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-zinc-300 hover:shadow-xs dark:hover:border-zinc-700 motion-safe:animate-enter-smooth motion-reduce:transition-none"
          >
            <span className="block text-[11px] font-semibold text-muted-foreground">
              2. Observação do Sistema
            </span>
            <p className="text-[11px] text-foreground font-medium">
              {context.operational_facts.length > 0
                ? "Snapshot e hash calculados"
                : "Sem fatos operacionais"}
            </p>
          </div>

          {/* 3. Revisor */}
          <div
            style={{ animationDelay: "120ms" }}
            className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] p-2.5 space-y-1 transition-[border-color,background-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-zinc-300 hover:shadow-xs dark:hover:border-zinc-700 motion-safe:animate-enter-smooth motion-reduce:transition-none"
          >
            <span className="block text-[11px] font-semibold text-muted-foreground">
              3. Validação do Revisor
            </span>
            <p className="text-[11px] text-foreground font-medium">
              {context.evidence_state.review_status?.state === "approved"
                ? "Aprovado pela supervisão"
                : context.evidence_state.review_status?.state === "changes_requested"
                ? "Ajustes solicitados"
                : "Pendente de submissão"}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
