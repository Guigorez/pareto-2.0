'use client'

import React, { useState, useMemo } from 'react'
import {
  Calendar, ChevronDown, ChevronUp, Save, CheckCircle, Plus, Trash2, 
  ListTree, Columns, PanelRight, Focus, Table, History, Box, X, TrendingUp
} from 'lucide-react'

/* ═══════════════════════════════════════════════════════
   MOCK DATA & CALCULATIONS
   ═══════════════════════════════════════════════════════ */

const initialProducts = [
  {
    id: '1', sku: 'LUN-001', name: 'Luneta Astronômica Pro 60mm',
    stock: 120, cost: 450, taxCredit: 12.5, targetVolume: 50,
    weeklyPrices: [899.90, 919.90, 899.90, 879.90],
  },
  {
    id: '2', sku: 'MIC-002', name: 'Microscópio Biológico Trinocular',
    stock: 45, cost: 1200, taxCredit: 28.0, targetVolume: 15,
    weeklyPrices: [2150.00, 2150.00, 2099.00, 2099.00],
  },
  {
    id: '3', sku: 'TEL-003', name: 'Telescópio Refletor 114mm Eq',
    stock: 88, cost: 320, taxCredit: 8.0, targetVolume: 40,
    weeklyPrices: [650.00, 670.00, 650.00, 640.00],
  }
]

const periods = [
  { number: 1, label: '01/01 - 07/01' },
  { number: 2, label: '08/01 - 14/01' },
  { number: 3, label: '15/01 - 21/01' },
  { number: 4, label: '22/01 - 31/01' },
]

const currentPeriodNumber = 2

const performanceByProduct: Record<string, { periods: { period: number; planVol: number; realVol: number; status: string | null }[] }> = {
  'LUN-001': { periods: [
    { period: 1, planVol: 12, realVol: 14, status: 'success' },
    { period: 2, planVol: 13, realVol: 8, status: 'warning' },
  ]},
  'MIC-002': { periods: [
    { period: 1, planVol: 4, realVol: 3, status: 'warning' },
    { period: 2, planVol: 4, realVol: 5, status: 'success' },
  ]},
  'TEL-003': { periods: [
    { period: 1, planVol: 10, realVol: 11, status: 'success' },
    { period: 2, planVol: 10, realVol: 7, status: 'danger' },
  ]},
}

const configs = { tax_percent: 18, freight_percent: 4, ads_percent: 6, logistics_fixed_per_order: 8, logistics_fixed_per_item: 3 }

// New Marketplace Data
const marketplaces = [
  { id: 'web', name: 'SITE', commission: 5, color: 'text-white' },
  { id: 'amz', name: 'AMZN', commission: 11, color: 'text-[#f5a623]' },
  { id: 'ml',  name: 'MELI', commission: 16, color: 'text-[#ffe600]' },
  { id: 'sho', name: 'SHOP', commission: 20, color: 'text-[#ee4d2d]' },
]

const fmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

function distributeVolume(total: number, count: number): number[] {
  if (count <= 0) return []
  const base = Math.floor(total / count)
  const remainder = total % count
  return Array.from({ length: count }, (_, i) => i === count - 1 ? base + remainder : base)
}

function calcMarketplaceMargins(price: number, cost: number, taxCredit: number = 0) {
  if (price <= 0) return marketplaces.map(mp => ({ ...mp, marginPct: 0 }))
  
  return marketplaces.map(mp => {
    const tax = price * (configs.tax_percent / 100)
    const commission = price * (mp.commission / 100)
    const freight = price * (configs.freight_percent / 100)
    const ads = price * (configs.ads_percent / 100)
    const logistics = configs.logistics_fixed_per_order + configs.logistics_fixed_per_item
    const profit = price - cost - tax - commission - freight - logistics - ads + taxCredit
    return { ...mp, marginPct: (profit / price) * 100 }
  })
}

/* ═══════════════════════════════════════════════════════
   COMPONENTS - Shared UI Elements
   ═══════════════════════════════════════════════════════ */

function SandboxTabs({ active, onChange }: { active: number; onChange: (id: number) => void }) {
  const tabs = [
    { id: 1, label: 'Accordion Clássico', icon: ListTree },
    { id: 2, label: 'Split View', icon: Columns },
    { id: 3, label: 'Sliding Drawer', icon: PanelRight },
    { id: 4, label: 'Modal Focus', icon: Focus },
    { id: 5, label: 'Inline Spreadsheet', icon: Table },
  ]

  return (
    <div className="flex border-b border-white/[0.08] bg-[#050505] sticky top-0 z-50 overflow-x-auto no-scrollbar">
      <div className="flex px-4 md:px-8 min-w-max">
        {tabs.map((tab) => {
          const Icon = tab.icon
          return (
            <button
              key={tab.id}
              onClick={() => onChange(tab.id)}
              className={`
                flex items-center gap-2 px-5 py-4 text-[13px] font-medium transition-all relative
                ${active === tab.id ? 'text-[#ededed]' : 'text-white/40 hover:text-white/70'}
              `}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
              {active === tab.id && (
                <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#ededed]" />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function GlobalHeader({ title, subtitle, hideActions = false }: { title: string; subtitle: string; hideActions?: boolean }) {
  return (
    <header className="mb-8 flex flex-col md:flex-row justify-between md:items-end gap-6 border-b border-white/[0.08] pb-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-[#ededed] tracking-tight mb-3">{title}</h1>
        <div className="flex flex-col">
          <span className="text-[10px] text-white/40 uppercase tracking-widest mb-1">{subtitle}</span>
          <button className="flex items-center gap-2 text-[#ededed] text-lg font-medium hover:text-white transition-colors group w-max">
            <Calendar className="w-4 h-4 text-[#0070f3]" />
            Janeiro 2026
            <ChevronDown className="w-4 h-4 text-white/30 group-hover:text-white/60 transition-colors" />
          </button>
        </div>
      </div>
      {!hideActions && (
        <div className="flex flex-wrap items-center gap-2 md:gap-3">
          <button className="flex items-center gap-2 border border-white/10 px-3 py-2 rounded-lg bg-[#0a0a0a] hover:bg-white/[0.04] transition-colors text-white/70 hover:text-white text-[13px]">
            <History className="w-4 h-4 text-white/50" /> Histórico
          </button>
          <button className="flex items-center gap-2 border border-white/10 px-3 py-2 rounded-lg bg-[#0a0a0a] hover:bg-white/[0.04] transition-colors text-white/70 hover:text-white text-[13px]">
            <Plus className="w-4 h-4 text-white/50" /> Produto
          </button>
          <button className="flex items-center gap-2 border border-white/10 px-3 py-2 rounded-lg bg-[#0a0a0a] hover:bg-white/[0.04] transition-colors text-white/70 hover:text-white text-[13px]">
            <Save className="w-4 h-4 text-white/50" /> Salvar
          </button>
          <button className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#ededed] text-black font-medium hover:bg-white transition-colors text-[13px] shadow-lg shadow-white/5">
            <CheckCircle className="w-4 h-4" /> Confirmar
          </button>
        </div>
      )}
    </header>
  )
}

function ProductCompactRow({ product, isExpanded, onExpand, onDelete, totalRealVol, showExpandIcon = true }: any) {
  return (
    <div 
      className={`flex flex-col md:flex-row md:items-center justify-between p-4 md:p-5 cursor-pointer hover:bg-white/[0.02] transition-colors group/row ${isExpanded ? 'bg-white/[0.02]' : ''}`}
      onClick={onExpand}
    >
      <div className="flex items-center gap-4 md:gap-6 flex-1 mb-4 md:mb-0">
        {showExpandIcon && (
          <div className="w-7 h-7 rounded bg-[#050505] border border-white/10 flex items-center justify-center text-white/50 shrink-0">
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        )}
        <div className="min-w-0 pr-4">
          <h3 className="font-medium text-[#ededed] text-[15px] md:text-base truncate">{product.name}</h3>
          <div className="text-[10px] font-mono text-white/30 uppercase mt-0.5 tracking-widest truncate">{product.sku}</div>
        </div>
      </div>

      <div className="flex items-center justify-between md:justify-end gap-6 md:gap-8 shrink-0 ml-[44px] md:ml-0">
        <div className="text-right">
          <div className="text-[9px] uppercase text-white/40 mb-1">Estoque</div>
          <div className="font-mono text-xs md:text-sm text-[#ededed]">{product.stock} un</div>
        </div>
        <div className="text-right">
          <div className="text-[9px] uppercase text-white/40 mb-1">Meta Mensal</div>
          <div className="flex items-center gap-2 justify-end">
              <input 
              type="number" 
              defaultValue={product.targetVolume} 
              onClick={(e) => e.stopPropagation()}
              className="w-12 md:w-16 text-right font-mono text-base md:text-lg bg-transparent border-b border-white/20 text-[#ededed] focus:outline-none focus:border-[#ededed]"
            />
          </div>
        </div>
        <div className="w-24 md:w-32">
          <div className="text-[9px] uppercase text-white/40 mb-1.5 flex justify-between">
            <span>Progresso</span>
            <span className="text-[#ededed]">{totalRealVol}/{product.targetVolume}</span>
          </div>
          <div className="w-full h-1 md:h-1.5 bg-white/10 rounded-full overflow-hidden">
            <div className="h-full bg-[#0070f3]" style={{ width: `${Math.min((totalRealVol / product.targetVolume) * 100, 100)}%`}} />
          </div>
        </div>
        
        <button 
          onClick={(e) => { e.stopPropagation(); onDelete(product.id); }}
          className="p-1.5 md:p-2 -mr-2 rounded text-white/10 hover:text-[#f43f5e] hover:bg-[#f43f5e]/10 transition-colors md:opacity-0 md:group-hover/row:opacity-100"
          title="Excluir"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}

function PeriodGridCards({ product, isModal = false }: { product: any; isModal?: boolean }) {
  const volumes = distributeVolume(product.targetVolume, periods.length)
  const perf = performanceByProduct[product.sku]

  return (
    <div className={`grid grid-cols-1 ${isModal ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-4'} gap-3 md:gap-4`}>
      {periods.map((period, wi) => {
        const isCurrent = period.number === currentPeriodNumber
        const isPast = period.number < currentPeriodNumber
        const planVol = volumes[wi]
        const price = product.weeklyPrices[wi]
        const margins = calcMarketplaceMargins(price, product.cost, product.taxCredit)
        const pPerf = perf?.periods.find(p => p.period === period.number)

        return (
          <div key={period.number} className={`border border-white/[0.06] rounded-xl p-4 ${isCurrent ? 'bg-[#0a0a0a] ring-1 ring-[#0070f3]/50' : 'bg-transparent'}`}>
            <div className="flex justify-between items-start mb-4">
              <span className="font-mono text-[11px] text-white/50">P{period.number} • {period.label.split(' - ')[0]}</span>
              {isCurrent && <span className="px-1.5 py-0.5 text-[8px] bg-[#0070f3]/20 text-[#0070f3] uppercase font-bold rounded">Atual</span>}
            </div>
            
            <div className="space-y-4">
              {/* Preço de Venda */}
              <div>
                <label className="text-[9px] text-white/40 uppercase block mb-1 flex justify-between">
                  <span>Preço Alvo</span>
                </label>
                <div className="flex items-center gap-1 border-b border-white/10 pb-1 focus-within:border-white/50 transition-colors mb-3">
                  <span className="text-white/30 text-xs">R$</span>
                  <input 
                    type="number"
                    defaultValue={price}
                    disabled={isPast}
                    className="w-full bg-transparent font-mono text-[#ededed] text-[15px] outline-none disabled:text-white/30"
                  />
                </div>

                {/* MARGEM POR MARKETPLACE (PILLS) */}
                <div className="grid grid-cols-2 gap-1.5 mt-2">
                  {margins.map(m => (
                    <div key={m.id} className="flex justify-between items-center bg-white/[0.02] border border-white/[0.04] px-1.5 py-1 rounded text-[9px]">
                      <span className="text-white/40">{m.name}</span>
                      <span className={`font-mono ${m.marginPct >= 20 ? 'text-[#4ade80]' : m.marginPct > 0 ? 'text-[#f5a623]' : 'text-[#f43f5e]'}`}>
                        {m.marginPct.toFixed(1)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Performance */}
              <div className="p-2.5 bg-white/[0.02] rounded-lg border border-white/[0.04]">
                <div className="flex justify-between items-end">
                  <div>
                    <div className="text-[9px] text-white/40 uppercase mb-0.5">Vol Realizado</div>
                    <span className="font-mono text-[#ededed] text-sm">{pPerf?.realVol || 0} <span className="text-white/30 text-[10px]">/ {planVol} pl.</span></span>
                  </div>
                  {pPerf && (
                    <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: pPerf.status === 'success' ? '#4ade80' : pPerf.status === 'danger' ? '#f43f5e' : '#f5a623' }} />
                  )}
                </div>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}


/* ═══════════════════════════════════════════════════════
   PROPOSAL 1: ACCORDION CLÁSSICO
   ═══════════════════════════════════════════════════════ */
function Proposal1() {
  const [products, setProducts] = useState(initialProducts)
  const [expandedRow, setExpandedRow] = useState<string | null>(initialProducts[0].id)
  const handleDelete = (id: string) => setProducts(products.filter(p => p.id !== id))

  return (
    <div className="p-4 md:p-8 max-w-[1200px] mx-auto animate-in fade-in duration-700">
      <GlobalHeader title="Painel de Lançamentos" subtitle="Visão Acordeão + Canais" />

      {products.length === 0 ? (
        <div className="text-center py-20 border border-white/[0.08] border-dashed rounded-2xl bg-white/[0.01]">
          <p className="text-white/40">Lista vazia.</p>
        </div>
      ) : (
        <div className="border border-white/[0.08] bg-[#0a0a0a] rounded-2xl overflow-hidden shadow-2xl">
          <div className="divide-y divide-white/[0.04]">
            {products.map((product) => {
              const isExpanded = expandedRow === product.id
              const perf = performanceByProduct[product.sku]
              const totalRealVol = perf?.periods.reduce((sum, p) => sum + p.realVol, 0) || 0

              return (
                <div key={product.id} className="transition-colors">
                  <ProductCompactRow 
                    product={product} 
                    isExpanded={isExpanded} 
                    onExpand={() => setExpandedRow(isExpanded ? null : product.id)}
                    onDelete={handleDelete}
                    totalRealVol={totalRealVol}
                  />
                  {isExpanded && (
                    <div className="bg-[#050505] p-4 md:p-6 border-t border-white/[0.04]">
                      <div className="flex items-center gap-2 text-[10px] text-white/30 uppercase tracking-widest mb-4">
                        <TrendingUp className="w-3 h-3" /> Configuração por Período e Canais
                      </div>
                      <PeriodGridCards product={product} />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════
   PROPOSAL 2: SPLIT VIEW
   ═══════════════════════════════════════════════════════ */
function Proposal2() {
  const [products, setProducts] = useState(initialProducts)
  const [selectedRow, setSelectedRow] = useState<string | null>(initialProducts[0].id)
  const handleDelete = (id: string) => setProducts(products.filter(p => p.id !== id))

  const selectedProduct = products.find(p => p.id === selectedRow)

  return (
    <div className="flex flex-col h-[calc(100vh-60px)] animate-in fade-in duration-700">
      <div className="px-8 pt-8 shrink-0">
        <GlobalHeader title="Planejamento de Vendas" subtitle="Visão Dividida (Master-Detail)" hideActions={true} />
      </div>

      <div className="flex-1 flex overflow-hidden border-t border-white/[0.08]">
        {/* Left: Master List */}
        <div className="w-full md:w-1/2 lg:w-[55%] xl:w-[60%] overflow-y-auto bg-[#0a0a0a] border-r border-white/[0.08] p-4 md:p-8">
          
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-white/60 text-sm font-medium">Lista de Produtos ({products.length})</h3>
            <button className="flex items-center gap-2 border border-white/10 px-3 py-1.5 rounded-md bg-white/[0.04] hover:bg-white/[0.08] transition-colors text-white text-xs">
              <Plus className="w-3.5 h-3.5" /> Adicionar
            </button>
          </div>

          <div className="space-y-3">
            {products.map((product) => {
              const isSelected = selectedRow === product.id
              const perf = performanceByProduct[product.sku]
              const totalRealVol = perf?.periods.reduce((sum, p) => sum + p.realVol, 0) || 0

              return (
                <div 
                  key={product.id}
                  onClick={() => setSelectedRow(product.id)}
                  className={`
                    p-4 rounded-xl cursor-pointer transition-all border group relative
                    ${isSelected ? 'bg-[#0070f3]/[0.05] border-[#0070f3]/30' : 'bg-[#050505] border-white/[0.06] hover:border-white/20'}
                  `}
                >
                   <button 
                    onClick={(e) => { e.stopPropagation(); handleDelete(product.id); }}
                    className="absolute top-3 right-3 p-1.5 rounded bg-[#0a0a0a] border border-white/10 text-white/30 hover:text-[#f43f5e] hover:border-[#f43f5e]/30 opacity-0 group-hover:opacity-100 transition-opacity"
                    title="Excluir"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>

                  <div className="flex justify-between items-start pr-8">
                    <div>
                      <h4 className={`font-medium ${isSelected ? 'text-[#0070f3]' : 'text-[#ededed]'}`}>{product.name}</h4>
                      <div className="text-[10px] font-mono text-white/30 mt-0.5">{product.sku} • EST: {product.stock} un</div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-end gap-6">
                    <div>
                      <div className="text-[9px] uppercase text-white/40 mb-1">Meta Vol.</div>
                      <input 
                        type="number" 
                        defaultValue={product.targetVolume} 
                        onClick={(e) => e.stopPropagation()}
                        className={`w-14 text-lg font-mono bg-transparent border-b ${isSelected ? 'border-[#0070f3]/50 text-[#ededed]' : 'border-white/20 text-[#ededed]'} focus:outline-none`}
                      />
                    </div>
                    <div className="flex-1">
                      <div className="text-[9px] uppercase text-white/40 mb-1.5 flex justify-between">
                        <span>Status Global</span>
                        <span className="text-[#ededed]">{totalRealVol}/{product.targetVolume}</span>
                      </div>
                      <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                        <div className={`h-full ${isSelected ? 'bg-[#0070f3]' : 'bg-white/40'}`} style={{ width: `${Math.min((totalRealVol / product.targetVolume) * 100, 100)}%`}} />
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Right: Detail View */}
        <div className="hidden md:block flex-1 overflow-y-auto bg-[#000000] p-8 relative">
          {selectedProduct ? (
            <div className="max-w-xl mx-auto pt-4">
              <div className="mb-8">
                <div className="inline-block px-2 py-1 bg-white/[0.05] border border-white/10 rounded-md text-[10px] text-white/40 font-mono mb-3">
                  Detalhes do Produto
                </div>
                <h2 className="text-2xl font-bold text-[#ededed] leading-tight mb-2">{selectedProduct.name}</h2>
                <div className="flex items-center gap-3">
                   <span className="font-mono text-xs text-white/40 uppercase tracking-widest">{selectedProduct.sku}</span>
                   <span className="w-1 h-1 rounded-full bg-white/20" />
                   <span className="text-xs text-white/40">CMV: {fmt.format(selectedProduct.cost)}</span>
                </div>
              </div>

              <div className="mb-6 flex justify-between items-center border-b border-white/[0.08] pb-4">
                <h3 className="text-sm font-medium text-[#ededed]">Precificação e Canais</h3>
                <div className="flex gap-2">
                   <button className="px-3 py-1.5 rounded bg-[#0070f3] hover:bg-[#0070f3]/90 text-white text-xs font-medium transition-colors shadow-lg shadow-[#0070f3]/20">Confirmar</button>
                </div>
              </div>

              {/* isModal prop reorganizes grid from 1 col to 2 cols on narrow width */}
              <PeriodGridCards product={selectedProduct} isModal={true} />
            </div>
          ) : (
            <div className="flex h-full items-center justify-center text-white/20">
              <div className="text-center">
                <Focus className="w-12 h-12 mx-auto mb-4 opacity-50" />
                <p>Selecione um produto para configurar</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════
   PROPOSAL 3: SLIDING DRAWER
   ═══════════════════════════════════════════════════════ */
function Proposal3() {
  const [products, setProducts] = useState(initialProducts)
  const [drawerOpenFor, setDrawerOpenFor] = useState<string | null>(null)
  const handleDelete = (id: string) => setProducts(products.filter(p => p.id !== id))

  const selectedProduct = products.find(p => p.id === drawerOpenFor)

  return (
    <div className="p-4 md:p-8 max-w-[1200px] mx-auto animate-in fade-in duration-700 relative overflow-hidden">
      <GlobalHeader title="Painel de Lançamentos" subtitle="Visão Gaveta (Sliding Drawer)" />

      <div className="border border-white/[0.08] bg-[#0a0a0a] rounded-2xl overflow-hidden shadow-2xl">
        <div className="divide-y divide-white/[0.04]">
          {products.map((product) => {
            const perf = performanceByProduct[product.sku]
            const totalRealVol = perf?.periods.reduce((sum, p) => sum + p.realVol, 0) || 0

            return (
              <ProductCompactRow 
                key={product.id}
                product={product} 
                isExpanded={false}
                showExpandIcon={false}
                onExpand={() => setDrawerOpenFor(product.id)}
                onDelete={handleDelete}
                totalRealVol={totalRealVol}
              />
            )
          })}
        </div>
      </div>

      {selectedProduct && (
        <>
          <div 
            className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 animate-in fade-in duration-300" 
            onClick={() => setDrawerOpenFor(null)}
          />
          <div className="fixed top-0 right-0 h-full w-full max-w-xl bg-[#050505] border-l border-white/[0.08] shadow-2xl z-50 flex flex-col animate-in slide-in-from-right duration-300 ease-out">
            <div className="p-6 border-b border-white/[0.08] flex justify-between items-center bg-[#0a0a0a]">
              <div>
                <h2 className="text-xl font-bold text-[#ededed]">{selectedProduct.name}</h2>
                <div className="text-[10px] font-mono text-white/40 uppercase tracking-widest mt-1">Configuração de Canais</div>
              </div>
              <button 
                onClick={() => setDrawerOpenFor(null)}
                className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 text-white/50 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-6">
              <PeriodGridCards product={selectedProduct} isModal={true} />
            </div>

            <div className="p-6 border-t border-white/[0.08] bg-[#0a0a0a] flex justify-end gap-3">
              <button className="px-4 py-2 border border-white/10 rounded-lg text-sm text-white/70 hover:bg-white/5 transition-colors" onClick={() => setDrawerOpenFor(null)}>
                Cancelar
              </button>
              <button className="px-4 py-2 bg-[#ededed] text-black font-medium rounded-lg text-sm hover:bg-white transition-colors" onClick={() => setDrawerOpenFor(null)}>
                Salvar Alterações
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════
   PROPOSAL 4: MODAL COMMAND CENTER
   ═══════════════════════════════════════════════════════ */
function Proposal4() {
  const [products, setProducts] = useState(initialProducts)
  const [modalOpenFor, setModalOpenFor] = useState<string | null>(null)
  const handleDelete = (id: string) => setProducts(products.filter(p => p.id !== id))

  const selectedProduct = products.find(p => p.id === modalOpenFor)

  return (
    <div className="p-4 md:p-8 max-w-[1200px] mx-auto animate-in fade-in duration-700">
      <GlobalHeader title="Painel de Lançamentos" subtitle="Visão Modal (Focus Mode)" />

      <div className="border border-white/[0.08] bg-[#0a0a0a] rounded-2xl overflow-hidden shadow-2xl">
        <div className="divide-y divide-white/[0.04]">
          {products.map((product) => {
            const perf = performanceByProduct[product.sku]
            const totalRealVol = perf?.periods.reduce((sum, p) => sum + p.realVol, 0) || 0

            return (
              <ProductCompactRow 
                key={product.id}
                product={product} 
                isExpanded={false}
                showExpandIcon={false}
                onExpand={() => setModalOpenFor(product.id)}
                onDelete={handleDelete}
                totalRealVol={totalRealVol}
              />
            )
          })}
        </div>
      </div>

      {selectedProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200">
          <div 
            className="absolute inset-0 bg-black/60 backdrop-blur-md" 
            onClick={() => setModalOpenFor(null)}
          />
          <div className="relative w-full max-w-3xl bg-[#0a0a0a] border border-white/[0.12] rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
            
            <div className="px-6 py-5 border-b border-white/[0.08] bg-gradient-to-b from-white/[0.03] to-transparent">
              <div className="flex justify-between items-start mb-2">
                <h2 className="text-2xl font-bold text-[#ededed] tracking-tight">{selectedProduct.name}</h2>
                <button 
                  onClick={() => setModalOpenFor(null)}
                  className="p-1 rounded text-white/30 hover:bg-white/10 hover:text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex gap-4 text-xs font-mono text-white/40">
                <span>SKU: {selectedProduct.sku}</span>
                <span>EST: {selectedProduct.stock} un</span>
                <span>CMV: {fmt.format(selectedProduct.cost)}</span>
              </div>
            </div>
            
            <div className="p-6 overflow-y-auto max-h-[60vh]">
              {/* isModal prop will stack periods 2x2 on desktop instead of 4x1 */}
              <PeriodGridCards product={selectedProduct} isModal={true} />
            </div>

            <div className="px-6 py-4 border-t border-white/[0.08] bg-[#050505] flex justify-between items-center">
              <span className="text-[10px] text-white/30 uppercase tracking-widest">Pressione ESC para fechar</span>
              <button 
                className="px-5 py-2.5 bg-[#0070f3] hover:bg-[#0070f3]/90 text-white rounded-lg text-sm font-medium transition-colors shadow-lg shadow-[#0070f3]/20" 
                onClick={() => setModalOpenFor(null)}
              >
                Confirmar Preços
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════
   PROPOSAL 5: INLINE SPREADSHEET
   ═══════════════════════════════════════════════════════ */
function Proposal5() {
  const [products, setProducts] = useState(initialProducts)
  const [expandedRow, setExpandedRow] = useState<string | null>(initialProducts[0].id)
  const handleDelete = (id: string) => setProducts(products.filter(p => p.id !== id))

  return (
    <div className="p-4 md:p-8 max-w-[1200px] mx-auto animate-in fade-in duration-700">
      <GlobalHeader title="Painel de Lançamentos" subtitle="Visão Planilha Expandida" />

      <div className="border border-white/[0.08] bg-[#0a0a0a] rounded-2xl overflow-hidden shadow-2xl">
        <div className="divide-y divide-white/[0.04]">
          {products.map((product) => {
            const isExpanded = expandedRow === product.id
            const volumes = distributeVolume(product.targetVolume, periods.length)
            const perf = performanceByProduct[product.sku]
            const totalRealVol = perf?.periods.reduce((sum, p) => sum + p.realVol, 0) || 0

            return (
              <div key={product.id} className="transition-colors group/row">
                <ProductCompactRow 
                  product={product} 
                  isExpanded={isExpanded} 
                  onExpand={() => setExpandedRow(isExpanded ? null : product.id)}
                  onDelete={handleDelete}
                  totalRealVol={totalRealVol}
                />
                
                {isExpanded && (
                  <div className="bg-[#050505] border-t border-white/[0.04]">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm whitespace-nowrap">
                        <thead>
                          <tr className="border-b border-white/[0.04] text-[10px] uppercase tracking-wider text-white/30 bg-[#0a0a0a]">
                            <th className="px-6 py-3 font-medium">Período</th>
                            <th className="px-6 py-3 font-medium text-right w-24">Vol. Alvo</th>
                            <th className="px-6 py-3 font-medium w-40">Preço (R$)</th>
                            <th className="px-6 py-3 font-medium min-w-[280px]">Margem por Canal (MC%)</th>
                            <th className="px-6 py-3 font-medium w-32">Realizado</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.02]">
                          {periods.map((period, wi) => {
                            const isCurrent = period.number === currentPeriodNumber
                            const isPast = period.number < currentPeriodNumber
                            const planVol = volumes[wi]
                            const price = product.weeklyPrices[wi]
                            const margins = calcMarketplaceMargins(price, product.cost, product.taxCredit)
                            const pPerf = perf?.periods.find(p => p.period === period.number)

                            return (
                              <tr key={period.number} className={`hover:bg-white/[0.01] transition-colors ${isCurrent ? 'bg-[#0070f3]/[0.02]' : ''}`}>
                                <td className="px-6 py-3">
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono text-[#ededed]">P{period.number}</span>
                                    {isCurrent && <span className="text-[9px] uppercase text-[#0070f3] font-bold">Atual</span>}
                                  </div>
                                </td>
                                <td className="px-6 py-3 text-right font-mono text-white/50">
                                  {planVol} un
                                </td>
                                <td className="px-6 py-2">
                                  <input 
                                    type="number"
                                    defaultValue={price}
                                    disabled={isPast}
                                    className={`w-full font-mono text-[#ededed] bg-transparent border border-white/10 rounded px-2 py-1.5 focus:outline-none focus:border-[#0070f3] focus:bg-[#0a0a0a] disabled:opacity-50 transition-colors`}
                                  />
                                </td>
                                <td className="px-6 py-2">
                                  {/* Pílulas de Margem Horizontal na Planilha */}
                                  <div className="flex items-center gap-1.5">
                                    {margins.map(m => (
                                      <div key={m.id} className="flex items-center gap-1.5 bg-white/[0.02] border border-white/[0.04] px-2 py-1 rounded text-[10px]">
                                        <span className="text-white/30">{m.name}</span>
                                        <span className={`font-mono ${m.marginPct >= 20 ? 'text-[#4ade80]' : m.marginPct > 0 ? 'text-[#f5a623]' : 'text-[#f43f5e]'}`}>
                                          {m.marginPct.toFixed(1)}%
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </td>
                                <td className="px-6 py-3">
                                   <div className="flex items-center gap-2">
                                      <span className="font-mono text-[#ededed]">{pPerf?.realVol || 0}</span>
                                      {pPerf && (
                                        <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: pPerf.status === 'success' ? '#4ade80' : pPerf.status === 'danger' ? '#f43f5e' : '#f5a623' }} />
                                      )}
                                   </div>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════
   MAIN CONTAINER
   ═══════════════════════════════════════════════════════ */

export default function SandboxGoalsVisuals() {
  const [activeTab, setActiveTab] = useState(1)

  return (
    <div className="bg-[#000000] min-h-screen">
      <SandboxTabs active={activeTab} onChange={setActiveTab} />
      {activeTab === 1 && <Proposal1 />}
      {activeTab === 2 && <Proposal2 />}
      {activeTab === 3 && <Proposal3 />}
      {activeTab === 4 && <Proposal4 />}
      {activeTab === 5 && <Proposal5 />}
    </div>
  )
}
