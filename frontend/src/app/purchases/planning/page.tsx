'use client';

import { Suspense, useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { fetchOrder, PurchaseOrder, deleteItem, PurchaseItem } from "@/api/purchase";
import { ProductList } from "@/components/modules/purchases/ProductList";
import { AddProductDialog } from "@/components/modules/purchases/AddProductDialog";
import { EditProductDialog } from "@/components/modules/purchases/EditProductDialog";
import { toast } from 'sonner';

function PlanningContent() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const orderId = searchParams.get('orderId');
    const [order, setOrder] = useState<PurchaseOrder | null>(null);

    // Edit state
    const [editingItem, setEditingItem] = useState<PurchaseItem | null>(null);
    const [isEditOpen, setIsEditOpen] = useState(false);

    const loadOrder = async () => {
        if (!orderId) return;
        try {
            const data = await fetchOrder(Number(orderId));
            setOrder(data);
        } catch (error) {
            console.error("Failed to load order", error);
        }
    };

    useEffect(() => {
        loadOrder();
    }, [orderId]);

    const handleEdit = (item: PurchaseItem) => {
        setEditingItem(item);
        setIsEditOpen(true);
    };

    const handleDelete = async (itemId: number) => {
        if (!orderId) return;
        if (!confirm("Tem certeza que deseja excluir este produto? Esta ação não pode ser desfeita.")) return;

        try {
            await deleteItem(Number(orderId), itemId);
            toast.success("Produto excluído com sucesso!");
            loadOrder();
        } catch (error) {
            console.error(error);
            toast.error("Erro ao excluir produto.");
        }
    };

    if (!orderId) return <div>Selecione um contêiner.</div>;

    return (
        <div className="space-y-6">
            <div className="flex items-center gap-4">
                <Button variant="ghost" size="icon" onClick={() => router.back()}>
                    <ArrowLeft className="h-4 w-4" />
                </Button>
                <div>
                    <h1 className="text-2xl font-bold tracking-tight">Planejamento de Carga</h1>
                    <p className="text-muted-foreground">
                        {order?.name || `Contêiner #${orderId}`}
                    </p>
                </div>
                <div className="ml-auto">
                    <AddProductDialog orderId={Number(orderId)} onSuccess={loadOrder} />
                </div>
            </div>

            {/* ... stats cards omitted for brevity, keeping existing ... */}
            <div className="grid gap-4 md:grid-cols-3">
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium">Valor Total (FOB)</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            {new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(order?.total_products_value || 0)}
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium">Peso Total</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            - kg
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium">Volume Total</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            - m³
                        </div>
                    </CardContent>
                </Card>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Produtos Vinculados</CardTitle>
                </CardHeader>
                <CardContent>
                    <ProductList
                        items={order?.items || []}
                        exchangeRate={order?.exchange_rate || 1}
                        onEdit={handleEdit}
                        onDelete={handleDelete}
                    />
                </CardContent>
            </Card>

            <EditProductDialog
                item={editingItem}
                open={isEditOpen}
                onOpenChange={setIsEditOpen}
                onSuccess={loadOrder}
            />
        </div>
    );
}

export default function PlanningPage() {
    return (
        <Suspense fallback={<div>Carregando...</div>}>
            <PlanningContent />
        </Suspense>
    );
}
