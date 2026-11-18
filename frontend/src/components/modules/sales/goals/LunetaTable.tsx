'use client'
import { Input } from "@/components/ui/input"

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import React, { useState, useRef, useEffect } from "react"
import { Trash2, ChevronDown, ChevronUp, Tag, X, Plus, Search, Check, Bot } from "lucide-react"
import { GoalMarginSimulator } from "./GoalMarginSimulator"
import { useFinancialConfigs, useMarketplaceConfigs } from "@/hooks/use-app-config"
import { resolveMarketplaceCommission, type MarketplaceConfig } from "@/lib/marketplace-rules"
import { marketplaces, type GlobalConfigsShape, calcMarketplacePrices, distributeVolume } from "./goal-utils"
import { ParetoDelete } from "@/components/ui/pareto-delete"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { BareButton, Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { TagBadge, TagBadgeButton } from "@/components/ui/tag-badge"
import { SortArrow } from "@/components/ui/sort-arrow"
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
}

export const STRATEGY_TAGS: Record<string, { color: string }> = {
  'Escalar':  { color: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20' },
  'Testar':   { color: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20' },
  'Normal':   { color: 'bg-muted/40 text-muted-foreground border-border' },
  'Segurar':  { color: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20' },
  'Liquidar': { color: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20' },
};

const LUNETA_TAG_COLOR_VALUES: Record<string, string> = {
    'bg-blue-500': '#3b82f6',
    'bg-emerald-500': '#10b981',
    'bg-amber-500': '#f59e0b',
    'bg-rose-500': '#f43f5e',
    'bg-indigo-500': '#6366f1',
    'bg-purple-500': '#6366f1',
    'bg-zinc-500': '#71717a',
}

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

// distributeVolume imported from goal-utils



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
        'SITE': 'SITE',
        'TIKTOK': 'TIKTOK',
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
    allTags: string[]
}

export const getTagName = (tag: string) => tag.includes('|') ? tag.split('|')[0] : tag;
export const getTagColor = (tag: string) => LUNETA_TAG_COLOR_VALUES[tag.split('|')[1] ?? ''];

function ProductTagEditor({ 
    tags, 
    sku, 
    onTagUpdate,
    allTags
}: { 
    tags: string[], 
    sku: string, 
    onTagUpdate?: (sku: string, tags: string[]) => void,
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
                <TagBadge
                    key={tag} 
                    color={getTagColor(tag)}
                    className="group cursor-pointer px-2 py-0.5 text-[10px]"
                >
                    {getTagName(tag)}
                    <BareButton 
                        onClick={(e) => { e.stopPropagation(); handleRemove(tag); }}
                        className="w-0 opacity-0 group-hover:w-3 group-hover:ml-1 group-hover:opacity-100 transition-all duration-200 overflow-hidden flex items-center justify-center text-muted-foreground hover:text-rose-600 shrink-0"
                    >
                        <X className="w-2.5 h-2.5 shrink-0" />
                    </BareButton>
                </TagBadge>
            ))}
            
            <div className="relative" ref={ref}>
                <TagBadgeButton
                    onClick={(e) => { e.stopPropagation(); setOpen(!open); }}
                    className="px-1.5 py-0.5 text-[10px]"
                    title="Adicionar tag"
                >
                    <Plus className="w-2.5 h-2.5" />
                </TagBadgeButton>
                
                {open && (
                    <div className="absolute z-50 left-0 top-full mt-1.5 w-44 bg-card border border-border rounded-lg shadow-xl overflow-hidden p-1">
                        {availableTags.length === 0 ? (
                            <div className="px-2.5 py-2 text-[11px] text-muted-foreground text-center">Nenhuma tag disponível</div>
                        ) : (
                            <div className="max-h-48 overflow-y-auto space-y-0.5">
                                {availableTags.map(t => (
                                    <TagBadgeButton
                                        key={t}
                                        onClick={(e) => { e.stopPropagation(); handleAdd(t); }}
                                        color={getTagColor(t)}
                                        className="w-full justify-start px-2.5 py-1.5 text-xs"
                                    >
                                        {getTagName(t)}
                                    </TagBadgeButton>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    )
}

function ProductCompactRow({ product, productIndex, isExpanded, onExpand, onRemove, onVolumeChange, totalRealVol, onTagUpdate, allTags }: ProductCompactRowProps) {
    const [deleteOpen, setDeleteOpen] = useState(false)

    return (
        <TableRow className={cn("group/row", isExpanded && "bg-zinc-50/40 dark:bg-zinc-900/20")}>
            <TableCell className="min-w-[240px] border-r border-border/70 px-4 py-3 text-xs">
                <div className="flex min-w-0 items-center gap-3">
                <BareButton
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation()
                        onExpand()
                    }}
                    className="w-6 h-6 rounded-md bg-zinc-100/80 dark:bg-zinc-900/60 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-center text-muted-foreground shrink-0 transition-colors cursor-pointer"
                    title={isExpanded ? "Recolher canais" : "Expandir canais"}
                >
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5 text-foreground" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </BareButton>
                <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between md:justify-start gap-2 flex-wrap">
                        <span className="table-product-name text-xs sm:text-sm font-normal text-foreground truncate transition-colors">
                            {product.name}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                            {product.sku}
                        </span>
                    </div>
                </div>
                </div>
            </TableCell>

            <TableCell className="w-[120px] border-r border-border/70 px-2 py-2 text-xs">
                    <ProductTagEditor
                        tags={product.tags || []}
                        sku={product.sku}
                        onTagUpdate={onTagUpdate}
                        allTags={allTags}
                    />
            </TableCell>

            <TableCell
                    className="w-[112px] border-r border-border/70 px-3 py-2 text-left text-xs"
                    title={`Vendas 30d: ${Math.round(product.salesPeriod || 0)} un | Cobertura: ${Math.round(product.coverageDays || 0)} dias`}
                >
                    <span className="whitespace-nowrap font-mono text-xs font-normal tabular-nums text-foreground">
                        {product.stock} un
                    </span>
                    {product.coverageDays !== undefined && (
                        <span className="ml-1 inline-flex items-center gap-1 whitespace-nowrap font-mono text-[11px] tabular-nums text-muted-foreground">
                            <span className={cn(
                                "w-1.5 h-1.5 rounded-full shrink-0",
                                product.coverageDays < (product.leadTime || 45) * 0.5
                                    ? "bg-rose-500"
                                    : product.coverageDays > (product.leadTime || 45) * 1.5
                                        ? "bg-emerald-500"
                                        : "bg-amber-500"
                            )} />
                            <span>{product.coverageDays > 998 ? '+999d' : `${Math.round(product.coverageDays)}d`}</span>
                        </span>
                    )}
            </TableCell>

            <TableCell className="w-[80px] border-r border-border/70 px-2 py-2 text-xs">
                    <Input 
                        type="number" 
                        step="any"
                        value={product.targetVolume === 0 ? 0 : (product.targetVolume || '')}
                        onChange={(e) => onVolumeChange(productIndex, e.target.value === '' ? 0 : Number(e.target.value))}
                        onClick={(e) => e.stopPropagation()}
                        className="w-16 md:w-14 text-center font-mono tabular-nums text-xs sm:text-sm font-normal bg-white dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800 rounded-md px-1 py-1 text-foreground focus:outline-none focus:ring-1 focus:ring-indigo-500/30 focus:border-indigo-500 transition-colors"
                    />
            </TableCell>

            <TableCell className="w-[144px] border-r border-border/70 px-3 py-2 text-xs">
                    <div className="mb-1 flex items-center justify-between font-mono text-[10px] font-normal text-muted-foreground">
                        <span className={cn("tabular-nums", totalRealVol > product.targetVolume ? "text-rose-600 dark:text-rose-400" : "text-foreground")}>
                            {totalRealVol} / {product.targetVolume}
                        </span>
                        <span className="text-[10px] tabular-nums text-muted-foreground ml-1">
                            {product.targetVolume > 0 ? Math.round((totalRealVol / product.targetVolume) * 100) : 0}%
                        </span>
                    </div>
                    <div className="w-full h-1.5 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                        <div 
                            className={cn(
                                "h-full transition-all duration-500 rounded-full",
                                totalRealVol > product.targetVolume ? "bg-rose-500" : "bg-emerald-500"
                            )} 
                            style={{ width: `${Math.min((totalRealVol / Math.max(product.targetVolume, 1)) * 100, 100)}%` }} 
                        />
                    </div>
            </TableCell>

            <TableCell className="w-10 px-2 py-2 text-center" onClick={(e) => e.stopPropagation()}>
                    <ParetoDelete
                        severity="medium"
                        open={deleteOpen}
                        onOpenChange={setDeleteOpen}
                        onConfirm={() => onRemove(productIndex)}
                        itemName="este produto da meta"
                        title="Remover Produto?"
                        trigger={
                            <BareButton 
                                className="p-1.5 rounded-md text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                title="Excluir Produto"
                            >
                                <Trash2 className="w-4 h-4" />
                            </BareButton>
                        }
                    />
            </TableCell>
        </TableRow>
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
        { bg: 'bg-indigo-500', name: 'Índigo' },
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
                        className="h-8 gap-1.5 px-3 text-xs font-medium rounded-lg cursor-pointer"
                    >
                        <Plus className="w-3.5 h-3.5 text-indigo-500" />
                        Nova Tag
                    </Button>
                )}
            </DialogTrigger>
            <DialogContent className="sm:max-w-md bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-base font-semibold text-foreground">
                        <Tag className="h-4 w-4 text-indigo-500" />
                        Criar Nova Tag
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground">
                        Crie uma etiqueta e associe aos produtos selecionados.
                    </DialogDescription>
                </DialogHeader>
                
                <div className="space-y-4 py-2">
                    <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-muted-foreground">Nome da Tag</label>
                        <Input
                            type="text"
                            value={tagName}
                            onChange={e => setTagName(e.target.value)}
                            placeholder="Ex: Oferta Relâmpago"
                            className="w-full h-9 px-3 text-xs rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#18181b] text-foreground focus:outline-none focus:ring-1 focus:ring-indigo-500/30"
                        />
                    </div>
                    
                    <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-muted-foreground">Cor da Tag (Opcional)</label>
                        <div className="flex gap-2">
                            {TAG_COLORS.map(c => (
                                <BareButton
                                    key={c.bg}
                                    type="button"
                                    onClick={() => setSelectedColor(c.bg === selectedColor ? "" : c.bg)}
                                    className={cn(
                                        "w-6 h-6 rounded-full border-2 transition-all cursor-pointer",
                                        c.bg,
                                        selectedColor === c.bg ? "ring-2 ring-indigo-500 ring-offset-2 border-white scale-110" : "border-transparent opacity-80 hover:opacity-100"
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
                            <Input
                                type="text"
                                placeholder="Buscar por nome ou SKU..."
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                                className="w-full pl-8 pr-3 h-8 text-xs rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-[#18181b] text-foreground focus:outline-none focus:ring-1 focus:ring-indigo-500/30"
                            />
                        </div>
                        <div className="card-surface-elevated h-44 overflow-y-auto border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl bg-zinc-50/40 dark:bg-[#18181b] p-1 space-y-0.5">
                            {filteredProducts.map(p => {
                                const isSelected = selectedSkus.includes(p.sku)
                                return (
                                    <BareButton
                                        key={p.sku}
                                        type="button"
                                        onClick={() => toggleSku(p.sku)}
                                        className={cn(
                                            "w-full flex items-center justify-between p-2 rounded-lg text-left transition-colors cursor-pointer",
                                            isSelected ? "bg-indigo-500/10 text-foreground font-medium" : "hover:bg-zinc-100/70 dark:hover:bg-zinc-800/50 text-muted-foreground hover:text-foreground"
                                        )}
                                    >
                                        <div className="truncate pr-2">
                                            <div className="text-xs truncate">{p.name}</div>
                                            <div className="text-[10px] font-mono tabular-nums text-muted-foreground mt-0.5">{p.sku}</div>
                                        </div>
                                        <div className={cn(
                                            "w-4 h-4 shrink-0 rounded flex items-center justify-center border transition-colors",
                                            isSelected ? "bg-indigo-600 border-indigo-600 text-white" : "border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#131316]"
                                        )}>
                                            {isSelected && <Check className="w-3 h-3 text-white" />}
                                        </div>
                                    </BareButton>
                                )
                            })}
                        </div>
                        <div className="text-[11px] text-muted-foreground mt-1.5 text-right font-mono tabular-nums">
                            {selectedSkus.length} produtos selecionados
                        </div>
                    </div>
                </div>
                
                <DialogFooter className="flex items-center justify-end gap-2 pt-4 border-t border-zinc-200/80 dark:border-zinc-800/80 mt-4">
                    <Button 
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setOpen(false)} 
                        className="h-8 px-3 text-xs font-medium rounded-lg cursor-pointer"
                    >
                        Cancelar
                    </Button>
                    <Button 
                        type="button"
                        size="sm"
                        onClick={handleSave} 
                        disabled={!tagName.trim() || selectedSkus.length === 0}
                        className="h-8 px-3.5 text-xs font-medium rounded-lg gap-1.5 cursor-pointer"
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
    performanceData, calculationMode, onCalculationModeChange, onTagUpdate,
}: LunetaTableProps) {
    const [expandedRows, setExpandedRows] = useState<string[]>([])
    const [mobileDeleteIdx, setMobileDeleteIdx] = useState<number | null>(null)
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

    const [search, setSearch] = useState("")
    const [sort, setSort] = useState<{ column: 'product' | 'volume' | 'stock' | 'progress' | null, direction: 'asc' | 'desc' }>({ column: null, direction: 'asc' })

    const toggleRow = (id: string) => {
        setExpandedRows(prev =>
            prev.includes(id) ? prev.filter(r => r !== id) : [...prev, id]
        )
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

        if (search) {
            const lowerSearch = search.toLowerCase()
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
    }, [products, search, sort, performanceData])

    const allTags = React.useMemo(() => {
        const tags = new Set<string>()
        products.forEach(p => p.tags?.forEach(t => tags.add(t)))
        return Array.from(tags).sort()
    }, [products])

    if (products.length === 0) return null

    return (
        <div className="space-y-4">
            <div className="card-surface-elevated overflow-hidden rounded-xl border border-border bg-card">
                {/* ── Top Toolbar ── */}
                <div className="px-3.5 py-3 sm:px-4 border-b border-zinc-200/80 dark:border-zinc-800/80 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3 bg-white dark:bg-[#131316]">
                    {/* Product search */}
                    <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0 sm:min-w-[240px]">
                        <div className="w-full sm:w-80 relative">
                            <Input
                                type="text"
                                placeholder="Filtrar produtos..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="h-8 pl-3 pr-8 text-xs bg-white dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800 rounded-lg placeholder:text-muted-foreground text-foreground shadow-none w-full outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/20 transition-all"
                            />
                            {search && (
                                <BareButton
                                    onClick={() => setSearch('')}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </BareButton>
                            )}
                        </div>

                        {search && (
                            <BareButton
                                onClick={() => setSearch('')}
                                className="text-[11px] text-rose-600 dark:text-rose-400 hover:text-rose-700 flex items-center gap-1 transition-colors font-medium cursor-pointer"
                            >
                                <X className="w-3 h-3" />
                                Limpar filtros
                            </BareButton>
                        )}
                    </div>

                    {/* Right: Mode Toggle + Create Tag */}
                    <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 shrink-0">
                        <SegmentedControl
                            size="sm"
                            layoutId="luneta-calc-mode"
                            value={calculationMode}
                            onChange={(val) => onCalculationModeChange(val as 'price' | 'margin')}
                            items={[
                                { id: 'price', label: 'Preço (R$)' },
                                { id: 'margin', label: 'Margem (%)' },
                            ]}
                        />

                        {/* Create Tag Dialog Button */}
                        <CreateTagDialog 
                            products={products} 
                            onTagUpdate={onTagUpdate}
                            trigger={
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-8 gap-1.5 px-3 text-xs font-medium rounded-lg cursor-pointer"
                                >
                                    <Tag className="w-3.5 h-3.5 text-muted-foreground" />
                                    Nova Tag
                                </Button>
                            }
                        />
                    </div>
                </div>

                <div className="hidden md:block w-full overflow-x-auto">
                <Table className="w-full min-w-[1076px] border-collapse text-left text-xs [&_th:not(:last-child)]:border-r [&_th:not(:last-child)]:border-border/70 [&_td:not(:last-child)]:border-r [&_td:not(:last-child)]:border-border/50">
                    <TableHeader>
                        <TableRow className="border-b border-border bg-muted/30 text-[11px] font-medium text-muted-foreground">
                            <TableHead className="min-w-[240px] px-3 py-3.5">
                                <div className="flex items-center gap-3.5">
                                    <span className="w-6 shrink-0" aria-hidden="true" />
                                    <BareButton
                                        onClick={() => handleSort('product')}
                                        className="flex items-center gap-1 font-medium transition-colors hover:text-foreground"
                                    >
                                        <span>Produto / SKU</span>
                                        <SortArrow active={sort.column === 'product'} direction={sort.direction} />
                                    </BareButton>
                                </div>
                            </TableHead>
                            <TableHead className="w-[120px] px-2 py-3.5">Tag</TableHead>
                            <TableHead className="w-[112px] px-3 py-3.5 text-left">
                                <BareButton onClick={() => handleSort('stock')} className="flex items-center gap-1 font-medium transition-colors hover:text-foreground">
                                    <span>Estoque</span>
                                    <SortArrow active={sort.column === 'stock'} direction={sort.direction} />
                                </BareButton>
                            </TableHead>
                            <TableHead className="w-[80px] px-2 py-3.5 text-left">
                                <BareButton onClick={() => handleSort('volume')} className="flex items-center gap-1 font-medium transition-colors hover:text-foreground">
                                    <span>Meta</span>
                                    <SortArrow active={sort.column === 'volume'} direction={sort.direction} />
                                </BareButton>
                            </TableHead>
                            <TableHead className="w-[144px] px-3 py-3.5 text-left">
                                <BareButton onClick={() => handleSort('progress')} className="flex items-center gap-1 font-medium transition-colors hover:text-foreground">
                                    <span>Progresso</span>
                                    <SortArrow active={sort.column === 'progress'} direction={sort.direction} />
                                </BareButton>
                            </TableHead>
                            <TableHead className="w-10 px-2 py-3.5" aria-label="Ações" />
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                    {processedProducts.map((product, pi) => {
                        const isExpanded = expandedRows.includes(product.sku)
                        const volumes = distributeVolume(product.targetVolume, periods.length)
                        const perf = performanceData?.products?.find(p => p.product_code?.trim() === product.sku?.trim())
                        const totalRealVol = perf?.periods.reduce((sum, p) => sum + (p.real_vol || 0), 0) || 0

                        return (
                            <React.Fragment key={product.materialId + pi}>
                                <ProductCompactRow 
                                    product={product} 
                                    productIndex={pi}
                                    isExpanded={isExpanded}
                                    onExpand={() => toggleRow(product.sku)}
                                    onRemove={onRemoveProduct}
                                    onVolumeChange={onVolumeChange}
                                    totalRealVol={totalRealVol}
                                    onTagUpdate={onTagUpdate}
                                    allTags={allTags}
                                />
                                
                                {isExpanded && (
                                    <TableRow className="hover:bg-transparent">
                                        <TableCell colSpan={6} className="border-r-0 p-0">
                                            <div className={cn(
                                                "border-t border-zinc-200/80 dark:border-zinc-800/80 pb-3 pt-0 sm:pb-4 animate-in slide-in-from-top-2 duration-300",
                                                "bg-zinc-50/40 dark:bg-zinc-900/20"
                                            )}>
                                                <Table className="w-full min-w-[1350px] table-fixed border-collapse text-left text-xs whitespace-nowrap [&_th:not(:last-child)]:border-r [&_th:not(:last-child)]:border-border/70 [&_td:not(:last-child)]:border-r [&_td:not(:last-child)]:border-border/50">
                                                    <TableHeader>
                                                        <TableRow className="border-b border-zinc-200/80 dark:border-zinc-800/80 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 bg-zinc-50/50 dark:bg-zinc-900/30">
                                                            <TableHead className="px-4 py-2.5">Período</TableHead>
                                                            <TableHead className="px-2 py-2.5 text-left w-16">Vendas</TableHead>
                                                            <TableHead className="px-2 py-2.5 text-left w-16">Meta</TableHead>
                                                            {calculationMode === 'margin' ? (
                                                                <>
                                                                    <TableHead className="px-4 py-2.5 text-left w-32">Margem Alvo</TableHead>
                                                                    <TableHead className="px-4 py-2.5 text-left w-32">Queda tolerada</TableHead>
                                                                    <TableHead className="w-20 px-3 py-2.5 text-left">Piso</TableHead>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <TableHead className="px-4 py-2.5 text-left w-32">Preço Alvo</TableHead>
                                                                    <TableHead className="px-4 py-2.5 text-left w-32">Queda tolerada</TableHead>
                                                                    <TableHead className="w-20 px-3 py-2.5 text-left">Piso</TableHead>
                                                                </>
                                                            )}
                                                            {marketplaces.map((marketplace) => (
                                                                <TableHead key={marketplace.id} scope="col" className="w-[120px] px-2 py-2.5 text-left font-medium" title={`${calculationMode === 'margin' ? 'Preço' : 'Margem'} · ${marketplace.displayName}`}>
                                                                    {marketplace.displayName}
                                                                </TableHead>
                                                            ))}
                                                        </TableRow>
                                                    </TableHeader>
                                                    <TableBody className="divide-y divide-zinc-200/60 dark:divide-zinc-800/60">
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
                                                                <TableRow 
                                                                    key={period.number} 
                                                                    className={cn(
                                                                        "hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors",
                                                                        isCurrent && "bg-indigo-500/8 dark:bg-indigo-500/12 font-medium"
                                                                    )}
                                                                >
                                                                    <TableCell className="px-4 py-2.5">
                                                                        <div className="flex items-center gap-2">
                                                                            <span className="font-medium text-foreground">
                                                                                {period.label.replace(' - ', ' até ')} (P{period.number})
                                                                            </span>
                                                                            {isCurrent && (
                                                                                <Badge variant="indigo" size="xs">
                                                                                    Atual
                                                                                </Badge>
                                                                            )}
                                                                        </div>
                                                                    </TableCell>
                                                                    <TableCell className="px-2 py-2.5 text-left">
                                                                        <div className="flex items-center justify-start gap-1.5">
                                                                            <span className="font-mono font-semibold tabular-nums text-foreground">{pPerf?.real_vol || 0}</span>
                                                                            {pPerf && (
                                                                                <div 
                                                                                    className="w-1.5 h-1.5 rounded-full shrink-0" 
                                                                                    style={{ backgroundColor: pPerf.status === 'success' ? '#10b981' : pPerf.status === 'danger' ? '#ef4444' : '#f59e0b' }} 
                                                                                />
                                                                            )}
                                                                        </div>
                                                                    </TableCell>
                                                                    <TableCell className="px-2 py-2.5 text-left font-mono tabular-nums font-medium text-muted-foreground">
                                                                        {planVol} un
                                                                    </TableCell>
                                                                    
                                                                    {calculationMode === 'margin' ? (
                                                                        <TableCell className="px-4 py-2">
                                                                            <div className="relative flex items-center max-w-[100px]">
                                                                                <Input 
                                                                                    type="number"
                                                                                    step="any"
                                                                                    value={targetMargin === 0 ? 0 : (targetMargin || '')}
                                                                                    onChange={(e) => onMarginChange(pi, wi, e.target.value === '' ? 0 : Number(e.target.value))}
                                                                                    className="w-full font-mono tabular-nums text-foreground font-semibold bg-white dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 rounded pr-6 pl-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-indigo-500/30 transition-colors text-left"
                                                                                />
                                                                                <span className="absolute right-2 text-[11px] font-semibold text-muted-foreground pointer-events-none">%</span>
                                                                            </div>
                                                                        </TableCell>
                                                                    ) : (
                                                                        <TableCell className="px-4 py-2">
                                                                            <div className="relative flex items-center max-w-[110px]">
                                                                                <span className="absolute left-2 text-[11px] font-semibold text-muted-foreground pointer-events-none">R$</span>
                                                                                <Input 
                                                                                    type="number"
                                                                                    step="any"
                                                                                    value={targetPrice === 0 ? 0 : (targetPrice || '')}
                                                                                    onChange={(e) => onTargetPriceChange(pi, wi, e.target.value === '' ? 0 : Number(e.target.value))}
                                                                                    className="w-full font-mono tabular-nums text-foreground font-semibold bg-white dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 rounded pl-7 pr-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-indigo-500/30 transition-colors text-left"
                                                                                />
                                                                            </div>
                                                                        </TableCell>
                                                                    )}
                                                                    
                                                                    <TableCell className="px-3 py-2">
                                                                        <div className="flex max-w-[120px] flex-col items-start gap-1">
                                                                            <div className="relative w-full">
                                                                                <Input
                                                                                    type="number"
                                                                                    step="any"
                                                                                    value={targetSpendMargin === 0 && !product.isSuggestedSpendMargin?.[wi] ? '' : targetSpendMargin}
                                                                                    placeholder={product.isSuggestedSpendMargin?.[wi] ? String(targetSpendMargin) : "0"}
                                                                                    onChange={(e) => onSpendMarginChange(pi, wi, e.target.value === '' ? 0 : Number(e.target.value))}
                                                                                    aria-label={`Queda tolerada da margem para ${period.label}`}
                                                                                    className={cn(
                                                                                        "w-full rounded border py-1.5 pl-2 pr-8 text-left font-mono font-semibold tabular-nums transition-colors focus:outline-none focus:ring-1 focus:ring-indigo-500/30",
                                                                                        product.isSuggestedSpendMargin?.[wi]
                                                                                            ? "text-indigo-600 dark:text-indigo-400 border-indigo-500/30 bg-indigo-500/5 dark:bg-indigo-500/10"
                                                                                            : "text-amber-600 dark:text-amber-400 bg-white dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800"
                                                                                    )}
                                                                                    title={`Redução tolerada sobre a margem alvo. Ex.: 20% alvo − 5 p.p. = piso de 15%.${product.isSuggestedSpendMargin?.[wi] ? ` Sugestão baseada em estratégia (${getProductStrategy(product.tags || [])}) e estoque.` : ''}`}
                                                                                />
                                                                                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-semibold text-muted-foreground">p.p.</span>
                                                                            </div>
                                                                        </div>
                                                                    </TableCell>

                                                                    <TableCell className="w-20 px-3 py-2 font-mono text-xs font-medium tabular-nums text-muted-foreground">
                                                                        {targetMargin > 0 ? `${finalMinMargin.toFixed(1).replace('.', ',')}%` : '—'}
                                                                    </TableCell>

                                                                    {marketplaces.map((marketplace) => {
                                                                        const price = calculatedPrices.find((item) => item.id === marketplace.id)
                                                                        const minPrice = calculatedMinPrices.find((item) => item.id === marketplace.id)
                                                                        const margin = calculatedMargins.find((item) => item.id === marketplace.id)
                                                                        return (
                                                                            <TableCell key={marketplace.id} className="w-[120px] p-0 align-middle">
                                                                                <BareButton
                                                                                    type="button"
                                                                                    onClick={() => setSimulatingPeriod({ productIndex: pi, periodIndex: wi, marketplaceId: marketplace.id, productName: product.name, sku: product.sku, weekNumber: period.number, volumeGoal: planVol, currentMargin: targetMargin, cost: product.cost, taxCredit: product.taxCredit || 0 })}
                                                                                    className="flex w-full h-full min-h-[44px] flex-col justify-center items-start gap-0 px-2 py-1.5 text-left text-xs hover:bg-zinc-100/70 dark:hover:bg-zinc-800/50 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-indigo-500"
                                                                                    aria-label={`Simular ${marketplace.name}, ${period.label}`}
                                                                                >
                                                                                    {calculationMode === 'margin' ? (
                                                                                        <>
                                                                                            <span className="text-xs font-mono font-semibold tabular-nums text-foreground">{price ? fmt.format(price.price) : '—'}</span>
                                                                                            {targetSpendMargin > 0 && minPrice && (
                                                                                                <span className="text-[11px] text-muted-foreground">Mín. <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400">{fmt.format(minPrice.price)}</span></span>
                                                                                            )}
                                                                                        </>
                                                                                    ) : (
                                                                                        <span className={cn('font-mono font-semibold tabular-nums', margin && margin.marginPct < finalMinMargin ? 'text-rose-600 dark:text-rose-400' : 'text-foreground')}>
                                                                                            {margin ? `${margin.marginPct.toFixed(1)}%` : '—'}
                                                                                        </span>
                                                                                    )}
                                                                                </BareButton>
                                                                            </TableCell>
                                                                        )
                                                                    })}
                                                                </TableRow>
                                                            )
                                                        })}
                                                    </TableBody>
                                                </Table>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                )}
                            </React.Fragment>
                        )
                    })}
                    </TableBody>
                </Table>
                </div>

                {/* Mobile Product Goal Cards */}
                <div className="md:hidden divide-y divide-border">
                    {processedProducts.length === 0 ? (
                        <div className="px-4 py-8 text-center text-xs text-muted-foreground">
                            Nenhum produto corresponde à busca.
                        </div>
                    ) : (
                        processedProducts.map((product, processedIdx) => {
                            const productIndex = products.indexOf(product)
                            const pi = productIndex >= 0 ? productIndex : processedIdx
                            const isExpanded = expandedRows.includes(product.sku)
                            const volumes = distributeVolume(product.targetVolume, periods.length)
                            const perf = performanceData?.products?.find(p => p.product_code?.trim() === product.sku?.trim())
                            const totalRealVol = perf?.periods.reduce((sum, p) => sum + (p.real_vol || 0), 0) || 0
                            const progressPct = product.targetVolume > 0 ? Math.round((totalRealVol / product.targetVolume) * 100) : 0

                            return (
                                <div key={`mob-${product.materialId}-${pi}`} className="p-3.5 space-y-3">
                                    {/* Card Header */}
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0 flex-1 space-y-1">
                                            <p className="text-xs font-semibold leading-snug text-foreground line-clamp-2">
                                                {product.name}
                                            </p>
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <Badge variant="zinc" size="xs" className="font-mono">
                                                    {product.sku}
                                                </Badge>
                                                <ProductTagEditor
                                                    tags={product.tags || []}
                                                    sku={product.sku}
                                                    onTagUpdate={onTagUpdate}
                                                    allTags={allTags}
                                                />
                                            </div>
                                        </div>
                                        <ParetoDelete
                                            severity="medium"
                                            open={mobileDeleteIdx === pi}
                                            onOpenChange={(open) => setMobileDeleteIdx(open ? pi : null)}
                                            onConfirm={() => {
                                                onRemoveProduct(pi)
                                                setMobileDeleteIdx(null)
                                            }}
                                            itemName="este produto da meta"
                                            title="Remover Produto?"
                                            trigger={
                                                <BareButton
                                                    type="button"
                                                    className="p-1.5 rounded-md text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
                                                    title="Excluir Produto"
                                                    aria-label={`Remover ${product.name}`}
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </BareButton>
                                            }
                                        />
                                    </div>

                                    {/* Metrics & Quick Target Volume Edit */}
                                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-border/60 bg-zinc-50/60 dark:bg-zinc-900/40 p-2.5">
                                        <div className="space-y-1.5 min-w-0">
                                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                                                <span className="font-mono tabular-nums text-foreground">
                                                    {product.stock} un
                                                </span>
                                                {product.coverageDays !== undefined && (
                                                    <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-muted-foreground">
                                                        <span className={cn(
                                                            "w-1.5 h-1.5 rounded-full shrink-0",
                                                            product.coverageDays < (product.leadTime || 45) * 0.5
                                                                ? "bg-rose-500"
                                                                : product.coverageDays > (product.leadTime || 45) * 1.5
                                                                    ? "bg-emerald-500"
                                                                    : "bg-amber-500"
                                                        )} />
                                                        <span>{product.coverageDays > 998 ? '+999d' : `${Math.round(product.coverageDays)}d`} cob.</span>
                                                    </span>
                                                )}
                                            </div>
                                            <div>
                                                <div className="mb-1 flex items-center justify-between font-mono text-[10px] text-muted-foreground">
                                                    <span className={cn("tabular-nums", totalRealVol > product.targetVolume ? "text-rose-600 dark:text-rose-400" : "text-foreground")}>
                                                        Realizado: {totalRealVol} / {product.targetVolume}
                                                    </span>
                                                    <span className="tabular-nums">{progressPct}%</span>
                                                </div>
                                                <div className="w-full h-1.5 bg-zinc-200/70 dark:bg-zinc-800 rounded-full overflow-hidden">
                                                    <div
                                                        className={cn(
                                                            "h-full transition-all duration-500 rounded-full",
                                                            totalRealVol > product.targetVolume ? "bg-rose-500" : "bg-emerald-500"
                                                        )}
                                                        style={{ width: `${Math.min((totalRealVol / Math.max(product.targetVolume, 1)) * 100, 100)}%` }}
                                                    />
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex flex-col items-end gap-1 shrink-0">
                                            <span className="text-[10px] font-medium text-muted-foreground">Meta mensal (un)</span>
                                            <Input
                                                type="number"
                                                step="any"
                                                size="sm"
                                                value={product.targetVolume === 0 ? 0 : (product.targetVolume || '')}
                                                onChange={(e) => onVolumeChange(pi, e.target.value === '' ? 0 : Number(e.target.value))}
                                                aria-label={`Meta mensal de ${product.name}`}
                                                className="h-8 w-20 text-center font-mono tabular-nums text-xs bg-white dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800 rounded-md px-2 text-foreground"
                                            />
                                        </div>
                                    </div>

                                    {/* Expand Toggle */}
                                    <BareButton
                                        type="button"
                                        onClick={() => toggleRow(product.sku)}
                                        aria-expanded={isExpanded}
                                        className="flex w-full items-center justify-between rounded-lg border border-border/70 bg-white dark:bg-[#18181b] px-3 py-2 text-xs font-medium text-foreground hover:bg-muted/40 transition-colors cursor-pointer"
                                    >
                                        <span>Ver períodos semanais ({periods.length})</span>
                                        {isExpanded ? <ChevronUp className="size-3.5 text-muted-foreground" /> : <ChevronDown className="size-3.5 text-muted-foreground" />}
                                    </BareButton>

                                    {/* Weekly Periods Accordion */}
                                    {isExpanded && (
                                        <div className="space-y-2.5 pt-1">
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
                                                    <div
                                                        key={period.number}
                                                        className={cn(
                                                            "rounded-lg border p-3 space-y-3",
                                                            isCurrent
                                                                ? "border-indigo-500/30 bg-indigo-500/[0.04] dark:bg-indigo-500/[0.08]"
                                                                : "border-border/80 bg-zinc-50/40 dark:bg-zinc-900/20"
                                                        )}
                                                    >
                                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                                            <div className="flex items-center gap-1.5">
                                                                <span className="text-xs font-semibold text-foreground">
                                                                    P{period.number} · {period.label}
                                                                </span>
                                                                {isCurrent && (
                                                                    <Badge variant="indigo" size="xs">Atual</Badge>
                                                                )}
                                                            </div>
                                                            <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums text-muted-foreground">
                                                                <span>
                                                                    Vendas: <strong className="text-foreground">{pPerf?.real_vol || 0}</strong> / Meta: {planVol} un
                                                                </span>
                                                            </div>
                                                        </div>

                                                        <div className="grid grid-cols-2 gap-2.5">
                                                            {calculationMode === 'margin' ? (
                                                                <label className="space-y-1 text-[11px] font-medium text-muted-foreground block">
                                                                    <span>Margem Alvo (%)</span>
                                                                    <div className="relative flex items-center">
                                                                        <Input
                                                                            type="number"
                                                                            step="any"
                                                                            size="sm"
                                                                            value={targetMargin === 0 ? 0 : (targetMargin || '')}
                                                                            onChange={(e) => onMarginChange(pi, wi, e.target.value === '' ? 0 : Number(e.target.value))}
                                                                            className="h-8 w-full font-mono tabular-nums text-foreground font-semibold bg-white dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800 rounded pr-6 pl-2 text-left"
                                                                        />
                                                                        <span className="absolute right-2 text-[11px] font-semibold text-muted-foreground pointer-events-none">%</span>
                                                                    </div>
                                                                </label>
                                                            ) : (
                                                                <label className="space-y-1 text-[11px] font-medium text-muted-foreground block">
                                                                    <span>Preço Alvo (R$)</span>
                                                                    <div className="relative flex items-center">
                                                                        <span className="absolute left-2 text-[11px] font-semibold text-muted-foreground pointer-events-none">R$</span>
                                                                        <Input
                                                                            type="number"
                                                                            step="any"
                                                                            size="sm"
                                                                            value={targetPrice === 0 ? 0 : (targetPrice || '')}
                                                                            onChange={(e) => onTargetPriceChange(pi, wi, e.target.value === '' ? 0 : Number(e.target.value))}
                                                                            className="h-8 w-full font-mono tabular-nums text-foreground font-semibold bg-white dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800 rounded pl-7 pr-2 text-left"
                                                                        />
                                                                    </div>
                                                                </label>
                                                            )}

                                                            <label className="space-y-1 text-[11px] font-medium text-muted-foreground block">
                                                                <span className="flex items-center justify-between gap-1">
                                                                    <span>Queda tolerada</span>
                                                                    <span className="font-mono text-[10px]">
                                                                        Piso: {targetMargin > 0 ? `${finalMinMargin.toFixed(1).replace('.', ',')}%` : '—'}
                                                                    </span>
                                                                </span>
                                                                <div className="relative flex items-center">
                                                                    <Input
                                                                        type="number"
                                                                        step="any"
                                                                        size="sm"
                                                                        value={targetSpendMargin === 0 && !product.isSuggestedSpendMargin?.[wi] ? '' : targetSpendMargin}
                                                                        placeholder={product.isSuggestedSpendMargin?.[wi] ? String(targetSpendMargin) : "0"}
                                                                        onChange={(e) => onSpendMarginChange(pi, wi, e.target.value === '' ? 0 : Number(e.target.value))}
                                                                        aria-label={`Queda tolerada da margem para ${period.label}`}
                                                                        className={cn(
                                                                            "h-8 w-full rounded border pl-2 pr-8 text-left font-mono font-semibold tabular-nums",
                                                                            product.isSuggestedSpendMargin?.[wi]
                                                                                ? "text-indigo-600 dark:text-indigo-400 border-indigo-500/30 bg-indigo-500/5 dark:bg-indigo-500/10"
                                                                                : "text-amber-600 dark:text-amber-400 bg-white dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800"
                                                                        )}
                                                                    />
                                                                    <span className="pointer-events-none absolute right-2 text-[10px] font-semibold text-muted-foreground">p.p.</span>
                                                                </div>
                                                            </label>
                                                        </div>

                                                        <div className="grid grid-cols-2 min-[420px]:grid-cols-3 gap-1.5 pt-1">
                                                            {marketplaces.map((marketplace) => {
                                                                const price = calculatedPrices.find((item) => item.id === marketplace.id)
                                                                const minPrice = calculatedMinPrices.find((item) => item.id === marketplace.id)
                                                                const margin = calculatedMargins.find((item) => item.id === marketplace.id)
                                                                return (
                                                                    <BareButton
                                                                        key={marketplace.id}
                                                                        type="button"
                                                                        onClick={() => setSimulatingPeriod({
                                                                            productIndex: pi,
                                                                            periodIndex: wi,
                                                                            marketplaceId: marketplace.id,
                                                                            productName: product.name,
                                                                            sku: product.sku,
                                                                            weekNumber: period.number,
                                                                            volumeGoal: planVol,
                                                                            currentMargin: targetMargin,
                                                                            cost: product.cost,
                                                                            taxCredit: product.taxCredit || 0,
                                                                        })}
                                                                        className="flex flex-col items-start justify-center rounded-md border border-border/70 bg-white dark:bg-[#131316] px-2.5 py-2 text-left hover:border-indigo-500/40 transition-colors cursor-pointer"
                                                                        aria-label={`Simular ${marketplace.name}, ${period.label}`}
                                                                    >
                                                                        <span className="text-[10px] font-medium text-muted-foreground truncate w-full">
                                                                            {marketplace.displayName}
                                                                        </span>
                                                                        {calculationMode === 'margin' ? (
                                                                            <>
                                                                                <span className="text-xs font-mono font-semibold tabular-nums text-foreground">
                                                                                    {price ? fmt.format(price.price) : '—'}
                                                                                </span>
                                                                                {targetSpendMargin > 0 && minPrice && (
                                                                                    <span className="text-[10px] text-muted-foreground">
                                                                                        Mín. <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400">{fmt.format(minPrice.price)}</span>
                                                                                    </span>
                                                                                )}
                                                                            </>
                                                                        ) : (
                                                                            <span className={cn(
                                                                                'text-xs font-mono font-semibold tabular-nums',
                                                                                margin && margin.marginPct < finalMinMargin ? 'text-rose-600 dark:text-rose-400' : 'text-foreground'
                                                                            )}>
                                                                                {margin ? `${margin.marginPct.toFixed(1)}%` : '—'}
                                                                            </span>
                                                                        )}
                                                                    </BareButton>
                                                                )
                                                            })}
                                                        </div>
                                                    </div>
                                                )
                                            })}
                                        </div>
                                    )}
                                </div>
                            )
                        })
                    )}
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
