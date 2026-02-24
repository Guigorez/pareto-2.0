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
import { Loader2, Plus, Link as LinkIcon, Edit, TrainFrontTunnel } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { EditContainerDialog } from './EditContainerDialog';
import { OperationFinanceiro } from './OperationFinanceiro';
import { OperationPrecoDefinitivo } from './OperationPrecoDefinitivo';
import { OperationArquivos } from './OperationArquivos';
import { OperationNotas } from './OperationNotas';
import { updateOrder, deleteOrder } from '@/api/purchase';
import { Trash2 } from 'lucide-react';
import { OperationPdfButtons } from './OperationPdfButtons';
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

    // Use ref to avoid stale closures in event listener
    const saveRef = React.useRef(handleSave);
    useEffect(() => {
        saveRef.current = handleSave;
    });

    useEffect(() => {
        loadData();

        // Listen for save trigger from header - using ref to get latest handler
        const handleTriggerSave = () => {
            saveRef.current();
        };
        window.addEventListener('operation-trigger-save', handleTriggerSave);

        return () => {
            window.removeEventListener('operation-trigger-save', handleTriggerSave);
        };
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
        if (!operation || saving) return;
        setSaving(true);
        window.dispatchEvent(new CustomEvent('operation-saving-status', { detail: true }));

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
            window.dispatchEvent(new CustomEvent('operation-saving-status', { detail: false }));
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
            <div className="w-full">
                {/* PDF Download Buttons — always visible at top */}
                {operation && (
                    <div className="flex justify-end mb-2">
                        <OperationPdfButtons
                            operationId={operation.id!}
                            operationName={operation.name}
                        />
                    </div>
                )}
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

                {initialTab === 'financeiro' && (
                    <div className="pt-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <OperationFinanceiro operationId={operationId} />
                    </div>
                )}

                {initialTab === 'preco-definitivo' && (
                    <div className="pt-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <OperationPrecoDefinitivo operationId={operationId} operation={operation} />
                    </div>
                )}

                {initialTab === 'arquivos' && (
                    <div className="pt-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <OperationArquivos operationId={operationId} />
                    </div>
                )}

                {initialTab === 'notas' && (
                    <div className="pt-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <OperationNotas operationId={operationId} />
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
