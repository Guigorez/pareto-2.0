'use client'
import { Input } from "@/components/ui/input"

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import React, { useState, useRef, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import { CircleMinus, ChevronDown, Tag, X, Plus, Search, Check, Package } from "lucide-react"
import { AnimatePresence, motion, useReducedMotion, type Transition } from "framer-motion"
import { ProductThumbnail } from "@/components/ui/product-thumbnail"
import { useFinancialConfigs, useMarketplaceConfigs } from "@/hooks/use-app-config"
import {
    simulateChannelEconomics,
    type MarketplaceConfig,
} from "@/lib/marketplace-rules"
import { marketplaces, type GlobalConfigsShape, calcMarketplacePrices } from "./goal-utils"
import { ParetoDelete } from "@/components/ui/pareto-delete"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { BareButton } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { TagBadge, TagBadgeButton } from "@/components/ui/tag-badge"
import { SortArrow } from "@/components/ui/sort-arrow"
import { cn } from "@/lib/utils"
import styles from "./LunetaTable.module.css"

export interface LunetaProduct {
    materialId: string
    name: string
    sku: string
    imageUrl?: string | null
    stock: number
    cost: number
    taxCredit: number
    billedWeightKg?: number | null
    targetVolume: number
    weeklyTargetVolumes: number[]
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
    onWeeklyVolumeChange: (productIndex: number, periodIndex: number, value: number) => void
    onMarginChange: (productIndex: number, periodIndex: number, value: number) => void
    onSpendMarginChange: (productIndex: number, periodIndex: number, value: number) => void
    onTargetPriceChange: (productIndex: number, periodIndex: number, value: number) => void
    onRemoveProduct: (productIndex: number) => void
    performanceData?: { products: ProductPerformance[] } | null
    calculationMode: 'margin' | 'price'
    onCalculationModeChange: (mode: 'margin' | 'price') => void
    onTagUpdate?: (sku: string, tags: string[]) => void
    marketplaces?: Record<string, MarketplaceConfig>
    initialExpandedSku?: string | null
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
    // Paleta Aurora (novas tags) + chave legada preservada para tags já salvas.
    'bg-violet-500': '#7c3aed',
    'bg-indigo-500': '#6366f1',
    'bg-purple-500': '#6366f1',
    'bg-zinc-500': '#71717a',
}

// Chaves canônicas de canal usadas pela Margem Rápida (MarketplaceId).
const QUICK_MARGIN_CHANNEL_KEYS: Record<string, string> = {
    mgl: 'MAGALU',
    amz: 'AMAZON',
    ml: 'ML',
    sho: 'SHOPEE',
    site: 'SITE',
    tiktok: 'TIKTOK',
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
const intFmt = new Intl.NumberFormat('pt-BR')

const MONTH_ABBR = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

function formatPeriodRange(start?: string, end?: string): string | null {
    if (!start || !end) return null
    const startDay = start.slice(8, 10)
    const startMonth = Number(start.slice(5, 7))
    const endDay = end.slice(8, 10)
    const endMonth = Number(end.slice(5, 7))
    if (!startDay || !endDay || !startMonth || !endMonth) return null
    if (startMonth === endMonth) {
        return `${startDay} – ${endDay} ${MONTH_ABBR[startMonth - 1]}`
    }
    return `${startDay} ${MONTH_ABBR[startMonth - 1]} – ${endDay} ${MONTH_ABBR[endMonth - 1]}`
}

const formatPct1 = (value: number) => `${value.toFixed(1).replace('.', ',')}%`

const LUNETA_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]
const LUNETA_COLLAPSE_TRANSITION: Transition = { duration: 0.32, ease: LUNETA_EASE }
const LUNETA_CHEVRON_TRANSITION: Transition = { duration: 0.24, ease: LUNETA_EASE }
const LUNETA_REDUCED_EXIT = { height: 0, opacity: 0, transition: { duration: 0 } }

export function getMarginToneClass(marginPct: number, targetMargin: number, finalMinMargin: number): string {
    if (marginPct <= 0 || marginPct < 5) return styles.subMarketLoss
    const healthyTarget = targetMargin > 0 ? targetMargin : 15
    if (marginPct >= healthyTarget) return styles.subMarketGain
    if (marginPct < finalMinMargin) return styles.subMarketWarn
    return 'text-[var(--aurora-ink)]'
}

// distributeVolume e reconciliação semanal vivem em goal-utils



export function calcMarketplaceMargins(
    price: number,
    cost: number,
    taxCredit: number = 0,
    globalConfigs: GlobalConfigsShape,
    marketplaceConfigs: Record<string, MarketplaceConfig>,
    weightKg?: number | null
) {
    if (price <= 0) return marketplaces.map(mp => ({ ...mp, marginPct: 0 }))

    return marketplaces.map(mp => {
        const res = simulateChannelEconomics({
            price,
            volume: 1,
            cmv: cost,
            channel: mp.name,
            marketplaceConfigs,
            globalConfigs,
            taxCreditPerUnit: taxCredit,
            weightKg,
            adsRatePercent: globalConfigs.ads_percent || 0,
        })
        return { ...mp, marginPct: res.marginPct }
    })
}



interface ProductCompactRowProps {
    product: LunetaProduct
    productIndex: number
    isExpanded: boolean
    onToggleRow: (id: string) => void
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
    
    const tagSet = new Set(tags)
    const availableTags = allTags.filter(t => !tagSet.has(t))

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
                    <div className={cn(styles.popover, "absolute z-50 left-0 top-full mt-1.5 w-44 rounded-lg shadow-xl overflow-hidden p-1")}>
                        {availableTags.length === 0 ? (
                            <div className="px-2.5 py-2 text-[11px] text-[var(--aurora-muted)] text-center">Nenhuma tag disponível</div>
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

const ProductCompactRow = React.memo(function ProductCompactRow({ product, productIndex, isExpanded, onToggleRow, onRemove, onVolumeChange, totalRealVol, onTagUpdate, allTags }: ProductCompactRowProps) {
    const [deleteOpen, setDeleteOpen] = useState(false)
    const shouldReduceMotion = useReducedMotion()
    const targetVolume = product.targetVolume
    const completionPct = targetVolume > 0 ? Math.round((totalRealVol / targetVolume) * 100) : 0
    const isComplete = targetVolume > 0 && totalRealVol >= targetVolume
    const progressWidth = targetVolume > 0 ? Math.min((totalRealVol / targetVolume) * 100, 100) : 0

    return (
        <TableRow className={cn("group/row", styles.row, isExpanded && styles.rowExpanded)}>
            <TableCell className={cn(styles.td, "min-w-[260px]")}>
                <div className={styles.productRow}>
                <BareButton
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation()
                        onToggleRow(product.sku)
                    }}
                    className={styles.expandToggle}
                    title={isExpanded ? "Recolher semanas" : "Expandir semanas"}
                    aria-expanded={isExpanded}
                    aria-label={isExpanded ? `Recolher semanas de ${product.name}` : `Expandir semanas de ${product.name}`}
                >
                    <motion.span
                        className={styles.chevron}
                        animate={{ rotate: isExpanded ? 180 : 0 }}
                        transition={shouldReduceMotion ? { duration: 0 } : LUNETA_CHEVRON_TRANSITION}
                        aria-hidden="true"
                    >
                        <ChevronDown className="w-3.5 h-3.5" />
                    </motion.span>
                </BareButton>
                <BareButton
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation()
                        onToggleRow(product.sku)
                    }}
                    className={cn(styles.productCell, styles.productCellAction)}
                    title={isExpanded ? `Recolher semanas de ${product.name}` : `Expandir semanas de ${product.name}`}
                >
                    <ProductThumbnail
                        size="sm"
                        src={product.imageUrl ?? null}
                        alt={product.name}
                        className="size-9 rounded-[8px] border-0 bg-[#f3f1f7] dark:bg-white/[0.06]"
                        fallbackIcon={<Package className="size-4 text-[#9a94ab] stroke-[1.5]" />}
                    />
                    <span className={styles.productMeta}>
                        <b title={product.name}>{product.name}</b>
                        <small>{product.sku}</small>
                    </span>
                </BareButton>
                </div>
            </TableCell>

            <TableCell className={cn(styles.td, "w-[120px]")}>
                    <ProductTagEditor
                        tags={product.tags || []}
                        sku={product.sku}
                        onTagUpdate={onTagUpdate}
                        allTags={allTags}
                    />
            </TableCell>

            <TableCell
                    className={cn(styles.td, "w-[112px] text-left")}
                    title={`Vendas 30d: ${Math.round(product.salesPeriod || 0)} un | Cobertura: ${Math.round(product.coverageDays || 0)} dias`}
                >
                    <span className="whitespace-nowrap font-mono text-xs font-normal tabular-nums text-[var(--aurora-ink)]">
                        {product.stock} un
                    </span>
                    {product.coverageDays !== undefined && (
                        <span className="ml-1 inline-flex items-center gap-1 whitespace-nowrap font-mono text-[11px] tabular-nums text-[var(--aurora-muted)]">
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

            <TableCell className={cn(styles.td, "w-[124px]")}>
                    <div className={styles.numberBox}>
                        <span className={styles.numberBoxUnit}>un.</span>
                        <input
                            type="number"
                            step="any"
                            value={product.targetVolume === 0 ? 0 : (product.targetVolume || '')}
                            onChange={(e) => onVolumeChange(productIndex, e.target.value === '' ? 0 : Number(e.target.value))}
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`Meta mensal de ${product.name}`}
                            className={styles.numberBoxInput}
                        />
                    </div>
            </TableCell>

            <TableCell className={cn(styles.td, "w-[144px]")}>
                    <div className={styles.progressTop}>
                        <span className={styles.progressFigures}>
                            {intFmt.format(totalRealVol)}
                            <span className={styles.progressTarget}>/ {intFmt.format(targetVolume)}</span>
                        </span>
                        <span className={cn(styles.progressPct, isComplete ? styles.pctComplete : styles.pctPending)}>
                            {completionPct}%
                        </span>
                    </div>
                    <div className={styles.progressTrack}>
                        <div
                            className={cn(styles.progressFill, isComplete ? styles.fillComplete : styles.fillPending)}
                            style={{ width: `${progressWidth}%` }}
                        />
                    </div>
            </TableCell>

            <TableCell className={cn(styles.td, "w-10 text-center")} onClick={(e) => e.stopPropagation()}>
                    <ParetoDelete
                        severity="medium"
                        open={deleteOpen}
                        onOpenChange={setDeleteOpen}
                        onConfirm={() => onRemove(productIndex)}
                        itemName="este produto da meta"
                        title="Remover Produto?"
                        trigger={
                            <BareButton 
                                className="p-1.5 rounded-md text-[var(--aurora-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                title="Remover produto"
                            >
                                <CircleMinus className="w-4 h-4" strokeWidth={1.75} />
                            </BareButton>
                        }
                    />
            </TableCell>
        </TableRow>
    )
})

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
        { bg: 'bg-violet-500', name: 'Violeta' },
        { bg: 'bg-zinc-500', name: 'Cinza' },
    ]

    const productsBySku = useMemo(() => new Map(products.map(p => [p.sku, p])), [products])
    const selectedSkuSet = useMemo(() => new Set(selectedSkus), [selectedSkus])

    const handleSave = () => {
        const name = tagName.trim()
        if (!name || selectedSkus.length === 0) return
        
        const finalTag = selectedColor ? `${name}|${selectedColor}` : name;
        
        selectedSkus.forEach(sku => {
            const product = productsBySku.get(sku)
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

    const filteredProducts = useMemo(() => {
        const lowerSearch = search.toLowerCase()
        return products.filter(p => p.name.toLowerCase().includes(lowerSearch) || p.sku.toLowerCase().includes(lowerSearch))
    }, [products, search])

    const handleOpenChange = (nextOpen: boolean) => {
        setOpen(nextOpen)
        if (!nextOpen) {
            setTagName("")
            setSelectedColor("")
            setSelectedSkus([])
            setSearch("")
        }
    }

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogTrigger asChild>
                {trigger || (
                    <BareButton
                        type="button"
                        className={styles.plainButton}
                    >
                        <Tag className="w-3.5 h-3.5" />
                        Nova Tag
                    </BareButton>
                )}
            </DialogTrigger>
            <DialogContent
                showCloseButton={false}
                className={cn(styles.tagDialog, "gap-0 overflow-hidden p-0 sm:max-w-[540px] sm:p-0")}
            >
                <DialogHeader className={styles.tagDialogHead}>
                    <div className={styles.tagDialogHeadRow}>
                        <div className={styles.tagDialogHeading}>
                            <span className={styles.tagDialogMark} aria-hidden="true">
                                <Tag className="size-[17px]" />
                            </span>
                            <div className={styles.tagDialogTitles}>
                                <DialogTitle className={styles.tagDialogTitle}>
                                    Criar Nova Tag
                                </DialogTitle>
                                <DialogDescription className={styles.tagDialogSubtitle}>
                                    Nomeie, escolha uma cor e atribua aos produtos selecionados.
                                </DialogDescription>
                            </div>
                        </div>
                        <DialogClose asChild>
                            <BareButton
                                type="button"
                                className={styles.tagDialogClose}
                                aria-label="Fechar"
                                title="Fechar"
                            >
                                <X className="size-4" aria-hidden="true" />
                            </BareButton>
                        </DialogClose>
                    </div>
                </DialogHeader>

                <div className={styles.tagDialogBody}>
                    <div className={styles.tagField}>
                        <label htmlFor="create-tag-name" className={styles.tagLabel}>Nome da Tag</label>
                        <Input
                            id="create-tag-name"
                            type="text"
                            value={tagName}
                            onChange={e => setTagName(e.target.value)}
                            placeholder="Ex: Oferta Relâmpago"
                            className={cn(styles.tagInput, "w-full")}
                        />
                    </div>

                    <div className={styles.tagField}>
                        <div className={styles.tagLabelRow}>
                            <span className={styles.tagLabel}>Cor da Tag</span>
                            <span className={styles.tagOptional}>Opcional</span>
                        </div>
                        <div className={styles.tagSwatches} role="group" aria-label="Cor da tag">
                            {TAG_COLORS.map(c => {
                                const isSelected = selectedColor === c.bg
                                return (
                                    <BareButton
                                        key={c.bg}
                                        type="button"
                                        onClick={() => setSelectedColor(isSelected ? "" : c.bg)}
                                        className={cn(styles.tagSwatch, isSelected && styles.tagSwatchSelected)}
                                        style={{ backgroundColor: LUNETA_TAG_COLOR_VALUES[c.bg] }}
                                        title={c.name}
                                        aria-label={`Cor ${c.name}`}
                                        aria-pressed={isSelected}
                                    >
                                        {isSelected && (
                                            <Check className={styles.tagSwatchCheck} strokeWidth={2.75} aria-hidden="true" />
                                        )}
                                    </BareButton>
                                )
                            })}
                        </div>
                    </div>

                    <div className={styles.tagField}>
                        <div className={styles.tagLabelRow}>
                            <label htmlFor="create-tag-search" className={styles.tagLabel}>Selecione os Produtos</label>
                            <span className={cn(styles.tagCount, selectedSkus.length > 0 && styles.tagCountActive)}>
                                {selectedSkus.length} produtos selecionados
                            </span>
                        </div>
                        <div className={styles.tagProductPicker}>
                            <div className={styles.tagSearchRow}>
                                <Search className={styles.tagSearchIcon} aria-hidden="true" />
                                <input
                                    id="create-tag-search"
                                    type="text"
                                    placeholder="Buscar por nome ou SKU..."
                                    value={search}
                                    onChange={e => setSearch(e.target.value)}
                                    className={styles.tagSearchInput}
                                />
                                {search && (
                                    <BareButton
                                        type="button"
                                        onClick={() => setSearch("")}
                                        className={styles.tagSearchClear}
                                        aria-label="Limpar busca"
                                    >
                                        <X className="size-3.5" aria-hidden="true" />
                                    </BareButton>
                                )}
                            </div>
                            <div
                                className={styles.tagProductList}
                                role="listbox"
                                aria-label="Produtos"
                                aria-multiselectable="true"
                            >
                                {filteredProducts.length === 0 ? (
                                    <div className={styles.tagProductEmpty}>
                                        Nenhum produto encontrado.
                                    </div>
                                ) : (
                                    filteredProducts.map(p => {
                                        const isSelected = selectedSkuSet.has(p.sku)
                                        return (
                                            <BareButton
                                                key={p.sku}
                                                type="button"
                                                role="option"
                                                aria-selected={isSelected}
                                                onClick={() => toggleSku(p.sku)}
                                                className={cn(styles.tagProductRow, isSelected && styles.tagProductRowSelected)}
                                            >
                                                <span className={styles.tagProductCopy}>
                                                    <span className={styles.tagProductName}>{p.name}</span>
                                                    <span className={styles.tagProductSku}>{p.sku}</span>
                                                </span>
                                                <span className={cn(styles.tagCheckbox, isSelected && styles.tagCheckboxSelected)}>
                                                    {isSelected && (
                                                        <Check className="size-3" strokeWidth={3} aria-hidden="true" />
                                                    )}
                                                </span>
                                            </BareButton>
                                        )
                                    })
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                <DialogFooter className={styles.tagDialogFooter}>
                    <BareButton
                        type="button"
                        onClick={() => handleOpenChange(false)}
                        className={styles.tagCancelButton}
                    >
                        Cancelar
                    </BareButton>
                    <BareButton
                        type="button"
                        onClick={handleSave}
                        disabled={!tagName.trim() || selectedSkus.length === 0}
                        className={styles.tagSubmitButton}
                    >
                        <Plus className="size-3.5" aria-hidden="true" />
                        Criar e Atribuir Tag
                    </BareButton>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

export function LunetaTable({
    products, periods, currentPeriodNumber,
    onVolumeChange, onWeeklyVolumeChange, onMarginChange, onSpendMarginChange, onTargetPriceChange, onRemoveProduct,
    performanceData, calculationMode, onCalculationModeChange, onTagUpdate,
    initialExpandedSku,
}: LunetaTableProps) {
    const [expandedRows, setExpandedRows] = useState<string[]>(() => (initialExpandedSku ? [initialExpandedSku] : []))
    const [trackedInitialSku, setTrackedInitialSku] = useState<string | null | undefined>(initialExpandedSku)

    if (initialExpandedSku !== trackedInitialSku) {
        setTrackedInitialSku(initialExpandedSku)
        if (initialExpandedSku && !expandedRows.includes(initialExpandedSku)) {
            setExpandedRows(prev => [...prev, initialExpandedSku])
        }
    }
    const [mobileDeleteIdx, setMobileDeleteIdx] = useState<number | null>(null)
    const router = useRouter()
    const shouldReduceMotion = useReducedMotion()
    const configs = useFinancialConfigs()
    const { marketplaceConfigs } = useMarketplaceConfigs()

    const [search, setSearch] = useState("")
    const [sort, setSort] = useState<{ column: 'product' | 'volume' | 'stock' | 'progress' | null, direction: 'asc' | 'desc' }>({ column: null, direction: 'asc' })

    const openInQuickMargin = (sku: string, marketplaceId: string) => {
        const channel = QUICK_MARGIN_CHANNEL_KEYS[marketplaceId] ?? marketplaceId
        router.push(
            `/vendas/viabilidade-margem?sku=${encodeURIComponent(sku)}&channel=${encodeURIComponent(channel)}`
        )
    }

    const toggleRow = useCallback((id: string) => {
        setExpandedRows(prev =>
            prev.includes(id) ? prev.filter(r => r !== id) : [...prev, id]
        )
    }, [])

    const handleSort = (column: 'product' | 'volume' | 'stock' | 'progress') => {
        if (sort.column === column) {
            setSort({ column, direction: sort.direction === 'asc' ? 'desc' : 'asc' })
        } else {
            setSort({ column, direction: 'asc' })
        }
    }

    // Índices pré-computados: evitam .indexOf()/.find() O(N) dentro de sort e render.
    const indexBySku = useMemo(() => {
        const map = new Map<string, number>()
        products.forEach((product, index) => {
            if (!map.has(product.sku)) map.set(product.sku, index)
        })
        return map
    }, [products])

    const performanceBySku = useMemo(() => {
        const map = new Map<string, ProductPerformance>()
        for (const perf of performanceData?.products ?? []) {
            const key = perf.product_code?.trim()
            if (key && !map.has(key)) map.set(key, perf)
        }
        return map
    }, [performanceData])

    const progressBySku = useMemo(() => {
        const map = new Map<string, {
            totalRealVol: number
            periodByNumber: Map<number, ProductPerformance['periods'][number]>
        }>()
        for (const [sku, perf] of performanceBySku) {
            let totalRealVol = 0
            const periodByNumber = new Map<number, ProductPerformance['periods'][number]>()
            for (const periodPerf of perf.periods) {
                totalRealVol += periodPerf.real_vol || 0
                if (!periodByNumber.has(periodPerf.period)) periodByNumber.set(periodPerf.period, periodPerf)
            }
            map.set(sku, { totalRealVol, periodByNumber })
        }
        return map
    }, [performanceBySku])

    const expandedSkuSet = useMemo(() => new Set(expandedRows), [expandedRows])

    const rowHandlersRef = useRef({ onRemoveProduct, onVolumeChange, onTagUpdate })
    useEffect(() => {
        rowHandlersRef.current = { onRemoveProduct, onVolumeChange, onTagUpdate }
    }, [onRemoveProduct, onVolumeChange, onTagUpdate])
    const handleRowRemove = useCallback((index: number) => rowHandlersRef.current.onRemoveProduct(index), [])
    const handleRowVolumeChange = useCallback(
        (index: number, value: number) => rowHandlersRef.current.onVolumeChange(index, value),
        []
    )
    const handleRowTagUpdate = useCallback(
        (sku: string, tags: string[]) => rowHandlersRef.current.onTagUpdate?.(sku, tags),
        []
    )

    const processedProducts = useMemo(() => {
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
                    const aVol = progressBySku.get(a.sku?.trim() ?? '')?.totalRealVol ?? 0
                    const bVol = progressBySku.get(b.sku?.trim() ?? '')?.totalRealVol ?? 0
                    aVal = a.targetVolume > 0 ? (aVol / a.targetVolume) * 100 : 0
                    bVal = b.targetVolume > 0 ? (bVol / b.targetVolume) * 100 : 0
                }

                if (aVal < bVal) return sort.direction === 'asc' ? -1 : 1
                if (aVal > bVal) return sort.direction === 'asc' ? 1 : -1
                return 0
            })
        }

        return result
    }, [products, search, sort, progressBySku])

    const allTags = React.useMemo(() => {
        const tags = new Set<string>()
        products.forEach(p => p.tags?.forEach(t => tags.add(t)))
        return Array.from(tags).sort()
    }, [products])

    if (products.length === 0) return null

    return (
        <div className={styles.root}>
            {/* ── Cabeçalho editorial da seção ── */}
            <div className={styles.sectionHead}>
                <h3 className={styles.sectionTitle}>
                    Metas por produto
                    <span className={styles.count}>{processedProducts.length}</span>
                </h3>

                <div className={styles.toolbar}>
                    <div className={styles.searchWrap}>
                        <Search className={styles.searchIcon} aria-hidden="true" />
                        <Input
                            type="text"
                            placeholder="Buscar produto ou SKU"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className={styles.searchInput}
                        />
                        {search && (
                            <BareButton
                                type="button"
                                onClick={() => setSearch('')}
                                className={styles.clearSearch}
                                aria-label="Limpar busca"
                            >
                                <X className="w-3.5 h-3.5" />
                            </BareButton>
                        )}
                    </div>

                    <div className={styles.choice} role="group" aria-label="Modo de cálculo">
                        <BareButton
                            type="button"
                            aria-pressed={calculationMode === 'price'}
                            onClick={() => onCalculationModeChange('price')}
                            className={cn(styles.choiceButton, calculationMode === 'price' && styles.chosen)}
                        >
                            Preço (R$)
                        </BareButton>
                        <BareButton
                            type="button"
                            aria-pressed={calculationMode === 'margin'}
                            onClick={() => onCalculationModeChange('margin')}
                            className={cn(styles.choiceButton, calculationMode === 'margin' && styles.chosen)}
                        >
                            Margem (%)
                        </BareButton>
                    </div>

                    {/* Create Tag Dialog Button */}
                    <CreateTagDialog 
                        products={products} 
                        onTagUpdate={onTagUpdate}
                        trigger={
                            <BareButton
                                type="button"
                                className={styles.plainButton}
                            >
                                <Tag className="w-3.5 h-3.5" />
                                Nova Tag
                            </BareButton>
                        }
                    />
                </div>
            </div>

            <div className={cn("hidden md:block", styles.desktopTableWrap)}>
                <Table className={cn(styles.table, "w-full")}>
                    <TableHeader className={styles.thead}>
                        <TableRow className={styles.headRow}>
                            <TableHead className={cn(styles.th, "min-w-[260px]")}>
                                <div className={styles.productHead}>
                                    <span className={styles.productHeadSpacer} aria-hidden="true" />
                                    <BareButton
                                        onClick={() => handleSort('product')}
                                        className="flex items-center gap-1 font-medium"
                                    >
                                        <span>Produto / SKU</span>
                                        <SortArrow active={sort.column === 'product'} direction={sort.direction} />
                                    </BareButton>
                                </div>
                            </TableHead>
                            <TableHead className={cn(styles.th, "w-[120px]")}>Tag</TableHead>
                            <TableHead className={cn(styles.th, "w-[112px]")}>
                                <BareButton onClick={() => handleSort('stock')} className="flex items-center gap-1 font-medium">
                                    <span>Estoque</span>
                                    <SortArrow active={sort.column === 'stock'} direction={sort.direction} />
                                </BareButton>
                            </TableHead>
                            <TableHead className={cn(styles.th, "w-[124px]")}>
                                <BareButton onClick={() => handleSort('volume')} className="flex items-center gap-1 font-medium">
                                    <span>Meta</span>
                                    <SortArrow active={sort.column === 'volume'} direction={sort.direction} />
                                </BareButton>
                            </TableHead>
                            <TableHead className={cn(styles.th, "w-[144px]")}>
                                <BareButton onClick={() => handleSort('progress')} className="flex items-center gap-1 font-medium">
                                    <span>Progresso</span>
                                    <SortArrow active={sort.column === 'progress'} direction={sort.direction} />
                                </BareButton>
                            </TableHead>
                            <TableHead className={cn(styles.th, "w-10")} aria-label="Ações" />
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                    {processedProducts.map((product, processedIdx) => {
                        // Índice estável no array original: busca/ordenação não podem
                        // redirecionar edições e simulações para outra linha.
                        const productIndex = indexBySku.get(product.sku)
                        const pi = productIndex !== undefined ? productIndex : processedIdx
                        const isExpanded = expandedSkuSet.has(product.sku)
                        const skuKey = product.sku?.trim() ?? ''
                        const progress = progressBySku.get(skuKey)
                        const totalRealVol = progress?.totalRealVol ?? 0
                        const weeklyTotal = product.weeklyTargetVolumes?.reduce((sum, value) => sum + (Number(value) || 0), 0) ?? 0
                        const weeklyVolumes = periods.map((_, wi) => {
                            const value = Number(product.weeklyTargetVolumes?.[wi] ?? 0)
                            return Number.isFinite(value) ? value : 0
                        })
                        const totalUnits = weeklyVolumes.reduce((sum, value) => sum + value, 0)
                        const allZeroWeeks = periods.every((_, wi) => !(weeklyVolumes[wi] > 0))
                        let totalRevenue = 0
                        let totalProfit = 0
                        periods.forEach((_, wi) => {
                            const vol = weeklyVolumes[wi] ?? 0
                            const priceRaw = Number(product.weeklyTargetPrices?.[wi] ?? 0)
                            const marginRaw = Number(product.weeklyTargetMargins?.[wi] ?? 0)
                            const price = Number.isFinite(priceRaw) ? priceRaw : 0
                            const margin = Number.isFinite(marginRaw) ? marginRaw : 0
                            const revenue = vol * price
                            totalRevenue += revenue
                            totalProfit += (revenue * margin) / 100
                        })
                        const avgPrice = totalUnits > 0 ? totalRevenue / totalUnits : 0
                        const weightedMargin = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0

                        return (
                            <React.Fragment key={product.materialId + pi}>
                                <ProductCompactRow 
                                    product={product} 
                                    productIndex={pi}
                                    isExpanded={isExpanded}
                                    onToggleRow={toggleRow}
                                    onRemove={handleRowRemove}
                                    onVolumeChange={handleRowVolumeChange}
                                    totalRealVol={totalRealVol}
                                    onTagUpdate={handleRowTagUpdate}
                                    allTags={allTags}
                                />
                                
                                <AnimatePresence initial={false}>
                                    {isExpanded && (
                                    <TableRow key={`detail-${product.sku}`} className={styles.detailRow}>
                                        <TableCell colSpan={6} className={cn(styles.detailCell, "p-0")}>
                                            <motion.div
                                                className={styles.collapse}
                                                initial={shouldReduceMotion ? false : { height: 0, opacity: 0, y: -6 }}
                                                animate={{ height: "auto", opacity: 1, y: 0 }}
                                                exit={shouldReduceMotion ? LUNETA_REDUCED_EXIT : { height: 0, opacity: 0, y: -6 }}
                                                transition={shouldReduceMotion ? { duration: 0 } : LUNETA_COLLAPSE_TRANSITION}
                                            >
                                            <div className={styles.expandedPanel}>
                                                <div className={styles.expandedBody}>
                                                <div className={styles.expandedTotals}>
                                                    <div className={styles.expandedMetrics}>
                                                        <div className={styles.expandedMetric}>
                                                            <span className={styles.expandedMetricLabel}>Volume</span>
                                                            <strong className={styles.expandedMetricValue}>
                                                                {intFmt.format(totalUnits)} un.
                                                            </strong>
                                                        </div>
                                                        <div className={styles.expandedMetric}>
                                                            <span className={styles.expandedMetricLabel}>Receita prevista</span>
                                                            <strong className={styles.expandedMetricValue}>
                                                                {fmt.format(totalRevenue)}
                                                            </strong>
                                                        </div>
                                                        <div className={styles.expandedMetric}>
                                                            <span className={styles.expandedMetricLabel}>Preço médio</span>
                                                            <strong className={styles.expandedMetricValue}>
                                                                {fmt.format(avgPrice)}
                                                            </strong>
                                                        </div>
                                                        <div className={styles.expandedMetric}>
                                                            <span className={styles.expandedMetricLabel}>Margem prevista</span>
                                                            <strong className={styles.expandedMetricValue}>
                                                                {formatPct1(weightedMargin)}
                                                            </strong>
                                                        </div>
                                                    </div>
                                                    <div className={styles.expandedActions}>
                                                        <span className={styles.expandedSum}>
                                                            Soma:{' '}
                                                            <strong className={cn("font-semibold", weeklyTotal === product.targetVolume ? styles.expandedSumOk : styles.expandedSumWarn)}>
                                                                {weeklyTotal}
                                                            </strong>{' '}
                                                            / {product.targetVolume} un
                                                        </span>
                                                    </div>
                                                </div>
                                                <div className={styles.expandedAllocation}>
                                                    {periods.map((period, wi) => {
                                                        const vol = weeklyVolumes[wi] ?? 0
                                                        const flexValue = allZeroWeeks ? 1 : Math.max(vol, 0.001)
                                                        const sharePct = totalUnits > 0
                                                            ? formatPct1((vol * 100) / totalUnits)
                                                            : '—'
                                                        const mixPercent = Math.max(15, 100 - wi * 21)
                                                        return (
                                                            <div
                                                                key={period.number}
                                                                className={styles.expandedAllocationSlice}
                                                                style={{ flex: flexValue }}
                                                                title={`P${period.number} · ${intFmt.format(vol)} un.`}
                                                            >
                                                                <i
                                                                    style={{
                                                                        background: `color-mix(in srgb, var(--aurora-purple) ${mixPercent}%, #ff9763)`,
                                                                    }}
                                                                />
                                                                <b>P{period.number}</b> {sharePct}
                                                            </div>
                                                        )
                                                    })}
                                                </div>
                                                </div>
                                                <div className={styles.subTableScroll}>
                                                <Table className={cn(styles.subTable, "w-full table-fixed text-xs whitespace-nowrap")}>
                                                    <TableHeader className={styles.thead}>
                                                        <TableRow className={styles.subHeadRow}>
                                                            <TableHead className={cn(styles.subTh, "w-[168px] min-w-[168px]")}>Período</TableHead>
                                                            <TableHead className={cn(styles.subTh, "w-[56px]")}>Vendas</TableHead>
                                                            <TableHead className={cn(styles.subTh, "w-[88px]")}>Meta</TableHead>
                                                            {calculationMode === 'margin' ? (
                                                                <>
                                                                    <TableHead className={cn(styles.subTh, "w-[106px]")}>Margem Alvo</TableHead>
                                                                    <TableHead className={cn(styles.subTh, "w-[88px]")}>Queda tolerada</TableHead>
                                                                    <TableHead className={cn(styles.subTh, "w-[54px]")}>Piso</TableHead>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <TableHead className={cn(styles.subTh, "w-[106px]")}>Preço Alvo</TableHead>
                                                                    <TableHead className={cn(styles.subTh, "w-[88px]")}>Queda tolerada</TableHead>
                                                                    <TableHead className={cn(styles.subTh, "w-[54px]")}>Piso</TableHead>
                                                                </>
                                                            )}
                                                            {marketplaces.map((marketplace) => (
                                                                <TableHead key={marketplace.id} scope="col" className={cn(styles.subTh, "w-[68px] px-1.5")} title={`${calculationMode === 'margin' ? 'Preço' : 'Margem'} · ${marketplace.displayName}`}>
                                                                    {marketplace.displayName}
                                                                </TableHead>
                                                            ))}
                                                        </TableRow>
                                                    </TableHeader>
                                                    <TableBody className={styles.subBody}>
                                                        {periods.map((period, wi) => {
                                                            const isCurrent = period.number === currentPeriodNumber
                                                            const planVol = product.weeklyTargetVolumes?.[wi] ?? 0
                                                            const targetMargin = product.weeklyTargetMargins?.[wi] || 0
                                                            const targetSpendMargin = product.weeklySpendMargins?.[wi] || 0
                                                            const targetPrice = product.weeklyTargetPrices?.[wi] || 0
                                                            
                                                            const finalMinMargin = targetMargin - targetSpendMargin
                                                            
                                                            const calculatedPrices = calculationMode === 'margin' 
                                                                ? calcMarketplacePrices(targetMargin, product.cost, product.taxCredit, configs, marketplaceConfigs, product.billedWeightKg)
                                                                : []
                                                                
                                                            const calculatedMinPrices = calculationMode === 'margin' && targetSpendMargin > 0
                                                                ? calcMarketplacePrices(finalMinMargin, product.cost, product.taxCredit, configs, marketplaceConfigs, product.billedWeightKg)
                                                                : []
                                                                
                                                            const calculatedMargins = calculationMode === 'price'
                                                                ? calcMarketplaceMargins(targetPrice, product.cost, product.taxCredit, configs, marketplaceConfigs, product.billedWeightKg)
                                                                : []

                                                            const priceById = new Map(calculatedPrices.map((item) => [item.id, item]))
                                                            const minPriceById = new Map(calculatedMinPrices.map((item) => [item.id, item]))
                                                            const marginById = new Map(calculatedMargins.map((item) => [item.id, item]))
                                                            const pPerf = progress?.periodByNumber.get(period.number)

                                                            return (
                                                                <motion.tr
                                                                    key={period.number}
                                                                    className={cn(
                                                                        isCurrent && styles.subRowCurrent
                                                                    )}
                                                                    initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
                                                                    animate={{ opacity: 1, y: 0 }}
                                                                    transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.28, delay: 0.06 + Math.min(wi, 8) * 0.028, ease: LUNETA_EASE }}
                                                                >
                                                                    <TableCell className={cn(styles.subTd, "w-[168px] min-w-[168px] whitespace-nowrap")}>
                                                                        <div className={styles.weekIdentifier}>
                                                                            <b>P{period.number}</b>
                                                                            <span className={styles.weekDates}>
                                                                                {formatPeriodRange(period.start, period.end) ?? period.label.replace(' - ', ' – ')}
                                                                            </span>
                                                                            {isCurrent && (
                                                                                <span className={styles.currentBadge}>Atual</span>
                                                                            )}
                                                                        </div>
                                                                    </TableCell>
                                                                    <TableCell className={cn(styles.subTd, "w-[56px] text-left")}>
                                                                        <div className="flex items-center justify-start gap-1.5">
                                                                            <span className="font-mono font-semibold tabular-nums text-[var(--aurora-ink)]">{pPerf?.real_vol || 0}</span>
                                                                            {pPerf && (
                                                                                <div 
                                                                                    className="w-1.5 h-1.5 rounded-full shrink-0" 
                                                                                    style={{ backgroundColor: pPerf.status === 'success' ? '#10b981' : pPerf.status === 'danger' ? '#ef4444' : '#f59e0b' }} 
                                                                                />
                                                                            )}
                                                                        </div>
                                                                    </TableCell>
                                                                    <TableCell className={cn(styles.subTd, "w-[88px] text-left")}>
                                                                        <div className={cn(styles.numberBox, styles.subNumberBoxCompact)}>
                                                                            <span className={styles.numberBoxUnit}>un.</span>
                                                                            <input
                                                                                type="number"
                                                                                min={0}
                                                                                step="1"
                                                                                value={planVol === 0 ? 0 : planVol}
                                                                                onChange={(e) => onWeeklyVolumeChange(pi, wi, e.target.value === '' ? 0 : Number(e.target.value))}
                                                                                aria-label={`Meta semanal de ${product.name} em ${period.label}`}
                                                                                className={styles.numberBoxInput}
                                                                            />
                                                                        </div>
                                                                    </TableCell>
                                                                    
                                                                    {calculationMode === 'margin' ? (
                                                                        <TableCell className={cn(styles.subTd, "w-[106px] py-2")}>
                                                                            <div className={cn(styles.numberBox, styles.subNumberBox)}>
                                                                                <span className={styles.numberBoxUnit}>%</span>
                                                                                <input
                                                                                    type="number"
                                                                                    step="any"
                                                                                    value={targetMargin === 0 ? 0 : (targetMargin || '')}
                                                                                    onChange={(e) => onMarginChange(pi, wi, e.target.value === '' ? 0 : Number(e.target.value))}
                                                                                    aria-label={`Margem alvo de ${product.name} em ${period.label}`}
                                                                                    className={styles.numberBoxInput}
                                                                                />
                                                                            </div>
                                                                        </TableCell>
                                                                    ) : (
                                                                        <TableCell className={cn(styles.subTd, "w-[106px] py-2")}>
                                                                            <div className={cn(styles.numberBox, styles.subNumberBox)}>
                                                                                <span className={styles.numberBoxUnit}>R$</span>
                                                                                <input
                                                                                    type="number"
                                                                                    step="any"
                                                                                    value={targetPrice === 0 ? 0 : (targetPrice || '')}
                                                                                    onChange={(e) => onTargetPriceChange(pi, wi, e.target.value === '' ? 0 : Number(e.target.value))}
                                                                                    aria-label={`Preço alvo de ${product.name} em ${period.label}`}
                                                                                    className={styles.numberBoxInput}
                                                                                />
                                                                            </div>
                                                                        </TableCell>
                                                                    )}
                                                                    
                                                                    <TableCell className={cn(styles.subTd, "w-[88px] py-2")}>
                                                                        <div
                                                                            className={cn(
                                                                                styles.numberBox,
                                                                                styles.subNumberBoxCompact,
                                                                                product.isSuggestedSpendMargin?.[wi] && styles.numberBoxSuggested
                                                                            )}
                                                                            title={`Redução tolerada sobre a margem alvo. Ex.: 20% alvo − 5 p.p. = piso de 15%.${product.isSuggestedSpendMargin?.[wi] ? ` Sugestão baseada em estratégia (${getProductStrategy(product.tags || [])}) e estoque.` : ''}`}
                                                                        >
                                                                            <span className={styles.numberBoxUnit}>p.p.</span>
                                                                            <input
                                                                                type="number"
                                                                                step="any"
                                                                                value={targetSpendMargin === 0 && !product.isSuggestedSpendMargin?.[wi] ? '' : targetSpendMargin}
                                                                                placeholder={product.isSuggestedSpendMargin?.[wi] ? String(targetSpendMargin) : "0"}
                                                                                onChange={(e) => onSpendMarginChange(pi, wi, e.target.value === '' ? 0 : Number(e.target.value))}
                                                                                aria-label={`Queda tolerada da margem para ${period.label}`}
                                                                                className={cn(
                                                                                    styles.numberBoxInput,
                                                                                    !product.isSuggestedSpendMargin?.[wi] && "text-amber-600 dark:text-amber-400"
                                                                                )}
                                                                            />
                                                                        </div>
                                                                    </TableCell>

                                                                    <TableCell className={cn(styles.subTd, "w-[54px] font-mono text-xs font-medium tabular-nums text-[var(--aurora-muted)]")}>
                                                                        {targetMargin > 0 ? formatPct1(finalMinMargin) : '—'}
                                                                    </TableCell>

                                                                    {marketplaces.map((marketplace) => {
                                                                        const price = priceById.get(marketplace.id)
                                                                        const minPrice = minPriceById.get(marketplace.id)
                                                                        const margin = marginById.get(marketplace.id)
                                                                        return (
                                                                            <TableCell key={marketplace.id} className={cn(styles.subTd, styles.subTdFlush, "w-[68px] align-middle")}>
                                                                                <BareButton
                                                                                    type="button"
                                                                                    onClick={() => openInQuickMargin(product.sku, marketplace.id)}
                                                                                    className={cn(styles.subMarketButton, "flex w-full h-full min-h-[44px] flex-col justify-center items-start gap-0 px-1.5 py-1.5 text-left text-xs cursor-pointer focus-visible:outline-2 focus-visible:outline-violet-500")}
                                                                                    title="Abrir na Margem Rápida"
                                                                                    aria-label="Abrir na Margem Rápida"
                                                                                >
                                                                                    {calculationMode === 'margin' ? (
                                                                                        <>
                                                                                            <span className="text-xs font-mono font-semibold tabular-nums text-[var(--aurora-ink)]">{price ? fmt.format(price.price) : '—'}</span>
                                                                                            {targetSpendMargin > 0 && minPrice && (
                                                                                                <span className="text-[11px] text-[var(--aurora-muted)]">Mín. <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400">{fmt.format(minPrice.price)}</span></span>
                                                                                            )}
                                                                                        </>
                                                                                    ) : (
                                                                                        <span className={cn('font-mono font-semibold tabular-nums', margin ? getMarginToneClass(margin.marginPct, targetMargin, finalMinMargin) : 'text-[var(--aurora-ink)]')}>
                                                                                            {margin ? formatPct1(margin.marginPct) : '—'}
                                                                                        </span>
                                                                                    )}
                                                                                </BareButton>
                                                                            </TableCell>
                                                                        )
                                                                    })}
                                                                </motion.tr>
                                                            )
                                                        })}
                                                    </TableBody>
                                                </Table>
                                                </div>
                                            </div>
                                            </motion.div>
                                        </TableCell>
                                    </TableRow>
                                    )}
                                </AnimatePresence>
                            </React.Fragment>
                        )
                    })}
                    </TableBody>
                </Table>
                </div>

                {/* Mobile Product Goal Cards */}
                <div className={cn("md:hidden", styles.mobileList)}>
                    {processedProducts.length === 0 ? (
                        <div className="px-4 py-8 text-center text-xs text-[var(--aurora-muted)]">
                            Nenhum produto corresponde à busca.
                        </div>
                    ) : (
                        processedProducts.map((product, processedIdx) => {
                            const productIndex = indexBySku.get(product.sku)
                            const pi = productIndex !== undefined ? productIndex : processedIdx
                            const isExpanded = expandedSkuSet.has(product.sku)
                            const skuKey = product.sku?.trim() ?? ''
                            const progress = progressBySku.get(skuKey)
                            const totalRealVol = progress?.totalRealVol ?? 0
                            const progressPct = product.targetVolume > 0 ? Math.round((totalRealVol / product.targetVolume) * 100) : 0
                            const isMobileComplete = product.targetVolume > 0 && totalRealVol >= product.targetVolume
                            const mobileProgressWidth = product.targetVolume > 0 ? Math.min((totalRealVol / product.targetVolume) * 100, 100) : 0

                            return (
                                <div key={`mob-${product.materialId}-${pi}`} className="p-3.5 space-y-3">
                                    {/* Card Header */}
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0 flex-1 space-y-1">
                                            <p className="text-xs font-semibold leading-snug text-[var(--aurora-ink)] line-clamp-2">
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
                                                    className="p-1.5 rounded-md text-[var(--aurora-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
                                                    title="Remover produto"
                                                    aria-label={`Remover ${product.name}`}
                                                >
                                                    <CircleMinus className="w-4 h-4" strokeWidth={1.75} />
                                                </BareButton>
                                            }
                                        />
                                    </div>

                                    {/* Metrics & Quick Target Volume Edit */}
                                    <div className={cn(styles.mobileMetrics, "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-2.5")}>
                                        <div className="space-y-1.5 min-w-0">
                                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                                                <span className="font-mono tabular-nums text-[var(--aurora-ink)]">
                                                    {product.stock} un
                                                </span>
                                                {product.coverageDays !== undefined && (
                                                    <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-[var(--aurora-muted)]">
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
                                                <div className={styles.progressTop}>
                                                    <span className={styles.progressFigures}>
                                                        {intFmt.format(totalRealVol)}
                                                        <span className={styles.progressTarget}>/ {intFmt.format(product.targetVolume)}</span>
                                                    </span>
                                                    <span className={cn(styles.progressPct, isMobileComplete ? styles.pctComplete : styles.pctPending)}>
                                                        {progressPct}%
                                                    </span>
                                                </div>
                                                <div className={styles.progressTrack}>
                                                    <div
                                                        className={cn(styles.progressFill, isMobileComplete ? styles.fillComplete : styles.fillPending)}
                                                        style={{ width: `${mobileProgressWidth}%` }}
                                                    />
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex flex-col items-end gap-1 shrink-0">
                                            <span className="text-[10px] font-medium text-[var(--aurora-muted)]">Meta mensal (un)</span>
                                            <Input
                                                type="number"
                                                step="any"
                                                size="sm"
                                                value={product.targetVolume === 0 ? 0 : (product.targetVolume || '')}
                                                onChange={(e) => onVolumeChange(pi, e.target.value === '' ? 0 : Number(e.target.value))}
                                                aria-label={`Meta mensal de ${product.name}`}
                                                className={cn(styles.input, "h-8 w-20 text-center font-mono text-xs px-2")}
                                            />
                                        </div>
                                    </div>

                                    {/* Expand Toggle */}
                                    <BareButton
                                        type="button"
                                        onClick={() => toggleRow(product.sku)}
                                        aria-expanded={isExpanded}
                                        className="flex w-full items-center justify-between rounded-lg border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] px-3 py-2 text-xs font-medium text-[var(--aurora-ink)] hover:bg-[var(--aurora-hover)] transition-colors cursor-pointer"
                                    >
                                        <span>Ver períodos semanais ({periods.length})</span>
                                        <motion.span
                                            className={styles.chevron}
                                            animate={{ rotate: isExpanded ? 180 : 0 }}
                                            transition={shouldReduceMotion ? { duration: 0 } : LUNETA_CHEVRON_TRANSITION}
                                            aria-hidden="true"
                                        >
                                            <ChevronDown className="size-3.5 text-[var(--aurora-muted)]" />
                                        </motion.span>
                                    </BareButton>

                                    {/* Weekly Periods Accordion */}
                                    <AnimatePresence initial={false}>
                                    {isExpanded && (
                                        <motion.div
                                            key="mobile-weekly-periods"
                                            className={styles.collapse}
                                            initial={shouldReduceMotion ? false : { height: 0, opacity: 0, y: -6 }}
                                            animate={{ height: "auto", opacity: 1, y: 0 }}
                                            exit={shouldReduceMotion ? LUNETA_REDUCED_EXIT : { height: 0, opacity: 0, y: -6 }}
                                            transition={shouldReduceMotion ? { duration: 0 } : LUNETA_COLLAPSE_TRANSITION}
                                        >
                                        <div className="space-y-2.5 pt-1">
                                            {periods.map((period, wi) => {
                                                const isCurrent = period.number === currentPeriodNumber
                                                const planVol = product.weeklyTargetVolumes?.[wi] ?? 0
                                                const targetMargin = product.weeklyTargetMargins?.[wi] || 0
                                                const targetSpendMargin = product.weeklySpendMargins?.[wi] || 0
                                                const targetPrice = product.weeklyTargetPrices?.[wi] || 0
                                                const finalMinMargin = targetMargin - targetSpendMargin

                                                const calculatedPrices = calculationMode === 'margin'
                                                    ? calcMarketplacePrices(targetMargin, product.cost, product.taxCredit, configs, marketplaceConfigs, product.billedWeightKg)
                                                    : []
                                                const calculatedMinPrices = calculationMode === 'margin' && targetSpendMargin > 0
                                                    ? calcMarketplacePrices(finalMinMargin, product.cost, product.taxCredit, configs, marketplaceConfigs, product.billedWeightKg)
                                                    : []
                                                const calculatedMargins = calculationMode === 'price'
                                                    ? calcMarketplaceMargins(targetPrice, product.cost, product.taxCredit, configs, marketplaceConfigs, product.billedWeightKg)
                                                    : []
                                                const priceById = new Map(calculatedPrices.map((item) => [item.id, item]))
                                                const minPriceById = new Map(calculatedMinPrices.map((item) => [item.id, item]))
                                                const marginById = new Map(calculatedMargins.map((item) => [item.id, item]))
                                                const pPerf = progress?.periodByNumber.get(period.number)

                                                return (
                                                    <motion.div
                                                        key={period.number}
                                                        initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
                                                        animate={{ opacity: 1, y: 0 }}
                                                        transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.26, delay: 0.05 + Math.min(wi, 8) * 0.03, ease: LUNETA_EASE }}
                                                        className={cn(
                                                            "rounded-lg p-3 space-y-3",
                                                            styles.mobilePeriod,
                                                            isCurrent && styles.mobilePeriodCurrent
                                                        )}
                                                    >
                                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                                            <div className={styles.weekIdentifier}>
                                                                <b>P{period.number}</b>
                                                                <span className={styles.weekDates}>
                                                                    {formatPeriodRange(period.start, period.end) ?? period.label.replace(' - ', ' – ')}
                                                                </span>
                                                                {isCurrent && (
                                                                    <span className={styles.currentBadge}>Atual</span>
                                                                )}
                                                            </div>
                                                            <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums text-[var(--aurora-muted)]">
                                                                <span>
                                                                    Vendas: <strong className="text-[var(--aurora-ink)]">{pPerf?.real_vol || 0}</strong>
                                                                </span>
                                                                <label className="flex items-center gap-1">
                                                                    <span>Meta:</span>
                                                                    <span className="relative flex items-center">
                                                                        <Input
                                                                            type="number"
                                                                            min={0}
                                                                            step="1"
                                                                            size="sm"
                                                                            value={planVol === 0 ? 0 : planVol}
                                                                            onChange={(e) => onWeeklyVolumeChange(pi, wi, e.target.value === '' ? 0 : Number(e.target.value))}
                                                                            aria-label={`Meta semanal de ${product.name} em ${period.label}`}
                                                                            className={cn(styles.input, "h-7 w-16 pl-2 pr-5 text-left text-xs font-mono font-semibold")}
                                                                        />
                                                                        <span className="pointer-events-none absolute right-1.5 text-[10px] font-semibold text-[var(--aurora-muted)]">un</span>
                                                                    </span>
                                                                </label>
                                                            </div>
                                                        </div>

                                                        <div className="grid grid-cols-2 gap-2.5">
                                                            {calculationMode === 'margin' ? (
                                                                <label className="space-y-1 text-[11px] font-medium text-[var(--aurora-muted)] block">
                                                                    <span>Margem Alvo (%)</span>
                                                                    <div className="relative flex items-center">
                                                                        <Input
                                                                            type="number"
                                                                            step="any"
                                                                            size="sm"
                                                                            value={targetMargin === 0 ? 0 : (targetMargin || '')}
                                                                            onChange={(e) => onMarginChange(pi, wi, e.target.value === '' ? 0 : Number(e.target.value))}
                                                                            className={cn(styles.input, "h-8 w-full pr-6 pl-2 text-left text-xs font-mono font-semibold")}
                                                                        />
                                                                        <span className="absolute right-2 text-[11px] font-semibold text-[var(--aurora-muted)] pointer-events-none">%</span>
                                                                    </div>
                                                                </label>
                                                            ) : (
                                                                <label className="space-y-1 text-[11px] font-medium text-[var(--aurora-muted)] block">
                                                                    <span>Preço Alvo (R$)</span>
                                                                    <div className="relative flex items-center">
                                                                        <span className="absolute left-2 text-[11px] font-semibold text-[var(--aurora-muted)] pointer-events-none">R$</span>
                                                                        <Input
                                                                            type="number"
                                                                            step="any"
                                                                            size="sm"
                                                                            value={targetPrice === 0 ? 0 : (targetPrice || '')}
                                                                            onChange={(e) => onTargetPriceChange(pi, wi, e.target.value === '' ? 0 : Number(e.target.value))}
                                                                            className={cn(styles.input, "h-8 w-full pl-7 pr-2 text-left text-xs font-mono font-semibold")}
                                                                        />
                                                                    </div>
                                                                </label>
                                                            )}

                                                            <label className="space-y-1 text-[11px] font-medium text-[var(--aurora-muted)] block">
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
                                                                            styles.input,
                                                                            "h-8 w-full pl-2 pr-8 text-left text-xs font-mono font-semibold",
                                                                            product.isSuggestedSpendMargin?.[wi]
                                                                                ? styles.inputSuggested
                                                                                : "text-amber-600 dark:text-amber-400"
                                                                        )}
                                                                    />
                                                                    <span className="pointer-events-none absolute right-2 text-[10px] font-semibold text-[var(--aurora-muted)]">p.p.</span>
                                                                </div>
                                                            </label>
                                                        </div>

                                                        <div className="grid grid-cols-2 min-[420px]:grid-cols-3 gap-1.5 pt-1">
                                                            {marketplaces.map((marketplace) => {
                                                                const price = priceById.get(marketplace.id)
                                                                const minPrice = minPriceById.get(marketplace.id)
                                                                const margin = marginById.get(marketplace.id)
                                                                return (
                                                                    <BareButton
                                                                        key={marketplace.id}
                                                                        type="button"
                                                                        onClick={() => openInQuickMargin(product.sku, marketplace.id)}
                                                                        className={cn(styles.mobileMarketButton, "flex flex-col items-start justify-center rounded-md px-2.5 py-2 text-left cursor-pointer")}
                                                                        title="Abrir na Margem Rápida"
                                                                        aria-label="Abrir na Margem Rápida"
                                                                    >
                                                                        <span className="text-[10px] font-medium text-[var(--aurora-muted)] truncate w-full">
                                                                            {marketplace.displayName}
                                                                        </span>
                                                                        {calculationMode === 'margin' ? (
                                                                            <>
                                                                                <span className="text-xs font-mono font-semibold tabular-nums text-[var(--aurora-ink)]">
                                                                                    {price ? fmt.format(price.price) : '—'}
                                                                                </span>
                                                                                {targetSpendMargin > 0 && minPrice && (
                                                                                    <span className="text-[10px] text-[var(--aurora-muted)]">
                                                                                        Mín. <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400">{fmt.format(minPrice.price)}</span>
                                                                                    </span>
                                                                                )}
                                                                            </>
                                                                        ) : (
                                                                            <span className={cn(
                                                                                'text-xs font-mono font-semibold tabular-nums',
                                                                                margin ? getMarginToneClass(margin.marginPct, targetMargin, finalMinMargin) : 'text-[var(--aurora-ink)]'
                                                                            )}>
                                                                                {margin ? formatPct1(margin.marginPct) : '—'}
                                                                            </span>
                                                                        )}
                                                                    </BareButton>
                                                                )
                                                            })}
                                                        </div>
                                                    </motion.div>
                                                )
                                            })}
                                        </div>
                                        </motion.div>
                                    )}
                                    </AnimatePresence>
                                </div>
                            )
                        })
                    )}
                </div>
        </div>
    )
}
