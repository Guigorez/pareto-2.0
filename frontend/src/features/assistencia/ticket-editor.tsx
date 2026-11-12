"use client"

import { useEffect, useState } from "react"
import {
  Check,
  Package,
  Trash2,
} from "lucide-react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { BareButton, Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { RichTextEditor } from "@/components/ui/rich-text-editor"
import { Spinner } from "@/components/ui/spinner"
import { TagBadgeButton } from "@/components/ui/tag-badge"
import { cn } from "@/lib/utils"

import {
  ASSISTENCIA_COLUMNS,
  COLUMN_META_MAP,
  toInputDateTime,
} from "./assistencia-config"
import type {
  AssistenciaTag,
  AssistenciaTicket,
  AssistenciaTicketPayload,
  AssistenciaTicketStatus,
} from "./types"

interface TicketEditorProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  ticket: AssistenciaTicket | null
  initialStatus?: AssistenciaTicketStatus
  tags?: AssistenciaTag[]
  technicians?: string[]
  onSave: (payload: AssistenciaTicketPayload) => Promise<void>
  onDelete?: (id: number) => Promise<void>
  onRegisterTechnician?: (technician: string) => void
}

export function TicketEditor({
  open,
  onOpenChange,
  ticket,
  initialStatus = "estoque",
  tags = [],
  technicians = [],
  onSave,
  onDelete,
  onRegisterTechnician,
}: TicketEditorProps) {
  const isEditing = Boolean(ticket)

  const [sku, setSku] = useState("")
  const [productName, setProductName] = useState("")
  const [quantity, setQuantity] = useState(1)
  const [status, setStatus] = useState<AssistenciaTicketStatus>(initialStatus)
  const [customerInfo, setCustomerInfo] = useState("")
  const [orderId, setOrderId] = useState("")
  const [technician, setTechnician] = useState("")
  const [scheduledDate, setScheduledDate] = useState("")
  const [dueDate, setDueDate] = useState("")
  const [notes, setNotes] = useState("")
  const [selectedTags, setSelectedTags] = useState<string[]>([])

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)

  // Reset form when ticket or open state changes
  useEffect(() => {
    if (!open) return

    if (ticket) {
      setSku(ticket.product_sku || "")
      setProductName(ticket.product_name || "")
      setQuantity(ticket.quantity || 1)
      setStatus(ticket.status || "estoque")
      setCustomerInfo(ticket.customer_info || "")
      setOrderId(ticket.order_id || "")
      setTechnician(ticket.technician || "")
      setScheduledDate(toInputDateTime(ticket.scheduled_date))
      setDueDate(toInputDateTime(ticket.due_date))
      setNotes(ticket.notes || "")
      setSelectedTags(ticket.tags || [])
    } else {
      setSku("")
      setProductName("")
      setQuantity(1)
      setStatus(initialStatus)
      setCustomerInfo("")
      setOrderId("")
      setTechnician("")
      setScheduledDate("")
      setDueDate("")
      setNotes("")
      setSelectedTags([])
    }
  }, [ticket, open, initialStatus])

  const toggleTag = (tagName: string) => {
    setSelectedTags((prev) =>
      prev.includes(tagName) ? prev.filter((t) => t !== tagName) : [...prev, tagName],
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!sku.trim()) return

    setIsSubmitting(true)
    try {
      if (technician.trim() && onRegisterTechnician) {
        onRegisterTechnician(technician.trim())
      }

      await onSave({
        product_sku: sku.trim().toUpperCase(),
        product_name: productName.trim() || null,
        quantity: Math.max(1, Number(quantity) || 1),
        status,
        customer_info: customerInfo.trim() || null,
        order_id: orderId.trim() || null,
        technician: technician.trim() || null,
        scheduled_date: scheduledDate ? new Date(scheduledDate).toISOString() : null,
        due_date: dueDate ? new Date(dueDate).toISOString() : null,
        notes: notes || null,
        tags: selectedTags,
      })
      onOpenChange(false)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDelete = async () => {
    if (!ticket || !onDelete) return
    setIsDeleting(true)
    try {
      await onDelete(ticket.id)
      setDeleteDialogOpen(false)
      onOpenChange(false)
    } finally {
      setIsDeleting(false)
    }
  }

  const currentColumn = COLUMN_META_MAP[status] || COLUMN_META_MAP.estoque

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          className="w-full sm:max-w-xl md:max-w-2xl bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80 p-0 gap-0 flex flex-col h-full overflow-hidden"
        >
          {/* ── Header do Drawer ── */}
          <SheetHeader className="shrink-0 px-4 py-4 sm:px-6 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b] gap-2">
            <div className="flex items-center justify-between gap-3 pr-11">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant="outline" size="sm">
                  <Package className="size-3 text-muted-foreground" />
                  {isEditing ? `RMA #${ticket?.id}` : "Novo atendimento"}
                </Badge>

                <div className="flex items-center gap-1.5">
                  <span className={cn("size-2 rounded-full", currentColumn.dotClassName)} />
                  <span className="text-xs font-semibold text-foreground">
                    {currentColumn.label}
                  </span>
                </div>
              </div>

              {isEditing && onDelete && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8 text-muted-foreground hover:text-rose-600 cursor-pointer"
                  onClick={() => setDeleteDialogOpen(true)}
                  title="Excluir atendimento"
                >
                  <Trash2 className="size-4" />
                </Button>
              )}
            </div>

            <SheetTitle className="text-sm font-semibold text-foreground tracking-tight">
              {isEditing ? (ticket?.product_sku || "Editar Atendimento") : "Registrar Entrada em Assistência"}
            </SheetTitle>
            <SheetDescription className="text-xs text-muted-foreground">
              {isEditing
                ? "Atualize o diagnóstico, peças necessárias, prazos e o status atual da bancada."
                : "Preencha as informações do produto recebido para triagem e garantia técnica."}
            </SheetDescription>
          </SheetHeader>

          {/* ── Corpo do Formulário com Scroll ── */}
          <form id="ticket-editor-form" onSubmit={handleSubmit} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5 space-y-4">
            {/* ── Transição Rápida de Etapas ── */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-foreground">Etapa do Fluxo</Label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 p-1 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b]">
                {ASSISTENCIA_COLUMNS.map((col) => {
                  const isActive = status === col.id
                  return (
                    <BareButton
                      key={col.id}
                      type="button"
                      onClick={() => setStatus(col.id)}
                      aria-pressed={isActive}
                      className={cn(
                        "flex h-8 items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer",
                        isActive
                          ? "bg-white dark:bg-[#131316] text-foreground border border-zinc-200/80 dark:border-zinc-800/80 font-semibold shadow-xs"
                          : "text-muted-foreground hover:text-foreground hover:bg-zinc-100/70 dark:hover:bg-zinc-900/50",
                      )}
                    >
                      <span className={cn("size-1.5 rounded-full shrink-0", col.dotClassName)} />
                      <span className="truncate">{col.label}</span>
                    </BareButton>
                  )
                })}
              </div>
            </div>

            {/* ── SKU e Quantidade ── */}
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px] gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="sku" className="text-xs font-semibold text-foreground">
                  SKU da Peça / Produto <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="sku"
                  value={sku}
                  onChange={(e) => setSku(e.target.value.toUpperCase())}
                  placeholder="EX: PLACA-MAE-V2"
                  className="h-8 font-mono text-xs"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="quantity" className="text-xs font-semibold text-foreground">
                  Quantidade
                </Label>
                <Input
                  id="quantity"
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                  className="h-8 font-mono tabular-nums text-xs"
                />
              </div>
            </div>

            {/* ── Descrição Comercial do Produto ── */}
            <div className="space-y-1.5">
              <Label htmlFor="product-name" className="text-xs font-semibold text-foreground">
                Nome Comercial / Modelo do Equipamento
              </Label>
              <Input
                id="product-name"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="Ex: Fritadeira Sem Óleo Air Fryer 4L Inox"
                className="h-8 text-xs"
              />
            </div>

            {/* ── Cliente e Pedido ── */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="customer" className="text-xs font-semibold text-foreground">
                  Cliente / Contato
                </Label>
                <Input
                  id="customer"
                  value={customerInfo}
                  onChange={(e) => setCustomerInfo(e.target.value)}
                  placeholder="Nome do cliente ou empresa"
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="order-id" className="text-xs font-semibold text-foreground">
                  Número do Pedido
                </Label>
                <Input
                  id="order-id"
                  value={orderId}
                  onChange={(e) => setOrderId(e.target.value)}
                  placeholder="#12345"
                  className="h-8 font-mono text-xs"
                />
              </div>
            </div>

            {/* ── Técnico e Prazos ── */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="technician" className="text-xs font-semibold text-foreground">
                  Técnico Responsável
                </Label>
                <div className="relative">
                  <Input
                    id="technician"
                    value={technician}
                    onChange={(e) => setTechnician(e.target.value)}
                    placeholder="Nome do técnico"
                    className="h-8 text-xs pr-7"
                    list="technicians-list"
                  />
                  <datalist id="technicians-list">
                    {technicians.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="scheduled-date" className="text-xs font-semibold text-foreground">
                  Agendamento Bancada
                </Label>
                <Input
                  id="scheduled-date"
                  type="datetime-local"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="h-8 text-xs font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="due-date" className="text-xs font-semibold text-foreground">
                  Prazo de Entrega (SLA)
                </Label>
                <Input
                  id="due-date"
                  type="datetime-local"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="h-8 text-xs font-mono"
                />
              </div>
            </div>

            {/* ── Etiquetas ── */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-foreground">Etiquetas</Label>
                <span className="text-[11px] text-muted-foreground">
                  {selectedTags.length} selecionada(s)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] min-h-[42px]">
                {tags.length > 0 ? (
                  tags.map((tag) => {
                    const isSelected = selectedTags.includes(tag.name)
                    return (
                      <TagBadgeButton
                        key={tag.name}
                        onClick={() => toggleTag(tag.name)}
                        color={tag.color}
                        className={cn(
                          "px-2.5 py-1 text-xs",
                          isSelected
                            ? "font-semibold ring-1 ring-current/20"
                            : "hover:brightness-95",
                        )}
                      >
                        <span>{tag.name}</span>
                        {isSelected && <Check className="size-3 text-primary ml-0.5" />}
                      </TagBadgeButton>
                    )
                  })
                ) : (
                  <p className="text-xs text-muted-foreground/70 px-2 py-1">
                    Nenhuma etiqueta disponível.
                  </p>
                )}
              </div>
            </div>

            {/* ── Laudo Técnico / Diagnóstico com RichTextEditor ── */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-foreground">
                Diagnóstico Técnico & Observações
              </Label>
              <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden bg-white dark:bg-[#131316]">
                <RichTextEditor
                  value={notes}
                  onChange={setNotes}
                  placeholder="Relate o defeito informado pelo cliente, testes efetuados, laudo técnico ou peças a repor..."
                  className="min-h-[160px]"
                />
              </div>
            </div>
          </form>

          {/* ── Footer do Drawer ── */}
          <SheetFooter className="shrink-0 px-4 py-3.5 sm:px-6 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b] flex flex-row flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-xs cursor-pointer"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancelar
            </Button>
            <Button
              form="ticket-editor-form"
              type="submit"
              size="sm"
              className="text-xs gap-1.5 cursor-pointer"
              disabled={isSubmitting || !sku.trim()}
            >
              {isSubmitting && <Spinner size="xs" variant="current" />}
              <span>{isEditing ? "Salvar Alterações" : "Criar Atendimento"}</span>
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* ── Modal de Confirmação de Exclusão ── */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent className="bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-semibold text-foreground">
              Excluir este atendimento?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-muted-foreground leading-relaxed">
              Esta ação removerá permanentemente o chamado de assistência técnica (RMA) do sistema.
              Esta operação não poderá ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-xs">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive hover:bg-destructive/90 text-white text-xs gap-1.5"
              disabled={isDeleting}
            >
              {isDeleting && <Spinner size="xs" variant="current" />}
              <span>Confirmar Exclusão</span>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
