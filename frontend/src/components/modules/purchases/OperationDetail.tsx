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
    initialTab?: string;
}

export default function OperationDetail({ operationId, initialTab = 'premissas' }: Props) {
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
                    <h1 className="text-xl font-bold tracking-tight text-slate-800">{operation.name}</h1>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                        <span className="bg-blue-50 text-blue-600 px-2 py-0.5 rounded-full font-semibold uppercase tracking-wider">
                            {operation.status}
                        </span>
                        <span>Criado em {new Date(operation.created_at).toLocaleDateString()}</span>
                    </div>
                </div>
                <div className="ml-auto flex gap-2">
                    {initialTab === 'premissas' && (
                        <Button onClick={handleSave} disabled={saving} size="sm">
                            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                            Salvar Alterações
                        </Button>
                    )}
                </div>
            </div>

            <div className="w-full">
                {initialTab === 'premissas' && (
                    <div className="space-y-4 pt-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                            <Card className="border-slate-100 shadow-sm">
                                <CardHeader className="pb-3 border-b border-slate-50 mb-4 bg-slate-50/50">
                                    <CardTitle className="text-xs font-bold text-slate-500 uppercase tracking-widest">1. Câmbio e Frete Global</CardTitle>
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

                            <Card className="border-slate-100 shadow-sm">
                                <CardHeader className="pb-3 border-b border-slate-50 mb-4 bg-slate-50/50">
                                    <CardTitle className="text-xs font-bold text-slate-500 uppercase tracking-widest">2. Nacionalização</CardTitle>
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

                            <Card className="border-slate-100 shadow-sm">
                                <CardHeader className="pb-3 border-b border-slate-50 mb-4 bg-slate-50/50">
                                    <CardTitle className="text-xs font-bold text-slate-500 uppercase tracking-widest">3. Outros Custos</CardTitle>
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
                    </div>
                )}

                {initialTab === 'containers' && (
                    <div className="space-y-4 pt-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <div className="flex justify-between items-center bg-slate-50/50 p-4 rounded-xl border border-slate-100">
                            <div>
                                <h3 className="text-sm font-bold text-slate-800">Gerenciamento de Contêineres</h3>
                                <p className="text-xs text-slate-500">Adicione ou gerencie os contêineres desta operação.</p>
                            </div>
                            <Dialog open={isContainerOpen} onOpenChange={setIsContainerOpen}>
                                <DialogTrigger asChild>
                                    <Button size="sm" className="gap-2 shadow-sm">
                                        <Plus className="h-4 w-4" /> Novo Contêiner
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

                        <Card className="border-slate-100 shadow-sm overflow-hidden">
                            <Table>
                                <TableHeader className="bg-slate-50/50">
                                    <TableRow>
                                        <TableHead className="text-xs font-bold text-slate-400">ID</TableHead>
                                        <TableHead className="text-xs font-bold text-slate-400">Nome</TableHead>
                                        <TableHead className="text-xs font-bold text-slate-400">Status</TableHead>
                                        <TableHead className="text-xs font-bold text-slate-400">Custo Importação (Est.)</TableHead>
                                        <TableHead className="text-xs font-bold text-slate-400">Custo Final</TableHead>
                                        <TableHead className="text-right text-xs font-bold text-slate-400">Ações</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {operation.containers?.map(c => (
                                        <TableRow key={c.id} className="hover:bg-slate-50/30 transition-colors">
                                            <TableCell className="font-mono text-xs text-slate-400 select-all">#{c.id}</TableCell>
                                            <TableCell className="font-semibold text-slate-700">{c.name}</TableCell>
                                            <TableCell>
                                                <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider">{c.status}</span>
                                            </TableCell>
                                            <TableCell className="font-medium text-slate-600">
                                                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(c.total_import_cost)}
                                            </TableCell>
                                            <TableCell className="font-bold text-slate-900 font-mono">
                                                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(c.final_total_cost)}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <div className="flex justify-end gap-1.5">
                                                    <Button variant="outline" size="sm" className="h-8 text-xs font-bold border-slate-200 text-slate-600 hover:text-primary hover:border-primary/30 transition-all hover:bg-primary/5 gap-1.5" onClick={() => router.push(`/purchases/planning?orderId=${c.id}`)}>
                                                        <TrainFrontTunnel className="h-3.5 w-3.5" /> Planejar
                                                    </Button>
                                                    <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors" onClick={() => setEditingOrder(c)}>
                                                        <Edit className="h-3.5 w-3.5" />
                                                    </Button>
                                                    <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors" onClick={() => {
                                                        setOrderToDelete(c.id);
                                                        setIsDeleteDialogOpen(true);
                                                    }}>
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </Button>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                    {(!operation.containers || operation.containers.length === 0) && (
                                        <TableRow>
                                            <TableCell colSpan={6} className="text-center h-32 text-slate-400">
                                                <div className="flex flex-col items-center gap-2">
                                                    <p className="text-sm font-medium">Nenhum contêiner vinculado.</p>
                                                    <p className="text-xs">Crie um novo contêiner para começar o planejamento.</p>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </Card>
                    </div>
                )}
            </div>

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
