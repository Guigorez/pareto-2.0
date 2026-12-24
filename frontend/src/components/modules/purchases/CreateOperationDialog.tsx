"use client"

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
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
import { createOperation } from '@/api/purchase';
import { toast } from 'sonner';
import { Loader2, Plus, Ship, MapPin, DollarSign, Box } from 'lucide-react';
import { cn } from "@/lib/utils";

interface CreateOperationDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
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

export function CreateOperationDialog({ open, onOpenChange }: CreateOperationDialogProps) {
    const router = useRouter();
    const [loading, setLoading] = useState(false);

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

    const handleCreate = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();

        if (!name.trim()) {
            toast.error('Informe o nome da operação');
            return;
        }

        setLoading(true);
        try {
            const parsedFx = parseFloat(exchangeRate.replace(',', '.')) || 5.60;

            const newOp = await createOperation({
                name: name.trim(),
                invoice_number: invoiceNumber.trim() || undefined,
                container_type: containerType,
                incoterms: incoterm,
                exchange_rate: parsedFx,
                dispatch_port: dispatchPort.trim() || undefined,
                dispatch_destination: dispatchDestination.trim() || undefined,
                dispatch_company: dispatchCompany.trim() || undefined,
                description: description.trim(),
                status: 'planning',
                calculation_mode: 'premissas'
            });

            toast.success('Operação de importação criada com sucesso!');
            onOpenChange(false);

            // Redirect to the planning cockpit
            router.push(`/compras/planejamento?operationId=${newOp.id}`);

            // Reset form
            setName('');
            setInvoiceNumber('');
            setContainerType('40_hc');
            setIncoterm('FOB');
            setExchangeRate('5.60');
            setDispatchPort('');
            setDispatchDestination('');
            setDispatchCompany('');
            setDescription('');
        } catch (error) {
            console.error('Failed to create operation:', error);
            toast.error('Erro ao criar operação de importação');
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-xl p-0 rounded-xl border-border bg-card shadow-2xl overflow-hidden text-foreground duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] data-[state=open]:slide-in-from-bottom-2 data-[state=closed]:slide-out-to-bottom-1 motion-reduce:duration-0">
                
                {/* ── Dialog Header (Pareto 2.0 Standard: bg-muted/20 border-b border-border) ── */}
                <div className="group px-4 py-3.5 sm:px-6 sm:py-4 bg-muted/20 border-b border-border">
                    <DialogHeader>
                        <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-lg bg-card border border-border flex items-center justify-center text-foreground transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:scale-[1.03] motion-reduce:transform-none">
                                <Ship className="w-4 h-4" />
                            </div>
                            <div>
                                <DialogTitle className="text-sm font-semibold tracking-tight text-foreground font-display">
                                    Nova Operação de Importação
                                </DialogTitle>
                                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                                    Cadastre a operação para iniciar o planejamento e rastreamento de contêineres.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                </div>

                {/* ── Form Body ── */}
                <form onSubmit={handleCreate} className="px-4 py-4 sm:px-6 sm:py-5 space-y-4">
                    
                    {/* Row 1: Operation Name & Custom Tag */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 motion-safe:animate-enter-smooth motion-reduce:animate-none" style={{ animationDelay: "40ms" }}>
                        <div className="sm:col-span-8 space-y-1.5">
                            <Label htmlFor="op-name" className="text-xs font-medium text-foreground">
                                Nome da Operação <span className="text-rose-500">*</span>
                            </Label>
                            <Input
                                id="op-name"
                                placeholder="Ex: Operação Air Fryers 2026"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                required
                                autoFocus
                                className="h-9 text-xs bg-card border-border rounded-lg transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-primary/20 font-medium"
                            />
                        </div>
                        <div className="sm:col-span-4 space-y-1.5">
                            <Label htmlFor="op-tag" className="text-xs font-medium text-foreground">
                                Tag / Código <span className="text-[10px] text-muted-foreground font-normal">(Opcional)</span>
                            </Label>
                            <Input
                                id="op-tag"
                                placeholder="Ex: #026"
                                value={invoiceNumber}
                                onChange={(e) => setInvoiceNumber(e.target.value)}
                                className="h-9 text-xs font-mono bg-card border-border rounded-lg transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none placeholder:text-muted-foreground/60 font-bold"
                            />
                        </div>
                    </div>

                    {/* Row 2: Container Type & Incoterm (2 Columns) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 motion-safe:animate-enter-smooth motion-reduce:animate-none" style={{ animationDelay: "85ms" }}>
                        <div className="space-y-1.5">
                            <Label className="text-xs font-medium text-foreground">
                                Tipo de Contêiner <span className="text-rose-500">*</span>
                            </Label>
                            <Select value={containerType} onValueChange={setContainerType}>
                                <SelectTrigger className="h-9 text-xs bg-card border-border rounded-lg transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none">
                                    <SelectValue placeholder="Selecione o tipo" />
                                </SelectTrigger>
                                <SelectContent className="bg-popover border border-border">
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
                                    className="h-9 pl-9 text-xs font-mono bg-card border-border rounded-lg transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none placeholder:text-muted-foreground font-medium"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Row 3: Origin Port & Destination (2 Columns) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 motion-safe:animate-enter-smooth motion-reduce:animate-none" style={{ animationDelay: "130ms" }}>
                        <div className="space-y-1.5">
                            <Label htmlFor="op-port" className="text-xs font-medium text-foreground">
                                Porto de Origem <span className="text-[10px] text-muted-foreground font-normal">(Opcional)</span>
                            </Label>
                            <Input
                                id="op-port"
                                placeholder="Ningbo (CN)"
                                value={dispatchPort}
                                onChange={(e) => setDispatchPort(e.target.value)}
                                className="h-9 text-xs bg-card border-border rounded-lg transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none placeholder:text-muted-foreground/60 font-medium"
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="op-dest" className="text-xs font-medium text-foreground">
                                Destino / CD <span className="text-[10px] text-muted-foreground font-normal">(Opcional)</span>
                            </Label>
                            <Input
                                id="op-dest"
                                placeholder="Ex: CD Itajaí (SC)"
                                value={dispatchDestination}
                                onChange={(e) => setDispatchDestination(e.target.value)}
                                className="h-9 text-xs bg-card border-border rounded-lg transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none placeholder:text-muted-foreground/60 font-medium"
                            />
                        </div>
                    </div>

                    {/* Row 4: Logistics Operator & Incoterm (2 Columns) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 motion-safe:animate-enter-smooth motion-reduce:animate-none" style={{ animationDelay: "175ms" }}>
                        <div className="space-y-1.5">
                            <Label htmlFor="op-operator" className="text-xs font-medium text-foreground">
                                Operador Logístico / Despachante <span className="text-[10px] text-muted-foreground font-normal">(Opcional)</span>
                            </Label>
                            <Input
                                id="op-operator"
                                placeholder="Ex: Allog, GNH, DHL"
                                value={dispatchCompany}
                                onChange={(e) => setDispatchCompany(e.target.value)}
                                className="h-9 text-xs bg-card border-border rounded-lg transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none placeholder:text-muted-foreground/60 font-medium"
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-xs font-medium text-foreground">
                                Incoterm
                            </Label>
                            <Select value={incoterm} onValueChange={setIncoterm}>
                                <SelectTrigger className="h-9 text-xs bg-card border-border rounded-lg transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none">
                                    <SelectValue placeholder="Selecione o incoterm" />
                                </SelectTrigger>
                                <SelectContent className="bg-popover border border-border">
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
                    <div className="space-y-1.5 motion-safe:animate-enter-smooth motion-reduce:animate-none" style={{ animationDelay: "220ms" }}>
                        <Label htmlFor="op-desc" className="text-xs font-medium text-foreground">
                            Observações / Notas da Carga
                        </Label>
                        <Textarea
                            id="op-desc"
                            placeholder="Notas adicionais sobre fábricas, prazos ou especificações..."
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            rows={2}
                            className="text-xs bg-card border-border rounded-lg transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none placeholder:text-muted-foreground resize-none font-medium"
                        />
                    </div>

                    {/* ── Dialog Footer ── */}
                    <div className="pt-2 border-t border-border flex items-center justify-end gap-2.5 motion-safe:animate-enter-smooth motion-reduce:animate-none" style={{ animationDelay: "265ms" }}>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => onOpenChange(false)}
                            disabled={loading}
                            className="h-8 max-sm:h-10 max-sm:flex-1 px-3 text-xs font-medium bg-card border-border hover:bg-muted text-foreground rounded-lg cursor-pointer transition-[transform,background-color,color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.97] motion-reduce:transform-none motion-reduce:transition-none"
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="submit"
                            size="sm"
                            disabled={loading}
                            className="h-8 max-sm:h-10 max-sm:flex-1 px-4 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 rounded-lg flex items-center gap-1.5 cursor-pointer transition-[transform,background-color,color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.97] motion-reduce:transform-none motion-reduce:transition-none"
                        >
                            {loading ? (
                                <>
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    <span>Criando...</span>
                                </>
                            ) : (
                                <>
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Criar Operação</span>
                                </>
                            )}
                        </Button>
                    </div>

                </form>

            </DialogContent>
        </Dialog>
    );
}
