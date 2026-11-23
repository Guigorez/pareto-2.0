'use client'

import React, { useState, useMemo, useCallback } from "react"
import Image from "next/image"
import { motion } from "framer-motion"
import { 
  DollarSign, 
  Package, 
  Store, 
  Boxes, 
  Check, 
  ChevronDown, 
  SlidersHorizontal,
  Scale,
  Truck,
  X,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { BareButton, Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { cn } from "@/lib/utils"
import { useInventory } from "@/hooks/use-inventory"
import { useProductProfileCatalog } from "@/hooks/use-product-profile"
import { useFinancialConfigs, useMarketplaceConfigs } from "@/hooks/use-app-config"
import { resolveMarketplaceCommission, estimateMarketplaceTargetPrice, type MarketplaceConfig } from "@/lib/marketplace-rules"
import { PageShell, PageHeader } from "@/components/layout/page"
import { MarginBadge } from "@/components/ui/margin-badge"
import { ShippingCalculatorModal } from "@/components/modules/shipping/ShippingCalculatorModal"

const formatCurrency = (val: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)

const MARKETPLACE_OPTIONS = [
  { id: 'GERAL', label: 'Geral / ERP', logo: undefined, activeStyles: 'bg-zinc-100 dark:bg-zinc-800 border-zinc-900 dark:border-zinc-100 text-foreground ring-2 ring-zinc-500/20 font-bold', bg: 'hover:border-zinc-500' },
  { id: 'ML', label: 'Mercado Livre', logo: '/logos/mercado-libre.svg', activeStyles: 'bg-yellow-500/10 dark:bg-yellow-500/20 border-yellow-500 text-yellow-900 dark:text-yellow-200 ring-2 ring-yellow-500/30 font-bold', bg: 'hover:border-yellow-500' },
  { id: 'SHOPEE', label: 'Shopee', logo: '/logos/shopee.svg', activeStyles: 'bg-orange-500/10 dark:bg-orange-500/20 border-orange-500 text-orange-900 dark:text-orange-200 ring-2 ring-orange-500/30 font-bold', bg: 'hover:border-orange-500' },
  { id: 'AMAZON', label: 'Amazon', logo: '/logos/amazon.svg', activeStyles: 'bg-amber-500/10 dark:bg-amber-500/20 border-amber-500 text-amber-900 dark:text-amber-200 ring-2 ring-amber-500/30 font-bold', bg: 'hover:border-amber-500' },
  { id: 'MAGALU', label: 'Magalu', logo: '/logos/magalu.svg', activeStyles: 'bg-blue-500/10 dark:bg-blue-500/20 border-blue-500 text-blue-900 dark:text-blue-200 ring-2 ring-blue-500/30 font-bold', bg: 'hover:border-blue-500' },
  { id: 'SITE', label: 'Site', logo: '/logos/site.svg', activeStyles: 'bg-emerald-500/10 dark:bg-emerald-500/20 border-emerald-500 text-emerald-900 dark:text-emerald-200 ring-2 ring-emerald-500/30 font-bold', bg: 'hover:border-emerald-500' },
] as const

export default function RevenueCalculatorPage() {
  // Estado do formulário
  const [price, setPrice] = useState<number>(99.90)
  const [volume, setVolume] = useState<number>(100)
  const [cmv, setCmv] = useState<number>(30.00)
  const [taxCredit, setTaxCredit] = useState<number>(2.50)
  const [taxCreditOverride, setTaxCreditOverride] = useState<number | null>(null)
  const [ads, setAds] = useState<number>(500)
  const [otherCosts, setOtherCosts] = useState<number>(100)
  const [marketplace, setMarketplace] = useState<'GERAL' | 'ML' | 'SHOPEE' | 'AMAZON' | 'MAGALU' | 'SITE'>('GERAL')
  const [isCompareMode, setIsCompareMode] = useState(false)
  const [inputType, setInputType] = useState<'price' | 'margin'>('price')
  const [marginInput, setMarginInput] = useState<number>(20)
  
  const [comboboxOpen, setComboboxOpen] = useState(false)
  const [productName, setProductName] = useState("")
  const [selectedSku, setSelectedSku] = useState<string | null>(null)

  const { data: inventory = [], isLoading } = useInventory(200)
  const { data: catalogData = [] } = useProductProfileCatalog('', true)
  const configs = useFinancialConfigs()
  const { marketplaceConfigs } = useMarketplaceConfigs()
  
  const taxCreditMap = useMemo(() => {
      const m: Record<string, number> = {}
      catalogData.forEach((item) => {
          if (item.product_sku) m[item.product_sku.trim()] = item.tax_credit || 0
      })
      return m
  }, [catalogData])

  const selectedTaxCredit = useMemo(() => {
      if (!selectedSku) return null
      const currentItem = inventory.find(i => i.material_id.toString() === selectedSku)
      const skuToLook = currentItem?.sku?.trim() || selectedSku
      return taxCreditMap[skuToLook] ?? 0
  }, [selectedSku, inventory, taxCreditMap])

  const selectedProfile = useMemo(() => {
      if (!selectedSku) return null
      const currentItem = inventory.find(i => i.material_id.toString() === selectedSku)
      const skuToLook = currentItem?.sku?.trim() || selectedSku
      const nameToLook = (productName || currentItem?.product_name || "").trim().toLowerCase()

      return (
        catalogData.find(c => c.product_sku?.trim() === skuToLook) ||
        catalogData.find(c => c.product_sku?.trim().toLowerCase() === skuToLook.toLowerCase()) ||
        catalogData.find(c => nameToLook && c.erp_name?.trim().toLowerCase() === nameToLook) ||
        catalogData.find(c => nameToLook && c.erp_name?.trim().toLowerCase().includes(nameToLook))
      )
  }, [selectedSku, inventory, catalogData, productName])

  const effectiveTaxCredit = selectedSku
      ? (taxCreditOverride ?? selectedTaxCredit ?? 0)
      : taxCredit

  // Estado para cotação e frete customizado (ex: Correios)
  const [shippingModalOpen, setShippingModalOpen] = useState(false)
  const [customFreightPerUnit, setCustomFreightPerUnit] = useState<number | null>(null)
  const [selectedFreightName, setSelectedFreightName] = useState<string | null>(null)
  
  // Helper para obter configuração e taxas de qualquer marketplace
  const getMarketplaceConfig = useCallback((mkt: string) => {
    const upperK = mkt.toUpperCase()
    const KEY_MAP: Record<string, string> = {
      'ML': 'ML',
      'MERCADOLIVRE': 'ML',
      'SHOPEE': 'SHOPEE',
      'SHOP': 'SHOPEE',
      'AMAZON': 'AMAZON',
      'AMZ': 'AMAZON',
      'MAGALU': 'MAGALU',
      'MGL': 'MAGALU',
      'SITE': 'SITE',
    }
    const mapped = KEY_MAP[upperK] || upperK
    const mktKey = Object.keys(marketplaceConfigs).find(k => {
      const uk = k.toUpperCase()
      if (mapped === 'ML') return uk === 'ML' || uk.includes('MERCADO')
      if (mapped === 'MAGALU') return uk === 'MAGALU' || uk.includes('MAGAZINE')
      return uk === mapped
    })
    const config = mktKey ? marketplaceConfigs[mktKey] : undefined
    
    let fallbackCommission = configs.commission_percent || 0
    const fallbackFreight = configs.freight_percent || 0

    if (config?.commission !== undefined) {
      fallbackCommission = config.commission
    } else {
      switch (mapped) {
        case 'ML': fallbackCommission = 16; break
        case 'SHOPEE': fallbackCommission = 18; break
        case 'AMAZON': fallbackCommission = 12; break
        case 'MAGALU': fallbackCommission = 15; break
        case 'SITE': fallbackCommission = 5; break
      }
    }

    const freightRate = (config?.freight !== undefined ? config.freight : fallbackFreight) / 100

    return {
      config,
      fallbackCommission,
      freightRate,
    }
  }, [configs, marketplaceConfigs])

  const currentMktData = useMemo(() => getMarketplaceConfig(marketplace), [marketplace, getMarketplaceConfig])
  const freightRate = currentMktData.freightRate
  const taxRate = configs.tax_percent / 100
  const logisticsPerUnit = (configs.logistics_fixed_per_order || 0) + (configs.logistics_fixed_per_item || 0)
  
  const calculatedPrice = useMemo(() => {
    if (inputType !== 'margin' || volume <= 0) return price

    const targetMargin = marginInput / 100
    const customFreightTotal = customFreightPerUnit !== null ? customFreightPerUnit * volume : 0
    const fixedOtherPerUnit = (ads + otherCosts + customFreightTotal) / (volume > 0 ? volume : 1)
    const fixedUnitCosts = cmv + logisticsPerUnit - effectiveTaxCredit + fixedOtherPerUnit
    const activeFreightRate = customFreightPerUnit !== null ? 0 : freightRate

    const targetPrice = estimateMarketplaceTargetPrice({
      seedPrice: (cmv * 1.5) || 100,
      fixedUnitCosts,
      freightRate: activeFreightRate,
      taxRate,
      logisticsRate: 0,
      adsRate: 0,
      targetMarginPct: targetMargin,
      marketplaceConfig: currentMktData.config,
      fallbackCommissionPercent: currentMktData.fallbackCommission,
    })

    return targetPrice > 0 ? Number(targetPrice.toFixed(2)) : price
  }, [inputType, marginInput, volume, cmv, logisticsPerUnit, effectiveTaxCredit, ads, otherCosts, freightRate, taxRate, price, customFreightPerUnit, currentMktData])

  // Matemática do Simulador
  const simulation = useMemo(() => {
    const grossRevenue = volume * calculatedPrice
    const annualRevenue = grossRevenue * 12
    
    // Resolve regras completas do marketplace (faixas, taxa fixa, subsídio pix)
    const resolvedComm = resolveMarketplaceCommission(
      calculatedPrice,
      currentMktData.config,
      currentMktData.fallbackCommission
    )

    // Custos e Créditos
    const totalCmv = cmv * volume
    const commissionCost = resolvedComm.totalFeeAmount * volume
    const freightCost = customFreightPerUnit !== null ? customFreightPerUnit * volume : grossRevenue * freightRate
    const logisticsCost = volume * logisticsPerUnit
    const taxCost = grossRevenue * taxRate
    const adsCost = ads
    const otherCostTotal = otherCosts
    const totalTaxCredit = effectiveTaxCredit * volume
    
    const totalCosts = totalCmv + commissionCost + freightCost + logisticsCost + taxCost + adsCost + otherCostTotal
    const netProfit = grossRevenue - totalCosts + totalTaxCredit
    
    const marginPct = grossRevenue > 0 ? (netProfit / grossRevenue) * 100 : 0
    const breakEven = calculatedPrice > 0 ? Math.ceil((totalCosts - totalTaxCredit) / calculatedPrice) : 0
    
    // Economia Unitária (Por venda)
    const revenuePerUnit = calculatedPrice
    const costPerUnit = volume > 0 ? totalCosts / volume : 0
    const profitPerUnit = revenuePerUnit - costPerUnit + effectiveTaxCredit

    return {
      volume,
      grossRevenue,
      annualRevenue,
      totalCmv,
      commissionCost,
      freightCost,
      logisticsCost,
      taxCost,
      adsCost,
      otherCostTotal,
      totalTaxCredit,
      totalCosts,
      netProfit,
      marginPct,
      breakEven,
      revenuePerUnit,
      costPerUnit,
      profitPerUnit,
      resolvedComm,
    }
  }, [calculatedPrice, volume, cmv, ads, otherCosts, freightRate, taxRate, logisticsPerUnit, effectiveTaxCredit, customFreightPerUnit, currentMktData])

  return (
    <PageShell className="space-y-5 sm:space-y-6">
      
      {/* ── 1. Top Header Executivo ── */}
      <PageHeader
        title="Margem Rápida"
        actions={
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <div className="px-3 py-1.5 bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg flex items-center gap-2">
              <span className="text-muted-foreground">Impostos Ativos:</span>
              <span className="font-mono font-semibold tabular-nums text-foreground">{(taxRate * 100).toFixed(1)}%</span>
            </div>
            <div className="px-3 py-1.5 bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg flex items-center gap-2">
              <span className="text-muted-foreground">Logística/Pedido:</span>
              <span className="font-mono font-semibold tabular-nums text-foreground">{formatCurrency(logisticsPerUnit)}</span>
            </div>
          </div>
        }
      />

      {/* ── 2. Grid Principal: 2 Colunas ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Coluna da Esquerda (4 cols): Inputs de Modelagem */}
        <div className="lg:col-span-4 space-y-4">
          
          {/* Card: Seleção de Produto */}
          <div className="card-surface-elevated bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xs p-5 space-y-3">
            <h3 className="font-semibold text-xs text-foreground flex items-center gap-2">
              <Package className="w-3.5 h-3.5 text-muted-foreground" />
              <span>1. Produto Base</span>
            </h3>

            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Buscar no Inventário / Catálogo</Label>
              <Popover open={comboboxOpen} onOpenChange={setComboboxOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={comboboxOpen}
                    className="w-full justify-between h-8 px-3 text-xs bg-white dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80 text-foreground font-normal cursor-pointer"
                  >
                    <span className="truncate">
                      {productName ? productName : isLoading ? "Carregando produtos..." : "Selecionar produto..."}
                    </span>
                    <ChevronDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0 bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-lg" align="start">
                  <Command className="w-full bg-transparent">
                    <CommandInput 
                      placeholder="Buscar por nome ou SKU..." 
                      className="h-8 text-xs border-none focus:ring-0 text-foreground placeholder:text-muted-foreground" 
                    />
                    <CommandList className="max-h-56 overflow-y-auto">
                      <CommandEmpty className="py-4 text-center text-xs text-muted-foreground">Nenhum produto encontrado.</CommandEmpty>
                      <CommandGroup>
                        {inventory.map((item) => (
                          <CommandItem
                            key={item.material_id}
                            value={`${item.product_name} ${item.sku || ""}`}
                            onSelect={() => {
                              setProductName(item.product_name || "")
                              setSelectedSku(item.material_id.toString())
                               setCmv(item.cost_price || 0)
                               setTaxCreditOverride(null)
                              setComboboxOpen(false)
                            }}
                            className="cursor-pointer text-xs"
                          >
                            <Check
                              className={cn(
                                "mr-2 h-3.5 w-3.5 shrink-0",
                                selectedSku === item.material_id.toString() ? "opacity-100 text-primary" : "opacity-0"
                              )}
                            />
                            <div className="flex flex-col min-w-0">
                              <span className="font-semibold truncate text-foreground">
                                {item.product_name || `Produto ${item.material_id}`}
                              </span>
                              {item.sku && (
                                <span className="text-[10px] text-muted-foreground font-mono">
                                  SKU: {item.sku} • CMV: {formatCurrency(item.cost_price || 0)}
                                </span>
                              )}
                            </div>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
              <p className="text-[10px] text-muted-foreground leading-tight">
                Preenche automaticamente CMV base e crédito de ICMS vinculado ao produto.
              </p>
            </div>
          </div>

          {/* Card: Pricing e Volume */}
          <div className="card-surface-elevated bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xs p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold text-xs text-foreground flex items-center gap-2">
                <DollarSign className="w-3.5 h-3.5 text-muted-foreground" />
                <span>2. Preço & Volume</span>
              </h3>

              {/* Toggle Definir por Preço vs Margem */}
              <SegmentedControl
                size="xs"
                layoutId="quick-margin-input-mode"
                items={[
                  { id: 'price', label: 'Preço' },
                  { id: 'margin', label: 'Margem %' },
                ]}
                value={inputType}
                onChange={(mode) => {
                  if (mode === 'price') {
                    setPrice(calculatedPrice)
                  }
                  setInputType(mode)
                }}
              />
            </div>

            <div className="space-y-3">
              {/* Input Preço ou Margem */}
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">
                  {inputType === 'price' ? 'Preço de Venda Unitário' : 'Margem Alvo Desejada (%)'}
                </Label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-xs font-mono font-semibold">
                    {inputType === 'price' ? 'R$' : '%'}
                  </span>
                  <Input 
                    type="number"
                    step="0.01"
                    value={inputType === 'price' ? price : marginInput}
                    onChange={(e) => {
                      const val = Number(e.target.value)
                      if (inputType === 'price') setPrice(val)
                      else setMarginInput(val)
                    }}
                    className="pl-9 h-8 text-xs font-mono tabular-nums font-semibold bg-white dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80" 
                  />
                </div>
              </div>

              {/* Input Volume */}
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Volume de Vendas Mensal Estimado</Label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-xs font-mono font-semibold">
                    UN
                  </span>
                  <Input 
                    type="number"
                    value={volume}
                    onChange={(e) => setVolume(Number(e.target.value))}
                    className="pl-9 h-8 text-xs font-mono tabular-nums font-semibold bg-white dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80" 
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Card: Custos da Mercadoria & Operação */}
          <div className="card-surface-elevated bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xs p-5 space-y-3">
            <h3 className="font-semibold text-xs text-foreground flex items-center gap-2">
              <Boxes className="w-3.5 h-3.5 text-muted-foreground" />
              <span>3. Custos & Deduções</span>
            </h3>

            <div className="grid grid-cols-2 gap-3">
              {/* CMV */}
              <div className="space-y-1.5">
                <Label className="text-[11px] text-muted-foreground">Custo Unitário (CMV)</Label>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground text-xs font-mono">R$</span>
                  <Input 
                    type="number"
                    step="0.01"
                    value={cmv}
                    onChange={(e) => setCmv(Number(e.target.value))}
                    className="pl-8 h-8 text-xs font-mono tabular-nums bg-white dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80" 
                  />
                </div>
              </div>

              {/* Crédito ICMS */}
              <div className="space-y-1.5">
                <Label className="text-[11px] text-emerald-600 dark:text-emerald-400">Crédito ICMS (Unit.)</Label>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-emerald-600 dark:text-emerald-400 text-xs font-mono">R$</span>
                  <Input 
                    type="number"
                    step="0.01"
                    value={effectiveTaxCredit}
                    onChange={(e) => {
                      const value = Number(e.target.value)
                      if (selectedSku) setTaxCreditOverride(value)
                      else setTaxCredit(value)
                    }}
                    className="pl-8 h-8 text-xs font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400 bg-white dark:bg-[#18181b] border-emerald-500/30" 
                  />
                </div>
              </div>

              {/* ADS */}
              <div className="space-y-1.5">
                <Label className="text-[11px] text-muted-foreground">Investimento ADS (Total)</Label>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground text-xs font-mono">R$</span>
                  <Input 
                    type="number"
                    value={ads}
                    onChange={(e) => setAds(Number(e.target.value))}
                    className="pl-8 h-8 text-xs font-mono tabular-nums bg-white dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80" 
                  />
                </div>
              </div>

              {/* Outros Custos */}
              <div className="space-y-1.5">
                <Label className="text-[11px] text-muted-foreground">Outros Custos (Total)</Label>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground text-xs font-mono">R$</span>
                  <Input 
                    type="number"
                    value={otherCosts}
                    onChange={(e) => setOtherCosts(Number(e.target.value))}
                    className="pl-8 h-8 text-xs font-mono tabular-nums bg-white dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80" 
                  />
                </div>
              </div>
            </div>

            {/* Frete Unitário & Cotação Correios */}
            <div className="pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80 space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-[11px] font-semibold text-foreground flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-muted-foreground" />
                  Frete por Envio
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShippingModalOpen(true)}
                  className="h-8 px-2.5 text-xs gap-1.5"
                >
                  <Truck className="w-3.5 h-3.5 text-indigo-500" />
                  Calcular Correios
                </Button>
              </div>

              {customFreightPerUnit !== null ? (
                <div className="p-2.5 bg-amber-500/10 border border-amber-500/25 rounded-lg flex items-center justify-between text-xs">
                  <div className="flex flex-col min-w-0">
                    <span className="font-semibold text-amber-800 dark:text-amber-300 truncate">
                      {selectedFreightName || "Frete Correios"}
                    </span>
                    <span className="text-[10px] text-muted-foreground font-mono tabular-nums">
                      {formatCurrency(customFreightPerUnit)}/un • Total: {formatCurrency(customFreightPerUnit * volume)}
                    </span>
                  </div>
                  <BareButton
                    type="button"
                    onClick={() => {
                      setCustomFreightPerUnit(null)
                      setSelectedFreightName(null)
                    }}
                    className="p-1 hover:bg-amber-500/20 rounded text-muted-foreground hover:text-foreground cursor-pointer shrink-0 ml-2"
                    title="Restaurar frete padrão do canal"
                  >
                    <X className="w-3.5 h-3.5" />
                  </BareButton>
                </div>
              ) : (
                <div className="p-2 bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg flex items-center justify-between text-xs text-muted-foreground">
                  <span>Padrão do canal ({marketplace}):</span>
                  <span className="font-mono tabular-nums font-semibold text-foreground">
                    {(freightRate * 100).toFixed(1)}% ({formatCurrency(calculatedPrice * freightRate)}/un)
                  </span>
                </div>
              )}
            </div>
          </div>

        </div>

        {/* Coluna da Direita (8 cols): Painel de Resultados & Economia */}
        <div className="lg:col-span-8 space-y-5">
          
          {/* 1. Hero KPI Cards do Cenário */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            
            {/* Lucro Total Estimado */}
            <div className="card-surface-elevated bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xs p-4 space-y-1 relative overflow-hidden">
              <div className="flex justify-between items-start gap-2">
                <span className="text-xs font-medium text-muted-foreground">Lucro Líquido (Mês)</span>
                <MarginBadge value={simulation.marginPct} suffix="% margem" />
              </div>
              <div className={cn(
                "text-2xl font-semibold font-mono tabular-nums pt-1",
                simulation.netProfit >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
              )}>
                {formatCurrency(simulation.netProfit)}
              </div>
              <p className="text-[11px] text-muted-foreground tabular-nums">
                Receita bruta: {formatCurrency(simulation.grossRevenue)}
              </p>
            </div>

            {/* Lucro Unitário por Venda */}
            <div className="card-surface-elevated bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xs p-4 space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Lucro por Unidade</span>
              <div className={cn(
                "text-2xl font-semibold font-mono tabular-nums pt-1",
                simulation.profitPerUnit >= 0 ? "text-foreground" : "text-rose-600 dark:text-rose-400"
              )}>
                {formatCurrency(simulation.profitPerUnit)}
              </div>
              <p className="text-[11px] text-muted-foreground tabular-nums">
                Custo total: {formatCurrency(simulation.costPerUnit)}/un
              </p>
            </div>

            {/* Ponto de Equilíbrio */}
            <div className="card-surface-elevated bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xs p-4 space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Break-Even Point</span>
              <div className="text-2xl font-semibold font-mono text-foreground tabular-nums pt-1">
                {simulation.breakEven} <span className="text-xs font-sans font-normal text-muted-foreground">unidades</span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Volume mínimo para zerar custos
              </p>
            </div>

            {/* Receita Projetada Anual */}
            <div className="card-surface-elevated bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xs p-4 space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Receita Anualizada</span>
              <div className="text-2xl font-semibold font-mono text-foreground tabular-nums pt-1">
                {formatCurrency(simulation.annualRevenue)}
              </div>
              <p className="text-[11px] text-muted-foreground tabular-nums">
                Projeção 12 meses ({simulation.volume * 12} un)
              </p>
            </div>

          </div>

          {/* 2. Seletor de Marketplace & Comparador */}
          <div className="card-surface-elevated bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xs p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <Store className="w-4 h-4 text-muted-foreground" />
                  <span>Canal de Venda & Marketplace</span>
                </h3>
                <p className="text-[11px] text-muted-foreground font-mono tabular-nums mt-0.5">
                  Taxas aplicadas: {simulation.resolvedComm.appliedRule ? (
                    <>
                      Comissão {simulation.resolvedComm.commissionPercent}%
                      {simulation.resolvedComm.fixedFee > 0 && ` + R$ ${simulation.resolvedComm.fixedFee.toFixed(2)}`}
                      {simulation.resolvedComm.pixSubsidyPercent > 0 && ` + ${simulation.resolvedComm.pixSubsidyPercent}% Afiliados`}
                      {calculatedPrice > 0 && ` (${simulation.resolvedComm.effectiveRatePercent.toFixed(1)}% efetiva)`}
                    </>
                  ) : (
                    <>Comissão {simulation.resolvedComm.commissionPercent.toFixed(1)}%</>
                  )} • Frete {(freightRate * 100).toFixed(1)}%
                </p>
              </div>

              {/* Botão Comparar */}
              <Button
                type="button"
                variant={isCompareMode ? "default" : "outline"}
                size="sm"
                onClick={() => setIsCompareMode(!isCompareMode)}
                className="gap-1.5 self-start sm:self-auto"
              >
                <Scale className="w-3.5 h-3.5" />
                <span>{isCompareMode ? "Ocultar Comparativo" : "Comparar Todos os Canais"}</span>
              </Button>
            </div>

            {/* Botões dos Canais */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {MARKETPLACE_OPTIONS.map(mkt => {
                const isSelected = marketplace === mkt.id
                return (
                  <BareButton
                    key={mkt.id}
                    type="button"
                    onClick={() => setMarketplace(mkt.id)}
                    className={cn(
                      "h-9 px-3 rounded-lg border text-xs font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer",
                      isSelected
                        ? mkt.activeStyles
                        : "bg-zinc-50/50 dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80 text-muted-foreground hover:text-foreground hover:bg-zinc-100/70 dark:hover:bg-zinc-900/60",
                      mkt.bg
                    )}
                  >
                    {mkt.logo ? (
                      <Image
                        src={mkt.logo} 
                        alt={mkt.label} 
                        width={100}
                        height={24}
                        className="h-5 w-auto max-w-[85px] object-contain transition-transform duration-200" 
                      />
                    ) : (
                      <span>{mkt.label}</span>
                    )}
                  </BareButton>
                )
              })}
            </div>

            {/* Comparador Expandido */}
            {isCompareMode && (
              <div className="card-surface-elevated p-4 bg-zinc-50/70 dark:bg-[#18181b] rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 space-y-3 animate-in slide-in-from-top-2 duration-300">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-foreground">Matriz Comparativa de Lucratividade</h4>
                  <span className="text-[11px] font-mono tabular-nums text-muted-foreground">Preço base: {formatCurrency(calculatedPrice)} ({volume} un)</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  {['GERAL', 'ML', 'SHOPEE', 'AMAZON', 'MAGALU', 'SITE'].map(mkt => {
                    const mktData = getMarketplaceConfig(mkt)
                    const mktComm = resolveMarketplaceCommission(calculatedPrice, mktData.config, mktData.fallbackCommission)
                    const gRev = volume * calculatedPrice
                    const cCost = mktComm.totalFeeAmount * volume
                    const fCost = gRev * mktData.freightRate
                    const tCmv = cmv * volume
                    const tLog = volume * logisticsPerUnit
                    const tTax = gRev * taxRate
                    const tOther = ads + otherCosts
                    const tCredit = effectiveTaxCredit * volume
                    
                    const totalC = tCmv + cCost + fCost + tLog + tTax + tOther
                    const nProfit = gRev - totalC + tCredit
                    const mPct = gRev > 0 ? (nProfit / gRev) * 100 : 0
                    
                    return (
                      <div 
                        key={mkt} 
                        className={cn(
                          "p-3 rounded-lg border text-xs space-y-1 transition-colors",
                          marketplace === mkt
                            ? "bg-white dark:bg-[#131316] border-indigo-500/50 ring-1 ring-indigo-500/20"
                            : "bg-white/70 dark:bg-[#131316]/70 border-zinc-200/80 dark:border-zinc-800/80"
                        )}
                      >
                        <div className="flex justify-between items-center text-[11px] font-semibold text-muted-foreground">
                          <span>{mkt}</span>
                          <Badge variant={mPct >= 15 ? "emerald" : "amber"} size="xs" className="font-mono tabular-nums">
                            {mPct.toFixed(1)}%
                          </Badge>
                        </div>
                        <div className={cn("font-mono tabular-nums font-semibold text-xs truncate", nProfit >= 0 ? "text-foreground" : "text-rose-600 dark:text-rose-400")}>
                          {formatCurrency(nProfit)}
                        </div>
                        <div className="text-[10px] text-muted-foreground font-mono tabular-nums">
                          Taxas: {((mktComm.effectiveRatePercent / 100 + mktData.freightRate) * 100).toFixed(0)}%
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 3. Detalhamento de Custos (Waterfall Progress Breakdown) */}
          <div className="card-surface-elevated bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xs p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-muted-foreground" />
                <span>Composição e Detalhamento da Receita</span>
              </h3>
              <span className="text-xs font-mono tabular-nums font-semibold text-foreground">
                Total Custos: <strong className="text-rose-600 dark:text-rose-400">{formatCurrency(simulation.totalCosts)}</strong>
              </span>
            </div>

            <div className="space-y-3.5 pt-1 text-xs">
              {[
                { 
                  label: simulation.resolvedComm.appliedRule && (simulation.resolvedComm.fixedFee > 0 || simulation.resolvedComm.pixSubsidyPercent > 0)
                    ? `Comissão do Canal (${simulation.resolvedComm.commissionPercent}% + R$ ${simulation.resolvedComm.fixedFee.toFixed(0)}${simulation.resolvedComm.pixSubsidyPercent > 0 ? ` + ${simulation.resolvedComm.pixSubsidyPercent}% Afiliados` : ''})`
                    : `Comissão do Canal (${simulation.resolvedComm.commissionPercent.toFixed(1)}%)`, 
                  value: simulation.commissionCost, 
                  color: "bg-rose-500" 
                },
                { 
                  label: customFreightPerUnit !== null 
                    ? `Frete (${selectedFreightName || 'Correios'} - ${formatCurrency(customFreightPerUnit)}/un)` 
                    : `Frete Retido (${(freightRate * 100).toFixed(1)}%)`, 
                  value: simulation.freightCost, 
                  color: "bg-amber-500" 
                },
                { label: `Tributos & Impostos (${(taxRate * 100).toFixed(1)}%)`, value: simulation.taxCost, color: "bg-orange-500" },
                { label: 'Custo da Mercadoria (CMV)', value: simulation.totalCmv, color: "bg-zinc-600 dark:bg-zinc-400" },
                { label: 'Investimento em Tráfego (ADS)', value: simulation.adsCost, color: "bg-blue-500" },
                { label: 'Manuseio e Logística de Pedidos', value: simulation.logisticsCost, color: "bg-indigo-500" },
                { label: 'Outros Custos Fixos/Operacionais', value: simulation.otherCostTotal, color: "bg-zinc-400" },
                { label: 'Crédito de ICMS (Abatimento)', value: simulation.totalTaxCredit, isCredit: true, color: "bg-emerald-500" }
              ].map((item, idx) => {
                const percentOfRevenue = simulation.grossRevenue > 0 ? (Math.abs(item.value) / simulation.grossRevenue) * 100 : 0

                return (
                  <div key={idx} className="space-y-1.5">
                    <div className="flex justify-between items-center">
                      <span className={cn("font-medium", item.isCredit ? "text-emerald-700 dark:text-emerald-300 font-semibold" : "text-muted-foreground")}>
                        {item.label}
                      </span>
                      <div className="flex items-center gap-2 font-mono">
                        <span className="text-[10px] text-muted-foreground tabular-nums">({percentOfRevenue.toFixed(1)}%)</span>
                        <span className={cn("font-semibold tabular-nums", item.isCredit ? "text-emerald-600 dark:text-emerald-400" : "text-foreground")}>
                          {item.isCredit ? "+" : "-"}{formatCurrency(item.value)}
                        </span>
                      </div>
                    </div>

                    {!item.isCredit && (
                      <div className="h-1.5 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                        <motion.div 
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.min(100, percentOfRevenue)}%` }}
                          transition={{ duration: 0.4, ease: 'easeOut' }}
                          className={cn("h-full rounded-full", item.color)} 
                        />
                      </div>
                    )}
                  </div>
                )
              })}

              <div className="pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80 flex justify-between items-center font-semibold text-sm">
                <span className="text-foreground">Margem Líquida Final (Resultado)</span>
                <span className={cn("font-mono text-base tabular-nums", simulation.netProfit >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400")}>
                  {formatCurrency(simulation.netProfit)} ({simulation.marginPct.toFixed(1)}%)
                </span>
              </div>
            </div>
          </div>

        </div>

      </div>

      {/* Modal de Cotação de Frete Correios */}
      <ShippingCalculatorModal
        open={shippingModalOpen}
        onOpenChange={setShippingModalOpen}
        productSku={selectedProfile?.product_sku || (inventory.find(i => i.material_id.toString() === selectedSku)?.sku) || selectedSku}
        productName={productName || selectedProfile?.display_name || selectedProfile?.erp_name}
        initialWeight={selectedProfile?.weight_kg}
        initialLength={selectedProfile?.length_cm}
        initialWidth={selectedProfile?.width_cm}
        initialHeight={selectedProfile?.height_cm}
        declaredValue={calculatedPrice}
        onSelectFreight={(option) => {
          setCustomFreightPerUnit(option.price)
          setSelectedFreightName(option.service_name)
        }}
      />

    </PageShell>
  )
}
