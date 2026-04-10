import { useState, useEffect } from "react";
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
import { PurchaseItemCreate, createItem, fetchNcms, NcmTax, PurchaseOrder, createOrder } from "@/api/purchase";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { OperationInput } from "./OperationDetail";
import { usePurchaseConfigs } from '@/hooks/use-app-config';
import { Package, ArrowRight, Plus } from "lucide-react";

interface AddProductDialogProps {
    container: PurchaseOrder;
    allContainers?: PurchaseOrder[];
    onSuccess: () => void;
}

interface DistributionSlot {
    containerId: number;
    containerName: string;
    quantity: number;
    isNew: boolean;
}

export function AddProductDialog({ container, allContainers = [], onSuccess }: AddProductDialogProps) {
    const orderId = container.id;
    const purchaseConfigs = usePurchaseConfigs();

    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [ncms, setNcms] = useState<NcmTax[]>([]);

    const [showOverflow, setShowOverflow] = useState(false);
    const [overflowLoading, setOverflowLoading] = useState(false);
    const [distributionPlan, setDistributionPlan] = useState<DistributionSlot[]>([]);

    const [formData, setFormData] = useState<Partial<PurchaseItemCreate>>({
        product_name: "",
        photo_url: "",
        ncm_code: "",
        description: "",
        supplier: "",
        quantity: 0,
        unit_fob: 0,
        unit_exw: 0,
        quantity_per_carton: 1,
        carton_length: 0,
        carton_width: 0,
        carton_height: 0,
        carton_net_weight: 0,
        carton_gross_weight: 0,
        sale_price: 0,
    });

    useEffect(() => {
        if (open) {
            fetchNcms()
                .then(setNcms)
                .catch(err => {
                    console.error("Failed to fetch NCMs", err);
                    toast.error("Erro ao puxar lista de NCMs.", {
                        description: "Fale com o administrador ou tente mais tarde."
                    });
                });
        }
    }, [open]);

    const getMaxCapacity = () => {
        const type = container.operation?.container_type;
        const is20ft = type === "20' GP" || type === "20_dry";
        return is20ft ? purchaseConfigs.cbm_20dry : purchaseConfigs.cbm_40hc;
    };

    const calcCbmPerUnit = () => {
        const l = formData.carton_length || 0;
        const w = formData.carton_width || 0;
        const h = formData.carton_height || 0;
        const qpc = formData.quantity_per_carton || 1;
        // CBM of one carton, divided by units per carton = CBM per unit
        const cbmPerCarton = (l * w * h) / 1_000_000;
        return cbmPerCarton / qpc;
    };

    const buildDistributionPlan = (): DistributionSlot[] => {
        const maxCapacity = getMaxCapacity();
        const cbmPerUnit = calcCbmPerUnit();
        let remainingQty = formData.quantity || 0;
        const plan: DistributionSlot[] = [];

        if (cbmPerUnit <= 0 || remainingQty <= 0) return [];

        // 1. First, try to fill the current container
        const currentCbm = container.items?.reduce((acc, i) => acc + (i.total_cbm || 0), 0) || 0;
        const currentFree = Math.max(0, maxCapacity - currentCbm);
        const unitsThatFitHere = Math.floor(currentFree / cbmPerUnit);
        const unitsForCurrent = Math.min(remainingQty, unitsThatFitHere);

        if (unitsForCurrent > 0) {
            plan.push({
                containerId: container.id,
                containerName: container.name,
                quantity: unitsForCurrent,
                isNew: false,
            });
            remainingQty -= unitsForCurrent;
        }

        if (remainingQty <= 0) return plan;

        // 2. Try to fill other existing containers that have space
        const otherContainers = allContainers.filter(c => c.id !== container.id);
        for (const other of otherContainers) {
            if (remainingQty <= 0) break;
            const otherCbm = other.items?.reduce((acc, i) => acc + (i.total_cbm || 0), 0) || 0;
            const otherFree = Math.max(0, maxCapacity - otherCbm);
            const unitsThatFit = Math.floor(otherFree / cbmPerUnit);
            const unitsForThis = Math.min(remainingQty, unitsThatFit);

            if (unitsForThis > 0) {
                plan.push({
                    containerId: other.id,
                    containerName: other.name,
                    quantity: unitsForThis,
                    isNew: false,
                });
                remainingQty -= unitsForThis;
            }
        }

        // 3. Create new containers for what's left
        let newContainerIndex = 1;
        while (remainingQty > 0) {
            const unitsThatFit = Math.floor(maxCapacity / cbmPerUnit);
            const unitsForNew = Math.min(remainingQty, Math.max(unitsThatFit, 1));
            plan.push({
                containerId: -newContainerIndex,
                containerName: `Novo Contêiner #${newContainerIndex}`,
                quantity: unitsForNew,
                isNew: true,
            });
            remainingQty -= unitsForNew;
            newContainerIndex++;
        }

        return plan;
    };

    const handleInitialSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        const maxCapacity = getMaxCapacity();
        const currentCbm = container.items?.reduce((acc, i) => acc + (i.total_cbm || 0), 0) || 0;

        const l = formData.carton_length || 0;
        const w = formData.carton_width || 0;
        const h = formData.carton_height || 0;
        const q = formData.quantity || 0;
        const qpc = formData.quantity_per_carton || 1;
        const addedCbm = (l * w * h) / 1_000_000 * Math.ceil(q / qpc);

        if (currentCbm + addedCbm > maxCapacity) {
            const plan = buildDistributionPlan();
            setDistributionPlan(plan);
            setShowOverflow(true);
            return;
        }

        await executeSaveItem(orderId, formData.quantity || 0);
    };

    const executeSaveItem = async (targetContainerId: number, quantity: number) => {
        await createItem(targetContainerId, {
            ...formData,
            quantity,
            order_id: targetContainerId,
            unit_exw: formData.unit_fob,
        } as PurchaseItemCreate);
    };

    const resetForm = () => {
        setOpen(false);
        setShowOverflow(false);
        setDistributionPlan([]);
        setFormData({
            product_name: "",
            photo_url: "",
            ncm_code: "",
            description: "",
            supplier: "",
            quantity: 0,
            unit_fob: 0,
            unit_exw: 0,
            quantity_per_carton: 1,
            carton_length: 0,
            carton_width: 0,
            carton_height: 0,
            carton_net_weight: 0,
            carton_gross_weight: 0,
            sale_price: 0,
        });
    };

    const handleSmartDistribute = async () => {
        if (!container.operation_id) return;
        setOverflowLoading(true);
        setLoading(true);

        try {
            for (const slot of distributionPlan) {
                let targetId = slot.containerId;

                // Create new container if needed
                if (slot.isNew) {
                    const containerCount = allContainers.length + distributionPlan.filter(s => s.isNew && s.containerId > slot.containerId).length;
                    const newOrder = await createOrder({
                        name: `${container.name?.split('-CTN')[0] || 'IMP'}-CTN-Extra`,
                        status: 'planning',
                        exchange_rate: container.exchange_rate || 5.2,
                        operation_id: container.operation_id,
                    } as any);
                    targetId = newOrder.id;
                }

                await executeSaveItem(targetId, slot.quantity);
            }

            const totalSlots = distributionPlan.length;
            const newContainers = distributionPlan.filter(s => s.isNew).length;
            if (newContainers > 0) {
                toast.success(`Produto distribuído em ${totalSlots} contêiner${totalSlots > 1 ? 'es' : ''}!`, {
                    description: `${newContainers} novo${newContainers > 1 ? 's' : ''} contêiner${newContainers > 1 ? 'es' : ''} criado${newContainers > 1 ? 's' : ''} automaticamente.`
                });
            } else {
                toast.success(`Produto distribuído em ${totalSlots} contêiner${totalSlots > 1 ? 'es' : ''}!`);
            }

            resetForm();
            onSuccess();
        } catch (error) {
            console.error(error);
            toast.error("Erro ao distribuir produto.", {
                description: "Verifique os dados e tente novamente."
            });
        } finally {
            setOverflowLoading(false);
            setLoading(false);
        }
    };

    const handleSaveSimple = async () => {
        setLoading(true);
        setOverflowLoading(true);
        try {
            await executeSaveItem(orderId, formData.quantity || 0);
            toast.success("Produto adicionado com sucesso!");
            resetForm();
            onSuccess();
        } catch (error) {
            console.error(error);
            toast.error("Ocorreu um erro ao salvar o Produto.", {
                description: "Verifique os dados numéricos (ex: NCM Inexistente ou peso negativo)."
            });
        } finally {
            setLoading(false);
            setOverflowLoading(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button>Adicionar Produto</Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>Adicionar Produto ao Contêiner</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleInitialSubmit} className="grid gap-6 py-4">
                    {/* Linha 1: Nome e Foto */}
                    <div className="grid grid-cols-2 gap-4">
                        <div className="grid gap-2">
                            <Label htmlFor="name">Produto</Label>
                            <Input
                                id="name"
                                value={formData.product_name}
                                onChange={(e) => setFormData({ ...formData, product_name: e.target.value })}
                                placeholder="Nome do produto"
                                required
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="photo">Foto (URL)</Label>
                            <Input
                                id="photo"
                                value={formData.photo_url}
                                onChange={(e) => setFormData({ ...formData, photo_url: e.target.value })}
                                placeholder="https://..."
                            />
                        </div>
                    </div>

                    {/* Linha 2: NCM e Fabricante */}
                    <div className="grid grid-cols-2 gap-4">
                        <div className="grid gap-2">
                            <Label htmlFor="ncm">NCM</Label>
                            <Select
                                value={formData.ncm_code}
                                onValueChange={(v) => setFormData({ ...formData, ncm_code: v })}
                                required
                            >
                                <SelectTrigger id="ncm" className="w-full text-left">
                                    <SelectValue placeholder="Escolha..." />
                                </SelectTrigger>
                                <SelectContent>
                                    {ncms.length > 0 ? (
                                        ncms.map((ncm) => (
                                            <SelectItem key={ncm.id} value={ncm.ncm_code}>
                                                {ncm.ncm_code} {ncm.description ? `- ${ncm.description.substring(0, 30)}...` : ""}
                                            </SelectItem>
                                        ))
                                    ) : (
                                        <div className="p-2 text-xs text-muted-foreground">Nenhum NCM cadastrado</div>
                                    )}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="supplier">Fabricante (Exporter)</Label>
                            <Input
                                id="supplier"
                                value={formData.supplier}
                                onChange={(e) => setFormData({ ...formData, supplier: e.target.value })}
                                placeholder="Nome do fornecedor"
                            />
                        </div>
                    </div>

                    {/* Linha 3: Descrição */}
                    <div className="grid gap-2">
                        <Label htmlFor="description">Descrição</Label>
                        <Input
                            id="description"
                            value={formData.description}
                            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                            placeholder="Descrição detalhada"
                        />
                    </div>

                    {/* Linha 4: Quantidades e Preços Base */}
                    <div className="grid grid-cols-3 gap-4">
                        <div className="grid gap-2">
                            <Label htmlFor="quantity">Quantidade</Label>
                            <Input
                                id="quantity"
                                type="number"
                                value={formData.quantity}
                                onChange={(e) => setFormData({ ...formData, quantity: Number(e.target.value) })}
                                onFocus={(e) => e.target.select()}
                                required
                            />
                        </div>
                        <div className="grid gap-2">
                            <OperationInput
                                label="Preço FOB (US$)"
                                value={formData.unit_fob || 0}
                                onChange={(v) => setFormData({ ...formData, unit_fob: v })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="qtt_ctn">Qtd por Cartoon</Label>
                            <Input
                                id="qtt_ctn"
                                type="number"
                                value={formData.quantity_per_carton}
                                onChange={(e) => setFormData({ ...formData, quantity_per_carton: Number(e.target.value) })}
                                onFocus={(e) => e.target.select()}
                            />
                        </div>
                    </div>

                    {/* Linha 5: Dimensões Cartoon (L, W, H) */}
                    <div className="grid grid-cols-3 gap-4">
                        <div className="grid gap-2">
                            <Label htmlFor="ctn_l">CTN Length (cm)</Label>
                            <Input
                                id="ctn_l"
                                type="number"
                                value={formData.carton_length}
                                onChange={(e) => setFormData({ ...formData, carton_length: Number(e.target.value) })}
                                onFocus={(e) => e.target.select()}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="ctn_w">CTN Width (cm)</Label>
                            <Input
                                id="ctn_w"
                                type="number"
                                value={formData.carton_width}
                                onChange={(e) => setFormData({ ...formData, carton_width: Number(e.target.value) })}
                                onFocus={(e) => e.target.select()}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="ctn_h">CTN Height (cm)</Label>
                            <Input
                                id="ctn_h"
                                type="number"
                                value={formData.carton_height}
                                onChange={(e) => setFormData({ ...formData, carton_height: Number(e.target.value) })}
                                onFocus={(e) => e.target.select()}
                            />
                        </div>
                    </div>

                    {/* Linha 6: Pesos Cartoon (NW, GW) e Venda */}
                    <div className="grid grid-cols-3 gap-4">
                        <div className="grid gap-2">
                            <Label htmlFor="ctn_nw">CTN Net Weight (kg)</Label>
                            <Input
                                id="ctn_nw"
                                type="number"
                                value={formData.carton_net_weight}
                                onChange={(e) => setFormData({ ...formData, carton_net_weight: Number(e.target.value) })}
                                onFocus={(e) => e.target.select()}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="ctn_gw">CTN Gross Weight (kg)</Label>
                            <Input
                                id="ctn_gw"
                                type="number"
                                value={formData.carton_gross_weight}
                                onChange={(e) => setFormData({ ...formData, carton_gross_weight: Number(e.target.value) })}
                                onFocus={(e) => e.target.select()}
                            />
                        </div>
                        <div className="grid gap-2">
                            <OperationInput
                                label="Preço de Venda (R$)"
                                value={formData.sale_price || 0}
                                onChange={(v) => setFormData({ ...formData, sale_price: v })}
                            />
                        </div>
                    </div>

                    <DialogFooter>
                        <Button type="submit" disabled={loading} className="w-full sm:w-auto">
                            {loading ? "Salvando..." : "Salvar Produto"}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
            
            {/* Smart Distribution Dialog */}
            <AlertDialog open={showOverflow} onOpenChange={setShowOverflow}>
                <AlertDialogContent className="sm:max-w-[500px]">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2">
                            <Package className="w-5 h-5 text-blue-500" />
                            Distribuição Inteligente
                        </AlertDialogTitle>
                        <AlertDialogDescription asChild>
                            <div className="space-y-3">
                                <p>
                                    O produto <strong>{formData.product_name}</strong> ({formData.quantity} un.) 
                                    não cabe inteiro neste contêiner. O sistema vai distribuir automaticamente:
                                </p>
                                
                                <div className="bg-slate-50 rounded-lg border p-3 space-y-2">
                                    {distributionPlan.map((slot, i) => (
                                        <div key={i} className="flex items-center gap-2 text-sm">
                                            {slot.isNew ? (
                                                <Plus className="w-4 h-4 text-emerald-500 shrink-0" />
                                            ) : (
                                                <ArrowRight className="w-4 h-4 text-blue-500 shrink-0" />
                                            )}
                                            <span className="font-medium text-slate-700">
                                                {slot.quantity} un.
                                            </span>
                                            <ArrowRight className="w-3 h-3 text-slate-300 shrink-0" />
                                            <span className={slot.isNew ? "text-emerald-600 font-medium" : "text-slate-600"}>
                                                {slot.containerName}
                                                {slot.isNew && " (será criado)"}
                                            </span>
                                        </div>
                                    ))}
                                </div>

                                {distributionPlan.some(s => s.isNew) && (
                                    <p className="text-xs text-amber-600 font-medium">
                                        ⚠ {distributionPlan.filter(s => s.isNew).length} novo(s) contêiner(es) será(ão) criado(s) automaticamente.
                                    </p>
                                )}
                            </div>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="flex-col sm:flex-row gap-2 mt-4">
                        <AlertDialogCancel disabled={overflowLoading}>
                            Cancelar
                        </AlertDialogCancel>
                        <Button
                            disabled={overflowLoading}
                            onClick={handleSmartDistribute}
                            className="bg-blue-600 hover:bg-blue-700"
                        >
                            {overflowLoading ? "Distribuindo..." : "Confirmar Distribuição"}
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </Dialog >
    );
}
