"use client"

import { useState } from "react"
import { Bot, CheckCircle2, Link2, ListChecks, PencilLine, Plus, Trash2 } from "lucide-react"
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
import { useUserContext } from "@/context/UserContext"
import { useMyEffectiveAccess } from "@/hooks/use-organization"
import { cn } from "@/lib/utils"

import type {
  FocusCompletionCriterion,
  FocusCopilotSuggestion,
  FocusEvidence,
  TaskFocusPlan,
  TaskFocusPlanUpdate,
} from "./my-day-types"
import { useSuggestFocusPlan, useUpdateFocusPlan } from "./use-my-day"
import { TaskExecutionPanel } from "./task-execution-panel"

interface FocusPlanEditorProps {
  date: string
  plan: TaskFocusPlan
  dark?: boolean
}

interface FocusPlanFormProps extends FocusPlanEditorProps {
  onSaved: () => void
  canSuggestAi: boolean
}

function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`
}

function FocusPlanForm({ date, plan, onSaved, canSuggestAi }: FocusPlanFormProps) {
  const [objective, setObjective] = useState(plan.objective)
  const [nextAction, setNextAction] = useState(plan.next_action ?? "")
  const [criteria, setCriteria] = useState<FocusCompletionCriterion[]>(plan.completion_criteria)
  const [evidence, setEvidence] = useState<FocusEvidence[]>(plan.evidence)
  const mutation = useUpdateFocusPlan(date)
  const suggestionMutation = useSuggestFocusPlan()
  const [suggestion, setSuggestion] = useState<FocusCopilotSuggestion | null>(null)

  const handleSuggest = () => {
    suggestionMutation.mutate(plan.task_id, {
      onSuccess: (result) => {
        setSuggestion(result)
        toast.success("Sugestão de plano pronta para revisão.")
      },
      onError: () => toast.error("Não foi possível consultar o copiloto agora."),
    })
  }

  const applySuggestion = () => {
    if (!suggestion) return
    setObjective(suggestion.objective)
    setNextAction(suggestion.next_action ?? "")
    setCriteria(suggestion.completion_criteria)
    setSuggestion(null)
    toast.success("Sugestão aplicada ao editor. Revise antes de salvar.")
  }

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

        <section className="space-y-3 rounded-xl border border-indigo-500/20 bg-indigo-500/5 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-md border border-indigo-500/20 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                <Bot className="size-3.5" />
              </span>
              <div>
                <h3 className="text-xs font-semibold text-foreground">Copiloto de execução</h3>
                <p className="mt-0.5 max-w-xl text-[11px] text-muted-foreground">Analisa o contexto da tarefa e propõe um caminho. Nada é salvo sem sua revisão.</p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleSuggest}
              disabled={!canSuggestAi || suggestionMutation.isPending || mutation.isPending}
              title={canSuggestAi ? "Pedir uma sugestão de execução" : "Você não tem permissão para usar o copiloto de IA"}
              className="h-8 gap-1.5 border-indigo-500/25 bg-white dark:bg-[#131316] text-[11px] text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10"
            >
              {suggestionMutation.isPending ? <Spinner size="xs" variant="current" /> : <Bot className="size-3.5" />}
              Sugerir com IA
            </Button>
          </div>

          {suggestion ? (
            <div className="space-y-3 rounded-lg border border-indigo-500/20 bg-white dark:bg-[#131316] p-3">
              <div>
                <p className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">Sugestão para revisar</p>
                <p className="mt-1 text-xs font-semibold text-foreground">{suggestion.objective}</p>
              </div>
              <div className="grid gap-2 text-[11px] text-muted-foreground sm:grid-cols-2">
                <p><span className="font-semibold text-foreground">Próxima ação:</span> {suggestion.next_action || "Não definida"}</p>
                <p><span className="font-semibold text-foreground">Critérios:</span> <span className="font-mono tabular-nums">{suggestion.completion_criteria.length}</span></p>
              </div>
              <p className="text-[11px] leading-relaxed text-muted-foreground">{suggestion.rationale}</p>
              {suggestion.risks.length > 0 ? (
                <div className="rounded-md border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/20 dark:text-amber-200">
                  <span className="font-semibold">Atenções:</span> {suggestion.risks.join(" · ")}
                </div>
              ) : null}
              <div className="flex justify-end gap-2">
                <Button type="button" size="sm" variant="ghost" onClick={() => setSuggestion(null)} className="h-8 text-[11px]">Descartar</Button>
                <Button type="button" size="sm" onClick={applySuggestion} className="h-8 gap-1.5 text-[11px]"><CheckCircle2 className="size-3.5" /> Aplicar ao editor</Button>
              </div>
            </div>
          ) : null}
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
  const { currentUser } = useUserContext()
  const accessQuery = useMyEffectiveAccess(Boolean(currentUser))
  const canSuggestAi = Boolean(
    currentUser?.is_superuser || accessQuery.data?.capabilities.includes("tasks.focus_ai_suggest"),
  )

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
          canSuggestAi={canSuggestAi}
          onSaved={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
