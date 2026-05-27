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
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Package className="h-5 w-5 text-blue-600" />
                        Adicionar Produto à Meta
                    </DialogTitle>
                    <DialogDescription>
                        Selecione um produto do inventário e defina o volume mensal.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-2">
                    <div className="space-y-1.5 w-full">
                        <Label>Produto</Label>
                        {/* Inline search + list — no Popover/Portal needed */}
                        <div className="w-full rounded-md border border-input bg-white overflow-hidden">
                            <div className="flex items-center gap-2 px-3 border-b border-slate-100">
                                <Search className="h-4 w-4 shrink-0 text-slate-400" />
                                <input
                                    type="text"
                                    placeholder="Buscar por nome ou SKU..."
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    className="flex w-full py-2.5 text-sm bg-transparent outline-none placeholder:text-slate-400"
                                />
                            </div>
                            <div className="max-h-[200px] overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-slate-200 scrollbar-track-transparent">
                                {filteredItems.length === 0 ? (
                                    <p className="py-4 text-center text-sm text-muted-foreground">
                                        Nenhum produto encontrado.
                                    </p>
                                ) : (
                                    filteredItems.map((item) => (
                                        <button
                                            key={item.material_id}
                                            type="button"
                                            onClick={() => setSelectedItem(item)}
                                            className={cn(
                                                "flex items-center gap-2 w-full px-3 py-2 text-left text-sm transition-colors hover:bg-slate-50",
                                                selectedItem?.material_id === item.material_id && "bg-blue-50 hover:bg-blue-50"
                                            )}
                                        >
                                            <Check className={cn(
                                                "h-4 w-4 shrink-0 text-blue-600",
                                                selectedItem?.material_id === item.material_id ? "opacity-100" : "opacity-0"
                                            )} />
                                            <div className="flex flex-col min-w-0 flex-1">
                                                <span className="font-medium truncate">{item.product_name}</span>
                                                <span className="text-[10px] text-muted-foreground">
                                                    SKU: {item.sku || "N/A"} • Estoque: {item.quantity} un • Custo: R$ {item.cost_price.toFixed(2)}
                                                </span>
                                            </div>
                                        </button>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <Label>Meta Mensal (unidades)</Label>
                        <Input
                            type="number"
                            min={1}
                            value={targetVolume}
                            onChange={(e) => setTargetVolume(Math.max(0, Number(e.target.value)))}
                            className="bg-white"
                        />
                    </div>

                    {selectedItem && (
                        <div className="bg-slate-50 rounded-lg p-3 text-xs text-slate-600 space-y-1">
                            <p><strong>Custo unitário:</strong> R$ {selectedItem.cost_price.toFixed(2)}</p>
                            <p><strong>Estoque atual:</strong> {selectedItem.quantity} un</p>
                            <p><strong>Preço sugerido:</strong> R$ {((selectedItem.cost_price + logisticsVal) / safeDivisor).toFixed(2)} (20% margem líquida)</p>
                        </div>
                    )}
                </div>

                <DialogFooter>
                    <Button variant="outline" onClick={() => handleOpenChange(false)}>
                        Cancelar
                    </Button>
                    <Button
                        onClick={handleAdd}
                        disabled={!selectedItem || targetVolume <= 0}
                        className="bg-blue-600 hover:bg-blue-700"
                    >
                        <Plus className="h-4 w-4 mr-1" />
                        Adicionar
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
