'use client'

import { useState } from "react"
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

export function AddProductDialog({
    open, onOpenChange, inventory, existingIds, onAdd
}: AddProductDialogProps) {
    const [selectedItem, setSelectedItem] = useState<InventoryItem | null>(null)
    const [targetVolume, setTargetVolume] = useState(100)
    const [search, setSearch] = useState("")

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
                        <div className={styles.summary}>
                            <p>
                                <strong>Custo unitário:</strong> {formatCurrency(selectedItem.cost_price)}
                            </p>
                            <p>
                                <strong>Estoque atual:</strong> {selectedItem.quantity} un
                            </p>
                            <p>
                                <strong>Preço sugerido:</strong> {formatCurrency((selectedItem.cost_price + logisticsVal) / safeDivisor)} (20% margem líquida)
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
