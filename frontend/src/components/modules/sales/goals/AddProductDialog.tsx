'use client'

import { useState } from "react"
import { Plus, Check, Package, Search } from "lucide-react"
import { BareButton } from "@/components/ui/button"
import {
    Dialog, DialogContent, DialogDescription,
    DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { useFinancialConfigs } from "@/hooks/use-app-config"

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

const fieldClassName =
    "h-10 w-full rounded-lg border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] px-3 text-sm font-semibold tabular-nums text-[var(--aurora-ink)] outline-none transition-[border-color,box-shadow] duration-150 placeholder:font-normal placeholder:text-[var(--aurora-soft)] focus:border-[var(--aurora-purple)] focus:ring-[3px] focus:ring-[var(--aurora-tint)]"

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
            <DialogContent className="sm:max-w-lg gap-0 overflow-hidden rounded-2xl border border-[var(--aurora-line)] bg-[var(--aurora-panel)] p-0 text-[var(--aurora-ink)] shadow-xl shadow-black/10">
                <DialogHeader className="space-y-0 px-6 pt-6 pb-4">
                    <div className="flex items-start gap-3 pr-8">
                        <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--aurora-tint)] text-[var(--aurora-deep)]">
                            <Package className="size-[18px]" />
                        </span>
                        <div className="min-w-0 space-y-1">
                            <DialogTitle className="text-[17px] leading-tight font-semibold tracking-[-0.028em] text-[var(--aurora-ink)]">
                                Adicionar Produto à Meta
                            </DialogTitle>
                            <DialogDescription className="text-xs leading-relaxed text-[var(--aurora-muted)]">
                                Selecione um produto do inventário e defina o volume planejado para o mês.
                            </DialogDescription>
                        </div>
                    </div>
                </DialogHeader>

                <div className="space-y-5 px-6 pb-5">
                    <div className="w-full space-y-1.5">
                        <label
                            htmlFor="add-product-search"
                            className="block text-xs font-medium text-[var(--aurora-muted)]"
                        >
                            Produto
                        </label>
                        <div className="w-full overflow-hidden rounded-xl border border-[var(--aurora-line)] bg-[var(--aurora-panel)]">
                            <div className="flex items-center gap-2 border-b border-[var(--aurora-line)] bg-[var(--aurora-canvas)] px-3">
                                <Search className="size-4 shrink-0 text-[var(--aurora-muted)]" />
                                <input
                                    id="add-product-search"
                                    type="text"
                                    placeholder="Buscar por nome ou SKU..."
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    className="h-11 w-full min-w-0 border-0 bg-transparent p-0 text-[13px] text-[var(--aurora-ink)] outline-none placeholder:text-[var(--aurora-soft)] focus:ring-0"
                                />
                            </div>
                            <div className="max-h-[240px] space-y-0.5 overflow-y-auto p-1.5">
                                {filteredItems.length === 0 ? (
                                    <p className="py-8 text-center text-xs text-[var(--aurora-muted)]">
                                        Nenhum produto encontrado.
                                    </p>
                                ) : (
                                    filteredItems.map((item) => {
                                        const isSelected = selectedItem?.material_id === item.material_id
                                        return (
                                            <BareButton
                                                key={item.material_id}
                                                type="button"
                                                onClick={() => setSelectedItem(item)}
                                                className={cn(
                                                    "flex w-full cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2.5 text-left transition-colors",
                                                    isSelected
                                                        ? "bg-[var(--aurora-tint)]"
                                                        : "hover:bg-[var(--aurora-hover)]"
                                                )}
                                            >
                                                <span
                                                    className={cn(
                                                        "flex size-4 shrink-0 items-center justify-center rounded-[5px] border transition-colors",
                                                        isSelected
                                                            ? "border-[var(--aurora-purple)] bg-[var(--aurora-purple)] text-white dark:text-[#221a3a]"
                                                            : "border-[var(--aurora-line)] bg-[var(--aurora-canvas)]"
                                                    )}
                                                >
                                                    {isSelected && <Check className="size-3 text-current" strokeWidth={3} />}
                                                </span>
                                                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                                                    <span
                                                        className={cn(
                                                            "truncate text-[13px] leading-snug",
                                                            isSelected
                                                                ? "font-semibold text-[var(--aurora-deep)]"
                                                                : "font-medium text-[var(--aurora-ink)]"
                                                        )}
                                                    >
                                                        {item.product_name}
                                                    </span>
                                                    <span className="truncate text-[11px] text-[var(--aurora-muted)] tabular-nums">
                                                        SKU: {item.sku || "N/A"} · Estoque: {item.quantity} un · Custo: R$ {item.cost_price.toFixed(2)}
                                                    </span>
                                                </span>
                                            </BareButton>
                                        )
                                    })
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <label
                            htmlFor="add-product-target"
                            className="block text-xs font-medium text-[var(--aurora-muted)]"
                        >
                            Meta Mensal (unidades)
                        </label>
                        <input
                            id="add-product-target"
                            type="number"
                            min={1}
                            value={targetVolume}
                            onChange={(e) => setTargetVolume(Math.max(0, Number(e.target.value)))}
                            className={fieldClassName}
                        />
                    </div>

                    {selectedItem && (
                        <div className="space-y-1.5 rounded-xl border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] p-3.5 text-xs text-[var(--aurora-muted)] tabular-nums">
                            <p>
                                <strong className="font-medium text-[var(--aurora-ink)]">Custo unitário:</strong> R$ {selectedItem.cost_price.toFixed(2)}
                            </p>
                            <p>
                                <strong className="font-medium text-[var(--aurora-ink)]">Estoque atual:</strong> {selectedItem.quantity} un
                            </p>
                            <p>
                                <strong className="font-medium text-[var(--aurora-ink)]">Preço sugerido:</strong> R$ {((selectedItem.cost_price + logisticsVal) / safeDivisor).toFixed(2)} (20% margem líquida)
                            </p>
                        </div>
                    )}
                </div>

                <DialogFooter className="flex items-center justify-end gap-2 border-t border-[var(--aurora-line)] px-6 py-4">
                    <BareButton
                        type="button"
                        onClick={() => handleOpenChange(false)}
                        className="inline-flex h-9 cursor-pointer items-center justify-center rounded-lg px-3.5 text-[13px] font-medium text-[var(--aurora-muted)] transition-colors outline-none hover:bg-[var(--aurora-hover)] hover:text-[var(--aurora-ink)] focus-visible:ring-2 focus-visible:ring-[var(--aurora-tint)]"
                    >
                        Cancelar
                    </BareButton>
                    <BareButton
                        type="button"
                        onClick={handleAdd}
                        disabled={!selectedItem || targetVolume <= 0}
                        className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-[9px] bg-[var(--aurora-purple)] px-3.5 text-[13px] font-medium text-white transition-colors outline-none hover:bg-[var(--aurora-deep)] focus-visible:ring-2 focus-visible:ring-[var(--aurora-tint)] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-[var(--aurora-purple)] dark:text-[#221a3a]"
                    >
                        <Plus className="size-3.5" />
                        Adicionar
                    </BareButton>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
