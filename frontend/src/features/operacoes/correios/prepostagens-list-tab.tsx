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

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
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

type LabelPreset = "PADRAO" | "LINEAR_100_150" | "REDUZIDO"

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

  return (
    <div className="space-y-4">
      <Card className="p-3 border-border/80">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <form onSubmit={handleApplySearch} className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Objeto (AP...BR) ou e-Ticket..."
                className="h-8 pl-8 text-xs font-mono"
              />
            </div>

            <Select
              value={statusFilter}
              onValueChange={(v) => {
                setStatusFilter(v)
                setPage(0)
              }}
            >
              <SelectTrigger className="h-8 w-36 text-xs">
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
              <SelectTrigger className="h-8 w-40 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Todos os tipos</SelectItem>
                <SelectItem value="N">Envio normal</SelectItem>
                <SelectItem value="S">Logística Reversa</SelectItem>
              </SelectContent>
            </Select>

            <Button type="submit" variant="secondary" size="sm" className="h-8 text-xs">
              Buscar
            </Button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-muted-foreground">Formato etiqueta:</span>
            <Select value={labelPreset} onValueChange={(v) => setLabelPreset(v as LabelPreset)}>
              <SelectTrigger className="h-8 w-44 text-xs">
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
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              className="h-8 text-xs gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Atualizar
            </Button>
          </div>
        </div>
      </Card>

      <Card className="border-border/80 overflow-hidden">
        {isLoading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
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
          <div className="overflow-x-auto">
            <Table className="w-full text-xs whitespace-nowrap">
              <TableHeader className="bg-zinc-50 dark:bg-zinc-900/70 text-[11px]">
                <TableRow>
                  <TableHead className="px-4 py-2.5">Objeto / e-Ticket</TableHead>
                  <TableHead className="px-4 py-2.5">Serviço</TableHead>
                  <TableHead className="px-4 py-2.5">Remetente → Destinatário</TableHead>
                  <TableHead className="px-4 py-2.5">Peso / NF</TableHead>
                  <TableHead className="px-4 py-2.5">Status / Prazo</TableHead>
                  <TableHead className="px-4 py-2.5 text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => {
                  const isReversa = item.logistica_reversa === "S" || item.servico.toUpperCase().includes("REVERS")
                  const canCancel = item.desc_status_atual.toLowerCase().includes("pré") || item.status_atual === 2
                  return (
                    <TableRow key={item.id} className="hover:bg-muted/30">
                      <TableCell className="px-4 py-3">
                        <div className="font-mono font-semibold text-foreground">
                          {item.codigo_objeto || "Sem código"}
                        </div>
                        {item.eticket && (
                          <div className="text-[11px] font-mono text-amber-600 dark:text-amber-400">
                            e-Ticket: {item.eticket}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        <div className="font-medium text-foreground">{item.servico || item.codigo_servico}</div>
                        <div className="flex items-center gap-1 mt-0.5">
                          <Badge variant={isReversa ? "amber" : "zinc"} size="xs">
                            {isReversa ? "Logística Reversa" : "Envio Normal"}
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell className="px-4 py-3 max-w-[320px]">
                        <div className="truncate font-medium text-foreground" title={item.remetente_nome}>
                          {item.remetente_nome}{" "}
                          <span className="text-muted-foreground font-normal">({item.remetente_cidade_uf})</span>
                        </div>
                        <div className="truncate text-muted-foreground" title={item.destinatario_nome}>
                          → {item.destinatario_nome} ({item.destinatario_cidade_uf})
                        </div>
                      </TableCell>
                      <TableCell className="px-4 py-3 font-mono text-muted-foreground">
                        <div>{item.peso_informado ? `${item.peso_informado} g` : "—"}</div>
                        {item.numero_nota_fiscal && <div className="text-[11px]">NF {item.numero_nota_fiscal}</div>}
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        <Badge
                          variant={
                            item.status_atual === 3
                              ? "emerald"
                              : item.status_atual === 2
                              ? "info"
                              : "zinc"
                          }
                          size="xs"
                        >
                          {item.desc_status_atual || "—"}
                        </Badge>
                        {item.prazo_postagem && (
                          <div className="text-[11px] text-muted-foreground mt-0.5">
                            Prazo: {item.prazo_postagem}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={downloadingId === item.id || (!item.codigo_objeto && !item.id)}
                            onClick={() => handleDownloadPdf(item)}
                            className="h-7 px-2.5 text-xs gap-1"
                            title="Baixar etiqueta PDF"
                          >
                            {downloadingId === item.id ? (
                              <Spinner className="w-3 h-3" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                            Etiqueta
                          </Button>

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={
                              downloadingNfId === item.id ||
                              (!item.chave_nfe && !item.numero_nota_fiscal && !item.codigo_objeto)
                            }
                            onClick={() => handleDownloadNotaFiscal(item)}
                            className="h-7 px-2.5 text-xs gap-1"
                            title={
                              item.numero_nota_fiscal
                                ? `Baixar Nota Fiscal (DANFE PDF · NF ${item.numero_nota_fiscal})`
                                : "Baixar Nota Fiscal do pedido (DANFE PDF)"
                            }
                          >
                            {downloadingNfId === item.id ? (
                              <Spinner className="w-3 h-3" />
                            ) : (
                              <FileSpreadsheet className="w-3.5 h-3.5" />
                            )}
                            Nota Fiscal
                          </Button>

                          {item.itens_declaracao_conteudo?.length > 0 && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleOpenDeclaracao(item)}
                              className="h-7 px-2 text-xs"
                              title="Declaração de Conteúdo (HTML)"
                            >
                              <FileText className="w-3.5 h-3.5" />
                            </Button>
                          )}

                          {item.codigo_objeto && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setTrackingCode(item.codigo_objeto)}
                              className="h-7 px-2 text-xs"
                              title="Rastrear objeto (SRO)"
                            >
                              <MapPin className="w-3.5 h-3.5" />
                            </Button>
                          )}

                          {canCancel && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setCancelTarget(item)}
                              className="h-7 px-2 text-xs text-rose-600 hover:text-rose-700"
                              title="Cancelar pré-postagem"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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
          <div className="flex items-center justify-between px-4 py-2.5 border-t border-border/70 text-xs text-muted-foreground">
            <span>Página {page + 1} · {items.length} registros</span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="h-7 px-2"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!data?.has_next}
                onClick={() => setPage((p) => p + 1)}
                className="h-7 px-2"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Dialog Rastreamento SRO */}
      <Dialog open={Boolean(trackingCode)} onOpenChange={(open) => !open && setTrackingCode(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-mono text-base">Rastreamento {trackingCode}</DialogTitle>
            <DialogDescription>Eventos oficiais via Correios SRO Rastro</DialogDescription>
          </DialogHeader>
          {isTrackingLoading ? (
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <Spinner /> Consultando SRO...
            </div>
          ) : trackingError ? (
            <div className="py-4 text-xs text-rose-600">
              {(trackingError as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
                "Sem eventos disponíveis para este objeto ainda."}
            </div>
          ) : (
            <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
              {trackingData?.categoria && (
                <div className="text-xs text-muted-foreground">
                  Modalidade: <strong className="text-foreground">{trackingData.categoria}</strong>
                  {trackingData.dt_prevista && ` · Previsão: ${trackingData.dt_prevista.slice(0, 10)}`}
                </div>
              )}
              {(trackingData?.eventos || []).length === 0 ? (
                <p className="text-xs text-muted-foreground">Objeto ainda não possui movimentações postais.</p>
              ) : (
                <div className="space-y-2.5 border-l-2 border-border pl-3">
                  {trackingData?.eventos.map((ev, idx) => (
                    <div key={idx} className="text-xs">
                      <div className="font-medium text-foreground">{ev.descricao}</div>
                      {ev.detalhe && <div className="text-muted-foreground">{ev.detalhe}</div>}
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        {ev.dt_hr_criado.replace("T", " ").slice(0, 16)}
                        {ev.unidade_local && ` · ${ev.unidade_local}${ev.unidade_uf ? `/${ev.unidade_uf}` : ""}`}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Dialog Confirmação Cancelamento */}
      <Dialog open={Boolean(cancelTarget)} onOpenChange={(open) => !open && setCancelTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Cancelar pré-postagem?</DialogTitle>
            <DialogDescription>
              O objeto <span className="font-mono font-semibold">{cancelTarget?.codigo_objeto || cancelTarget?.id}</span> será cancelado diretamente nos Correios.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCancelTarget(null)}>
              Voltar
            </Button>
            <Button type="button" variant="destructive" onClick={handleConfirmCancel} disabled={isCancelling}>
              {isCancelling ? "Cancelando..." : "Confirmar cancelamento"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
