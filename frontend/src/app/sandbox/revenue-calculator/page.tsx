'use client'

import { useState, useMemo } from "react"
import { motion } from "framer-motion"
import { Smartphone, LayoutGrid, Globe, CreditCard, Tag, BarChart3, ChevronDown, Check, Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { cn } from "@/lib/utils"

export default function RevenueCalculatorPage() {
  // Estado do formulário
  const [price, setPrice] = useState<number>(99.90)
  const [volume, setVolume] = useState<number>(100)
  const [cmv, setCmv] = useState<number>(30.00)
  const [taxCredit, setTaxCredit] = useState<number>(2.50)
  const [ads, setAds] = useState<number>(500)
  const [otherCosts, setOtherCosts] = useState<number>(100)
  const [marketplace, setMarketplace] = useState<'GERAL' | 'ML' | 'SHOPEE' | 'AMAZON' | 'MAGALU'>('GERAL')
  const [isMaintainMargin, setIsMaintainMargin] = useState(false)
  const [isCompareMode, setIsCompareMode] = useState(false)
  
  const [comboboxOpen, setComboboxOpen] = useState(false)
  const [selectedProductId, setSelectedProductId] = useState("")

  const mockProducts = [
    { id: "1", title: "KIT AIR FRYER 4,5L DIGITAL E MIXER INOX COMPLETO", sku: "5024PAI", cmv: 299.90 },
    { id: "2", title: "Mixer FY-7019A 400W - 220V", sku: "5009", cmv: 89.00 },
    { id: "3", title: "Air Fryer 4.5L Digital RA430DV - 220V", sku: "5003", cmv: 249.50 },
    { id: "4", title: "Mixer Inox FY-801C 600W - 220V", sku: "5005", cmv: 115.00 },
    { id: "5", title: "Mixer FY-7019A 250W - 127V", sku: "5008", cmv: 75.00 },
  ]
  
  // Taxas padrão mockadas (na página original vêm do useFinancialConfigs)
  const taxRate = 0.05 // 5%
  
  const commissionRate = useMemo(() => {
    switch (marketplace) {
      case 'ML': return 0.16;
      case 'SHOPEE': return 0.18;
      case 'AMAZON': return 0.12;
      case 'MAGALU': return 0.15;
      case 'GERAL': return 0.15;
      default: return 0.16;
    }
  }, [marketplace])
  
  const freightRate = 0.05 // 5%
  const logisticsPerUnit = 5.50 // R$ 5,50 fixo por unidade
  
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
  }, [price, volume, cmv, ads, otherCosts])

  // Helpers de formatação
  const formatCurrency = (val: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val)
  const formatCompactCurrency = (val: number) => {
    if (val >= 1000) return '$' + (val / 1000).toFixed(1) + 'K'
    return formatCurrency(val)
  }

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#000000] relative overflow-hidden -mx-4 sm:-mx-6 md:-mx-8 -mt-4 sm:-mt-6 md:-mt-8 p-4 sm:p-6 md:p-8 font-sans text-[#ededed]">
      {/* Vercel Ambient Glow */}
      <div className="absolute top-0 right-1/4 w-[600px] h-[600px] bg-white/5 rounded-full blur-[150px] pointer-events-none z-0" />
      <div className="absolute top-1/4 left-0 w-[400px] h-[400px] bg-[#0070f3]/10 rounded-full blur-[120px] pointer-events-none z-0" />

      <div className="max-w-5xl mx-auto py-12 px-4 space-y-12 relative z-10 animate-in fade-in duration-700">
        
        {/* Grid Principal Duas Colunas */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 max-w-6xl mx-auto">
          {/* Coluna da Esquerda: Formulários */}
          <div className="lg:col-span-4">
            <div className="bg-[#0a0a0a] border border-white/10 rounded-2xl p-6 lg:p-8 space-y-8 h-full">
              
              {/* Seção 1: Produto */}
              <div className="space-y-4">
                
                <div className="space-y-1.5">
                  <Label className="text-white/60">Produto Base</Label>
                  <Popover open={comboboxOpen} onOpenChange={setComboboxOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        role="combobox"
                        aria-expanded={comboboxOpen}
                        className="w-full justify-between bg-transparent border-white/10 hover:bg-white/[0.02] text-left font-normal text-white/80"
                      >
                        <span className="truncate">
                          {selectedProductId
                            ? mockProducts.find((p) => p.id === selectedProductId)?.title
                            : "Selecione um produto..."}
                        </span>
                        <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0 bg-[#0a0a0a] border-white/10 shadow-md" align="start">
                      <Command className="w-full bg-transparent">
                        <CommandInput 
                          placeholder="Buscar produto..." 
                          className="h-9 border-none focus:ring-0 text-white placeholder:text-white/40" 
                        />
                        <CommandList className="max-h-[300px] overflow-y-auto">
                          <CommandEmpty className="py-6 text-center text-sm text-white/40">Nenhum produto encontrado.</CommandEmpty>
                          <CommandGroup>
                            {mockProducts.map((p) => (
                              <CommandItem
                                key={p.id}
                                value={p.title}
                                onSelect={() => {
                                  setSelectedProductId(p.id)
                                  setCmv(p.cmv)
                                  setComboboxOpen(false)
                                }}
                                className="cursor-pointer data-[selected=true]:bg-white/10 data-[selected=true]:text-white aria-selected:bg-white/10 data-[disabled]:opacity-100"
                              >
                                <div className="flex items-center w-full">
                                  <Check
                                    className={cn(
                                      "mr-2 h-4 w-4 shrink-0",
                                      selectedProductId === p.id ? "opacity-100 text-[#0070f3]" : "opacity-0"
                                    )}
                                  />
                                  <div className="flex flex-col min-w-0">
                                    <span className="font-medium truncate text-[13px] text-white/90">
                                      {p.title}
                                    </span>
                                    <span className="text-[10px] text-white/40 font-mono uppercase tracking-tight mt-0.5">
                                      SKU: {p.sku}
                                    </span>
                                  </div>
                                </div>
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                  <p className="text-[10px] text-white/40 mt-1 leading-relaxed">Selecionar um produto preenche automaticamente o CMV base.</p>
                </div>
              </div>

              <Separator className="bg-white/5" />

              {/* Seção 2: Pricing e Volume */}
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-white/60">Preço de Venda</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40 text-sm">R$</span>
                    <Input 
                      type="number"
                      value={price}
                      onChange={(e) => setPrice(Number(e.target.value))}
                      className="pl-8 bg-[#050505] border-white/10 hover:border-white/20 focus:border-white/30 transition-colors font-mono text-[#ededed]" 
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-white/60">Volume de Vendas</Label>
                  <Input 
                    type="number"
                    value={volume}
                    onChange={(e) => setVolume(Number(e.target.value))}
                    className="bg-[#050505] border-white/10 hover:border-white/20 focus:border-white/30 transition-colors font-mono text-[#ededed]" 
                  />
                </div>
              </div>

              <Separator className="bg-white/5" />

              {/* Seção 3: Custos Adicionais */}
              <div className="space-y-4">

                <div className="space-y-1.5">
                  <Label className="text-white/60">Custo do Produto (CMV)</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40 text-sm">R$</span>
                    <Input 
                      type="number"
                      value={cmv}
                      onChange={(e) => setCmv(Number(e.target.value))}
                      className="pl-8 bg-[#050505] border-white/10 hover:border-white/20 focus:border-white/30 transition-colors font-mono text-[#ededed]" 
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-white/60">Crédito ICMS (Unitário)</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40 text-sm">R$</span>
                    <Input 
                      type="number"
                      value={taxCredit}
                      onChange={(e) => setTaxCredit(Number(e.target.value))}
                      className="pl-8 bg-[#050505] border-white/10 hover:border-white/20 focus:border-white/30 transition-colors font-mono text-[#4ade80]" 
                    />
                  </div>
                </div>
                
                <div className="space-y-1.5">
                  <Label className="text-white/60">Investimento ADS (Total)</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40 text-sm">R$</span>
                    <Input 
                      type="number"
                      value={ads}
                      onChange={(e) => setAds(Number(e.target.value))}
                      className="pl-8 bg-[#050505] border-white/10 hover:border-white/20 focus:border-white/30 transition-colors font-mono text-[#ededed]" 
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-white/60">Outros Custos (Total)</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40 text-sm">R$</span>
                    <Input 
                      type="number"
                      value={otherCosts}
                      onChange={(e) => setOtherCosts(Number(e.target.value))}
                      className="pl-8 bg-[#050505] border-white/10 hover:border-white/20 focus:border-white/30 transition-colors font-mono text-[#ededed]" 
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Coluna da Direita: Painel de Resultados */}
          <div className="lg:col-span-8">
            <div className="bg-[#0a0a0a] border border-white/10 rounded-2xl p-6 lg:p-8 h-full flex flex-col">
              <div className="flex-1 space-y-8">
              
                {/* Efeito sutil no canto do card de resultados */}
                <div className="absolute top-0 right-0 w-64 h-64 bg-[#0070f3]/5 rounded-full blur-[80px] pointer-events-none" />
                
                {/* 1. Métricas Principais (Grid de Cards) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  
                  {/* Destaque Maior: Lucro Mensal */}
                  <div className="sm:col-span-1 sm:row-span-2 bg-[#050505] border border-white/5 rounded-xl p-5 flex flex-col hover:bg-white/[0.02] transition-colors relative overflow-hidden group">
                    <div className="absolute bottom-0 right-0 w-32 h-32 bg-[#4ade80]/10 rounded-full blur-[40px] opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
                    
                    <div className="mb-8 relative z-10">
                      <p className="text-white/60 text-[11px] font-semibold mb-1">Lucro Total Estimado</p>
                      <p className={cn(
                        "font-mono text-3xl font-bold tracking-tight mt-2",
                        simulation.netProfit >= 0 ? "text-[#0070f3]" : "text-[#f43f5e]"
                      )}>
                        {formatCurrency(simulation.netProfit)}
                      </p>
                      <p className="text-white/40 text-[10px] uppercase tracking-widest mt-2 flex items-center gap-1.5">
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
                      <p className="text-white/60 text-[11px] font-semibold mb-2">Volume Vendido</p>
                      <p className="font-mono text-xl font-medium text-[#0070f3] tabular-nums">{simulation.volume}</p>
                      <p className="text-white/30 text-[9px] uppercase tracking-widest mt-1">Unidades</p>
                    </div>
                  </div>

                  <div className="bg-[#050505] border border-white/5 rounded-xl p-4 hover:bg-white/[0.02] transition-colors">
                    <p className="text-white/60 text-[11px] font-semibold mb-2">Comissão e Frete</p>
                    <p className="font-mono text-xl font-medium text-[#f43f5e] tabular-nums">{formatCurrency(simulation.commissionCost + simulation.freightCost)}</p>
                    <p className="text-white/30 text-[9px] uppercase tracking-widest mt-1">Custo Total de Venda</p>
                  </div>
                  
                  <div className="bg-[#050505] border border-white/5 rounded-xl p-4 hover:bg-white/[0.02] transition-colors">
                    <p className="text-white/60 text-[11px] font-semibold mb-2">Custo de Produto (CMV)</p>
                    <p className="font-mono text-xl font-medium text-[#f43f5e] tabular-nums">{formatCurrency(simulation.totalCmv)}</p>
                    <p className="text-white/30 text-[9px] uppercase tracking-widest mt-1">Custo da Mercadoria</p>
                  </div>
                  
                  <div className="bg-[#050505] border border-white/5 rounded-xl p-4 hover:bg-white/[0.02] transition-colors">
                    <p className="text-white/60 text-[11px] font-semibold mb-2">Outros Custos</p>
                    <p className="font-mono text-xl font-medium text-[#f43f5e] tabular-nums">{formatCurrency(simulation.otherCostTotal + simulation.adsCost)}</p>
                    <p className="text-white/30 text-[9px] uppercase tracking-widest mt-1">ADS + Variados</p>
                  </div>

                  <div className="bg-[#050505] border border-white/5 rounded-xl p-4 hover:bg-white/[0.02] transition-colors">
                    <p className="text-white/60 text-[11px] font-semibold mb-2">Logística e Impostos</p>
                    <p className="font-mono text-xl font-medium text-[#f43f5e] tabular-nums">{formatCurrency(simulation.logisticsCost + simulation.taxCost)}</p>
                    <p className="text-white/30 text-[9px] uppercase tracking-widest mt-1">Impostos: {formatCurrency(simulation.taxCost)}</p>
                  </div>
                </div>
                
                {/* Seletor de Marketplace */}
                <div className="pt-2">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-[11px] font-semibold text-white/60 uppercase tracking-widest">Marketplace</h3>
                    
                    <div className="flex items-center gap-3">
                      <button 
                        onClick={() => {
                          setIsMaintainMargin(!isMaintainMargin)
                          if (!isMaintainMargin) setIsCompareMode(false)
                        }}
                        className={cn(
                          "text-[10px] uppercase tracking-wider font-semibold transition-colors flex items-center gap-1.5",
                          isMaintainMargin ? "text-emerald-400" : "text-white/30 hover:text-white/60"
                        )}
                      >
                        <div className={cn("w-1.5 h-1.5 rounded-full transition-colors", isMaintainMargin ? "bg-emerald-400" : "bg-white/20")} />
                        Manter Margem
                      </button>
                      <div className="w-px h-3 bg-white/10" />
                      <button 
                        onClick={() => {
                          setIsCompareMode(!isCompareMode)
                          if (!isCompareMode) setIsMaintainMargin(false)
                        }}
                        className={cn(
                          "text-[10px] uppercase tracking-wider font-semibold transition-colors flex items-center gap-1.5",
                          isCompareMode ? "text-[#0070f3]" : "text-white/30 hover:text-white/60"
                        )}
                      >
                        <div className={cn("w-1.5 h-1.5 rounded-full transition-colors", isCompareMode ? "bg-[#0070f3]" : "bg-white/20")} />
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
                        onClick={() => setMarketplace(mkt.id as any)}
                        style={{
                          backgroundColor: marketplace === mkt.id ? mkt.color : undefined,
                        }}
                        className={cn(
                          "px-3 py-1.5 rounded-lg border transition-all h-11 w-[110px] flex items-center justify-center group",
                          marketplace === mkt.id
                            ? "border-transparent shadow-sm"
                            : "bg-[#050505] border-white/10 hover:bg-white/[0.05]"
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
                                : (mkt.id === 'ML' ? "grayscale opacity-50 group-hover:opacity-100" : "brightness-0 invert opacity-50 group-hover:opacity-100")
                            )} 
                          />
                        ) : (
                          <span className={cn(
                            "font-bold text-sm tracking-wide transition-all",
                            marketplace === mkt.id ? "text-white" : "text-white/50 group-hover:text-white/100"
                          )}>
                            {mkt.label}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                <Separator className="bg-white/5" />

                {/* 2. Detalhamento de Custos */}
                <div className="relative space-y-4 flex-1">
                  
                  {/* LOGO BACKGROUND WATERMARK */}
                  {marketplace !== 'GERAL' && (
                    <div className="absolute inset-0 flex items-center justify-center opacity-[0.15] pointer-events-none z-0 overflow-hidden mix-blend-screen">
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
                          marketplace === 'ML' ? "grayscale invert" : "brightness-0 invert"
                        )}
                      />
                    </div>
                  )}

                  <h3 className="text-sm font-semibold text-white/80 mb-6 relative z-10">Detalhamento de Custos</h3>
                  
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
                            <span className={item.isCredit ? "text-[#4ade80]" : "text-white/50"}>{item.label}</span>
                            <span className={cn("font-mono tabular-nums", item.isCredit ? "text-[#4ade80]" : "text-white/80")}>
                              {item.isCredit ? "+" : ""}{formatCurrency(item.value)}
                            </span>
                          </div>
                          {/* Barra de Progresso Customizada Vercel Style */}
                          {!item.isCredit && (
                            <div className="h-1 bg-[#050505] rounded-full overflow-hidden border border-white/5">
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
                      <span className="text-white/60">Custos Totais</span>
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
