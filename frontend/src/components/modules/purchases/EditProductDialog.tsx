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
} from "@/components/ui/dialog";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { PurchaseItem, updateItem, PurchaseItemUpdate, fetchNcms, NcmTax, PurchaseItemVariantCreate, PurchaseOrder, createOrder } from "@/api/purchase";
import { getMoldFactories, MoldFactory } from "@/api/factory";
import { toast } from "sonner";
import { OperationInput } from "./OperationDetail";
import { usePurchaseConfigs } from '@/hooks/use-app-config';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface EditProductDialogProps {
    item: PurchaseItem | null;
    container: PurchaseOrder | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSuccess: () => void;
}

export function EditProductDialog({ item, container, open, onOpenChange, onSuccess }: EditProductDialogProps) {
    const purchaseConfigs = usePurchaseConfigs();
    
    const [loading, setLoading] = useState(false);
    const [ncms, setNcms] = useState<NcmTax[]>([]);
    const [moldFactories, setMoldFactories] = useState<MoldFactory[]>([]);

    const [showOverflow, setShowOverflow] = useState(false);
    const [overflowLoading, setOverflowLoading] = useState(false);

    const [formData, setFormData] = useState<Partial<PurchaseItem>>({});

    useEffect(() => {
        if (open) {
            if (item) {
                setFormData({ ...item });
            }
            
            // Load NCMs & Mold Factories
            fetchNcms()
                .then(setNcms)
                .catch((err) => {
                    console.error("Failed to fetch NCMs", err);
            });

            getMoldFactories()
                .then(setMoldFactories)
                .catch((err) => {
                    console.error("Failed to fetch mold factories", err);
                });
        }
    }, [open, item]);

    const updateVariant = (index: number, patch: Partial<PurchaseItem["variants"][number]>) => {
        const variants = [...(formData.variants || [])];
        variants[index] = { ...variants[index], ...patch };

        const totalQty = variants.reduce((sum, variant) => sum + (variant.quantity || 0), 0);
        const totalFob = variants.reduce((sum, variant) => sum + ((variant.quantity || 0) * (variant.fob_unit_price || 0)), 0);
        const totalSale = variants.reduce((sum, variant) => sum + ((variant.quantity || 0) * (variant.selling_price || 0)), 0);

        setFormData({
            ...formData,
            variants,
            quantity: totalQty,
            unit_fob: totalQty > 0 ? Number((totalFob / totalQty).toFixed(4)) : 0,
            sale_price: totalQty > 0 ? Number((totalSale / totalQty).toFixed(2)) : 0,
        });
    };

    const handleInitialSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!item || !container) return;

        const type = container.operation?.container_type;
        const is20ft = type === "20' GP" || type === "20_dry";
        const maxCapacity = is20ft ? purchaseConfigs.cbm_20dry : purchaseConfigs.cbm_40hc;
        const currentTotalCbm = container.items?.reduce((acc, i) => acc + (i.total_cbm || 0), 0) || 0;
        
        // Remove current item old CBM
        const currentCbmWithoutItem = currentTotalCbm - (item.total_cbm || 0);

        const l = formData.carton_length || 0;
        const w = formData.carton_width || 0;
        const h = formData.carton_height || 0;
        const q = formData.quantity || 0;
        const qpc = formData.quantity_per_carton || 1;
        const addedCbm = (l * w * h) / 1000000 * Math.ceil(q / qpc);

        if (currentCbmWithoutItem + addedCbm > maxCapacity) {
            setShowOverflow(true);
            return;
        }

        await executeSaveItem(item.order_id);
    };

    const executeSaveItem = async (targetContainerId: number) => {
        if (!item) return;
        setLoading(true);
        setOverflowLoading(true);
        try {
            await updateItem(item.order_id, item.id, {
                ...formData,
                order_id: targetContainerId,
                unit_fob: parseFloat(formData.unit_fob as any) || 0,
                unit_exw: parseFloat(formData.unit_fob as any) || 0,
                sale_price: parseFloat(formData.sale_price as any) || 0,
                carton_length: parseFloat(formData.carton_length as any) || 0,
                carton_width: parseFloat(formData.carton_width as any) || 0,
                carton_height: parseFloat(formData.carton_height as any) || 0,
                carton_net_weight: parseFloat(formData.carton_net_weight as any) || 0,
                carton_gross_weight: parseFloat(formData.carton_gross_weight as any) || 0,
                quantity_per_carton: parseInt(formData.quantity_per_carton as any) || 1,
            });
            toast.success("Produto atualizado com sucesso!");
            onOpenChange(false);
            setShowOverflow(false);
            onSuccess();
        } catch (error) {
            console.error(error);
            toast.error("Ocorreu um erro ao atualizar.", {
                description: "Verifique os dados numéricos (NCM / peso) e a conexão."
            });
        } finally {
            setLoading(false);
            setOverflowLoading(false);
        }
    };

    const handleCreateNewContainer = async () => {
        if (!container?.operation_id) return;
        setOverflowLoading(true);
        try {
            const newOrder = await createOrder({
                name: `Novo Contêiner Extra`,
                status: 'planning',
                exchange_rate: container.exchange_rate || 5.2,
                operation_id: container.operation_id,
            });

            await executeSaveItem(newOrder.id);
        } catch(error) {
             console.error(error);
             toast.error("Erro ao criar novo contêiner");
             setOverflowLoading(false);
        }
    };

    const handleSaveAnyway = async () => {
        if (!item) return;
        await executeSaveItem(item.order_id);
    };

    if (!item) return null;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>Editar Produto: {item.product_name}</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleInitialSubmit} className="grid gap-6 py-4">
                    {/* Linha 1: Nome, Código e Foto */}
                    <div className="grid grid-cols-5 gap-4">
                        <div className="grid gap-2 col-span-2">
                            <Label htmlFor="name">Produto</Label>
                            <Input
                                id="name"
                                value={formData.product_name || ""}
                                onChange={(e) => setFormData({ ...formData, product_name: e.target.value })}
                                required
                            />
                        </div>
                        <div className="grid gap-2 col-span-1">
                            <Label htmlFor="code">Código</Label>
                            <Input
                                id="code"
                                value={formData.product_code || ""}
                                onChange={(e) => setFormData({ ...formData, product_code: e.target.value })}
                                placeholder="Cód."
                            />
                        </div>
                        <div className="grid gap-2 col-span-2">
                            <Label htmlFor="photo">Foto (URL)</Label>
                            <Input
                                id="photo"
                                value={formData.photo_url || ""}
                                onChange={(e) => setFormData({ ...formData, photo_url: e.target.value })}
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
                                value={formData.supplier || ""}
                                onChange={(e) => setFormData({ ...formData, supplier: e.target.value })}
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="grid gap-2">
                            <Label htmlFor="mold_supplier" className="text-sm font-semibold text-slate-700">Fabricante do Molde (Opcional)</Label>
                            <Select
                                value={formData.mold_supplier || "none"}
                                onValueChange={(v) => setFormData({ ...formData, mold_supplier: v === "none" ? undefined : v })}
                            >
                                <SelectTrigger id="mold_supplier" className="w-full text-left">
                                    <SelectValue placeholder="Selecione..." />
                                </SelectTrigger>
                                <SelectContent usePortal={false}>
                                    <SelectItem value="none">Nenhum</SelectItem>
                                    {moldFactories.map(f => (
                                        <SelectItem key={f.id} value={f.name}>{f.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    {/* Linha 3: Descrição */}
                    <div className="grid gap-2">
                        <Label htmlFor="description">Descrição</Label>
                        <Input
                            id="description"
                            value={formData.description || ""}
                            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                        />
                    </div>

                    {/* Linha 4: Quantidades e Precos Base */}
                    {formData.voltage_mode === "dual" && formData.variants && formData.variants.length > 0 ? (
                        <div className="border border-amber-200 rounded-lg p-4 space-y-4 bg-amber-50/30">
                            <div className="flex items-center justify-between border-b border-amber-200 pb-2">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600">Variantes por Voltagem</span>
                                <span className="text-xs text-slate-500">
                                    Total: <strong>{formData.quantity || 0}</strong> un.
                                </span>
                            </div>

                            {formData.variants.map((variant, index) => (
                                <div key={variant.id || variant.voltage || index} className="grid grid-cols-4 gap-3 items-end">
                                    <div className="flex items-center">
                                        <span className="text-xs font-bold text-slate-700 bg-white border border-amber-200 px-2 py-1 rounded">
                                            {variant.voltage}
                                        </span>
                                    </div>
                                    <div className="grid gap-1">
                                        <Label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Quantidade</Label>
                                        <Input
                                            type="number"
                                            value={(variant.quantity || 0) === 0 ? "" : (variant.quantity || 0)}
                                            placeholder="0"
                                            onChange={(e) => updateVariant(index, { quantity: Number(e.target.value) })}
                                            onFocus={(e) => e.target.select()}
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">FOB (US$)</Label>
                                        <OperationInput
                                            label=""
                                            value={variant.fob_unit_price || 0}
                                            onChange={(v) => updateVariant(index, { fob_unit_price: v })}
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Venda (R$)</Label>
                                        <OperationInput
                                            label=""
                                            value={variant.selling_price || 0}
                                            onChange={(v) => updateVariant(index, { selling_price: v })}
                                        />
                                    </div>
                                </div>
                            ))}

                            <div className="grid grid-cols-3 gap-4 pt-2 border-t border-amber-200">
                                <div className="grid gap-2">
                                    <Label htmlFor="qtt_ctn">Qtd por Cartoon</Label>
                                    <Input
                                        id="qtt_ctn"
                                        type="number"
                                        value={formData.quantity_per_carton === 0 ? "" : formData.quantity_per_carton}
                                        placeholder="0"
                                        onChange={(e) => setFormData({ ...formData, quantity_per_carton: Number(e.target.value) })}
                                        onFocus={(e) => e.target.select()}
                                    />
                                </div>
                                <div className="grid gap-1 text-xs text-slate-500">
                                    <span className="font-semibold text-slate-600">FOB medio</span>
                                    <span className="font-mono">${(formData.unit_fob || 0).toFixed(2)}</span>
                                </div>
                                <div className="grid gap-1 text-xs text-slate-500">
                                    <span className="font-semibold text-slate-600">Venda media</span>
                                    <span className="font-mono">R$ {(formData.sale_price || 0).toFixed(2)}</span>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="grid grid-cols-3 gap-4">
                            <div className="grid gap-2">
                                <Label htmlFor="quantity">Quantidade</Label>
                                <Input
                                    id="quantity"
                                    type="number"
                                    value={formData.quantity === 0 ? "" : formData.quantity}
                                    placeholder="0"
                                    onChange={(e) => setFormData({ ...formData, quantity: Number(e.target.value) })}
                                    onFocus={(e) => e.target.select()}
                                    required
                                />
                            </div>
                            <div className="grid gap-2">
                                <OperationInput
                                    label="Preco FOB (US$)"
                                    value={formData.unit_fob || 0}
                                    onChange={(v) => setFormData({ ...formData, unit_fob: v })}
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="qtt_ctn">Qtd por Cartoon</Label>
                                <Input
                                    id="qtt_ctn"
                                    type="number"
                                    value={formData.quantity_per_carton === 0 ? "" : formData.quantity_per_carton}
                                    placeholder="0"
                                    onChange={(e) => setFormData({ ...formData, quantity_per_carton: Number(e.target.value) })}
                                    onFocus={(e) => e.target.select()}
                                />
                            </div>
                        </div>
                    )}

                    {/* Linha 5: Dimensões Cartoon (L, W, H) */}
                    <div className="grid grid-cols-3 gap-4">
                        <div className="grid gap-2">
                            <Label htmlFor="ctn_l">CTN Length (cm)</Label>
                            <Input
                                id="ctn_l"
                                type="number"
                                value={formData.carton_length === 0 ? "" : formData.carton_length}
                                placeholder="0"
                                onChange={(e) => setFormData({ ...formData, carton_length: Number(e.target.value) })}
                                onFocus={(e) => e.target.select()}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="ctn_w">CTN Width (cm)</Label>
                            <Input
                                id="ctn_w"
                                type="number"
                                value={formData.carton_width === 0 ? "" : formData.carton_width}
                                placeholder="0"
                                onChange={(e) => setFormData({ ...formData, carton_width: Number(e.target.value) })}
                                onFocus={(e) => e.target.select()}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="ctn_h">CTN Height (cm)</Label>
                            <Input
                                id="ctn_h"
                                type="number"
                                value={formData.carton_height === 0 ? "" : formData.carton_height}
                                placeholder="0"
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
                                value={formData.carton_net_weight === 0 ? "" : formData.carton_net_weight}
                                placeholder="0"
                                onChange={(e) => setFormData({ ...formData, carton_net_weight: Number(e.target.value) })}
                                onFocus={(e) => e.target.select()}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="ctn_gw">CTN Gross Weight (kg)</Label>
                            <Input
                                id="ctn_gw"
                                type="number"
                                value={formData.carton_gross_weight === 0 ? "" : formData.carton_gross_weight}
                                placeholder="0"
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
                            {loading ? "Salvando..." : "Atualizar Produto"}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>

            <AlertDialog open={showOverflow} onOpenChange={setShowOverflow}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Capacidade Excedida!</AlertDialogTitle>
                        <AlertDialogDescription>
                            O volume (CBM) deste produto agora estoura a capacidade disponível no contêiner atual. O que você deseja fazer?
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="flex-col sm:flex-row gap-2 mt-4">
                        <AlertDialogCancel disabled={overflowLoading}>
                            Cancelar
                        </AlertDialogCancel>
                        <Button 
                            variant="secondary" 
                            disabled={overflowLoading} 
                            onClick={handleSaveAnyway}
                        >
                            {overflowLoading ? "Processando..." : "Salvar Mesmo Assim"}
                        </Button>
                        <AlertDialogAction 
                            disabled={overflowLoading} 
                            onClick={(e) => { e.preventDefault(); handleCreateNewContainer(); }}
                        >
                            {overflowLoading ? "Processando..." : "Mover p/ Novo Contêiner"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </Dialog>
    );
}
