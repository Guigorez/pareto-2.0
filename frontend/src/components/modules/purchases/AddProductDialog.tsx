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
import { PurchaseItemCreate, PurchaseItemVariantCreate, createItem, createOperationItem, fetchNcms, NcmTax, PurchaseOrder, createOrder, PurchaseItem, fetchProductCatalog } from "@/api/purchase";
import { getMoldFactories, MoldFactory } from "@/api/factory";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { OperationInput } from "./OperationDetail";
import { usePurchaseConfigs } from '@/hooks/use-app-config';
import { Package, ArrowRight, Plus, Search, Check, Zap } from "lucide-react";
import { useMediaQuery } from "@/hooks/use-media-query";

const VOLTAGE_OPTIONS = ['127V', '220V', 'BIVOLT'];

const LabeledInput = ({ label, className, ...props }: any) => (
    <div className="space-y-1.5 w-full">
        {label && <Label className="text-sm font-medium">{label}</Label>}
        <Input className={className} {...props} />
    </div>
);

const LabeledSelect = ({ label, options, value, onChange, placeholder }: any) => (
    <div className="space-y-1.5 w-full">
        {label && <Label className="text-sm font-medium">{label}</Label>}
        <Select value={value} onValueChange={onChange}>
            <SelectTrigger>
                <SelectValue placeholder={placeholder} />
            </SelectTrigger>
            <SelectContent>
                {options.map((opt: string) => (
                    <SelectItem key={opt} value={opt}>{opt}</SelectItem>
                ))}
            </SelectContent>
        </Select>
    </div>
);

interface AddProductDialogProps {
    container?: PurchaseOrder | null;
    operationId?: number;
    allContainers?: PurchaseOrder[];
    onSuccess: () => void;
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    trigger?: React.ReactNode;
}

interface DistributionSlot {
    containerId: number;
    containerName: string;
    quantity: number;
    isNew: boolean;
}

export function AddProductDialog({ container, operationId, allContainers = [], onSuccess, open: externalOpen, onOpenChange: externalOnOpenChange, trigger }: AddProductDialogProps) {
    const orderId = container?.id;
    const purchaseConfigs = usePurchaseConfigs();

    const [internalOpen, setInternalOpen] = useState(false);
    const open = externalOpen !== undefined ? externalOpen : internalOpen;
    const setOpen = externalOnOpenChange || setInternalOpen;
    
    const [loading, setLoading] = useState(false);
    const [ncms, setNcms] = useState<NcmTax[]>([]);
    const [moldFactories, setMoldFactories] = useState<MoldFactory[]>([]);
    const [productCatalog, setProductCatalog] = useState<PurchaseItem[]>([]);
    const [showCatalog, setShowCatalog] = useState(false);
    const [selectedCatalogItem, setSelectedCatalogItem] = useState<PurchaseItem | null>(null);

    const [showOverflow, setShowOverflow] = useState(false);
    const [overflowLoading, setOverflowLoading] = useState(false);
    const [distributionPlan, setDistributionPlan] = useState<DistributionSlot[]>([]);

    const targetContainer = container;

    // Layout helpers
    const isMobile = useMediaQuery('(max-width: 1023px)');
    const formColBasis = { flexBasis: 0 };
    const summarySticky = {
        flexBasis: 0,
        position: 'sticky' as any,
        top: '0',
        alignSelf: 'flex-start' as any,
    };
    const summaryMobileOrder = { order: -1 };
    const summaryContent = { paddingTop: '0.5rem' };

    const [formData, setFormData] = useState<Partial<PurchaseItemCreate>>({
        product_name: "",
        product_code: "",
        product_sku: "",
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
        voltage_mode: "single",
        voltage: undefined,
    });

    const [variant127, setVariant127] = useState<Partial<PurchaseItemVariantCreate>>({
        voltage: "127V", quantity: 0, fob_unit_price: 0, selling_price: 0,
    });
    const [variant220, setVariant220] = useState<Partial<PurchaseItemVariantCreate>>({
        voltage: "220V", quantity: 0, fob_unit_price: 0, selling_price: 0,
    });

    useEffect(() => {
        if (open) {
            fetchNcms().then(setNcms).catch(console.error);
            getMoldFactories().then(setMoldFactories).catch(console.error);
            fetchProductCatalog().then(setProductCatalog).catch(console.error);
        }
    }, [open]);

    const handleSelectProduct = (item: PurchaseItem) => {
        setSelectedCatalogItem(item);

        let initialVoltage = "127V";
        let initialSku = item.sku_127v || item.product_sku || "";
        if (!initialSku && item.sku_220v) {
            initialVoltage = "220V";
            initialSku = item.sku_220v;
        } else if (!initialSku && item.sku_bivolt) {
            initialVoltage = "BIVOLT";
            initialSku = item.sku_bivolt;
        }

        setFormData({
            ...formData,
            product_name: item.product_name,
            product_code: item.product_code || "",
            product_sku: initialSku,
            voltage: initialVoltage,
            voltage_mode: "single",
            photo_url: item.photo_url || "",
            ncm_code: item.ncm_code,
            description: item.description || "",
            supplier: item.supplier || "",
            quantity_per_carton: item.quantity_per_carton || 1,
            carton_length: item.carton_length || 0,
            carton_width: item.carton_width || 0,
            carton_height: item.carton_height || 0,
            carton_net_weight: item.carton_net_weight || 0,
            carton_gross_weight: item.carton_gross_weight || 0,
        });

        setVariant127(prev => ({ ...prev, sku: item.sku_127v || "" }));
        setVariant220(prev => ({ ...prev, sku: item.sku_220v || "" }));

        setShowCatalog(false);
        toast.info(`Produto "${item.product_name}" selecionado`, {
            description: "Informações técnicas e voltagem preenchidas."
        });
    };

    const filteredCatalog = productCatalog.filter(item => 
        item.product_name.toLowerCase().includes((formData.product_name || "").toLowerCase())
    );

    const getMaxCapacity = () => {
        const type = targetContainer?.operation?.container_type;
        const is20ft = type === "20' GP" || type === "20_dry";
        return is20ft ? purchaseConfigs.cbm_20dry : purchaseConfigs.cbm_40hc;
    };

    const calcCbmPerUnit = () => {
        const l = formData.carton_length || 0;
        const w = formData.carton_width || 0;
        const h = formData.carton_height || 0;
        const qpc = formData.quantity_per_carton || 1;
        const cbmPerCarton = (l * w * h) / 1_000_000;
        return cbmPerCarton / qpc;
    };

    const buildDistributionPlan = (): DistributionSlot[] => {
        if (!targetContainer) return [];
        const plan: DistributionSlot[] = [];
        let remainingQty = formData.quantity || 0;
        
        const l = formData.carton_length || 0;
        const w = formData.carton_width || 0;
        const h = formData.carton_height || 0;
        const qpc = formData.quantity_per_carton || 1;
        const cbmPerCarton = (l * w * h) / 1_000_000;
        const cbmPerUnit = cbmPerCarton / qpc;
        
        const maxCapacity = getMaxCapacity();

        if (cbmPerUnit <= 0 || remainingQty <= 0) return [];

        const currentCbm = targetContainer?.items?.reduce((acc, i) => acc + (i.total_cbm || 0), 0) || 0;
        const currentFree = Math.max(0, maxCapacity - currentCbm);
        const unitsThatFitHere = Math.floor(currentFree / cbmPerUnit);
        const unitsForCurrent = Math.min(remainingQty, unitsThatFitHere);

        if (unitsForCurrent > 0) {
            plan.push({
                containerId: targetContainer.id,
                containerName: targetContainer.name,
                quantity: unitsForCurrent,
                isNew: false,
            });
            remainingQty -= unitsForCurrent;
        }

        if (remainingQty <= 0) return plan;

        const otherContainers = allContainers.filter(c => c.id !== targetContainer.id);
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
        if (loading || !targetContainer) return;

        const maxCapacity = getMaxCapacity();
        const currentCbm = targetContainer.items?.reduce((acc, i) => acc + (i.total_cbm || 0), 0) || 0;

        const l = formData.carton_length || 0;
        const w = formData.carton_width || 0;
        const h = formData.carton_height || 0;
        const qpc = formData.quantity_per_carton || 1;
        const cbmPerCarton = (l * w * h) / 1_000_000;
        const cbmPerUnit = cbmPerCarton / qpc;

        const additionalCbm = (formData.quantity || 0) * cbmPerUnit;

        if (container?.id !== -1 && currentCbm + additionalCbm > maxCapacity) {
            setDistributionPlan(buildDistributionPlan());
            setShowOverflow(true);
            return;
        }

        await processSubmit(targetContainer.id, formData.quantity || 0);
    };

    const processSubmit = async (targetContainerId: number, quantity: number) => {
        setLoading(true);
        try {
            await executeSaveItem(targetContainerId, quantity);
            toast.success("Produto adicionado com sucesso!");
            resetForm();
            onSuccess();
        } catch (error) {
            console.error(error);
            toast.error("Erro ao salvar produto");
        } finally {
            setLoading(false);
        }
    };

    const executeSaveItem = async (targetContainerId: number | undefined, quantity: number) => {
        const isDual = formData.voltage_mode === "dual";
        const variants: PurchaseItemVariantCreate[] | undefined = isDual ? [
            { voltage: "127V", quantity: variant127.quantity || 0, fob_unit_price: variant127.fob_unit_price || 0, selling_price: variant127.selling_price || 0, sku: variant127.sku },
            { voltage: "220V", quantity: variant220.quantity || 0, fob_unit_price: variant220.fob_unit_price || 0, selling_price: variant220.selling_price || 0, sku: variant220.sku },
        ] : undefined;

        const totalFormQty = formData.quantity || 0;
        if (isDual && variants && quantity !== totalFormQty && totalFormQty > 0) {
            const ratio = quantity / totalFormQty;
            variants[0].quantity = Math.round((variant127.quantity || 0) * ratio);
            variants[1].quantity = quantity - variants[0].quantity;
        }

        const payload = {
            ...formData,
            quantity: isDual ? (variants![0].quantity + variants![1].quantity) : quantity,
            order_id: container?.id === -1 ? undefined : targetContainerId,
            operation_id: (container?.id === -1 || !container) ? operationId : undefined,
            unit_fob: parseFloat(formData.unit_fob as any) || 0,
            unit_exw: parseFloat(formData.unit_fob as any) || 0,
            sale_price: parseFloat(formData.sale_price as any) || 0,
            carton_length: parseFloat(formData.carton_length as any) || 0,
            carton_width: parseFloat(formData.carton_width as any) || 0,
            carton_height: parseFloat(formData.carton_height as any) || 0,
            carton_net_weight: parseFloat(formData.carton_net_weight as any) || 0,
            carton_gross_weight: parseFloat(formData.carton_gross_weight as any) || 0,
            quantity_per_carton: parseInt(formData.quantity_per_carton as any) || 1,
            voltage_mode: formData.voltage_mode || "single",
            voltage: formData.voltage_mode === "single" ? formData.voltage : undefined,
            variants,
        } as PurchaseItemCreate;

        if ((container?.id === -1 || !container) && operationId) {
            await createOperationItem(operationId, payload);
        } else if (targetContainerId !== undefined) {
            await createItem(targetContainerId, payload);
        } else {
            throw new Error("No target container specified");
        }
    };

    const resetForm = () => {
        setOpen(false);
        setShowOverflow(false);
        setDistributionPlan([]);
        setFormData({
            product_name: "",
            product_code: "",
            product_sku: "",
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
            voltage_mode: "single",
            voltage: undefined,
        });
        setVariant127({ voltage: "127V", quantity: 0, fob_unit_price: 0, selling_price: 0 });
        setVariant220({ voltage: "220V", quantity: 0, fob_unit_price: 0, selling_price: 0 });
    };

    const handleSmartDistribute = async () => {
        const opId = (container as any)?.operation_id || operationId;
        if (!opId) return;
        setOverflowLoading(true);
        setLoading(true);

        try {
            for (const slot of distributionPlan) {
                let targetId = slot.containerId;
                if (slot.isNew) {
                    const newOrder = await createOrder({
                        name: `${container?.name?.split('-CTN')[0] || 'IMP'}-CTN-Extra`,
                        status: 'planning',
                        exchange_rate: container?.exchange_rate || 5.2,
                        operation_id: opId,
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
            toast.error("Erro ao distribuir produto.");
        } finally {
            setOverflowLoading(false);
            setLoading(false);
        }
    };

    const calcTotalFob = () => {
        if (formData.voltage_mode === "dual") {
            return (variant127.quantity || 0) * (variant127.fob_unit_price || 0) + 
                   (variant220.quantity || 0) * (variant220.fob_unit_price || 0);
        }
        return (formData.quantity || 0) * (formData.unit_fob || 0);
    };

    const calcTotalCbm = () => {
        const q = formData.voltage_mode === "dual" 
            ? (variant127.quantity || 0) + (variant220.quantity || 0)
            : (formData.quantity || 0);
        return q * calcCbmPerUnit();
    };
    
    const calcTotalUnits = () => {
        if (formData.voltage_mode === "dual") {
            return (variant127.quantity || 0) + (variant220.quantity || 0);
        }
        return formData.quantity || 0;
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            {trigger ? (
                <DialogTrigger asChild>
                    {trigger}
                </DialogTrigger>
            ) : externalOpen === undefined ? (
                <DialogTrigger asChild>
                    <Button>Adicionar Produto</Button>
                </DialogTrigger>
            ) : null}
            <DialogContent className="sm:max-w-7xl h-[95vh] flex flex-col p-0 overflow-hidden bg-white">
                <div className="flex-1 overflow-y-auto px-6 py-6 lg:px-8">
                    <div className="mb-4 border-b border-gray-200 pb-4">
                        <DialogTitle className="text-3xl font-semibold">Adicionar Produto ao Contêiner</DialogTitle>
                    </div>

                    <form onSubmit={handleInitialSubmit}>
                        <div className={`flex ${isMobile ? 'flex-col' : 'flex-row'} items-start gap-8`}>
                            {/* Left Column - Form */}
                            <div className="flex-1" style={isMobile ? undefined : formColBasis}>
                                <div className="flex flex-col gap-8">
                                    {/* Basic Info */}
                                    <div className="flex flex-col gap-3">
                                        <p className="text-lg font-bold">Informações Básicas</p>
                                        <div className="relative">
                                            <LabeledInput
                                                label="Produto (Busca ou Novo)"
                                                placeholder="Nome do produto"
                                                value={formData.product_name || ""}
                                                onChange={(e: any) => { setFormData({ ...formData, product_name: e.target.value }); setShowCatalog(true); }}
                                            />
                                            {showCatalog && filteredCatalog.length > 0 && (
                                                <>
                                                    <div className="fixed inset-0 z-[55]" onClick={() => setShowCatalog(false)} />
                                                    <div className="absolute top-full left-0 right-0 z-[60] mt-1 bg-white border border-slate-200 shadow-xl rounded-md max-h-[250px] overflow-y-auto animate-in fade-in zoom-in-95 duration-100">
                                                        <div className="p-2 border-b bg-slate-50 text-[10px] font-bold uppercase text-slate-400">Produtos Registrados</div>
                                                        {filteredCatalog.map(item => (
                                                            <div key={item.id} className="p-3 hover:bg-slate-50 cursor-pointer text-sm border-b last:border-0 flex items-center justify-between group" onClick={() => handleSelectProduct(item)}>
                                                                <div className="flex flex-col">
                                                                    <span className="font-medium text-slate-900">{item.product_name}</span>
                                                                    <span className="text-[10px] text-slate-500">{item.ncm_code} • {item.supplier}</span>
                                                                </div>
                                                                <Check className="w-4 h-4 text-emerald-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                                                            </div>
                                                        ))}
                                                    </div>
                                                </>
                                            )}
                                        </div>
                                        <LabeledInput
                                            label="Descrição"
                                            placeholder="Descrição detalhada"
                                            value={formData.description || ""}
                                            onChange={(e: any) => setFormData({ ...formData, description: e.target.value })}
                                        />
                                    </div>

                                    {/* Voltage */}
                                    <div className="flex flex-col gap-3">
                                        <p className="text-lg font-bold">Voltagem</p>
                                        <div className="space-y-1.5 w-full">
                                            <Label className="text-sm font-medium">Selecione a Voltagem</Label>
                                            <RadioGroup 
                                                className="flex flex-row gap-4" 
                                                value={formData.voltage_mode || "single"}
                                                onValueChange={(v) => setFormData({ ...formData, voltage_mode: v as "single" | "dual", voltage: v === "single" ? formData.voltage : undefined })}
                                            >
                                                <div className="flex items-center space-x-2">
                                                    <RadioGroupItem value="single" id="single" />
                                                    <Label htmlFor="single" className="font-normal cursor-pointer">Voltagem Única</Label>
                                                </div>
                                                <div className="flex items-center space-x-2">
                                                    <RadioGroupItem value="dual" id="dual" />
                                                    <Label htmlFor="dual" className="font-normal cursor-pointer">Voltagem Dupla (127V + 220V)</Label>
                                                </div>
                                            </RadioGroup>
                                        </div>

                                        <div className="flex flex-col gap-3">
                                            {formData.voltage_mode !== "dual" ? (
                                                <div className="grid grid-cols-5 gap-3">
                                                    <div className="col-span-1">
                                                        <LabeledSelect
                                                            label="Opção"
                                                            placeholder="Selecione"
                                                            options={VOLTAGE_OPTIONS}
                                                            value={formData.voltage || ""}
                                                            onChange={(v: string) => setFormData({ ...formData, voltage: v })}
                                                        />
                                                    </div>
                                                    <div className="col-span-1">
                                                        <LabeledInput type="number" label="FOB (US$)" value={formData.unit_fob} onChange={(e: any) => setFormData({ ...formData, unit_fob: parseFloat(e.target.value) || 0 })} />
                                                    </div>
                                                    <div className="col-span-1">
                                                        <LabeledInput type="number" label="Venda (R$)" value={formData.sale_price} onChange={(e: any) => setFormData({ ...formData, sale_price: parseFloat(e.target.value) || 0 })} />
                                                    </div>
                                                    <div className="col-span-1">
                                                        <LabeledInput type="number" label="Quantidade" value={formData.quantity} onChange={(e: any) => setFormData({ ...formData, quantity: parseInt(e.target.value) || 0 })} />
                                                    </div>
                                                    <div className="col-span-1">
                                                        <LabeledInput label="SKU" placeholder="SKU" value={formData.product_sku || ""} onChange={(e: any) => setFormData({ ...formData, product_sku: e.target.value })} />
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="flex flex-col gap-5">
                                                    <div className="flex flex-col gap-3">
                                                        <p className="text-sm font-bold">Variante 127V</p>
                                                        <div className="grid grid-cols-4 gap-3 items-end">
                                                            <LabeledInput type="number" label="FOB (US$)" value={variant127.fob_unit_price} onChange={(e: any) => setVariant127({ ...variant127, fob_unit_price: parseFloat(e.target.value) || 0 })} />
                                                            <LabeledInput type="number" label="Venda (R$)" value={variant127.selling_price} onChange={(e: any) => setVariant127({ ...variant127, selling_price: parseFloat(e.target.value) || 0 })} />
                                                            <LabeledInput type="number" label="Quantidade" value={variant127.quantity} onChange={(e: any) => { const q = parseInt(e.target.value) || 0; setVariant127({ ...variant127, quantity: q }); setFormData({ ...formData, quantity: q + (variant220.quantity || 0) }); }} />
                                                            <LabeledInput label="SKU" placeholder="SKU-127V" value={variant127.sku || ""} onChange={(e: any) => setVariant127({ ...variant127, sku: e.target.value })} />
                                                        </div>
                                                    </div>
                                                    <div className="flex flex-col gap-3">
                                                        <p className="text-sm font-bold">Variante 220V</p>
                                                        <div className="grid grid-cols-4 gap-3 items-end">
                                                            <LabeledInput type="number" label="FOB (US$)" value={variant220.fob_unit_price} onChange={(e: any) => setVariant220({ ...variant220, fob_unit_price: parseFloat(e.target.value) || 0 })} />
                                                            <LabeledInput type="number" label="Venda (R$)" value={variant220.selling_price} onChange={(e: any) => setVariant220({ ...variant220, selling_price: parseFloat(e.target.value) || 0 })} />
                                                            <LabeledInput type="number" label="Quantidade" value={variant220.quantity} onChange={(e: any) => { const q = parseInt(e.target.value) || 0; setVariant220({ ...variant220, quantity: q }); setFormData({ ...formData, quantity: (variant127.quantity || 0) + q }); }} />
                                                            <LabeledInput label="SKU" placeholder="SKU-220V" value={variant220.sku || ""} onChange={(e: any) => setVariant220({ ...variant220, sku: e.target.value })} />
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Shipping */}
                                    <div className="flex flex-col gap-3">
                                        <p className="text-lg font-bold">Dados de Envio</p>
                                        <div className="grid grid-cols-3 gap-3">
                                            <LabeledInput type="number" label="CTN Length (cm)" value={formData.carton_length} onChange={(e: any) => setFormData({ ...formData, carton_length: parseFloat(e.target.value) || 0 })} />
                                            <LabeledInput type="number" label="CTN Width (cm)" value={formData.carton_width} onChange={(e: any) => setFormData({ ...formData, carton_width: parseFloat(e.target.value) || 0 })} />
                                            <LabeledInput type="number" label="CTN Height (cm)" value={formData.carton_height} onChange={(e: any) => setFormData({ ...formData, carton_height: parseFloat(e.target.value) || 0 })} />
                                            <LabeledInput type="number" label="CTN Net Weight (kg)" value={formData.carton_net_weight} onChange={(e: any) => setFormData({ ...formData, carton_net_weight: parseFloat(e.target.value) || 0 })} />
                                            <LabeledInput type="number" label="CTN Gross Weight (kg)" value={formData.carton_gross_weight} onChange={(e: any) => setFormData({ ...formData, carton_gross_weight: parseFloat(e.target.value) || 0 })} />
                                            <LabeledInput type="number" label="Qtd por Cartoon" value={formData.quantity_per_carton} onChange={(e: any) => setFormData({ ...formData, quantity_per_carton: parseInt(e.target.value) || 1 })} />
                                        </div>
                                    </div>

                                    {/* Tech */}
                                    <div className="flex flex-col gap-3">
                                        <p className="text-lg font-bold">Dados Técnicos</p>
                                        <div className="grid grid-cols-3 gap-3">
                                            <LabeledSelect
                                                label="NCM"
                                                placeholder="Escolha..."
                                                options={ncms.map(n => n.ncm_code)}
                                                value={formData.ncm_code || ""}
                                                onChange={(v: string) => setFormData({ ...formData, ncm_code: v })}
                                            />
                                            <LabeledInput label="Código da Fábrica" placeholder="Cód." value={formData.product_code || ""} onChange={(e: any) => setFormData({ ...formData, product_code: e.target.value })} />
                                            <LabeledInput label="Fabricante" placeholder="Nome do fornecedor" value={formData.supplier || ""} onChange={(e: any) => setFormData({ ...formData, supplier: e.target.value })} />
                                        </div>
                                        <LabeledInput label="URL da Foto" placeholder="https://..." value={formData.photo_url || ""} onChange={(e: any) => setFormData({ ...formData, photo_url: e.target.value })} />
                                    </div>

                                </div>
                            </div>

                            {/* Right Column - Order Summary */}
                            <div className="flex-1" style={isMobile ? summaryMobileOrder : summarySticky}>
                                <Card className="p-5">
                                    <div className="flex flex-col gap-4">
                                        <details className="group" open>
                                            <summary className="font-medium cursor-pointer list-none flex justify-between items-center outline-none">
                                                <span>Resumo da Compra</span>
                                                <span className="transition group-open:rotate-180">
                                                    <svg fill="none" height="24" shapeRendering="geometricPrecision" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" viewBox="0 0 24 24" width="24"><path d="M6 9l6 6 6-6"></path></svg>
                                                </span>
                                            </summary>
                                            <div className="flex flex-col gap-4" style={summaryContent}>
                                                
                                                {formData.voltage_mode !== "dual" ? (
                                                    <div className="flex flex-col gap-3">
                                                        <div className="flex flex-row items-start gap-3">
                                                            <img className="rounded-md border object-cover w-16 h-16" src={formData.photo_url || 'https://lookaside.facebook.com/assets/astryx/light-product-1.png'} alt="Product" />
                                                            <div className="flex-1">
                                                                <div className="flex flex-col gap-1">
                                                                    <div className="flex flex-row items-start justify-between gap-2">
                                                                        <p className="text-sm font-medium text-slate-900">
                                                                            {formData.product_name || "Produto Sem Nome"} {formData.voltage && formData.voltage}
                                                                        </p>
                                                                    </div>
                                                                    <p className="text-xs text-slate-500">
                                                                        {formData.product_code || "Sem Código"}
                                                                    </p>
                                                                    <div className="flex flex-row items-center justify-between">
                                                                        <p className="text-xs text-slate-500">Qtd: {formData.quantity || 0}</p>
                                                                        <div className="flex flex-col items-end gap-0">
                                                                            <p className="text-sm text-slate-500">FOB: $ {(formData.unit_fob || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                                                            <p className="text-sm font-bold text-green-600">Venda: R$ {(formData.sale_price || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <Separator />
                                                    </div>
                                                ) : (
                                                    <div className="flex flex-col gap-3">
                                                        <div className="flex flex-row items-start gap-3">
                                                            <img className="rounded-md border object-cover w-16 h-16" src={formData.photo_url || 'https://lookaside.facebook.com/assets/astryx/light-product-1.png'} alt="Product" />
                                                            <div className="flex-1">
                                                                <div className="flex flex-col gap-1">
                                                                    <p className="text-sm font-medium text-slate-900">{formData.product_name || "Produto Sem Nome"} 127V</p>
                                                                    <p className="text-xs text-slate-500">{formData.product_code || "Sem Código"}</p>
                                                                    <div className="flex flex-row items-center justify-between">
                                                                        <p className="text-xs text-slate-500">Qtd: {variant127.quantity || 0}</p>
                                                                        <div className="flex flex-col items-end gap-0">
                                                                            <p className="text-sm text-slate-500">FOB: $ {(variant127.fob_unit_price || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                                                            <p className="text-sm font-bold text-green-600">Venda: R$ {(variant127.selling_price || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <Separator />
                                                        <div className="flex flex-row items-start gap-3">
                                                            <img className="rounded-md border object-cover w-16 h-16" src={formData.photo_url || 'https://lookaside.facebook.com/assets/astryx/light-product-1.png'} alt="Product" />
                                                            <div className="flex-1">
                                                                <div className="flex flex-col gap-1">
                                                                    <p className="text-sm font-medium text-slate-900">{formData.product_name || "Produto Sem Nome"} 220V</p>
                                                                    <p className="text-xs text-slate-500">{formData.product_code || "Sem Código"}</p>
                                                                    <div className="flex flex-row items-center justify-between">
                                                                        <p className="text-xs text-slate-500">Qtd: {variant220.quantity || 0}</p>
                                                                        <div className="flex flex-col items-end gap-0">
                                                                            <p className="text-sm text-slate-500">FOB: $ {(variant220.fob_unit_price || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                                                            <p className="text-sm font-bold text-green-600">Venda: R$ {(variant220.selling_price || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <Separator />
                                                    </div>
                                                )}

                                                <div className="flex flex-col gap-3">
                                                    <p className="text-lg font-bold">Compra Total</p>
                                                    <div className="flex flex-col gap-2">
                                                        <div className="flex flex-row items-center justify-between">
                                                            <p className="text-sm text-slate-500">Preço FOB Total</p>
                                                            <p className="text-sm font-medium">$ {calcTotalFob().toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                                        </div>
                                                        <div className="flex flex-row items-center justify-between">
                                                            <p className="text-sm text-slate-500">Quantidade Total</p>
                                                            <p className="text-sm font-medium">{calcTotalUnits()} un</p>
                                                        </div>
                                                        <div className="flex flex-row items-center justify-between">
                                                            <p className="text-sm text-slate-500">Volume Estimado (CBM)</p>
                                                            <p className="text-sm font-medium">{calcTotalCbm().toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} m³</p>
                                                        </div>
                                                    </div>
                                                    <Separator />
                                                    <div className="flex flex-row items-center justify-between">
                                                        <p className="text-lg font-bold">Venda Total Est.</p>
                                                        <p className="text-lg font-bold">
                                                            R$ {
                                                                formData.voltage_mode === "single"
                                                                    ? ((formData.quantity || 0) * (formData.sale_price || 0)).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                                                                    : (((variant127.quantity || 0) * (variant127.selling_price || 0)) + ((variant220.quantity || 0) * (variant220.selling_price || 0))).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                                                            }
                                                        </p>
                                                    </div>
                                                </div>
                                                <Button
                                                    className="w-full mt-4 bg-blue-600 hover:bg-blue-700 text-white"
                                                    size="lg"
                                                    onClick={handleInitialSubmit as any}
                                                >
                                                    {loading ? "SALVANDO..." : "SALVAR PRODUTO"}
                                                </Button>
                                            </div>
                                        </details>
                                    </div>
                                </Card>
                            </div>
                        </div>
                    </form>
                </div>
            </DialogContent>
            
            {/* Smart Distribution Dialog */}
            <AlertDialog open={showOverflow} onOpenChange={setShowOverflow}>
                <AlertDialogContent className="sm:max-w-[500px]">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2">
                            <Package className="w-5 h-5 text-slate-900" />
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
                                                <ArrowRight className="w-4 h-4 text-slate-900 shrink-0" />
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
                            className="bg-slate-900 hover:bg-slate-800 text-white"
                        >
                            {overflowLoading ? "Distribuindo..." : "Confirmar Distribuição"}
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </Dialog>
    );
}
