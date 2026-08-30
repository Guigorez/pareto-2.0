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
import { OperationDynamicPremissas } from './OperationDynamicPremissas';
import { updateOrder, deleteOrder } from '@/api/purchase';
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
                {initialTab === 'premissas' && (
                    <div className="pt-2 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <OperationDynamicPremissas
                            key={operation.id}
                            operation={operation}
                            onChange={(updated) => setOperation(updated)}
                        />
                    </div>
                )}

                {initialTab === 'financeiro' && (
                    <div className="pt-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <OperationFinanceiro 
                            operation={operation} 
                            onUpdate={(data) => setOperation(prev => prev ? { ...prev, ...data } : prev)} 
                        />
                    </div>
                )}

                {(initialTab === 'preco-definitivo' || initialTab === 'preco_definitivo') && (
                    <div className="pt-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <OperationPrecoDefinitivo operationId={operationId} operation={operation} />
                    </div>
                )}

                {initialTab === 'arquivos' && (
                    <div className="pt-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <OperationArquivos operationId={operationId} operationName={operation.name} />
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
        if (val === 0) return '';
        return new Intl.NumberFormat('pt-BR', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        }).format(val);
    };

    const [isFocused, setIsFocused] = useState(false);
    const [localValue, setLocalValue] = useState<string>(
        type === "number"
            ? (value === 0 || value == null ? '' : formatValue(value))
            : (value === 0 || value == null ? '' : value.toString())
    );

    // Sync local state if external value changes significantly AND input is not focused
    useEffect(() => {
        if (isFocused) return;
        if (type === "number") {
            const currentVal = parseFloat(localValue.replace(/\./g, '').replace(',', '.'));
            if (isNaN(currentVal) || Math.abs(currentVal - value) > 0.0001) {
                setLocalValue(value === 0 || value == null ? '' : formatValue(value));
            }
        } else if (localValue !== (value == null ? '' : value.toString())) {
            setLocalValue(value === 0 || value == null ? '' : value.toString());
        }
    }, [value, type, isFocused]);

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
        setIsFocused(false);
        if (type === "number") {
            const normalized = localValue.replace(/\./g, '').replace(',', '.');
            const parsed = parseFloat(normalized);
            if (isNaN(parsed) || localValue === "") {
                setLocalValue('');
                onChange(0);
            } else {
                setLocalValue(formatValue(parsed));
            }
        }
    };

    return (
        <div className="space-y-1.5">
            {label && <Label className="text-[11px] font-semibold text-slate-500">{label}</Label>}
            <Input
                type="text" // Using text type to avoid native number input quirks with clearing/formatting
                value={localValue}
                placeholder="0,00"
                onChange={handleTextChange}
                onFocus={() => setIsFocused(true)}
                onBlur={handleBlur}
                className="font-mono tabular-nums text-sm border-slate-200 shadow-sm h-9 focus-visible:ring-1 focus-visible:ring-slate-300 focus-visible:border-slate-300 transition-all"
            />
        </div>
    );
};
