'use client'

import React, { useState, useEffect } from "react"
import { 
  Truck, 
  MapPin, 
  Package, 
  Clock, 
  Check, 
  ArrowRight, 
  AlertCircle, 
  Loader2, 
  Sparkles,
  ShieldCheck,
  Scale
} from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { 
  useCalculateShipping, 
  ShippingServiceOption, 
  ShippingQuoteResponse 
} from "@/hooks/use-shipping"
import { cn } from "@/lib/utils"

interface ShippingCalculatorModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  productSku?: string | null
  productName?: string | null
  initialWeight?: number | null
  initialHeight?: number | null
  initialWidth?: number | null
  initialLength?: number | null
  declaredValue?: number | null
  onSelectFreight?: (option: ShippingServiceOption, quote: ShippingQuoteResponse) => void
}

const formatCurrency = (val: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(val)

export function ShippingCalculatorModal({
  open,
  onOpenChange,
  productSku,
  productName,
  initialWeight,
  initialHeight,
  initialWidth,
  initialLength,
  declaredValue,
  onSelectFreight,
}: ShippingCalculatorModalProps) {
  const [destCep, setDestCep] = useState("01310-100") // Default SP Paulista
  const [weightKg, setWeightKg] = useState<number>(initialWeight || 1.0)
  const [lengthCm, setLengthCm] = useState<number>(initialLength || 20.0)
  const [widthCm, setWidthCm] = useState<number>(initialWidth || 15.0)
  const [heightCm, setHeightCm] = useState<number>(initialHeight || 10.0)
  const [quantity, setQuantity] = useState<number>(1)
  const [decVal, setDecVal] = useState<number>(declaredValue || 0.0)
  const [includeInsurance, setIncludeInsurance] = useState<boolean>(false)

  const { mutate: calculate, isPending, data: quoteResult, error, reset } = useCalculateShipping()

  // Sincronizar props iniciais quando o modal abre ou quando as props do produto atualizarem
  useEffect(() => {
    if (open) {
      if (initialWeight !== undefined && initialWeight !== null && initialWeight > 0) {
        setWeightKg(initialWeight)
      }
      if (initialLength !== undefined && initialLength !== null && initialLength > 0) {
        setLengthCm(initialLength)
      }
      if (initialWidth !== undefined && initialWidth !== null && initialWidth > 0) {
        setWidthCm(initialWidth)
      }
      if (initialHeight !== undefined && initialHeight !== null && initialHeight > 0) {
        setHeightCm(initialHeight)
      }
      if (declaredValue !== undefined && declaredValue !== null && declaredValue > 0) {
        setDecVal(declaredValue)
      }
      reset()
    }
  }, [open, initialWeight, initialLength, initialWidth, initialHeight, declaredValue, reset])

  const handleCalculate = (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!destCep || destCep.replace(/\D/g, "").length !== 8) return

    calculate({
      product_sku: productSku || undefined,
      dest_cep: destCep,
      weight_kg: weightKg,
      length_cm: lengthCm,
      width_cm: widthCm,
      height_cm: heightCm,
      quantity: quantity,
      declared_value: includeInsurance ? decVal : 0.0,
    })
  }

  const formatCepInput = (val: string) => {
    const raw = val.replace(/\D/g, "").slice(0, 8)
    if (raw.length > 5) {
      return `${raw.slice(0, 5)}-${raw.slice(5)}`
    }
    return raw
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto p-6 bg-card border-border">
        <DialogHeader className="space-y-2 pb-2 border-b border-border">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 shadow-2xs">
                <Truck className="w-5 h-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold text-foreground font-display flex items-center gap-2">
                  Cálculo de Frete Correios
                  <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md bg-muted text-muted-foreground">
                    PAC & SEDEX
                  </span>
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                  <MapPin className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Origem: <strong>Itajaí - SC (88316-000)</strong></span>
                </DialogDescription>
              </div>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleCalculate} noValidate className="space-y-4 pt-1">
          {/* Produto Identificado */}
          {productName && (
            <div className="p-3 bg-muted/30 border border-border rounded-lg flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Package className="w-4 h-4 text-primary shrink-0" />
                <div className="truncate">
                  <span className="font-semibold text-foreground">{productName}</span>
                  {productSku && (
                    <span className="text-[10px] text-muted-foreground ml-2 font-mono">
                      SKU: {productSku}
                    </span>
                  )}
                </div>
              </div>
              <span className={cn(
                "text-[10px] font-semibold shrink-0 px-2 py-0.5 rounded font-mono",
                initialWeight && initialWeight > 0 
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" 
                  : "text-muted-foreground"
              )}>
                {initialWeight && initialWeight > 0 ? "✓ Catálogo Carregado" : "Dimensões Estimadas"}
              </span>
            </div>
          )}

          {/* Grid de Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* CEP de Destino */}
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs font-semibold text-foreground">CEP de Destino</Label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <MapPin className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type="text"
                    placeholder="00000-000"
                    value={destCep}
                    onChange={(e) => setDestCep(formatCepInput(e.target.value))}
                    className="pl-9 h-9 text-xs font-mono font-bold bg-background border-border shadow-2xs"
                    maxLength={9}
                    required
                  />
                </div>
                <Button
                  type="submit"
                  disabled={isPending || destCep.replace(/\D/g, "").length !== 8}
                  className="h-9 px-4 text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 shadow-2xs cursor-pointer"
                >
                  {isPending ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                      Calculando...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5 mr-1.5 text-amber-400" />
                      Calcular
                    </>
                  )}
                </Button>
              </div>
            </div>

            {/* Peso e Quantidade */}
            <div className="space-y-1.5">
              <Label className="text-[11px] text-muted-foreground">Peso Bruto Unitário (kg)</Label>
              <div className="relative">
                <Scale className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="number"
                  step="any"
                  min="0.01"
                  value={weightKg}
                  onChange={(e) => setWeightKg(Number(e.target.value))}
                  className="pl-8 h-8 text-xs font-mono bg-background border-border shadow-2xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] text-muted-foreground">Quantidade de Unidades</Label>
              <Input
                type="number"
                min="1"
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="h-8 text-xs font-mono bg-background border-border shadow-2xs"
              />
            </div>

            {/* Dimensões do Pacote */}
            <div className="sm:col-span-2 space-y-1.5">
              <Label className="text-[11px] text-muted-foreground">Dimensões Unitárias da Embalagem (cm)</Label>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <span className="text-[10px] text-muted-foreground block mb-0.5">Comprimento</span>
                  <Input
                    type="number"
                    step="any"
                    min="1"
                    value={lengthCm}
                    onChange={(e) => setLengthCm(Number(e.target.value))}
                    className="h-8 text-xs font-mono bg-background border-border shadow-2xs"
                    placeholder="C (cm)"
                  />
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground block mb-0.5">Largura</span>
                  <Input
                    type="number"
                    step="any"
                    min="1"
                    value={widthCm}
                    onChange={(e) => setWidthCm(Number(e.target.value))}
                    className="h-8 text-xs font-mono bg-background border-border shadow-2xs"
                    placeholder="L (cm)"
                  />
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground block mb-0.5">Altura</span>
                  <Input
                    type="number"
                    step="any"
                    min="1"
                    value={heightCm}
                    onChange={(e) => setHeightCm(Number(e.target.value))}
                    className="h-8 text-xs font-mono bg-background border-border shadow-2xs"
                    placeholder="A (cm)"
                  />
                </div>
              </div>
            </div>

            {/* Valor Declarado / Seguro Opcional */}
            <div className="sm:col-span-2 space-y-2 p-3 rounded-lg bg-muted/20 border border-border/60">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer text-foreground select-none">
                  <input
                    type="checkbox"
                    checked={includeInsurance}
                    onChange={(e) => setIncludeInsurance(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-border text-primary cursor-pointer"
                  />
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Incluir Declaração de Valor / Seguro dos Correios (Opcional)</span>
                </label>
                <span className="text-[10px] text-muted-foreground">Isento até R$ 24,50 (1% sobre excedente)</span>
              </div>

              {includeInsurance && (
                <div className="pt-1 flex items-center gap-2 animate-in fade-in-50 duration-200">
                  <span className="text-xs font-bold text-muted-foreground font-mono">R$</span>
                  <Input
                    type="number"
                    step="any"
                    min="0"
                    value={decVal}
                    onChange={(e) => setDecVal(Number(e.target.value))}
                    className="h-8 text-xs font-mono bg-background border-border shadow-2xs"
                    placeholder="Valor para seguro"
                  />
                </div>
              )}
            </div>
          </div>
        </form>

        {/* Mensagem de Erro */}
        {error && (
          <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-lg flex items-center gap-2 text-xs text-rose-600 dark:text-rose-400">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error.message || "Erro ao calcular frete. Verifique o CEP informado."}</span>
          </div>
        )}

        {/* Resultados da Cotação */}
        {quoteResult && (
          <div className="space-y-4 pt-2 animate-in fade-in-50 duration-300">
            {/* Resumo de Rota e Cubagem */}
            <div className="p-3 bg-muted/40 border border-border rounded-xl space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2">
                <div className="flex items-center gap-1.5 font-semibold text-foreground">
                  <MapPin className="w-3.5 h-3.5 text-primary" />
                  <span>
                    Destino: {quoteResult.destination_city || "Região"} / {quoteResult.destination_uf} ({quoteResult.destination_cep})
                  </span>
                </div>
                <Badge variant="outline" className="text-[10px] font-mono">
                  {quoteResult.destination_zone}
                </Badge>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] text-muted-foreground">
                <div>
                  <span>Peso Físico: </span>
                  <strong className="text-foreground font-mono">{quoteResult.physical_weight_kg.toFixed(2)} kg</strong>
                </div>
                <div>
                  <span>Peso Cúbico: </span>
                  <strong className="text-foreground font-mono">{quoteResult.cubic_weight_kg.toFixed(2)} kg</strong>
                </div>
                <div>
                  <span>Peso Cobrado: </span>
                  <strong className="text-foreground font-mono text-primary">{quoteResult.billed_weight_kg.toFixed(2)} kg</strong>
                  {quoteResult.billed_weight_kg > quoteResult.physical_weight_kg && (
                    <span className="text-[10px] text-amber-600 dark:text-amber-400 block font-semibold">
                      (Aplicada regra volumétrica)
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Lista de Opções: PAC e SEDEX */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {quoteResult.options.map((option) => (
                <div
                  key={option.service_code}
                  className={cn(
                    "p-4 rounded-xl border flex flex-col justify-between space-y-3 transition-all",
                    option.service_code === "SEDEX"
                      ? "bg-amber-500/5 border-amber-500/30 hover:border-amber-500/60"
                      : "bg-emerald-500/5 border-emerald-500/30 hover:border-emerald-500/60"
                  )}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs uppercase tracking-wide text-foreground flex items-center gap-1.5">
                        <Truck className="w-3.5 h-3.5 text-primary" />
                        {option.service_name}
                      </span>
                      {option.is_best_price && (
                        <span className="text-[10px] font-bold px-2 py-0.5 bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 rounded-full">
                          Menor Custo
                        </span>
                      )}
                      {option.is_fastest && (
                        <span className="text-[10px] font-bold px-2 py-0.5 bg-amber-500/20 text-amber-700 dark:text-amber-300 rounded-full">
                          Mais Rápido
                        </span>
                      )}
                    </div>

                    <div className="text-2xl font-bold font-display text-foreground tabular-nums">
                      {formatCurrency(option.price)}
                    </div>

                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                      <span>Prazo estimado: <strong>{option.delivery_days} dias úteis</strong></span>
                    </div>

                    {option.description && (
                      <p className="text-[10px] text-muted-foreground leading-tight pt-1">
                        {option.description}
                      </p>
                    )}
                  </div>

                  {onSelectFreight && (
                    <Button
                      type="button"
                      onClick={() => {
                        onSelectFreight(option, quoteResult)
                        onOpenChange(false)
                      }}
                      className={cn(
                        "w-full h-8 text-xs font-bold gap-1.5 cursor-pointer shadow-2xs",
                        option.service_code === "SEDEX"
                          ? "bg-amber-600 hover:bg-amber-700 text-white"
                          : "bg-emerald-600 hover:bg-emerald-700 text-white"
                      )}
                    >
                      <span>Aplicar este Frete</span>
                      <ArrowRight className="w-3 h-3" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
