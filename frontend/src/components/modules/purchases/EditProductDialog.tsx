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
import { PurchaseItem, updateItem, fetchNcms, NcmTax } from "@/api/purchase";
import { toast } from "sonner";
import { OperationInput } from "./OperationDetail";

interface EditProductDialogProps {
    item: PurchaseItem | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSuccess: () => void;
}

export function EditProductDialog({ item, open, onOpenChange, onSuccess }: EditProductDialogProps) {
    const [loading, setLoading] = useState(false);
    const [ncms, setNcms] = useState<NcmTax[]>([]);

    const [formData, setFormData] = useState<Partial<PurchaseItem>>({});

    useEffect(() => {
        if (open && item) {
            setFormData({ ...item });
            fetchNcms()
                .then(setNcms)
                .catch(err => {
                    console.error("Failed to fetch NCMs", err);
                    toast.error("Erro ao carregar lista de NCMs.", {
                        description: "Verifique a comunicação com o banco ou tente mais tarde."
                    });
                });
        }
    }, [open, item]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!item) return;
        setLoading(true);
        try {
            await updateItem(item.order_id, item.id, formData);
            toast.success("Produto atualizado com sucesso!");
            onOpenChange(false);
            onSuccess();
        } catch (error) {
            console.error(error);
            toast.error("Ocorreu um erro ao atualizar.", {
                description: "Verifique os dados numéricos (NCM / peso) e a conexão."
            });
        } finally {
            setLoading(false);
        }
    };

    if (!item) return null;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>Editar Produto: {item.product_name}</DialogTitle>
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
                                required
                            />
                        </div>
                        <div className="grid gap-2">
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

                    {/* Linha 3: Descrição */}
                    <div className="grid gap-2">
                        <Label htmlFor="description">Descrição</Label>
                        <Input
                            id="description"
                            value={formData.description || ""}
                            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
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
                            {loading ? "Salvando..." : "Atualizar Produto"}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
