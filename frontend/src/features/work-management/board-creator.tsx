"use client"

import { useState } from "react"
import { LayoutDashboard } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"

import { useCreateWorkBoard } from "./use-work-items"
import type { WorkBoard } from "./types"

interface BoardCreatorProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: (board: WorkBoard) => void
}

export function BoardCreator({ open, onOpenChange, onCreated }: BoardCreatorProps) {
  const [name, setName] = useState("")
  const createMutation = useCreateWorkBoard()

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const cleanName = name.trim()
    if (!cleanName) {
      toast.error("Informe o nome do quadro.")
      return
    }

    try {
      const created = await createMutation.mutateAsync({
        name: cleanName,
      })
      setName("")
      onOpenChange(false)
      onCreated(created)
      toast.success("Quadro criado com sucesso.")
    } catch {
      toast.error("Não foi possível criar o quadro.")
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] text-foreground">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-semibold">
            <LayoutDashboard className="size-4 text-primary" /> Novo quadro
          </DialogTitle>
          <DialogDescription className="text-xs">
            Crie um espaço separado para organizar um fluxo de trabalho.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="board-name" className="text-xs font-medium text-foreground">
              Nome do quadro
            </label>
            <Input
              id="board-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ex.: Lançamento do produto"
              autoFocus
              maxLength={120}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!name.trim() || createMutation.isPending}>
              {createMutation.isPending ? <Spinner size="xs" variant="current" /> : <LayoutDashboard className="size-3.5" />}
              Criar quadro
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
