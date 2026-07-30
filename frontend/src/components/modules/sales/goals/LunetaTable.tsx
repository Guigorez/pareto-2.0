'use client'

import React, { useState, useRef, useEffect } from "react"
import { Trash2, ChevronDown, ChevronUp, Pencil, Tag, X, Plus, Filter, ArrowUp, ArrowDown, Search, Check } from "lucide-react"
import { GoalMarginSimulator } from "./GoalMarginSimulator"
import { useFinancialConfigs, useMarketplaceConfigs } from "@/hooks/use-app-config"
import { resolveMarketplaceCommission, estimateMarketplaceTargetPrice, type MarketplaceConfig } from "@/lib/marketplace-rules"
import { marketplaces, type GlobalConfigsShape, calcMarketplacePrices } from "./goal-utils"
import { ParetoDelete } from "@/components/ui/pareto-delete"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"

export interface LunetaProduct {
    materialId: string
    name: string
    sku: string
    stock: number
    cost: number
    taxCredit: number
    targetVolume: number
    weeklyTargetMargins: number[]
    weeklySpendMargins: number[]
    weeklyTargetPrices: number[]
    tags: string[]
    salesPeriod?: number
    leadTime?: number
    coverageDays?: number
    isSuggestedSpendMargin?: boolean[]
    channels?: Array<{
        name: string
        config: {
            tax_percent: number
            commission_percent: number
            freight_percent: number
            logistics_percent: number
            ads_percent: number
        }
    }>
}

export interface LunetaPeriod {
    number: number
    label: string
    start: string
    end: string
}

export interface ProductPerformance {
    product_code: string
    product_name: string
    target_volume: number
    periods: {
        period: number
        plan_vol: number
        plan_price: number
        real_vol: number
        real_price: number | null
        margin_brl: number | null
        margin_percent: number | null
        status: 'success' | 'warning' | 'danger' | null
        prev_perf?: {
            real_vol: number
            real_price: number
        } | null
    }[]
}

interface LunetaTableProps {
    products: LunetaProduct[]
    periods: LunetaPeriod[]
    currentPeriodNumber: number
    onVolumeChange: (productIndex: number, value: number) => void
    onMarginChange: (productIndex: number, periodIndex: number, value: number) => void
    onSpendMarginChange: (productIndex: number, periodIndex: number, value: number) => void
    onTargetPriceChange: (productIndex: number, periodIndex: number, value: number) => void
    onRemoveProduct: (productIndex: number) => void
    performanceData?: { products: ProductPerformance[] } | null
    calculationMode: 'margin' | 'price'
    onCalculationModeChange: (mode: 'margin' | 'price') => void
    onTagUpdate?: (sku: string, tags: string[]) => void
    marketplaces?: Record<string, MarketplaceConfig>
}

export const STRATEGY_TAGS: Record<string, { color: string, icon: string }> = {
  'Escalar':  { color: 'bg-[#67b645]', icon: '🚀' },
  'Testar':   { color: 'bg-[#769dfc]', icon: '🧪' },
  'Normal':   { color: 'bg-[#515151]', icon: '⚖️' },
  'Segurar':  { color: 'bg-[#f9c336]', icon: '🛡️' },
  'Liquidar': { color: 'bg-[#f06e6e]', icon: '🔥' },
};

export const SUGGESTION_MATRIX: Record<string, Record<string, number>> = {
  'Escalar':  { surplus: 12, ok: 8, tight: 5 },
  'Testar':   { surplus: 8, ok: 5, tight: 3 },
  'Normal':   { surplus: 5, ok: 3, tight: 1 },
  'Segurar':  { surplus: 2, ok: 1, tight: 0 },
  'Liquidar': { surplus: 15, ok: 12, tight: 10 },
};

export function suggestSpendMargin(strategy: string, coverageDays: number, leadTime: number): number {
  const ratio = coverageDays / (leadTime || 60);
  const stockStatus = ratio > 1.5 ? 'surplus' : ratio < 0.5 ? 'tight' : 'ok';
  return SUGGESTION_MATRIX[strategy]?.[stockStatus] ?? SUGGESTION_MATRIX['Normal'][stockStatus];
}

export function getProductStrategy(tags: string[]): string {
  const strategyNames = Object.keys(STRATEGY_TAGS);
  // getTagName is defined below, but we can safely call it since it's hoisted or we can just redefine it inline. Wait, getTagName is const. Let's move getTagName above.
  const found = tags.find(t => {
      const name = t.includes('|') ? t.split('|')[0] : t;
      return strategyNames.includes(name);
  });
  return found ? (found.includes('|') ? found.split('|')[0] : found) : 'Normal';
}

const fmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

function distributeVolume(total: number, count: number): number[] {
    if (count <= 0) return []
    const base = Math.floor(total / count)
    const remainder = total % count
    return Array.from({ length: count }, (_, i) =>
        i === count - 1 ? base + remainder : base
    )
}



export function calcMarketplaceMargins(
    price: number,
    cost: number,
    taxCredit: number = 0,
    globalConfigs: GlobalConfigsShape,
    marketplaceConfigs: Record<string, MarketplaceConfig>
) {
    if (price <= 0) return marketplaces.map(mp => ({ ...mp, marginPct: 0 }))
    
    const KEY_MAP: Record<string, string> = {
        'AMZN': 'AMAZON',
        'MELI': 'ML',
        'SHOP': 'SHOPEE',
        'MGL': 'MAGALU',
    }

    return marketplaces.map(mp => {
        const configKey = KEY_MAP[mp.name] || mp.name
        const mkpConfig = marketplaceConfigs[configKey] || {}
        const resolvedComm = resolveMarketplaceCommission(price, mkpConfig, mp.commission || globalConfigs.commission_percent)
        
        const tax = price * ((globalConfigs.tax_percent || 0) / 100)
        const freightRate = mkpConfig.freight ?? globalConfigs.freight_percent ?? 0
        const freight = price * (freightRate / 100)
        const ads = price * ((globalConfigs.ads_percent || 0) / 100)
        const logistics = (globalConfigs.logistics_fixed_per_order || 0) + (globalConfigs.logistics_fixed_per_item || 0)
        const profit = price - cost - tax - resolvedComm.totalFeeAmount - freight - logistics - ads + taxCredit
        return { ...mp, marginPct: (profit / price) * 100 }
    })
}



interface ProductCompactRowProps {
    product: LunetaProduct
    productIndex: number
    isExpanded: boolean
    onExpand: () => void
    onRemove: (productIndex: number) => void
    onVolumeChange: (productIndex: number, value: number) => void
    totalRealVol: number
    onTagUpdate?: (sku: string, tags: string[]) => void
    onTagClick?: (tag: string) => void
    allTags: string[]
}

export const getTagName = (tag: string) => tag.includes('|') ? tag.split('|')[0] : tag;

function ProductTagEditor({ 
    tags, 
    sku, 
    onTagUpdate,
    onTagClick,
    allTags
}: { 
    tags: string[], 
    sku: string, 
    onTagUpdate?: (sku: string, tags: string[]) => void,
    onTagClick?: (tag: string) => void,
    allTags: string[]
}) {
    const [open, setOpen] = useState(false)
    const ref = useRef<HTMLDivElement>(null)

    useEffect(() => {
        if (!open) return
        const handler = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
        }
        document.addEventListener('mousedown', handler)
        return () => document.removeEventListener('mousedown', handler)
    }, [open])

    const handleAdd = (val: string) => {
        if (val && !tags.includes(val)) {
            onTagUpdate?.(sku, [...tags, val])
        }
        setOpen(false)
    }

    const handleRemove = (tagToRemove: string) => {
        onTagUpdate?.(sku, tags.filter(t => t !== tagToRemove))
    }
    
    const availableTags = allTags.filter(t => !tags.includes(t))

    const getTagColor = (tag: string) => {
        if (tag.includes('|')) {
            const parts = tag.split('|');
            return `${parts[1]} text-[#000000]`;
        }
        const colors = [
            'bg-[#769dfc] text-[#000000]', // Blue
            'bg-[#67b645] text-[#000000]', // Green
            'bg-[#f9c336] text-[#000000]', // Yellow
            'bg-[#f06e6e] text-[#000000]', // Red
            'bg-[#b176fc] text-[#000000]', // Purple
        ];
        let hash = 0;
        for (let i = 0; i < getTagName(tag).length; i++) hash = getTagName(tag).charCodeAt(i) + ((hash << 5) - hash);
        return colors[Math.abs(hash) % colors.length];
    }

    return (
        <div className="flex flex-wrap gap-1 items-center px-1.5 py-1 rounded-full border border-slate-200 dark:border-white/10" onClick={(e) => e.stopPropagation()}>
            {tags.map(tag => (
                <span 
                    key={tag} 
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-all cursor-pointer group ${getTagColor(tag)}`}
                    onClick={() => onTagClick?.(tag)}
                >
                    {getTagName(tag)}
                    <button 
                        onClick={(e) => { e.stopPropagation(); handleRemove(tag); }}
                        className="w-0 opacity-0 group-hover:w-2.5 group-hover:ml-1 group-hover:opacity-100 transition-all duration-200 overflow-hidden flex items-center justify-center text-black/50 hover:text-black shrink-0"
                    >
                        <X className="w-2.5 h-2.5 shrink-0" />
                    </button>
                </span>
            ))}
            
            <div className="relative" ref={ref}>
                <button 
                    onClick={(e) => { e.stopPropagation(); setOpen(!open); }}
                    className="inline-flex items-center justify-center px-2 py-0.5 rounded-full bg-slate-200 dark:bg-[#2a2a2a] text-slate-600 dark:text-white/80 hover:bg-slate-300 dark:hover:bg-[#3a3a3a] transition-colors text-[11px] font-medium min-w-[24px]"
                >
                    <Plus className="w-3 h-3" />
                </button>
                
                {open && (
                    <div className="absolute z-50 left-0 top-full mt-2 w-48 bg-white dark:bg-[#1a1a1a] border border-slate-200 dark:border-white/10 rounded-xl shadow-xl overflow-hidden py-1">
                        {availableTags.length === 0 ? (
                            <div className="px-3 py-2 text-[11px] text-slate-500 text-center">Nenhuma tag disponível</div>
                        ) : (
                            <div className="max-h-48 overflow-y-auto">
                                {availableTags.map(t => (
                                    <button
                                        key={t}
                                        onClick={(e) => { e.stopPropagation(); handleAdd(t); }}
                                        className="w-full flex items-center gap-2 px-3 py-1.5 text-[11px] text-slate-700 dark:text-white/80 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                                    >
                                        <div className={`w-2 h-2 rounded-full ${getTagColor(t).split(' ')[0]}`} />
                                        {getTagName(t)}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    )
}

function ProductCompactRow({ product, productIndex, isExpanded, onExpand, onRemove, onVolumeChange, totalRealVol, onTagUpdate, onTagClick, allTags }: ProductCompactRowProps) {
    const [deleteOpen, setDeleteOpen] = useState(false)
    
    return (
        <div 
            className={`flex flex-col md:flex-row md:items-center justify-between p-4 md:p-5 cursor-pointer hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors group/row ${isExpanded ? 'bg-slate-50 dark:bg-white/[0.02]' : ''}`}
            onClick={onExpand}
        >
            <div className="flex items-center gap-4 md:gap-6 flex-1 mb-4 md:mb-0">
                <div className="w-7 h-7 rounded bg-white dark:bg-[#050505] border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-400 dark:text-white/50 shrink-0 shadow-sm">
                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </div>
                <div className="min-w-0 pr-4">
                    <div className="flex items-center gap-2 mb-1">
                        <h3 className="font-semibold text-slate-900 dark:text-[#ededed] text-[15px] md:text-base truncate group-hover/row:text-blue-700 dark:group-hover/row:text-white transition-colors">{product.name}</h3>
                        {(() => {
                            const strategy = getProductStrategy(product.tags || []);
                            const stratInfo = STRATEGY_TAGS[strategy];
                            if (strategy !== 'Normal' && stratInfo) {
                                return (
                                    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${stratInfo.color} text-white shadow-sm`} title={`Estratégia: ${strategy}`}>
                                        <span>{stratInfo.icon}</span>
                                        <span>{strategy}</span>
                                    </span>
                                )
                            }
                            return null;
                        })()}
                    </div>
                    <div className="flex items-center gap-2">
                        <div className="text-[10px] font-mono text-slate-400 dark:text-white/30 uppercase tracking-widest truncate">{product.sku}</div>
                        <ProductTagEditor tags={product.tags || []} sku={product.sku} onTagUpdate={onTagUpdate} onTagClick={onTagClick} allTags={allTags} />
                    </div>
                </div>
            </div>

            <div className="flex items-center justify-between md:justify-end gap-6 md:gap-8 shrink-0 ml-[44px] md:ml-0">
                <div className="w-20 text-left flex flex-col justify-center">
                    <div className="font-mono text-xs md:text-sm text-slate-900 dark:text-[#ededed] font-medium">{product.stock} un</div>
                    {product.coverageDays !== undefined && (
                        <div className={`text-[10px] font-bold mt-0.5 ${
                            product.coverageDays < (product.leadTime || 45) * 0.5 ? 'text-red-500' :
                            product.coverageDays > (product.leadTime || 45) * 1.5 ? 'text-emerald-500 dark:text-emerald-400' :
                            'text-amber-500'
                        }`} title={`Vendas 30d: ${Math.round(product.salesPeriod || 0)} | Cobertura: ${Math.round(product.coverageDays)} dias`}>
                            {product.coverageDays > 998 ? '+999d' : `${Math.round(product.coverageDays)}d`} 📦
                        </div>
                    )}
                </div>
                <div className="w-24 text-left">
                    <input 
                        type="number" 
                        step="any"
                        value={product.targetVolume === 0 ? 0 : (product.targetVolume || '')}
                        onChange={(e) => onVolumeChange(productIndex, e.target.value === '' ? 0 : Number(e.target.value))}
                        onClick={(e) => e.stopPropagation()}
                        className="w-20 text-left font-mono text-base md:text-lg bg-transparent border-b border-slate-200 dark:border-white/20 text-slate-900 dark:text-[#ededed] font-bold focus:outline-none focus:border-blue-500 dark:focus:border-white/60 transition-colors hover:border-slate-300 dark:hover:border-white/40"
                    />
                </div>
                <div className="w-24 md:w-32 text-left">
                    <div className="text-[9px] font-bold uppercase text-slate-400 dark:text-white/40 mb-1">
                        <span className={totalRealVol > product.targetVolume ? "text-red-500 dark:text-red-400" : "text-slate-900 dark:text-[#ededed]"}>{totalRealVol}/{product.targetVolume}</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 dark:bg-white/10 rounded-full overflow-hidden">
                        <div className={`h-full transition-all duration-500 ${totalRealVol > product.targetVolume ? 'bg-red-500 dark:bg-red-500' : 'bg-blue-500 dark:bg-[#0070f3]'}`} style={{ width: `${Math.min((totalRealVol / Math.max(product.targetVolume, 1)) * 100, 100)}%`}} />
                    </div>
                </div>
                
                <div className="w-8 shrink-0 flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
                    <ParetoDelete
                        severity="medium"
                        open={deleteOpen}
                        onOpenChange={setDeleteOpen}
                        onConfirm={() => onRemove(productIndex)}
                        itemName="este produto da meta"
                        title="Remover Produto?"
                        trigger={
                            <button 
                                className="p-1.5 md:p-2 rounded text-slate-300 hover:text-red-500 hover:bg-red-50 dark:text-white/10 dark:hover:text-[#f43f5e] dark:hover:bg-[#f43f5e]/10 transition-colors md:opacity-0 md:group-hover/row:opacity-100"
                                title="Excluir Produto"
                            >
                                <Trash2 className="w-4 h-4" />
                            </button>
                        }
                    />
                </div>
            </div>
        </div>
    )
}

export function CreateTagDialog({ products, onTagUpdate, trigger }: { products: LunetaProduct[], onTagUpdate?: (sku: string, tags: string[]) => void, trigger?: React.ReactNode }) {
    const [open, setOpen] = useState(false)
    const [tagName, setTagName] = useState("")
    const [selectedSkus, setSelectedSkus] = useState<string[]>([])
    const [search, setSearch] = useState("")
    const [selectedColor, setSelectedColor] = useState<string>("")
    
    const TAG_COLORS = [
        { bg: 'bg-[#769dfc]', name: 'Azul' },
        { bg: 'bg-[#67b645]', name: 'Verde' },
        { bg: 'bg-[#f9c336]', name: 'Amarelo' },
        { bg: 'bg-[#f06e6e]', name: 'Vermelho' },
        { bg: 'bg-[#b176fc]', name: 'Roxo' },
        { bg: 'bg-[#515151]', name: 'Cinza' },
    ]

    const handleSave = () => {
        const name = tagName.trim()
        if (!name || selectedSkus.length === 0) return
        
        const finalTag = selectedColor ? `${name}|${selectedColor}` : name;
        
        selectedSkus.forEach(sku => {
            const product = products.find(p => p.sku === sku)
            if (product) {
                const newTags = Array.from(new Set([...(product.tags || []), finalTag]))
                onTagUpdate?.(sku, newTags)
            }
        })
        
        setOpen(false)
        setTagName("")
        setSelectedColor("")
        setSelectedSkus([])
        setSearch("")
    }

    const toggleSku = (sku: string) => {
        setSelectedSkus(prev => prev.includes(sku) ? prev.filter(s => s !== sku) : [...prev, sku])
    }

    const filteredProducts = products.filter(p => p.name.toLowerCase().includes(search.toLowerCase()) || p.sku.toLowerCase().includes(search.toLowerCase()))

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                {trigger || (
                    <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 text-xs font-bold hover:bg-blue-100 dark:hover:bg-blue-900/40 transition-colors">
                        <Plus className="w-3.5 h-3.5" />
                        Nova Tag
                    </button>
                )}
            </DialogTrigger>
            <DialogContent className="max-w-md bg-white dark:bg-[#0a0a0a] border border-slate-200 dark:border-white/10 shadow-2xl p-0 overflow-hidden rounded-2xl">
                <DialogHeader className="p-5 border-b border-slate-100 dark:border-white/[0.04]">
                    <DialogTitle className="text-lg font-bold text-slate-900 dark:text-white">Criar Nova Tag</DialogTitle>
                </DialogHeader>
                
                <div className="p-5 space-y-4">
                    <div>
                        <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">Nome da Tag</label>
                        <input
                            type="text"
                            value={tagName}
                            onChange={e => setTagName(e.target.value)}
                            placeholder="Ex: Oferta Relâmpago"
                            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                        />
                    </div>
                    
                    <div>
                        <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">Cor da Tag (Opcional)</label>
                        <div className="flex gap-2">
                            {TAG_COLORS.map(c => (
                                <button
                                    key={c.bg}
                                    type="button"
                                    onClick={() => setSelectedColor(c.bg === selectedColor ? "" : c.bg)}
                                    className={`w-6 h-6 rounded-full ${c.bg} border-2 ${selectedColor === c.bg ? 'border-slate-900 dark:border-white' : 'border-transparent'}`}
                                    title={c.name}
                                />
                            ))}
                        </div>
                    </div>
                    
                    <div>
                        <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">Selecione os Produtos</label>
                        <div className="relative mb-2">
                            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                placeholder="Buscar produto..."
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111] text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                            />
                        </div>
                        <div className="h-48 overflow-y-auto border border-slate-200 dark:border-white/10 rounded-xl bg-slate-50 dark:bg-[#111] p-1">
                            {filteredProducts.map(p => (
                                <button
                                    key={p.sku}
                                    onClick={() => toggleSku(p.sku)}
                                    className={`w-full flex items-center justify-between p-2 rounded-lg text-left transition-colors ${
                                        selectedSkus.includes(p.sku) ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400' : 'hover:bg-white dark:hover:bg-white/5 text-slate-700 dark:text-white/70'
                                    }`}
                                >
                                    <div className="truncate pr-2">
                                        <div className="text-xs font-medium truncate">{p.name}</div>
                                        <div className="text-[10px] opacity-70 font-mono mt-0.5">{p.sku}</div>
                                    </div>
                                    <div className={`w-4 h-4 shrink-0 rounded flex items-center justify-center border ${
                                        selectedSkus.includes(p.sku) ? 'bg-blue-500 border-blue-500' : 'border-slate-300 dark:border-white/20'
                                    }`}>
                                        {selectedSkus.includes(p.sku) && <Check className="w-3 h-3 text-white" />}
                                    </div>
                                </button>
                            ))}
                        </div>
                        <div className="text-xs text-slate-500 mt-2 text-right">
                            {selectedSkus.length} produtos selecionados
                        </div>
                    </div>
                </div>
                
                <div className="p-4 bg-slate-50 dark:bg-[#111] border-t border-slate-100 dark:border-white/[0.04] flex justify-end gap-2">
                    <button onClick={() => setOpen(false)} className="px-4 py-2 text-sm font-bold text-slate-500 hover:text-slate-700 dark:text-white/50 dark:hover:text-white transition-colors">
                        Cancelar
                    </button>
                    <button 
                        onClick={handleSave} 
                        disabled={!tagName.trim() || selectedSkus.length === 0}
                        className="px-4 py-2 text-sm font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        Criar e Atribuir Tag
                    </button>
                </div>
            </DialogContent>
        </Dialog>
    )
}

export function LunetaTable({
    products, periods, currentPeriodNumber,
    onVolumeChange, onMarginChange, onSpendMarginChange, onTargetPriceChange, onRemoveProduct,
    performanceData, calculationMode, onCalculationModeChange, onTagUpdate, marketplaces
}: LunetaTableProps) {
    const [expandedRows, setExpandedRows] = useState<string[]>([])
    const [simulatingPeriod, setSimulatingPeriod] = useState<{
        productIndex: number;
        periodIndex: number;
        marketplaceId?: string;
        productName: string;
        sku: string;
        weekNumber: number;
        volumeGoal: number;
        currentMargin: number;
        cost: number;
        taxCredit: number;
    } | null>(null)
    const configs = useFinancialConfigs()
    const { marketplaceConfigs } = useMarketplaceConfigs()

    const [filters, setFilters] = useState<{ tags: string[], search: string }>({ tags: [], search: "" })
    const [sort, setSort] = useState<{ column: 'product' | 'volume' | 'stock' | 'progress' | null, direction: 'asc' | 'desc' }>({ column: null, direction: 'asc' })
    const [openHeaderMenu, setOpenHeaderMenu] = useState<string | null>(null)
    const headerMenuRef = useRef<HTMLDivElement>(null)

    // Close header menu when clicking outside
    React.useEffect(() => {
        if (!openHeaderMenu) return
        const handler = (e: MouseEvent) => {
            if (headerMenuRef.current && !headerMenuRef.current.contains(e.target as Node)) {
                setOpenHeaderMenu(null)
            }
        }
        document.addEventListener('mousedown', handler)
        return () => document.removeEventListener('mousedown', handler)
    }, [openHeaderMenu])

    const toggleRow = (id: string) => {
        setExpandedRows(prev =>
            prev.includes(id) ? prev.filter(r => r !== id) : [...prev, id]
        )
    }

    const toggleTagFilter = (tag: string) => {
        setFilters(prev => ({
            ...prev,
            tags: prev.tags.includes(tag) ? prev.tags.filter(t => t !== tag) : [...prev.tags, tag]
        }))
    }

    const handleSort = (column: 'product' | 'volume' | 'stock' | 'progress') => {
        if (sort.column === column) {
            setSort({ column, direction: sort.direction === 'asc' ? 'desc' : 'asc' })
        } else {
            setSort({ column, direction: 'asc' })
        }
    }

    const processedProducts = React.useMemo(() => {
        let result = [...products]

        // Filters
        if (filters.tags.length > 0) {
            result = result.filter(p => p.tags && filters.tags.some(t => p.tags.includes(t)))
        }
        if (filters.search) {
            const lowerSearch = filters.search.toLowerCase()
            result = result.filter(p => p.name.toLowerCase().includes(lowerSearch) || p.sku.toLowerCase().includes(lowerSearch))
        }

        // Sort
        if (sort.column) {
            result.sort((a, b) => {
                let aVal: any = 0
                let bVal: any = 0
                if (sort.column === 'product') {
                    aVal = a.name
                    bVal = b.name
                } else if (sort.column === 'volume') {
                    aVal = a.targetVolume
                    bVal = b.targetVolume
                } else if (sort.column === 'stock') {
                    aVal = a.stock
                    bVal = b.stock
                } else if (sort.column === 'progress') {
                    const aPerf = performanceData?.products?.find(p => p.product_code?.trim() === a.sku?.trim())
                    const bPerf = performanceData?.products?.find(p => p.product_code?.trim() === b.sku?.trim())
                    const aVol = aPerf?.periods?.reduce((sum, p) => sum + (p.real_vol || 0), 0) || 0
                    const bVol = bPerf?.periods?.reduce((sum, p) => sum + (p.real_vol || 0), 0) || 0
                    aVal = a.targetVolume > 0 ? (aVol / a.targetVolume) * 100 : 0
                    bVal = b.targetVolume > 0 ? (bVol / b.targetVolume) * 100 : 0
                }

                if (aVal < bVal) return sort.direction === 'asc' ? -1 : 1
                if (aVal > bVal) return sort.direction === 'asc' ? 1 : -1
                return 0
            })
        }

        return result
    }, [products, filters, sort])

    const allTags = React.useMemo(() => {
        const tags = new Set<string>()
        products.forEach(p => p.tags?.forEach(t => tags.add(t)))
        return Array.from(tags).sort()
    }, [products])

    const hasActiveFilters = filters.tags.length > 0 || filters.search.length > 0

    if (products.length === 0) return null

    const renderColumnHeaderMenu = (
        columnKey: 'product' | 'volume' | 'stock',
        label: string,
        options?: { showSearch?: boolean, className?: string }
    ) => {
        const isOpen = openHeaderMenu === columnKey
        const isActive = sort.column === columnKey
        const showSearch = options?.showSearch ?? false

        return (
            <div className={`relative ${options?.className || ''}`} ref={isOpen ? headerMenuRef : undefined}>
                <button
                    onClick={() => setOpenHeaderMenu(isOpen ? null : columnKey)}
                    className={`text-xs font-bold uppercase flex items-center gap-1 transition-colors ${
                        isActive 
                            ? 'text-blue-600 dark:text-blue-400' 
                            : 'text-slate-500 hover:text-slate-800 dark:text-white/50 dark:hover:text-white'
                    }`}
                >
                    {label}
                    {isActive && (sort.direction === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />)}
                    {!isActive && <ChevronDown className="w-3 h-3" />}
                </button>

                {isOpen && (
                    <div className="absolute z-50 top-full mt-2 left-0 bg-white dark:bg-[#1a1a1a] border border-slate-200 dark:border-white/10 rounded-xl shadow-xl w-56 overflow-hidden animate-in fade-in slide-in-from-top-1 duration-200">
                        {/* Sort options */}
                        <div className="p-1.5">
                            <button
                                onClick={() => { setSort({ column: columnKey, direction: 'asc' }); setOpenHeaderMenu(null) }}
                                className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center gap-2.5 transition-colors ${
                                    sort.column === columnKey && sort.direction === 'asc'
                                        ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400'
                                        : 'text-slate-700 dark:text-white/70 hover:bg-slate-50 dark:hover:bg-white/5'
                                }`}
                            >
                                <ArrowUp className="w-3.5 h-3.5" />
                                Ordenar A → Z
                            </button>
                            <button
                                onClick={() => { setSort({ column: columnKey, direction: 'desc' }); setOpenHeaderMenu(null) }}
                                className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center gap-2.5 transition-colors ${
                                    sort.column === columnKey && sort.direction === 'desc'
                                        ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400'
                                        : 'text-slate-700 dark:text-white/70 hover:bg-slate-50 dark:hover:bg-white/5'
                                }`}
                            >
                                <ArrowDown className="w-3.5 h-3.5" />
                                Ordenar Z → A
                            </button>
                            {sort.column === columnKey && (
                                <button
                                    onClick={() => { setSort({ column: null, direction: 'asc' }); setOpenHeaderMenu(null) }}
                                    className="w-full text-left px-3 py-2 rounded-lg text-xs flex items-center gap-2.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 transition-colors"
                                >
                                    <X className="w-3.5 h-3.5" />
                                    Remover ordenação
                                </button>
                            )}
                        </div>

                        {/* Search (only for Produto column) */}
                        {showSearch && (
                            <>
                                <div className="h-px bg-slate-100 dark:bg-white/[0.06]" />
                                <div className="p-2.5">
                                    <div className="relative">
                                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                        <input
                                            type="text"
                                            placeholder="Buscar por nome ou SKU..."
                                            value={filters.search}
                                            onChange={(e) => setFilters(prev => ({ ...prev, search: e.target.value }))}
                                            autoFocus
                                            className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 dark:border-white/10 rounded-lg bg-slate-50 dark:bg-black text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 transition-all"
                                        />
                                    </div>
                                    {filters.search && (
                                        <button
                                            onClick={() => setFilters(prev => ({ ...prev, search: '' }))}
                                            className="mt-1.5 w-full text-left px-3 py-1.5 rounded-lg text-[11px] flex items-center gap-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 transition-colors"
                                        >
                                            <X className="w-3 h-3" />
                                            Limpar busca
                                        </button>
                                    )}
                                </div>
                            </>
                        )}
                    </div>
                )}
            </div>
        )
    }

    return (
        <div className="space-y-4">
        <div className="border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0a0a0a] rounded-2xl overflow-hidden shadow-sm">
            {/* Master Header */}
            <div className="flex items-center justify-between p-4 md:p-5 bg-slate-50 dark:bg-[#111] border-b border-slate-200 dark:border-white/[0.08]">
                <div className="flex items-center gap-4 md:gap-6 flex-1">
                    <div className="w-7 shrink-0" /> {/* spacer to match chevron in rows */}
                    {renderColumnHeaderMenu('product', 'Produto', { showSearch: true })}
                    {/* Tag Filters */}
                    {allTags.length > 0 && (
                        <div className="flex items-center gap-2 ml-2">
                            <Filter className="w-3.5 h-3.5 text-slate-400" />
                            <div className="flex flex-wrap gap-1">
                                {allTags.map(tag => (
                                    <button
                                        key={tag}
                                        onClick={() => toggleTagFilter(tag)}
                                        className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                                            filters.tags.includes(tag) 
                                                ? 'bg-[#262626] dark:bg-white text-white dark:text-[#000000]' 
                                                : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-white/60 hover:bg-slate-200 dark:hover:bg-white/10'
                                        }`}
                                    >
                                        {getTagName(tag)}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Active filters indicator */}
                    {hasActiveFilters && (
                        <button
                            onClick={() => setFilters({ tags: [], search: '' })}
                            className="text-[10px] text-red-500 hover:text-red-700 dark:hover:text-red-400 flex items-center gap-1 transition-colors ml-2"
                        >
                            <X className="w-3 h-3" />
                            Limpar filtros
                        </button>
                    )}
                </div>
                
                <div className="flex items-center justify-between md:justify-end gap-6 md:gap-8 shrink-0 ml-[44px] md:ml-0">
                    <button 
                        onClick={() => handleSort('stock')}
                        className="text-xs font-bold uppercase text-slate-500 hover:text-slate-800 dark:text-white/50 dark:hover:text-white flex items-center justify-start gap-1 transition-colors w-16 text-left"
                    >
                        Estoque
                        {sort.column === 'stock' && (sort.direction === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />)}
                    </button>
                    <button 
                        onClick={() => handleSort('volume')}
                        className="text-xs font-bold uppercase text-slate-500 hover:text-slate-800 dark:text-white/50 dark:hover:text-white flex items-center justify-start gap-1 transition-colors w-24 text-left"
                    >
                        Meta
                        {sort.column === 'volume' && (sort.direction === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />)}
                    </button>
                    <button 
                        onClick={() => handleSort('progress')}
                        className="w-24 md:w-32 text-xs font-bold uppercase text-slate-500 hover:text-slate-800 dark:text-white/50 dark:hover:text-white flex items-center justify-start gap-1 transition-colors text-left"
                    >
                        Progresso
                        {sort.column === 'progress' && (sort.direction === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />)}
                    </button>
                    <div className="w-8 shrink-0" /> {/* spacer for row trash icon */}
                </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-white/[0.04]">
                {processedProducts.map((product, pi) => {
                    const isExpanded = expandedRows.includes(product.sku)
                    const volumes = distributeVolume(product.targetVolume, periods.length)
                    const perf = performanceData?.products?.find(p => p.product_code?.trim() === product.sku?.trim())
                    const totalRealVol = perf?.periods.reduce((sum, p) => sum + (p.real_vol || 0), 0) || 0

                    return (
                        <div key={product.materialId + pi} className="transition-colors group/row">
                            <ProductCompactRow 
                                product={product} 
                                productIndex={pi}
                                isExpanded={isExpanded} 
                                onExpand={() => toggleRow(product.sku)}
                                onRemove={onRemoveProduct}
                                onVolumeChange={onVolumeChange}
                                totalRealVol={totalRealVol}
                                onTagUpdate={onTagUpdate}
                                onTagClick={toggleTagFilter}
                                allTags={allTags}
                            />
                            
                            {isExpanded && (
                                <div className="bg-slate-50/50 dark:bg-[#050505] border-t border-slate-100 dark:border-white/[0.04] animate-in slide-in-from-top-2 duration-300">
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-sm whitespace-nowrap">
                                            <thead>
                                                <tr className="border-b border-slate-200 dark:border-white/10 text-[10px] uppercase tracking-wider text-slate-500 dark:text-white/40 bg-slate-100/50 dark:bg-white/[0.02]">
                                                    <th className="px-6 py-3 font-bold">Período</th>
                                                    <th className="px-2 py-3 font-bold w-16 text-center">Vendas</th>
                                                    <th className="px-2 py-3 font-bold w-16 text-center">Meta</th>
                                                    {calculationMode === 'margin' ? (
                                                        <>
                                                            <th className="px-6 py-3 font-bold w-32 text-center">Margem Alvo</th>
                                                            <th className="px-6 py-3 font-bold w-32 text-center">Margem p/ Gastar</th>
                                                            <th className="px-6 py-3 font-bold">Preço por Marketplace (R$)</th>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <th className="px-6 py-3 font-bold w-32 text-center">Preço Venda</th>
                                                            <th className="px-6 py-3 font-bold w-32 text-center">Margem p/ Gastar</th>
                                                            <th className="px-6 py-3 font-bold">Margem Resultante (%)</th>
                                                        </>
                                                    )}
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.04]">
                                                {periods.map((period, wi) => {
                                                    const isCurrent = period.number === currentPeriodNumber
                                                    const planVol = volumes[wi]
                                                    const targetMargin = product.weeklyTargetMargins?.[wi] || 0
                                                    const targetSpendMargin = product.weeklySpendMargins?.[wi] || 0
                                                    const targetPrice = product.weeklyTargetPrices?.[wi] || 0
                                                    
                                                    const finalMinMargin = targetMargin - targetSpendMargin
                                                    
                                                    const calculatedPrices = calculationMode === 'margin' 
                                                        ? calcMarketplacePrices(targetMargin, product.cost, product.taxCredit, configs, marketplaceConfigs)
                                                        : []
                                                        
                                                    const calculatedMinPrices = calculationMode === 'margin' && targetSpendMargin > 0
                                                        ? calcMarketplacePrices(finalMinMargin, product.cost, product.taxCredit, configs, marketplaceConfigs)
                                                        : []
                                                        
                                                    const calculatedMargins = calculationMode === 'price'
                                                        ? calcMarketplaceMargins(targetPrice, product.cost, product.taxCredit, configs, marketplaceConfigs)
                                                        : []

                                                    const pPerf = perf?.periods.find(p => p.period === period.number)

                                                    return (
                                                        <tr key={period.number} className={`hover:bg-slate-100/50 dark:hover:bg-white/[0.02] transition-colors ${isCurrent ? 'bg-blue-50/30 dark:bg-[#0070f3]/10' : ''}`}>
                                                            <td className="px-6 py-3">
                                                                <div className="flex items-center gap-2">
                                                                    <span className="font-medium text-sm text-slate-700 dark:text-white/50">{period.label.split(' - ')[0]} (P{period.number})</span>
                                                                    {isCurrent && <span className="text-[9px] uppercase text-blue-700 dark:text-[#3291ff] font-bold dark:bg-transparent">Atual</span>}
                                                                </div>
                                                            </td>
                                                            <td className="px-2 py-3 text-center">
                                                                <div className="flex items-center justify-center gap-1.5">
                                                                    <span className="font-mono font-bold text-slate-900 dark:text-[#ededed]">{pPerf?.real_vol || 0}</span>
                                                                    {pPerf && (
                                                                        <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: pPerf.status === 'success' ? '#10b981' : pPerf.status === 'danger' ? '#ef4444' : '#f59e0b' }} />
                                                                    )}
                                                                </div>
                                                            </td>
                                                            <td className="px-2 py-3 text-center font-medium text-sm text-slate-500 dark:text-[#ededed]">
                                                                {planVol} un
                                                            </td>
                                                            
                                                            {calculationMode === 'margin' ? (
                                                                <td className="px-4 py-2">
                                                                    <div className="relative flex items-center max-w-[100px] mx-auto">
                                                                        <input 
                                                                            type="number"
                                                                            step="any"
                                                                            value={targetMargin === 0 ? 0 : (targetMargin || '')}
                                                                            onChange={(e) => onMarginChange(pi, wi, e.target.value === '' ? 0 : Number(e.target.value))}
                                                                            className={`w-full font-mono text-slate-900 dark:text-[#ededed] font-semibold bg-white dark:bg-transparent border border-slate-200 dark:border-white/20 hover:border-slate-300 dark:hover:border-white/40 rounded pr-6 pl-2 py-1.5 focus:outline-none focus:border-blue-500 dark:focus:border-white/50 focus:ring-1 focus:ring-blue-500 dark:focus:ring-white/50 disabled:opacity-50 disabled:bg-slate-50 dark:disabled:bg-white/[0.02] transition-colors text-right`}
                                                                        />
                                                                        <span className="absolute right-2 text-[11px] font-bold text-slate-400 dark:text-white/40 pointer-events-none">%</span>
                                                                    </div>
                                                                </td>
                                                            ) : (
                                                                <td className="px-4 py-2">
                                                                    <div className="relative flex items-center max-w-[110px] mx-auto">
                                                                        <span className="absolute left-2 text-[11px] font-bold text-slate-400 dark:text-white/40 pointer-events-none">R$</span>
                                                                        <input 
                                                                            type="number"
                                                                            step="any"
                                                                            value={targetPrice === 0 ? 0 : (targetPrice || '')}
                                                                            onChange={(e) => onTargetPriceChange(pi, wi, e.target.value === '' ? 0 : Number(e.target.value))}
                                                                            className={`w-full font-mono text-slate-900 dark:text-[#ededed] font-semibold bg-white dark:bg-transparent border border-slate-200 dark:border-white/20 hover:border-slate-300 dark:hover:border-white/40 rounded pl-7 pr-2 py-1.5 focus:outline-none focus:border-blue-500 dark:focus:border-white/50 focus:ring-1 focus:ring-blue-500 dark:focus:ring-white/50 disabled:opacity-50 disabled:bg-slate-50 dark:disabled:bg-white/[0.02] transition-colors text-right`}
                                                                        />
                                                                    </div>
                                                                </td>
                                                            )}
                                                            
                                                            <td className="px-4 py-2">
                                                                <div className="relative flex items-center max-w-[100px] mx-auto group">
                                                                    <input 
                                                                        type="number"
                                                                        step="any"
                                                                        value={targetSpendMargin === 0 && !product.isSuggestedSpendMargin?.[wi] ? '' : targetSpendMargin}
                                                                        placeholder={product.isSuggestedSpendMargin?.[wi] ? String(targetSpendMargin) : "0"}
                                                                        onChange={(e) => onSpendMarginChange(pi, wi, e.target.value === '' ? 0 : Number(e.target.value))}
                                                                        className={`w-full font-mono text-slate-900 dark:text-[#ededed] font-semibold bg-white dark:bg-transparent border border-slate-200 dark:border-white/20 hover:border-slate-300 dark:hover:border-white/40 rounded pr-6 pl-2 py-1.5 focus:outline-none focus:border-blue-500 dark:focus:border-white/50 focus:ring-1 focus:ring-blue-500 dark:focus:ring-white/50 disabled:opacity-50 disabled:bg-slate-50 dark:disabled:bg-white/[0.02] transition-colors text-right ${product.isSuggestedSpendMargin?.[wi] ? 'text-purple-600 dark:text-purple-400 border-purple-200 dark:border-purple-500/30 bg-purple-50/30 dark:bg-purple-500/5' : 'text-amber-600 dark:text-amber-500'}`}
                                                                        title={product.isSuggestedSpendMargin?.[wi] ? `Sugestão baseada em Estratégia (${getProductStrategy(product.tags || [])}) e Estoque` : ''}
                                                                    />
                                                                    <div className="absolute right-2 flex items-center pointer-events-none">
                                                                        {product.isSuggestedSpendMargin?.[wi] ? (
                                                                            <span className="text-[11px] font-bold text-purple-500/50" title="Sugestão Automática">✨</span>
                                                                        ) : (
                                                                            <span className="text-[11px] font-bold text-amber-500/50">%</span>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            </td>

                                                            <td className="px-6 py-2">
                                                                {calculationMode === 'margin' ? (
                                                                    <div className="flex items-start gap-1.5 flex-wrap">
                                                                        {calculatedPrices.map(m => {
                                                                            const minPrice = calculatedMinPrices.find(mp => mp.id === m.id)?.price || 0
                                                                            return (
                                                                                <button 
                                                                                    key={m.id} 
                                                                                    type="button"
                                                                                    onClick={() => setSimulatingPeriod({ productIndex: pi, periodIndex: wi, marketplaceId: m.id, productName: product.name, sku: product.sku, weekNumber: period.number, volumeGoal: planVol, currentMargin: targetMargin, cost: product.cost, taxCredit: product.taxCredit || 0 })}
                                                                                    className="flex flex-col bg-white dark:bg-white/[0.02] border border-slate-200 dark:border-white/[0.04] shadow-sm hover:border-blue-400 dark:hover:border-blue-500 hover:shadow-md transition-all rounded overflow-hidden text-[10px] text-left"
                                                                                >
                                                                                    <div className="flex items-center gap-1.5 px-2 py-1 w-full justify-between">
                                                                                        <span className={`font-medium ${m.color}`}>{m.name}</span>
                                                                                        <span className="font-mono font-bold text-slate-900 dark:text-white/80">
                                                                                            {fmt.format(m.price)}
                                                                                        </span>
                                                                                    </div>
                                                                                    {targetSpendMargin > 0 && (
                                                                                        <div className="flex items-center gap-1 w-full bg-slate-50 dark:bg-white/[0.02] px-2 py-0.5 border-t border-slate-100 dark:border-white/[0.04] justify-center">
                                                                                            <span className="text-[9px] text-slate-400 dark:text-white/40">Mín</span>
                                                                                            <span className="font-mono text-[9px] font-medium text-amber-600 dark:text-amber-500/80">
                                                                                                {fmt.format(minPrice)}
                                                                                            </span>
                                                                                        </div>
                                                                                    )}
                                                                                </button>
                                                                            )
                                                                        })}
                                                                    </div>
                                                                ) : (
                                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                                        {calculatedMargins.map(m => (
                                                                            <button 
                                                                                key={m.id} 
                                                                                type="button"
                                                                                onClick={() => setSimulatingPeriod({ productIndex: pi, periodIndex: wi, marketplaceId: m.id, productName: product.name, sku: product.sku, weekNumber: period.number, volumeGoal: planVol, currentMargin: targetMargin, cost: product.cost, taxCredit: product.taxCredit || 0 })}
                                                                                className="flex items-center gap-1.5 bg-white dark:bg-white/[0.02] border border-slate-200 dark:border-white/[0.04] shadow-sm hover:border-blue-400 dark:hover:border-blue-500 hover:shadow-md transition-all px-2 py-1 rounded text-[10px] text-left"
                                                                            >
                                                                                <span className={`font-medium ${m.color}`}>{m.name}</span>
                                                                                <span className={`font-mono font-bold ${m.marginPct < finalMinMargin ? 'text-red-500' : 'text-slate-900 dark:text-white/80'}`}>
                                                                                    {m.marginPct.toFixed(1)}%
                                                                                </span>
                                                                            </button>
                                                                        ))}
                                                                    </div>
                                                                )}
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
            {simulatingPeriod && (
                <GoalMarginSimulator
                    key={`${simulatingPeriod.sku}-${simulatingPeriod.weekNumber}-${simulatingPeriod.currentMargin}`}
                    isOpen={!!simulatingPeriod}
                    onOpenChange={(open) => !open && setSimulatingPeriod(null)}
                    productName={simulatingPeriod.productName}
                    sku={simulatingPeriod.sku}
                    weekNumber={simulatingPeriod.weekNumber}
                    volumeGoal={simulatingPeriod.volumeGoal}
                    currentMargin={simulatingPeriod.currentMargin}
                    cost={simulatingPeriod.cost}
                    taxCredit={simulatingPeriod.taxCredit}
                    initialMarketplaceId={simulatingPeriod.marketplaceId}
                    lockMarketplace={!!simulatingPeriod.marketplaceId}
                    onSave={(newMargin) => {
                        onMarginChange(simulatingPeriod.productIndex, simulatingPeriod.periodIndex, newMargin)
                        setSimulatingPeriod(null)
                    }}
                />
            )}
        </div>
        </div>
    )
}
