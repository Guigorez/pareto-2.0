'use client';

import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { ImportOperation, updateOperation } from '@/api/purchase';
import { toast } from 'sonner';
import { Loader2, Ship, MapPin, Building2, User, Anchor, Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface EditDispatchDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    operation: ImportOperation | null;
    onSave: (updatedOperation: ImportOperation) => void;
}

const CONTAINER_TYPES = [
    { id: '40_hc', label: "40' High Cube (HC) — 64 m³" },
    { id: '20_dry', label: "20' Dry Standard — 28 m³" },
    { id: '40_dry', label: "40' Dry Standard — 58 m³" },
    { id: '45_hc', label: "45' High Cube — 74 m³" },
    { id: 'lcl', label: "LCL (Carga Fracionada)" },
];

interface LabeledInputProps extends React.ComponentProps<typeof Input> {
    label?: string;
    icon?: React.ComponentType<{ className?: string }>;
}

const LabeledInput = ({ label, icon: Icon, className, ...props }: LabeledInputProps) => (
    <div className="space-y-1 w-full">
        {label && (
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                {Icon && <Icon className="w-3 h-3 text-muted-foreground/70" />}
                <Label className="text-[11px] font-medium text-muted-foreground">{label}</Label>
            </div>
        )}
        <Input 
            className={cn(
                "h-8 text-xs bg-background border-border rounded-md font-medium focus-visible:ring-1 focus-visible:ring-primary transition-[border-color,box-shadow,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none", 
                className
            )} 
            {...props} 
        />
    </div>
);

export function EditDispatchDialog({
    open,
    onOpenChange,
    operation,
    onSave
}: EditDispatchDialogProps) {
    const [name, setName] = useState('');
    const [company, setCompany] = useState('');
    const [assessor, setAssessor] = useState('');
    const [port, setPort] = useState('');
    const [destination, setDestination] = useState('');
    const [containerType, setContainerType] = useState('40_hc');
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (open && operation) {
            setName(operation.name || '');
            setCompany(operation.dispatch_company || '');
            setAssessor(operation.dispatch_assessor || '');
            setPort(operation.dispatch_port || '');
            setDestination(operation.dispatch_destination || '');
            setContainerType(operation.container_type || '40_hc');
        }
    }, [open, operation]);

    const handleSave = async () => {
        if (!operation) return;
        if (!name.trim()) {
            toast.error('O nome da operação é obrigatório');
            return;
        }

        setIsSaving(true);
        try {
            const updated = await updateOperation(operation.id, {
                name: name.trim(),
                dispatch_company: company.trim() || null,
                dispatch_assessor: assessor.trim() || null,
                dispatch_port: port.trim() || null,
                dispatch_destination: destination.trim() || null,
                container_type: containerType,
            });
            toast.success('Informações da operação e logística atualizadas com sucesso!');
            onSave(updated);
            onOpenChange(false);
        } catch (error) {
            console.error('Error updating dispatch details:', error);
            toast.error('Erro ao salvar as informações.');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-lg bg-card text-foreground border border-border rounded-xl shadow-2xl p-0 overflow-hidden duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] data-[state=open]:slide-in-from-bottom-2 data-[state=closed]:slide-out-to-bottom-1 motion-reduce:duration-0">
                
                {/* Header */}
                <div className="group px-4 pt-4 pb-3.5 sm:px-6 sm:pt-5 sm:pb-4 border-b border-border/60 bg-card flex items-center justify-between">
                    <div className="flex items-center gap-3 pr-8">
                        <div className="w-9 h-9 rounded-lg bg-muted/50 border border-border flex items-center justify-center shrink-0 text-foreground transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:scale-105 motion-reduce:transform-none">
                            <Ship className="w-4 h-4 text-foreground" />
                        </div>
                        <div>
                            <DialogTitle className="text-base font-semibold tracking-tight text-foreground font-display">
                                Editar Operação & Logística
                            </DialogTitle>
                            <p className="text-xs text-muted-foreground mt-0.5">
                                Atualize o título, operador logístico e rotas de entrega
                            </p>
                        </div>
                    </div>
                </div>

                {/* Form Body */}
                <div className="p-4 sm:p-6 space-y-4 text-xs">
                    
                    {/* Section 1: Identificação */}
                    <div className="space-y-3 motion-safe:animate-enter-smooth motion-reduce:animate-none" style={{ animationDelay: "40ms" }}>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                            Identificação da Operação
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="sm:col-span-2">
                                <LabeledInput
                                    label="Nome da Operação / Contêiner"
                                    icon={Ship}
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="Ex: Container #2 — Linha Beleza"
                                />
                            </div>

                            <div className="sm:col-span-2 space-y-1">
                                <Label className="text-[11px] font-medium text-muted-foreground">Tipo de Contêiner</Label>
                                <Select value={containerType} onValueChange={setContainerType}>
                                    <SelectTrigger className="h-8 text-xs bg-background border-border rounded-md font-medium transition-[border-color,box-shadow,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none">
                                        <SelectValue placeholder="Selecione o tipo..." />
                                    </SelectTrigger>
                                    <SelectContent className="text-xs">
                                        {CONTAINER_TYPES.map((t) => (
                                            <SelectItem key={t.id} value={t.id} className="text-xs">
                                                {t.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                    </div>

                    <div className="border-t border-border pt-4 space-y-3 motion-safe:animate-enter-smooth motion-reduce:animate-none" style={{ animationDelay: "95ms" }}>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                            Operador Logístico & Despacho
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <LabeledInput
                                label="Operador Logístico / Despachante"
                                icon={Building2}
                                value={company}
                                onChange={(e) => setCompany(e.target.value)}
                                placeholder="Ex: Lisa Logistics, GNH, Allog"
                            />

                            <LabeledInput
                                label="Assessor / Responsável"
                                icon={User}
                                value={assessor}
                                onChange={(e) => setAssessor(e.target.value)}
                                placeholder="Ex: Ricardo, Mariana"
                            />
                        </div>
                    </div>

                    <div className="border-t border-border pt-4 space-y-3 motion-safe:animate-enter-smooth motion-reduce:animate-none" style={{ animationDelay: "150ms" }}>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                            Rota de Entrada & Destino Final
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <LabeledInput
                                label="Porto de Entrada / Desembaraço"
                                icon={Anchor}
                                value={port}
                                onChange={(e) => setPort(e.target.value)}
                                placeholder="Ex: Porto de Navegantes (SC), Santos (SP)"
                            />

                            <LabeledInput
                                label="Destino Final / Centro de Dist."
                                icon={MapPin}
                                value={destination}
                                onChange={(e) => setDestination(e.target.value)}
                                placeholder="Ex: CD Itajaí, CD Matriz"
                            />
                        </div>
                    </div>

                </div>

                {/* Footer */}
                <div className="px-4 py-3 sm:px-6 sm:py-3.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] border-t border-border/60 bg-card flex items-center justify-end gap-2 motion-safe:animate-enter-smooth motion-reduce:animate-none" style={{ animationDelay: "205ms" }}>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onOpenChange(false)}
                        disabled={isSaving}
                        className="max-sm:h-10 max-sm:flex-1 font-medium bg-card border-border hover:bg-muted text-foreground cursor-pointer transition-[transform,background-color,color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.97] motion-reduce:transform-none motion-reduce:transition-none"
                    >
                        Cancelar
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        onClick={handleSave}
                        disabled={isSaving}
                        className="group max-sm:h-10 max-sm:flex-1 px-4 font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 rounded-lg gap-1.5 cursor-pointer transition-[transform,background-color,color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.97] motion-reduce:transform-none motion-reduce:transition-none"
                    >
                        {isSaving ? (
                            <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Salvando...</span>
                            </>
                        ) : (
                            <>
                                <Check className="w-3.5 h-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:scale-110 motion-reduce:transform-none" />
                                <span>Salvar Informações</span>
                            </>
                        )}
                    </Button>
                </div>

            </DialogContent>
        </Dialog>
    );
}
