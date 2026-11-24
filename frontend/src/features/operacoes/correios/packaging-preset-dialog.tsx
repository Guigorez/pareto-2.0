"use client"

import React, { useState } from "react"
import { PackagePlus, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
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
  CorreiosEmbalagemPreset,
  useCreateCorreiosEmbalagem,
  useDeleteCorreiosEmbalagem,
} from "@/hooks/use-correios"

interface PackagingPresetDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  presets: CorreiosEmbalagemPreset[]
  onSelectCreated?: (preset: CorreiosEmbalagemPreset) => void
}

export function PackagingPresetDialog({
  open,
  onOpenChange,
  presets,
  onSelectCreated,
}: PackagingPresetDialogProps) {
  const { mutateAsync: createPreset, isPending: isSaving } = useCreateCorreiosEmbalagem()
  const { mutateAsync: deletePreset, isPending: isDeleting } = useDeleteCorreiosEmbalagem()

  const [nome, setNome] = useState("")
  const [formato, setFormato] = useState<"1" | "2" | "3">("2")
  const [altura, setAltura] = useState("30")
  const [largura, setLargura] = useState("25")
  const [comprimento, setComprimento] = useState("30")
  const [diametro, setDiametro] = useState("0")
  const [peso, setPeso] = useState("3000")
  const [valorPadrao, setValorPadrao] = useState("")

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!nome.trim()) {
      toast.error("Informe o nome do produto / embalagem.")
      return
    }
    const pesoNum = parseInt(peso, 10)
    if (!pesoNum || pesoNum <= 0) {
      toast.error("Informe o peso em gramas.")
      return
    }
    const parsedValor = valorPadrao.trim()
      ? parseFloat(valorPadrao.trim().replace(",", "."))
      : null
    if (parsedValor !== null && (Number.isNaN(parsedValor) || parsedValor < 0)) {
      toast.error("Informe um valor padrão válido.")
      return
    }

    try {
      const updated = await createPreset({
        nome: nome.trim(),
        formato_objeto: formato,
        altura_cm: formato === "2" ? parseInt(altura, 10) || 0 : 0,
        largura_cm: formato === "2" ? parseInt(largura, 10) || 0 : 0,
        comprimento_cm: formato !== "1" ? parseInt(comprimento, 10) || 0 : 0,
        diametro_cm: formato === "3" ? parseInt(diametro, 10) || 0 : 0,
        peso_gramas: pesoNum,
        valor_padrao: parsedValor,
      })
      const created = updated[updated.length - 1]
      if (created && onSelectCreated) {
        onSelectCreated(created)
      }
      setNome("")
      setValorPadrao("")
      toast.success("Embalagem cadastrada no dropdown!")
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao salvar embalagem."
      toast.error("Não foi possível cadastrar", { description: msg })
    }
  }

  const handleDelete = async (preset: CorreiosEmbalagemPreset) => {
    try {
      await deletePreset(preset.id)
      toast.success(`"${preset.nome}" removida.`)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao remover embalagem."
      toast.error("Não foi possível remover", { description: msg })
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <PackagePlus className="w-4 h-4" />
            Cadastro de Produtos / Embalagens
          </DialogTitle>
          <DialogDescription>
            Salve medidas e pesos padrão para preencher rapidamente no dropdown da pré-postagem.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-3 text-xs border-b border-border pb-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-5 space-y-1">
              <Label className="text-[11px]">Nome (ex.: 6L, Mixer) *</Label>
              <Input
                value={nome}
                maxLength={60}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex.: 5,5L"
                className="h-8 text-xs"
              />
            </div>
            <div className="sm:col-span-4 space-y-1">
              <Label className="text-[11px]">Formato</Label>
              <Select value={formato} onValueChange={(v) => setFormato(v as "1" | "2" | "3")}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="2">Pacote / Caixa</SelectItem>
                  <SelectItem value="1">Envelope</SelectItem>
                  <SelectItem value="3">Cilindro / Rolo</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-3 space-y-1">
              <Label className="text-[11px]">Valor (R$)</Label>
              <Input
                value={valorPadrao}
                onChange={(e) => setValorPadrao(e.target.value)}
                placeholder="249,90"
                className="h-8 text-xs font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <div className="space-y-1">
              <Label className="text-[11px]">Alt (cm)</Label>
              <Input
                type="number"
                disabled={formato !== "2"}
                value={altura}
                onChange={(e) => setAltura(e.target.value)}
                className="h-8 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px]">Larg (cm)</Label>
              <Input
                type="number"
                disabled={formato !== "2"}
                value={largura}
                onChange={(e) => setLargura(e.target.value)}
                className="h-8 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px]">Comp (cm)</Label>
              <Input
                type="number"
                disabled={formato === "1"}
                value={comprimento}
                onChange={(e) => setComprimento(e.target.value)}
                className="h-8 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px]">Diâm (cm)</Label>
              <Input
                type="number"
                disabled={formato !== "3"}
                value={diametro}
                onChange={(e) => setDiametro(e.target.value)}
                className="h-8 text-xs font-mono"
              />
            </div>
            <div className="space-y-1 col-span-2 sm:col-span-1">
              <Label className="text-[11px]">Peso (g) *</Label>
              <Input
                type="number"
                min={1}
                max={30000}
                value={peso}
                onChange={(e) => setPeso(e.target.value)}
                className="h-8 text-xs font-mono"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={isSaving} className="h-8 text-xs">
              {isSaving ? "Salvando..." : "Salvar embalagem"}
            </Button>
          </div>
        </form>

        <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
          <div className="text-[11px] font-medium text-muted-foreground mb-1">
            Cadastrados ({presets.length})
          </div>
          {presets.map((p) => (
            <div
              key={p.id}
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border border-border/70 text-xs"
            >
              <div className="font-mono text-foreground">
                <strong className="font-sans">{p.nome}</strong>{" "}
                <span className="text-muted-foreground">
                  (A:{p.altura_cm} L:{p.largura_cm} C:{p.comprimento_cm} P:{p.peso_gramas})
                </span>
                {p.valor_padrao != null && p.valor_padrao > 0 && (
                  <span className="text-sky-600 dark:text-sky-400 ml-1.5 font-semibold">
                    R$ {p.valor_padrao.toFixed(2).replace(".", ",")}
                  </span>
                )}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isDeleting}
                onClick={() => handleDelete(p)}
                className="h-7 w-7 p-0 text-rose-600 hover:text-rose-700"
                title="Remover embalagem"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            </div>
          ))}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
