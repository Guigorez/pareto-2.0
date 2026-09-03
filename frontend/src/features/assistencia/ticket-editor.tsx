"use client"

import { useEffect, useState } from "react"
import {
  AlertCircle,
  Check,
  Clock,
  Loader2,
  Package,
  Plus,
  Tag,
  Trash2,
  User,
  Wrench,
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
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { RichTextEditor } from "@/components/ui/rich-text-editor"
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

  const tagColorMap = new Map(tags.map((t) => [t.name.toLowerCase(), t.color]))
  const currentColumn = COLUMN_META_MAP[status] || COLUMN_META_MAP.estoque

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          className="w-full sm:max-w-xl md:max-w-2xl bg-card border-border p-0 flex flex-col h-full"
        >
          {/* ── Header do Drawer ── */}
          <SheetHeader className="p-5 border-b border-border bg-muted/15 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-0.5 font-mono text-[10px] font-bold text-foreground shadow-2xs">
                  <Package className="size-3 text-muted-foreground" />
                  {isEditing ? `RMA #${ticket?.id}` : "NOVO ATENDIMENTO"}
                </span>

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

            <SheetTitle className="text-lg font-bold text-foreground tracking-tight">
              {isEditing ? (ticket?.product_sku || "Editar Atendimento") : "Registrar Entrada em Assistência"}
            </SheetTitle>
            <SheetDescription className="text-xs text-muted-foreground">
              {isEditing
                ? "Atualize o diagnóstico, peças necessárias, prazos e o status atual da bancada."
                : "Preencha as informações do produto recebido para triagem e garantia técnica."}
            </SheetDescription>
          </SheetHeader>

          {/* ── Corpo do Formulário com Scroll ── */}
          <form id="ticket-editor-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-6">
            {/* ── Transição Rápida de Etapas ── */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-foreground">Etapa do Fluxo</Label>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 p-1 rounded-xl border border-border bg-muted/20">
                {ASSISTENCIA_COLUMNS.map((col) => {
                  const isActive = status === col.id
                  return (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => setStatus(col.id)}
                      className={cn(
                        "flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                        isActive
                          ? "bg-card text-foreground shadow-xs border border-border font-bold"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted/40",
                      )}
                    >
                      <span className={cn("size-1.5 rounded-full shrink-0", col.dotClassName)} />
                      <span className="truncate">{col.label}</span>
                    </button>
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
                  className="font-mono text-xs uppercase"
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
                  className="font-mono text-xs"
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
                className="text-xs"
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
                  className="text-xs"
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
                  className="font-mono text-xs"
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
                    className="text-xs pr-7"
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
                  className="text-xs font-mono"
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
                  className="text-xs font-mono"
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
              <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-xl border border-border bg-muted/15 min-h-[42px]">
                {tags.length > 0 ? (
                  tags.map((tag) => {
                    const isSelected = selectedTags.includes(tag.name)
                    return (
                      <button
                        key={tag.name}
                        type="button"
                        onClick={() => toggleTag(tag.name)}
                        className={cn(
                          "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer border",
                          isSelected
                            ? "bg-card border-foreground/40 text-foreground font-semibold shadow-2xs"
                            : "bg-muted/40 border-border/70 text-muted-foreground hover:text-foreground",
                        )}
                      >
                        <span
                          className="size-2 rounded-full shrink-0"
                          style={{ backgroundColor: tag.color }}
                        />
                        <span>{tag.name}</span>
                        {isSelected && <Check className="size-3 text-primary ml-0.5" />}
                      </button>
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
              <div className="rounded-xl border border-border overflow-hidden shadow-2xs bg-card">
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
          <SheetFooter className="p-4 border-t border-border bg-card flex flex-row items-center justify-end gap-2">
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
              {isSubmitting && <Loader2 className="size-3.5 animate-spin" />}
              <span>{isEditing ? "Salvar Alterações" : "Criar Atendimento"}</span>
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* ── Modal de Confirmação de Exclusão ── */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent className="bg-card border-border">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-bold text-foreground">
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
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs gap-1.5"
              disabled={isDeleting}
            >
              {isDeleting && <Loader2 className="size-3.5 animate-spin" />}
              <span>Confirmar Exclusão</span>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
