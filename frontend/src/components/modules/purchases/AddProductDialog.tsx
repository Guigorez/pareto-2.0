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
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { PurchaseItemCreate, createItem, fetchNcms, NcmTax } from "@/api/purchase";
import { toast } from "sonner";
import { OperationInput } from "./OperationDetail"; // Using our smart input

interface AddProductDialogProps {
    orderId: number;
    onSuccess: () => void;
}

export function AddProductDialog({ orderId, onSuccess }: AddProductDialogProps) {
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [ncms, setNcms] = useState<NcmTax[]>([]);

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

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            await createItem(orderId, {
                ...formData,
                order_id: orderId,
                unit_exw: formData.unit_fob, // Default EXW to FOB if not specified
            } as PurchaseItemCreate);

            toast.success("Produto adicionado com sucesso!");
            setOpen(false);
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
            onSuccess();
        } catch (error) {
            console.error(error);
            toast.error("Ocorreu um erro ao salvar o Produto.", {
                description: "Verifique os dados numéricos (ex: NCM Inexistente ou peso negativo)."
            });
        } finally {
            setLoading(false);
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
                <form onSubmit={handleSubmit} className="grid gap-6 py-4">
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
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="ctn_w">CTN Width (cm)</Label>
                            <Input
                                id="ctn_w"
                                type="number"
                                value={formData.carton_width}
                                onChange={(e) => setFormData({ ...formData, carton_width: Number(e.target.value) })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="ctn_h">CTN Height (cm)</Label>
                            <Input
                                id="ctn_h"
                                type="number"
                                value={formData.carton_height}
                                onChange={(e) => setFormData({ ...formData, carton_height: Number(e.target.value) })}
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
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="ctn_gw">CTN Gross Weight (kg)</Label>
                            <Input
                                id="ctn_gw"
                                type="number"
                                value={formData.carton_gross_weight}
                                onChange={(e) => setFormData({ ...formData, carton_gross_weight: Number(e.target.value) })}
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
        </Dialog >
    );
}
