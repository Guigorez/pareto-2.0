'use client';

import { useState, useEffect } from "react";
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
import { PurchaseItem, updateItem, updateOperationItem, fetchNcms, NcmTax, PurchaseOrder, fetchProductCatalog } from "@/api/purchase";
import { getMoldFactories, MoldFactory } from "@/api/factory";
import { toast } from "sonner";
import { OperationInput } from "./OperationDetail";
import { usePurchaseConfigs } from '@/hooks/use-app-config';
import { Package, Search, Check } from "lucide-react";


import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import { Card } from "@/components/ui/card";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useMediaQuery } from "@/hooks/use-media-query";
interface EditProductDialogProps {
    item: PurchaseItem | null;
    container: PurchaseOrder | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSuccess: () => void;
}


const VOLTAGE_OPTIONS = ["127V", "220V", "BIVOLT"];

const modalContentStyle = {
    padding: 'var(--spacing-0)',
    display: 'flex',
    flexDirection: 'column' as const,
    height: '100%',
};

const formContainerStyle = {
    flex: 1,
    overflowY: 'auto' as const,
    padding: 'var(--spacing-6)',
    paddingTop: 'var(--spacing-6)'
};

const summarySticky = {
    position: 'sticky' as const,
    top: '0',
    alignSelf: 'start',
};

const summaryMobileOrder = {
    order: -1
};

const summaryContent = {
    backgroundColor: 'var(--color-bg-base)',
    padding: 'var(--spacing-4)',
    borderRadius: 'var(--radius-md)',
    border: '1px solid var(--color-border-base)'
};

const formColBasis = {
    flexBasis: '66.666667%'
};

export function EditProductDialog({ item, container, open, onOpenChange, onSuccess }: EditProductDialogProps) {
    const purchaseConfigs = usePurchaseConfigs();
    const isMobile = useMediaQuery("(max-width: 1024px)");
    
    const [loading, setLoading] = useState(false);
    const [ncms, setNcms] = useState<NcmTax[]>([]);
    const [moldFactories, setMoldFactories] = useState<MoldFactory[]>([]);
    const [productCatalog, setProductCatalog] = useState<PurchaseItem[]>([]);
    const [showCatalog, setShowCatalog] = useState(false);
    const [selectedCatalogItem, setSelectedCatalogItem] = useState<PurchaseItem | null>(null);

    const [formData, setFormData] = useState<Partial<PurchaseItem>>({});
    const [isSummaryOpen, setIsSummaryOpen] = useState(true);

    // Voltage variant state (for dual mode)
    const [variant127, setVariant127] = useState<any>({
        voltage: "127V", quantity: 0, fob_unit_price: 0, selling_price: 0, sku: ""
    });
    const [variant220, setVariant220] = useState<any>({
        voltage: "220V", quantity: 0, fob_unit_price: 0, selling_price: 0, sku: ""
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
            fetchProductCatalog()
                .then(setProductCatalog)
                .catch(err => {
                    console.error("Failed to fetch Product Catalog", err);
                });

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

        setFormData({
            ...formData,
            product_name: catalogItem.product_name,
            product_code: catalogItem.product_code || "",
            product_sku: initialSku,
            voltage: initialVoltage,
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

        setVariant127((prev: any) => ({ ...prev, sku: catalogItem.sku_127v || "" }));
        setVariant220((prev: any) => ({ ...prev, sku: catalogItem.sku_220v || "" }));

        setShowCatalog(false);
        toast.info(`Produto "${catalogItem.product_name}" selecionado`, {
            description: "Informações técnicas e voltagem preenchidas."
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

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!item) return;

        setLoading(true);
        try {
            const isDual = formData.voltage_mode === "dual";
            const variantsPayload = isDual ? [
                { id: variant127.id, voltage: "127V", quantity: variant127.quantity || 0, fob_unit_price: variant127.fob_unit_price || 0, selling_price: variant127.selling_price || 0, sku: variant127.sku },
                { id: variant220.id, voltage: "220V", quantity: variant220.quantity || 0, fob_unit_price: variant220.fob_unit_price || 0, selling_price: variant220.selling_price || 0, sku: variant220.sku },
            ] : undefined;

            const totalUnits = calcTotalUnits();
            const totalFob = calcTotalFob();

            const payload = {
                ...formData,
                variants: variantsPayload,
                unit_fob: isDual ? (totalUnits > 0 ? totalFob / totalUnits : 0) : (parseFloat(formData.unit_fob as any) || 0),
                sale_price: isDual ? (totalUnits > 0 ? (variant127.quantity * variant127.selling_price + variant220.quantity * variant220.selling_price) / totalUnits : 0) : (parseFloat(formData.sale_price as any) || 0),
                quantity: totalUnits,
                carton_length: parseFloat(formData.carton_length as any) || 0,
                carton_width: parseFloat(formData.carton_width as any) || 0,
                carton_height: parseFloat(formData.carton_height as any) || 0,
                carton_net_weight: parseFloat(formData.carton_net_weight as any) || 0,
                carton_gross_weight: parseFloat(formData.carton_gross_weight as any) || 0,
                quantity_per_carton: parseInt(formData.quantity_per_carton as any) || 1,
            } as any;

            const targetOperation = item.operation_id || container?.operation_id;
            if (targetOperation) {
                await updateOperationItem(targetOperation, item.id, payload);
            } else if (item.order_id) {
                await updateItem(item.order_id, item.id, payload);
            }
            toast.success("Produto atualizado com sucesso!");
            onOpenChange(false);
            onSuccess();
        } catch (error) {
            console.error(error);
            toast.error("Ocorreu um erro ao atualizar o produto.", {
                description: "Verifique os dados numéricos e tente novamente."
            });
        } finally {
            setLoading(false);
        }
    };

    if (!item) return null;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>

            <DialogContent className="sm:max-w-7xl h-[95vh] flex flex-col p-0 overflow-hidden bg-white">
                <div className="flex-1 overflow-y-auto px-6 py-6 lg:px-8">
                    <div className="mb-4 border-b border-gray-200 pb-4">
                        <DialogTitle className="text-3xl font-semibold">Editar Produto: {item.product_name}</DialogTitle>
                    </div>

                    <form onSubmit={handleSubmit}>
                        <div className={isMobile ? 'flex flex-col gap-8 items-start' : 'flex flex-row gap-8 items-start'}>
                            {/* Left Column - Form */}
                            <div className="flex-1" style={isMobile ? undefined : formColBasis}>
                                <div className="flex flex-col gap-8">
                                    {/* Basic Info */}
                                    <div className="flex flex-col gap-3">
                                        <p className="text-lg font-bold">Informações Básicas</p>
                                        <div className="relative">
                                            <div className="flex flex-col gap-2">
                                                <Label>Produto (Busca ou Novo)</Label>
                                                <Input
                                                    placeholder="Nome do produto"
                                                    value={formData.product_name || ""}
                                                    onChange={(e) => { setFormData({ ...formData, product_name: e.target.value }); setShowCatalog(true); }}
                                                />
                                            </div>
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
                                        <div className="flex flex-col gap-2">
                                            <Label>Descrição</Label>
                                            <Input
                                                placeholder="Descrição detalhada"
                                                value={formData.description || ""}
                                                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                            />
                                        </div>
                                    </div>

                                    {/* Voltage */}
                                    <div className="flex flex-col gap-3">
                                        <p className="text-lg font-bold">Voltagem</p>
                                        <div className="flex flex-col gap-2">
                                            <Label>Selecione a Voltagem</Label>
                                            <RadioGroup
                                                className="flex flex-row gap-4"
                                                value={formData.voltage_mode || "single"}
                                                onValueChange={(v) => setFormData({ ...formData, voltage_mode: v as "single" | "dual", voltage: v === "single" ? formData.voltage : undefined })}>
                                                <div className="flex items-center space-x-2">
                                                    <RadioGroupItem value="single" id="voltage-single" />
                                                    <Label htmlFor="voltage-single">Voltagem Única</Label>
                                                </div>
                                                <div className="flex items-center space-x-2">
                                                    <RadioGroupItem value="dual" id="voltage-dual" />
                                                    <Label htmlFor="voltage-dual">Voltagem Dupla (127V + 220V)</Label>
                                                </div>
                                            </RadioGroup>
                                        </div>

                                        <div className="flex flex-col gap-3">
                                            {formData.voltage_mode !== "dual" ? (
                                                <div className="grid grid-cols-1 gap-3" style={{gridTemplateColumns: 'repeat(5, 1fr)'}}>
                                                    <div style={{gridColumn: 'span 1'}} className="flex flex-col gap-2">
                                                        <Label>Opção</Label>
                                                        <Select value={formData.voltage || ""} onValueChange={(v) => setFormData({ ...formData, voltage: v })}>
                                                            <SelectTrigger>
                                                                <SelectValue placeholder="Selecione" />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                {VOLTAGE_OPTIONS.map((opt) => (
                                                                    <SelectItem key={opt} value={opt}>{opt}</SelectItem>
                                                                ))}
                                                            </SelectContent>
                                                        </Select>
                                                    </div>
                                                    <div style={{gridColumn: 'span 1'}} className="flex flex-col gap-2">
                                                        <Label>FOB (US$)</Label>
                                                        <Input type="number" value={formData.unit_fob} onChange={(e) => setFormData({ ...formData, unit_fob: parseFloat(e.target.value) || 0 })} />
                                                    </div>
                                                    <div style={{gridColumn: 'span 1'}} className="flex flex-col gap-2">
                                                        <Label>Venda (R$)</Label>
                                                        <Input type="number" value={formData.sale_price} onChange={(e) => setFormData({ ...formData, sale_price: parseFloat(e.target.value) || 0 })} />
                                                    </div>
                                                    <div style={{gridColumn: 'span 1'}} className="flex flex-col gap-2">
                                                        <Label>Quantidade</Label>
                                                        <Input type="number" value={formData.quantity} onChange={(e) => setFormData({ ...formData, quantity: parseInt(e.target.value) || 0 })} />
                                                    </div>
                                                    <div style={{gridColumn: 'span 1'}} className="flex flex-col gap-2">
                                                        <Label>SKU</Label>
                                                        <Input placeholder="SKU" value={formData.product_sku || ""} onChange={(e) => setFormData({ ...formData, product_sku: e.target.value })} />
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="flex flex-col gap-5">
                                                    <div className="flex flex-col gap-3">
                                                        <p className="text-base font-bold">Variante 127V</p>
                                                        <div className="grid grid-cols-4 gap-3 items-end">
                                                            <div className="flex flex-col gap-2"><Label>FOB (US$)</Label><Input type="number" value={variant127.fob_unit_price} onChange={(e) => setVariant127({ ...variant127, fob_unit_price: parseFloat(e.target.value) || 0 })} /></div>
                                                            <div className="flex flex-col gap-2"><Label>Venda (R$)</Label><Input type="number" value={variant127.selling_price} onChange={(e) => setVariant127({ ...variant127, selling_price: parseFloat(e.target.value) || 0 })} /></div>
                                                            <div className="flex flex-col gap-2"><Label>Quantidade</Label><Input type="number" value={variant127.quantity} onChange={(e) => { const q = parseInt(e.target.value) || 0; setVariant127({ ...variant127, quantity: q }); setFormData({ ...formData, quantity: q + (variant220.quantity || 0) }); }} /></div>
                                                            <div className="flex flex-col gap-2"><Label>SKU</Label><Input placeholder="SKU-127V" value={variant127.sku || ""} onChange={(e) => setVariant127({ ...variant127, sku: e.target.value })} /></div>
                                                        </div>
                                                    </div>
                                                    <div className="flex flex-col gap-3">
                                                        <p className="text-base font-bold">Variante 220V</p>
                                                        <div className="grid grid-cols-4 gap-3 items-end">
                                                            <div className="flex flex-col gap-2"><Label>FOB (US$)</Label><Input type="number" value={variant220.fob_unit_price} onChange={(e) => setVariant220({ ...variant220, fob_unit_price: parseFloat(e.target.value) || 0 })} /></div>
                                                            <div className="flex flex-col gap-2"><Label>Venda (R$)</Label><Input type="number" value={variant220.selling_price} onChange={(e) => setVariant220({ ...variant220, selling_price: parseFloat(e.target.value) || 0 })} /></div>
                                                            <div className="flex flex-col gap-2"><Label>Quantidade</Label><Input type="number" value={variant220.quantity} onChange={(e) => { const q = parseInt(e.target.value) || 0; setVariant220({ ...variant220, quantity: q }); setFormData({ ...formData, quantity: (variant127.quantity || 0) + q }); }} /></div>
                                                            <div className="flex flex-col gap-2"><Label>SKU</Label><Input placeholder="SKU-220V" value={variant220.sku || ""} onChange={(e) => setVariant220({ ...variant220, sku: e.target.value })} /></div>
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
                                            <div className="flex flex-col gap-2"><Label>CTN Length (cm)</Label><Input type="number" value={formData.carton_length} onChange={(e) => setFormData({ ...formData, carton_length: parseFloat(e.target.value) || 0 })} /></div>
                                            <div className="flex flex-col gap-2"><Label>CTN Width (cm)</Label><Input type="number" value={formData.carton_width} onChange={(e) => setFormData({ ...formData, carton_width: parseFloat(e.target.value) || 0 })} /></div>
                                            <div className="flex flex-col gap-2"><Label>CTN Height (cm)</Label><Input type="number" value={formData.carton_height} onChange={(e) => setFormData({ ...formData, carton_height: parseFloat(e.target.value) || 0 })} /></div>
                                            <div className="flex flex-col gap-2"><Label>CTN Net Weight (kg)</Label><Input type="number" value={formData.carton_net_weight} onChange={(e) => setFormData({ ...formData, carton_net_weight: parseFloat(e.target.value) || 0 })} /></div>
                                            <div className="flex flex-col gap-2"><Label>CTN Gross Weight (kg)</Label><Input type="number" value={formData.carton_gross_weight} onChange={(e) => setFormData({ ...formData, carton_gross_weight: parseFloat(e.target.value) || 0 })} /></div>
                                            <div className="flex flex-col gap-2"><Label>Qtd por Cartoon</Label><Input type="number" value={formData.quantity_per_carton} onChange={(e) => setFormData({ ...formData, quantity_per_carton: parseInt(e.target.value) || 1 })} /></div>
                                        </div>
                                    </div>

                                    {/* Tech */}
                                    <div className="flex flex-col gap-3">
                                        <p className="text-lg font-bold">Dados Técnicos</p>
                                        <div className="grid grid-cols-3 gap-3">
                                            <div className="flex flex-col gap-2">
                                                <Label>NCM</Label>
                                                <Select value={formData.ncm_code || ""} onValueChange={(v) => setFormData({ ...formData, ncm_code: v })}>
                                                    <SelectTrigger>
                                                        <SelectValue placeholder="Escolha..." />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {ncms.map(n => n.ncm_code).map((opt) => (
                                                            <SelectItem key={opt} value={opt}>{opt}</SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                            <div className="flex flex-col gap-2">
                                                <Label>Código da Fábrica</Label>
                                                <Input placeholder="Cód." value={formData.product_code || ""} onChange={(e) => setFormData({ ...formData, product_code: e.target.value })} />
                                            </div>
                                            <div className="flex flex-col gap-2">
                                                <Label>Fabricante</Label>
                                                <Input placeholder="Nome do fornecedor" value={formData.supplier || ""} onChange={(e) => setFormData({ ...formData, supplier: e.target.value })} />
                                            </div>
                                        </div>
                                        <div className="flex flex-col gap-2">
                                            <Label>URL da Foto</Label>
                                            <Input placeholder="https://..." value={formData.photo_url || ""} onChange={(e) => setFormData({ ...formData, photo_url: e.target.value })} />
                                        </div>
                                    </div>

                                </div>
                            </div>

                            {/* Right Column - Order Summary */}
                            <div className="flex-1" style={isMobile ? summaryMobileOrder : summarySticky}>
                                <Card className="p-5">
                                    <div className="flex flex-col gap-4">
                                        <div className="flex flex-col w-full">
                                            <button
                                                type="button"
                                                className="flex items-center justify-between py-2 text-lg font-bold"
                                                onClick={() => setIsSummaryOpen(!isSummaryOpen)}
                                            >
                                                Resumo da Compra
                                                {isSummaryOpen ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                                            </button>
                                            {isSummaryOpen && (
                                                <div className="flex flex-col gap-4 mt-2" style={summaryContent}>
                                                    
                                                    {formData.voltage_mode !== "dual" ? (
                                                        <div className="flex flex-col gap-3">
                                                            <div className="flex flex-row gap-3 items-start">
                                                                <img src={formData.photo_url || 'https://lookaside.facebook.com/assets/astryx/light-product-1.png'} alt="Product" className="w-16 h-16 rounded object-cover border" />
                                                                <div className="flex-1">
                                                                    <div className="flex flex-col gap-1">
                                                                        <div className="flex flex-row gap-2 justify-between items-start">
                                                                            <p className="text-base font-medium">
                                                                                {formData.product_name || "Produto Sem Nome"} {formData.voltage && formData.voltage}
                                                                            </p>
                                                                        </div>
                                                                        <p className="text-sm text-gray-500">
                                                                            {formData.product_code || "Sem Código"}
                                                                        </p>
                                                                        <div className="flex flex-row justify-between items-center">
                                                                            <p className="text-sm text-gray-500">Qtd: {formData.quantity || 0}</p>
                                                                            <div className="flex flex-col gap-0 items-end">
                                                                                <p className="text-base text-gray-500">FOB: $ {(formData.unit_fob || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                                                                <p className="text-base font-bold text-green-600">Venda: R$ {(formData.sale_price || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                                                            </div>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                            <Separator />
                                                        </div>
                                                    ) : (
                                                        <div className="flex flex-col gap-3">
                                                            <div className="flex flex-row gap-3 items-start">
                                                                <img src={formData.photo_url || 'https://lookaside.facebook.com/assets/astryx/light-product-1.png'} alt="Product" className="w-16 h-16 rounded object-cover border" />
                                                                <div className="flex-1">
                                                                    <div className="flex flex-col gap-1">
                                                                        <p className="text-base font-medium">{formData.product_name || "Produto Sem Nome"} 127V</p>
                                                                        <p className="text-sm text-gray-500">{formData.product_code || "Sem Código"}</p>
                                                                        <div className="flex flex-row justify-between items-center">
                                                                            <p className="text-sm text-gray-500">Qtd: {variant127.quantity || 0}</p>
                                                                            <div className="flex flex-col gap-0 items-end">
                                                                                <p className="text-base text-gray-500">FOB: $ {(variant127.fob_unit_price || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                                                                <p className="text-base font-bold text-green-600">Venda: R$ {(variant127.selling_price || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                                                            </div>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                            <Separator />
                                                            <div className="flex flex-row gap-3 items-start">
                                                                <img src={formData.photo_url || 'https://lookaside.facebook.com/assets/astryx/light-product-1.png'} alt="Product" className="w-16 h-16 rounded object-cover border" />
                                                                <div className="flex-1">
                                                                    <div className="flex flex-col gap-1">
                                                                        <p className="text-base font-medium">{formData.product_name || "Produto Sem Nome"} 220V</p>
                                                                        <p className="text-sm text-gray-500">{formData.product_code || "Sem Código"}</p>
                                                                        <div className="flex flex-row justify-between items-center">
                                                                            <p className="text-sm text-gray-500">Qtd: {variant220.quantity || 0}</p>
                                                                            <div className="flex flex-col gap-0 items-end">
                                                                                <p className="text-base text-gray-500">FOB: $ {(variant220.fob_unit_price || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                                                                <p className="text-base font-bold text-green-600">Venda: R$ {(variant220.selling_price || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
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
                                                            <div className="flex flex-row justify-between items-center">
                                                                <p className="text-base text-gray-500">Preço FOB Total</p>
                                                                <p className="text-base font-medium">$ {calcTotalFob().toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                                            </div>
                                                            <div className="flex flex-row justify-between items-center">
                                                                <p className="text-base text-gray-500">Quantidade Total</p>
                                                                <p className="text-base font-medium">{calcTotalUnits()} un</p>
                                                            </div>
                                                            <div className="flex flex-row justify-between items-center">
                                                                <p className="text-base text-gray-500">Volume Estimado (CBM)</p>
                                                                <p className="text-base font-medium">{calcTotalCbm().toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} m³</p>
                                                            </div>
                                                        </div>
                                                        <Separator />
                                                        <div className="flex flex-row justify-between items-center">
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
                                                        type="button"
                                                        size="lg"
                                                        className="w-full mt-4"
                                                        onClick={handleSubmit as any}
                                                    >
                                                        {loading ? "SALVANDO..." : "SALVAR PRODUTO"}
                                                    </Button>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </Card>
                            </div>
                        </div>
                    </form>
                </div>
            </DialogContent>
            
            
        </Dialog >
    );
}
