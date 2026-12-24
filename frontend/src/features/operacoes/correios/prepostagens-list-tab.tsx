"use client"

import React, { useState } from "react"
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  MapPin,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { EmptyState } from "@/components/ui/empty-state"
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
import {
  CorreiosPrepostagemItem,
  downloadCorreiosLabelPdf,
  downloadCorreiosNotaFiscalPdf,
  openCorreiosDeclaracaoHtml,
  useCancelCorreiosPrepostagem,
  useCorreiosPrepostagens,
  useCorreiosTracking,
} from "@/hooks/use-correios"
import { cn } from "@/lib/utils"

type LabelPreset = "PADRAO" | "LINEAR_100_150" | "REDUZIDO"

const FIELD_CLASS =
  "h-9 rounded-[8px] border-[var(--aurora-line,#eae8ee)] bg-[var(--aurora-canvas,#fff)] text-[12px] text-[var(--aurora-ink,#24212e)] shadow-none transition-[border-color,box-shadow,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:border-[var(--aurora-purple,#7753d9)] focus-visible:ring-2 focus-visible:ring-[var(--aurora-purple,#7753d9)]/20 motion-reduce:transition-none dark:bg-[var(--aurora-canvas,#242132)]"

const PLAIN_BUTTON_CLASS =
  "h-9 max-sm:h-11 max-sm:w-full rounded-[8px] border border-[var(--aurora-line,#eae8ee)] bg-[var(--aurora-canvas,#fff)] px-3 text-[12.5px] font-medium text-[var(--aurora-ink,#24212e)] transition-[background-color,color,border-color,transform,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--aurora-hover,#f6f5fa)] hover:text-[var(--aurora-deep,#6842c2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aurora-purple,#7753d9)]/30 motion-safe:hover:-translate-y-px motion-safe:active:translate-y-0 motion-safe:active:scale-[0.97] motion-reduce:transition-none disabled:opacity-50 dark:bg-[var(--aurora-canvas,#242132)]"

const ACTION_BUTTON_CLASS =
  "h-8 max-sm:h-10 gap-1.5 rounded-[8px] px-2.5 text-[12px] font-medium text-[var(--aurora-muted,#736f7e)] transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] [&_svg]:text-current hover:bg-[var(--aurora-hover,#f6f5fa)] hover:text-[var(--aurora-deep,#6842c2)] motion-safe:hover:-translate-y-px motion-safe:active:translate-y-0 motion-safe:active:scale-[0.96] motion-reduce:transition-none disabled:opacity-50"

const ICON_BUTTON_CLASS =
  "h-8 w-8 max-sm:h-10 max-sm:w-10 rounded-[8px] p-0 text-[var(--aurora-muted,#736f7e)] transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--aurora-hover,#f6f5fa)] hover:text-[var(--aurora-deep,#6842c2)] motion-safe:hover:-translate-y-px motion-safe:active:translate-y-0 motion-safe:active:scale-[0.92] motion-reduce:transition-none disabled:opacity-50"

function resolvePrepostagemPessoaNome(item: CorreiosPrepostagemItem): string {
  const isReversa = item.logistica_reversa === "S" || item.servico.toUpperCase().includes("REVERS")
  return isReversa
    ? item.remetente_nome || item.destinatario_nome
    : item.destinatario_nome || item.remetente_nome
}

export function PrepostagensListTab() {
  const [statusFilter, setStatusFilter] = useState("PREPOSTADO")
  const [reversaFilter, setReversaFilter] = useState("ALL")
  const [searchInput, setSearchInput] = useState("")
  const [appliedSearch, setAppliedSearch] = useState("")
  const [page, setPage] = useState(0)
  const [labelPreset, setLabelPreset] = useState<LabelPreset>("PADRAO")
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const [downloadingNfId, setDownloadingNfId] = useState<string | null>(null)
  const [trackingCode, setTrackingCode] = useState<string | null>(null)
  const [cancelTarget, setCancelTarget] = useState<CorreiosPrepostagemItem | null>(null)

  const trimmedSearch = appliedSearch.trim()
  const isTrackingFormat = /^[A-Za-z]{2}\d{9}[A-Za-z]{2}$/.test(trimmedSearch)

  const { data, isLoading, isFetching, refetch, error } = useCorreiosPrepostagens({
    status: statusFilter,
    codigo_objeto: isTrackingFormat ? trimmedSearch.toUpperCase() : undefined,
    eticket: !isTrackingFormat && trimmedSearch ? trimmedSearch : undefined,
    logistica_reversa: reversaFilter === "ALL" ? undefined : reversaFilter,
    page,
    size: 20,
  })

  const { mutateAsync: cancelPrepostagem, isPending: isCancelling } = useCancelCorreiosPrepostagem()
  const { data: trackingData, isLoading: isTrackingLoading, error: trackingError } = useCorreiosTracking(trackingCode)

  const handleApplySearch = (e: React.FormEvent) => {
    e.preventDefault()
    setPage(0)
    setAppliedSearch(searchInput)
  }

  const handleDownloadPdf = async (item: CorreiosPrepostagemItem) => {
    setDownloadingId(item.id)
    const pessoaNome = resolvePrepostagemPessoaNome(item)
    try {
      await downloadCorreiosLabelPdf({
        codigo_objeto: item.codigo_objeto || undefined,
        id_prepostagem: item.codigo_objeto ? undefined : item.id,
        tipo_rotulo: labelPreset === "REDUZIDO" ? "R" : "P",
        formato_rotulo: "ET",
        layout_impressao: labelPreset === "LINEAR_100_150" ? "LINEAR_100_150" : "PADRAO",
        pessoa_nome: pessoaNome,
      })
      toast.success("Etiqueta PDF gerada e baixada.")
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        (err instanceof Error ? err.message : "Não foi possível baixar a etiqueta.")
      toast.error("Erro ao gerar PDF da etiqueta", { description: msg })
    } finally {
      setDownloadingId(null)
    }
  }

  const handleDownloadNotaFiscal = async (item: CorreiosPrepostagemItem) => {
    setDownloadingNfId(item.id)
    const pessoaNome = resolvePrepostagemPessoaNome(item)
    try {
      await downloadCorreiosNotaFiscalPdf({
        chave_nfe: item.chave_nfe || undefined,
        numero_nota_fiscal: item.numero_nota_fiscal || undefined,
        codigo_objeto: item.codigo_objeto || undefined,
        pessoa_nome: pessoaNome,
      })
      toast.success("Nota Fiscal (DANFE PDF) baixada.")
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        (err instanceof Error ? err.message : "Não foi possível baixar a nota fiscal do pedido.")
      toast.error("Nota Fiscal indisponível", { description: msg })
    } finally {
      setDownloadingNfId(null)
    }
  }

  const handleOpenDeclaracao = async (item: CorreiosPrepostagemItem) => {
    try {
      await openCorreiosDeclaracaoHtml(item.id, labelPreset === "LINEAR_100_150" ? "100_150" : "A4")
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        (err instanceof Error ? err.message : "Erro ao abrir declaração de conteúdo.")
      toast.error("Declaração indisponível", { description: msg })
    }
  }

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return
    try {
      await cancelPrepostagem(cancelTarget.id)
      toast.success("Pré-postagem cancelada nos Correios.")
      setCancelTarget(null)
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        (err instanceof Error ? err.message : "Falha ao cancelar pré-postagem.")
      toast.error("Erro ao cancelar", { description: msg })
    }
  }

  const items = data?.itens || []
  const eventos = trackingData?.eventos || []

  return (
    <div className="animate-enter-smooth space-y-3 motion-reduce:animate-none">
      {/* Barra de filtros editorial */}
      <div className="flex flex-col justify-between gap-2.5 border-b border-[var(--aurora-line,#eae8ee)] pb-3 lg:flex-row lg:items-center">
        <form onSubmit={handleApplySearch} className="flex w-full flex-col items-stretch gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--aurora-muted,#736f7e)]" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Objeto (AP...BR) ou e-Ticket..."
              className={cn(
                FIELD_CLASS,
                "pl-8 font-mono text-[12.5px] placeholder:text-[var(--aurora-soft,#8a8696)]",
              )}
            />
          </div>

          <Select
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v)
              setPage(0)
            }}
          >
            <SelectTrigger className={cn(FIELD_CLASS, "w-full sm:w-36")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="PREPOSTADO">Pré-postado</SelectItem>
              <SelectItem value="POSTADO">Postado</SelectItem>
              <SelectItem value="PREATENDIDO">Pré-atendido</SelectItem>
              <SelectItem value="EXPIRADO">Expirado</SelectItem>
              <SelectItem value="CANCELADO">Cancelado</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={reversaFilter}
            onValueChange={(v) => {
              setReversaFilter(v)
              setPage(0)
            }}
          >
            <SelectTrigger className={cn(FIELD_CLASS, "w-full sm:w-40")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Todos os tipos</SelectItem>
              <SelectItem value="N">Envio normal</SelectItem>
              <SelectItem value="S">Logística Reversa</SelectItem>
            </SelectContent>
          </Select>

          <Button type="submit" variant="unstyled" size="unstyled" className={PLAIN_BUTTON_CLASS}>
            Buscar
          </Button>
        </form>

        <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
          <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--aurora-soft,#8a8696)]">
            Formato etiqueta
          </span>
          <Select value={labelPreset} onValueChange={(v) => setLabelPreset(v as LabelPreset)}>
            <SelectTrigger className={cn(FIELD_CLASS, "w-full sm:w-44")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="PADRAO">Padrão (A4)</SelectItem>
              <SelectItem value="LINEAR_100_150">Térmica 100 × 150 mm</SelectItem>
              <SelectItem value="REDUZIDO">Rótulo Reduzido</SelectItem>
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant="unstyled"
            size="unstyled"
            onClick={() => refetch()}
            disabled={isFetching}
            className="group h-9 max-sm:h-11 max-sm:w-full gap-1.5 rounded-[8px] px-2.5 text-[12px] font-medium text-[var(--aurora-muted,#736f7e)] transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--aurora-hover,#f6f5fa)] hover:text-[var(--aurora-deep,#6842c2)] motion-safe:active:scale-[0.97] motion-reduce:transition-none disabled:opacity-50"
          >
            <RefreshCw
              className={cn(
                "h-3.5 w-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                isFetching ? "animate-spin" : "motion-safe:group-hover:rotate-45",
              )}
            />
            Atualizar
          </Button>
        </div>
      </div>

      <div className="overflow-hidden">
        {isLoading ? (
          <div className="flex animate-enter-smooth flex-col items-center justify-center gap-2 py-16 text-xs text-[var(--aurora-muted,#736f7e)] motion-reduce:animate-none">
            <Spinner />
            Consultando pré-postagens nos Correios...
          </div>
        ) : error ? (
          <EmptyState
            size="sm"
            title="Erro ao consultar os Correios"
            description={
              (error as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
              "Verifique a conexão com o ERP e a API CWS dos Correios."
            }
          />
        ) : items.length === 0 ? (
          <EmptyState
            size="sm"
            title="Nenhuma pré-postagem encontrada"
            description="Ajuste os filtros ou gere uma nova pré-postagem na aba ao lado."
          />
        ) : (
          <div className="mobile-scroll-x overflow-x-auto">
            <Table className="w-full min-w-[760px] whitespace-nowrap text-[12.5px]">
              <TableHeader className="bg-transparent">
                <TableRow className="border-b border-[var(--aurora-line,#eae8ee)] hover:bg-transparent">
                  <TableHead className="h-9 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--aurora-soft,#8a8696)]">
                    Objeto / e-Ticket
                  </TableHead>
                  <TableHead className="h-9 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--aurora-soft,#8a8696)]">
                    Serviço
                  </TableHead>
                  <TableHead className="h-9 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--aurora-soft,#8a8696)]">
                    Remetente → Destinatário
                  </TableHead>
                  <TableHead className="h-9 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--aurora-soft,#8a8696)]">
                    Peso / NF
                  </TableHead>
                  <TableHead className="h-9 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--aurora-soft,#8a8696)]">
                    Status / Prazo
                  </TableHead>
                  <TableHead className="h-9 px-4 py-2 text-right text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--aurora-soft,#8a8696)]">
                    Ações
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item, index) => {
                  const isReversa = item.logistica_reversa === "S" || item.servico.toUpperCase().includes("REVERS")
                  const canCancel = item.desc_status_atual.toLowerCase().includes("pré") || item.status_atual === 2
                  const statusPillClass =
                    item.status_atual === 3
                      ? "bg-[var(--aurora-mint,#e6f6ef)] text-[var(--aurora-green,#118366)]"
                      : item.status_atual === 2
                        ? "bg-[var(--aurora-tint,#f0ebff)] text-[var(--aurora-deep,#6842c2)]"
                        : "bg-[var(--aurora-neutral,#f3f2f6)] text-[var(--aurora-muted,#736f7e)]"
                  return (
                    <TableRow
                      key={item.id}
                      style={{ animationDelay: `${Math.min(index, 10) * 26}ms` }}
                      className="animate-enter-smooth border-b border-[var(--aurora-line,#eae8ee)] transition-[background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--aurora-hover,#f6f5fa)] motion-reduce:animate-none motion-reduce:transition-none last:border-b-0"
                    >
                      <TableCell className="px-4 py-3">
                        <div className="font-mono font-semibold tabular-nums text-[var(--aurora-ink,#24212e)]">
                          {item.codigo_objeto || "Sem código"}
                        </div>
                        {item.eticket && (
                          <div className="font-mono text-[11px] tabular-nums text-[var(--aurora-muted,#736f7e)]">
                            e-Ticket: <span className="text-[var(--aurora-deep,#6842c2)]">{item.eticket}</span>
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        <div className="font-medium text-[var(--aurora-ink,#24212e)]">
                          {item.servico || item.codigo_servico}
                        </div>
                        <div className="mt-1 flex items-center gap-1">
                          <span
                            className={cn(
                              "inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-medium leading-none transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                              isReversa
                                ? "bg-[var(--aurora-tint,#f0ebff)] text-[var(--aurora-deep,#6842c2)]"
                                : "bg-[var(--aurora-neutral,#f3f2f6)] text-[var(--aurora-muted,#736f7e)]",
                            )}
                          >
                            {isReversa ? "Logística Reversa" : "Envio Normal"}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="max-w-[320px] px-4 py-3">
                        <div
                          className="truncate font-medium text-[var(--aurora-ink,#24212e)]"
                          title={item.remetente_nome}
                        >
                          {item.remetente_nome}{" "}
                          <span className="font-normal text-[var(--aurora-muted,#736f7e)]">
                            ({item.remetente_cidade_uf})
                          </span>
                        </div>
                        <div
                          className="truncate text-[var(--aurora-muted,#736f7e)]"
                          title={item.destinatario_nome}
                        >
                          → {item.destinatario_nome} ({item.destinatario_cidade_uf})
                        </div>
                      </TableCell>
                      <TableCell className="px-4 py-3 font-mono tabular-nums text-[var(--aurora-muted,#736f7e)]">
                        <div>{item.peso_informado ? `${item.peso_informado} g` : "—"}</div>
                        {item.numero_nota_fiscal && <div className="text-[11px]">NF {item.numero_nota_fiscal}</div>}
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-medium leading-none transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                            statusPillClass,
                          )}
                        >
                          {item.desc_status_atual || "—"}
                        </span>
                        {item.prazo_postagem && (
                          <div className="mt-1 text-[11px] tabular-nums text-[var(--aurora-muted,#736f7e)]">
                            Prazo: {item.prazo_postagem}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-0.5">
                          <Button
                            type="button"
                            variant="unstyled"
                            size="unstyled"
                            disabled={downloadingId === item.id || (!item.codigo_objeto && !item.id)}
                            onClick={() => handleDownloadPdf(item)}
                            className={ACTION_BUTTON_CLASS}
                            title="Baixar etiqueta PDF"
                          >
                            {downloadingId === item.id ? (
                              <Spinner className="h-3 w-3" />
                            ) : (
                              <Download className="h-3.5 w-3.5" />
                            )}
                            Etiqueta
                          </Button>

                          <Button
                            type="button"
                            variant="unstyled"
                            size="unstyled"
                            disabled={
                              downloadingNfId === item.id ||
                              (!item.chave_nfe && !item.numero_nota_fiscal && !item.codigo_objeto)
                            }
                            onClick={() => handleDownloadNotaFiscal(item)}
                            className={ACTION_BUTTON_CLASS}
                            title={
                              item.numero_nota_fiscal
                                ? `Baixar Nota Fiscal (DANFE PDF · NF ${item.numero_nota_fiscal})`
                                : "Baixar Nota Fiscal do pedido (DANFE PDF)"
                            }
                          >
                            {downloadingNfId === item.id ? (
                              <Spinner className="h-3 w-3" />
                            ) : (
                              <FileSpreadsheet className="h-3.5 w-3.5" />
                            )}
                            Nota Fiscal
                          </Button>

                          {item.itens_declaracao_conteudo?.length > 0 && (
                            <Button
                              type="button"
                              variant="unstyled"
                              size="unstyled"
                              onClick={() => handleOpenDeclaracao(item)}
                              className={ICON_BUTTON_CLASS}
                              title="Declaração de Conteúdo (HTML)"
                            >
                              <FileText className="h-3.5 w-3.5" />
                            </Button>
                          )}

                          {item.codigo_objeto && (
                            <Button
                              type="button"
                              variant="unstyled"
                              size="unstyled"
                              onClick={() => setTrackingCode(item.codigo_objeto)}
                              className={ICON_BUTTON_CLASS}
                              title="Rastrear objeto (SRO)"
                            >
                              <MapPin className="h-3.5 w-3.5" />
                            </Button>
                          )}

                          {canCancel && (
                            <Button
                              type="button"
                              variant="unstyled"
                              size="unstyled"
                              onClick={() => setCancelTarget(item)}
                              className={cn(ICON_BUTTON_CLASS, "text-rose-600 hover:bg-rose-500/10 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-500/15 dark:hover:text-rose-300")}
                              title="Cancelar pré-postagem"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}

        {items.length > 0 && (
          <div className="flex animate-enter-smooth items-center justify-between border-t border-[var(--aurora-line,#eae8ee)] px-4 py-2.5 text-[12px] tabular-nums text-[var(--aurora-muted,#736f7e)] motion-reduce:animate-none">
            <span>
              Página {page + 1} · {items.length} registros
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="unstyled"
                size="unstyled"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className={cn(ICON_BUTTON_CLASS, "px-0")}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="unstyled"
                size="unstyled"
                disabled={!data?.has_next}
                onClick={() => setPage((p) => p + 1)}
                className={cn(ICON_BUTTON_CLASS, "px-0")}
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Dialog Rastreamento SRO */}
      <Dialog open={Boolean(trackingCode)} onOpenChange={(open) => !open && setTrackingCode(null)}>
        <DialogContent className="rounded-[14px] border-[var(--aurora-line,#eae8ee)] bg-[var(--aurora-canvas,#fff)] text-[var(--aurora-ink,#24212e)] sm:max-w-lg dark:bg-[var(--aurora-panel,#272435)]">
          <DialogHeader>
            <DialogTitle className="font-mono text-base tabular-nums">Rastreamento {trackingCode}</DialogTitle>
            <DialogDescription className="text-[var(--aurora-muted,#736f7e)]">
              Eventos oficiais via Correios SRO Rastro
            </DialogDescription>
          </DialogHeader>
          {isTrackingLoading ? (
            <div className="flex animate-enter-smooth items-center justify-center gap-2 py-8 text-xs text-[var(--aurora-muted,#736f7e)] motion-reduce:animate-none">
              <Spinner /> Consultando SRO...
            </div>
          ) : trackingError ? (
            <div className="animate-enter-smooth py-4 text-xs text-rose-600 motion-reduce:animate-none dark:text-rose-400">
              {(trackingError as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
                "Sem eventos disponíveis para este objeto ainda."}
            </div>
          ) : (
            <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
              {trackingData?.categoria && (
                <div className="border-b border-[var(--aurora-line,#eae8ee)] pb-2 text-[12px] tabular-nums text-[var(--aurora-muted,#736f7e)]">
                  Modalidade: <strong className="text-[var(--aurora-ink,#24212e)]">{trackingData.categoria}</strong>
                  {trackingData.dt_prevista && ` · Previsão: ${trackingData.dt_prevista.slice(0, 10)}`}
                </div>
              )}
              {eventos.length === 0 ? (
                <p className="text-xs text-[var(--aurora-muted,#736f7e)]">
                  Objeto ainda não possui movimentações postais.
                </p>
              ) : (
                <div className="space-y-0">
                  {eventos.map((ev, idx) => {
                    const isCurrent = idx === 0
                    return (
                      <div
                        key={idx}
                        style={{ animationDelay: `${Math.min(idx, 8) * 35}ms` }}
                        className="relative flex animate-enter-smooth gap-3 pb-4 motion-reduce:animate-none last:pb-0"
                      >
                        {idx < eventos.length - 1 && (
                          <span
                            aria-hidden="true"
                            className={cn(
                              "absolute bottom-0 left-[5px] top-3 w-[2px]",
                              isCurrent ? "bg-[var(--aurora-purple,#7753d9)]" : "bg-[var(--aurora-line,#eae8ee)]",
                            )}
                          />
                        )}
                        <span
                          aria-hidden="true"
                          className={cn(
                            "relative mt-1 size-3 shrink-0 rounded-full border-2",
                            isCurrent
                              ? "border-[var(--aurora-purple,#7753d9)] bg-[var(--aurora-purple,#7753d9)] shadow-[0_0_0_3px_var(--aurora-tint,#f0ebff)]"
                              : "border-[var(--aurora-line,#eae8ee)] bg-[var(--aurora-canvas,#fff)]",
                          )}
                        />
                        <div className="min-w-0 flex-1 text-xs">
                          <div
                            className={cn(
                              "text-[var(--aurora-ink,#24212e)]",
                              isCurrent ? "font-semibold" : "font-medium",
                            )}
                          >
                            {ev.descricao}
                          </div>
                          {ev.detalhe && (
                            <div className="text-[var(--aurora-muted,#736f7e)]">{ev.detalhe}</div>
                          )}
                          <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--aurora-muted,#736f7e)]">
                            {ev.dt_hr_criado.replace("T", " ").slice(0, 16)}
                            {ev.unidade_local && ` · ${ev.unidade_local}${ev.unidade_uf ? `/${ev.unidade_uf}` : ""}`}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Dialog Confirmação Cancelamento */}
      <Dialog open={Boolean(cancelTarget)} onOpenChange={(open) => !open && setCancelTarget(null)}>
        <DialogContent className="rounded-[14px] border-[var(--aurora-line,#eae8ee)] bg-[var(--aurora-canvas,#fff)] text-[var(--aurora-ink,#24212e)] sm:max-w-md dark:bg-[var(--aurora-panel,#272435)]">
          <DialogHeader>
            <DialogTitle>Cancelar pré-postagem?</DialogTitle>
            <DialogDescription className="text-[var(--aurora-muted,#736f7e)]">
              O objeto{" "}
              <span className="font-mono font-semibold tabular-nums text-[var(--aurora-ink,#24212e)]">
                {cancelTarget?.codigo_objeto || cancelTarget?.id}
              </span>{" "}
              será cancelado diretamente nos Correios.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="unstyled"
              size="unstyled"
              onClick={() => setCancelTarget(null)}
              className={cn(PLAIN_BUTTON_CLASS, "max-sm:w-auto")}
            >
              Voltar
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={handleConfirmCancel}
              disabled={isCancelling}
              className="h-9 max-sm:h-10 rounded-[8px] transition-[transform,background-color,color,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.97] motion-reduce:transition-none"
            >
              {isCancelling ? "Cancelando..." : "Confirmar cancelamento"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
