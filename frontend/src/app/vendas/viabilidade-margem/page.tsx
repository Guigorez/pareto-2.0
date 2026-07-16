'use client'

import React, { useState, useMemo, useEffect, useRef, useCallback } from "react"
import { motion } from "framer-motion"
import { Smartphone, LayoutGrid, Globe, CreditCard, Tag, BarChart3, ChevronDown, Check, Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { cn } from "@/lib/utils"
import { useInventory } from "@/hooks/use-inventory"
import { useProductProfileCatalog } from "@/hooks/use-product-profile"

import { useFinancialConfigs, useMarketplaceConfigs } from "@/hooks/use-app-config"

export default function RevenueCalculatorPage() {
  // Estado do formulário
  const [price, setPrice] = useState<number>(99.90)
  const [volume, setVolume] = useState<number>(100)
  const [cmv, setCmv] = useState<number>(30.00)
  const [taxCredit, setTaxCredit] = useState<number>(2.50)
  const [ads, setAds] = useState<number>(500)
  const [otherCosts, setOtherCosts] = useState<number>(100)
  const [marketplace, setMarketplace] = useState<'GERAL' | 'ML' | 'SHOPEE' | 'AMAZON' | 'MAGALU'>('GERAL')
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

  // Automatically update taxCredit when a product is selected
  useMemo(() => {
      if (!selectedSku) return
      const currentItem = inventory.find(i => i.material_id.toString() === selectedSku)
      const skuToLook = currentItem?.sku?.trim() || selectedSku
      setTaxCredit(taxCreditMap[skuToLook] || 0)
  }, [selectedSku, inventory, taxCreditMap])
  
  // Helper para resolver taxas de qualquer marketplace
  const getMarketplaceRates = useCallback((mkt: string) => {
    let comm = configs.commission_percent / 100
    let fr = configs.freight_percent / 100

    const upperK = mkt.toUpperCase()
    const mktKey = Object.keys(marketplaceConfigs).find(k => {
      const uk = k.toUpperCase()
      if (upperK === 'ML') return uk === 'ML' || uk.includes('MERCADO')
      if (upperK === 'MAGALU') return uk === 'MAGALU' || uk.includes('MAGAZINE')
      return uk === upperK
    })
    const c = mktKey ? marketplaceConfigs[mktKey] : null
    
    if (mkt === 'GERAL') return { comm, fr }

    if (c?.commission !== undefined) comm = c.commission / 100
    else {
      switch (mkt) {
        case 'ML': comm = 0.16; break;
        case 'SHOPEE': comm = 0.18; break;
        case 'AMAZON': comm = 0.12; break;
        case 'MAGALU': comm = 0.15; break;
      }
    }

    if (c?.freight !== undefined) fr = c.freight / 100
    return { comm, fr }
  }, [configs, marketplaceConfigs])

  const taxRate = configs.tax_percent / 100
  
  const { comm: commissionRate, fr: freightRate } = useMemo(() => getMarketplaceRates(marketplace), [marketplace, getMarketplaceRates])

  const logisticsPerUnit = (configs.logistics_fixed_per_order || 0) + (configs.logistics_fixed_per_item || 0)
  
  // Sincroniza o preço caso o usuário esteja definindo a margem como input
  useEffect(() => {
    if (inputType === 'margin' && volume > 0) {
      const targetMargin = marginInput / 100
      
      const totalCmv = cmv * volume
      const logisticsCost = volume * logisticsPerUnit
      const totalTaxCredit = taxCredit * volume
      const otherCostsTotal = ads + otherCosts
      const fixedCosts = totalCmv + logisticsCost - totalTaxCredit + otherCostsTotal
      
      const rateSum = commissionRate + freightRate + taxRate
      const divisor = 1 - rateSum - targetMargin
      
      if (divisor > 0) {
        const newGrossRev = fixedCosts / divisor
        setPrice(newGrossRev / volume)
      }
    }
  }, [inputType, marginInput, volume, cmv, logisticsPerUnit, taxCredit, ads, otherCosts, commissionRate, freightRate, taxRate])

  // Matemática do Simulador (Steady-state simplificado)
  const simulation = useMemo(() => {
    const grossRevenue = volume * price
    const annualRevenue = grossRevenue * 12
    
    // Custos e Créditos
    const totalCmv = cmv * volume
    const commissionCost = grossRevenue * commissionRate
    const freightCost = grossRevenue * freightRate
    const logisticsCost = volume * logisticsPerUnit
    const taxCost = grossRevenue * taxRate
    const adsCost = ads // Já é total
    const otherCostTotal = otherCosts // Já é total
    const totalTaxCredit = taxCredit * volume
    
    const totalCosts = totalCmv + commissionCost + freightCost + logisticsCost + taxCost + adsCost + otherCostTotal
    const netProfit = grossRevenue - totalCosts + totalTaxCredit
    
    const marginPct = grossRevenue > 0 ? (netProfit / grossRevenue) * 100 : 0
    const breakEven = price > 0 ? Math.ceil((totalCosts - totalTaxCredit) / price) : 0
    
    // Economia Unitária (Por venda)
    const revenuePerUnit = price
    const costPerUnit = volume > 0 ? totalCosts / volume : 0
    const profitPerUnit = revenuePerUnit - costPerUnit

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
      profitPerUnit
    }
  }, [price, volume, cmv, ads, otherCosts, commissionRate, freightRate, taxRate, logisticsPerUnit, taxCredit])

  // Helpers de formatação
  const formatCurrency = (val: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)
  const formatCompactCurrency = (val: number) => {
    if (val >= 1000) return 'R$ ' + (val / 1000).toFixed(1) + 'K'
    return formatCurrency(val)
  }
  const handleMarketplaceChange = (newMkt: string) => {
    setMarketplace(newMkt as any)
  }


  return (
    <div className="min-h-[calc(100vh-64px)] bg-white dark:bg-[#000000] relative overflow-hidden -mx-4 sm:-mx-6 md:-mx-8 -mt-4 sm:-mt-6 md:-mt-8 p-4 sm:p-6 md:p-8 font-sans text-slate-900 dark:text-[#ededed]">
      {/* Vercel Ambient Glow (Hidden in light mode for a clean white background) */}
      <div className="absolute top-0 right-1/4 w-[600px] h-[600px] hidden dark:block dark:bg-white/5 rounded-full blur-[150px] pointer-events-none z-0" />
      <div className="absolute top-1/4 left-0 w-[400px] h-[400px] hidden dark:block dark:bg-[#0070f3]/10 rounded-full blur-[120px] pointer-events-none z-0" />

      <div className="max-w-5xl mx-auto py-12 px-4 space-y-12 relative z-10 animate-in fade-in duration-700">
        
        {/* Grid Principal Duas Colunas */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 max-w-6xl mx-auto">
          {/* Coluna da Esquerda: Formulários */}
          <div className="lg:col-span-4">
            <div className="bg-white dark:bg-[#0a0a0a] border border-slate-200 dark:border-white/10 rounded-2xl p-6 lg:p-8 space-y-8 h-full">
              
              {/* Seção 1: Produto */}
              <div className="space-y-4">
                
                <div className="space-y-1.5">
                  <Label className="text-slate-500 dark:text-white/60">Produto Base</Label>
                  <Popover open={comboboxOpen} onOpenChange={setComboboxOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        role="combobox"
                        aria-expanded={comboboxOpen}
                        className="w-full justify-between bg-transparent border-slate-200 dark:border-white/10 hover:bg-slate-200/50 dark:hover:bg-white/[0.02] text-left font-normal text-slate-700 dark:text-white/80"
                      >
                        <span className="truncate">
                          {productName
                            ? productName
                            : isLoading ? "Carregando..." : "Selecione um produto..."}
                        </span>
                        <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0 bg-white dark:bg-[#0a0a0a] border-slate-200 dark:border-white/10 shadow-md" align="start">
                      <Command className="w-full bg-transparent">
                        <CommandInput 
                          placeholder="Buscar produto..." 
                          className="h-9 border-none focus:ring-0 text-slate-900 dark:text-white placeholder:text-slate-400 dark:text-white/40" 
                        />
                        <CommandList className="max-h-[300px] overflow-y-auto">
                          <CommandEmpty className="py-6 text-center text-sm text-slate-400 dark:text-white/40">Nenhum produto encontrado.</CommandEmpty>
                          <CommandGroup>
                            {inventory.map((item) => (
                              <CommandItem
                                key={item.material_id}
                                value={`${item.product_name} ${item.sku || ""}`}
                                onSelect={() => {
                                  setProductName(item.product_name || "")
                                  setSelectedSku(item.material_id.toString())
                                  setCmv(item.cost_price || 0)
                                  setComboboxOpen(false)
                                }}
                                className="cursor-pointer data-[selected=true]:bg-slate-200 dark:data-[selected=true]:bg-white/10 data-[selected=true]:text-slate-900 dark:text-white aria-selected:bg-slate-200 dark:aria-selected:bg-white/10 data-[disabled]:opacity-100"
                              >
                                <div className="flex items-center w-full">
                                  <Check
                                    className={cn(
                                      "mr-2 h-4 w-4 shrink-0",
                                      selectedSku === item.material_id.toString() ? "opacity-100 text-[#0070f3]" : "opacity-0"
                                    )}
                                  />
                                  <div className="flex flex-col min-w-0">
                                    <span className="font-medium truncate text-[13px] text-slate-800 dark:text-white/90">
                                      {item.product_name || `Produto ${item.material_id}`}
                                    </span>
                                    {item.sku && (
                                      <span className="text-[10px] text-slate-400 dark:text-white/40 font-mono uppercase tracking-tight mt-0.5">
                                        SKU: {item.sku}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                  <p className="text-[10px] text-slate-400 dark:text-white/40 mt-1 leading-relaxed">Selecionar um produto preenche automaticamente o CMV base.</p>
                </div>
              </div>

              <Separator className="bg-slate-200 dark:bg-white/5" />

              {/* Seção 2: Pricing e Volume */}
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex justify-between items-center mb-2">
                    <Label className="text-slate-500 dark:text-white/60">
                      {inputType === 'price' ? 'Preço de Venda' : 'Margem Alvo (%)'}
                    </Label>
                    <button 
                      onClick={() => setInputType(inputType === 'price' ? 'margin' : 'price')}
                      className="text-[10px] uppercase tracking-wider font-semibold text-slate-400 dark:text-white/30 hover:text-slate-500 dark:text-white/60 transition-colors flex items-center gap-1.5"
                    >
                      <div className={cn("w-1.5 h-1.5 rounded-full transition-colors", inputType === 'margin' ? "bg-[#0070f3]" : "bg-slate-300 dark:bg-white/20")} />
                      {inputType === 'price' ? 'Definir por Margem' : 'Definir por Preço'}
                    </button>
                  </div>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-white/40 text-sm">
                      {inputType === 'price' ? 'R$' : '%'}
                    </span>
                    <Input 
                      type="number"
                      value={inputType === 'price' ? price : marginInput}
                      onChange={(e) => {
                        const val = Number(e.target.value)
                        if (inputType === 'price') setPrice(val)
                        else setMarginInput(val)
                      }}
                      className="pl-8 bg-slate-100 dark:bg-[#050505] border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 focus:border-slate-400 dark:focus:border-white/30 transition-colors font-mono text-slate-900 dark:text-[#ededed]" 
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-slate-500 dark:text-white/60">Volume de Vendas</Label>
                  <Input 
                    type="number"
                    value={volume}
                    onChange={(e) => setVolume(Number(e.target.value))}
                    className="bg-slate-100 dark:bg-[#050505] border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 focus:border-slate-400 dark:focus:border-white/30 transition-colors font-mono text-slate-900 dark:text-[#ededed]" 
                  />
                </div>
              </div>

              <Separator className="bg-slate-200 dark:bg-white/5" />

              {/* Seção 3: Custos Adicionais */}
              <div className="space-y-4">

                <div className="space-y-1.5">
                  <Label className="text-slate-500 dark:text-white/60">Custo do Produto (CMV)</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-white/40 text-sm">R$</span>
                    <Input 
                      type="number"
                      value={cmv}
                      onChange={(e) => setCmv(Number(e.target.value))}
                      className="pl-8 bg-slate-100 dark:bg-[#050505] border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 focus:border-slate-400 dark:focus:border-white/30 transition-colors font-mono text-slate-900 dark:text-[#ededed]" 
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-slate-500 dark:text-white/60">Crédito ICMS (Unitário)</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-white/40 text-sm">R$</span>
                    <Input 
                      type="number"
                      value={taxCredit}
                      onChange={(e) => setTaxCredit(Number(e.target.value))}
                      className="pl-8 bg-slate-100 dark:bg-[#050505] border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 focus:border-slate-400 dark:focus:border-white/30 transition-colors font-mono text-[#4ade80]" 
                    />
                  </div>
                </div>
                
                <div className="space-y-1.5">
                  <Label className="text-slate-500 dark:text-white/60">Investimento ADS (Total)</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-white/40 text-sm">R$</span>
                    <Input 
                      type="number"
                      value={ads}
                      onChange={(e) => setAds(Number(e.target.value))}
                      className="pl-8 bg-slate-100 dark:bg-[#050505] border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 focus:border-slate-400 dark:focus:border-white/30 transition-colors font-mono text-slate-900 dark:text-[#ededed]" 
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-slate-500 dark:text-white/60">Outros Custos (Total)</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-white/40 text-sm">R$</span>
                    <Input 
                      type="number"
                      value={otherCosts}
                      onChange={(e) => setOtherCosts(Number(e.target.value))}
                      className="pl-8 bg-slate-100 dark:bg-[#050505] border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 focus:border-slate-400 dark:focus:border-white/30 transition-colors font-mono text-slate-900 dark:text-[#ededed]" 
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Coluna da Direita: Painel de Resultados */}
          <div className="lg:col-span-8">
            <div className="bg-white dark:bg-[#0a0a0a] border border-slate-200 dark:border-white/10 rounded-2xl p-6 lg:p-8 h-full flex flex-col">
              <div className="flex-1 space-y-8">
              
                {/* Efeito sutil no canto do card de resultados */}
                <div className="absolute top-0 right-0 w-64 h-64 bg-[#0070f3]/5 rounded-full blur-[80px] pointer-events-none" />
                
                {/* 1. Métricas Principais (Grid de Cards) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  
                  {/* Destaque Maior: Lucro Mensal */}
                  <div className="sm:col-span-1 sm:row-span-2 bg-slate-100 dark:bg-[#050505] border border-slate-100 dark:border-white/5 rounded-xl p-4 flex flex-col hover:bg-slate-200/50 dark:hover:bg-white/[0.02] transition-colors relative overflow-hidden group">
                    <div className="absolute bottom-0 right-0 w-32 h-32 bg-[#4ade80]/10 rounded-full blur-[40px] opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
                    
                    <div className="mb-4 relative z-10">
                      <p className="text-slate-500 dark:text-white/60 text-[11px] font-semibold mb-1">Lucro Total Estimado</p>
                      <p className={cn(
                        "font-mono text-[26px] font-bold tracking-tight mt-2 whitespace-nowrap",
                        simulation.netProfit >= 0 ? "text-[#0070f3]" : "text-[#f43f5e]"
                      )}>
                        {formatCurrency(simulation.netProfit)}
                      </p>
                      <p className="text-slate-400 dark:text-white/40 text-[10px] uppercase tracking-widest mt-2 flex items-center gap-1.5">
                        Margem: 
                        <span className={cn(
                          "font-bold",
                          simulation.marginPct >= 0 ? "text-[#4ade80]" : "text-[#f43f5e]"
                        )}>
                          {simulation.marginPct.toFixed(1)}%
                        </span>
                      </p>
                    </div>
                    
                    <div className="mt-auto relative z-10">
                      <p className="text-slate-500 dark:text-white/60 text-[11px] font-semibold mb-2">Volume Vendido</p>
                      <p className="font-mono text-xl font-medium text-[#0070f3] tabular-nums">{simulation.volume}</p>
                      <p className="text-slate-400 dark:text-white/30 text-[9px] uppercase tracking-widest mt-1">Unidades</p>
                    </div>
                  </div>

                  <div className="bg-slate-100 dark:bg-[#050505] border border-slate-100 dark:border-white/5 rounded-xl px-4 py-2 hover:bg-slate-200/50 dark:hover:bg-white/[0.02] transition-colors">
                    <p className="text-slate-500 dark:text-white/60 text-[11px] font-semibold mb-1">Comissão e Frete</p>
                    <p className="font-mono text-xl font-medium text-[#f43f5e] tabular-nums">{formatCurrency(simulation.commissionCost + simulation.freightCost)}</p>
                    <p className="text-slate-400 dark:text-white/30 text-[9px] uppercase tracking-widest mt-1">Custo Total de Venda</p>
                  </div>
                  
                  <div className="bg-slate-100 dark:bg-[#050505] border border-slate-100 dark:border-white/5 rounded-xl px-4 py-2 hover:bg-slate-200/50 dark:hover:bg-white/[0.02] transition-colors">
                    <p className="text-slate-500 dark:text-white/60 text-[11px] font-semibold mb-1">Custo de Produto (CMV)</p>
                    <p className="font-mono text-xl font-medium text-[#f43f5e] tabular-nums">{formatCurrency(simulation.totalCmv)}</p>
                    <p className="text-slate-400 dark:text-white/30 text-[9px] uppercase tracking-widest mt-1">Custo da Mercadoria</p>
                  </div>
                  
                  <div className="bg-slate-100 dark:bg-[#050505] border border-slate-100 dark:border-white/5 rounded-xl px-4 py-2 hover:bg-slate-200/50 dark:hover:bg-white/[0.02] transition-colors">
                    <p className="text-slate-500 dark:text-white/60 text-[11px] font-semibold mb-1">Outros Custos</p>
                    <p className="font-mono text-xl font-medium text-[#f43f5e] tabular-nums">{formatCurrency(simulation.otherCostTotal + simulation.adsCost)}</p>
                    <p className="text-slate-400 dark:text-white/30 text-[9px] uppercase tracking-widest mt-1">ADS + Variados</p>
                  </div>

                  <div className="bg-slate-100 dark:bg-[#050505] border border-slate-100 dark:border-white/5 rounded-xl px-4 py-2 hover:bg-slate-200/50 dark:hover:bg-white/[0.02] transition-colors">
                    <p className="text-slate-500 dark:text-white/60 text-[11px] font-semibold mb-1">Logística e Impostos</p>
                    <p className="font-mono text-xl font-medium text-[#f43f5e] tabular-nums">{formatCurrency(simulation.logisticsCost + simulation.taxCost)}</p>
                    <p className="text-slate-400 dark:text-white/30 text-[9px] uppercase tracking-widest mt-1">Impostos: {formatCurrency(simulation.taxCost)}</p>
                  </div>
                </div>
                
                {/* Seletor de Marketplace */}
                <div className="pt-2">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-[11px] font-semibold text-slate-500 dark:text-white/60 uppercase tracking-widest">Marketplace</h3>
                    
                    <div className="flex items-center gap-3">
                      <button 
                        onClick={() => {
                          setIsCompareMode(!isCompareMode)
                        }}
                        className={cn(
                          "text-[10px] uppercase tracking-wider font-semibold transition-colors flex items-center gap-1.5",
                          isCompareMode ? "text-[#0070f3]" : "text-slate-400 dark:text-white/30 hover:text-slate-500 dark:text-white/60"
                        )}
                      >
                        <div className={cn("w-1.5 h-1.5 rounded-full transition-colors", isCompareMode ? "bg-[#0070f3]" : "bg-slate-300 dark:bg-white/20")} />
                        Comparar
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { id: 'GERAL', label: 'Geral', color: '#333333' },
                      { id: 'ML', src: '/images/meli_logo_cropped.png', color: '#ffe600' },
                      { id: 'SHOPEE', src: '/images/shopee_logo2_cropped.png', color: '#ee4d2d' },
                      { id: 'AMAZON', src: '/images/amazon_logo_cropped.png', color: '#232f3e' },
                      { id: 'MAGALU', src: '/images/magalu_logo_cropped.png', color: '#0086ff' }
                    ].map(mkt => (
                      <button
                        key={mkt.id}
                        onClick={() => handleMarketplaceChange(mkt.id)}
                        style={{
                          backgroundColor: marketplace === mkt.id ? mkt.color : undefined,
                        }}
                        className={cn(
                          "px-3 py-1.5 rounded-lg border transition-all h-11 w-[110px] flex items-center justify-center group",
                          marketplace === mkt.id
                            ? "border-transparent shadow-sm"
                            : "bg-slate-100 dark:bg-[#050505] border-slate-200 dark:border-white/10 hover:bg-slate-200 dark:hover:bg-white/[0.05]"
                        )}
                      >
                        {mkt.src ? (
                          <img 
                            src={mkt.src} 
                            alt={mkt.id} 
                            className={cn(
                              "h-5 w-auto max-w-[80px] object-contain transition-all",
                              marketplace === mkt.id 
                                ? (mkt.id === 'ML' ? "" : "brightness-0 invert")
                                : (mkt.id === 'ML' ? "grayscale opacity-50 group-hover:opacity-100" : "brightness-0 dark:invert opacity-50 group-hover:opacity-100")
                            )} 
                          />
                        ) : (
                          <span className={cn(
                            "font-bold text-sm tracking-wide transition-all",
                            marketplace === mkt.id ? "text-white" : "text-slate-500 dark:text-white/50 group-hover:text-slate-700 dark:group-hover:text-white/100"
                          )}>
                            {mkt.label}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                {isCompareMode && (
                  <div className="mt-6 p-5 bg-slate-50 dark:bg-[#050505] rounded-xl border border-slate-200 dark:border-white/5 animate-in slide-in-from-top-2 duration-300">
                    <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-4">Comparativo de Lucratividade</h4>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                      {['GERAL', 'ML', 'SHOPEE', 'AMAZON', 'MAGALU'].map(mkt => {
                        const { comm, fr } = getMarketplaceRates(mkt)
                        
                        // Recalcular custos para este marketplace específico
                        const gRev = volume * price
                        const cCost = gRev * comm
                        const fCost = gRev * fr
                        const tCmv = cmv * volume
                        const tLog = volume * logisticsPerUnit
                        const tTax = gRev * taxRate
                        const tOther = ads + otherCosts
                        const tCredit = taxCredit * volume
                        
                        const totalC = tCmv + cCost + fCost + tLog + tTax + tOther
                        const nProfit = gRev - totalC + tCredit
                        const mPct = gRev > 0 ? (nProfit / gRev) * 100 : 0
                        
                        return (
                          <div key={mkt} className="bg-white dark:bg-[#111111] border border-slate-200 dark:border-white/10 rounded-lg p-2 shadow-sm">
                            <p className="text-[9px] font-bold text-slate-400 mb-0.5">{mkt}</p>
                            <p className={cn("font-mono text-[11px] font-bold truncate tracking-tight", nProfit >= 0 ? "text-[#0070f3]" : "text-[#f43f5e]")}>
                              {formatCurrency(nProfit)}
                            </p>
                            <p className="text-[9px] text-slate-500 mt-0.5">
                              {mPct.toFixed(1)}%
                            </p>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                <Separator className="bg-slate-200 dark:bg-white/5" />

                {/* 2. Detalhamento de Custos */}
                <div className="relative space-y-4 flex-1">
                  
                  {/* LOGO BACKGROUND WATERMARK */}
                  {marketplace !== 'GERAL' && (
                    <div className="absolute inset-0 flex items-center justify-center opacity-[0.05] dark:opacity-[0.15] pointer-events-none z-0 overflow-hidden mix-blend-multiply dark:mix-blend-screen">
                      <img 
                        src={
                          marketplace === 'ML' ? '/images/meli_logo_cropped.png' : 
                          marketplace === 'SHOPEE' ? '/images/shopee_logo2_cropped.png' : 
                          marketplace === 'AMAZON' ? '/images/amazon_logo_cropped.png' : 
                          '/images/magalu_logo_cropped.png'
                        }
                        alt="Watermark"
                        className={cn(
                          "w-72 h-72 object-contain",
                          marketplace === 'ML' ? "grayscale dark:invert" : "brightness-0 dark:invert"
                        )}
                      />
                    </div>
                  )}

                  <h3 className="text-sm font-semibold text-slate-700 dark:text-white/80 mb-6 relative z-10">Detalhamento de Custos</h3>
                  
                  <div className="space-y-4 relative z-10">
                    {[
                      { label: `Comissão (${(commissionRate * 100).toFixed(0)}%)`, value: simulation.commissionCost },
                      { label: `Frete (${(freightRate * 100).toFixed(0)}%)`, value: simulation.freightCost },
                      { label: `Impostos (${(taxRate * 100).toFixed(0)}%)`, value: simulation.taxCost },
                      { label: 'CMV (Custo Produto)', value: simulation.totalCmv },
                      { label: 'ADS (Investimento)', value: simulation.adsCost },
                      { label: 'Outros Custos', value: simulation.otherCostTotal },
                      { label: 'Crédito ICMS', value: simulation.totalTaxCredit, isCredit: true }
                    ].map((item, idx) => {
                      const percent = simulation.totalCosts > 0 ? (Math.abs(item.value) / simulation.totalCosts) * 100 : 0;
                      return (
                        <div key={idx} className="group">
                          <div className="flex justify-between items-center text-xs mb-1.5">
                            <span className={item.isCredit ? "text-[#4ade80]" : "text-slate-500 dark:text-white/50"}>{item.label}</span>
                            <span className={cn("font-mono tabular-nums", item.isCredit ? "text-[#4ade80]" : "text-slate-700 dark:text-white/80")}>
                              {item.isCredit ? "+" : ""}{formatCurrency(item.value)}
                            </span>
                          </div>
                          {/* Barra de Progresso Customizada Vercel Style */}
                          {!item.isCredit && (
                            <div className="h-1 bg-slate-100 dark:bg-[#050505] rounded-full overflow-hidden border border-slate-100 dark:border-white/5">
                              <motion.div 
                                initial={{ width: 0 }}
                                animate={{ width: `${percent}%` }}
                                transition={{ duration: 0.5, ease: 'easeOut' }}
                                className="h-full bg-[#0070f3]" 
                              />
                            </div>
                          )}
                        </div>
                      )
                    })}
                    
                    <div className="pt-2 flex justify-between items-center text-xs font-medium">
                      <span className="text-slate-500 dark:text-white/60">Custos Totais</span>
                      <span className="font-mono text-[#f43f5e] tabular-nums">{formatCurrency(simulation.totalCosts)}</span>
                    </div>
                  </div>
                </div>

              </div>
            </div>
            
          </div>
        </div>
      </div>
    </div>
  )
}
