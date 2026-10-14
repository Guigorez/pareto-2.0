'use client';

import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Dialog,
    DialogContent,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { PurchaseItem, PurchaseItemUpdate, updateItem, updateOperationItem, fetchNcms, NcmTax, PurchaseOrder, fetchProductCatalog } from "@/api/purchase";
import { getMoldFactories, MoldFactory } from "@/api/factory";
import { toast } from "sonner";
import { usePurchaseConfigs } from '@/hooks/use-app-config';
import { Package, Check, Zap, Box, Tag, Building2, Loader2, Edit3 } from "lucide-react";
import { useMediaQuery } from "@/hooks/use-media-query";
import { cn, resolveImageUrl } from "@/lib/utils";
import Image from "next/image";
import { ImageUploadInput } from "@/components/ui/image-upload-input";

interface EditProductDialogProps {
    item: PurchaseItem | null;
    container: PurchaseOrder | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSuccess: () => void;
}

const VOLTAGE_OPTIONS = ["127V", "220V", "BIVOLT"];

interface LabeledInputProps extends React.ComponentProps<typeof Input> {
    label?: string;
    unit?: string;
}

const LabeledInput = ({ label, className, unit, value, onChange, placeholder, type, onFocus, step, ...props }: LabeledInputProps) => {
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
                    "h-8 text-xs bg-background border-border rounded-md font-medium focus-visible:ring-1 focus-visible:ring-primary", 
                    className
                )} 
                {...props} 
            />
        </div>
    );
};

interface LabeledSelectProps {
    label?: string;
    options: string[];
    value?: string;
    onChange: (value: string) => void;
    placeholder?: string;
}

const LabeledSelect = ({ label, options, value, onChange, placeholder }: LabeledSelectProps) => (
    <div className="space-y-1 w-full">
        {label && <Label className="text-[11px] font-medium text-muted-foreground">{label}</Label>}
        <Select value={value} onValueChange={onChange}>
            <SelectTrigger className="h-8 text-xs bg-background border-border rounded-md font-medium">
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

export function EditProductDialog({ item, container, open, onOpenChange, onSuccess }: EditProductDialogProps) {
    const purchaseConfigs = usePurchaseConfigs();
    
    const [loading, setLoading] = useState(false);
    const [ncms, setNcms] = useState<NcmTax[]>([]);
    const [moldFactories, setMoldFactories] = useState<MoldFactory[]>([]);
    const [productCatalog, setProductCatalog] = useState<PurchaseItem[]>([]);
    const [showCatalog, setShowCatalog] = useState(false);
    const [selectedCatalogItem, setSelectedCatalogItem] = useState<PurchaseItem | null>(null);

    const [formData, setFormData] = useState<Partial<PurchaseItem>>({});

    interface EditableVariant {
        id?: number;
        voltage: string;
        quantity: number;
        fob_unit_price: number;
        selling_price: number;
        sku: string;
    }

    const [variant127, setVariant127] = useState<EditableVariant>({
        voltage: "127V", quantity: 0, fob_unit_price: 0, selling_price: 0, sku: ""
    });
    const [variant220, setVariant220] = useState<EditableVariant>({
        voltage: "220V", quantity: 0, fob_unit_price: 0, selling_price: 0, sku: ""
    });

    useEffect(() => {
        if (open) {
            fetchNcms().then(setNcms).catch(console.error);
            getMoldFactories().then(setMoldFactories).catch(console.error);
            fetchProductCatalog().then(setProductCatalog).catch(console.error);

            if (item) {
                const v127 = item.variants?.find(v => v.voltage === "127V");
                const v220 = item.variants?.find(v => v.voltage === "220V");
                const isDual = (item.variants && item.variants.length > 0) || item.voltage_mode === "dual";

                setFormData({
                    ...item,
                    voltage_mode: isDual ? "dual" : "single",
                });

                if (v127) {
                    setVariant127({
                        id: v127.id,
                        voltage: "127V",
                        quantity: v127.quantity || 0,
                        fob_unit_price: v127.fob_unit_price || 0,
                        selling_price: v127.selling_price || 0,
                        sku: v127.sku || "",
                    });
                } else {
                    setVariant127({ voltage: "127V", quantity: 0, fob_unit_price: 0, selling_price: 0, sku: "" });
                }

                if (v220) {
                    setVariant220({
                        id: v220.id,
                        voltage: "220V",
                        quantity: v220.quantity || 0,
                        fob_unit_price: v220.fob_unit_price || 0,
                        selling_price: v220.selling_price || 0,
                        sku: v220.sku || "",
                    });
                } else {
                    setVariant220({ voltage: "220V", quantity: 0, fob_unit_price: 0, selling_price: 0, sku: "" });
                }
            }
        }
    }, [open, item]);

    const handleSelectProduct = (catalogItem: PurchaseItem) => {
        setSelectedCatalogItem(catalogItem);

        let initialVoltage = "127V";
        let initialSku = catalogItem.sku_127v || catalogItem.product_sku || "";
        if (!initialSku && catalogItem.sku_220v) {
            initialVoltage = "220V";
            initialSku = catalogItem.sku_220v;
        } else if (!initialSku && catalogItem.sku_bivolt) {
            initialVoltage = "BIVOLT";
            initialSku = catalogItem.sku_bivolt;
        }

        const isDualProduct = catalogItem.voltage_mode === "dual" || (Boolean(catalogItem.sku_127v) && Boolean(catalogItem.sku_220v));
        const effectiveVoltageMode = isDualProduct ? "dual" : "single";

        const v127 = catalogItem.variants?.find(v => v.voltage === "127V");
        const v220 = catalogItem.variants?.find(v => v.voltage === "220V");

        const fobPrice = catalogItem.unit_fob || 0;
        const sellingPrice = catalogItem.sale_price || 0;
        const exwPrice = catalogItem.unit_exw || fobPrice;

        const v127Fob = v127?.fob_unit_price ?? fobPrice;
        const v127Sale = v127?.selling_price ?? sellingPrice;
        const v220Fob = v220?.fob_unit_price ?? fobPrice;
        const v220Sale = v220?.selling_price ?? sellingPrice;

        setFormData({
            ...formData,
            product_name: catalogItem.product_name,
            product_code: catalogItem.product_code || "",
            product_sku: initialSku,
            voltage: isDualProduct ? undefined : initialVoltage,
            voltage_mode: effectiveVoltageMode,
            unit_fob: fobPrice,
            sale_price: sellingPrice,
            unit_exw: exwPrice,
            sku_127v: catalogItem.sku_127v || "",
            sku_220v: catalogItem.sku_220v || "",
            sku_bivolt: catalogItem.sku_bivolt || "",
            photo_url: catalogItem.photo_url || "",
            ncm_code: catalogItem.ncm_code,
            description: catalogItem.description || "",
            supplier: catalogItem.supplier || "",
            quantity_per_carton: catalogItem.quantity_per_carton || 1,
            carton_length: catalogItem.carton_length || 0,
            carton_width: catalogItem.carton_width || 0,
            carton_height: catalogItem.carton_height || 0,
            carton_net_weight: catalogItem.carton_net_weight || 0,
            carton_gross_weight: catalogItem.carton_gross_weight || 0,
        });

        setVariant127((prev) => ({
            ...prev,
            voltage: "127V",
            sku: catalogItem.sku_127v || v127?.sku || "",
            fob_unit_price: v127Fob,
            selling_price: v127Sale,
        }));
        setVariant220((prev) => ({
            ...prev,
            voltage: "220V",
            sku: catalogItem.sku_220v || v220?.sku || "",
            fob_unit_price: v220Fob,
            selling_price: v220Sale,
        }));

        setShowCatalog(false);
        toast.info(`Produto "${catalogItem.product_name}" selecionado`, {
            description: "Informações técnicas, voltagem e preços preenchidos."
        });
    };

    const filteredCatalog = productCatalog.filter(cItem => 
        (cItem.product_name || "").toLowerCase().includes((formData.product_name || "").toLowerCase())
    );

    const calcCbmPerUnit = () => {
        const l = formData.carton_length || 0;
        const w = formData.carton_width || 0;
        const h = formData.carton_height || 0;
        const qpc = formData.quantity_per_carton || 1;
        const cbmPerCarton = (l * w * h) / 1_000_000;
        return cbmPerCarton / qpc;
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

    const handleSubmit = async (e: React.SyntheticEvent) => {
        e.preventDefault();
        if (!item?.id) return;
        setLoading(true);

        try {
            const isDual = formData.voltage_mode === "dual";
            const variants = isDual ? [
                { id: variant127.id, voltage: "127V", quantity: variant127.quantity || 0, fob_unit_price: variant127.fob_unit_price || 0, selling_price: variant127.selling_price || 0, sku: variant127.sku },
                { id: variant220.id, voltage: "220V", quantity: variant220.quantity || 0, fob_unit_price: variant220.fob_unit_price || 0, selling_price: variant220.selling_price || 0, sku: variant220.sku },
            ] : undefined;

            const { variants: _existingVariants, order_id: _existingOrderId, ...formFields } = formData;
            const payload: PurchaseItemUpdate = {
                ...formFields,
                quantity: isDual ? (variants![0].quantity + variants![1].quantity) : (formData.quantity || 0),
                unit_fob: Number(formData.unit_fob) || 0,
                sale_price: Number(formData.sale_price) || 0,
                carton_length: Number(formData.carton_length) || 0,
                carton_width: Number(formData.carton_width) || 0,
                carton_height: Number(formData.carton_height) || 0,
                carton_net_weight: Number(formData.carton_net_weight) || 0,
                carton_gross_weight: Number(formData.carton_gross_weight) || 0,
                quantity_per_carton: Number(formData.quantity_per_carton) || 1,
                voltage_mode: formData.voltage_mode || "single",
                voltage: formData.voltage_mode === "single" ? formData.voltage : undefined,
                variants,
            };

            if (container?.id === -1 || !container?.id) {
                await updateOperationItem(item.operation_id || container?.operation_id || 0, item.id, payload);
            } else {
                await updateItem(container.id, item.id, payload);
            }

            toast.success("Produto atualizado com sucesso!");
            onOpenChange(false);
            onSuccess();
        } catch (error) {
            console.error(error);
            toast.error("Erro ao atualizar produto");
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-6xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-white text-foreground border border-border shadow-2xl rounded-xl">
                
                <div className="px-6 py-4 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0">
                            <Edit3 className="w-4 h-4" />
                        </div>
                        <div>
                            <DialogTitle className="text-base font-bold tracking-tight text-foreground font-display">
                                Editar Produto
                            </DialogTitle>
                            <p className="text-xs text-muted-foreground mt-0.5">
                                {formData.product_name || "Produto"} · Atualize especificações técnicas e custos
                            </p>
                        </div>
                    </div>

                    {container?.name && (
                        <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono px-2.5 py-0.5 rounded-md bg-muted text-muted-foreground border border-border">
                            {container.name}
                        </span>
                    )}
                </div>

                <div className="flex-1 overflow-y-auto px-6 py-6">
                    <form onSubmit={handleSubmit}>
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                            
                            <div className="lg:col-span-8 space-y-6">
                                
                                <div className="bg-card border border-border rounded-lg p-4 space-y-3">
                                    <div className="flex items-center gap-2 pb-2 border-b border-border">
                                        <Tag className="w-3.5 h-3.5 text-muted-foreground" />
                                        <h3 className="text-xs font-semibold tracking-tight text-foreground font-display">
                                            Informações Básicas do Produto
                                        </h3>
                                    </div>

                                    <div className="space-y-3">
                                        <div className="relative">
                                            <LabeledInput
                                                label="Nome do Produto"
                                                placeholder="Digite o nome do produto..."
                                                value={formData.product_name || ""}
                                                onChange={(e) => {
                                                    setFormData({ ...formData, product_name: e.target.value }); 
                                                    setShowCatalog(true); 
                                                }}
                                            />
                                            {showCatalog && filteredCatalog.length > 0 && (
                                                <>
                                                    <div className="fixed inset-0 z-[55]" onClick={() => setShowCatalog(false)} />
                                                    <div className="absolute top-full left-0 right-0 z-[60] mt-1 bg-white dark:bg-zinc-900 border border-border shadow-xl rounded-lg max-h-[240px] overflow-y-auto">
                                                        <div className="px-3 py-1.5 border-b border-border bg-muted/40 text-[10px] font-semibold uppercase text-muted-foreground tracking-wider">
                                                            Produtos Registrados no Catálogo
                                                        </div>
                                                        {filteredCatalog.map(catalogItem => (
                                                            <div 
                                                                key={catalogItem.id} 
                                                                className="px-3 py-2.5 hover:bg-muted/40 cursor-pointer text-xs border-b border-border/50 last:border-0 flex items-center justify-between group transition-colors" 
                                                                onClick={() => handleSelectProduct(catalogItem)}
                                                            >
                                                                <div className="flex flex-col">
                                                                    <span className="font-semibold text-foreground">{catalogItem.product_name}</span>
                                                                    <span className="text-[10px] text-muted-foreground font-mono mt-0.5">NCM: {catalogItem.ncm_code || '—'} · {catalogItem.supplier || 'Fornecedor'}</span>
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
                                            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                        />
                                    </div>
                                </div>

                                <div className="bg-card border border-border rounded-lg p-4 space-y-4">
                                    <div className="flex items-center justify-between pb-2 border-b border-border">
                                        <div className="flex items-center gap-2">
                                            <Zap className="w-3.5 h-3.5 text-amber-500" />
                                            <h3 className="text-xs font-semibold tracking-tight text-foreground font-display">
                                                Configuração de Voltagem & Custos
                                            </h3>
                                        </div>

                                        <div className="flex items-center bg-muted/30 p-0.5 rounded-lg border border-border">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setFormData(prev => ({
                                                        ...prev,
                                                        voltage_mode: "single",
                                                        unit_fob: prev.unit_fob || variant127.fob_unit_price || variant220.fob_unit_price || 0,
                                                        sale_price: prev.sale_price || variant127.selling_price || variant220.selling_price || 0,
                                                        product_sku: prev.product_sku || variant127.sku || variant220.sku || "",
                                                    }));
                                                }}
                                                className={cn(
                                                    "px-2.5 py-0.5 text-[11px] font-medium rounded-md transition-all cursor-pointer",
                                                    formData.voltage_mode !== "dual"
                                                        ? "bg-white text-foreground border border-border/80 font-semibold"
                                                        : "text-muted-foreground hover:text-foreground"
                                                )}
                                            >
                                                Voltagem Única
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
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
                                                className={cn(
                                                    "px-2.5 py-0.5 text-[11px] font-medium rounded-md transition-all cursor-pointer",
                                                    formData.voltage_mode === "dual"
                                                        ? "bg-white text-foreground border border-border/80 font-semibold"
                                                        : "text-muted-foreground hover:text-foreground"
                                                )}
                                            >
                                                Voltagem Dupla (127V + 220V)
                                            </button>
                                        </div>
                                    </div>

                                    {formData.voltage_mode !== "dual" ? (
                                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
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
                                                    onChange={(e) => setFormData({ ...formData, unit_fob: parseFloat(e.target.value) || 0 })}
                                                />
                                            </div>
                                            <div className="col-span-1">
                                                <LabeledInput 
                                                    type="number" 
                                                    label="Preço Venda" 
                                                    unit="R$" 
                                                    value={formData.sale_price} 
                                                    onChange={(e) => setFormData({ ...formData, sale_price: parseFloat(e.target.value) || 0 })}
                                                />
                                            </div>
                                            <div className="col-span-1">
                                                <LabeledInput 
                                                    type="number" 
                                                    label="Quantidade" 
                                                    unit="un" 
                                                    value={formData.quantity} 
                                                    onChange={(e) => setFormData({ ...formData, quantity: parseInt(e.target.value) || 0 })}
                                                />
                                            </div>
                                            <div className="col-span-1">
                                                <LabeledInput 
                                                    label="SKU" 
                                                    placeholder="Ex: AF-127" 
                                                    value={formData.product_sku || ""} 
                                                    onChange={(e) => setFormData({ ...formData, product_sku: e.target.value })}
                                                />
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="space-y-3">
                                            <div className="p-3 rounded-lg bg-muted/20 border border-border space-y-2">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-xs font-bold text-foreground">Variante 127V</span>
                                                    <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-muted text-muted-foreground">127 Volts</span>
                                                </div>
                                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                                    <LabeledInput 
                                                        type="number" 
                                                        label="FOB Unitário" 
                                                        unit="US$" 
                                                        value={variant127.fob_unit_price} 
                                                        onChange={(e) => setVariant127({ ...variant127, fob_unit_price: parseFloat(e.target.value) || 0 })}
                                                    />
                                                    <LabeledInput 
                                                        type="number" 
                                                        label="Preço Venda" 
                                                        unit="R$" 
                                                        value={variant127.selling_price} 
                                                        onChange={(e) => setVariant127({ ...variant127, selling_price: parseFloat(e.target.value) || 0 })}
                                                    />
                                                    <LabeledInput 
                                                        type="number" 
                                                        label="Quantidade" 
                                                        unit="un" 
                                                        value={variant127.quantity} 
                                                        onChange={(e) => {
                                                            const q = parseInt(e.target.value) || 0; 
                                                            setVariant127({ ...variant127, quantity: q }); 
                                                            setFormData({ ...formData, quantity: q + (variant220.quantity || 0) }); 
                                                        }} 
                                                    />
                                                    <LabeledInput 
                                                        label="SKU 127V" 
                                                        placeholder="SKU-127V" 
                                                        value={variant127.sku || ""} 
                                                        onChange={(e) => setVariant127({ ...variant127, sku: e.target.value })}
                                                    />
                                                </div>
                                            </div>

                                            <div className="p-3 rounded-lg bg-muted/20 border border-border space-y-2">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-xs font-bold text-foreground">Variante 220V</span>
                                                    <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-muted text-muted-foreground">220 Volts</span>
                                                </div>
                                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                                    <LabeledInput 
                                                        type="number" 
                                                        label="FOB Unitário" 
                                                        unit="US$" 
                                                        value={variant220.fob_unit_price} 
                                                        onChange={(e) => setVariant220({ ...variant220, fob_unit_price: parseFloat(e.target.value) || 0 })}
                                                    />
                                                    <LabeledInput 
                                                        type="number" 
                                                        label="Preço Venda" 
                                                        unit="R$" 
                                                        value={variant220.selling_price} 
                                                        onChange={(e) => setVariant220({ ...variant220, selling_price: parseFloat(e.target.value) || 0 })}
                                                    />
                                                    <LabeledInput 
                                                        type="number" 
                                                        label="Quantidade" 
                                                        unit="un" 
                                                        value={variant220.quantity} 
                                                        onChange={(e) => {
                                                            const q = parseInt(e.target.value) || 0; 
                                                            setVariant220({ ...variant220, quantity: q }); 
                                                            setFormData({ ...formData, quantity: (variant127.quantity || 0) + q }); 
                                                        }} 
                                                    />
                                                    <LabeledInput 
                                                        label="SKU 220V" 
                                                        placeholder="SKU-220V" 
                                                        value={variant220.sku || ""} 
                                                        onChange={(e) => setVariant220({ ...variant220, sku: e.target.value })}
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                <div className="bg-card border border-border rounded-lg p-4 space-y-3">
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
                                            onChange={(e) => setFormData({ ...formData, carton_length: parseFloat(e.target.value) || 0 })}
                                        />
                                        <LabeledInput 
                                            type="number" 
                                            label="Largura (W)" 
                                            unit="cm" 
                                            value={formData.carton_width} 
                                            onChange={(e) => setFormData({ ...formData, carton_width: parseFloat(e.target.value) || 0 })}
                                        />
                                        <LabeledInput 
                                            type="number" 
                                            label="Altura (H)" 
                                            unit="cm" 
                                            value={formData.carton_height} 
                                            onChange={(e) => setFormData({ ...formData, carton_height: parseFloat(e.target.value) || 0 })}
                                        />
                                        <LabeledInput 
                                            type="number" 
                                            label="Peso Líquido (Net)" 
                                            unit="kg" 
                                            value={formData.carton_net_weight} 
                                            onChange={(e) => setFormData({ ...formData, carton_net_weight: parseFloat(e.target.value) || 0 })}
                                        />
                                        <LabeledInput 
                                            type="number" 
                                            label="Peso Bruto (Gross)" 
                                            unit="kg" 
                                            value={formData.carton_gross_weight} 
                                            onChange={(e) => setFormData({ ...formData, carton_gross_weight: parseFloat(e.target.value) || 0 })}
                                        />
                                        <LabeledInput 
                                            type="number" 
                                            label="Qtd por Carton" 
                                            unit="un/ctn" 
                                            value={formData.quantity_per_carton} 
                                            onChange={(e) => setFormData({ ...formData, quantity_per_carton: parseInt(e.target.value) || 1 })}
                                        />
                                    </div>
                                </div>

                                <div className="bg-card border border-border rounded-lg p-4 space-y-3">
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
                                            onChange={(e) => setFormData({ ...formData, product_code: e.target.value })}
                                        />
                                        <LabeledInput 
                                            label="Fabricante / Fornecedor" 
                                            placeholder="Ex: Ningbo Haus" 
                                            value={formData.supplier || ""} 
                                            onChange={(e) => setFormData({ ...formData, supplier: e.target.value })}
                                        />
                                    </div>

                                    <ImageUploadInput 
                                        label="Foto do Produto" 
                                        value={formData.photo_url || ""} 
                                        onChange={(val) => setFormData({ ...formData, photo_url: val })}
                                    />
                                </div>

                            </div>

                            <div className="lg:col-span-4 sticky top-0 space-y-4">
                                <div className="bg-card border border-border rounded-xl p-5 space-y-4">
                                    
                                    <div className="flex items-center justify-between pb-3 border-b border-border">
                                        <h3 className="text-xs font-bold tracking-tight text-foreground font-display">
                                            Resumo do Produto
                                        </h3>
                                        <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-muted text-muted-foreground">
                                            Edição
                                        </span>
                                    </div>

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

                                    <Button
                                        type="button"
                                        disabled={loading}
                                        onClick={handleSubmit}
                                        className="w-full h-9 mt-2 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 rounded-lg transition-all flex items-center justify-center gap-2 cursor-pointer"
                                    >
                                        {loading ? (
                                            <>
                                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                <span>Salvando Alterações...</span>
                                            </>
                                        ) : (
                                            <>
                                                <Check className="w-3.5 h-3.5" />
                                                <span>Salvar Alterações</span>
                                            </>
                                        )}
                                    </Button>

                                </div>
                            </div>

                        </div>
                    </form>
                </div>

            </DialogContent>
        </Dialog>
    );
}
