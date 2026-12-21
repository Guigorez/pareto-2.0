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

const fieldLabelClass = "text-[11px] font-medium text-[var(--aurora-muted)]"

const fieldControlClass =
  "h-8 rounded-lg border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] px-2.5 text-xs text-[var(--aurora-ink)] shadow-none outline-none transition-[border-color,box-shadow] placeholder:text-[var(--aurora-soft)] focus-visible:border-[var(--aurora-purple)] focus-visible:ring-2 focus-visible:ring-[var(--aurora-tint)] disabled:cursor-not-allowed disabled:bg-[var(--aurora-hover)] disabled:text-[var(--aurora-muted)] disabled:opacity-60"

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
      <DialogContent className="gap-5 rounded-2xl border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] p-5 text-[var(--aurora-ink)] shadow-xl sm:max-w-lg sm:p-6">
        <DialogHeader className="gap-1.5 pr-8">
          <div
            className="mb-1 flex size-9 items-center justify-center rounded-full bg-[var(--aurora-tint)] text-[var(--aurora-purple)]"
            aria-hidden="true"
          >
            <PackagePlus className="size-4" strokeWidth={1.75} />
          </div>
          <DialogTitle className="font-[var(--aurora-serif)] text-xl font-normal leading-tight tracking-tight text-[var(--aurora-ink)]">
            Cadastro de Produtos / Embalagens
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed text-[var(--aurora-muted)]">
            Salve medidas e pesos padrão para preencher rapidamente no dropdown da pré-postagem.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSave}
          className="space-y-3 border-b border-[var(--aurora-line)] pb-4 text-xs"
        >
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <div className="space-y-1.5 sm:col-span-5">
              <Label className={fieldLabelClass}>Nome (ex.: 6L, Mixer) *</Label>
              <Input
                value={nome}
                maxLength={60}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex.: 5,5L"
                className={fieldControlClass}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-4">
              <Label className={fieldLabelClass}>Formato</Label>
              <Select value={formato} onValueChange={(v) => setFormato(v as "1" | "2" | "3")}>
                <SelectTrigger className={fieldControlClass}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-[var(--aurora-ink)]">
                  <SelectItem value="2">Pacote / Caixa</SelectItem>
                  <SelectItem value="1">Envelope</SelectItem>
                  <SelectItem value="3">Cilindro / Rolo</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 sm:col-span-3">
              <Label className={fieldLabelClass}>Valor (R$)</Label>
              <Input
                value={valorPadrao}
                onChange={(e) => setValorPadrao(e.target.value)}
                placeholder="249,90"
                className={`${fieldControlClass} font-mono tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <div className="space-y-1.5">
              <Label className={fieldLabelClass}>Alt (cm)</Label>
              <Input
                type="number"
                disabled={formato !== "2"}
                value={altura}
                onChange={(e) => setAltura(e.target.value)}
                className={`${fieldControlClass} font-mono tabular-nums`}
              />
            </div>
            <div className="space-y-1.5">
              <Label className={fieldLabelClass}>Larg (cm)</Label>
              <Input
                type="number"
                disabled={formato !== "2"}
                value={largura}
                onChange={(e) => setLargura(e.target.value)}
                className={`${fieldControlClass} font-mono tabular-nums`}
              />
            </div>
            <div className="space-y-1.5">
              <Label className={fieldLabelClass}>Comp (cm)</Label>
              <Input
                type="number"
                disabled={formato === "1"}
                value={comprimento}
                onChange={(e) => setComprimento(e.target.value)}
                className={`${fieldControlClass} font-mono tabular-nums`}
              />
            </div>
            <div className="space-y-1.5">
              <Label className={fieldLabelClass}>Diâm (cm)</Label>
              <Input
                type="number"
                disabled={formato !== "3"}
                value={diametro}
                onChange={(e) => setDiametro(e.target.value)}
                className={`${fieldControlClass} font-mono tabular-nums`}
              />
            </div>
            <div className="col-span-2 space-y-1.5 sm:col-span-1">
              <Label className={fieldLabelClass}>Peso (g) *</Label>
              <Input
                type="number"
                min={1}
                max={30000}
                value={peso}
                onChange={(e) => setPeso(e.target.value)}
                className={`${fieldControlClass} font-mono tabular-nums`}
              />
            </div>
          </div>

          <div className="flex justify-end pt-0.5">
            <Button
              type="submit"
              size="sm"
              disabled={isSaving}
              className="h-9 max-sm:h-10 rounded-lg bg-[var(--aurora-purple)] px-3.5 text-xs font-medium text-[var(--aurora-canvas)] shadow-none transition-colors hover:bg-[var(--aurora-deep)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)] disabled:opacity-50"
            >
              {isSaving ? "Salvando..." : "Salvar embalagem"}
            </Button>
          </div>
        </form>

        <div className="space-y-2">
          <div className="text-[11px] font-medium text-[var(--aurora-muted)]">
            Cadastrados ({presets.length})
          </div>
          {presets.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--aurora-line)] bg-[var(--aurora-panel)] px-4 py-6 text-center text-xs text-[var(--aurora-muted)]">
              Nenhuma embalagem cadastrada ainda.
            </div>
          ) : (
            <div className="max-h-56 overflow-y-auto rounded-xl border border-[var(--aurora-line)] bg-[var(--aurora-panel)]">
              <div className="divide-y divide-[var(--aurora-line)]">
                {presets.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-3 px-3 py-2 text-xs transition-colors hover:bg-[var(--aurora-hover)]"
                  >
                    <div className="min-w-0 text-[var(--aurora-ink)]">
                      <strong className="font-medium text-[var(--aurora-ink)]">{p.nome}</strong>{" "}
                      <span className="font-mono tabular-nums text-[var(--aurora-muted)]">
                        A:{p.altura_cm} L:{p.largura_cm} C:{p.comprimento_cm} P:{p.peso_gramas}
                      </span>
                      {p.valor_padrao != null && p.valor_padrao > 0 && (
                        <span className="ml-1.5 font-medium tabular-nums text-[var(--aurora-green)]">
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
                      className="h-7 w-7 shrink-0 rounded-lg p-0 text-[var(--aurora-muted)] shadow-none hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                      title="Remover embalagem"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="border-t border-[var(--aurora-line)] pt-4">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="h-9 max-sm:h-10 rounded-lg border border-[var(--aurora-line)] bg-transparent px-3.5 text-xs font-medium text-[var(--aurora-ink)] shadow-none hover:bg-[var(--aurora-hover)] hover:text-[var(--aurora-ink)] dark:border-[var(--aurora-line)] dark:bg-transparent dark:text-[var(--aurora-ink)] dark:hover:bg-[var(--aurora-hover)]"
          >
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
