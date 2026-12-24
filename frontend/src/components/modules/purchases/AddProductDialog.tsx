import { NativeSelect } from "@/components/ui/native-select"
import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
    Dialog,
    DialogContent,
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
import { usePurchaseConfigs } from '@/hooks/use-app-config';
import { useMediaQuery } from "@/hooks/use-media-query";
import { Package, ArrowRight, Plus, Search, Check, Zap, Box, Layers, DollarSign, Image as ImageIcon, Loader2, Sparkles, Building2, Tag } from "lucide-react";
import { cn, resolveImageUrl } from "@/lib/utils";
import Image from "next/image";
import { ImageUploadInput } from "@/components/ui/image-upload-input";

const VOLTAGE_OPTIONS = ['127V', '220V', 'BIVOLT'];

const LabeledInput = ({ label, className, unit, value, onChange, placeholder, type, onFocus, step, ...props }: any) => {
    const isNumber = type === 'number';
    const displayValue = isNumber ? (value === 0 || value === '0' || value === undefined || value === null ? '' : value) : (value ?? '');
    const displayPlaceholder = placeholder !== undefined ? placeholder : (isNumber ? '0' : undefined);

    const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
        e.target.select();
        if (onFocus) onFocus(e);
    };

    return (
        <div className="space-y-1 w-full">
            {label && (
                <div className="flex items-center justify-between">
                    <Label className="text-[11px] font-medium text-muted-foreground">{label}</Label>
                    {unit && <span className="text-[10px] font-mono text-muted-foreground/60">{unit}</span>}
                </div>
            )}
            <Input 
                type={type}
                step={step ?? (isNumber ? 'any' : undefined)}
                value={displayValue}
                placeholder={displayPlaceholder}
                onChange={onChange}
                onFocus={handleFocus}
                className={cn(
                    "h-9 text-xs bg-background border-border rounded-md font-medium focus-visible:ring-1 focus-visible:ring-primary transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none", 
                    className
                )} 
                {...props} 
            />
        </div>
    );
};

const LabeledSelect = ({ label, options, value, onChange, placeholder }: any) => (
    <div className="space-y-1 w-full">
        {label && <Label className="text-[11px] font-medium text-muted-foreground">{label}</Label>}
        <Select value={value} onValueChange={onChange}>
            <SelectTrigger className="h-9 text-xs bg-background border-border rounded-md font-medium transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none">
                <SelectValue placeholder={placeholder} />
            </SelectTrigger>
            <SelectContent className="text-xs">
                {options.map((opt: string) => (
                    <SelectItem key={opt} value={opt} className="text-xs">{opt}</SelectItem>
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

    const [selectedContainerId, setSelectedContainerId] = useState<number | "operation">(() => {
        if (container && container.id !== -1) return container.id;
        return "operation";
    });

    useEffect(() => {
        if (container && container.id !== -1) {
            setSelectedContainerId(container.id);
        } else {
            setSelectedContainerId("operation");
        }
    }, [container]);

    const targetContainer = selectedContainerId === "operation" 
        ? null 
        : (allContainers.find(c => c.id === selectedContainerId) || (container && container.id !== -1 ? container : null));
    const isMobile = useMediaQuery('(max-width: 1023px)');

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
        voltage: "127V", quantity: 0, fob_unit_price: 0, selling_price: 0, sku: "",
    });
    const [variant220, setVariant220] = useState<Partial<PurchaseItemVariantCreate>>({
        voltage: "220V", quantity: 0, fob_unit_price: 0, selling_price: 0, sku: "",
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

        const isDualProduct = item.voltage_mode === "dual" || (Boolean(item.sku_127v) && Boolean(item.sku_220v));
        const effectiveVoltageMode = isDualProduct ? "dual" : "single";

        const v127 = item.variants?.find(v => v.voltage === "127V");
        const v220 = item.variants?.find(v => v.voltage === "220V");

        const fobPrice = item.unit_fob || 0;
        const sellingPrice = item.sale_price || 0;
        const exwPrice = item.unit_exw || fobPrice;

        const v127Fob = v127?.fob_unit_price ?? fobPrice;
        const v127Sale = v127?.selling_price ?? sellingPrice;
        const v220Fob = v220?.fob_unit_price ?? fobPrice;
        const v220Sale = v220?.selling_price ?? sellingPrice;

        setFormData({
            ...formData,
            product_name: item.product_name,
            product_code: item.product_code || "",
            product_sku: initialSku,
            voltage: isDualProduct ? undefined : initialVoltage,
            voltage_mode: effectiveVoltageMode,
            unit_fob: fobPrice,
            sale_price: sellingPrice,
            unit_exw: exwPrice,
            sku_127v: item.sku_127v || "",
            sku_220v: item.sku_220v || "",
            sku_bivolt: item.sku_bivolt || "",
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

        setVariant127(prev => ({
            ...prev,
            voltage: "127V",
            sku: item.sku_127v || v127?.sku || "",
            fob_unit_price: v127Fob,
            selling_price: v127Sale,
        }));
        setVariant220(prev => ({
            ...prev,
            voltage: "220V",
            sku: item.sku_220v || v220?.sku || "",
            fob_unit_price: v220Fob,
            selling_price: v220Sale,
        }));

        setShowCatalog(false);
        toast.info(`Produto "${item.product_name}" selecionado`, {
            description: "Informações técnicas, voltagem e preços preenchidos."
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
        const isDual = formData.voltage_mode === "dual";
        let remainingQty = isDual 
            ? ((variant127.quantity || 0) + (variant220.quantity || 0))
            : (formData.quantity || 0);
        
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
        if (loading) return;

        const effectiveOpId = operationId || (container as any)?.operation_id || (allContainers[0] as any)?.operation_id;
        const hasContainer = !!(targetContainer && targetContainer.id !== -1);

        if (!hasContainer && !effectiveOpId) {
            toast.error("Nenhum contêiner ou operação identificada para vincular o produto");
            return;
        }

        const isDual = formData.voltage_mode === "dual";
        const totalFormQty = isDual 
            ? ((variant127.quantity || 0) + (variant220.quantity || 0))
            : (formData.quantity || 0);

        if (!formData.product_name?.trim()) {
            toast.error("Informe o nome do produto");
            return;
        }

        if (totalFormQty <= 0) {
            toast.error("Informe a quantidade do produto");
            return;
        }

        // Check if saving to a specific container
        if (hasContainer && targetContainer) {
            const maxCapacity = getMaxCapacity();
            const currentCbm = targetContainer.items?.reduce((acc, i) => acc + (i.total_cbm || 0), 0) || 0;

            const l = formData.carton_length || 0;
            const w = formData.carton_width || 0;
            const h = formData.carton_height || 0;
            const qpc = formData.quantity_per_carton || 1;
            const cbmPerCarton = (l * w * h) / 1_000_000;
            const cbmPerUnit = cbmPerCarton / qpc;

            const additionalCbm = totalFormQty * cbmPerUnit;

            if (currentCbm + additionalCbm > maxCapacity) {
                setDistributionPlan(buildDistributionPlan());
                setShowOverflow(true);
                return;
            }

            await processSubmit(targetContainer.id, totalFormQty);
            return;
        }

        // Saving directly to operation level (Visão Geral or operation with no containers)
        await processSubmit(undefined, totalFormQty);
    };

    const processSubmit = async (targetContainerId: number | undefined, quantity: number) => {
        setLoading(true);
        try {
            await executeSaveItem(targetContainerId, quantity);
            toast.success("Produto adicionado com sucesso!");
            resetForm();
            onSuccess();
        } catch (error: any) {
            console.error("Erro ao salvar produto:", error);
            const detail = error?.response?.data?.detail;
            let msg = "Erro ao salvar produto";
            if (typeof detail === "string") {
                msg = detail;
            } else if (Array.isArray(detail) && detail.length > 0 && detail[0].msg) {
                msg = detail[0].msg;
            } else if (error?.message) {
                msg = error.message;
            }
            toast.error(msg);
        } finally {
            setLoading(false);
        }
    };

    const executeSaveItem = async (targetContainerId: number | undefined, quantity: number) => {
        const effectiveOpId = operationId || (container as any)?.operation_id || (allContainers[0] as any)?.operation_id;
        const isDual = formData.voltage_mode === "dual";
        const variants: PurchaseItemVariantCreate[] | undefined = isDual ? [
            { 
                voltage: "127V", 
                quantity: variant127.quantity || 0, 
                fob_unit_price: parseFloat(variant127.fob_unit_price as any) || 0, 
                selling_price: parseFloat(variant127.selling_price as any) || 0, 
                sku: variant127.sku || undefined 
            },
            { 
                voltage: "220V", 
                quantity: variant220.quantity || 0, 
                fob_unit_price: parseFloat(variant220.fob_unit_price as any) || 0, 
                selling_price: parseFloat(variant220.selling_price as any) || 0, 
                sku: variant220.sku || undefined 
            },
        ] : undefined;

        const totalFormQty = isDual 
            ? ((variant127.quantity || 0) + (variant220.quantity || 0))
            : (formData.quantity || 0);

        if (isDual && variants && quantity !== totalFormQty && totalFormQty > 0) {
            const ratio = quantity / totalFormQty;
            variants[0].quantity = Math.round((variant127.quantity || 0) * ratio);
            variants[1].quantity = quantity - variants[0].quantity;
        }

        let unit_fob = parseFloat(formData.unit_fob as any) || 0;
        let sale_price = parseFloat(formData.sale_price as any) || 0;

        if (isDual && totalFormQty > 0) {
            const q127 = variants ? variants[0].quantity : (variant127.quantity || 0);
            const q220 = variants ? variants[1].quantity : (variant220.quantity || 0);
            const totalQ = q127 + q220;
            if (totalQ > 0) {
                const totalFob = (q127 * (parseFloat(variant127.fob_unit_price as any) || 0)) + 
                                 (q220 * (parseFloat(variant220.fob_unit_price as any) || 0));
                unit_fob = totalFob / totalQ;
                const totalSale = (q127 * (parseFloat(variant127.selling_price as any) || 0)) + 
                                  (q220 * (parseFloat(variant220.selling_price as any) || 0));
                sale_price = totalSale / totalQ;
            }
        }

        const effectiveQuantity = isDual && variants 
            ? (variants[0].quantity + variants[1].quantity) 
            : quantity;

        const payload = {
            ...formData,
            quantity: effectiveQuantity,
            order_id: targetContainerId,
            operation_id: (!targetContainerId || container?.id === -1 || !container) ? effectiveOpId : undefined,
            unit_fob,
            unit_exw: unit_fob,
            sale_price,
            carton_length: parseFloat(formData.carton_length as any) || 0,
            carton_width: parseFloat(formData.carton_width as any) || 0,
            carton_height: parseFloat(formData.carton_height as any) || 0,
            carton_net_weight: parseFloat(formData.carton_net_weight as any) || 0,
            carton_gross_weight: parseFloat(formData.carton_gross_weight as any) || 0,
            quantity_per_carton: parseInt(formData.quantity_per_carton as any) || 1,
            voltage_mode: formData.voltage_mode || "single",
            voltage: formData.voltage_mode === "single" ? (formData.voltage || "BIVOLT") : undefined,
            ncm_code: formData.ncm_code?.trim() || (ncms.length > 0 ? ncms[0].ncm_code : "8516.79.90"),
            sku_127v: isDual ? (variant127.sku || undefined) : undefined,
            sku_220v: isDual ? (variant220.sku || undefined) : undefined,
            variants,
        } as PurchaseItemCreate;

        if ((!targetContainerId || container?.id === -1 || !container) && effectiveOpId) {
            await createOperationItem(effectiveOpId, payload);
        } else if (targetContainerId !== undefined) {
            await createItem(targetContainerId, payload);
        } else {
            throw new Error("Nenhum contêiner ou operação identificado para salvar o produto.");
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
        setVariant127({ voltage: "127V", quantity: 0, fob_unit_price: 0, selling_price: 0, sku: "" });
        setVariant220({ voltage: "220V", quantity: 0, fob_unit_price: 0, selling_price: 0, sku: "" });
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

    const calcTotalRevenue = () => {
        if (formData.voltage_mode === "single") {
            return (formData.quantity || 0) * (formData.sale_price || 0);
        }
        return ((variant127.quantity || 0) * (variant127.selling_price || 0)) + 
               ((variant220.quantity || 0) * (variant220.selling_price || 0));
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            {trigger ? (
                <DialogTrigger asChild>
                    {trigger}
                </DialogTrigger>
            ) : externalOpen === undefined ? (
                <DialogTrigger asChild>
                    <Button size="sm" className="group px-3.5 font-semibold bg-zinc-900 text-white hover:bg-zinc-800 rounded-lg gap-1.5 cursor-pointer transition-[transform,background-color,color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.97] motion-reduce:transform-none motion-reduce:transition-none">
                        <Plus className="w-3.5 h-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:rotate-90 motion-reduce:transform-none" />
                        <span>Adicionar Produto</span>
                    </Button>
                </DialogTrigger>
            ) : null}
            
            <DialogContent className="sm:max-w-6xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-white text-foreground border border-border shadow-2xl rounded-xl duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] data-[state=open]:slide-in-from-bottom-2 data-[state=closed]:slide-out-to-bottom-1 motion-reduce:duration-0">
                
                {/* ── Dialog Header (Pareto Standard) ── */}
                <div className="group/dialog-header px-4 py-3.5 sm:px-6 sm:py-4 bg-muted/20 border-b border-border flex flex-wrap items-center justify-between gap-3 shrink-0">
                    <div className="flex min-w-0 items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover/dialog-header:scale-105 motion-reduce:transform-none">
                            <Box className="w-4 h-4" />
                        </div>
                        <div>
                            <DialogTitle className="text-base font-semibold tracking-tight text-foreground font-display">
                                {targetContainer?.name ? 'Adicionar Produto ao Contêiner' : 'Adicionar Produto à Operação'}
                            </DialogTitle>
                            <p className="text-xs text-muted-foreground mt-0.5">
                                {targetContainer?.name ? `Destino: ${targetContainer.name}` : 'Operação de Compras'} · Preencha especificações técnicas e volumetria
                            </p>
                        </div>
                    </div>

                    <div className="flex max-sm:w-full items-center gap-2">
                        {(!container || container.id === -1) && allContainers.filter(c => c.id !== -1).length > 0 ? (
                            <div className="flex max-sm:w-full items-center gap-1.5 text-xs">
                                <span className="text-[11px] text-muted-foreground font-medium">Destino:</span>
                                <NativeSelect
                                    value={selectedContainerId}
                                    onChange={(e) => setSelectedContainerId(e.target.value === "operation" ? "operation" : Number(e.target.value))}
                                    className="h-7 max-sm:h-10 max-sm:flex-1 text-xs bg-white dark:bg-zinc-800 border border-border rounded-md px-2 py-0.5 font-medium text-foreground cursor-pointer focus:outline-none focus:ring-1 focus:ring-primary"
                                >
                                    <option value="operation">Operação (Geral)</option>
                                    {allContainers.filter(c => c.id !== -1).map(c => (
                                        <option key={c.id} value={c.id}>{c.name || `Contêiner #${c.id}`}</option>
                                    ))}
                                </NativeSelect>
                            </div>
                        ) : targetContainer?.name ? (
                            <Badge variant="secondary" size="sm" className="hidden sm:inline-flex font-mono">
                                {targetContainer.name}
                            </Badge>
                        ) : null}
                    </div>
                </div>

                {/* ── Scrollable Dialog Body ── */}
                <div className="flex-1 overflow-y-auto p-4 sm:px-6 sm:py-6">
                    <form onSubmit={handleInitialSubmit}>
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                            
                            {/* ── Left 8 Columns (Form Fields) ── */}
                            <div className="lg:col-span-8 space-y-6">
                                
                                {/* 1. Informações Básicas */}
                                <div className="bg-card border border-border rounded-lg p-4 space-y-3 motion-safe:animate-enter-smooth motion-reduce:animate-none transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none" style={{ animationDelay: "40ms" }}>
                                    <div className="flex items-center gap-2 pb-2 border-b border-border">
                                        <Tag className="w-3.5 h-3.5 text-muted-foreground" />
                                        <h3 className="text-xs font-semibold tracking-tight text-foreground font-display">
                                            Informações Básicas do Produto
                                        </h3>
                                    </div>

                                    <div className="space-y-3">
                                        {/* Product Autocomplete Search */}
                                        <div className="relative">
                                            <LabeledInput
                                                label="Produto (Busca no Catálogo ou Novo Nome)"
                                                placeholder="Digite o nome do produto..."
                                                value={formData.product_name || ""}
                                                onChange={(e: any) => { 
                                                    setFormData({ ...formData, product_name: e.target.value }); 
                                                    setShowCatalog(true); 
                                                }}
                                            />
                                            {showCatalog && filteredCatalog.length > 0 && (
                                                <>
                                                    <div className="fixed inset-0 z-[55]" onClick={() => setShowCatalog(false)} />
                                                    <div className="absolute top-full left-0 right-0 z-[60] mt-1 bg-white dark:bg-zinc-900 border border-border shadow-xl rounded-lg max-h-[240px] overflow-y-auto motion-safe:animate-enter-smooth motion-reduce:animate-none">
                                                        <div className="px-3 py-1.5 border-b border-border bg-muted/40 text-[10px] font-semibold uppercase text-muted-foreground tracking-wider">
                                                            Produtos Registrados no Catálogo
                                                        </div>
                                                        {filteredCatalog.map(item => (
                                                            <div 
                                                                key={item.id} 
                                                                className="px-3 py-2.5 hover:bg-muted/40 active:bg-muted/60 cursor-pointer text-xs border-b border-border/50 last:border-0 flex items-center justify-between group transition-[background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.995] motion-reduce:transform-none" 
                                                                onClick={() => handleSelectProduct(item)}
                                                            >
                                                                <div className="flex flex-col">
                                                                    <span className="font-semibold text-foreground">{item.product_name}</span>
                                                                    <span className="text-[10px] text-muted-foreground font-mono mt-0.5">NCM: {item.ncm_code || '—'} · {item.supplier || 'Fornecedor'}</span>
                                                                </div>
                                                                <Check className="w-4 h-4 text-emerald-600 opacity-0 group-hover:opacity-100 transition-opacity" />
                                                            </div>
                                                        ))}
                                                    </div>
                                                </>
                                            )}
                                        </div>

                                        <LabeledInput
                                            label="Descrição Detalhada"
                                            placeholder="Detalhes de acabamento, materiais, embalagem..."
                                            value={formData.description || ""}
                                            onChange={(e: any) => setFormData({ ...formData, description: e.target.value })}
                                        />
                                    </div>
                                </div>

                                {/* 2. Voltagem & Precificação */}
                                <div className="bg-card border border-border rounded-lg p-4 space-y-4 motion-safe:animate-enter-smooth motion-reduce:animate-none transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none" style={{ animationDelay: "85ms" }}>
                                    <div className="flex items-center justify-between pb-2 border-b border-border">
                                        <div className="flex items-center gap-2">
                                            <Zap className="w-3.5 h-3.5 text-amber-500" />
                                            <h3 className="text-xs font-semibold tracking-tight text-foreground font-display">
                                                Configuração de Voltagem & Custos
                                            </h3>
                                        </div>

                                        {/* Segmented Mode Switch */}
                                        <SegmentedControl<"single" | "dual">
                                            size="xs"
                                            aria-label="Modo de voltagem"
                                            value={formData.voltage_mode === "dual" ? "dual" : "single"}
                                            onChange={(mode) => {
                                                if (mode === "single") {
                                                    setFormData(prev => ({
                                                        ...prev,
                                                        voltage_mode: "single",
                                                        unit_fob: prev.unit_fob || variant127.fob_unit_price || variant220.fob_unit_price || 0,
                                                        sale_price: prev.sale_price || variant127.selling_price || variant220.selling_price || 0,
                                                        product_sku: prev.product_sku || variant127.sku || variant220.sku || "",
                                                    }));
                                                    return;
                                                }

                                                setFormData(prev => ({ ...prev, voltage_mode: "dual", voltage: undefined }));
                                                setVariant127(prev => ({
                                                    ...prev,
                                                    fob_unit_price: prev.fob_unit_price || formData.unit_fob || 0,
                                                    selling_price: prev.selling_price || formData.sale_price || 0,
                                                    sku: prev.sku || formData.sku_127v || (formData.voltage === "127V" ? formData.product_sku : "") || "",
                                                }));
                                                setVariant220(prev => ({
                                                    ...prev,
                                                    fob_unit_price: prev.fob_unit_price || formData.unit_fob || 0,
                                                    selling_price: prev.selling_price || formData.sale_price || 0,
                                                    sku: prev.sku || formData.sku_220v || (formData.voltage === "220V" ? formData.product_sku : "") || "",
                                                }));
                                            }}
                                            items={[
                                                { id: "single", label: "Voltagem Única" },
                                                { id: "dual", label: "Voltagem Dupla (127V + 220V)" },
                                            ]}
                                        />
                                    </div>

                                    {/* Single Mode Form */}
                                    {formData.voltage_mode !== "dual" ? (
                                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 motion-safe:animate-enter-smooth motion-reduce:animate-none">
                                            <div className="col-span-1">
                                                <LabeledSelect
                                                    label="Voltagem"
                                                    placeholder="Selecione"
                                                    options={VOLTAGE_OPTIONS}
                                                    value={formData.voltage || ""}
                                                    onChange={(v: string) => setFormData({ ...formData, voltage: v })}
                                                />
                                            </div>
                                            <div className="col-span-1">
                                                <LabeledInput 
                                                    type="number" 
                                                    label="FOB Unitário" 
                                                    unit="US$" 
                                                    value={formData.unit_fob} 
                                                    onChange={(e: any) => setFormData({ ...formData, unit_fob: parseFloat(e.target.value) || 0 })} 
                                                />
                                            </div>
                                            <div className="col-span-1">
                                                <LabeledInput 
                                                    type="number" 
                                                    label="Preço Venda" 
                                                    unit="R$" 
                                                    value={formData.sale_price} 
                                                    onChange={(e: any) => setFormData({ ...formData, sale_price: parseFloat(e.target.value) || 0 })} 
                                                />
                                            </div>
                                            <div className="col-span-1">
                                                <LabeledInput 
                                                    type="number" 
                                                    label="Quantidade" 
                                                    unit="un" 
                                                    value={formData.quantity} 
                                                    onChange={(e: any) => setFormData({ ...formData, quantity: parseInt(e.target.value) || 0 })} 
                                                />
                                            </div>
                                            <div className="col-span-1">
                                                <LabeledInput 
                                                    label="SKU" 
                                                    placeholder="Ex: AF-127" 
                                                    value={formData.product_sku || ""} 
                                                    onChange={(e: any) => setFormData({ ...formData, product_sku: e.target.value })} 
                                                />
                                            </div>
                                        </div>
                                    ) : (
                                        /* Dual Mode Form (127V & 220V) */
                                        <div className="space-y-3 motion-safe:animate-enter-smooth motion-reduce:animate-none">
                                            {/* 127V Variant Card */}
                                            <div className="p-3 rounded-lg bg-muted/20 border border-border space-y-2 transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-xs font-bold text-foreground">Variante 127V</span>
                                                    <Badge variant="secondary" size="xs" className="font-mono">127 Volts</Badge>
                                                </div>
                                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                                    <LabeledInput 
                                                        type="number" 
                                                        label="FOB Unitário" 
                                                        unit="US$" 
                                                        value={variant127.fob_unit_price} 
                                                        onChange={(e: any) => setVariant127({ ...variant127, fob_unit_price: parseFloat(e.target.value) || 0 })} 
                                                    />
                                                    <LabeledInput 
                                                        type="number" 
                                                        label="Preço Venda" 
                                                        unit="R$" 
                                                        value={variant127.selling_price} 
                                                        onChange={(e: any) => setVariant127({ ...variant127, selling_price: parseFloat(e.target.value) || 0 })} 
                                                    />
                                                    <LabeledInput 
                                                        type="number" 
                                                        label="Quantidade" 
                                                        unit="un" 
                                                        value={variant127.quantity} 
                                                        onChange={(e: any) => { 
                                                            const q = parseInt(e.target.value) || 0; 
                                                            setVariant127({ ...variant127, quantity: q }); 
                                                            setFormData({ ...formData, quantity: q + (variant220.quantity || 0) }); 
                                                        }} 
                                                    />
                                                    <LabeledInput 
                                                        label="SKU 127V" 
                                                        placeholder="SKU-127V" 
                                                        value={variant127.sku || ""} 
                                                        onChange={(e: any) => setVariant127({ ...variant127, sku: e.target.value })} 
                                                    />
                                                </div>
                                            </div>

                                            {/* 220V Variant Card */}
                                            <div className="p-3 rounded-lg bg-muted/20 border border-border space-y-2 transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-xs font-bold text-foreground">Variante 220V</span>
                                                    <Badge variant="secondary" size="xs" className="font-mono">220 Volts</Badge>
                                                </div>
                                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                                    <LabeledInput 
                                                        type="number" 
                                                        label="FOB Unitário" 
                                                        unit="US$" 
                                                        value={variant220.fob_unit_price} 
                                                        onChange={(e: any) => setVariant220({ ...variant220, fob_unit_price: parseFloat(e.target.value) || 0 })} 
                                                    />
                                                    <LabeledInput 
                                                        type="number" 
                                                        label="Preço Venda" 
                                                        unit="R$" 
                                                        value={variant220.selling_price} 
                                                        onChange={(e: any) => setVariant220({ ...variant220, selling_price: parseFloat(e.target.value) || 0 })} 
                                                    />
                                                    <LabeledInput 
                                                        type="number" 
                                                        label="Quantidade" 
                                                        unit="un" 
                                                        value={variant220.quantity} 
                                                        onChange={(e: any) => { 
                                                            const q = parseInt(e.target.value) || 0; 
                                                            setVariant220({ ...variant220, quantity: q }); 
                                                            setFormData({ ...formData, quantity: (variant127.quantity || 0) + q }); 
                                                        }} 
                                                    />
                                                    <LabeledInput 
                                                        label="SKU 220V" 
                                                        placeholder="SKU-220V" 
                                                        value={variant220.sku || ""} 
                                                        onChange={(e: any) => setVariant220({ ...variant220, sku: e.target.value })} 
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* 3. Dados de Embalagem & Envio */}
                                <div className="bg-card border border-border rounded-lg p-4 space-y-3 motion-safe:animate-enter-smooth motion-reduce:animate-none transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none" style={{ animationDelay: "130ms" }}>
                                    <div className="flex items-center gap-2 pb-2 border-b border-border">
                                        <Box className="w-3.5 h-3.5 text-muted-foreground" />
                                        <h3 className="text-xs font-semibold tracking-tight text-foreground font-display">
                                            Dimensões & Peso da Embalagem (Master Carton)
                                        </h3>
                                    </div>

                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                        <LabeledInput 
                                            type="number" 
                                            label="Comprimento (L)" 
                                            unit="cm" 
                                            value={formData.carton_length} 
                                            onChange={(e: any) => setFormData({ ...formData, carton_length: parseFloat(e.target.value) || 0 })} 
                                        />
                                        <LabeledInput 
                                            type="number" 
                                            label="Largura (W)" 
                                            unit="cm" 
                                            value={formData.carton_width} 
                                            onChange={(e: any) => setFormData({ ...formData, carton_width: parseFloat(e.target.value) || 0 })} 
                                        />
                                        <LabeledInput 
                                            type="number" 
                                            label="Altura (H)" 
                                            unit="cm" 
                                            value={formData.carton_height} 
                                            onChange={(e: any) => setFormData({ ...formData, carton_height: parseFloat(e.target.value) || 0 })} 
                                        />
                                        <LabeledInput 
                                            type="number" 
                                            label="Peso Líquido (Net)" 
                                            unit="kg" 
                                            value={formData.carton_net_weight} 
                                            onChange={(e: any) => setFormData({ ...formData, carton_net_weight: parseFloat(e.target.value) || 0 })} 
                                        />
                                        <LabeledInput 
                                            type="number" 
                                            label="Peso Bruto (Gross)" 
                                            unit="kg" 
                                            value={formData.carton_gross_weight} 
                                            onChange={(e: any) => setFormData({ ...formData, carton_gross_weight: parseFloat(e.target.value) || 0 })} 
                                        />
                                        <LabeledInput 
                                            type="number" 
                                            label="Qtd por Carton" 
                                            unit="un/ctn" 
                                            value={formData.quantity_per_carton} 
                                            onChange={(e: any) => setFormData({ ...formData, quantity_per_carton: parseInt(e.target.value) || 1 })} 
                                        />
                                    </div>
                                </div>

                                {/* 4. Dados Fiscais & Fabricante */}
                                <div className="bg-card border border-border rounded-lg p-4 space-y-3 motion-safe:animate-enter-smooth motion-reduce:animate-none transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none" style={{ animationDelay: "175ms" }}>
                                    <div className="flex items-center gap-2 pb-2 border-b border-border">
                                        <Building2 className="w-3.5 h-3.5 text-muted-foreground" />
                                        <h3 className="text-xs font-semibold tracking-tight text-foreground font-display">
                                            Classificação Fiscal & Fabricante
                                        </h3>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        <LabeledSelect
                                            label="Classificação NCM"
                                            placeholder="Escolha a NCM..."
                                            options={ncms.map(n => n.ncm_code)}
                                            value={formData.ncm_code || ""}
                                            onChange={(v: string) => setFormData({ ...formData, ncm_code: v })}
                                        />
                                        <LabeledInput 
                                            label="Código da Fábrica" 
                                            placeholder="Ex: NH-889" 
                                            value={formData.product_code || ""} 
                                            onChange={(e: any) => setFormData({ ...formData, product_code: e.target.value })} 
                                        />
                                        <LabeledInput 
                                            label="Fabricante / Fornecedor" 
                                            placeholder="Ex: Ningbo Haus" 
                                            value={formData.supplier || ""} 
                                            onChange={(e: any) => setFormData({ ...formData, supplier: e.target.value })} 
                                        />
                                    </div>

                                    <ImageUploadInput 
                                        label="Foto do Produto" 
                                        value={formData.photo_url || ""} 
                                        onChange={(val) => setFormData({ ...formData, photo_url: val })} 
                                    />
                                </div>

                            </div>

                            {/* ── Right 4 Columns (Executive Summary & Live Preview) ── */}
                            <div className="lg:col-span-4 lg:sticky lg:top-0 space-y-4">
                                <div className="card-surface-elevated bg-card border border-border rounded-xl p-5 space-y-4 motion-safe:animate-enter-smooth motion-reduce:animate-none transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none" style={{ animationDelay: "110ms" }}>
                                    
                                    {/* Sidebar Header */}
                                    <div className="flex items-center justify-between pb-3 border-b border-border">
                                        <h3 className="text-xs font-semibold tracking-tight text-foreground font-display">
                                            Resumo da Compra
                                        </h3>
                                        <Badge variant="secondary" size="xs" className="font-mono">
                                            Live Preview
                                        </Badge>
                                    </div>

                                    {/* Product Preview Card */}
                                    <div className="p-3 rounded-lg bg-muted/20 border border-border flex items-center gap-3">
                                        <div className="w-12 h-12 rounded-lg bg-muted/40 border border-border overflow-hidden relative shrink-0 flex items-center justify-center">
                                            {formData.photo_url ? (
                                                <img 
                                                    src={resolveImageUrl(formData.photo_url)} 
                                                    alt="Preview" 
                                                    className="w-full h-full object-cover" 
                                                />
                                            ) : (
                                                <Package className="w-5 h-5 text-muted-foreground/50" />
                                            )}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div className="text-xs font-bold text-foreground truncate">
                                                {formData.product_name || "Produto Sem Nome"}
                                            </div>
                                            <div className="text-[10px] text-muted-foreground font-mono truncate mt-0.5">
                                                {formData.product_code || "Sem Código"} · {formData.supplier || "Fornecedor"}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Key Totals Breakdown */}
                                    <div className="space-y-2.5 pt-1 text-xs">
                                        <div className="flex justify-between items-center py-0.5">
                                            <span className="text-muted-foreground">Preço FOB Total:</span>
                                            <span className="font-mono font-bold text-foreground">
                                                US$ {calcTotalFob().toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </span>
                                        </div>

                                        <div className="flex justify-between items-center py-0.5">
                                            <span className="text-muted-foreground">Quantidade Total:</span>
                                            <span className="font-mono font-semibold text-foreground">
                                                {calcTotalUnits().toLocaleString('pt-BR')} un
                                            </span>
                                        </div>

                                        <div className="flex justify-between items-center py-0.5">
                                            <span className="text-muted-foreground">Volume Estimado (CBM):</span>
                                            <span className="font-mono font-semibold text-foreground">
                                                {calcTotalCbm().toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} m³
                                            </span>
                                        </div>

                                        <div className="pt-2 border-t border-border flex justify-between items-center">
                                            <span className="text-xs font-semibold text-foreground">Venda Total Est.:</span>
                                            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                                                R$ {calcTotalRevenue().toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Primary Executive Button */}
                                    <Button
                                        type="button"
                                        disabled={loading}
                                        onClick={handleInitialSubmit as any}
                                        className="w-full h-9 max-sm:h-11 mt-2 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 rounded-lg flex items-center justify-center gap-2 cursor-pointer transition-[transform,background-color,color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:-translate-y-px motion-safe:active:translate-y-0 motion-safe:active:scale-[0.98] motion-reduce:transform-none motion-reduce:transition-none"
                                    >
                                        {loading ? (
                                            <>
                                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                <span>Salvando Produto...</span>
                                            </>
                                        ) : (
                                            <>
                                                <Check className="w-3.5 h-3.5" />
                                                <span>Salvar Produto</span>
                                            </>
                                        )}
                                    </Button>

                                </div>
                            </div>

                        </div>
                    </form>
                </div>

            </DialogContent>
            
            {/* ── Smart Distribution Dialog (Pareto Standard) ── */}
            <AlertDialog open={showOverflow} onOpenChange={setShowOverflow}>
                <AlertDialogContent className="sm:max-w-lg bg-card text-foreground border border-border rounded-xl shadow-2xl p-6 duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] data-[state=open]:slide-in-from-bottom-2 data-[state=closed]:slide-out-to-bottom-1 motion-reduce:duration-0">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2 text-base font-semibold tracking-tight font-display text-foreground">
                            <Package className="w-4 h-4 text-primary" />
                            Distribuição Inteligente de Contêiner
                        </AlertDialogTitle>
                        <AlertDialogDescription asChild>
                            <div className="space-y-3 pt-2 text-xs text-muted-foreground">
                                <p>
                                    O produto <strong className="text-foreground">{formData.product_name}</strong> ({formData.quantity} un.) 
                                    excede a capacidade livre deste contêiner. O sistema vai distribuí-lo automaticamente:
                                </p>
                                
                                <div className="bg-muted/30 rounded-lg border border-border p-3 space-y-2">
                                    {distributionPlan.map((slot, i) => (
                                        <div key={i} className="flex items-center gap-2 text-xs motion-safe:animate-enter-smooth motion-reduce:animate-none" style={{ animationDelay: `${60 + i * 45}ms` }}>
                                            {slot.isNew ? (
                                                <Plus className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                            ) : (
                                                <ArrowRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                            )}
                                            <span className="font-mono font-bold text-foreground">
                                                {slot.quantity} un.
                                            </span>
                                            <ArrowRight className="w-3 h-3 text-muted-foreground/40 shrink-0" />
                                            <span className={slot.isNew ? "text-emerald-600 font-medium" : "text-foreground"}>
                                                {slot.containerName}
                                                {slot.isNew && " (será criado)"}
                                            </span>
                                        </div>
                                    ))}
                                </div>

                                {distributionPlan.some(s => s.isNew) && (
                                    <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                                        ⚠ {distributionPlan.filter(s => s.isNew).length} novo(s) contêiner(es) será(ão) criado(s) automaticamente.
                                    </p>
                                )}
                            </div>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="flex-row items-center justify-end gap-2 mt-4">
                        <AlertDialogCancel disabled={overflowLoading} className="h-8 text-xs font-medium bg-card border-border hover:bg-muted text-foreground rounded-lg cursor-pointer transition-[transform,background-color,color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.97] motion-reduce:transform-none motion-reduce:transition-none">
                            Cancelar
                        </AlertDialogCancel>
                        <Button
                            disabled={overflowLoading}
                            onClick={handleSmartDistribute}
                            className="h-8 px-3.5 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 rounded-lg cursor-pointer transition-[transform,background-color,color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.97] motion-reduce:transform-none motion-reduce:transition-none"
                        >
                            {overflowLoading ? "Distribuindo..." : "Confirmar Distribuição"}
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </Dialog>
    );
}
