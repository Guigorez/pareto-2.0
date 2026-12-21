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

export function ResponsibilityChecklistTemplateEditor({
  responsibilityId,
  responsibilityName,
}: ResponsibilityChecklistTemplateEditorProps) {
  const templateQuery = useResponsibilityChecklistTemplate(responsibilityId)
  if (templateQuery.isLoading) {
    return <div className="flex items-center gap-2 rounded-lg border border-dashed border-zinc-200/80 dark:border-zinc-800/80 p-3 text-[11px] text-muted-foreground"><Spinner size="sm" variant="muted" /> Carregando checklist padrão...</div>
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
    <Card className="mt-3 rounded-xl border-dashed border-indigo-500/25 bg-indigo-500/[0.025] shadow-none">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-sm text-foreground"><ClipboardCheck className="size-4 text-indigo-600 dark:text-indigo-400" /> Checklist padrão</CardTitle>
        <CardDescription>Itens copiados para novas tarefas desta responsabilidade. Tarefas existentes não são alteradas.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5"><Label htmlFor={`template-name-${responsibilityId}`}>Nome</Label><Input id={`template-name-${responsibilityId}`} value={name} onChange={(event) => setName(event.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor={`template-description-${responsibilityId}`}>Descrição <span className="font-normal text-muted-foreground">(opcional)</span></Label><Input id={`template-description-${responsibilityId}`} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Critérios mínimos para concluir" /></div>
        </div>
        <div className="space-y-2">
          {items.map((item, index) => (
            <div key={`${responsibilityId}-${index}`} className={`flex items-center gap-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-2 ${mobile.checklistRow}`}>
              <span className="w-5 text-center font-mono text-[11px] tabular-nums text-muted-foreground">{index + 1}</span>
              <Input aria-label={`Item ${index + 1}`} value={item.title} onChange={(event) => updateItem(index, { title: event.target.value })} placeholder="Ex.: Conferir evidência" className="h-8 text-xs" />
              <label className="flex shrink-0 items-center gap-1.5 text-[11px] text-muted-foreground"><Checkbox checked={item.required} onCheckedChange={(checked) => updateItem(index, { required: checked === true })} /> Obrigatório</label>
              <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0 text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400" onClick={() => removeItem(index)} aria-label={`Remover item ${index + 1}`}><Trash2 className="size-3.5" /></Button>
            </div>
          ))}
          {!items.length && <p className="rounded-lg border border-dashed border-zinc-200/80 dark:border-zinc-800/80 p-3 text-center text-[11px] text-muted-foreground">Nenhum critério padrão configurado.</p>}
        </div>
        <div className={`flex flex-wrap justify-between gap-2 ${mobile.checklistActions}`}>
          <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={addItem}><Plus className="size-3.5" /> Adicionar item</Button>
          <Button type="button" size="sm" className="gap-1.5" onClick={handleSave} disabled={saveTemplate.isPending || !name.trim()}>{saveTemplate.isPending ? <Spinner size="sm" variant="current" /> : <Save className="size-3.5" />} Salvar checklist</Button>
        </div>
        {templateUnavailable && <p className="text-[11px] text-muted-foreground">Este checklist ainda não foi configurado; salvar criará o primeiro modelo.</p>}
      </CardContent>
    </Card>
  )
}
