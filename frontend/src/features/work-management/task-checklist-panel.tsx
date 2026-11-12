"use client"

import { useState } from "react"
import { CheckCircle2, Circle, ListChecks, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { BareButton, Button } from "@/components/ui/button"
import { StatusBadge } from "@/components/ui/status-badge"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"

import {
  useAddWorkItemChecklistItem,
  useDeleteWorkItemChecklistItem,
  useUpdateWorkItemChecklistItem,
  useWorkItemChecklist,
} from "./use-work-items"
import type { WorkItemDependency } from "./types"

interface TaskChecklistPanelProps {
  taskId: number
  expectedVersion: number
  canEdit: boolean
  dependencies?: WorkItemDependency[]
}

export function TaskChecklistPanel({ taskId, expectedVersion, canEdit, dependencies = [] }: TaskChecklistPanelProps) {
  const checklistQuery = useWorkItemChecklist(taskId)
  const addMutation = useAddWorkItemChecklistItem()
  const updateMutation = useUpdateWorkItemChecklistItem()
  const deleteMutation = useDeleteWorkItemChecklistItem()
  const [title, setTitle] = useState("")
  const items = checklistQuery.data ?? []
  const pendingRequired = items.filter((item) => item.required && !item.completed).length

  const addItem = async () => {
    const cleanTitle = title.trim()
    if (!cleanTitle) return
    try {
      await addMutation.mutateAsync({
        id: taskId,
        payload: { title: cleanTitle, expected_version: expectedVersion },
      })
      setTitle("")
    } catch {
      toast.error("Não foi possível adicionar o critério. Atualize a tarefa e tente novamente.")
    }
  }

  const toggleItem = async (itemId: number, completed: boolean) => {
    try {
      await updateMutation.mutateAsync({
        id: taskId,
        itemId,
        payload: { completed, expected_version: expectedVersion },
      })
    } catch {
      toast.error("O checklist mudou. Atualize a tarefa antes de marcar este item.")
    }
  }

  const removeItem = async (itemId: number) => {
    try {
      await deleteMutation.mutateAsync({ id: taskId, itemId, expectedVersion })
    } catch {
      toast.error("Não foi possível remover o critério.")
    }
  }

  return (
    <section className="card-surface-elevated space-y-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-foreground"><ListChecks className="size-3.5 text-primary" /> Checklist de conclusão</h3>
          <p className="mt-1 text-[11px] text-muted-foreground">Critérios obrigatórios precisam estar concluídos antes de marcar a entrega como concluída.</p>
        </div>
        {items.length > 0 ? <StatusBadge size="xs" status={pendingRequired ? "warning" : "success"} className="font-mono tabular-nums">{pendingRequired ? `${pendingRequired} pendente${pendingRequired === 1 ? "" : "s"}` : "Tudo verificado"}</StatusBadge> : null}
      </div>
      {checklistQuery.isLoading ? <p className="flex items-center gap-2 text-[11px] text-muted-foreground"><Spinner size="xs" variant="muted" /> Carregando critérios...</p> : null}
      {checklistQuery.isError ? <p className="text-[11px] text-amber-700 dark:text-amber-300">Não foi possível carregar o checklist agora.</p> : null}
      {!checklistQuery.isLoading && !checklistQuery.isError && !items.length ? <p className="rounded-md border border-dashed border-zinc-200/80 dark:border-zinc-800/80 p-3 text-center text-[11px] text-muted-foreground">Nenhum critério foi definido para esta entrega.</p> : null}
      <div className="space-y-1.5">
        {items.map((item) => (
          <div key={item.id} className="flex items-center gap-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] px-2.5 py-2">
            <BareButton type="button" className="shrink-0 text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50" onClick={() => item.id && toggleItem(item.id, !item.completed)} disabled={!canEdit || !item.id || updateMutation.isPending} aria-label={item.completed ? "Desmarcar critério" : "Concluir critério"}>
              {item.completed ? <CheckCircle2 className="size-4 text-emerald-600" /> : <Circle className="size-4" />}
            </BareButton>
            <span className={cn("min-w-0 flex-1 text-xs", item.completed && "text-muted-foreground line-through")}>{item.title}{item.required ? <span className="ml-1 text-[10px] text-amber-600">obrigatório</span> : null}</span>
            {canEdit ? <Button type="button" variant="ghost" size="icon" className="size-7 text-muted-foreground hover:text-destructive" onClick={() => item.id && removeItem(item.id)} disabled={!item.id || deleteMutation.isPending} aria-label="Remover critério"><Trash2 className="size-3.5" /></Button> : null}
          </div>
        ))}
      </div>
      {dependencies.length > 0 ? <div className="space-y-1.5 border-t border-zinc-200/70 dark:border-zinc-800/70 pt-3"><p className="text-[11px] font-medium text-muted-foreground">Predecessoras</p>{dependencies.map((dependency) => <div key={dependency.id ?? `${dependency.task_id}-${dependency.depends_on_task_id}`} className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] px-2.5 py-2 text-[11px]"><span className="truncate text-foreground">{dependency.title || `Tarefa #${dependency.depends_on_task_id}`}</span><span className={dependency.is_satisfied ? "text-emerald-700 dark:text-emerald-300" : "text-amber-700 dark:text-amber-300"}>{dependency.is_satisfied ? "Concluída" : "Bloqueia"}</span></div>)}</div> : null}
      {canEdit ? <div className="flex items-center gap-2"><Input value={title} onChange={(event) => setTitle(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void addItem() } }} placeholder="Adicionar critério de aceite" className="h-8 text-xs" /><Button type="button" size="icon" className="size-8 shrink-0" onClick={() => void addItem()} disabled={!title.trim() || addMutation.isPending} aria-label="Adicionar critério">{addMutation.isPending ? <Spinner size="xs" variant="current" /> : <Plus className="size-3.5" />}</Button></div> : null}
    </section>
  )
}
