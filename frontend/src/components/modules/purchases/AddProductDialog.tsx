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
import { toast } from "sonner";
import { OperationInput } from "./OperationDetail";
import { usePurchaseConfigs } from '@/hooks/use-app-config';
import { Package, ArrowRight, Plus, Search, Check, Zap } from "lucide-react";
import { VStack, HStack, Stack, StackItem } from '@astryxdesign/core/Layout';
import { Card } from '@astryxdesign/core/Card';
import { useMediaQuery } from '@astryxdesign/core/hooks';
import { Grid } from '@astryxdesign/core/Grid';
import { Button as AstryxButton } from '@astryxdesign/core/Button';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Selector } from '@astryxdesign/core/Selector';
import { RadioList, RadioListItem } from '@astryxdesign/core/RadioList';
import { Divider } from '@astryxdesign/core/Divider';
import { Collapsible } from '@astryxdesign/core/Collapsible';
import { NumberInput } from '@astryxdesign/core/NumberInput';
import { Thumbnail } from '@astryxdesign/core/Thumbnail';

const VOLTAGE_OPTIONS = ['127V', '220V', 'BIVOLT'];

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

    // Layout helpers from payment-form template
    const isMobile = useMediaQuery('(max-width: 1023px)');
    const formColBasis = { flexBasis: 0 };
    const summarySticky = {
        flexBasis: 0,
        position: 'sticky' as any,
        top: '0',
        alignSelf: 'flex-start' as any,
    };
    const summaryMobileOrder = { order: -1 };
    const summaryContent = { paddingBlockStart: 'var(--spacing-2)' };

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

    // Voltage variant state (for dual mode)
    const [variant127, setVariant127] = useState<Partial<PurchaseItemVariantCreate>>({
        voltage: "127V", quantity: 0, fob_unit_price: 0, selling_price: 0,
    });
    const [variant220, setVariant220] = useState<Partial<PurchaseItemVariantCreate>>({
        voltage: "220V", quantity: 0, fob_unit_price: 0, selling_price: 0,
    });

    useEffect(() => {
        if (open) {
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

            // Load Product Catalog
            fetchProductCatalog()
                .then(setProductCatalog)
                .catch(err => {
                    console.error("Failed to fetch Product Catalog", err);
                });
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
        // CBM of one carton, divided by units per carton = CBM per unit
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

        // 1. First, try to fill the current container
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

        // 2. Try to fill other existing containers that have space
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

        // For dual mode on overflow, scale variant quantities proportionally
        const totalFormQty = formData.quantity || 0;
        if (isDual && variants && quantity !== totalFormQty && totalFormQty > 0) {
            const ratio = quantity / totalFormQty;
            variants[0].quantity = Math.round((variant127.quantity || 0) * ratio);
            variants[1].quantity = quantity - variants[0].quantity; // remainder goes to 220V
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

                // Create new container if needed
                if (slot.isNew) {
                    const containerCount = allContainers ? allContainers.length + distributionPlan.filter(s => s.isNew && s.containerId > slot.containerId).length : 0;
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
                        <Stack direction={isMobile ? 'vertical' : 'horizontal'} gap={8} vAlign="start">
                            {/* Left Column - Form */}
                            <StackItem size="fill" style={isMobile ? undefined : formColBasis}>
                                <VStack gap={8}>
                                    {/* Basic Info */}
                                    <VStack gap={3}>
                                        <Text type="large" weight="bold">Informações Básicas</Text>
                                        <div className="relative">
                                            <TextInput
                                                size="lg"
                                                label="Produto (Busca ou Novo)"
                                                placeholder="Nome do produto"
                                                value={formData.product_name || ""}
                                                onChange={(v) => { setFormData({ ...formData, product_name: v }); setShowCatalog(true); }}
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
                                        <TextInput
                                            size="lg"
                                            label="Descrição"
                                            placeholder="Descrição detalhada"
                                            value={formData.description || ""}
                                            onChange={(v) => setFormData({ ...formData, description: v })}
                                        />
                                    </VStack>

                                    {/* Voltage */}
                                    <VStack gap={3}>
                                        <Text type="large" weight="bold">Voltagem</Text>
                                        <RadioList
                                            label="Selecione a Voltagem"
                                            orientation="horizontal"
                                            value={formData.voltage_mode || "single"}
                                            onChange={(v) => setFormData({ ...formData, voltage_mode: v as "single" | "dual", voltage: v === "single" ? formData.voltage : undefined })}>
                                            <RadioListItem value="single" label="Voltagem Única" />
                                            <RadioListItem value="dual" label="Voltagem Dupla (127V + 220V)" />
                                        </RadioList>

                                        <VStack gap={3}>
                                            {formData.voltage_mode !== "dual" ? (
                                                <Grid columns={1} gap={3} style={{gridTemplateColumns: 'repeat(5, 1fr)'}}>
                                                    <StackItem style={{gridColumn: 'span 1'}}>
                                                        <Selector
                                                            size="lg"
                                                            label="Opção"
                                                            placeholder="Selecione"
                                                            options={VOLTAGE_OPTIONS}
                                                            value={formData.voltage || ""}
                                                            onChange={(v) => setFormData({ ...formData, voltage: v })}
                                                        />
                                                    </StackItem>
                                                    <StackItem style={{gridColumn: 'span 1'}}>
                                                        <NumberInput size="lg" label="FOB (US$)" value={formData.unit_fob} onChange={(v) => setFormData({ ...formData, unit_fob: v || 0 })} />
                                                    </StackItem>
                                                    <StackItem style={{gridColumn: 'span 1'}}>
                                                        <NumberInput size="lg" label="Venda (R$)" value={formData.sale_price} onChange={(v) => setFormData({ ...formData, sale_price: v || 0 })} />
                                                    </StackItem>
                                                    <StackItem style={{gridColumn: 'span 1'}}>
                                                        <NumberInput size="lg" label="Quantidade" value={formData.quantity} onChange={(v) => setFormData({ ...formData, quantity: v || 0 })} isIntegerOnly />
                                                    </StackItem>
                                                    <StackItem style={{gridColumn: 'span 1'}}>
                                                        <TextInput size="lg" label="SKU" placeholder="SKU" value={formData.product_sku || ""} onChange={(v) => setFormData({ ...formData, product_sku: v })} />
                                                    </StackItem>
                                                </Grid>
                                            ) : (
                                                <VStack gap={5}>
                                                    <VStack gap={3}>
                                                        <Text type="body" weight="bold">Variante 127V</Text>
                                                        <Grid columns={4} gap={3} className="items-end">
                                                            <StackItem><NumberInput size="lg" label="FOB (US$)" value={variant127.fob_unit_price} onChange={(v) => setVariant127({ ...variant127, fob_unit_price: v || 0 })} /></StackItem>
                                                            <StackItem><NumberInput size="lg" label="Venda (R$)" value={variant127.selling_price} onChange={(v) => setVariant127({ ...variant127, selling_price: v || 0 })} /></StackItem>
                                                            <StackItem><NumberInput size="lg" label="Quantidade" value={variant127.quantity} onChange={(v) => { const q = v || 0; setVariant127({ ...variant127, quantity: q }); setFormData({ ...formData, quantity: q + (variant220.quantity || 0) }); }} isIntegerOnly /></StackItem>
                                                            <StackItem><TextInput size="lg" label="SKU" placeholder="SKU-127V" value={variant127.sku || ""} onChange={(v) => setVariant127({ ...variant127, sku: v })} /></StackItem>
                                                        </Grid>
                                                    </VStack>
                                                    <VStack gap={3}>
                                                        <Text type="body" weight="bold">Variante 220V</Text>
                                                        <Grid columns={4} gap={3} className="items-end">
                                                            <StackItem><NumberInput size="lg" label="FOB (US$)" value={variant220.fob_unit_price} onChange={(v) => setVariant220({ ...variant220, fob_unit_price: v || 0 })} /></StackItem>
                                                            <StackItem><NumberInput size="lg" label="Venda (R$)" value={variant220.selling_price} onChange={(v) => setVariant220({ ...variant220, selling_price: v || 0 })} /></StackItem>
                                                            <StackItem><NumberInput size="lg" label="Quantidade" value={variant220.quantity} onChange={(v) => { const q = v || 0; setVariant220({ ...variant220, quantity: q }); setFormData({ ...formData, quantity: (variant127.quantity || 0) + q }); }} isIntegerOnly /></StackItem>
                                                            <StackItem><TextInput size="lg" label="SKU" placeholder="SKU-220V" value={variant220.sku || ""} onChange={(v) => setVariant220({ ...variant220, sku: v })} /></StackItem>
                                                        </Grid>
                                                    </VStack>
                                                </VStack>
                                            )}
                                        </VStack>
                                    </VStack>

                                    {/* Shipping */}
                                    <VStack gap={3}>
                                        <Text type="large" weight="bold">Dados de Envio</Text>
                                        <Grid columns={3} gap={3}>
                                            <NumberInput size="lg" label="CTN Length (cm)" value={formData.carton_length} onChange={(v) => setFormData({ ...formData, carton_length: v || 0 })} />
                                            <NumberInput size="lg" label="CTN Width (cm)" value={formData.carton_width} onChange={(v) => setFormData({ ...formData, carton_width: v || 0 })} />
                                            <NumberInput size="lg" label="CTN Height (cm)" value={formData.carton_height} onChange={(v) => setFormData({ ...formData, carton_height: v || 0 })} />
                                            <NumberInput size="lg" label="CTN Net Weight (kg)" value={formData.carton_net_weight} onChange={(v) => setFormData({ ...formData, carton_net_weight: v || 0 })} />
                                            <NumberInput size="lg" label="CTN Gross Weight (kg)" value={formData.carton_gross_weight} onChange={(v) => setFormData({ ...formData, carton_gross_weight: v || 0 })} />
                                            <NumberInput size="lg" label="Qtd por Cartoon" value={formData.quantity_per_carton} onChange={(v) => setFormData({ ...formData, quantity_per_carton: v || 1 })} isIntegerOnly />
                                        </Grid>
                                    </VStack>

                                    {/* Tech */}
                                    <VStack gap={3}>
                                        <Text type="large" weight="bold">Dados Técnicos</Text>
                                        <Grid columns={3} gap={3}>
                                            {/* We keep standard Shadcn Select for NCM because of the complex option descriptions that might not fit neatly in the Astryx Selector's strict array of strings. But we can adapt it visually if needed. Let's use Selector if possible. Wait, Astryx Selector takes an array of strings. `ncms.map(n => n.ncm_code)`. We will use Selector with only the codes, but for now we can keep Shadcn select wrapped nicely. Or we just use Selector. */}
                                            {/* Since user wants exactly astryx, we use standard html or wait, Astryx Selector takes `options: string[]`. NCM has descriptions. I'll use standard Astryx TextInput or Selector. Let's just use a plain TextInput for NCM to be safe, or just keep the Shadcn Select for now. Actually, let's use Astryx Selector but pass only the ncm_codes. */}
                                            <Selector
                                                size="lg"
                                                label="NCM"
                                                placeholder="Escolha..."
                                                options={ncms.map(n => n.ncm_code)}
                                                value={formData.ncm_code || ""}
                                                onChange={(v) => setFormData({ ...formData, ncm_code: v })}
                                            />
                                            <TextInput size="lg" label="Código da Fábrica" placeholder="Cód." value={formData.product_code || ""} onChange={(v) => setFormData({ ...formData, product_code: v })} />
                                            <TextInput size="lg" label="Fabricante" placeholder="Nome do fornecedor" value={formData.supplier || ""} onChange={(v) => setFormData({ ...formData, supplier: v })} />
                                        </Grid>
                                        <TextInput size="lg" label="URL da Foto" placeholder="https://..." value={formData.photo_url || ""} onChange={(v) => setFormData({ ...formData, photo_url: v })} />
                                    </VStack>

                                </VStack>
                            </StackItem>

                            {/* Right Column - Order Summary */}
                            <StackItem size="fill" style={isMobile ? summaryMobileOrder : summarySticky}>
                                <Card padding={5}>
                                    <VStack gap={4}>
                                        <Collapsible trigger="Resumo da Compra" defaultIsOpen={true}>
                                            <VStack gap={4} style={summaryContent}>
                                                
                                                {formData.voltage_mode !== "dual" ? (
                                                    <VStack gap={3}>
                                                        <HStack gap={3} vAlign="start">
                                                            <Thumbnail src={formData.photo_url || 'https://lookaside.facebook.com/assets/astryx/light-product-1.png'} alt="Product" />
                                                            <StackItem size="fill">
                                                                <VStack gap={1}>
                                                                    <HStack gap={2} hAlign="between" vAlign="start">
                                                                        <Text type="body" weight="medium">
                                                                            {formData.product_name || "Produto Sem Nome"} {formData.voltage && formData.voltage}
                                                                        </Text>
                                                                    </HStack>
                                                                    <Text type="supporting" color="secondary">
                                                                        {formData.product_code || "Sem Código"}
                                                                    </Text>
                                                                    <HStack hAlign="between" vAlign="center">
                                                                        <Text type="supporting" color="secondary">Qtd: {formData.quantity || 0}</Text>
                                                                        <VStack gap={0} hAlign="end">
                                                                            <Text type="body" color="secondary">FOB: $ {(formData.unit_fob || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
                                                                            <Text type="body" weight="bold" style={{color: '#16a34a'}}>Venda: R$ {(formData.sale_price || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
                                                                        </VStack>
                                                                    </HStack>
                                                                </VStack>
                                                            </StackItem>
                                                        </HStack>
                                                        <Divider />
                                                    </VStack>
                                                ) : (
                                                    <VStack gap={3}>
                                                        <HStack gap={3} vAlign="start">
                                                            <Thumbnail src={formData.photo_url || 'https://lookaside.facebook.com/assets/astryx/light-product-1.png'} alt="Product" />
                                                            <StackItem size="fill">
                                                                <VStack gap={1}>
                                                                    <Text type="body" weight="medium">{formData.product_name || "Produto Sem Nome"} 127V</Text>
                                                                    <Text type="supporting" color="secondary">{formData.product_code || "Sem Código"}</Text>
                                                                    <HStack hAlign="between" vAlign="center">
                                                                        <Text type="supporting" color="secondary">Qtd: {variant127.quantity || 0}</Text>
                                                                        <VStack gap={0} hAlign="end">
                                                                            <Text type="body" color="secondary">FOB: $ {(variant127.fob_unit_price || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
                                                                            <Text type="body" weight="bold" style={{color: '#16a34a'}}>Venda: R$ {(variant127.selling_price || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
                                                                        </VStack>
                                                                    </HStack>
                                                                </VStack>
                                                            </StackItem>
                                                        </HStack>
                                                        <Divider />
                                                        <HStack gap={3} vAlign="start">
                                                            <Thumbnail src={formData.photo_url || 'https://lookaside.facebook.com/assets/astryx/light-product-1.png'} alt="Product" />
                                                            <StackItem size="fill">
                                                                <VStack gap={1}>
                                                                    <Text type="body" weight="medium">{formData.product_name || "Produto Sem Nome"} 220V</Text>
                                                                    <Text type="supporting" color="secondary">{formData.product_code || "Sem Código"}</Text>
                                                                    <HStack hAlign="between" vAlign="center">
                                                                        <Text type="supporting" color="secondary">Qtd: {variant220.quantity || 0}</Text>
                                                                        <VStack gap={0} hAlign="end">
                                                                            <Text type="body" color="secondary">FOB: $ {(variant220.fob_unit_price || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
                                                                            <Text type="body" weight="bold" style={{color: '#16a34a'}}>Venda: R$ {(variant220.selling_price || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
                                                                        </VStack>
                                                                    </HStack>
                                                                </VStack>
                                                            </StackItem>
                                                        </HStack>
                                                        <Divider />
                                                    </VStack>
                                                )}

                                                <VStack gap={3}>
                                                    <Text type="large" weight="bold">Compra Total</Text>
                                                    <VStack gap={2}>
                                                        <HStack hAlign="between" vAlign="center">
                                                            <Text type="body" color="secondary">Preço FOB Total</Text>
                                                            <Text type="body" weight="medium">$ {calcTotalFob().toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
                                                        </HStack>
                                                        <HStack hAlign="between" vAlign="center">
                                                            <Text type="body" color="secondary">Quantidade Total</Text>
                                                            <Text type="body" weight="medium">{calcTotalUnits()} un</Text>
                                                        </HStack>
                                                        <HStack hAlign="between" vAlign="center">
                                                            <Text type="body" color="secondary">Volume Estimado (CBM)</Text>
                                                            <Text type="body" weight="medium">{calcTotalCbm().toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} m³</Text>
                                                        </HStack>
                                                    </VStack>
                                                    <Divider />
                                                    <HStack hAlign="between" vAlign="center">
                                                        <Text type="large" weight="bold">Venda Total Est.</Text>
                                                        <Text type="large" weight="bold">
                                                            R$ {
                                                                formData.voltage_mode === "single"
                                                                    ? ((formData.quantity || 0) * (formData.sale_price || 0)).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                                                                    : (((variant127.quantity || 0) * (variant127.selling_price || 0)) + ((variant220.quantity || 0) * (variant220.selling_price || 0))).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                                                            }
                                                        </Text>
                                                    </HStack>
                                                </VStack>
                                                <AstryxButton
                                                    label={loading ? "SALVANDO..." : "SALVAR PRODUTO"}
                                                    variant="primary"
                                                    size="lg"
                                                    style={{width: '100%', marginTop: 'var(--spacing-4)'}}
                                                    onClick={handleInitialSubmit as any}
                                                />
                                            </VStack>
                                        </Collapsible>
                                    </VStack>
                                </Card>
                            </StackItem>
                        </Stack>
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
        </Dialog >
    );
}
