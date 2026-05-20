'use client';

import { ImportOperation, PurchaseOrder } from '@/api/purchase';
import { cn } from '@/lib/utils';
import { CalendarIcon, Loader2 } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useState } from 'react';
import { updateOperation } from '@/api/purchase';
import { toast } from 'sonner';

interface Props {
    containers: PurchaseOrder[];
    operation: ImportOperation;
    onDataChanged?: () => void;
}

// Hardcoded fallback durations if a data point is missing
const PHASES = [
    { id: 'planning', label: 'Planej.', fallbackDays: 7, color: 'bg-blue-400' },
    { id: 'negociacao', label: 'Negoc.', fallbackDays: 14, color: 'bg-amber-400' },
    { id: 'fabricacao', label: 'Fabric.', fallbackDays: 30, color: 'bg-orange-400' },
    { id: 'estufagem', label: 'Estuf.', fallbackDays: 7, color: 'bg-cyan-400' },
    { id: 'embarcado', label: 'Embarq.', fallbackDays: 3, color: 'bg-indigo-400' },
    { id: 'transporte', label: 'Trânsit.', fallbackDays: 30, color: 'bg-sky-400' },
    { id: 'aduana', label: 'Aduana', fallbackDays: 14, color: 'bg-rose-400' },
    { id: 'entregue', label: 'Entreg.', fallbackDays: 3, color: 'bg-emerald-400' },
];

const FINANCIAL_MILESTONES = [
    { id: 'primeiro_pagamento', label: '1º Pagamento', color: 'bg-blue-600 border-blue-600' },
    { id: 'segundo_pagamento', label: '2º Pagamento', color: 'bg-amber-600 border-amber-600' },
    { id: 'nacionalizacao', label: 'Nacionalização', color: 'bg-emerald-600 border-emerald-600' },
];

function getPhaseIndex(status: string): number {
    const idx = PHASES.findIndex(p => p.id === status);
    return idx >= 0 ? idx : 0;
}

export function ImportGanttChart({ containers, operation, onDataChanged }: Props) {
    const defaultStartDate = new Date(operation.created_at);

    // First, let's map out the absolute dates for each phase
    const phaseDates: { id: string; date: Date; daysFromStart: number; daysDuration: number }[] = [];

    let currentDate = defaultStartDate;
    let maxDays = 0;

    for (let i = 0; i < PHASES.length; i++) {
        const phase = PHASES[i];
        const fieldName = `date_${phase.id}` as keyof ImportOperation;
        const opDateStr = operation[fieldName] as string | undefined;

        let phaseDate: Date;
        if (opDateStr) {
            phaseDate = new Date(opDateStr);
            currentDate = phaseDate; // Baseline shifts if a later date is defined explicitly
        } else {
            // Implicit fallback date: last phase date + fallbackDays
            phaseDate = new Date(currentDate);
            phaseDate.setDate(phaseDate.getDate() + phase.fallbackDays);
            currentDate = phaseDate;
        }

        const daysFromStart = Math.max(0, Math.floor((phaseDate.getTime() - defaultStartDate.getTime()) / (1000 * 60 * 60 * 24)));
        const prevDaysFromStart = i === 0 ? 0 : phaseDates[i - 1].daysFromStart;
        const daysDuration = Math.max(1, daysFromStart - prevDaysFromStart); // Minimum 1 day width to be visible

        phaseDates.push({
            id: phase.id,
            date: phaseDate,
            daysFromStart,
            daysDuration
        });

        maxDays = Math.max(maxDays, daysFromStart);
    }

    // Now map out the financial milestones as absolute dates relative to the start date
    const financialDates: { id: string; date: Date; percentPos: number }[] = [];
    FINANCIAL_MILESTONES.forEach(fin => {
        const fieldName = `date_${fin.id}` as keyof ImportOperation;
        const opDateStr = operation[fieldName] as string | undefined;
        if (opDateStr) {
            const date = new Date(opDateStr);
            const daysFromStart = Math.max(0, Math.floor((date.getTime() - defaultStartDate.getTime()) / (1000 * 60 * 60 * 24)));
            maxDays = Math.max(maxDays, daysFromStart); // extend timeline if needed
            financialDates.push({ id: fin.id, date, percentPos: 0 }); // percentPos calculated later
        }
    });

    const TOTAL_DAYS = Math.max(maxDays, 30); // Prevent divide by zero, ensure some width

    // Update percentPos for financial dates now that TOTAL_DAYS is final
    financialDates.forEach(f => {
        const days = Math.floor((f.date.getTime() - defaultStartDate.getTime()) / (1000 * 60 * 60 * 24));
        f.percentPos = (days / TOTAL_DAYS) * 100;
    });

    const generateDateHeaders = () => {
        const headers: Array<{ label: string; dayOffset: number }> = [];
        for (let i = 0; i <= TOTAL_DAYS; i += 7) {
            const date = new Date(defaultStartDate);
            date.setDate(date.getDate() + i);
            const isMonthStart = i === 0 || date.getDate() <= 7;
            if (isMonthStart || i % 21 === 0) { // Keep spacing reasonable
                headers.push({
                    label: date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }),
                    dayOffset: i,
                });
            }
        }
        return headers;
    };

    const dateHeaders = generateDateHeaders();

    // Today marker
    const now = new Date();
    const daysSinceStart = Math.floor((now.getTime() - defaultStartDate.getTime()) / (1000 * 60 * 60 * 24));
    const todayPercent = Math.min(Math.max((daysSinceStart / TOTAL_DAYS) * 100, 0), 100);

    const [isBulkEditing, setIsBulkEditing] = useState(false);
    const [bulkDates, setBulkDates] = useState<Record<string, string>>({});
    const [isSaving, setIsSaving] = useState(false);

    const handleOpenEdit = () => {
        const initialMap: Record<string, string> = {};
        PHASES.forEach(p => {
            const field = `date_${p.id}` as keyof ImportOperation;
            const val = operation[field] as string;
            if (val) initialMap[p.id] = new Date(val).toISOString().split('T')[0];
        });
        FINANCIAL_MILESTONES.forEach(p => {
            const field = `date_${p.id}` as keyof ImportOperation;
            const val = operation[field] as string;
            if (val) initialMap[p.id] = new Date(val).toISOString().split('T')[0];
        });
        setBulkDates(initialMap);
        setIsBulkEditing(true);
    };

    const handleSaveBulk = async () => {
        if (!operation.id) return;
        setIsSaving(true);
        try {
            const updatePayload: any = {};
            PHASES.forEach(p => {
                const field = `date_${p.id}`;
                updatePayload[field] = bulkDates[p.id] ? new Date(bulkDates[p.id]).toISOString() : null;
            });
            FINANCIAL_MILESTONES.forEach(p => {
                const field = `date_${p.id}`;
                updatePayload[field] = bulkDates[p.id] ? new Date(bulkDates[p.id]).toISOString() : null;
            });
            await updateOperation(operation.id, updatePayload);
            toast.success('Datas do Calendário salvas com sucesso');
            setIsBulkEditing(false);
            onDataChanged?.(true);
        } catch (error) {
            toast.error('Erro ao salvar datas do calendário');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="relative overflow-x-auto overflow-y-visible">
            {/* Header extension: Bulk edit button */}
            <div className="absolute top-0 right-0 -mt-10 z-20">
                <Popover open={isBulkEditing} onOpenChange={setIsBulkEditing}>
                    <PopoverTrigger asChild>
                        <button
                            onClick={handleOpenEdit}
                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded bg-white transition-colors"
                            title="Editar datas do calendário"
                        >
                            <CalendarIcon className="w-4 h-4" />
                        </button>
                    </PopoverTrigger>
                    <PopoverContent className="w-72 p-4" align="end">
                        <div className="space-y-4">
                            <h4 className="text-sm font-semibold text-slate-800 border-b border-slate-100 pb-2">
                                Datas do Calendário
                            </h4>
                            <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                                <div className="space-y-1 pb-2 border-b border-slate-100">
                                    <h5 className="text-[10px] font-bold text-slate-400 uppercase">Fases Logísticas</h5>
                                    {PHASES.map((p) => (
                                        <div key={p.id} className="flex flex-col gap-1 mt-1">
                                            <label className="text-xs font-semibold text-slate-500">{p.label}</label>
                                            <input
                                                type="date"
                                                value={bulkDates[p.id] || ''}
                                                onChange={e => setBulkDates({ ...bulkDates, [p.id]: e.target.value })}
                                                className="text-sm px-2 py-1.5 border border-slate-200 rounded outline-none focus:border-blue-400"
                                            />
                                        </div>
                                    ))}
                                </div>
                                <div className="space-y-1">
                                    <h5 className="text-[10px] font-bold text-slate-400 uppercase mt-2">Fases Financeiras</h5>
                                    {FINANCIAL_MILESTONES.map((p) => (
                                        <div key={p.id} className="flex flex-col gap-1 mt-1">
                                            <label className="text-xs font-semibold text-slate-500">{p.label}</label>
                                            <input
                                                type="date"
                                                value={bulkDates[p.id] || ''}
                                                onChange={e => setBulkDates({ ...bulkDates, [p.id]: e.target.value })}
                                                className="text-sm px-2 py-1.5 border border-slate-200 rounded outline-none focus:border-blue-400"
                                            />
                                        </div>
                                    ))}
                                </div>
                            </div>
                            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                                <button
                                    onClick={() => setIsBulkEditing(false)}
                                    className="px-3 py-1.5 text-xs text-slate-500 hover:text-slate-700 font-medium"
                                >
                                    Cancelar
                                </button>
                                <button
                                    onClick={handleSaveBulk}
                                    disabled={isSaving}
                                    className="px-4 py-1.5 text-xs bg-blue-600 hover:bg-blue-700 text-white rounded font-medium flex items-center gap-1.5 disabled:opacity-50"
                                >
                                    {isSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Salvar Datas'}
                                </button>
                            </div>
                        </div>
                    </PopoverContent>
                </Popover>
            </div>

            {/* Date headers */}
            <div className="flex items-end h-8 border-b border-slate-100 relative mb-1">
                {dateHeaders.map((h, i) => (
                    <div
                        key={i}
                        className="absolute text-[9px] text-slate-400 font-medium whitespace-nowrap"
                        style={{ left: `${(h.dayOffset / TOTAL_DAYS) * 100}%` }}
                    >
                        {h.label}
                    </div>
                ))}
            </div>

            {/* Container rows */}
            <div className="space-y-1.5 min-h-[60px] pb-4">
                {containers.length === 0 ? (
                    <div className="flex items-center justify-center h-16 text-xs text-slate-400">
                        Nenhum contêiner para visualizar
                    </div>
                ) : (
                    containers.map((c) => {
                        const currentPhaseIdx = getPhaseIndex(c.status);

                        return (
                            <div key={c.id} className="flex items-center h-8 relative">
                                {/* Phase bars */}
                                {PHASES.map((phase, idx) => {
                                    const pData = phaseDates[idx];
                                    const daysBefore = idx === 0 ? 0 : phaseDates[idx - 1].daysFromStart;

                                    const leftPercent = Math.min((daysBefore / TOTAL_DAYS) * 100, 100);
                                    const widthPercent = Math.max((pData.daysDuration / TOTAL_DAYS) * 100, 1); // min 1% wrapper

                                    const isCompleted = idx < currentPhaseIdx;
                                    const isCurrent = idx === currentPhaseIdx;
                                    const isFuture = idx > currentPhaseIdx;

                                    return (
                                        <div
                                            key={phase.id}
                                            className={cn(
                                                'absolute h-6 rounded-sm transition-all duration-300 group cursor-default',
                                                isCurrent && phase.color,
                                                isCompleted && phase.color,
                                                isFuture && 'bg-slate-100',
                                                (isCompleted || isCurrent) && 'opacity-90',
                                                isFuture && 'opacity-60'
                                            )}
                                            style={{
                                                left: `${leftPercent}%`,
                                                width: `${widthPercent}%`,
                                            }}
                                            title={`${phase.label} — completada em ${pData.date.toLocaleDateString()}`}
                                        >
                                            {/* Phase label (only show on wider bars) */}
                                            {widthPercent > 5 && (
                                                <span className={cn(
                                                    'absolute inset-0 flex items-center justify-center text-[8px] font-bold truncate px-1',
                                                    (isCompleted || isCurrent) ? 'text-white' : 'text-slate-400'
                                                )}>
                                                    {isCurrent ? c.name : phase.label}
                                                </span>
                                            )}

                                            {/* Pulse on current phase */}
                                            {isCurrent && (
                                                <span className="absolute -right-0.5 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-white border-2 border-current shadow-sm" />
                                            )}
                                        </div>
                                    );
                                })}

                                {/* Financial Milestone Markers */}
                                {financialDates.map((finInfo, idx) => {
                                    const milestoneDef = FINANCIAL_MILESTONES.find(m => m.id === finInfo.id);
                                    if (!milestoneDef) return null;
                                    return (
                                        <div
                                            key={`fin-${finInfo.id}`}
                                            className="absolute top-1/2 -translate-y-1/2 group/fin cursor-default z-10 flex flex-col items-center"
                                            style={{ left: `${finInfo.percentPos}%` }}
                                            title={`${milestoneDef.label} — ${finInfo.date.toLocaleDateString()}`}
                                        >
                                            <div className={cn("w-3 h-3 rounded-full border-2 bg-white shadow-sm ring-2 ring-white", milestoneDef.color)} />
                                            {/* Tooltip on hover */}
                                            <div className="absolute top-full mt-1.5 left-1/2 -translate-x-1/2 px-2 py-1 bg-slate-800 text-white text-[9px] rounded shadow-lg opacity-0 group-hover/fin:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                                                {milestoneDef.label}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        );
                    })
                )}
            </div>

            {/* Today marker line */}
            {daysSinceStart >= 0 && daysSinceStart <= TOTAL_DAYS && (
                <div
                    className="absolute top-0 bottom-0 w-px bg-red-400/60 z-10"
                    style={{ left: `${todayPercent}%` }}
                >
                    <div className="absolute -top-1 -left-[3px] w-[7px] h-[7px] rounded-full bg-red-400" />
                    <span className="absolute -top-4 -left-3 text-[8px] font-bold text-red-500">Hoje</span>
                </div>
            )}
        </div>
    );
}
