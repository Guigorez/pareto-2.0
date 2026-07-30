'use client';

import React, { useState, useEffect } from 'react';
import { PurchaseOrder, updateOrder } from '@/api/purchase';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

interface Props {
    order: PurchaseOrder;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSuccess: (silent?: boolean) => void;
}

export function EditContainerDialog({ order, open, onOpenChange, onSuccess }: Props) {
    const [loading, setLoading] = useState(false);
    const [name, setName] = useState(order.name);
    const [status, setStatus] = useState(order.status);
    const [exchangeRate, setExchangeRate] = useState(order.exchange_rate);
    const [containerType, setContainerType] = useState(order.container_type || "40' HC");
    const [supplier, setSupplier] = useState(order.supplier || '');

    useEffect(() => {
        if (open) {
            setName(order.name);
            setStatus(order.status);
            setExchangeRate(order.exchange_rate);
            setContainerType(order.container_type || "40' HC");
            setSupplier(order.supplier || '');
        }
    }, [open, order]);

    async function handleSave() {
        setLoading(true);
        try {
            await updateOrder(order.id, {
                name,
                status,
                exchange_rate: exchangeRate,
                container_type: containerType,
                supplier
            } as any); // using any for missing type in PurchaseOrderUpdate for now if needed
            toast.success('Contêiner atualizado!');
             onSuccess(true);
            onOpenChange(false);
        } catch (error) {
            console.error(error);
            toast.error('Erro ao atualizar contêiner');
        } finally {
            setLoading(false);
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                    <DialogTitle>Editar Contêiner #{order.id}</DialogTitle>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                    <div className="space-y-2">
                        <Label>Nome / Identificação</Label>
                        <Input
                            value={name}
                            onChange={e => setName(e.target.value)}
                            placeholder="Ex: IMP-2024-X89"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label>Descrição</Label>
                        <Input
                            value={supplier}
                            onChange={e => setSupplier(e.target.value)}
                            placeholder="Descrição do contêiner"
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>Tipo de Container</Label>
                            <Select value={containerType} onValueChange={setContainerType}>
                                <SelectTrigger>
                                    <SelectValue placeholder="Selecione..." />
                                </SelectTrigger>
                                <SelectContent usePortal={false}>
                                    <SelectItem value="20'">20' Dry</SelectItem>
                                    <SelectItem value="40'">40' STD</SelectItem>
                                    <SelectItem value="40' HC">40' HC</SelectItem>
                                    <SelectItem value="40' NOR">40' NOR</SelectItem>
                                    <SelectItem value="20' Reefer">20' Reefer</SelectItem>
                                    <SelectItem value="40' Reefer">40' Reefer</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label>Status</Label>
                            <Select value={status} onValueChange={setStatus}>
                                <SelectTrigger>
                                    <SelectValue placeholder="Selecione..." />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="draft">Draft (Rascunho)</SelectItem>
                                    <SelectItem value="planning">Planning (Planejamento)</SelectItem>
                                    <SelectItem value="ordered">Ordered (Pedido)</SelectItem>
                                    <SelectItem value="shipped">Shipped (Em Trânsito)</SelectItem>
                                    <SelectItem value="arrived">Arrived (Chegou)</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    <div className="text-xs text-muted-foreground mt-2">
                        Alterar o câmbio disparará o recálculo de todos os itens deste contêiner.
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
                        Cancelar
                    </Button>
                    <Button onClick={handleSave} disabled={loading || !name}>
                        {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Salvar Alterações
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
