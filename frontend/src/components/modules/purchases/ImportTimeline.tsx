'use client';
import { NativeSelect } from "@/components/ui/native-select"

import { Input } from "@/components/ui/input"
import { BareButton } from "@/components/ui/button"
import React, { useState } from 'react';
import { ImportOperation, PurchaseOrder, updateOperation } from '@/api/purchase';
import { cn } from '@/lib/utils';
import { Check, CalendarIcon, Loader2 } from 'lucide-react';
import { ProductOverviewList } from './ProductOverviewList';
import { ImportGanttChart } from './ImportGanttChart';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';

const TIMELINE_STEPS = [
    { id: 'planning', label: 'Planejamento', short: 'Plan' },
    { id: 'negociacao', label: 'Negociação', short: 'Neg' },
    { id: 'fabricacao', label: 'Fabricação', short: 'Fab' },
    { id: 'estufagem', label: 'Estufagem', short: 'Est' },
    { id: 'embarcado', label: 'Embarque', short: 'Emb' },
    { id: 'transporte', label: 'Trânsito', short: 'Trn' },
    { id: 'aduana', label: 'Aduana', short: 'Adu' },
    { id: 'entregue', label: 'Entregue', short: 'Ent' },
];

interface Props {
    operation: ImportOperation;
    virtualContainers?: PurchaseOrder[];
    onDataChanged?: (silent?: boolean) => void;
}

export function ImportTimeline({ operation, virtualContainers, onDataChanged }: Props) {
    const currentStatus = operation.status || 'planning';
    const containers = virtualContainers || operation.containers || [];

    // Determine progress based on status OR the furthest step with a date
    const statusIndex = TIMELINE_STEPS.findIndex((s) => s.id === currentStatus);
    const lastDateIndex = [...TIMELINE_STEPS].reverse().findIndex(s => !!operation[`date_${s.id}` as keyof ImportOperation]);
    const furthestDateIndex = lastDateIndex >= 0 ? (TIMELINE_STEPS.length - 1 - lastDateIndex) : 0;
    
    const activeIndex = Math.max(statusIndex >= 0 ? statusIndex : 0, furthestDateIndex);

    const [editingDateStep, setEditingDateStep] = useState<string | null>(null);
    const [tempDate, setTempDate] = useState<string>('');
    const [tempInvoice, setTempInvoice] = useState<string>('');
    const [tempIncoterms, setTempIncoterms] = useState<string>('FOB');
    const [isSavingDate, setIsSavingDate] = useState(false);

    const handleDateSubmit = async (stepId: string) => {
        if (!operation.id) return;
        setIsSavingDate(true);
        try {
            const stepIndex = TIMELINE_STEPS.findIndex(s => s.id === stepId);
            const dateField = `date_${stepId}`;
            
            const payload: any = {
                [dateField]: tempDate ? new Date(tempDate).toISOString() : null,
            };

            if (stepId === 'fabricacao') {
                payload.invoice_number = tempInvoice;
            }
            if (stepId === 'negociacao') {
                payload.incoterms = tempIncoterms;
            }

            // Auto-advance status if this step is ahead of current status
            if (stepIndex > statusIndex) {
                payload.status = stepId;
            }

            await updateOperation(operation.id, payload);
            toast.success('Progresso atualizado');
            setEditingDateStep(null);
            onDataChanged?.(true);
        } catch (error) {
            console.error('Erro ao atualizar data', error);
            toast.error('Erro ao salvar a data');
        } finally {
            setIsSavingDate(false);
        }
    };

    return (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 mt-2">
            {/* Left: Timeline Stepper */}
            <section className="card-surface-elevated bg-card rounded-xl border border-border p-5 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                    <h3 className="font-mono text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                        TIMELINE DA IMPORTAÇÃO
                    </h3>
                    <Badge variant="secondary" size="sm" className="font-mono uppercase">
                        Etapa {activeIndex + 1} de {TIMELINE_STEPS.length}
                    </Badge>
                </div>

                <div className="flex items-center justify-between w-full px-2 pb-2">
                    {TIMELINE_STEPS.map((step, idx) => {
                        const isCompleted = idx < activeIndex;
                        const isCurrent = idx === activeIndex;
                        const isFuture = idx > activeIndex;

                        const dateField = `date_${step.id}` as keyof ImportOperation;
                        const phaseDate = operation[dateField] as string | undefined;

                        return (
                            <Popover
                                key={step.id}
                                open={editingDateStep === step.id}
                                onOpenChange={(open) => {
                                    if (open) {
                                        const dt = phaseDate ? new Date(phaseDate) : new Date();
                                        setTempDate(dt.toISOString().split('T')[0]);
                                        if (step.id === 'fabricacao') setTempInvoice(operation.invoice_number || '');
                                        if (step.id === 'negociacao') setTempIncoterms(operation.incoterms || 'FOB');
                                        setEditingDateStep(step.id);
                                    } else {
                                        setEditingDateStep(null);
                                    }
                                }}
                            >
                                <PopoverTrigger asChild>
                                    <div className="flex flex-col items-center gap-3 w-16 group cursor-pointer relative z-10">
                                        <div
                                            className={cn(
                                                'w-8 h-8 rounded-full flex items-center justify-center transition-all duration-300 group-hover:scale-110',
                                                isCompleted && 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-600 dark:text-emerald-400',
                                                isCurrent && 'bg-primary text-primary-foreground',
                                                isFuture && 'bg-background border border-border text-muted-foreground/50 group-hover:border-zinc-400 dark:group-hover:border-zinc-600 group-hover:text-foreground'
                                            )}
                                        >
                                            {isCompleted ? <Check className="w-4 h-4" /> : <span className="text-xs font-bold font-mono">{idx + 1}</span>}
                                        </div>
                                        <div className="flex flex-col items-center">
                                            <span
                                                className={cn(
                                                    'text-[10px] font-semibold uppercase tracking-wider text-center',
                                                    isCompleted && 'text-emerald-600 dark:text-emerald-400',
                                                    isCurrent && 'text-foreground',
                                                    isFuture && 'text-muted-foreground group-hover:text-foreground transition-colors'
                                                )}
                                            >
                                                <span className="hidden sm:inline">{step.label}</span>
                                                <span className="sm:hidden">{step.short}</span>
                                            </span>
                                            {phaseDate && (
                                                <span className="text-[10px] text-muted-foreground font-medium mt-0.5 whitespace-nowrap hidden sm:inline-block">
                                                    {new Date(phaseDate).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </PopoverTrigger>
                                <PopoverContent className="w-64 p-4" align="center">
                                    <div className="space-y-4">
                                        <div className="flex items-center gap-2 border-b border-border pb-3 mb-3">
                                            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/40 flex items-center justify-center text-blue-600 dark:text-blue-400">
                                                <CalendarIcon className="w-4 h-4" />
                                            </div>
                                            <div>
                                                <h4 className="text-sm font-semibold text-foreground">
                                                    Data: {step.label}
                                                </h4>
                                                <p className="text-xs text-muted-foreground">Defina a data desta etapa</p>
                                            </div>
                                        </div>

                                        <div className="space-y-4">
                                            <div className="space-y-2">
                                                <label className="text-xs font-semibold text-foreground/80 block">Data da Etapa</label>
                                                <Input
                                                    type="date"
                                                    value={tempDate}
                                                    onChange={(e) => setTempDate(e.target.value)}
                                                    className="w-full text-sm bg-background text-foreground border-border border rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-ring/20 focus:border-ring transition-shadow"
                                                />
                                            </div>
                                            
                                            {step.id === 'fabricacao' && (
                                                <div className="space-y-2">
                                                    <label className="text-xs font-semibold text-foreground/80 block">Invoice Number</label>
                                                    <Input
                                                        type="text"
                                                        value={tempInvoice}
                                                        placeholder="Ex: INV-2024-001"
                                                        onChange={(e) => setTempInvoice(e.target.value)}
                                                        className="w-full text-sm bg-background text-foreground border-border border rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-ring/20 focus:border-ring transition-shadow"
                                                    />
                                                </div>
                                            )}
                                            
                                            {step.id === 'negociacao' && (
                                                <div className="space-y-2">
                                                    <label className="text-xs font-semibold text-foreground/80 block">Incoterms® 2020</label>
                                                    <NativeSelect
                                                        value={tempIncoterms}
                                                        onChange={(e) => setTempIncoterms(e.target.value)}
                                                        className="w-full text-sm border-border border rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-ring/20 focus:border-ring transition-shadow bg-background text-foreground"
                                                    >
                                                        <option value="EXW">EXW - Ex Works</option>
                                                        <option value="FCA">FCA - Free Carrier</option>
                                                        <option value="FAS">FAS - Free Alongside Ship</option>
                                                        <option value="FOB">FOB - Free on Board</option>
                                                        <option value="CFR">CFR - Cost & Freight</option>
                                                        <option value="CIF">CIF - Cost, Insurance & Freight</option>
                                                        <option value="CPT">CPT - Carriage Paid To</option>
                                                        <option value="CIP">CIP - Carriage & Insurance Paid To</option>
                                                        <option value="DPU">DPU - Delivered at Place Unloaded</option>
                                                        <option value="DAP">DAP - Delivered at Place</option>
                                                        <option value="DDP">DDP - Delivered Duty Paid</option>
                                                    </NativeSelect>
                                                </div>
                                            )}
                                        </div>

                                        <div className="flex justify-end gap-2 pt-2">
                                            <BareButton
                                                onClick={() => setEditingDateStep(null)}
                                                className="px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
                                                disabled={isSavingDate}
                                            >
                                                Cancelar
                                            </BareButton>
                                            <BareButton
                                                onClick={() => handleDateSubmit(step.id)}
                                                disabled={isSavingDate}
                                                className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-md transition-all disabled:opacity-50 flex items-center gap-1.5"
                                            >
                                                {isSavingDate ? (
                                                    <>
                                                        <Loader2 className="w-3 h-3 animate-spin" />
                                                        Salvando...
                                                    </>
                                                ) : (
                                                    'Salvar'
                                                )}
                                            </BareButton>
                                        </div>
                                    </div>
                                </PopoverContent>
                            </Popover>
                        );
                    })}
                </div>
            </section>

            {/* Right: Gantt Chart (Calendar) */}
            <section className="card-surface-elevated bg-card rounded-xl border border-border p-5 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                    <h3 className="font-mono text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                        CALENDÁRIO DE IMPORTAÇÃO
                    </h3>
                </div>
                {containers && containers.length > 0 ? (
                    <ImportGanttChart
                        containers={containers}
                        operation={operation}
                        onDataChanged={onDataChanged}
                    />
                ) : (
                    <div className="text-center text-muted-foreground py-8">
                        Nenhum contêiner para exibir no calendário.
                    </div>
                )}
            </section>
        </div>
    );
}
