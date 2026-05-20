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
    const [supplier, setSupplier] = useState(order.supplier || '');

    useEffect(() => {
        if (open) {
            setName(order.name);
            setStatus(order.status);
            setExchangeRate(order.exchange_rate);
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
                supplier
            });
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
                        <Label>Fornecedor</Label>
                        <Input
                            value={supplier}
                            onChange={e => setSupplier(e.target.value)}
                            placeholder="Nome do Fornecedor"
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>Câmbio (USD {"->"} BRL)</Label>
                            <Input
                                type="number"
                                step="0.0001"
                                value={exchangeRate}
                                onChange={e => setExchangeRate(Number(e.target.value))}
                                onFocus={(e) => e.target.select()}
                            />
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
