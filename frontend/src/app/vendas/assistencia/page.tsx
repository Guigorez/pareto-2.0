"use client"

import React, { useState } from "react"
import { useRmaTickets, useCreateRmaTicket, useUpdateRmaTicket, useDeleteRmaTicket, RmaTicket } from "@/hooks/use-rma"
import { SecondaryHeader } from "@/components/layout/SecondaryHeader"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog"
import { Loader2, Plus, GripVertical, Trash2 } from "lucide-react"

const COLUMNS = [
  { id: "estoque", label: "Em Estoque" },
  { id: "bancada", label: "Na Bancada" },
  { id: "aguardando_envio", label: "Aguardando Envio" },
  { id: "finalizado", label: "Finalizado" },
  { id: "sucata", label: "Sucata" },
]

export default function AssistenciaPage() {
  const { data: tickets, isLoading } = useRmaTickets()
  const updateTicket = useUpdateRmaTicket()
  const createTicket = useCreateRmaTicket()
  const deleteTicket = useDeleteRmaTicket()

  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [newSku, setNewSku] = useState("")
  const [newQty, setNewQty] = useState(1)
  const [newCustomer, setNewCustomer] = useState("")
  const [newNotes, setNewNotes] = useState("")

  const handleDragStart = (e: React.DragEvent, ticketId: number) => {
    e.dataTransfer.setData("ticketId", ticketId.toString())
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault() // necessary to allow dropping
  }

  const handleDrop = (e: React.DragEvent, columnId: string) => {
    e.preventDefault()
    const ticketId = e.dataTransfer.getData("ticketId")
    if (!ticketId) return

    updateTicket.mutate({ id: parseInt(ticketId), status: columnId })
  }

  const handleCreate = async () => {
    if (!newSku) return
    await createTicket.mutateAsync({
      product_sku: newSku,
      quantity: newQty,
      customer_info: newCustomer,
      notes: newNotes,
      status: "estoque"
    })
    setIsCreateOpen(false)
    setNewSku("")
    setNewQty(1)
    setNewCustomer("")
    setNewNotes("")
  }

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="flex h-screen flex-col bg-slate-50 dark:bg-slate-950">
      <SecondaryHeader 
        title="Assistência Técnica" 
        description="Rastreamento de peças de reposição e RMA"
      />
      
      <div className="p-6">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-xl font-bold tracking-tight">Quadro de RMA</h2>
          
          <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Nova Peça
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Registrar Peça em Assistência</DialogTitle>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label>SKU da Peça</Label>
                  <Input value={newSku} onChange={e => setNewSku(e.target.value)} placeholder="Ex: MOTOR-AIR-FRYER" />
                </div>
                <div className="grid gap-2">
                  <Label>Quantidade</Label>
                  <Input type="number" min="1" value={newQty} onChange={e => setNewQty(parseInt(e.target.value) || 1)} />
                </div>
                <div className="grid gap-2">
                  <Label>Cliente / Pedido (Opcional)</Label>
                  <Input value={newCustomer} onChange={e => setNewCustomer(e.target.value)} placeholder="Ex: João da Silva / Pedido #1234" />
                </div>
                <div className="grid gap-2">
                  <Label>Motivo / Observação</Label>
                  <Input value={newNotes} onChange={e => setNewNotes(e.target.value)} placeholder="Ex: Motor queimado aguardando laudo" />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setIsCreateOpen(false)}>Cancelar</Button>
                <Button onClick={handleCreate} disabled={!newSku || createTicket.isPending}>
                  {createTicket.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Salvar
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        <div className="flex gap-4 overflow-x-auto pb-4 h-[calc(100vh-200px)]">
          {COLUMNS.map(col => (
            <div 
              key={col.id} 
              className="flex w-80 flex-shrink-0 flex-col rounded-xl bg-slate-100/50 p-4 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800"
              onDragOver={handleDragOver}
              onDrop={(e) => handleDrop(e, col.id)}
            >
              <div className="mb-4 flex items-center justify-between">
                <h3 className="font-semibold text-slate-700 dark:text-slate-300">{col.label}</h3>
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-xs font-medium text-slate-500 shadow-sm dark:bg-slate-800 dark:text-slate-400">
                  {tickets?.filter(t => t.status === col.id).length || 0}
                </span>
              </div>
              
              <div className="flex flex-1 flex-col gap-3 overflow-y-auto">
                {tickets?.filter(t => t.status === col.id).map(ticket => (
                  <div 
                    key={ticket.id}
                    draggable
                    onDragStart={(e) => handleDragStart(e, ticket.id)}
                    className="group relative flex cursor-grab flex-col gap-2 rounded-lg border border-slate-200 bg-white p-3 shadow-sm hover:border-blue-500 active:cursor-grabbing dark:border-slate-800 dark:bg-slate-950 dark:hover:border-blue-500"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-1">
                        <GripVertical className="h-4 w-4 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                        <span className="font-medium text-sm text-slate-900 dark:text-slate-100">
                          {ticket.product_sku}
                        </span>
                      </div>
                      <span className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 dark:bg-blue-900/30 dark:text-blue-400">
                        {ticket.quantity} un
                      </span>
                    </div>
                    
                    {(ticket.customer_info || ticket.notes) && (
                      <div className="pl-5 text-xs text-slate-500 dark:text-slate-400 space-y-1">
                        {ticket.customer_info && <p className="line-clamp-1 flex items-center gap-1">👤 {ticket.customer_info}</p>}
                        {ticket.notes && <p className="line-clamp-2">{ticket.notes}</p>}
                      </div>
                    )}
                    
                    <button 
                      onClick={() => deleteTicket.mutate(ticket.id)}
                      className="absolute right-2 bottom-2 p-1 text-slate-400 opacity-0 hover:text-red-500 group-hover:opacity-100 transition-all rounded-md hover:bg-red-50 dark:hover:bg-red-900/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                
                {(!tickets || tickets.filter(t => t.status === col.id).length === 0) && (
                  <div className="flex h-24 items-center justify-center rounded-lg border border-dashed border-slate-300 text-sm text-slate-400 dark:border-slate-700">
                    Solte aqui
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
