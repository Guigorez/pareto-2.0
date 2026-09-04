'use client'

import { useState } from "react"
import { Plus, Check, Package, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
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
            <DialogContent className="sm:max-w-lg bg-card border border-border rounded-xl shadow-xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-base font-semibold text-foreground">
                        <Package className="h-4 w-4 text-primary" />
                        Adicionar Produto à Meta
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground">
                        Selecione um produto do inventário e defina o volume planejado para o mês.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-2">
                    <div className="space-y-1.5 w-full">
                        <Label className="text-xs font-medium text-muted-foreground">Produto</Label>
                        <div className="w-full rounded-lg border border-border bg-card overflow-hidden">
                            <div className="flex items-center gap-2 px-3 border-b border-border">
                                <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
                                <input
                                    type="text"
                                    placeholder="Buscar por nome ou SKU..."
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    className="flex w-full py-2 text-xs bg-transparent outline-none placeholder:text-muted-foreground text-foreground"
                                />
                            </div>
                            <div className="max-h-[190px] overflow-y-auto p-1 space-y-0.5">
                                {filteredItems.length === 0 ? (
                                    <p className="py-4 text-center text-xs text-muted-foreground">
                                        Nenhum produto encontrado.
                                    </p>
                                ) : (
                                    filteredItems.map((item) => {
                                        const isSelected = selectedItem?.material_id === item.material_id
                                        return (
                                            <button
                                                key={item.material_id}
                                                type="button"
                                                onClick={() => setSelectedItem(item)}
                                                className={cn(
                                                    "flex items-center gap-2.5 w-full px-2.5 py-1.5 rounded-md text-left text-xs transition-colors cursor-pointer",
                                                    isSelected ? "bg-muted text-foreground font-semibold" : "hover:bg-muted/50 text-foreground"
                                                )}
                                            >
                                                <div className={cn(
                                                    "w-4 h-4 shrink-0 rounded flex items-center justify-center border transition-colors",
                                                    isSelected ? "bg-foreground border-foreground text-background" : "border-border bg-background"
                                                )}>
                                                    {isSelected && <Check className="h-3 w-3 text-background" />}
                                                </div>
                                                <div className="flex flex-col min-w-0 flex-1">
                                                    <span className="font-medium truncate text-foreground">{item.product_name}</span>
                                                    <span className="text-[10px] text-muted-foreground font-mono mt-0.5">
                                                        SKU: {item.sku || "N/A"} • Estoque: {item.quantity} un • Custo: R$ {item.cost_price.toFixed(2)}
                                                    </span>
                                                </div>
                                            </button>
                                        )
                                    })
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <Label className="text-xs font-medium text-muted-foreground">Meta Mensal (unidades)</Label>
                        <Input
                            type="number"
                            min={1}
                            value={targetVolume}
                            onChange={(e) => setTargetVolume(Math.max(0, Number(e.target.value)))}
                            className="bg-background border-border text-foreground font-mono text-sm font-semibold rounded-lg focus-visible:ring-primary h-9"
                        />
                    </div>

                    {selectedItem && (
                        <div className="bg-muted/30 border border-border rounded-lg p-3 text-xs text-muted-foreground space-y-1 font-mono">
                            <p><strong className="text-foreground">Custo unitário:</strong> R$ {selectedItem.cost_price.toFixed(2)}</p>
                            <p><strong className="text-foreground">Estoque atual:</strong> {selectedItem.quantity} un</p>
                            <p><strong className="text-foreground">Preço sugerido:</strong> R$ {((selectedItem.cost_price + logisticsVal) / safeDivisor).toFixed(2)} (20% margem líquida)</p>
                        </div>
                    )}
                </div>

                <DialogFooter className="flex items-center justify-end gap-2 pt-4 border-t border-border mt-4">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleOpenChange(false)}
                        className="h-8 px-3 text-xs font-medium rounded-lg border-border hover:bg-muted/50 cursor-pointer"
                    >
                        Cancelar
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        onClick={handleAdd}
                        disabled={!selectedItem || targetVolume <= 0}
                        className="h-8 px-3.5 text-xs font-semibold rounded-lg bg-foreground text-background hover:bg-foreground/90 shadow-2xs gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        Adicionar
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
