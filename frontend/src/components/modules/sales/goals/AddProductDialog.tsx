'use client'

import { useEffect, useRef, useState } from "react"
import { Plus, Check, Package, Search } from "lucide-react"
import { BareButton } from "@/components/ui/button"
import {
    Dialog, DialogContent, DialogDescription,
    DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import { cn, formatCurrency } from "@/lib/utils"
import { useFinancialConfigs } from "@/hooks/use-app-config"
import styles from "./AddProductDialog.module.css"

interface InventoryItem {
    material_id: number
    product_name: string
    sku?: string
    quantity: number
    cost_price: number
}

interface AddProductDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    inventory: InventoryItem[]
    existingIds: string[]
    onAdd: (item: InventoryItem, targetVolume: number) => void
}

function prefersReducedMotionNow() {
    return typeof window !== 'undefined'
        && typeof window.matchMedia === 'function'
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function usePrefersReducedMotion() {
    const [reduced, setReduced] = useState(prefersReducedMotionNow)
    useEffect(() => {
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
        const query = window.matchMedia('(prefers-reduced-motion: reduce)')
        const sync = () => setReduced(query.matches)
        sync()
        query.addEventListener?.('change', sync)
        return () => query.removeEventListener?.('change', sync)
    }, [])
    return reduced
}

/** Resolve a curva cubic-bezier(0.22, 1, 0.36, 1) para um progresso linear em [0, 1]. */
function solveAddProductEase(x: number) {
    if (x <= 0) return 0
    if (x >= 1) return 1
    const x1 = 0.22
    const y1 = 1
    const x2 = 0.36
    const y2 = 1
    let low = 0
    let high = 1
    for (let i = 0; i < 14; i += 1) {
        const mid = (low + high) / 2
        const inv = 1 - mid
        const bx = 3 * inv * inv * mid * x1 + 3 * inv * mid * mid * x2 + mid * mid * mid
        if (bx < x) low = mid
        else high = mid
    }
    const t = (low + high) / 2
    const inv = 1 - t
    return 3 * inv * inv * t * y1 + 3 * inv * t * t * y2 + t * t * t
}

function useAnimatedNumber(target: number, reduced: boolean, duration = 360) {
    const safeTarget = Number.isFinite(target) ? target : 0
    const [display, setDisplay] = useState(safeTarget)
    const displayRef = useRef(safeTarget)
    const frameRef = useRef<number | null>(null)

    useEffect(() => {
        if (frameRef.current !== null) {
            cancelAnimationFrame(frameRef.current)
            frameRef.current = null
        }
        const from = displayRef.current
        if (reduced || from === safeTarget) {
            return
        }
        const start = performance.now()
        const step = (now: number) => {
            const elapsed = Math.min(1, (now - start) / duration)
            if (elapsed >= 1) {
                displayRef.current = safeTarget
                setDisplay(safeTarget)
                frameRef.current = null
                return
            }
            const next = from + (safeTarget - from) * solveAddProductEase(elapsed)
            displayRef.current = next
            setDisplay(next)
            frameRef.current = requestAnimationFrame(step)
        }
        frameRef.current = requestAnimationFrame(step)
        return () => {
            if (frameRef.current !== null) {
                cancelAnimationFrame(frameRef.current)
                frameRef.current = null
            }
        }
    }, [safeTarget, reduced, duration])

    return reduced ? safeTarget : display
}

export function AddProductDialog({
    open, onOpenChange, inventory, existingIds, onAdd
}: AddProductDialogProps) {
    const [selectedItem, setSelectedItem] = useState<InventoryItem | null>(null)
    const [targetVolume, setTargetVolume] = useState(100)
    const [search, setSearch] = useState("")
    const reducedMotion = usePrefersReducedMotion()

    const financialConfigs = useFinancialConfigs()
    const variableCostsRate =
        (financialConfigs.tax_percent +
         financialConfigs.commission_percent +
         financialConfigs.freight_percent +
         financialConfigs.ads_percent) / 100
    const targetMargin = 0.20 // 20%
    const divisor = 1 - variableCostsRate - targetMargin
    const safeDivisor = divisor > 0 ? divisor : 1
    const logisticsVal = (financialConfigs.logistics_fixed_per_order || 0) + (financialConfigs.logistics_fixed_per_item || 0)

    const availableItems = inventory.filter(
        item => !existingIds.includes(item.material_id.toString())
    )

    const filteredItems = availableItems.filter(item => {
        if (!search) return true
        const q = search.toLowerCase()
        return item.product_name.toLowerCase().includes(q) ||
            (item.sku && item.sku.toLowerCase().includes(q))
    })

    const suggestedPrice = selectedItem
        ? (selectedItem.cost_price + logisticsVal) / safeDivisor
        : 0
    const animatedSuggestedPrice = useAnimatedNumber(suggestedPrice, reducedMotion)

    const handleAdd = () => {
        if (!selectedItem || targetVolume <= 0) return
        onAdd(selectedItem, targetVolume)
        setSelectedItem(null)
        setTargetVolume(100)
        setSearch("")
    }

    const handleOpenChange = (v: boolean) => {
        if (!v) {
            setSelectedItem(null)
            setTargetVolume(100)
            setSearch("")
        }
        onOpenChange(v)
    }

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogContent
                className={styles.dialog}
                overlayClassName={styles.overlay}
            >
                <DialogHeader className={styles.header}>
                    <div className={styles.titleRow}>
                        <span className={styles.icon} aria-hidden="true">
                            <Package />
                        </span>
                        <div className={styles.titleBlock}>
                            <DialogTitle className={styles.title}>
                                Adicionar Produto à Meta
                            </DialogTitle>
                            <DialogDescription className={styles.description}>
                                Escolha um produto e defina a quantidade para o mês.
                            </DialogDescription>
                        </div>
                    </div>
                </DialogHeader>

                <div className={styles.body}>
                    <div className={styles.field}>
                        <label
                            htmlFor="add-product-search"
                            className={styles.label}
                        >
                            Produto
                        </label>
                        <div className={styles.productBox}>
                            <div className={styles.searchRow}>
                                <Search className={styles.searchIcon} aria-hidden="true" />
                                <input
                                    id="add-product-search"
                                    type="text"
                                    placeholder="Buscar por nome ou SKU..."
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    className={styles.searchInput}
                                />
                            </div>
                            <div
                                className={styles.list}
                                role="group"
                                aria-label="Produtos disponíveis"
                            >
                                {filteredItems.length === 0 ? (
                                    <p className={styles.empty}>
                                        Nenhum produto encontrado.
                                    </p>
                                ) : (
                                    filteredItems.map((item) => {
                                        const isSelected = selectedItem?.material_id === item.material_id
                                        return (
                                            <BareButton
                                                key={item.material_id}
                                                type="button"
                                                aria-pressed={isSelected}
                                                onClick={() => setSelectedItem(item)}
                                                className={cn(
                                                    styles.option,
                                                    isSelected && styles.optionSelected
                                                )}
                                            >
                                                <span
                                                    className={cn(
                                                        styles.check,
                                                        isSelected && styles.checkSelected
                                                    )}
                                                    aria-hidden="true"
                                                >
                                                    {isSelected && <Check strokeWidth={3} />}
                                                </span>
                                                <span className={styles.optionText}>
                                                    <span
                                                        className={cn(
                                                            styles.optionName,
                                                            isSelected && styles.optionNameSelected
                                                        )}
                                                    >
                                                        {item.product_name}
                                                    </span>
                                                    <span className={styles.optionMeta}>
                                                        SKU: {item.sku || "N/A"} · Estoque: {item.quantity} un · Custo: {formatCurrency(item.cost_price)}
                                                    </span>
                                                </span>
                                            </BareButton>
                                        )
                                    })
                                )}
                            </div>
                        </div>
                    </div>

                    <div className={styles.field}>
                        <label
                            htmlFor="add-product-target"
                            className={styles.label}
                        >
                            Meta Mensal (unidades)
                        </label>
                        <input
                            id="add-product-target"
                            type="number"
                            min={1}
                            value={targetVolume}
                            onChange={(e) => setTargetVolume(Math.max(0, Number(e.target.value)))}
                            className={styles.fieldInput}
                        />
                    </div>

                    {selectedItem && (
                        <div key={selectedItem.material_id} className={styles.summary}>
                            <p>
                                <strong>Custo unitário:</strong> {formatCurrency(selectedItem.cost_price)}
                            </p>
                            <p>
                                <strong>Estoque atual:</strong> {selectedItem.quantity} un
                            </p>
                            <p>
                                <strong>Preço sugerido:</strong> {formatCurrency(animatedSuggestedPrice)} (20% margem líquida)
                            </p>
                        </div>
                    )}
                </div>

                <DialogFooter className={styles.footer}>
                    <BareButton
                        type="button"
                        onClick={() => handleOpenChange(false)}
                        className={styles.buttonGhost}
                    >
                        Cancelar
                    </BareButton>
                    <BareButton
                        type="button"
                        onClick={handleAdd}
                        disabled={!selectedItem || targetVolume <= 0}
                        className={styles.buttonPrimary}
                    >
                        <Plus aria-hidden="true" />
                        Adicionar
                    </BareButton>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
