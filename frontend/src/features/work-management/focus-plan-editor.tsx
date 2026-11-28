"use client"

import { useState } from "react"
import { Link2, ListChecks, PencilLine, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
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
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"

import type {
  FocusCompletionCriterion,
  FocusEvidence,
  TaskFocusPlan,
  TaskFocusPlanUpdate,
} from "./my-day-types"
import { useUpdateFocusPlan } from "./use-my-day"
import { TaskExecutionPanel } from "./task-execution-panel"

interface FocusPlanEditorProps {
  date: string
  plan: TaskFocusPlan
  dark?: boolean
}

interface FocusPlanFormProps extends FocusPlanEditorProps {
  onSaved: () => void
}

function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`
}

function FocusPlanForm({ date, plan, onSaved }: FocusPlanFormProps) {
  const [objective, setObjective] = useState(plan.objective)
  const [nextAction, setNextAction] = useState(plan.next_action ?? "")
  const [criteria, setCriteria] = useState<FocusCompletionCriterion[]>(plan.completion_criteria)
  const [evidence, setEvidence] = useState<FocusEvidence[]>(plan.evidence)
  const mutation = useUpdateFocusPlan(date)

  const updateCriterion = (id: string, patch: Partial<FocusCompletionCriterion>) => {
    setCriteria((current) => current.map((item) => item.id === id ? { ...item, ...patch } : item))
  }

  const updateEvidence = (id: string, patch: Partial<FocusEvidence>) => {
    setEvidence((current) => current.map((item) => item.id === id ? { ...item, ...patch } : item))
  }

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const cleanObjective = objective.trim()
    if (!cleanObjective) {
      toast.error("Defina o resultado esperado antes de salvar.")
      return
    }
    if (criteria.some((item) => !item.title.trim())) {
      toast.error("Preencha ou remova os critérios vazios.")
      return
    }
    if (evidence.some((item) => !item.title.trim())) {
      toast.error("Preencha ou remova as evidências vazias.")
      return
    }

    const payload: TaskFocusPlanUpdate = {
      objective: cleanObjective,
      next_action: nextAction.trim() || null,
      completion_criteria: criteria.map((item) => ({ ...item, title: item.title.trim() })),
      evidence: evidence.map((item) => ({
        ...item,
        title: item.title.trim(),
        note: item.note?.trim() || undefined,
        url: item.url?.trim() || undefined,
      })),
      source: "manual",
    }

    mutation.mutate({ taskId: plan.task_id, payload }, {
      onSuccess: () => {
        toast.success("Plano de foco atualizado.")
        onSaved()
      },
      onError: () => toast.error("Não foi possível salvar o plano de foco."),
    })
  }

  return (
    <form onSubmit={handleSubmit} className="contents">
      <div className="max-h-[68vh] space-y-6 overflow-y-auto pr-1 custom-scrollbar">
        <section className="space-y-3">
          <div>
            <label htmlFor="focus-objective" className="text-xs font-semibold text-foreground">Resultado esperado</label>
            <p className="mt-0.5 text-[11px] text-muted-foreground">Descreva o que precisa ser verdade ao final da execução.</p>
          </div>
          <Textarea
            id="focus-objective"
            value={objective}
            onChange={(event) => setObjective(event.target.value)}
            className="min-h-24 resize-y"
            maxLength={5000}
          />
          <div>
            <label htmlFor="focus-next-action" className="text-xs font-semibold text-foreground">Próxima ação</label>
            <Input
              id="focus-next-action"
              value={nextAction}
              onChange={(event) => setNextAction(event.target.value)}
              placeholder="Ex.: abrir a planilha de custos e validar a margem"
              className="mt-2"
              maxLength={2000}
            />
          </div>
        </section>

        {/* Assistência Operacional & Vínculos Determinísticos */}
        <section className="space-y-3">
          <TaskExecutionPanel taskId={plan.task_id} canEdit={true} />
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-xs font-semibold text-foreground"><ListChecks className="size-4" /> Critérios de conclusão</h3>
              <p className="mt-0.5 text-[11px] text-muted-foreground">Critérios obrigatórios precisam ser verificados antes da conclusão.</p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setCriteria((current) => [
                ...current,
                { id: newId("criterion"), title: "", completed: false, required: true },
              ])}
              className="h-8 gap-1.5 text-[11px]"
            >
              <Plus className="size-3.5" /> Critério
            </Button>
          </div>
          <div className="space-y-2">
            {criteria.map((criterion) => (
              <div key={criterion.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-2.5">
                <Checkbox
                  checked={criterion.completed}
                  onCheckedChange={(checked) => updateCriterion(criterion.id, { completed: checked === true })}
                  aria-label={`Verificar ${criterion.title || "critério"}`}
                />
                <Input
                  value={criterion.title}
                  onChange={(event) => updateCriterion(criterion.id, { title: event.target.value })}
                  placeholder="O que comprova que esta entrega está pronta?"
                  className="h-8 border-0 bg-transparent px-1 shadow-none focus-visible:ring-0"
                  maxLength={255}
                />
                <Button type="button" size="icon-xs" variant="ghost" onClick={() => setCriteria((current) => current.filter((item) => item.id !== criterion.id))} aria-label="Remover critério">
                  <Trash2 className="size-3.5 text-muted-foreground" />
                </Button>
              </div>
            ))}
            {criteria.length === 0 ? <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">Nenhum critério definido.</p> : null}
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-xs font-semibold text-foreground"><Link2 className="size-4" /> Evidências</h3>
              <p className="mt-0.5 text-[11px] text-muted-foreground">Registre links, decisões ou artefatos produzidos.</p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setEvidence((current) => [
                ...current,
                { id: newId("evidence"), title: "", created_at: new Date().toISOString() },
              ])}
              className="h-8 gap-1.5 text-[11px]"
            >
              <Plus className="size-3.5" /> Evidência
            </Button>
          </div>
          <div className="space-y-2">
            {evidence.map((item) => (
              <div key={item.id} className="space-y-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-3">
                <div className="flex items-center gap-2">
                  <Input value={item.title} onChange={(event) => updateEvidence(item.id, { title: event.target.value })} placeholder="Título da evidência" className="h-8" maxLength={255} />
                  <Button type="button" size="icon-xs" variant="ghost" onClick={() => setEvidence((current) => current.filter((entry) => entry.id !== item.id))} aria-label="Remover evidência">
                    <Trash2 className="size-3.5 text-muted-foreground" />
                  </Button>
                </div>
                <Input value={item.url ?? ""} onChange={(event) => updateEvidence(item.id, { url: event.target.value })} placeholder="Link opcional" className="h-8" maxLength={2000} />
                <Textarea value={item.note ?? ""} onChange={(event) => updateEvidence(item.id, { note: event.target.value })} placeholder="Nota ou decisão registrada" className="min-h-16 resize-y" maxLength={2000} />
              </div>
            ))}
            {evidence.length === 0 ? <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">Nenhuma evidência registrada.</p> : null}
          </div>
        </section>
      </div>

      <DialogFooter className="border-t border-zinc-200/80 dark:border-zinc-800/80 pt-4">
        <Button type="submit" disabled={mutation.isPending} className="gap-1.5">
          {mutation.isPending ? <Spinner size="xs" variant="current" /> : null}
          Salvar plano
        </Button>
      </DialogFooter>
    </form>
  )
}

export function FocusPlanEditor({ date, plan, dark = true }: FocusPlanEditorProps) {
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="ghost" className={cn(
          "h-8 gap-1.5 border text-[11px]",
          dark
            ? "border-white/10 bg-white/5 text-white hover:bg-white/10 hover:text-white"
            : "border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] text-foreground hover:bg-zinc-50 dark:hover:bg-zinc-900 hover:text-foreground",
        )}>
          <PencilLine className="size-3.5" /> Ajustar plano
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316]">
        <DialogHeader>
          <DialogTitle>Plano de execução</DialogTitle>
          <DialogDescription>Defina o caminho e as provas necessárias para concluir esta atividade.</DialogDescription>
        </DialogHeader>
        <FocusPlanForm
          key={`${plan.task_id}:${plan.version}`}
          date={date}
          plan={plan}
          onSaved={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
