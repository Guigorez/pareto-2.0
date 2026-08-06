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


import { Button as AstryxButton } from "@astryxdesign/core/Button";
import { TextInput } from "@astryxdesign/core/TextInput";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Selector } from "@astryxdesign/core/Selector";
import { RadioList, RadioListItem } from "@astryxdesign/core/RadioList";
import { Divider } from "@astryxdesign/core/Divider";
import { Text } from "@astryxdesign/core/Text";
import { StackItem, Stack, HStack, VStack } from "@astryxdesign/core/Layout";
import { Grid } from "@astryxdesign/core/Grid";
import { Card } from "@astryxdesign/core/Card";
import { Collapsible } from "@astryxdesign/core/Collapsible";
import { Thumbnail } from "@astryxdesign/core/Thumbnail";
import { useMediaQuery } from "@astryxdesign/core/hooks";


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
                                                    onClick={handleSubmit as any}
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
            
            
        </Dialog >
    );
}
