"use client"

import React, { useState, useEffect } from 'react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { updateOperation, deleteOperation, ImportOperation } from '@/api/purchase';
import { toast } from 'sonner';
import { Loader2, Check, Trash2, Ship } from 'lucide-react';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

interface EditOperationDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    operation: ImportOperation | null;
    onSuccess: () => void;
    onDeleted: (id: number) => void;
}

const CONTAINER_TYPES = [
    { id: '40_hc', label: "40' High Cube (HC) — 68 m³" },
    { id: '40_dry', label: "40' Dry Standard — 58 m³" },
    { id: '20_dry', label: "20' Dry Standard — 28 m³" },
    { id: '45_hc', label: "45' High Cube — 78 m³" },
    { id: 'lcl', label: "LCL (Carga Fracionada)" },
    { id: 'reefer', label: "Refrigerado (Reefer)" },
];

const INCOTERMS = [
    { id: 'FOB', label: 'FOB (Free on Board)' },
    { id: 'CIF', label: 'CIF (Cost, Insurance and Freight)' },
    { id: 'EXW', label: 'EXW (Ex Works)' },
    { id: 'FCA', label: 'FCA (Free Carrier)' },
];

export function EditOperationDialog({ open, onOpenChange, operation, onSuccess, onDeleted }: EditOperationDialogProps) {
    const [loading, setLoading] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);

    // Form state
    const [name, setName] = useState('');
    const [invoiceNumber, setInvoiceNumber] = useState('');
    const [containerType, setContainerType] = useState('40_hc');
    const [incoterm, setIncoterm] = useState('FOB');
    const [exchangeRate, setExchangeRate] = useState('5.60');
    const [dispatchPort, setDispatchPort] = useState('');
    const [dispatchDestination, setDispatchDestination] = useState('');
    const [dispatchCompany, setDispatchCompany] = useState('');
    const [description, setDescription] = useState('');

    useEffect(() => {
        if (operation && open) {
            setName(operation.name || '');
            setInvoiceNumber(operation.invoice_number || '');
            setContainerType(operation.container_type || '40_hc');
            setIncoterm(operation.incoterms || 'FOB');
            setExchangeRate((operation.exchange_rate || 5.60).toString());
            setDispatchPort(operation.dispatch_port || '');
            setDispatchDestination(operation.dispatch_destination || '');
            setDispatchCompany(operation.dispatch_company || '');
            setDescription(operation.description || '');
        }
    }, [operation, open]);

    const handleUpdate = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (!operation) return;

        if (!name.trim()) {
            toast.error('O nome da operação é obrigatório');
            return;
        }

        setLoading(true);
        try {
            const parsedFx = parseFloat(exchangeRate.replace(',', '.')) || 5.60;

            await updateOperation(operation.id, {
                name: name.trim(),
                invoice_number: invoiceNumber.trim() || undefined,
                container_type: containerType,
                incoterms: incoterm,
                exchange_rate: parsedFx,
                dispatch_port: dispatchPort.trim() || null,
                dispatch_destination: dispatchDestination.trim() || null,
                dispatch_company: dispatchCompany.trim() || null,
                description: description.trim(),
            });

            toast.success('Operação atualizada com sucesso!');
            onSuccess();
            onOpenChange(false);
        } catch (error) {
            console.error('Failed to update operation:', error);
            toast.error('Erro ao atualizar operação');
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async () => {
        if (!operation) return;
        
        setIsDeleting(true);
        try {
            await deleteOperation(operation.id);
            toast.success('Operação excluída com sucesso!');
            onDeleted(operation.id);
            onOpenChange(false);
        } catch (error) {
            console.error('Failed to delete operation:', error);
            toast.error('Erro ao excluir operação');
        } finally {
            setIsDeleting(false);
        }
    };

    if (!operation) return null;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[540px] p-0 rounded-xl border-border bg-card shadow-2xl overflow-hidden text-foreground">
                
                {/* ── Dialog Header (Pareto 2.0 Standard: bg-muted/20 border-b border-border) ── */}
                <div className="px-6 py-4.5 bg-muted/20 border-b border-border">
                    <DialogHeader>
                        <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-lg bg-card border border-border flex items-center justify-center text-foreground shadow-2xs">
                                <Ship className="w-4 h-4" />
                            </div>
                            <div>
                                <DialogTitle className="text-sm font-semibold tracking-tight text-foreground font-display">
                                    Editar Operação de Importação
                                </DialogTitle>
                                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                                    Atualize as premissas logísticas ou exclua a operação #{operation.id.toString().padStart(3, '0')}.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                </div>

                {/* ── Form Body ── */}
                <form onSubmit={handleUpdate} className="px-6 py-5 space-y-4">
                    
                    {/* Row 1: Operation Name & Custom Tag */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                        <div className="sm:col-span-8 space-y-1.5">
                            <Label htmlFor="edit-name" className="text-xs font-medium text-foreground">
                                Nome da Operação <span className="text-rose-500">*</span>
                            </Label>
                            <Input
                                id="edit-name"
                                placeholder="Ex: Operação Air Fryers 2026"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                required
                                className="h-9 text-xs bg-card border-border rounded-lg placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-primary/20 shadow-2xs font-medium"
                            />
                        </div>
                        <div className="sm:col-span-4 space-y-1.5">
                            <Label htmlFor="edit-tag" className="text-xs font-medium text-foreground">
                                Tag / Código <span className="text-[10px] text-muted-foreground font-normal">(Opcional)</span>
                            </Label>
                            <Input
                                id="edit-tag"
                                placeholder="Ex: #026"
                                value={invoiceNumber}
                                onChange={(e) => setInvoiceNumber(e.target.value)}
                                className="h-9 text-xs font-mono bg-card border-border rounded-lg placeholder:text-muted-foreground/60 shadow-2xs font-bold"
                            />
                        </div>
                    </div>

                    {/* Row 2: Container Type & Exchange Rate (2 Columns) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div className="space-y-1.5">
                            <Label className="text-xs font-medium text-foreground">
                                Tipo de Contêiner <span className="text-rose-500">*</span>
                            </Label>
                            <Select value={containerType} onValueChange={setContainerType}>
                                <SelectTrigger className="h-9 text-xs bg-card border-border rounded-lg shadow-2xs">
                                    <SelectValue placeholder="Selecione o tipo" />
                                </SelectTrigger>
                                <SelectContent className="bg-popover border border-border shadow-md">
                                    {CONTAINER_TYPES.map((type) => (
                                        <SelectItem key={type.id} value={type.id} className="text-xs">
                                            {type.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-xs font-medium text-foreground">
                                Câmbio USD Estimado (R$)
                            </Label>
                            <div className="relative">
                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground">
                                    R$
                                </span>
                                <Input
                                    type="text"
                                    value={exchangeRate}
                                    onChange={(e) => setExchangeRate(e.target.value)}
                                    placeholder="5.60"
                                    className="h-9 pl-9 text-xs font-mono bg-card border-border rounded-lg placeholder:text-muted-foreground shadow-2xs font-medium"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Row 3: Origin Port & Destination (2 Columns) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div className="space-y-1.5">
                            <Label htmlFor="edit-port" className="text-xs font-medium text-foreground">
                                Porto de Origem <span className="text-[10px] text-muted-foreground font-normal">(Opcional)</span>
                            </Label>
                            <Input
                                id="edit-port"
                                placeholder="Ningbo (CN)"
                                value={dispatchPort}
                                onChange={(e) => setDispatchPort(e.target.value)}
                                className="h-9 text-xs bg-card border-border rounded-lg placeholder:text-muted-foreground/60 shadow-2xs font-medium"
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="edit-dest" className="text-xs font-medium text-foreground">
                                Destino / CD <span className="text-[10px] text-muted-foreground font-normal">(Opcional)</span>
                            </Label>
                            <Input
                                id="edit-dest"
                                placeholder="Ex: CD Itajaí (SC)"
                                value={dispatchDestination}
                                onChange={(e) => setDispatchDestination(e.target.value)}
                                className="h-9 text-xs bg-card border-border rounded-lg placeholder:text-muted-foreground/60 shadow-2xs font-medium"
                            />
                        </div>
                    </div>

                    {/* Row 4: Logistics Operator & Incoterm (2 Columns) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div className="space-y-1.5">
                            <Label htmlFor="edit-operator" className="text-xs font-medium text-foreground">
                                Operador Logístico / Despachante <span className="text-[10px] text-muted-foreground font-normal">(Opcional)</span>
                            </Label>
                            <Input
                                id="edit-operator"
                                placeholder="Ex: Allog, GNH, DHL"
                                value={dispatchCompany}
                                onChange={(e) => setDispatchCompany(e.target.value)}
                                className="h-9 text-xs bg-card border-border rounded-lg placeholder:text-muted-foreground/60 shadow-2xs font-medium"
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-xs font-medium text-foreground">
                                Incoterm
                            </Label>
                            <Select value={incoterm} onValueChange={setIncoterm}>
                                <SelectTrigger className="h-9 text-xs bg-card border-border rounded-lg shadow-2xs">
                                    <SelectValue placeholder="Selecione o incoterm" />
                                </SelectTrigger>
                                <SelectContent className="bg-popover border border-border shadow-md">
                                    {INCOTERMS.map((inc) => (
                                        <SelectItem key={inc.id} value={inc.id} className="text-xs">
                                            {inc.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    {/* Row 5: Notes / Description */}
                    <div className="space-y-1.5">
                        <Label htmlFor="edit-desc" className="text-xs font-medium text-foreground">
                            Observações / Notas da Carga
                        </Label>
                        <Textarea
                            id="edit-desc"
                            placeholder="Notas adicionais sobre a operação..."
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            rows={2}
                            className="text-xs bg-card border-border rounded-lg placeholder:text-muted-foreground resize-none shadow-2xs font-medium"
                        />
                    </div>

                    {/* ── Dialog Footer with Delete & Save ── */}
                    <div className="pt-2 border-t border-border flex items-center justify-between">
                        <AlertDialog>
                            <AlertDialogTrigger asChild>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    disabled={isDeleting}
                                    className="h-8 px-2.5 text-xs font-medium text-rose-600 hover:text-rose-700 hover:bg-rose-500/10 rounded-lg cursor-pointer flex items-center gap-1.5"
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Excluir</span>
                                </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent className="sm:max-w-[420px] rounded-xl border border-border bg-card text-foreground shadow-2xl p-5">
                                <AlertDialogHeader className="text-left space-y-2">
                                    <AlertDialogTitle className="text-sm font-semibold font-display">
                                        Excluir Operação de Importação
                                    </AlertDialogTitle>
                                    <AlertDialogDescription className="text-xs text-muted-foreground leading-relaxed">
                                        Tem certeza que deseja excluir permanentemente a operação <strong>{operation.name}</strong>? Todos os contêineres e custos vinculados serão removidos.
                                    </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter className="pt-3 border-t border-border flex items-center justify-end gap-2">
                                    <AlertDialogCancel className="h-8 text-xs font-medium">Cancelar</AlertDialogCancel>
                                    <AlertDialogAction
                                        onClick={handleDelete}
                                        className="h-8 px-3 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-lg cursor-pointer"
                                    >
                                        {isDeleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Confirmar Exclusão'}
                                    </AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>

                        <div className="flex items-center gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => onOpenChange(false)}
                                disabled={loading || isDeleting}
                                className="h-8 px-3 text-xs font-medium bg-card border-border hover:bg-muted text-foreground rounded-lg cursor-pointer"
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                size="sm"
                                disabled={loading || isDeleting}
                                className="h-8 px-4 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 rounded-lg shadow-2xs flex items-center gap-1.5 cursor-pointer transition-colors"
                            >
                                {loading ? (
                                    <>
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        <span>Salvando...</span>
                                    </>
                                ) : (
                                    <>
                                        <Check className="w-3.5 h-3.5" />
                                        <span>Salvar Alterações</span>
                                    </>
                                )}
                            </Button>
                        </div>
                    </div>

                </form>

            </DialogContent>
        </Dialog>
    );
}
