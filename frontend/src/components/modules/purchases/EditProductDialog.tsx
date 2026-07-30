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
    const [productCatalog, setProductCatalog] = useState<PurchaseItem[]>([]);
    const [showCatalog, setShowCatalog] = useState(false);
    const [selectedCatalogItem, setSelectedCatalogItem] = useState<PurchaseItem | null>(null);

    const [formData, setFormData] = useState<Partial<PurchaseItem>>({});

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

                    <form onSubmit={handleSubmit} className="lg:grid lg:grid-cols-12 lg:gap-x-12 xl:gap-x-16 items-start">
                        {/* Left Column - Form */}
                        <div className="lg:col-span-7">
                            {/* Contact Information (Product & Voltage) */}
                            <section className="mb-10">
                                <h2 className="text-lg font-semibold mb-4">Informações Básicas</h2>
                                <div className="space-y-4">
                                    <div className="grid gap-2 relative">
                                        <Label htmlFor="name" className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Produto (Busca ou Novo)</Label>
                                        <div className="relative">
                                            <Input id="name" value={formData.product_name || ""} onChange={(e) => { setFormData({ ...formData, product_name: e.target.value }); setShowCatalog(true); }} onFocus={() => setShowCatalog(true)} placeholder="Nome do produto" required className="pr-10" autoComplete="off" />
                                            <div className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
                                                <Search className="w-4 h-4" />
                                            </div>
                                            {showCatalog && filteredCatalog.length > 0 && (
                                                <>
                                                    <div className="fixed inset-0 z-[55]" onClick={() => setShowCatalog(false)} />
                                                    <div className="absolute top-full left-0 right-0 z-[60] mt-1 bg-white border border-slate-200 shadow-xl rounded-md max-h-[250px] overflow-y-auto animate-in fade-in zoom-in-95 duration-100">
                                                        <div className="p-2 border-b bg-slate-50 text-[10px] font-bold uppercase text-slate-400">Produtos Registrados</div>
                                                        {filteredCatalog.map(cItem => (
                                                            <div key={cItem.id} className="p-3 hover:bg-slate-50 cursor-pointer text-sm border-b last:border-0 flex items-center justify-between group" onClick={() => handleSelectProduct(cItem)}>
                                                                <div className="flex flex-col">
                                                                    <span className="font-medium text-slate-900">{cItem.product_name}</span>
                                                                    <span className="text-[10px] text-slate-500">{cItem.ncm_code} • {cItem.supplier}</span>
                                                                </div>
                                                                <Check className="w-4 h-4 text-emerald-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                                                            </div>
                                                        ))}
                                                    </div>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                    <div className="mt-2">
                                        <Label htmlFor="description" className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Descrição</Label>
                                        <Input id="description" value={formData.description || ""} onChange={(e) => setFormData({ ...formData, description: e.target.value })} placeholder="Descrição detalhada" />
                                    </div>

                                    <div className="mt-4">
                                        <Label className="block text-sm font-medium text-gray-700 mb-2">Voltagem</Label>
                                        <div className="flex space-x-6">
                                            <div className="flex items-center">
                                                <input id="edit-voltage-unica" name="edit-voltage" type="radio" className="h-4 w-4 border-gray-300 text-indigo-600 focus:ring-indigo-500" checked={formData.voltage_mode === "single"} onChange={() => setFormData({ ...formData, voltage_mode: "single", voltage: formData.voltage })} />
                                                <label htmlFor="edit-voltage-unica" className="ml-2 block text-sm text-gray-600 cursor-pointer select-none">Voltagem Única</label>
                                            </div>
                                            <div className="flex items-center">
                                                <input id="edit-voltage-dupla" name="edit-voltage" type="radio" className="h-4 w-4 border-gray-300 text-indigo-600 focus:ring-indigo-500" checked={formData.voltage_mode === "dual"} onChange={() => setFormData({ ...formData, voltage_mode: "dual", voltage: undefined })} />
                                                <label htmlFor="edit-voltage-dupla" className="ml-2 block text-sm text-gray-600 cursor-pointer select-none">Voltagem Dupla (127V + 220V)</label>
                                            </div>
                                        </div>
                                        
                                        <div className="mt-6 pt-6 border-t border-gray-200 space-y-6">
                                            {formData.voltage_mode === "dual" ? (
                                                <>
                                                    {/* 127v Row */}
                                                    <div>
                                                        <div className="grid grid-cols-1 gap-y-4 sm:grid-cols-12 sm:gap-x-4 items-end">
                                                            <div className="sm:col-span-2"><h3 className="text-lg font-semibold text-gray-900 mb-2">127V</h3></div>
                                                            <div className="sm:col-span-2"><Label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">FOB (US$)</Label><OperationInput label="" value={variant127.fob_unit_price || 0} onChange={(v) => setVariant127({ ...variant127, fob_unit_price: v })} /></div>
                                                            <div className="sm:col-span-2"><Label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Venda (R$)</Label><OperationInput label="" value={variant127.selling_price || 0} onChange={(v) => setVariant127({ ...variant127, selling_price: v })} /></div>
                                                            <div className="sm:col-span-2"><Label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Quantidade</Label><Input type="number" value={variant127.quantity === 0 ? "" : variant127.quantity} placeholder="0" onChange={(e) => { const q = Number(e.target.value); setVariant127({ ...variant127, quantity: q }); setFormData({ ...formData, quantity: q + (variant220.quantity || 0) }); }} /></div>
                                                            <div className="sm:col-span-4"><Label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">SKU</Label><Input type="text" value={variant127.sku || ""} onChange={(e) => setVariant127({ ...variant127, sku: e.target.value })} placeholder="SKU-127V" /></div>
                                                        </div>
                                                    </div>
                                                    {/* 220v Row */}
                                                    <div>
                                                        <div className="grid grid-cols-1 gap-y-4 sm:grid-cols-12 sm:gap-x-4 items-end">
                                                            <div className="sm:col-span-2"><h3 className="text-lg font-semibold text-gray-900 mb-2">220V</h3></div>
                                                            <div className="sm:col-span-2"><Label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">FOB (US$)</Label><OperationInput label="" value={variant220.fob_unit_price || 0} onChange={(v) => setVariant220({ ...variant220, fob_unit_price: v })} /></div>
                                                            <div className="sm:col-span-2"><Label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Venda (R$)</Label><OperationInput label="" value={variant220.selling_price || 0} onChange={(v) => setVariant220({ ...variant220, selling_price: v })} /></div>
                                                            <div className="sm:col-span-2"><Label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Quantidade</Label><Input type="number" value={variant220.quantity === 0 ? "" : variant220.quantity} placeholder="0" onChange={(e) => { const q = Number(e.target.value); setVariant220({ ...variant220, quantity: q }); setFormData({ ...formData, quantity: (variant127.quantity || 0) + q }); }} /></div>
                                                            <div className="sm:col-span-4"><Label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">SKU</Label><Input type="text" value={variant220.sku || ""} onChange={(e) => setVariant220({ ...variant220, sku: e.target.value })} placeholder="SKU-220V" /></div>
                                                        </div>
                                                    </div>
                                                </>
                                            ) : (
                                                <div className="grid grid-cols-1 gap-y-4 sm:grid-cols-12 sm:gap-x-4 items-end">
                                                    <div className="sm:col-span-3">
                                                        <Label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Opção</Label>
                                                        <Select value={formData.voltage || ""} onValueChange={(v) => setFormData({ ...formData, voltage: v })}>
                                                            <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                                                            <SelectContent usePortal={false}>
                                                                <SelectItem value="127V">127V</SelectItem>
                                                                <SelectItem value="220V">220V</SelectItem>
                                                                <SelectItem value="BIVOLT">BIVOLT</SelectItem>
                                                            </SelectContent>
                                                        </Select>
                                                    </div>
                                                    <div className="sm:col-span-2"><Label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">FOB (US$)</Label><OperationInput label="" value={formData.unit_fob || 0} onChange={(v) => setFormData({ ...formData, unit_fob: v })} /></div>
                                                    <div className="sm:col-span-2"><Label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Venda (R$)</Label><OperationInput label="" value={formData.sale_price || 0} onChange={(v) => setFormData({ ...formData, sale_price: v })} /></div>
                                                    <div className="sm:col-span-2"><Label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Quantidade</Label><Input type="number" value={formData.quantity === 0 ? "" : formData.quantity} placeholder="0" onChange={(e) => setFormData({ ...formData, quantity: Number(e.target.value) })} /></div>
                                                    <div className="sm:col-span-3"><Label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">SKU</Label><Input type="text" value={formData.product_sku || ""} onChange={(e) => setFormData({ ...formData, product_sku: e.target.value })} placeholder="SKU" /></div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </section>

                            {/* Shipping Information */}
                            <section className="mb-10">
                                <h2 className="text-lg font-semibold mb-4">Dados de Envio</h2>
                                <div className="grid grid-cols-1 sm:grid-cols-3 sm:gap-x-4 gap-y-4">
                                    <div><Label htmlFor="ctn_l" className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">CTN Length (cm)</Label><Input id="ctn_l" type="number" value={formData.carton_length === 0 ? "" : formData.carton_length} placeholder="0" onChange={(e) => setFormData({ ...formData, carton_length: Number(e.target.value) })} /></div>
                                    <div><Label htmlFor="ctn_w" className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">CTN Width (cm)</Label><Input id="ctn_w" type="number" value={formData.carton_width === 0 ? "" : formData.carton_width} placeholder="0" onChange={(e) => setFormData({ ...formData, carton_width: Number(e.target.value) })} /></div>
                                    <div><Label htmlFor="ctn_h" className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">CTN Height (cm)</Label><Input id="ctn_h" type="number" value={formData.carton_height === 0 ? "" : formData.carton_height} placeholder="0" onChange={(e) => setFormData({ ...formData, carton_height: Number(e.target.value) })} /></div>
                                    <div><Label htmlFor="ctn_nw" className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">CTN Net Weight (kg)</Label><Input id="ctn_nw" type="number" value={formData.carton_net_weight === 0 ? "" : formData.carton_net_weight} placeholder="0" onChange={(e) => setFormData({ ...formData, carton_net_weight: Number(e.target.value) })} /></div>
                                    <div><Label htmlFor="ctn_gw" className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">CTN Gross Weight (kg)</Label><Input id="ctn_gw" type="number" value={formData.carton_gross_weight === 0 ? "" : formData.carton_gross_weight} placeholder="0" onChange={(e) => setFormData({ ...formData, carton_gross_weight: Number(e.target.value) })} /></div>
                                    <div><Label htmlFor="qtt_ctn" className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Qtd por Cartoon</Label><Input id="qtt_ctn" type="number" value={formData.quantity_per_carton === 0 ? "" : formData.quantity_per_carton} placeholder="0" onChange={(e) => setFormData({ ...formData, quantity_per_carton: Number(e.target.value) })} /></div>
                                </div>
                            </section>

                            {/* Technical Information */}
                            <section className="mb-10">
                                <h2 className="text-lg font-semibold mb-4">Dados Técnicos</h2>
                                <div className="grid grid-cols-1 sm:grid-cols-3 sm:gap-x-4 gap-y-4">
                                    <div>
                                        <Label htmlFor="ncm" className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">NCM</Label>
                                        <Select value={formData.ncm_code} onValueChange={(v) => setFormData({ ...formData, ncm_code: v })} required>
                                            <SelectTrigger id="ncm" className="w-full text-left"><SelectValue placeholder="Escolha..." /></SelectTrigger>
                                            <SelectContent usePortal={false}>
                                                {ncms.length > 0 ? (ncms.map((ncm) => (<SelectItem key={ncm.id} value={ncm.ncm_code}>{ncm.ncm_code} {ncm.description ? `- ${ncm.description.substring(0, 30)}...` : ""}</SelectItem>))) : (<div className="p-2 text-xs text-muted-foreground">Nenhum NCM cadastrado</div>)}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div><Label htmlFor="code" className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Código da Fábrica</Label><Input id="code" value={formData.product_code || ""} onChange={(e) => setFormData({ ...formData, product_code: e.target.value })} placeholder="Cód." /></div>
                                    <div><Label htmlFor="supplier" className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Fabricante</Label><Input id="supplier" value={formData.supplier || ""} onChange={(e) => setFormData({ ...formData, supplier: e.target.value })} placeholder="Nome do fornecedor" /></div>
                                    <div className="sm:col-span-3"><Label htmlFor="photo" className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">URL da Foto</Label><Input id="photo" value={formData.photo_url || ""} onChange={(e) => setFormData({ ...formData, photo_url: e.target.value })} placeholder="https://..." /></div>
                                </div>
                            </section>
                        </div>

                        {/* Right Column - Order Summary */}
                        <div className="mt-10 lg:mt-0 lg:col-span-5 sticky top-0 pb-10">
                            <div className="border border-gray-200 rounded-lg p-6 bg-white shadow-sm">
                                <div className="mb-6">
                                    <h2 className="text-lg font-semibold text-gray-900">Resumo da Compra</h2>
                                </div>
                                
                                <ul className="divide-y divide-gray-200 mb-6" role="list">
                                    {formData.voltage_mode === "single" ? (
                                        <li className="flex py-6">
                                            <div className="h-20 w-20 flex-shrink-0 overflow-hidden rounded-md border border-gray-200 bg-gray-50 flex items-center justify-center">
                                                {formData.photo_url ? (
                                                    <img alt={formData.product_name || "Produto"} className="h-full w-full object-cover object-center" src={formData.photo_url} />
                                                ) : (
                                                    <Package className="w-8 h-8 text-slate-300" />
                                                )}
                                            </div>
                                            <div className="ml-4 flex flex-1 flex-col">
                                                <div className="flex justify-between">
                                                    <div>
                                                        <h3 className="text-base font-medium text-gray-900">{formData.product_name || "Produto Sem Nome"} {formData.voltage ? `${formData.voltage}` : ""}</h3>
                                                        <p className="mt-1 text-sm text-gray-500">{formData.product_code || "Sem Código"}</p>
                                                        <div className="flex text-sm mt-2">
                                                            <div className="flex items-center">
                                                                <span className="text-gray-500">Qtd: {formData.quantity || 0}</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="text-right">
                                                        <p className="ml-4 text-sm text-gray-500 font-normal">FOB: $ {(formData.unit_fob || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                                        <p className="ml-4 text-sm font-semibold text-green-600">Venda: R$ {(formData.sale_price || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                                        {selectedCatalogItem?.margin_no_difal_percent !== undefined && (
                                                            <p className="ml-4 text-[11px] font-bold text-slate-500 mt-1">MC s/ Difal: {(selectedCatalogItem.margin_no_difal_percent * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%</p>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </li>
                                    ) : (
                                        <>
                                            <li className="flex py-6">
                                                <div className="h-20 w-20 flex-shrink-0 overflow-hidden rounded-md border border-gray-200 bg-gray-50 flex items-center justify-center">
                                                    {formData.photo_url ? (
                                                        <img alt="Produto" className="h-full w-full object-cover object-center" src={formData.photo_url} />
                                                    ) : (
                                                        <Package className="w-8 h-8 text-slate-300" />
                                                    )}
                                                </div>
                                                <div className="ml-4 flex flex-1 flex-col">
                                                    <div className="flex justify-between">
                                                        <div>
                                                            <h3 className="text-base font-medium text-gray-900">{formData.product_name || "Produto Sem Nome"} 127v</h3>
                                                            <p className="mt-1 text-sm text-gray-500">{formData.product_code || "Sem Código"}</p>
                                                            <div className="flex text-sm mt-2">
                                                                <div className="flex items-center">
                                                                    <span className="text-gray-500">Qtd: {variant127.quantity || 0}</span>
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <div className="text-right">
                                                            <p className="ml-4 text-sm text-gray-500 font-normal">FOB: $ {(variant127.fob_unit_price || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                                            <p className="ml-4 text-sm font-semibold text-green-600">Venda: R$ {(variant127.selling_price || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                                            {selectedCatalogItem?.margin_no_difal_percent !== undefined && (
                                                                <p className="ml-4 text-[11px] font-bold text-slate-500 mt-1">MC s/ Difal: {(selectedCatalogItem.margin_no_difal_percent * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%</p>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </li>
                                            <li className="flex py-6">
                                                <div className="h-20 w-20 flex-shrink-0 overflow-hidden rounded-md border border-gray-200 bg-gray-50 flex items-center justify-center">
                                                    {formData.photo_url ? (
                                                        <img alt="Produto" className="h-full w-full object-cover object-center" src={formData.photo_url} />
                                                    ) : (
                                                        <Package className="w-8 h-8 text-slate-300" />
                                                    )}
                                                </div>
                                                <div className="ml-4 flex flex-1 flex-col">
                                                    <div className="flex justify-between">
                                                        <div>
                                                            <h3 className="text-base font-medium text-gray-900">{formData.product_name || "Produto Sem Nome"} 220v</h3>
                                                            <p className="mt-1 text-sm text-gray-500">{formData.product_code || "Sem Código"}</p>
                                                            <div className="flex text-sm mt-2">
                                                                <div className="flex items-center">
                                                                    <span className="text-gray-500">Qtd: {variant220.quantity || 0}</span>
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <div className="text-right">
                                                            <p className="ml-4 text-sm text-gray-500 font-normal">FOB: $ {(variant220.fob_unit_price || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                                            <p className="ml-4 text-sm font-semibold text-green-600">Venda: R$ {(variant220.selling_price || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                                            {selectedCatalogItem?.margin_no_difal_percent !== undefined && (
                                                                <p className="ml-4 text-[11px] font-bold text-slate-500 mt-1">MC s/ Difal: {(selectedCatalogItem.margin_no_difal_percent * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%</p>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </li>
                                        </>
                                    )}
                                </ul>

                                <div className="mt-4">
                                    <h3 className="text-lg font-semibold text-gray-900 mb-4 border-t border-gray-200 pt-6">Compra Total</h3>
                                    <dl className="space-y-2 text-sm text-gray-500">
                                        <div className="flex justify-between">
                                            <dt>Preço FOB Total</dt>
                                            <dd className="text-gray-900 font-medium">$ {calcTotalFob().toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</dd>
                                        </div>
                                        <div className="flex justify-between">
                                            <dt>Quantidade Total</dt>
                                            <dd className="text-gray-900 font-medium">{calcTotalUnits()} un</dd>
                                        </div>
                                        <div className="flex justify-between">
                                            <dt>Volume Estimado (CBM)</dt>
                                            <dd className="text-gray-900 font-medium">{calcTotalCbm().toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} m³</dd>
                                        </div>
                                        <div className="flex justify-between border-t border-gray-200 pt-4 mt-4">
                                            <dt className="text-base font-semibold text-gray-900">Venda Total Est.</dt>
                                            <dd className="text-base font-semibold text-gray-900">
                                                R$ {
                                                    formData.voltage_mode === "single"
                                                        ? ((formData.quantity || 0) * (formData.sale_price || 0)).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                                                        : (((variant127.quantity || 0) * (variant127.selling_price || 0)) + ((variant220.quantity || 0) * (variant220.selling_price || 0))).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                                                }
                                            </dd>
                                        </div>
                                    </dl>
                                </div>

                                <div className="mt-6">
                                    <Button type="submit" disabled={loading} className="w-full bg-slate-900 text-white hover:bg-slate-800 rounded-md h-12 uppercase text-xs font-bold tracking-widest transition-colors">
                                        {loading ? "Atualizando..." : "Atualizar Produto"}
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
