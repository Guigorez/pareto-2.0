'use client'

import React, { useState, useRef, useEffect } from "react"
import { Trash2, ChevronDown, ChevronUp, Pencil, Tag, X, Plus, Filter, ArrowUp, ArrowDown, Search, Check, Sparkles, ChevronsUpDown } from "lucide-react"
import { GoalMarginSimulator } from "./GoalMarginSimulator"
import { useFinancialConfigs, useMarketplaceConfigs } from "@/hooks/use-app-config"
import { resolveMarketplaceCommission, estimateMarketplaceTargetPrice, type MarketplaceConfig } from "@/lib/marketplace-rules"
import { marketplaces, type GlobalConfigsShape, calcMarketplacePrices } from "./goal-utils"
import { ParetoDelete } from "@/components/ui/pareto-delete"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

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
    selectedSku?: string | null
    onSelectSku?: (sku: string | null) => void
}

export const STRATEGY_TAGS: Record<string, { color: string, icon: string }> = {
  'Escalar':  { color: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20', icon: '🚀' },
  'Testar':   { color: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20', icon: '🧪' },
  'Normal':   { color: 'bg-muted/40 text-muted-foreground border-border', icon: '⚖️' },
  'Segurar':  { color: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20', icon: '🛡️' },
  'Liquidar': { color: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20', icon: '🔥' },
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
    isSelected?: boolean
    onExpand: () => void
    onSelect?: () => void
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

    return (
        <div className="flex flex-wrap gap-1 items-center" onClick={(e) => e.stopPropagation()}>
            {tags.map(tag => (
                <span 
                    key={tag} 
                    className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium transition-all cursor-pointer group bg-muted/40 text-foreground border border-border hover:bg-muted"
                    onClick={() => onTagClick?.(tag)}
                >
                    {getTagName(tag)}
                    <button 
                        onClick={(e) => { e.stopPropagation(); handleRemove(tag); }}
                        className="w-0 opacity-0 group-hover:w-3 group-hover:ml-1 group-hover:opacity-100 transition-all duration-200 overflow-hidden flex items-center justify-center text-muted-foreground hover:text-rose-600 shrink-0"
                    >
                        <X className="w-2.5 h-2.5 shrink-0" />
                    </button>
                </span>
            ))}
            
            <div className="relative" ref={ref}>
                <button 
                    onClick={(e) => { e.stopPropagation(); setOpen(!open); }}
                    className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full bg-muted/40 text-muted-foreground hover:text-foreground hover:bg-muted border border-border/80 transition-colors text-[10px] font-medium"
                    title="Adicionar tag"
                >
                    <Plus className="w-2.5 h-2.5" />
                </button>
                
                {open && (
                    <div className="absolute z-50 left-0 top-full mt-1.5 w-44 bg-card border border-border rounded-lg shadow-xl overflow-hidden p-1">
                        {availableTags.length === 0 ? (
                            <div className="px-2.5 py-2 text-[11px] text-muted-foreground text-center">Nenhuma tag disponível</div>
                        ) : (
                            <div className="max-h-48 overflow-y-auto space-y-0.5">
                                {availableTags.map(t => (
                                    <button
                                        key={t}
                                        onClick={(e) => { e.stopPropagation(); handleAdd(t); }}
                                        className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-foreground hover:bg-muted/50 rounded-md transition-colors cursor-pointer text-left font-medium"
                                    >
                                        <Tag className="w-3 h-3 text-muted-foreground shrink-0" />
                                        <span className="truncate">{getTagName(t)}</span>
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

function ProductCompactRow({ product, productIndex, isExpanded, isSelected, onExpand, onSelect, onRemove, onVolumeChange, totalRealVol, onTagUpdate, onTagClick, allTags }: ProductCompactRowProps) {
    const [deleteOpen, setDeleteOpen] = useState(false)
    
    return (
        <div 
            className={cn(
                "flex flex-col md:flex-row md:items-center justify-between px-4 py-3.5 cursor-pointer hover:bg-muted/30 transition-all group/row border-b border-border/60",
                isExpanded && "bg-muted/20",
                isSelected && "bg-purple-100/90 dark:bg-purple-950/70 border-l-4 border-l-purple-600 pl-3 hover:bg-purple-200/70 dark:hover:bg-purple-900/60 shadow-2xs"
            )}
            onClick={() => {
                onSelect?.()
            }}
        >
            <div className="flex items-center gap-3.5 flex-1 min-w-0 pr-4 mb-3 md:mb-0">
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation()
                        onExpand()
                    }}
                    className="w-6 h-6 rounded-md bg-muted/30 hover:bg-muted/60 border border-border flex items-center justify-center text-muted-foreground shrink-0 shadow-2xs transition-transform cursor-pointer"
                    title={isExpanded ? "Recolher canais" : "Expandir canais"}
                >
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5 text-foreground" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                        <h3 className="font-medium text-foreground text-sm truncate group-hover/row:text-primary transition-colors">
                            {product.name}
                        </h3>
                        <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">
                            {product.sku}
                        </span>
                        <ProductTagEditor 
                            tags={product.tags || []} 
                            sku={product.sku} 
                            onTagUpdate={onTagUpdate} 
                            onTagClick={onTagClick} 
                            allTags={allTags} 
                        />
                        {(() => {
                            const strategy = getProductStrategy(product.tags || []);
                            const stratInfo = STRATEGY_TAGS[strategy];
                            if (strategy !== 'Normal' && stratInfo) {
                                return (
                                    <span className={cn(
                                        "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border",
                                        stratInfo.color
                                    )} title={`Estratégia: ${strategy}`}>
                                        <span>{stratInfo.icon}</span>
                                        <span>{strategy}</span>
                                    </span>
                                )
                            }
                            return null;
                        })()}
                    </div>
                </div>
            </div>

            <div className="flex items-center justify-between md:justify-end gap-4 sm:gap-6 shrink-0 ml-[38px] md:ml-0">
                <div 
                    className="w-28 text-left flex items-center gap-1.5 whitespace-nowrap" 
                    title={`Vendas 30d: ${Math.round(product.salesPeriod || 0)} un | Cobertura: ${Math.round(product.coverageDays || 0)} dias`}
                >
                    <span className="font-mono text-xs text-foreground font-semibold tabular-nums">
                        {product.stock} un
                    </span>
                    {product.coverageDays !== undefined && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono text-muted-foreground">
                            <span className={cn(
                                "w-1.5 h-1.5 rounded-full shrink-0",
                                product.coverageDays < (product.leadTime || 45) * 0.5
                                    ? "bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.6)]"
                                    : product.coverageDays > (product.leadTime || 45) * 1.5
                                        ? "bg-emerald-500"
                                        : "bg-amber-500"
                            )} />
                            <span>{product.coverageDays > 998 ? '+999d' : `${Math.round(product.coverageDays)}d`}</span>
                        </span>
                    )}
                </div>

                <div className="w-16 text-left">
                    <input 
                        type="number" 
                        step="any"
                        value={product.targetVolume === 0 ? 0 : (product.targetVolume || '')}
                        onChange={(e) => onVolumeChange(productIndex, e.target.value === '' ? 0 : Number(e.target.value))}
                        onClick={(e) => e.stopPropagation()}
                        className="w-14 text-center font-mono text-xs sm:text-sm font-bold bg-muted/20 border border-border rounded-md px-1 py-1 text-foreground focus:outline-none focus:ring-1 focus:ring-primary focus:bg-white transition-colors"
                    />
                </div>

                <div className="w-28 sm:w-36 text-left">
                    <div className="text-[10px] font-mono font-medium text-muted-foreground mb-1 flex items-center justify-between">
                        <span className={cn("tabular-nums", totalRealVol > product.targetVolume ? "text-rose-600 font-semibold" : "text-foreground")}>
                            {totalRealVol} / {product.targetVolume}
                        </span>
                        <span className="text-[9px] text-muted-foreground">
                            {product.targetVolume > 0 ? Math.round((totalRealVol / product.targetVolume) * 100) : 0}%
                        </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div 
                            className={cn(
                                "h-full transition-all duration-500 rounded-full",
                                totalRealVol > product.targetVolume ? "bg-rose-500" : "bg-emerald-500"
                            )} 
                            style={{ width: `${Math.min((totalRealVol / Math.max(product.targetVolume, 1)) * 100, 100)}%` }} 
                        />
                    </div>
                </div>
                
                <div className="w-7 shrink-0 flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
                    <ParetoDelete
                        severity="medium"
                        open={deleteOpen}
                        onOpenChange={setDeleteOpen}
                        onConfirm={() => onRemove(productIndex)}
                        itemName="este produto da meta"
                        title="Remover Produto?"
                        trigger={
                            <button 
                                className="p-1.5 rounded-md text-muted-foreground hover:text-rose-600 hover:bg-rose-50 transition-colors md:opacity-0 md:group-hover/row:opacity-100 cursor-pointer"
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
        { bg: 'bg-blue-500', name: 'Azul' },
        { bg: 'bg-emerald-500', name: 'Verde' },
        { bg: 'bg-amber-500', name: 'Amarelo' },
        { bg: 'bg-rose-500', name: 'Vermelho' },
        { bg: 'bg-purple-500', name: 'Roxo' },
        { bg: 'bg-zinc-500', name: 'Cinza' },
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
                    <Button
                        size="sm"
                        variant="outline"
                        className="h-8 gap-1.5 px-3 text-xs font-medium rounded-lg border-border hover:bg-muted/50 cursor-pointer"
                    >
                        <Plus className="w-3.5 h-3.5 text-primary" />
                        Nova Tag
                    </Button>
                )}
            </DialogTrigger>
            <DialogContent className="sm:max-w-md bg-card border border-border rounded-xl shadow-xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-base font-semibold text-foreground">
                        <Tag className="h-4 w-4 text-primary" />
                        Criar Nova Tag
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground">
                        Crie uma etiqueta e associe aos produtos selecionados.
                    </DialogDescription>
                </DialogHeader>
                
                <div className="space-y-4 py-2">
                    <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-muted-foreground">Nome da Tag</label>
                        <input
                            type="text"
                            value={tagName}
                            onChange={e => setTagName(e.target.value)}
                            placeholder="Ex: Oferta Relâmpago"
                            className="w-full h-9 px-3 text-xs rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                        />
                    </div>
                    
                    <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-muted-foreground">Cor da Tag (Opcional)</label>
                        <div className="flex gap-2">
                            {TAG_COLORS.map(c => (
                                <button
                                    key={c.bg}
                                    type="button"
                                    onClick={() => setSelectedColor(c.bg === selectedColor ? "" : c.bg)}
                                    className={cn(
                                        "w-6 h-6 rounded-full border-2 transition-all cursor-pointer",
                                        c.bg,
                                        selectedColor === c.bg ? "ring-2 ring-primary ring-offset-2 border-white scale-110" : "border-transparent opacity-80 hover:opacity-100"
                                    )}
                                    title={c.name}
                                />
                            ))}
                        </div>
                    </div>
                    
                    <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-muted-foreground">Selecione os Produtos</label>
                        <div className="relative mb-2">
                            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                placeholder="Buscar por nome ou SKU..."
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                                className="w-full pl-8 pr-3 h-8 text-xs rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                            />
                        </div>
                        <div className="h-44 overflow-y-auto border border-border rounded-lg bg-card p-1 space-y-0.5">
                            {filteredProducts.map(p => {
                                const isSelected = selectedSkus.includes(p.sku)
                                return (
                                    <button
                                        key={p.sku}
                                        type="button"
                                        onClick={() => toggleSku(p.sku)}
                                        className={cn(
                                            "w-full flex items-center justify-between p-2 rounded-md text-left transition-colors cursor-pointer",
                                            isSelected ? "bg-muted text-foreground font-medium" : "hover:bg-muted/50 text-muted-foreground hover:text-foreground"
                                        )}
                                    >
                                        <div className="truncate pr-2">
                                            <div className="text-xs truncate">{p.name}</div>
                                            <div className="text-[10px] font-mono text-muted-foreground mt-0.5">{p.sku}</div>
                                        </div>
                                        <div className={cn(
                                            "w-4 h-4 shrink-0 rounded flex items-center justify-center border transition-colors",
                                            isSelected ? "bg-foreground border-foreground text-background" : "border-border bg-background"
                                        )}>
                                            {isSelected && <Check className="w-3 h-3 text-background" />}
                                        </div>
                                    </button>
                                )
                            })}
                        </div>
                        <div className="text-[11px] text-muted-foreground mt-1.5 text-right font-mono">
                            {selectedSkus.length} produtos selecionados
                        </div>
                    </div>
                </div>
                
                <DialogFooter className="flex items-center justify-end gap-2 pt-4 border-t border-border mt-4">
                    <Button 
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setOpen(false)} 
                        className="h-8 px-3 text-xs font-medium rounded-lg border-border hover:bg-muted/50 cursor-pointer"
                    >
                        Cancelar
                    </Button>
                    <Button 
                        type="button"
                        size="sm"
                        onClick={handleSave} 
                        disabled={!tagName.trim() || selectedSkus.length === 0}
                        className="h-8 px-3.5 text-xs font-semibold rounded-lg bg-foreground text-background hover:bg-foreground/90 shadow-2xs gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        Criar e Atribuir Tag
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

export function LunetaTable({
    products, periods, currentPeriodNumber,
    onVolumeChange, onMarginChange, onSpendMarginChange, onTargetPriceChange, onRemoveProduct,
    performanceData, calculationMode, onCalculationModeChange, onTagUpdate, marketplaces,
    selectedSku, onSelectSku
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
            <div className="border border-border bg-card rounded-lg overflow-hidden shadow-2xs">
                {/* ── Top Toolbar (Estilo Inventário) ── */}
                <div className="px-4 py-3 border-b border-border flex flex-wrap items-center justify-between gap-3 bg-card">
                    {/* Left: Search & Filter Chips */}
                    <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
                        <div className="w-64 sm:w-80 relative">
                            <input
                                type="text"
                                placeholder="Filtrar produtos..."
                                value={filters.search}
                                onChange={(e) => setFilters(prev => ({ ...prev, search: e.target.value }))}
                                className="h-8 pl-3 pr-8 text-xs bg-card border border-border rounded-lg placeholder:text-muted-foreground text-foreground shadow-none w-full outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all"
                            />
                            {filters.search && (
                                <button
                                    onClick={() => setFilters(prev => ({ ...prev, search: '' }))}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>

                        {/* Tag Filters */}
                        {allTags.length > 0 && (
                            <div className="flex items-center gap-1.5 flex-wrap">
                                <Filter className="w-3.5 h-3.5 text-muted-foreground" />
                                <div className="flex flex-wrap gap-1">
                                    {allTags.map(tag => {
                                        const active = filters.tags.includes(tag)
                                        return (
                                            <button
                                                key={tag}
                                                onClick={() => toggleTagFilter(tag)}
                                                className={cn(
                                                    "px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-colors cursor-pointer",
                                                    active
                                                        ? "bg-zinc-900 text-white border-zinc-900 shadow-2xs"
                                                        : "bg-muted/30 text-muted-foreground border-border hover:bg-muted hover:text-foreground"
                                                )}
                                            >
                                                {getTagName(tag)}
                                            </button>
                                        )
                                    })}
                                </div>
                            </div>
                        )}

                        {/* Active filters indicator */}
                        {hasActiveFilters && (
                            <button
                                onClick={() => setFilters({ tags: [], search: '' })}
                                className="text-[11px] text-rose-600 hover:text-rose-700 flex items-center gap-1 transition-colors font-medium cursor-pointer"
                            >
                                <X className="w-3 h-3" />
                                Limpar filtros
                            </button>
                        )}
                    </div>

                    {/* Right: Mode Toggle + Create Tag */}
                    <div className="flex items-center gap-2.5 shrink-0">
                        {/* Calculation Mode Toggle */}
                        <div className="flex items-center rounded-lg border border-border bg-muted/30 p-0.5">
                            <button
                                type="button"
                                onClick={() => onCalculationModeChange('price')}
                                className={cn(
                                    "px-2.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer",
                                    calculationMode === 'price'
                                        ? "bg-white text-foreground shadow-2xs"
                                        : "text-muted-foreground hover:text-foreground"
                                    )}
                            >
                                Preço (R$)
                            </button>
                            <button
                                type="button"
                                onClick={() => onCalculationModeChange('margin')}
                                className={cn(
                                    "px-2.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer",
                                    calculationMode === 'margin'
                                        ? "bg-white text-foreground shadow-2xs"
                                        : "text-muted-foreground hover:text-foreground"
                                )}
                            >
                                Margem (%)
                            </button>
                        </div>

                        {/* Create Tag Dialog Button */}
                        <CreateTagDialog 
                            products={products} 
                            onTagUpdate={onTagUpdate}
                            trigger={
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-8 gap-1.5 px-3 text-xs font-medium bg-card border border-border shadow-2xs text-foreground hover:bg-muted/40 rounded-lg cursor-pointer"
                                >
                                    <Tag className="w-3.5 h-3.5 text-muted-foreground" />
                                    Nova Tag
                                </Button>
                            }
                        />
                    </div>
                </div>

                {/* ── Operational Tip Banner ── */}
                <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center gap-2.5 text-xs text-muted-foreground">
                    <p className="text-[11px] sm:text-xs">
                        <strong className="font-semibold text-foreground">Dica de Operação:</strong>{" "}
                        Clique em qualquer linha da tabela para abrir o diagnóstico específico do produto e ver o histórico de alterações daquele SKU.
                    </p>
                </div>

                {/* ── Column Headers (Estilo Inventário com ChevronsUpDown) ── */}
                <div className="flex items-center justify-between px-4 py-3 bg-muted/15 border-b border-border text-xs font-medium text-slate-600 dark:text-slate-400 select-none">
                    <div className="flex items-center gap-3.5 flex-1 min-w-0 pr-4">
                        <div className="w-6 shrink-0" /> {/* spacer to match row chevron */}
                        <button 
                            onClick={() => handleSort('product')}
                            className="flex items-center gap-1 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer font-medium"
                        >
                            <span>Produto / SKU</span>
                            {sort.column === 'product' ? (
                                sort.direction === 'asc' ? <ArrowUp className="w-3 h-3 text-foreground" /> : <ArrowDown className="w-3 h-3 text-foreground" />
                            ) : (
                                <ChevronsUpDown className="w-3 h-3 text-slate-400" />
                            )}
                        </button>
                    </div>
                    
                    <div className="flex items-center justify-between md:justify-end gap-4 sm:gap-6 shrink-0 ml-[38px] md:ml-0">
                        <button 
                            onClick={() => handleSort('stock')}
                            className="flex items-center justify-start gap-1 hover:text-slate-900 dark:hover:text-white transition-colors w-28 text-left cursor-pointer font-medium"
                        >
                            <span>Estoque</span>
                            {sort.column === 'stock' ? (
                                sort.direction === 'asc' ? <ArrowUp className="w-3 h-3 text-foreground" /> : <ArrowDown className="w-3 h-3 text-foreground" />
                            ) : (
                                <ChevronsUpDown className="w-3 h-3 text-slate-400" />
                            )}
                        </button>
                        <button 
                            onClick={() => handleSort('volume')}
                            className="flex items-center justify-start gap-1 hover:text-slate-900 dark:hover:text-white transition-colors w-16 text-left cursor-pointer font-medium"
                        >
                            <span>Meta</span>
                            {sort.column === 'volume' ? (
                                sort.direction === 'asc' ? <ArrowUp className="w-3 h-3 text-foreground" /> : <ArrowDown className="w-3 h-3 text-foreground" />
                            ) : (
                                <ChevronsUpDown className="w-3 h-3 text-slate-400" />
                            )}
                        </button>
                        <button 
                            onClick={() => handleSort('progress')}
                            className="w-28 sm:w-36 flex items-center justify-start gap-1 hover:text-slate-900 dark:hover:text-white transition-colors text-left cursor-pointer font-medium"
                        >
                            <span>Progresso</span>
                            {sort.column === 'progress' ? (
                                sort.direction === 'asc' ? <ArrowUp className="w-3 h-3 text-foreground" /> : <ArrowDown className="w-3 h-3 text-foreground" />
                            ) : (
                                <ChevronsUpDown className="w-3 h-3 text-slate-400" />
                            )}
                        </button>
                        <div className="w-7 shrink-0" /> {/* spacer for row trash icon */}
                    </div>
                </div>

                <div className="divide-y divide-border/60">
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
                                    isSelected={selectedSku === product.sku}
                                    onExpand={() => toggleRow(product.sku)}
                                    onSelect={() => onSelectSku?.(selectedSku === product.sku ? null : product.sku)}
                                    onRemove={onRemoveProduct}
                                    onVolumeChange={onVolumeChange}
                                    totalRealVol={totalRealVol}
                                    onTagUpdate={onTagUpdate}
                                    onTagClick={toggleTagFilter}
                                    allTags={allTags}
                                />
                                
                                {isExpanded && (
                                    <div className={cn(
                                        "border-t border-border p-3 sm:p-4 animate-in slide-in-from-top-2 duration-300",
                                        selectedSku === product.sku ? "bg-purple-50/30 dark:bg-purple-950/20" : "bg-muted/10"
                                    )}>
                                        <div className="border border-border rounded-lg overflow-hidden bg-white shadow-2xs">
                                            <div className="overflow-x-auto">
                                                <table className="w-full text-left text-xs whitespace-nowrap">
                                                    <thead>
                                                        <tr className="border-b border-border text-[10px] uppercase font-bold tracking-wider text-muted-foreground bg-muted/30">
                                                            <th className="px-4 py-2.5">Período</th>
                                                            <th className="px-2 py-2.5 text-center w-16">Vendas</th>
                                                            <th className="px-2 py-2.5 text-center w-16">Meta</th>
                                                            {calculationMode === 'margin' ? (
                                                                <>
                                                                    <th className="px-4 py-2.5 text-center w-32">Margem Alvo</th>
                                                                    <th className="px-4 py-2.5 text-center w-28">Gordura (%)</th>
                                                                    <th className="px-4 py-2.5">Preço por Marketplace (R$)</th>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <th className="px-4 py-2.5 text-center w-32">Preço Alvo</th>
                                                                    <th className="px-4 py-2.5 text-center w-28">Gordura (%)</th>
                                                                    <th className="px-4 py-2.5">Margem por Marketplace (%)</th>
                                                                </>
                                                            )}
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-border/60">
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
                                                                <tr 
                                                                    key={period.number} 
                                                                    className={cn(
                                                                        "hover:bg-muted/30 transition-colors",
                                                                        isCurrent && "bg-blue-50/40 border-l-2 border-l-blue-600 font-semibold"
                                                                    )}
                                                                >
                                                                    <td className="px-4 py-2.5">
                                                                        <div className="flex items-center gap-2">
                                                                            <span className="font-medium text-foreground">
                                                                                {period.label.split(' - ')[0]} (P{period.number})
                                                                            </span>
                                                                            {isCurrent && (
                                                                                <span className="text-[9px] uppercase px-1.5 py-0.2 rounded bg-blue-100 text-blue-700 font-bold">
                                                                                    Atual
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                    </td>
                                                                    <td className="px-2 py-2.5 text-center">
                                                                        <div className="flex items-center justify-center gap-1.5">
                                                                            <span className="font-mono font-bold text-foreground">{pPerf?.real_vol || 0}</span>
                                                                            {pPerf && (
                                                                                <div 
                                                                                    className="w-1.5 h-1.5 rounded-full shrink-0" 
                                                                                    style={{ backgroundColor: pPerf.status === 'success' ? '#10b981' : pPerf.status === 'danger' ? '#ef4444' : '#f59e0b' }} 
                                                                                />
                                                                            )}
                                                                        </div>
                                                                    </td>
                                                                    <td className="px-2 py-2.5 text-center font-mono font-medium text-muted-foreground">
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
                                                                                    className="w-full font-mono text-foreground font-semibold bg-white border border-border hover:border-slate-300 rounded pr-6 pl-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-primary transition-colors text-right"
                                                                                />
                                                                                <span className="absolute right-2 text-[11px] font-bold text-muted-foreground pointer-events-none">%</span>
                                                                            </div>
                                                                        </td>
                                                                    ) : (
                                                                        <td className="px-4 py-2">
                                                                            <div className="relative flex items-center max-w-[110px] mx-auto">
                                                                                <span className="absolute left-2 text-[11px] font-bold text-muted-foreground pointer-events-none">R$</span>
                                                                                <input 
                                                                                    type="number"
                                                                                    step="any"
                                                                                    value={targetPrice === 0 ? 0 : (targetPrice || '')}
                                                                                    onChange={(e) => onTargetPriceChange(pi, wi, e.target.value === '' ? 0 : Number(e.target.value))}
                                                                                    className="w-full font-mono text-foreground font-semibold bg-white border border-border hover:border-slate-300 rounded pl-7 pr-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-primary transition-colors text-right"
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
                                                                                className={cn(
                                                                                    "w-full font-mono font-semibold bg-white border rounded pr-6 pl-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-primary transition-colors text-right",
                                                                                    product.isSuggestedSpendMargin?.[wi] 
                                                                                        ? "text-purple-600 border-purple-200 bg-purple-50/20" 
                                                                                        : "text-amber-600 border-border"
                                                                                )}
                                                                                title={product.isSuggestedSpendMargin?.[wi] ? `Sugestão baseada em Estratégia (${getProductStrategy(product.tags || [])}) e Estoque` : ''}
                                                                            />
                                                                            <div className="absolute right-2 flex items-center pointer-events-none">
                                                                                {product.isSuggestedSpendMargin?.[wi] ? (
                                                                                    <span className="text-[11px] font-bold text-purple-500" title="Sugestão Automática">✨</span>
                                                                                ) : (
                                                                                    <span className="text-[11px] font-bold text-amber-500/60">%</span>
                                                                                )}
                                                                            </div>
                                                                        </div>
                                                                    </td>

                                                                    <td className="px-4 py-2">
                                                                        {calculationMode === 'margin' ? (
                                                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                                                {calculatedPrices.map(m => {
                                                                                    const minPrice = calculatedMinPrices.find(mp => mp.id === m.id)?.price || 0
                                                                                    return (
                                                                                        <button 
                                                                                            key={m.id} 
                                                                                            type="button"
                                                                                            onClick={() => setSimulatingPeriod({ productIndex: pi, periodIndex: wi, marketplaceId: m.id, productName: product.name, sku: product.sku, weekNumber: period.number, volumeGoal: planVol, currentMargin: targetMargin, cost: product.cost, taxCredit: product.taxCredit || 0 })}
                                                                                            className="flex flex-col bg-white border border-border hover:border-blue-400 hover:shadow-2xs transition-all rounded-md overflow-hidden text-[11px] text-left cursor-pointer"
                                                                                        >
                                                                                            <div className="flex items-center gap-2 px-2.5 py-1 w-full justify-between">
                                                                                                <span className={`font-semibold ${m.color}`}>{m.name}</span>
                                                                                                <span className="font-mono font-bold text-foreground">
                                                                                                    {fmt.format(m.price)}
                                                                                                </span>
                                                                                            </div>
                                                                                            {targetSpendMargin > 0 && (
                                                                                                <div className="flex items-center gap-1.5 w-full bg-muted/30 px-2 py-0.5 border-t border-border justify-between text-[10px]">
                                                                                                    <span className="text-muted-foreground">Mín:</span>
                                                                                                    <span className="font-mono font-semibold text-amber-600">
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
                                                                                        className="flex items-center gap-2 bg-white border border-border hover:border-blue-400 hover:shadow-2xs transition-all px-2.5 py-1 rounded-md text-[11px] text-left cursor-pointer"
                                                                                    >
                                                                                        <span className={`font-semibold ${m.color}`}>{m.name}</span>
                                                                                        <span className={`font-mono font-bold ${m.marginPct < finalMinMargin ? 'text-rose-600' : 'text-foreground'}`}>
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
