'use client'

import { useState } from 'react'
import { ClipboardCheck, Plus, Save, Trash2 } from 'lucide-react'
import { toast } from 'sonner'

import {
  useResponsibilityChecklistTemplate,
  useUpsertResponsibilityChecklistTemplate,
  type ChecklistTemplateItem,
  type ResponsibilityChecklistTemplate,
} from '@/hooks/use-organization'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import mobile from './admin-mobile.module.css'

type ResponsibilityChecklistTemplateEditorProps = {
  responsibilityId: number
  responsibilityName: string
}

const emptyItem = (): ChecklistTemplateItem => ({ title: '', position: 0, required: true })

const PARETO_EASE = 'ease-[cubic-bezier(0.22,1,0.36,1)]'

export function ResponsibilityChecklistTemplateEditor({
  responsibilityId,
  responsibilityName,
}: ResponsibilityChecklistTemplateEditorProps) {
  const templateQuery = useResponsibilityChecklistTemplate(responsibilityId)
  if (templateQuery.isLoading) {
    return <div className="flex items-center gap-2 rounded-lg border border-dashed border-zinc-200/80 dark:border-zinc-800/80 p-3 text-[11px] text-muted-foreground motion-safe:animate-enter-smooth"><Spinner size="sm" variant="muted" /> Carregando checklist padrão...</div>
  }
  return <ResponsibilityChecklistTemplateForm responsibilityId={responsibilityId} responsibilityName={responsibilityName} template={templateQuery.data} templateUnavailable={templateQuery.isError} />
}

function ResponsibilityChecklistTemplateForm({
  responsibilityId,
  responsibilityName,
  template,
  templateUnavailable,
}: ResponsibilityChecklistTemplateEditorProps & {
  template?: ResponsibilityChecklistTemplate
  templateUnavailable: boolean
}) {
  const saveTemplate = useUpsertResponsibilityChecklistTemplate()
  const [name, setName] = useState(template?.name || `${responsibilityName} — checklist`)
  const [description, setDescription] = useState(template?.description || '')
  const [items, setItems] = useState<ChecklistTemplateItem[]>(template?.items || [])

  const updateItem = (index: number, patch: Partial<ChecklistTemplateItem>) => {
    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item))
  }

  const addItem = () => setItems((current) => [...current, { ...emptyItem(), position: current.length }])

  const removeItem = (index: number) => setItems((current) => current.filter((_item, itemIndex) => itemIndex !== index))

  const handleSave = async () => {
    if (!name.trim()) return
    if (items.some((item) => !item.title.trim())) {
      toast.error('Preencha ou remova os itens sem título.')
      return
    }
    try {
      await saveTemplate.mutateAsync({
        responsibilityId,
        name: name.trim(),
        description: description.trim() || null,
        is_active: true,
        expected_version: template?.version,
        items: items.map((item, index) => ({
          title: item.title.trim(),
          position: index,
          required: item.required,
        })),
      })
      toast.success('Checklist padrão salvo')
    } catch {
      toast.error('Não foi possível salvar o checklist padrão')
    }
  }

  return (
    <Card className="mt-3 rounded-xl border-dashed border-indigo-500/25 bg-indigo-500/[0.025] shadow-none motion-safe:animate-enter-smooth">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-sm text-foreground"><ClipboardCheck className="size-4 text-indigo-600 motion-safe:animate-pop-in dark:text-indigo-400" /> Checklist padrão</CardTitle>
        <CardDescription>Itens copiados para novas tarefas desta responsabilidade. Tarefas existentes não são alteradas.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5"><Label htmlFor={`template-name-${responsibilityId}`}>Nome</Label><Input id={`template-name-${responsibilityId}`} value={name} onChange={(event) => setName(event.target.value)} className={`transition-[border-color,box-shadow] duration-200 ${PARETO_EASE}`} /></div>
          <div className="space-y-1.5"><Label htmlFor={`template-description-${responsibilityId}`}>Descrição <span className="font-normal text-muted-foreground">(opcional)</span></Label><Input id={`template-description-${responsibilityId}`} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Critérios mínimos para concluir" className={`transition-[border-color,box-shadow] duration-200 ${PARETO_EASE}`} /></div>
        </div>
        <div className="space-y-2">
          {items.map((item, index) => (
            <div
              key={`${responsibilityId}-${index}`}
              style={{ animationDelay: `${Math.min(index, 8) * 32}ms` }}
              className={`flex items-center gap-2 rounded-lg border border-zinc-200/80 bg-white p-2 transition-[background-color,border-color,box-shadow] duration-200 ${PARETO_EASE} hover:border-indigo-500/35 hover:bg-indigo-500/[0.03] focus-within:border-indigo-500/45 focus-within:shadow-[0_0_0_3px_rgb(99_102_241/0.08)] motion-safe:animate-enter-smooth motion-reduce:transition-none dark:border-zinc-800/80 dark:bg-[#131316] ${mobile.checklistRow}`}
            >
              <span className="w-5 text-center font-mono text-[11px] tabular-nums text-muted-foreground transition-colors duration-200">{index + 1}</span>
              <Input aria-label={`Item ${index + 1}`} value={item.title} onChange={(event) => updateItem(index, { title: event.target.value })} placeholder="Ex.: Conferir evidência" className={`h-8 text-xs transition-[border-color,box-shadow] duration-200 ${PARETO_EASE}`} />
              <label className="flex shrink-0 items-center gap-1.5 text-[11px] text-muted-foreground transition-colors duration-200 hover:text-foreground"><Checkbox checked={item.required} onCheckedChange={(checked) => updateItem(index, { required: checked === true })} /> Obrigatório</label>
              <Button type="button" variant="ghost" size="icon" className={`size-8 shrink-0 text-muted-foreground transition-[color,background-color,scale] duration-200 ${PARETO_EASE} hover:bg-rose-500/10 hover:text-rose-600 active:scale-90 motion-reduce:transition-none dark:hover:text-rose-400`} onClick={() => removeItem(index)} aria-label={`Remover item ${index + 1}`}><Trash2 className="size-3.5" /></Button>
            </div>
          ))}
          {!items.length && <p className="rounded-lg border border-dashed border-zinc-200/80 p-3 text-center text-[11px] text-muted-foreground motion-safe:animate-enter-smooth dark:border-zinc-800/80">Nenhum critério padrão configurado.</p>}
        </div>
        <div className={`flex flex-wrap justify-between gap-2 ${mobile.checklistActions}`}>
          <Button type="button" variant="outline" size="sm" className={`group gap-1.5 transition-[scale,background-color,border-color] duration-200 ${PARETO_EASE} active:scale-[0.97] motion-reduce:transition-none`} onClick={addItem}><Plus className={`size-3.5 transition-transform duration-300 ${PARETO_EASE} group-hover:rotate-90`} /> Adicionar item</Button>
          <Button type="button" size="sm" className={`group/save gap-1.5 transition-[scale,background-color,box-shadow] duration-200 ${PARETO_EASE} active:scale-[0.97] motion-reduce:transition-none`} onClick={handleSave} disabled={saveTemplate.isPending || !name.trim()}>{saveTemplate.isPending ? <Spinner size="sm" variant="current" /> : <Save className={`size-3.5 transition-transform duration-300 ${PARETO_EASE} group-hover/save:-translate-y-0.5 group-hover/save:scale-110`} />} Salvar checklist</Button>
        </div>
        {templateUnavailable && <p className="text-[11px] text-muted-foreground motion-safe:animate-enter-smooth">Este checklist ainda não foi configurado; salvar criará o primeiro modelo.</p>}
      </CardContent>
    </Card>
  )
}
