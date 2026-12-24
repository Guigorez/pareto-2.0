'use client'
import { Checkbox } from "@/components/ui/checkbox"

import React, { useState, useEffect } from "react"
import {
  Truck,
  MapPin,
  Package,
  Clock,
  ArrowRight,
  AlertCircle,
  Calculator,
  ShieldCheck,
  Scale,
} from "lucide-react"
import { Spinner } from "@/components/ui/spinner"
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
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto p-6 bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80 duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0">
        <DialogHeader className="space-y-2 pb-2 border-b border-zinc-200/80 dark:border-zinc-800/80">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400">
                <Truck className="w-5 h-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-semibold text-foreground flex items-center gap-2">
                  Cálculo de Frete Correios
                  <Badge variant="secondary" size="xs" className="font-mono">
                    PAC & SEDEX
                  </Badge>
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
            <div className="card-surface-elevated p-3 bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Package className="w-4 h-4 text-indigo-500 shrink-0" />
                <div className="truncate">
                  <span className="font-semibold text-foreground">{productName}</span>
                  {productSku && (
                    <span className="text-[10px] text-muted-foreground ml-2 font-mono">
                      SKU: {productSku}
                    </span>
                  )}
                </div>
              </div>
              <Badge variant={initialWeight && initialWeight > 0 ? "success" : "secondary"} size="xs" className="shrink-0 font-mono">
                {initialWeight && initialWeight > 0 ? "Catálogo Carregado" : "Dimensões Estimadas"}
              </Badge>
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
                    className="pl-9 h-9 text-xs font-mono font-bold tabular-nums"
                    maxLength={9}
                    required
                  />
                </div>
                <Button
                  type="submit"
                  variant="default"
                  size="sm"
                  disabled={isPending || destCep.replace(/\D/g, "").length !== 8}
                  className="h-9 px-4 text-xs font-semibold gap-1.5 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.97] motion-reduce:transition-none"
                >
                  {isPending ? (
                    <>
                      <Spinner size="xs" variant="inverted" />
                      Calculando...
                    </>
                  ) : (
                    <>
                      <Calculator className="w-3.5 h-3.5" />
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
                  className="pl-8 h-8 text-xs font-mono tabular-nums"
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
                className="h-8 text-xs font-mono tabular-nums"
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
                    className="h-8 text-xs font-mono tabular-nums"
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
                    className="h-8 text-xs font-mono tabular-nums"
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
                    className="h-8 text-xs font-mono tabular-nums"
                    placeholder="A (cm)"
                  />
                </div>
              </div>
            </div>

            {/* Valor Declarado / Seguro Opcional */}
            <div className="card-surface-elevated sm:col-span-2 space-y-2 p-3 rounded-xl bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer text-foreground select-none">
                  <Checkbox
                    size="sm"
                    checked={includeInsurance}
                    onCheckedChange={(checked) => setIncludeInsurance(checked === true)}
                  />
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Incluir Declaração de Valor / Seguro dos Correios (Opcional)</span>
                </label>
                <span className="text-[10px] text-muted-foreground">Isento até R$ 24,50 (1% sobre excedente)</span>
              </div>

              {includeInsurance && (
                <div className="pt-1 flex items-center gap-2 animate-enter-smooth motion-reduce:animate-none">
                  <span className="text-xs font-bold text-muted-foreground font-mono">R$</span>
                  <Input
                    type="number"
                    step="any"
                    min="0"
                    value={decVal}
                    onChange={(e) => setDecVal(Number(e.target.value))}
                    className="h-8 text-xs font-mono tabular-nums"
                    placeholder="Valor para seguro"
                  />
                </div>
              )}
            </div>
          </div>
        </form>

        {/* Mensagem de Erro */}
        {error && (
          <div role="alert" className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl flex items-center gap-2 text-xs text-rose-600 dark:text-rose-400 animate-enter-smooth motion-reduce:animate-none">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error.message || "Erro ao calcular frete. Verifique o CEP informado."}</span>
          </div>
        )}

        {/* Resultados da Cotação */}
        {quoteResult && (
          <div
            key={`${quoteResult.destination_cep}-${quoteResult.billed_weight_kg}-${quoteResult.options.map((o) => o.service_code).join("-")}`}
            className="space-y-4 pt-2 animate-enter-smooth motion-reduce:animate-none"
          >
            {/* Resumo de Rota e Cubagem */}
            <div className="card-surface-elevated p-3 bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl space-y-2 text-xs transition-[border-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/60 dark:border-zinc-800/60 pb-2">
                <div className="flex items-center gap-1.5 font-semibold text-foreground">
                  <MapPin className="w-3.5 h-3.5 text-indigo-500" />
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
                  <strong className="text-foreground font-mono tabular-nums">{quoteResult.physical_weight_kg.toFixed(2)} kg</strong>
                </div>
                <div>
                  <span>Peso Cúbico: </span>
                  <strong className="text-foreground font-mono tabular-nums">{quoteResult.cubic_weight_kg.toFixed(2)} kg</strong>
                </div>
                <div>
                  <span>Peso Cobrado: </span>
                  <strong className="text-indigo-600 dark:text-indigo-400 font-mono tabular-nums">{quoteResult.billed_weight_kg.toFixed(2)} kg</strong>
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
              {quoteResult.options.map((option, index) => (
                <div
                  key={option.service_code}
                  style={{ animationDelay: `${120 + index * 70}ms` }}
                  className={cn(
                    "p-4 rounded-xl border flex flex-col justify-between space-y-3",
                    "animate-enter-smooth motion-reduce:animate-none",
                    "transition-[border-color,background-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                    "hover:shadow-[0_14px_30px_-22px_rgba(0,0,0,0.45)] dark:hover:shadow-[0_14px_30px_-20px_rgba(0,0,0,0.75)]",
                    option.service_code === "SEDEX"
                      ? "bg-amber-500/5 border-amber-500/25 hover:border-amber-500/50"
                      : "bg-emerald-500/5 border-emerald-500/25 hover:border-emerald-500/50"
                  )}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-xs text-foreground flex items-center gap-1.5">
                        <Truck className="w-3.5 h-3.5 text-muted-foreground" />
                        {option.service_name}
                      </span>
                      {option.is_best_price && (
                        <Badge variant="success" size="xs">
                          Menor Custo
                        </Badge>
                      )}
                      {option.is_fastest && (
                        <Badge variant="warning" size="xs">
                          Mais Rápido
                        </Badge>
                      )}
                    </div>

                    <div className="text-2xl font-bold font-mono text-foreground tabular-nums">
                      {formatCurrency(option.price)}
                    </div>

                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                      <span>Prazo estimado: <strong className="font-mono tabular-nums">{option.delivery_days} dias úteis</strong></span>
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
                      variant="default"
                      size="sm"
                      onClick={() => {
                        onSelectFreight(option, quoteResult)
                        onOpenChange(false)
                      }}
                      className="group w-full h-8 text-xs font-medium gap-1.5 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.97] motion-reduce:transition-none"
                    >
                      <span>Aplicar este Frete</span>
                      <ArrowRight className="w-3 h-3 transition-transform duration-200 ease-out motion-safe:group-hover:translate-x-0.5 motion-reduce:transform-none" />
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
