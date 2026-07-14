import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { PurchaseItemCreate, createItem, PurchaseOrder, PurchaseItem } from "@/api/purchase";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { Package, Plus, Trash2, Zap, Wrench } from "lucide-react";

interface AddSparePartDialogProps {
    container: PurchaseOrder;
    productItem: PurchaseItem;
    allContainers?: PurchaseOrder[];
    onSuccess: () => void;
}

interface DistributionSlot {
    containerId: number;
    containerName: string;
    quantity: number;
    isNew: boolean;
}

interface SparePartRow {
    name: string;
    quantity: number;
    price?: number;
}

export function AddSparePartDialog({ container, productItem, allContainers = [], onSuccess }: AddSparePartDialogProps) {
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [showOverflow, setShowOverflow] = useState(false);
    const [overflowLoading, setOverflowLoading] = useState(false);
    const [distributionPlan, setDistributionPlan] = useState<DistributionSlot[]>([]);

    const targetContainer = container.id === -1 && allContainers.length > 0 ? allContainers[0] : container;

    const [spareParts, setSpareParts] = useState<SparePartRow[]>([{ name: "", quantity: 1, price: 0 }]);
    
    const [formData, setFormData] = useState<Partial<PurchaseItemCreate>>({
        product_code: productItem.product_code || "",
        voltage: undefined,
        quantity_per_carton: 1,
        carton_length: 0,
        carton_width: 0,
        carton_height: 0,
        carton_net_weight: 0,
        carton_gross_weight: 0,
        unit_exw: 0,
        unit_fob: 0,
        sale_price: 0,
    });

    const calculateCbm = () => {
        const cbm = (
            (Number(formData.carton_length) / 100) *
            (Number(formData.carton_width) / 100) *
            (Number(formData.carton_height) / 100)
        );
        return cbm;
    };

    const addPart = () => setSpareParts([...spareParts, { name: "", quantity: 1, price: 0 }]);
    const removePart = (index: number) => {
        if (spareParts.length > 1) {
            setSpareParts(spareParts.filter((_, i) => i !== index));
        }
    };
    const updatePart = (index: number, field: keyof SparePartRow, value: any) => {
        const newParts = [...spareParts];
        newParts[index] = { ...newParts[index], [field]: value };
        setSpareParts(newParts);
    };

    const buildDistributionPlan = (totalCartons: number, totalCbm: number) => {
        const plan: DistributionSlot[] = [];
        let remainingCartons = totalCartons;

        if (allContainers && allContainers.length > 0) {
            const startIdx = container.id === -1 ? 0 : allContainers.findIndex(c => c.id === container.id);
            if (startIdx !== -1) {
                for (let i = startIdx; i < allContainers.length && remainingCartons > 0; i++) {
                    const c = allContainers[i];
                    
                    const cbmPerCarton = formData.quantity_per_carton && formData.quantity_per_carton > 0
                        ? totalCbm / totalCartons
                        : 0;

                    const currentCbm = c.items?.reduce((acc, item) => acc + item.total_cbm, 0) || 0;
                    const maxCapacity = 68; // For a 40_hc - could be dynamic based on c.container_type
                    const availableCbm = maxCapacity - currentCbm;

                    const cartonsThatFit = Math.floor(availableCbm / cbmPerCarton);
                    const quantityToAssign = Math.min(remainingCartons, cartonsThatFit > 0 ? cartonsThatFit : remainingCartons); // Fallback if 0 CBM

                    if (quantityToAssign > 0 || totalCbm === 0) {
                        const toAssign = totalCbm === 0 ? remainingCartons : quantityToAssign;
                        plan.push({
                            containerId: c.id,
                            containerName: c.name,
                            quantity: toAssign,
                            isNew: false
                        });
                        remainingCartons -= toAssign;
                    }
                }
            }
        } else {
            plan.push({
                containerId: targetContainer.id,
                containerName: targetContainer.name,
                quantity: remainingCartons,
                isNew: false
            });
            remainingCartons = 0;
        }

        if (remainingCartons > 0) {
            plan.push({
                containerId: -1,
                containerName: `Container ${allContainers.length + 1} (Novo)`,
                quantity: remainingCartons,
                isNew: true
            });
        }
        
        return plan;
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        
        const totalQty = spareParts.reduce((acc, part) => acc + (Number(part.quantity) || 0), 0);
        if (totalQty <= 0) {
            toast.error("Adicione ao menos uma peça com quantidade válida.");
            return;
        }

        // Compute average unit exw from parts price
        const totalExw = spareParts.reduce((acc, part) => acc + ((Number(part.quantity) || 0) * (Number(part.price) || 0)), 0);
        const avgUnitExw = totalQty > 0 ? totalExw / totalQty : 0;
        
        const descText = spareParts.map(p => `${p.name.trim()}: ${p.quantity}pcs`).join("\n");
        const jsonParts = JSON.stringify(spareParts);
        
        const totalCartons = Math.ceil(totalQty / (Number(formData.quantity_per_carton) || 1));
        const totalCbm = totalCartons * calculateCbm();
        
        const plan = buildDistributionPlan(totalCartons, totalCbm);
        
        if (plan.length > 1 || plan[0].containerId !== targetContainer.id || plan[0].isNew) {
            setDistributionPlan(plan);
            setShowOverflow(true);
            return;
        }
        
        await executeSave({
            ...formData,
            product_name: "Spare parts",
            description: descText,
            quantity: totalQty,
            unit_exw: avgUnitExw,
            is_spare_part: true,
            spare_parts_json: jsonParts,
        });
    };

    const executeSave = async (payload: any) => {
        try {
            setLoading(true);
            await createItem(targetContainer.id, payload as PurchaseItemCreate);
            toast.success("Peças adicionadas com sucesso!");
            setOpen(false);
            onSuccess();
        } catch (error: any) {
            console.error("Error creating spare parts:", error);
            toast.error(error.message || "Erro ao adicionar peças.");
        } finally {
            setLoading(false);
        }
    };

    const handleConfirmOverflow = async () => {
        try {
            setOverflowLoading(true);
            
            const totalQty = spareParts.reduce((acc, part) => acc + (Number(part.quantity) || 0), 0);
            const totalExw = spareParts.reduce((acc, part) => acc + ((Number(part.quantity) || 0) * (Number(part.price) || 0)), 0);
            const avgUnitExw = totalQty > 0 ? totalExw / totalQty : 0;

            const descText = spareParts.map(p => `${p.name.trim()}: ${p.quantity}pcs`).join("\n");
            const jsonParts = JSON.stringify(spareParts);
            
            let remainingQty = totalQty;

            for (const slot of distributionPlan) {
                if (remainingQty <= 0) break;
                
                let targetId = slot.containerId;
                if (slot.isNew) {
                    toast.error("Criação automática de contêineres para peças ainda não implementada, avise o administrador.");
                    setOverflowLoading(false);
                    return;
                }
                
                const qPerCtn = Number(formData.quantity_per_carton) || 1;
                const slotQty = slot.quantity * qPerCtn;
                const qtyToSave = Math.min(slotQty, remainingQty);

                const payload = {
                    ...formData,
                    product_name: "Spare parts",
                    description: descText,
                    quantity: qtyToSave,
                    unit_exw: avgUnitExw,
                    is_spare_part: true,
                    spare_parts_json: jsonParts,
                };
                
                await createItem(targetId, payload as PurchaseItemCreate);
                remainingQty -= qtyToSave;
            }
            
            toast.success("Peças distribuídas com sucesso!");
            setOpen(false);
            setShowOverflow(false);
            onSuccess();
        } catch (error: any) {
            console.error("Error handling overflow:", error);
            toast.error(error.message || "Erro ao distribuir peças.");
        } finally {
            setOverflowLoading(false);
        }
    };

    return (
        <>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogTrigger asChild>
                    <div className="h-6 px-2 rounded bg-white border border-slate-200 flex items-center gap-1 text-[10px] font-semibold text-slate-400 hover:text-emerald-600 hover:border-emerald-300 transition-colors cursor-pointer">
                        <Wrench className="w-3 h-3" />
                        <span>Peças</span>
                    </div>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-xl">
                            <Wrench className="w-5 h-5 text-emerald-500" />
                            Peças de Reposição - {productItem.product_name}
                        </DialogTitle>
                    </DialogHeader>

                    <form onSubmit={handleSubmit} className="space-y-6 mt-4">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label>Voltagem</Label>
                                <Select
                                    value={formData.voltage}
                                    onValueChange={(val) => setFormData({ ...formData, voltage: val })}
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Selecione" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="127V">127V</SelectItem>
                                        <SelectItem value="220V">220V</SelectItem>
                                        <SelectItem value="BIVOLT">BIVOLT</SelectItem>
                                        <SelectItem value="N/A">N/A</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label>Product Code / SKU</Label>
                                <Input
                                    value={formData.product_code || ""}
                                    onChange={(e) => setFormData({ ...formData, product_code: e.target.value })}
                                    placeholder="Ex: RA311M"
                                />
                            </div>
                        </div>

                        <div className="space-y-4 border p-4 rounded-lg bg-slate-50">
                            <div className="flex items-center justify-between">
                                <Label className="text-base font-semibold">Peças</Label>
                                <Button type="button" variant="outline" size="sm" onClick={addPart}>
                                    <Plus className="w-4 h-4 mr-2" /> Adicionar Peça
                                </Button>
                            </div>
                            {spareParts.map((part, index) => (
                                <div key={index} className="flex gap-2 items-center">
                                    <div className="flex-1 space-y-1">
                                        <Label className="text-xs">Nome da Peça</Label>
                                        <Input
                                            value={part.name}
                                            onChange={(e) => updatePart(index, "name", e.target.value)}
                                            placeholder="Ex: Motor"
                                            required
                                        />
                                    </div>
                                    <div className="w-24 space-y-1">
                                        <Label className="text-xs">Qtd (pcs)</Label>
                                        <Input
                                            type="number"
                                            value={part.quantity}
                                            onChange={(e) => updatePart(index, "quantity", parseInt(e.target.value) || 0)}
                                            min="1"
                                            required
                                        />
                                    </div>
                                    <div className="w-24 space-y-1">
                                        <Label className="text-xs">Preço (US$)</Label>
                                        <Input
                                            type="number"
                                            step="0.01"
                                            value={part.price || ""}
                                            onChange={(e) => updatePart(index, "price", parseFloat(e.target.value) || 0)}
                                        />
                                    </div>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        className="mt-5 text-red-500 hover:text-red-700"
                                        onClick={() => removePart(index)}
                                        disabled={spareParts.length === 1}
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </Button>
                                </div>
                            ))}
                        </div>

                        <div className="grid grid-cols-4 gap-4">
                            <div className="space-y-2">
                                <Label>Qtd/Caixa</Label>
                                <Input
                                    type="number"
                                    value={formData.quantity_per_carton || ""}
                                    onChange={(e) => setFormData({ ...formData, quantity_per_carton: Number(e.target.value) })}
                                />
                            </div>
                            <div className="space-y-2">
                                <Label>Cx C. (cm)</Label>
                                <Input
                                    type="number"
                                    value={formData.carton_length || ""}
                                    onChange={(e) => setFormData({ ...formData, carton_length: Number(e.target.value) })}
                                />
                            </div>
                            <div className="space-y-2">
                                <Label>Cx L. (cm)</Label>
                                <Input
                                    type="number"
                                    value={formData.carton_width || ""}
                                    onChange={(e) => setFormData({ ...formData, carton_width: Number(e.target.value) })}
                                />
                            </div>
                            <div className="space-y-2">
                                <Label>Cx A. (cm)</Label>
                                <Input
                                    type="number"
                                    value={formData.carton_height || ""}
                                    onChange={(e) => setFormData({ ...formData, carton_height: Number(e.target.value) })}
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4 max-w-sm">
                            <div className="space-y-2">
                                <Label>Peso Liq/Cx (kg)</Label>
                                <Input
                                    type="number"
                                    value={formData.carton_net_weight || ""}
                                    onChange={(e) => setFormData({ ...formData, carton_net_weight: Number(e.target.value) })}
                                />
                            </div>
                            <div className="space-y-2">
                                <Label>Peso Bru/Cx (kg)</Label>
                                <Input
                                    type="number"
                                    value={formData.carton_gross_weight || ""}
                                    onChange={(e) => setFormData({ ...formData, carton_gross_weight: Number(e.target.value) })}
                                />
                            </div>
                        </div>

                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                                Cancelar
                            </Button>
                            <Button type="submit" disabled={loading} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                                {loading ? "Salvando..." : "Salvar Peças"}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
            
            <AlertDialog open={showOverflow} onOpenChange={setShowOverflow}>
                <AlertDialogContent className="sm:max-w-[500px]">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2">
                            <Zap className="w-5 h-5 text-amber-500" />
                            Transbordo Necessário
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-slate-600 space-y-4">
                            <p>
                                A quantidade total de caixas ultrapassa o espaço disponível neste contêiner. 
                                O sistema calculará a melhor distribuição para as caixas restantes.
                            </p>
                            
                            <div className="bg-slate-50 border rounded-lg p-3 space-y-2">
                                <p className="text-sm font-semibold text-slate-800 mb-2">Plano de Distribuição:</p>
                                {distributionPlan.map((slot, i) => (
                                    <div key={i} className="flex justify-between items-center text-sm">
                                        <div className="flex items-center gap-2">
                                            <Package className="w-4 h-4 text-slate-400" />
                                            <span className={slot.isNew ? "text-emerald-600 font-medium" : "text-slate-700"}>
                                                {slot.containerName}
                                            </span>
                                        </div>
                                        <span className="font-semibold">{slot.quantity} cx</span>
                                    </div>
                                ))}
                            </div>
                            <p className="text-sm text-slate-500">
                                Deseja confirmar e aplicar este plano de distribuição?
                            </p>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={overflowLoading}>Cancelar</AlertDialogCancel>
                        <Button 
                            onClick={handleConfirmOverflow} 
                            disabled={overflowLoading}
                            className="bg-amber-500 hover:bg-amber-600 text-white"
                        >
                            {overflowLoading ? "Distribuindo..." : "Confirmar Distribuição"}
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}
