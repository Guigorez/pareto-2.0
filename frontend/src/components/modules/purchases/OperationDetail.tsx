'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ImportOperation, PurchaseOrder, getOperation, updateOperation, createOrder, getOrders, submitOperationForReview, decideOperationReview } from '@/api/purchase';
import { ShieldCheck, Send, CheckCircle, AlertTriangle, RotateCcw, Clock, Lock, FileText } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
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

function getErrorDetail(error: unknown, fallback: string): string {
    if (typeof error === 'object' && error !== null && 'response' in error) {
        const response = (error as { response?: { data?: { detail?: unknown } } }).response;
        if (typeof response?.data?.detail === 'string') return response.data.detail;
    }
    return error instanceof Error ? error.message : fallback;
}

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

    // Review / Approval states
    const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);
    const [submitNotes, setSubmitNotes] = useState('');
    const [isSubmittingReview, setIsSubmittingReview] = useState(false);

    const [isDecisionModalOpen, setIsDecisionModalOpen] = useState(false);
    const [decisionType, setDecisionType] = useState<'approve' | 'changes_requested' | 'reopen'>('approve');
    const [decisionNotes, setDecisionNotes] = useState('');
    const [isSubmittingDecision, setIsSubmittingDecision] = useState(false);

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

    async function handleSubmitReview() {
        if (!operation) return;
        setIsSubmittingReview(true);
        try {
            const updated = await submitOperationForReview(operation.id, submitNotes);
            setOperation(updated);
            setIsSubmitModalOpen(false);
            setSubmitNotes('');
            toast.success('Operação enviada para revisão da supervisão!');
        } catch (error: unknown) {
            console.error(error);
            toast.error(getErrorDetail(error, 'Erro ao enviar para revisão'));
        } finally {
            setIsSubmittingReview(false);
        }
    }

    async function handleDecisionReview() {
        if (!operation) return;
        setIsSubmittingDecision(true);
        try {
            const updated = await decideOperationReview(operation.id, decisionType, decisionNotes);
            setOperation(updated);
            setIsDecisionModalOpen(false);
            setDecisionNotes('');
            if (decisionType === 'approve') toast.success('Operação aprovada com sucesso!');
            else if (decisionType === 'changes_requested') toast.info('Ajustes solicitados ao responsável.');
            else toast.info('Operação reaberta para edição.');
        } catch (error: unknown) {
            console.error(error);
            toast.error(getErrorDetail(error, 'Erro ao processar decisão'));
        } finally {
            setIsSubmittingDecision(false);
        }
    }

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
            const { id, containers, created_at, updated_at, ...updateData } = operation;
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

    const approvalStatus = operation.approval_status || 'draft';

    return (
        <div className="space-y-6">
            {/* ── Barra de Governança & Aprovação de Procurement ── */}
            <div className="rounded-xl border border-border bg-card p-4 shadow-2xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                            <ShieldCheck className="size-5" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold text-foreground">Governança de Compras / Importação</span>
                                {approvalStatus === 'approved' ? (
                                    <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white gap-1 text-[11px]">
                                        <CheckCircle className="size-3" /> Aprovada para Produção / Embarque
                                    </Badge>
                                ) : approvalStatus === 'in_review' ? (
                                    <Badge className="bg-amber-500 hover:bg-amber-500 text-white gap-1 text-[11px]">
                                        <Clock className="size-3" /> Em Revisão (Aguardando Carlos)
                                    </Badge>
                                ) : approvalStatus === 'changes_requested' ? (
                                    <Badge className="bg-rose-600 hover:bg-rose-600 text-white gap-1 text-[11px]">
                                        <AlertTriangle className="size-3" /> Ajustes Solicitados
                                    </Badge>
                                ) : (
                                    <Badge variant="outline" className="text-muted-foreground text-[11px]">
                                        Rascunho / Planejamento
                                    </Badge>
                                )}
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                                {approvalStatus === 'approved'
                                    ? `Aprovada por ${operation.reviewed_by || 'Supervisor'} em ${operation.reviewed_at ? new Date(operation.reviewed_at).toLocaleDateString('pt-BR') : 'data recente'}.`
                                    : approvalStatus === 'in_review'
                                    ? `Submetida por ${operation.submitted_by || 'Responsável'} em ${operation.submitted_at ? new Date(operation.submitted_at).toLocaleDateString('pt-BR') : 'data recente'}.`
                                    : approvalStatus === 'changes_requested'
                                    ? `Ajustes apontados por ${operation.reviewed_by || 'Supervisor'}.`
                                    : 'Aguardando consolidação dos custos para submissão à supervisão.'}
                            </p>
                        </div>
                    </div>

                    {/* Botões de Ação */}
                    <div className="flex flex-wrap items-center gap-2">
                        {(approvalStatus === 'draft' || approvalStatus === 'changes_requested') && (
                            <Button
                                size="sm"
                                onClick={() => setIsSubmitModalOpen(true)}
                                className="gap-1.5 bg-primary text-primary-foreground text-xs"
                            >
                                <Send className="size-3.5" /> Enviar para Aprovação
                            </Button>
                        )}

                        {approvalStatus === 'in_review' && (
                            <>
                                <Button
                                    size="sm"
                                    onClick={() => {
                                        setDecisionType('approve');
                                        setIsDecisionModalOpen(true);
                                    }}
                                    className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
                                >
                                    <CheckCircle className="size-3.5" /> Aprovar Operação
                                </Button>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                        setDecisionType('changes_requested');
                                        setIsDecisionModalOpen(true);
                                    }}
                                    className="gap-1.5 text-rose-600 border-rose-200 hover:bg-rose-50 text-xs"
                                >
                                    <AlertTriangle className="size-3.5" /> Solicitar Ajustes
                                </Button>
                            </>
                        )}

                        {approvalStatus === 'approved' && (
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                    setDecisionType('reopen');
                                    setIsDecisionModalOpen(true);
                                }}
                                className="gap-1.5 text-muted-foreground text-xs"
                            >
                                <RotateCcw className="size-3.5" /> Reabrir Operação
                            </Button>
                        )}
                    </div>
                </div>

                {/* Notas de revisão / Parecer */}
                {(operation.submission_notes || operation.review_notes) && (
                    <div className="rounded-lg border border-border/60 bg-muted/20 p-2.5 text-xs text-muted-foreground space-y-1">
                        {operation.submission_notes && (
                            <p><strong className="text-foreground">Obs. do Solicitante:</strong> {operation.submission_notes}</p>
                        )}
                        {operation.review_notes && (
                            <p><strong className="text-foreground">Parecer da Supervisão:</strong> {operation.review_notes}</p>
                        )}
                    </div>
                )}

                {/* Snapshot de Valores Aprovados */}
                {approvalStatus === 'approved' && operation.approved_total_landed_cost != null && (
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-1 border-t border-border/60 text-xs">
                        <div>
                            <span className="text-[10px] text-muted-foreground uppercase">Dólar Aprovado</span>
                            <p className="font-mono font-semibold text-foreground">R$ {operation.approved_exchange_rate?.toFixed(2)}</p>
                        </div>
                        <div>
                            <span className="text-[10px] text-muted-foreground uppercase">FOB Aprovado</span>
                            <p className="font-mono font-semibold text-foreground">US$ {operation.approved_total_fob?.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
                        </div>
                        <div>
                            <span className="text-[10px] text-muted-foreground uppercase">CIF Aprovado</span>
                            <p className="font-mono font-semibold text-foreground">R$ {operation.approved_total_cif?.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
                        </div>
                        <div>
                            <span className="text-[10px] text-muted-foreground uppercase">Custo Posto CD Aprovado</span>
                            <p className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">R$ {operation.approved_total_landed_cost?.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
                        </div>
                    </div>
                )}
            </div>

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

            {/* Modal Enviar para Revisão */}
            <Dialog open={isSubmitModalOpen} onOpenChange={setIsSubmitModalOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Send className="size-4 text-primary" /> Enviar Operação para Aprovação
                        </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-3 py-2 text-xs">
                        <p className="text-muted-foreground">
                            A operação será enviada para a supervisão de Procurement (Carlos) para validação de custos, fornecedores e câmbio.
                        </p>
                        <div className="space-y-1">
                            <Label className="text-xs">Observações / Contexto da Cotação (Opcional)</Label>
                            <Textarea
                                placeholder="Detalhes de negociação com a fábrica, prazos acordados, etc..."
                                value={submitNotes}
                                onChange={(e) => setSubmitNotes(e.target.value)}
                                className="min-h-[80px] text-xs resize-none"
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" size="sm" onClick={() => setIsSubmitModalOpen(false)}>Cancelar</Button>
                        <Button size="sm" onClick={handleSubmitReview} disabled={isSubmittingReview}>
                            {isSubmittingReview ? <Loader2 className="size-3 animate-spin mr-1" /> : null}
                            Confirmar Envio
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Modal Decisão da Supervisão */}
            <Dialog open={isDecisionModalOpen} onOpenChange={setIsDecisionModalOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            {decisionType === 'approve' && <><CheckCircle className="size-4 text-emerald-600" /> Aprovar Operação de Compra</>}
                            {decisionType === 'changes_requested' && <><AlertTriangle className="size-4 text-rose-600" /> Solicitar Ajustes na Operação</>}
                            {decisionType === 'reopen' && <><RotateCcw className="size-4 text-muted-foreground" /> Reabrir Operação</>}
                        </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-3 py-2 text-xs">
                        <p className="text-muted-foreground">
                            {decisionType === 'approve'
                                ? 'Ao aprovar, os valores e custos atuais serão congelados em snapshot e a operação ficará autorizada para produção e pagamento.'
                                : decisionType === 'changes_requested'
                                ? 'Indique quais correções em frete, itens, impostos ou taxas a equipe deve providenciar.'
                                : 'A reabertura retornará a operação para o status de Rascunho, permitindo novos ajustes.'}
                        </p>
                        <div className="space-y-1">
                            <Label className="text-xs">Parecer Técnico / Observações</Label>
                            <Textarea
                                placeholder="Insira seu parecer formal aqui..."
                                value={decisionNotes}
                                onChange={(e) => setDecisionNotes(e.target.value)}
                                className="min-h-[80px] text-xs resize-none"
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" size="sm" onClick={() => setIsDecisionModalOpen(false)}>Cancelar</Button>
                        <Button
                            size="sm"
                            onClick={handleDecisionReview}
                            disabled={isSubmittingDecision}
                            className={decisionType === 'approve' ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : ''}
                        >
                            {isSubmittingDecision ? <Loader2 className="size-3 animate-spin mr-1" /> : null}
                            Confirmar Decisão
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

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
    value: number | string | null | undefined;
    onChange: (val: number | string) => void;
    type?: string;
}) => {
    const numericValue = typeof value === 'number'
        ? value
        : Number.isFinite(Number(value))
            ? Number(value)
            : 0;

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
            ? (numericValue === 0 ? '' : formatValue(numericValue))
            : (value === 0 || value == null ? '' : value.toString())
    );

    // Sync local state if external value changes significantly AND input is not focused
    useEffect(() => {
        if (isFocused) return;
        if (type === "number") {
            const currentVal = parseFloat(localValue.replace(/\./g, '').replace(',', '.'));
            if (isNaN(currentVal) || Math.abs(currentVal - numericValue) > 0.0001) {
                setLocalValue(numericValue === 0 ? '' : formatValue(numericValue));
            }
        } else if (localValue !== (value == null ? '' : value.toString())) {
            setLocalValue(value === 0 || value == null ? '' : value.toString());
        }
    }, [value, numericValue, type, isFocused]);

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
