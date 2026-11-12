"use client"

import { useState } from "react"
import { Palette, Tag } from "lucide-react"
import { toast } from "sonner"

import { BareButton, Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"

import { useCreateWorkTag } from "./use-work-items"
import type { WorkTag } from "./types"

const TAG_COLOR_PRESETS = [
  "#2563eb",
  "#7c3aed",
  "#db2777",
  "#e11d48",
  "#ea580c",
  "#ca8a04",
  "#16a34a",
  "#0d9488",
  "#475569",
]

interface TagCreatorProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated?: (tag: WorkTag) => void
}

export function TagCreator({ open, onOpenChange, onCreated }: TagCreatorProps) {
  const [title, setTitle] = useState("")
  const [color, setColor] = useState(TAG_COLOR_PRESETS[0])
  const createMutation = useCreateWorkTag()

  const reset = () => {
    setTitle("")
    setColor(TAG_COLOR_PRESETS[0])
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const cleanTitle = title.trim().replace(/\s+/g, " ")
    if (!cleanTitle) {
      toast.error("Informe o título da etiqueta.")
      return
    }

    try {
      const created = await createMutation.mutateAsync({ title: cleanTitle, color })
      reset()
      onOpenChange(false)
      onCreated?.(created)
      toast.success("Etiqueta criada com sucesso.")
    } catch {
      toast.error("Não foi possível criar a etiqueta. Verifique se o título já existe.")
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] text-foreground">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-semibold">
            <Tag className="size-4 text-primary" /> Nova etiqueta
          </DialogTitle>
          <DialogDescription className="text-xs">
            Crie uma etiqueta para organizar e localizar as demandas com rapidez.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="tag-title" className="text-xs font-medium text-foreground">Título da etiqueta</Label>
            <Input
              id="tag-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Ex.: Cliente prioritário"
              autoFocus
              maxLength={80}
            />
          </div>

          <div className="space-y-2">
            <Label className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
              <Palette className="size-3.5 text-muted-foreground" /> Cor
            </Label>
            <div className="flex flex-wrap items-center gap-2.5">
              {TAG_COLOR_PRESETS.map((preset) => (
                <BareButton
                  key={preset}
                  type="button"
                  onClick={() => setColor(preset)}
                  className="size-7 rounded-full border border-white dark:border-[#131316] outline-none ring-offset-2 transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring"
                  style={{ backgroundColor: preset, boxShadow: color === preset ? `0 0 0 2px ${preset}` : undefined }}
                  aria-label={`Selecionar cor ${preset}`}
                  aria-pressed={color === preset}
                />
              ))}
              <label className="relative flex size-7 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316]">
                <Input
                  type="color"
                  value={color}
                  onChange={(event) => setColor(event.target.value)}
                  className="absolute inset-0 size-full cursor-pointer opacity-0"
                  aria-label="Escolher outra cor"
                />
                <span className="size-5 rounded-full border border-zinc-200/80 dark:border-zinc-800/80" style={{ backgroundColor: color }} />
              </label>
            </div>
            <p className="text-[11px] text-muted-foreground">A cor será usada nos chips da etiqueta em todas as visualizações.</p>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={!title.trim() || createMutation.isPending}>
              {createMutation.isPending ? <Spinner size="xs" variant="current" /> : <Tag className="size-3.5" />}
              Criar etiqueta
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
