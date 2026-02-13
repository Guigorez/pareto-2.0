'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
    ChevronLeft, Plus, Save, Trash2, X, DollarSign, Package, Truck
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from '@/components/ui/select';
import {
    Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from '@/components/ui/table';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';

import {
    createOrder, createItem, PurchaseOrderCreate, PurchaseItemCreate,
    fetchNcms, NcmTax
} from '@/api/purchase';

export default function NewPurchaseOrderPage() {
    const router = useRouter();
    const [loading, setLoading] = useState(false);
    const [ncms, setNcms] = useState<NcmTax[]>([]);

    // Form States
    const [orderName, setOrderName] = useState('');
    const [supplier, setSupplier] = useState('');
    const [exchangeRate, setExchangeRate] = useState<string>('5.20');

    // Items State
    const [items, setItems] = useState<Array<{
        tempId: number;
        product_name: string;
        ncm_code: string;
        quantity: number;
        unit_fob: number;
    }>>([]);

    // New Item Input State
    const [newItem, setNewItem] = useState({
        product_name: '',
        ncm_code: '',
        quantity: '',
        unit_fob: ''
    });

    useEffect(() => {
        loadNcms();
    }, []);

    const loadNcms = async () => {
        try {
            const data = await fetchNcms();
            setNcms(data);
        } catch (err) {
            console.error("Failed to load NCMs", err);
        }
    };

    const handleAddItem = () => {
        if (!newItem.product_name || !newItem.ncm_code || !newItem.quantity || !newItem.unit_fob) {
            alert("Preencha todos os campos do item.");
            return;
        }

        setItems([...items, {
            tempId: Date.now(),
            product_name: newItem.product_name,
            ncm_code: newItem.ncm_code,
            quantity: Number(newItem.quantity),
            unit_fob: Number(newItem.unit_fob)
        }]);

        // Reset inputs
        setNewItem({
            product_name: '',
            ncm_code: '',
            quantity: '',
            unit_fob: ''
        });
    };

    const handleRemoveItem = (id: number) => {
        setItems(items.filter(i => i.tempId !== id));
    };

    const handleSaveOrder = async () => {
        if (!orderName) {
            alert("O nome do pedido é obrigatório.");
            return;
        }

        if (items.length === 0) {
            alert("Adicione pelo menos um item ao pedido.");
            return;
        }

        setLoading(true);
        try {
            // 1. Create Order
            const orderData: PurchaseOrderCreate = {
                name: orderName,
                supplier: supplier,
                status: 'draft',
                exchange_rate: Number(exchangeRate) || 1.0,
                description: 'Criado via Web UI'
            };

            const newOrder = await createOrder(orderData);

            // 2. Create Items
            for (const item of items) {
                const itemData: PurchaseItemCreate = {
                    order_id: newOrder.id,
                    product_name: item.product_name,
                    ncm_code: item.ncm_code,
                    quantity: item.quantity,
                    unit_fob: item.unit_fob,
                    unit_exw: item.unit_fob, // Assuming EXW = FOB for simplicity in UI
                    quantity_per_carton: 1 // Default
                };
                await createItem(newOrder.id, itemData);
            }

            alert("Pedido criado com sucesso!");
            router.push('/purchases');
        } catch (err) {
            console.error(err);
            alert("Erro ao salvar pedido.");
        } finally {
            setLoading(false);
        }
    };

    // Calculate Totals for UI
    const totalFob = items.reduce((acc, item) => acc + (item.quantity * item.unit_fob), 0);

    return (
        <div className="min-h-screen bg-slate-50 p-6 font-sans text-slate-800">
            {/* Header */}
            <header className="flex flex-col md:flex-row md:items-center justify-between mb-8">
                <div>
                    <div
                        onClick={() => router.back()}
                        className="flex items-center gap-2 text-slate-400 text-sm mb-1 cursor-pointer hover:text-violet-600 transition-colors"
                    >
                        <ChevronLeft size={14} />
                        <span>Voltar para Lista</span>
                    </div>
                    <h1 className="text-3xl font-bold text-slate-800">Novo Pedido de Compra</h1>
                    <p className="text-slate-500 text-sm mt-1">Preencha os dados abaixo para iniciar uma nova importação.</p>
                </div>
                <div className="flex gap-3 mt-4 md:mt-0">
                    <Button variant="ghost" onClick={() => router.back()} disabled={loading}>
                        Cancelar
                    </Button>
                    <Button onClick={handleSaveOrder} disabled={loading} className="bg-violet-600 hover:bg-violet-700">
                        {loading ? 'Salvando...' : 'Salvar Pedido'}
                        {!loading && <Save size={16} className="ml-2" />}
                    </Button>
                </div>
            </header>

            <div className="grid grid-cols-12 gap-8">
                {/* Main Form */}
                <div className="col-span-12 lg:col-span-12 space-y-6">

                    {/* General Info Card */}
                    <Card className="border-slate-200 shadow-sm">
                        <CardContent className="p-6">
                            <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                                <Package size={20} className="text-slate-400" />
                                Dados Gerais
                            </h3>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                <div className="space-y-2">
                                    <label className="text-xs font-semibold uppercase text-slate-500">Nome do Pedido (ID)</label>
                                    <Input
                                        placeholder="Ex: IMP-2024-001"
                                        value={orderName}
                                        onChange={e => setOrderName(e.target.value)}
                                        className="font-mono bg-slate-50"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-xs font-semibold uppercase text-slate-500">Fornecedor</label>
                                    <Select value={supplier} onValueChange={setSupplier}>
                                        <SelectTrigger className="bg-white">
                                            <SelectValue placeholder="Selecione..." />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="Runchen HC">Runchen HC</SelectItem>
                                            <SelectItem value="Yiwu Market">Yiwu Market</SelectItem>
                                            <SelectItem value="Global Trading Ltd">Global Trading Ltd</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-xs font-semibold uppercase text-slate-500">Taxa de Câmbio (USD)</label>
                                    <div className="relative">
                                        <DollarSign size={14} className="absolute left-3 top-3 text-slate-400" />
                                        <Input
                                            type="number"
                                            step="0.01"
                                            value={exchangeRate}
                                            onChange={e => setExchangeRate(e.target.value)}
                                            className="pl-8 font-mono"
                                        />
                                    </div>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Items Card */}
                    <Card className="border-slate-200 shadow-sm">
                        <CardContent className="p-6">
                            <div className="flex justify-between items-center mb-6">
                                <h3 className="text-lg font-semibold flex items-center gap-2">
                                    <Truck size={20} className="text-slate-400" />
                                    Itens do Pedido
                                </h3>
                                <div className="text-sm bg-violet-50 text-violet-700 font-bold px-3 py-1 rounded-full">
                                    Total FOB: $ {totalFob.toFixed(2)}
                                </div>
                            </div>

                            {/* Input Row */}
                            <div className="grid grid-cols-12 gap-4 mb-4 bg-slate-50 p-4 rounded-lg border border-slate-100 items-end">
                                <div className="col-span-4 space-y-1">
                                    <label className="text-[10px] uppercase font-bold text-slate-400">Produto</label>
                                    <Input
                                        placeholder="Nome do produto"
                                        value={newItem.product_name}
                                        onChange={e => setNewItem({ ...newItem, product_name: e.target.value })}
                                        className="h-9 bg-white"
                                    />
                                </div>
                                <div className="col-span-3 space-y-1">
                                    <label className="text-[10px] uppercase font-bold text-slate-400">NCM</label>
                                    <Select
                                        value={newItem.ncm_code}
                                        onValueChange={val => setNewItem({ ...newItem, ncm_code: val })}
                                    >
                                        <SelectTrigger className="h-9 bg-white">
                                            <SelectValue placeholder="Selecione NCM" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {ncms.map(ncm => (
                                                <SelectItem key={ncm.id} value={ncm.ncm_code}>
                                                    {ncm.ncm_code} - {ncm.description || 'S/D'}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="col-span-2 space-y-1">
                                    <label className="text-[10px] uppercase font-bold text-slate-400">Qtd</label>
                                    <Input
                                        type="number"
                                        placeholder="0"
                                        value={newItem.quantity}
                                        onChange={e => setNewItem({ ...newItem, quantity: e.target.value })}
                                        className="h-9 bg-white"
                                    />
                                </div>
                                <div className="col-span-2 space-y-1">
                                    <label className="text-[10px] uppercase font-bold text-slate-400">Vl. Unit (USD)</label>
                                    <Input
                                        type="number"
                                        placeholder="0.00"
                                        value={newItem.unit_fob}
                                        onChange={e => setNewItem({ ...newItem, unit_fob: e.target.value })}
                                        className="h-9 bg-white"
                                    />
                                </div>
                                <div className="col-span-1">
                                    <Button onClick={handleAddItem} size="sm" className="w-full bg-slate-800 hover:bg-slate-900 h-9">
                                        <Plus size={16} />
                                    </Button>
                                </div>
                            </div>

                            {/* Table */}
                            <div className="rounded-md border border-slate-100 overflow-hidden">
                                <Table>
                                    <TableHeader className="bg-slate-50">
                                        <TableRow>
                                            <TableHead>Produto</TableHead>
                                            <TableHead>NCM</TableHead>
                                            <TableHead className="text-right">Quantidade</TableHead>
                                            <TableHead className="text-right">Vl. Unit (USD)</TableHead>
                                            <TableHead className="text-right">Total (USD)</TableHead>
                                            <TableHead className="w-[50px]"></TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {items.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={6} className="text-center py-8 text-slate-400">
                                                    Nenhum item adicionado ainda. use o formulário acima.
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            items.map((item) => (
                                                <TableRow key={item.tempId}>
                                                    <TableCell className="font-medium text-slate-700">{item.product_name}</TableCell>
                                                    <TableCell className="text-slate-500 font-mono text-xs">{item.ncm_code}</TableCell>
                                                    <TableCell className="text-right">{item.quantity}</TableCell>
                                                    <TableCell className="text-right">$ {item.unit_fob.toFixed(2)}</TableCell>
                                                    <TableCell className="text-right font-bold text-slate-700">
                                                        $ {(item.quantity * item.unit_fob).toFixed(2)}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Button variant="ghost" size="icon" onClick={() => handleRemoveItem(item.tempId)} className="text-slate-400 hover:text-red-500">
                                                            <Trash2 size={16} />
                                                        </Button>
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        )}
                                    </TableBody>
                                </Table>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
}
