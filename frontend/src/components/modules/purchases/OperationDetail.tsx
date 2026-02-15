'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ImportOperation, PurchaseOrder, getOperation, updateOperation, createOrder, getOrders } from '@/api/purchase';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, ArrowLeft, Save, Plus, Link as LinkIcon, Edit, TrainFrontTunnel } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { EditContainerDialog } from './EditContainerDialog';
import { updateOrder, deleteOrder } from '@/api/purchase';
import { Trash2 } from 'lucide-react';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface Props {
    operationId: number;
}

export default function OperationDetail({ operationId }: Props) {
    const router = useRouter();
    const [operation, setOperation] = useState<ImportOperation | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    // Dialog states
    const [isContainerOpen, setIsContainerOpen] = useState(false);
    const [newContainerName, setNewContainerName] = useState('');

    // Edit/Delete states
    const [editingOrder, setEditingOrder] = useState<PurchaseOrder | null>(null);
    const [orderToDelete, setOrderToDelete] = useState<number | null>(null);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

    useEffect(() => {
        loadData();
    }, [operationId]);

    async function loadData() {
        try {
            const data = await getOperation(operationId);
            setOperation(data);
        } catch (error) {
            console.error(error);
            toast.error('Erro ao carregar operação');
        } finally {
            setLoading(false);
        }
    }

    async function handleSave() {
        if (!operation) return;
        setSaving(true);
        try {
            // Sanitize: remove relationships and read-only fields for update
            const { id, containers, created_at, updated_at, ...updateData } = operation as any;
            const updated = await updateOperation(id, updateData);
            setOperation(updated);
            toast.success('Premissas salvas com sucesso!');
        } catch (error) {
            console.error(error);
            toast.error('Erro ao salvar premissas');
        } finally {
            setSaving(false);
        }
    }

    async function handleCreateContainer() {
        if (!newContainerName || !operation) return;
        try {
            await createOrder({
                name: newContainerName,
                status: 'draft',
                operation_id: operation.id,
                exchange_rate: operation.exchange_rate // Inherit initial rate
            });
            toast.success('Contêiner criado!');
            setIsContainerOpen(false);
            setNewContainerName('');
            loadData(); // Refresh containers list
        } catch (error) {
            console.error(error);
            toast.error('Erro ao criar contêiner');
        }
    }

    async function handleDeleteContainer() {
        if (!orderToDelete) return;
        try {
            await deleteOrder(orderToDelete);
            toast.success('Contêiner excluído');
            loadData();
        } catch (error) {
            console.error(error);
            toast.error('Erro ao excluir contêiner');
        } finally {
            setIsDeleteDialogOpen(false);
            setOrderToDelete(null);
        }
    }

    if (loading) return <div className="flex justify-center p-8"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>;
    if (!operation) return <div className="p-8">Operação não encontrada.</div>;

    return (
        <div className="space-y-6">
            <div className="flex items-center gap-4 border-b pb-4">
                <Button variant="ghost" size="icon" onClick={() => router.push('/purchases/operations')}>
                    <ArrowLeft className="h-4 w-4" />
                </Button>
                <div>
                    <h1 className="text-2xl font-bold tracking-tight">{operation.name}</h1>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <span className="bg-primary/10 text-primary px-2 py-0.5 rounded-full text-xs font-semibold">
                            {operation.status.toUpperCase()}
                        </span>
                        <span>Criado em {new Date(operation.created_at).toLocaleDateString()}</span>
                    </div>
                </div>
                <div className="ml-auto flex gap-2">
                    <Button onClick={handleSave} disabled={saving}>
                        {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                        Salvar Alterações
                    </Button>
                </div>
            </div>

            <Tabs defaultValue="premissas" className="w-full">
                <TabsList>
                    <TabsTrigger value="premissas">Premissas Globais</TabsTrigger>
                    <TabsTrigger value="containers">Contêineres ({operation.containers?.length || 0})</TabsTrigger>
                    <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
                </TabsList>

                <TabsContent value="premissas" className="space-y-4 pt-4">
                    <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-sm font-semibold text-primary">1. Câmbio e Frete Global</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <OperationInput
                                    label="Dólar Compras (R$)"
                                    value={operation.exchange_rate}
                                    onChange={(v) => setOperation({ ...operation, exchange_rate: Number(v) })}
                                />
                                <OperationInput
                                    label="Frete Marítimo Global (US$)"
                                    value={operation.freight_value}
                                    onChange={(v) => setOperation({ ...operation, freight_value: Number(v) })}
                                />
                                <OperationInput
                                    label="Seguro Internacional Global (R$)"
                                    value={operation.insurance_value}
                                    onChange={(v) => setOperation({ ...operation, insurance_value: Number(v) })}
                                />
                                <OperationInput
                                    label="Capatazia / THC Global (R$)"
                                    value={operation.thc_value}
                                    onChange={(v) => setOperation({ ...operation, thc_value: Number(v) })}
                                />
                                <OperationInput
                                    label="Taxa Siscomex Global (R$)"
                                    value={operation.siscomex_value}
                                    onChange={(v) => setOperation({ ...operation, siscomex_value: Number(v) })}
                                />
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader>
                                <CardTitle className="text-sm font-semibold text-orange-600">2. Nacionalização</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <OperationInput
                                    label="Agente de Carga (R$)"
                                    value={operation.freight_agent_fee}
                                    onChange={(v) => setOperation({ ...operation, freight_agent_fee: Number(v) })}
                                />
                                <OperationInput
                                    label="Marinha Mercante (R$)"
                                    value={operation.merchant_marine_tax}
                                    onChange={(v) => setOperation({ ...operation, merchant_marine_tax: Number(v) })}
                                />
                                <OperationInput
                                    label="Armazenagem (R$)"
                                    value={operation.storage_fee}
                                    onChange={(v) => setOperation({ ...operation, storage_fee: Number(v) })}
                                />
                                <OperationInput
                                    label="Anuência L.I. (R$)"
                                    value={operation.li_licensing_fee}
                                    onChange={(v) => setOperation({ ...operation, li_licensing_fee: Number(v) })}
                                />
                                <OperationInput
                                    label="Taxa Emissão L.I. (R$)"
                                    value={operation.li_emission_fee}
                                    onChange={(v) => setOperation({ ...operation, li_emission_fee: Number(v) })}
                                />
                                <OperationInput
                                    label="Fundo pró-emprego (R$)"
                                    value={operation.pro_employment_fund}
                                    onChange={(v) => setOperation({ ...operation, pro_employment_fund: Number(v) })}
                                />
                                <OperationInput
                                    label="Despacho Aduaneiro (R$)"
                                    value={operation.customs_broker_fee}
                                    onChange={(v) => setOperation({ ...operation, customs_broker_fee: Number(v) })}
                                />
                                <OperationInput
                                    label="Transporte Nacional (R$)"
                                    value={operation.national_transport_cost}
                                    onChange={(v) => setOperation({ ...operation, national_transport_cost: Number(v) })}
                                />
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader>
                                <CardTitle className="text-sm font-semibold text-blue-600">3. Outros Custos</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <OperationInput
                                    label="Recebimento Lisa (R$)"
                                    value={operation.lisa_reception_fee}
                                    onChange={(v) => setOperation({ ...operation, lisa_reception_fee: Number(v) })}
                                />
                                <OperationInput
                                    label="ICMS (%)"
                                    value={operation.icms_fixed_cost}
                                    onChange={(v) => setOperation({ ...operation, icms_fixed_cost: Number(v) })}
                                />
                                <OperationInput
                                    label="Inspeção (US$)"
                                    value={operation.inspection_fee}
                                    onChange={(v) => setOperation({ ...operation, inspection_fee: Number(v) })}
                                />
                                <OperationInput
                                    label="Assessoria (R$)"
                                    value={operation.advisory_fee}
                                    onChange={(v) => setOperation({ ...operation, advisory_fee: Number(v) })}
                                />
                            </CardContent>
                        </Card>
                    </div>
                </TabsContent>

                <TabsContent value="containers" className="space-y-4 pt-4">
                    <div className="flex justify-end">
                        <Dialog open={isContainerOpen} onOpenChange={setIsContainerOpen}>
                            <DialogTrigger asChild>
                                <Button size="sm">
                                    <Plus className="mr-2 h-4 w-4" /> Novo Contêiner
                                </Button>
                            </DialogTrigger>
                            <DialogContent>
                                <DialogHeader>
                                    <DialogTitle>Novo Contêiner nesta Operação</DialogTitle>
                                </DialogHeader>
                                <div className="py-4 space-y-4">
                                    <div className="space-y-2">
                                        <Label>Nome do Contêiner / ID</Label>
                                        <Input
                                            placeholder="IMP-2024-X..."
                                            value={newContainerName}
                                            onChange={e => setNewContainerName(e.target.value)}
                                        />
                                    </div>
                                    <div className="text-sm text-muted-foreground">
                                        Este contêiner herdará as premissas da Operação: {operation.name}
                                    </div>
                                </div>
                                <DialogFooter>
                                    <Button variant="outline" onClick={() => setIsContainerOpen(false)}>Cancelar</Button>
                                    <Button onClick={handleCreateContainer} disabled={!newContainerName}>Criar</Button>
                                </DialogFooter>
                            </DialogContent>
                        </Dialog>
                    </div>

                    <Card>
                        <CardHeader>
                            <CardTitle>Contêineres Vinculados</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>ID</TableHead>
                                        <TableHead>Nome</TableHead>
                                        <TableHead>Status</TableHead>
                                        <TableHead>Custo Importação (Est.)</TableHead>
                                        <TableHead>Custo Final</TableHead>
                                        <TableHead className="text-right">Ações</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {operation.containers?.map(c => (
                                        <TableRow key={c.id}>
                                            <TableCell className="font-medium">#{c.id}</TableCell>
                                            <TableCell>{c.name}</TableCell>
                                            <TableCell>
                                                <span className="bg-gray-100 text-gray-800 px-2 py-1 rounded text-xs">{c.status}</span>
                                            </TableCell>
                                            <TableCell>
                                                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(c.total_import_cost)}
                                            </TableCell>
                                            <TableCell>
                                                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(c.final_total_cost)}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <div className="flex justify-end gap-2">
                                                    <Button variant="outline" size="sm" onClick={() => router.push(`/purchases/planning?orderId=${c.id}`)}>
                                                        <TrainFrontTunnel className="mr-2 h-4 w-4" /> Planejar Carga
                                                    </Button>
                                                    <Button variant="ghost" size="icon" className="h-8 w-8 text-blue-600" onClick={() => setEditingOrder(c)}>
                                                        <Edit className="h-4 w-4" />
                                                    </Button>
                                                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => {
                                                        setOrderToDelete(c.id);
                                                        setIsDeleteDialogOpen(true);
                                                    }}>
                                                        <Trash2 className="h-4 w-4" />
                                                    </Button>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                    {(!operation.containers || operation.containers.length === 0) && (
                                        <TableRow>
                                            <TableCell colSpan={6} className="text-center h-24 text-muted-foreground">
                                                Nenhum contêiner vinculado.
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="dashboard">
                    <div className="p-8 text-center text-muted-foreground">Em breve: Relatórios Consolidados da Operação.</div>
                </TabsContent>
            </Tabs>

            {editingOrder && (
                <EditContainerDialog
                    open={!!editingOrder}
                    onOpenChange={(open) => !open && setEditingOrder(null)}
                    order={editingOrder}
                    onSuccess={loadData}
                />
            )}

            <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Excluir Contêiner?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Esta ação não pode ser desfeita. Todos os itens e planejamentos vinculados a este contêiner serão removidos permanentemente.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDeleteContainer} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                            Excluir
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

export const OperationInput = ({
    label,
    value,
    onChange,
    type = "number"
}: {
    label: string;
    value: any;
    onChange: (val: any) => void;
    type?: string;
}) => {
    const formatValue = (val: number) => {
        return new Intl.NumberFormat('pt-BR', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        }).format(val);
    };

    const [localValue, setLocalValue] = useState<string>(
        type === "number" ? formatValue(value) : value.toString()
    );

    // Sync local state if external value changes significantly
    useEffect(() => {
        if (type === "number") {
            const currentVal = parseFloat(localValue.replace(/\./g, '').replace(',', '.'));
            if (isNaN(currentVal) || Math.abs(currentVal - value) > 0.0001) {
                setLocalValue(formatValue(value));
            }
        } else if (localValue !== value.toString()) {
            setLocalValue(value.toString());
        }
    }, [value, type]);

    const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const strVal = e.target.value;

        if (type === "number") {
            // Allow digits, dots, commas, and hyphens anywhere for raw typing
            if (strVal !== "" && !/^[0-9.,-]*$/.test(strVal)) {
                return;
            }

            setLocalValue(strVal);

            // Internal sync: strip dots and replace comma for parsing
            const normalized = strVal.replace(/\./g, '').replace(',', '.');
            const parsed = parseFloat(normalized);

            if (!isNaN(parsed)) {
                onChange(parsed);
            } else if (strVal === "" || strVal === "-" || strVal === "," || strVal === ".") {
                onChange(0);
            }
        } else {
            setLocalValue(strVal);
            onChange(strVal);
        }
    };

    const handleBlur = () => {
        if (type === "number") {
            const normalized = localValue.replace(/\./g, '').replace(',', '.');
            const parsed = parseFloat(normalized);
            if (isNaN(parsed) || localValue === "") {
                setLocalValue(formatValue(0));
                onChange(0);
            } else {
                setLocalValue(formatValue(parsed));
            }
        }
    };

    return (
        <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">{label}</Label>
            <Input
                type="text" // Using text type to avoid native number input quirks with clearing/formatting
                value={localValue}
                onChange={handleTextChange}
                onBlur={handleBlur}
                className="font-medium"
            />
        </div>
    );
};
