'use client';

import React, { useState } from 'react';
import { ImportOperation, PurchaseOrder, updateOperation } from '@/api/purchase';
import { cn } from '@/lib/utils';
import { Check, CalendarIcon, Loader2 } from 'lucide-react';
import { ProductOverviewList } from './ProductOverviewList';
import { ImportGanttChart } from './ImportGanttChart';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { toast } from 'sonner';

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
            <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col gap-2">
                <div className="flex items-center justify-between">
                    <h3 className="font-mono text-[10px] font-bold uppercase tracking-widest text-slate-500">
                        TIMELINE DA IMPORTAÇÃO
                    </h3>
                    <span className="text-[10px] text-slate-600 font-bold font-mono tracking-wide px-3 py-1 bg-slate-100 rounded-full border border-slate-200 uppercase">
                        Etapa {activeIndex + 1} de {TIMELINE_STEPS.length}
                    </span>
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
                                                'w-8 h-8 rounded-full flex items-center justify-center transition-all duration-300 group-hover:scale-110 shadow-sm',
                                                isCompleted && 'bg-emerald-50 border border-emerald-200 text-emerald-600',
                                                isCurrent && 'bg-slate-900 text-white shadow-md',
                                                isFuture && 'bg-white border border-slate-200 text-slate-300 group-hover:border-slate-400 group-hover:text-slate-600'
                                            )}
                                        >
                                            {isCompleted ? <Check className="w-4 h-4" /> : <span className="text-[12px] font-bold font-mono">{idx + 1}</span>}
                                        </div>
                                        <div className="flex flex-col items-center">
                                            <span
                                                className={cn(
                                                    'text-[9px] font-bold uppercase tracking-wider text-center',
                                                    isCompleted && 'text-emerald-600',
                                                    isCurrent && 'text-slate-900',
                                                    isFuture && 'text-slate-400 group-hover:text-slate-600 transition-colors'
                                                )}
                                            >
                                                <span className="hidden sm:inline">{step.label}</span>
                                                <span className="sm:hidden">{step.short}</span>
                                            </span>
                                            {phaseDate && (
                                                <span className="text-[9px] text-slate-500 font-medium mt-0.5 whitespace-nowrap hidden sm:inline-block">
                                                    {new Date(phaseDate).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </PopoverTrigger>
                                <PopoverContent className="w-64 p-4" align="center">
                                    <div className="space-y-4">
                                        <div className="flex items-center gap-2 border-b border-slate-100 pb-3 mb-3">
                                            <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600">
                                                <CalendarIcon className="w-4 h-4" />
                                            </div>
                                            <div>
                                                <h4 className="text-sm font-semibold text-slate-800">
                                                    Data: {step.label}
                                                </h4>
                                                <p className="text-xs text-slate-500">Defina a data desta etapa</p>
                                            </div>
                                        </div>

                                        <div className="space-y-4">
                                            <div className="space-y-2">
                                                <label className="text-xs font-semibold text-slate-600 block">Data da Etapa</label>
                                                <input
                                                    type="date"
                                                    value={tempDate}
                                                    onChange={(e) => setTempDate(e.target.value)}
                                                    className="w-full text-sm border-slate-200 border rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-shadow"
                                                />
                                            </div>
                                            
                                            {step.id === 'fabricacao' && (
                                                <div className="space-y-2">
                                                    <label className="text-xs font-semibold text-slate-600 block">Invoice Number</label>
                                                    <input
                                                        type="text"
                                                        value={tempInvoice}
                                                        placeholder="Ex: INV-2024-001"
                                                        onChange={(e) => setTempInvoice(e.target.value)}
                                                        className="w-full text-sm border-slate-200 border rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-shadow"
                                                    />
                                                </div>
                                            )}
                                            
                                            {step.id === 'negociacao' && (
                                                <div className="space-y-2">
                                                    <label className="text-xs font-semibold text-slate-600 block">Incoterms® 2020</label>
                                                    <select
                                                        value={tempIncoterms}
                                                        onChange={(e) => setTempIncoterms(e.target.value)}
                                                        className="w-full text-sm border-slate-200 border rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-shadow bg-white"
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
                                                    </select>
                                                </div>
                                            )}
                                        </div>

                                        <div className="flex justify-end gap-2 pt-2">
                                            <button
                                                onClick={() => setEditingDateStep(null)}
                                                className="px-3 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-700 transition-colors"
                                                disabled={isSavingDate}
                                            >
                                                Cancelar
                                            </button>
                                            <button
                                                onClick={() => handleDateSubmit(step.id)}
                                                disabled={isSavingDate}
                                                className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-md shadow-sm transition-all disabled:opacity-50 flex items-center gap-1.5"
                                            >
                                                {isSavingDate ? (
                                                    <>
                                                        <Loader2 className="w-3 h-3 animate-spin" />
                                                        Salvando...
                                                    </>
                                                ) : (
                                                    'Salvar'
                                                )}
                                            </button>
                                        </div>
                                    </div>
                                </PopoverContent>
                            </Popover>
                        );
                    })}
                </div>
            </section>

            {/* Right: Gantt Chart (Calendar) */}
            <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col gap-2">
                <div className="flex items-center justify-between">
                    <h3 className="font-mono text-[10px] font-bold uppercase tracking-widest text-slate-500">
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
                    <div className="text-center text-slate-400 py-8">
                        Nenhum contêiner para exibir no calendário.
                    </div>
                )}
            </section>
        </div>
    );
}
