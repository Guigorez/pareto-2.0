"use client"

import { useState } from "react"
import { Plus, Tag, Trash2 } from "lucide-react"

import { BareButton, Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { TagBadge } from "@/components/ui/tag-badge"
import { cn } from "@/lib/utils"

import { DEFAULT_TAG_PALETTE } from "./assistencia-config"
import type { AssistenciaTag } from "./types"

interface TagManagerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  tags: AssistenciaTag[]
  onAddTag: (name: string, color?: string) => void
  onDeleteTag: (name: string) => void
}

export function TagManagerDialog({
  open,
  onOpenChange,
  tags,
  onAddTag,
  onDeleteTag,
}: TagManagerDialogProps) {
  const [newTagName, setNewTagName] = useState("")
  const [selectedColor, setSelectedColor] = useState(DEFAULT_TAG_PALETTE[0])

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newTagName.trim()) return
    onAddTag(newTagName.trim(), selectedColor)
    setNewTagName("")
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80 p-4 sm:p-6 gap-4">
        <DialogHeader className="pr-8">
          <DialogTitle className="flex items-center gap-2 text-sm font-semibold">
            <Tag className="size-4 text-primary" />
            <span>Gerenciar Etiquetas</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Crie e personalize etiquetas para categorizar chamados de garantia e reparo.
          </DialogDescription>
        </DialogHeader>

        {/* Formulário de Criação */}
        <form onSubmit={handleCreate} className="space-y-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] p-4">
          <div className="space-y-1.5">
            <Label htmlFor="tag-name" className="text-xs">
              Nova etiqueta
            </Label>
            <div className="flex gap-2">
              <Input
                id="tag-name"
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                placeholder="Ex: Troca Imediata, Defeito de Lote..."
                className="h-8 text-xs bg-white dark:bg-[#131316]"
              />
              <Button type="submit" size="sm" className="gap-1">
                <Plus className="size-3.5" /> Adicionar
              </Button>
            </div>
          </div>

          {/* Seletor de Cores */}
          <div className="space-y-1">
            <span className="text-[11px] text-muted-foreground">Cor da etiqueta:</span>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {DEFAULT_TAG_PALETTE.map((color) => (
                <BareButton
                  key={color}
                  type="button"
                  onClick={() => setSelectedColor(color)}
                  aria-pressed={selectedColor === color}
                  className={cn(
                    "size-5 rounded-full transition-transform cursor-pointer",
                    selectedColor === color
                      ? "scale-125 ring-2 ring-offset-2 ring-foreground ring-offset-zinc-50 dark:ring-offset-[#18181b]"
                      : "hover:scale-110",
                  )}
                  style={{ backgroundColor: color }}
                  aria-label={`Selecionar cor ${color}`}
                />
              ))}
            </div>
          </div>
        </form>

        {/* Lista de Etiquetas Cadastradas */}
        <div className="space-y-2">
          <span className="text-xs font-semibold text-foreground">
            Etiquetas cadastradas ({tags.length})
          </span>
          <div className="max-h-56 space-y-1 overflow-y-auto pr-1">
            {tags.length > 0 ? (
              tags.map((tag) => (
                <div
                  key={tag.name}
                  className="flex items-center justify-between rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] px-2.5 py-1.5 text-xs"
                >
                  <div className="flex min-w-0 items-center">
                    <TagBadge color={tag.color} className="max-w-[240px] truncate">
                      {tag.name}
                    </TagBadge>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8 text-muted-foreground hover:text-rose-600 cursor-pointer"
                    onClick={() => onDeleteTag(tag.name)}
                    title={`Excluir etiqueta "${tag.name}"`}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              ))
            ) : (
              <p className="py-4 text-center text-xs text-muted-foreground">
                Nenhuma etiqueta cadastrada.
              </p>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
