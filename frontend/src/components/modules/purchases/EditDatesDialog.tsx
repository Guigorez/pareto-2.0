'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { ImportOperation, updateOperation } from '@/api/purchase';
import { toast } from 'sonner';
import { 
    Loader2, 
    Calendar, 
    Check, 
    Clock, 
    Ship, 
    CheckCircle2, 
    DollarSign, 
    Sparkles,
    Factory,
    Box,
    Navigation,
    Landmark,
    ClipboardList,
    Handshake,
    Sliders,
    ArrowRight,
    RotateCcw,
    Zap,
    Minus,
    Plus
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface EditDatesDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    operation: ImportOperation | null;
    onSave: (updated: ImportOperation) => void;
}

interface PhaseConfig {
    id: string;
    label: string;
    icon: React.ElementType;
    colorHex: string;
    bgClass: string;
    borderClass: string;
    minDays: number;
    maxDays: number;
    defaultDays: number;
}

const PHASES_CONFIG: PhaseConfig[] = [
    { 
        id: 'planning', 
        label: 'Kick-off & Negociação', 
        icon: Handshake, 
        colorHex: '#f59e0b',
        bgClass: 'bg-amber-500',
        borderClass: 'border-amber-500/40',
        minDays: 1, 
        maxDays: 60, 
        defaultDays: 14 
    },
    { 
        id: 'fabricacao', 
        label: 'Fabricação / Produção', 
        icon: Factory, 
        colorHex: '#f97316',
        bgClass: 'bg-orange-500',
        borderClass: 'border-orange-500/40',
        minDays: 5, 
        maxDays: 90, 
        defaultDays: 45 
    },
    { 
        id: 'estufagem', 
        label: 'Estufagem & Pré-embarque', 
        icon: Box, 
        colorHex: '#d97706',
        bgClass: 'bg-amber-600',
        borderClass: 'border-amber-600/40',
        minDays: 1, 
        maxDays: 20, 
        defaultDays: 3 
    },
    { 
        id: 'embarcado', 
        label: 'Embarque no Navio (ETD)', 
        icon: Ship, 
        colorHex: '#0ea5e9',
        bgClass: 'bg-sky-500',
        borderClass: 'border-sky-500/40',
        minDays: 1, 
        maxDays: 15, 
        defaultDays: 3 
    },
    { 
        id: 'transporte', 
        label: 'Transporte Marítimo (Trânsito)', 
        icon: Navigation, 
        colorHex: '#3b82f6',
        bgClass: 'bg-blue-500',
        borderClass: 'border-blue-500/40',
        minDays: 10, 
        maxDays: 90, 
        defaultDays: 45 
    },
    { 
        id: 'aduana', 
        label: 'Aduana & Desembaraço (ETA)', 
        icon: Landmark, 
        colorHex: '#f43f5e',
        bgClass: 'bg-rose-500',
        borderClass: 'border-rose-500/40',
        minDays: 2, 
        maxDays: 30, 
        defaultDays: 7 
    },
    { 
        id: 'entregue', 
        label: 'Entrega Final no CD', 
        icon: CheckCircle2, 
        colorHex: '#10b981',
        bgClass: 'bg-emerald-500',
        borderClass: 'border-emerald-500/40',
        minDays: 1, 
        maxDays: 15, 
        defaultDays: 3 
    },
];

// Helper functions for date math
const parseDate = (val?: string | null): Date => {
    if (!val) {
        const d = new Date();
        return new Date(d.getFullYear(), d.getMonth(), d.getDate());
    }
    const clean = val.split('T')[0];
    const [y, m, d] = clean.split('-').map(Number);
    if (y && m && d) {
        return new Date(y, m - 1, d);
    }
    const dt = new Date(val);
    return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
};

const formatDateToInput = (d: Date): string => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
};

const formatDisplayDate = (d: Date): string => {
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
};

const addDays = (d: Date, days: number): Date => {
    const res = new Date(d);
    res.setDate(res.getDate() + days);
    return res;
};

const daysDiff = (d1: Date, d2: Date): number => {
    const utc1 = Date.UTC(d1.getFullYear(), d1.getMonth(), d1.getDate());
    const utc2 = Date.UTC(d2.getFullYear(), d2.getMonth(), d2.getDate());
    return Math.max(1, Math.round((utc1 - utc2) / 86400000));
};

const toMiddayISOString = (d: Date): string => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}T12:00:00Z`;
};

const formatDateString = (val?: string | null): string | null => {
    if (!val) return null;
    const clean = val.split('T')[0];
    return clean ? `${clean}T12:00:00Z` : null;
};

export function EditDatesDialog({
    open,
    onOpenChange,
    operation,
    onSave,
}: EditDatesDialogProps) {
    const [isSaving, setIsSaving] = useState(false);

    // Operational parameters
    const [startDate, setStartDate] = useState<string>(formatDateToInput(new Date()));
    const [durations, setDurations] = useState<Record<string, number>>({
        planning: 14,
        fabricacao: 45,
        estufagem: 3,
        embarcado: 3,
        transporte: 45,
        aduana: 7,
        entregue: 3,
    });

    // Financial Milestones synced
    const [syncFinancial, setSyncFinancial] = useState(true);
    const [dateP1, setDateP1] = useState('');
    const [dateP2, setDateP2] = useState('');
    const [dateNac, setDateNac] = useState('');

    // Load initial dates from operation
    useEffect(() => {
        if (open && operation) {
            const initialStart = operation.date_planning 
                ? parseDate(operation.date_planning)
                : (operation.date_negociacao ? parseDate(operation.date_negociacao) : (operation.created_at ? parseDate(operation.created_at) : new Date()));
            
            setStartDate(formatDateToInput(initialStart));

            // Derive durations from existing explicit dates if available
            const initialDurations = { ...durations };
            let cursor = initialStart;

            const dateKeys: Array<{ id: string; field: keyof ImportOperation; fallback: number }> = [
                { id: 'planning', field: 'date_negociacao', fallback: 14 },
                { id: 'fabricacao', field: 'date_fabricacao', fallback: 45 },
                { id: 'estufagem', field: 'date_estufagem', fallback: 3 },
                { id: 'embarcado', field: 'date_embarcado', fallback: 3 },
                { id: 'transporte', field: 'date_transporte', fallback: 45 },
                { id: 'aduana', field: 'date_aduana', fallback: 7 },
                { id: 'entregue', field: 'date_entregue', fallback: 3 },
            ];

            dateKeys.forEach(dk => {
                const explicitDate = operation[dk.field] as string | undefined;
                if (explicitDate) {
                    const parsed = parseDate(explicitDate);
                    const diff = daysDiff(parsed, cursor);
                    initialDurations[dk.id] = Math.max(1, diff);
                    cursor = parsed;
                } else {
                    initialDurations[dk.id] = dk.fallback;
                    cursor = addDays(cursor, dk.fallback);
                }
            });

            setDurations(initialDurations);

            setDateP1(operation.date_primeiro_pagamento ? formatDateToInput(parseDate(operation.date_primeiro_pagamento)) : '');
            setDateP2(operation.date_segundo_pagamento ? formatDateToInput(parseDate(operation.date_segundo_pagamento)) : '');
            setDateNac(operation.date_nacionalizacao ? formatDateToInput(parseDate(operation.date_nacionalizacao)) : '');
        }
    }, [open, operation]);

    // Computed chronological timeline segments
    const { phaseTimeline, totalDays, finalEtaDate } = useMemo(() => {
        const start = parseDate(startDate);
        let cursor = start;
        const timeline: Array<{
            config: PhaseConfig;
            startDate: Date;
            endDate: Date;
            durationDays: number;
            widthPercent: number;
        }> = [];

        PHASES_CONFIG.forEach(cfg => {
            const dur = Math.max(1, durations[cfg.id] || cfg.defaultDays);
            const pStart = cursor;
            const pEnd = addDays(cursor, dur);
            cursor = pEnd;

            timeline.push({
                config: cfg,
                startDate: pStart,
                endDate: pEnd,
                durationDays: dur,
                widthPercent: 0,
            });
        });

        const total = Math.max(1, daysDiff(cursor, start));
        timeline.forEach(t => {
            t.widthPercent = (t.durationDays / total) * 100;
        });

        return {
            phaseTimeline: timeline,
            totalDays: total,
            finalEtaDate: cursor,
        };
    }, [startDate, durations]);

    // Sync financial dates with operational milestones
    useEffect(() => {
        if (syncFinancial && phaseTimeline.length > 0) {
            const kickoff = phaseTimeline[0]?.startDate;
            const embarque = phaseTimeline.find(t => t.config.id === 'embarcado')?.startDate;
            const aduana = phaseTimeline.find(t => t.config.id === 'aduana')?.startDate;

            if (kickoff) setDateP1(formatDateToInput(kickoff));
            if (embarque) setDateP2(formatDateToInput(embarque));
            if (aduana) setDateNac(formatDateToInput(aduana));
        }
    }, [syncFinancial, phaseTimeline]);

    // Presets Handlers
    const applyPreset = (presetType: 'standard' | 'fast' | 'spot') => {
        if (presetType === 'standard') {
            setDurations({
                planning: 10,
                fabricacao: 45,
                estufagem: 3,
                embarcado: 3,
                transporte: 45,
                aduana: 7,
                entregue: 3,
            });
            toast.success('Aplicado: Padrão China ➔ Brasil (45d fábrica + 45d mar)');
        } else if (presetType === 'fast') {
            setDurations({
                planning: 5,
                fabricacao: 20,
                estufagem: 2,
                embarcado: 2,
                transporte: 35,
                aduana: 5,
                entregue: 2,
            });
            toast.success('Aplicado: Rota Expressa / Fast-track');
        } else if (presetType === 'spot') {
            setDurations({
                planning: 3,
                fabricacao: 5,
                estufagem: 3,
                embarcado: 2,
                transporte: 40,
                aduana: 5,
                entregue: 2,
            });
            toast.success('Aplicado: Carga Pronta / Spot');
        }
    };

    const handleDurationChange = (phaseId: string, delta: number) => {
        setDurations(prev => {
            const current = prev[phaseId] || 10;
            const updated = Math.max(1, Math.min(120, current + delta));
            return { ...prev, [phaseId]: updated };
        });
    };

    const handleSliderChange = (phaseId: string, val: number) => {
        setDurations(prev => ({ ...prev, [phaseId]: val }));
    };

    const handleSave = async () => {
        if (!operation) return;
        setIsSaving(true);
        try {
            // Map dates back to ISO strings with midday UTC to prevent timezone shifts
            const planningDate = phaseTimeline[0]?.startDate;
            const fabricacaoDate = phaseTimeline.find(t => t.config.id === 'fabricacao')?.endDate;
            const estufagemDate = phaseTimeline.find(t => t.config.id === 'estufagem')?.endDate;
            const embarqueDate = phaseTimeline.find(t => t.config.id === 'embarcado')?.endDate;
            const transporteDate = phaseTimeline.find(t => t.config.id === 'transporte')?.endDate;
            const aduanaDate = phaseTimeline.find(t => t.config.id === 'aduana')?.endDate;
            const entregueDate = phaseTimeline.find(t => t.config.id === 'entregue')?.endDate;

            const updated = await updateOperation(operation.id, {
                date_planning: planningDate ? toMiddayISOString(planningDate) : null,
                date_negociacao: planningDate ? toMiddayISOString(planningDate) : null,
                date_fabricacao: fabricacaoDate ? toMiddayISOString(fabricacaoDate) : null,
                date_estufagem: estufagemDate ? toMiddayISOString(estufagemDate) : null,
                date_embarcado: embarqueDate ? toMiddayISOString(embarqueDate) : null,
                date_transporte: transporteDate ? toMiddayISOString(transporteDate) : null,
                date_aduana: aduanaDate ? toMiddayISOString(aduanaDate) : null,
                date_entregue: entregueDate ? toMiddayISOString(entregueDate) : null,

                date_primeiro_pagamento: formatDateString(dateP1),
                date_segundo_pagamento: formatDateString(dateP2),
                date_nacionalizacao: formatDateString(dateNac),
            });

            toast.success('Cronograma interativo e prazos salvos com sucesso!');
            onSave(updated);
            onOpenChange(false);
        } catch (error) {
            console.error('Error updating dates:', error);
            const msg = (error as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
            toast.error(msg || 'Erro ao atualizar as datas da operação.');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[700px] h-[90vh] max-h-[90vh] flex flex-col p-0 overflow-hidden bg-card text-foreground border border-border rounded-xl shadow-2xl font-sans">
                
                {/* ── 1. Dialog Header ── */}
                <div className="px-6 pt-5 pb-4 border-b border-border/60 bg-card shrink-0">
                    <DialogHeader>
                        <div className="flex items-center gap-3 pr-8">
                            <div className="w-9 h-9 rounded-lg bg-muted/50 border border-border flex items-center justify-center text-foreground shrink-0">
                                <Calendar className="w-4 h-4 text-foreground" />
                            </div>
                            <div>
                                <DialogTitle className="text-base font-semibold tracking-tight text-foreground font-display">
                                    Cronograma & Prazos da Operação
                                </DialogTitle>
                                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                                    Ajuste as durações das etapas logísticas com cálculo automático de ETD e ETA
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                </div>

                {/* ── 2. Scrollable Body Content ── */}
                <div className="p-6 space-y-6 flex-1 min-h-0 overflow-y-auto">
                    
                    {/* ── Live Interactive Gantt Ribbon Preview ── */}
                    <div className="bg-muted/30 border border-border rounded-xl p-4 space-y-3">
                        
                        <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
                            <div className="flex items-center gap-2">
                                <span className="font-semibold text-foreground">Timeline Projetada:</span>
                                <span className="font-mono font-bold text-foreground bg-card px-2 py-0.5 rounded border border-border">
                                    {totalDays} dias corridos
                                </span>
                            </div>

                            <div className="flex items-center gap-2 text-[11px] font-mono text-muted-foreground">
                                <span>Início: <strong>{formatDisplayDate(parseDate(startDate))}</strong></span>
                                <ArrowRight className="w-3 h-3 text-muted-foreground" />
                                <span>ETA CD: <strong className="text-emerald-600 dark:text-emerald-400">{formatDisplayDate(finalEtaDate)}</strong></span>
                            </div>
                        </div>

                        {/* Visual Segmented Ribbon */}
                        <div className="w-full h-8 rounded-lg border border-border overflow-hidden flex">
                            {phaseTimeline.map(seg => (
                                <div
                                    key={seg.config.id}
                                    style={{ flex: `${seg.widthPercent} 0 0%` }}
                                    className={cn(
                                        "h-full border-r border-black/10 dark:border-white/10 transition-all flex items-center justify-center text-[10px] font-mono font-bold text-white relative group",
                                        seg.config.bgClass
                                    )}
                                    title={`${seg.config.label}: ${seg.durationDays} dias (${formatDisplayDate(seg.startDate)} até ${formatDisplayDate(seg.endDate)})`}
                                >
                                    <span className="truncate px-1">
                                        {seg.durationDays}d
                                    </span>
                                </div>
                            ))}
                        </div>

                        {/* Quick Presets Bar */}
                        <div className="flex items-center justify-between pt-1 flex-wrap gap-2">
                            <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                                <Sparkles className="w-3 h-3 text-amber-500" />
                                Presets rápidos:
                            </span>
                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => applyPreset('standard')}
                                    className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-card border border-border hover:bg-muted text-foreground transition-all cursor-pointer"
                                >
                                    🚢 Padrão China (45d + 45d)
                                </button>
                                <button
                                    type="button"
                                    onClick={() => applyPreset('fast')}
                                    className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-card border border-border hover:bg-muted text-foreground transition-all cursor-pointer"
                                >
                                    ⚡ Fast-track (20d + 35d)
                                </button>
                                <button
                                    type="button"
                                    onClick={() => applyPreset('spot')}
                                    className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-card border border-border hover:bg-muted text-foreground transition-all cursor-pointer"
                                >
                                    📦 Carga Pronta Spot
                                </button>
                            </div>
                        </div>

                    </div>

                    {/* ── Start Date Selector ── */}
                    <div className="bg-card border border-border p-3.5 rounded-lg flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                                <Calendar className="w-4 h-4" />
                            </div>
                            <div>
                                <p className="text-xs font-semibold text-foreground font-display">Data de Partida / Kick-off</p>
                                <p className="text-[11px] text-muted-foreground">Define o ponto zero do cronograma</p>
                            </div>
                        </div>
                        <input
                            type="date"
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            className="h-8 px-3 text-xs font-mono font-bold bg-background border border-border rounded-lg focus:ring-1 focus:ring-primary outline-none"
                        />
                    </div>

                    {/* ── Phase Duration Sliders & Range Controls ── */}
                    <div className="space-y-3">
                        <div className="flex items-center justify-between text-xs font-semibold text-foreground px-1">
                            <span className="flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                                Ajuste de Dias por Etapa
                            </span>
                            <span className="text-[11px] font-normal text-muted-foreground">
                                Deslize ou use os botões [-] [+]
                            </span>
                        </div>

                        <div className="space-y-2.5">
                            {phaseTimeline.map(seg => {
                                const Icon = seg.config.icon;
                                const dur = durations[seg.config.id] || seg.config.defaultDays;

                                return (
                                    <div 
                                        key={seg.config.id}
                                        className="bg-card border border-border hover:border-zinc-300 dark:hover:border-zinc-700 p-3 rounded-lg space-y-2 transition-all"
                                    >
                                        <div className="flex items-center justify-between gap-3">
                                            {/* Phase Header */}
                                            <div className="flex items-center gap-2 min-w-0">
                                                <div 
                                                    className="w-6 h-6 rounded-md flex items-center justify-center text-white shrink-0"
                                                    style={{ backgroundColor: seg.config.colorHex }}
                                                >
                                                    <Icon className="w-3.5 h-3.5" />
                                                </div>
                                                <span className="text-xs font-semibold text-foreground truncate">
                                                    {seg.config.label}
                                                </span>
                                            </div>

                                            {/* Calculated Date Range Badge */}
                                            <div className="flex items-center gap-2 shrink-0">
                                                <span className="text-[11px] font-mono text-muted-foreground bg-muted/40 px-2 py-0.5 rounded border border-border/60">
                                                    {formatDisplayDate(seg.startDate)} ➔ {formatDisplayDate(seg.endDate)}
                                                </span>

                                                {/* Steppers */}
                                                <div className="flex items-center gap-1 bg-muted/30 p-0.5 rounded-lg border border-border">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDurationChange(seg.config.id, -1)}
                                                        className="w-6 h-6 rounded bg-card hover:bg-muted border border-border flex items-center justify-center text-xs font-bold text-foreground cursor-pointer"
                                                    >
                                                        <Minus className="w-3 h-3" />
                                                    </button>
                                                    <span className="w-12 text-center text-xs font-mono font-bold text-foreground">
                                                        {dur}d
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDurationChange(seg.config.id, 1)}
                                                        className="w-6 h-6 rounded bg-card hover:bg-muted border border-border flex items-center justify-center text-xs font-bold text-foreground cursor-pointer"
                                                    >
                                                        <Plus className="w-3 h-3" />
                                                    </button>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Slider Range Track */}
                                        <div className="flex items-center gap-3 pt-1">
                                            <input
                                                type="range"
                                                min={seg.config.minDays}
                                                max={seg.config.maxDays}
                                                value={dur}
                                                onChange={(e) => handleSliderChange(seg.config.id, parseInt(e.target.value, 10))}
                                                className="w-full h-1.5 bg-muted rounded-lg appearance-none cursor-pointer accent-zinc-900 dark:accent-white"
                                            />
                                            <span className="text-[10px] font-mono text-muted-foreground shrink-0 w-8 text-right">
                                                {dur} dias
                                            </span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* ── Financial Milestones Synchronization ── */}
                    <div className="space-y-3 bg-muted/20 border border-border p-4 rounded-xl">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <DollarSign className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                                <div>
                                    <p className="text-xs font-semibold text-foreground">Prazos de Pagamentos Financeiros</p>
                                    <p className="text-[11px] text-muted-foreground">Sincronização automática com marcos operacionais</p>
                                </div>
                            </div>
                            <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={syncFinancial}
                                    onChange={(e) => setSyncFinancial(e.target.checked)}
                                    className="rounded border-border"
                                />
                                <span>Auto-sincronizar</span>
                            </label>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                            <div className="space-y-1">
                                <Label className="text-[11px] font-medium text-muted-foreground">1º Pagamento (Sinal PI)</Label>
                                <input
                                    type="date"
                                    value={dateP1}
                                    onChange={(e) => setDateP1(e.target.value)}
                                    disabled={syncFinancial}
                                    className="w-full h-8 text-xs bg-card border border-border rounded-lg px-2.5 font-mono disabled:opacity-70"
                                />
                            </div>

                            <div className="space-y-1">
                                <Label className="text-[11px] font-medium text-muted-foreground">2º Pagamento (Saldo FOB)</Label>
                                <input
                                    type="date"
                                    value={dateP2}
                                    onChange={(e) => setDateP2(e.target.value)}
                                    disabled={syncFinancial}
                                    className="w-full h-8 text-xs bg-card border border-border rounded-lg px-2.5 font-mono disabled:opacity-70"
                                />
                            </div>

                            <div className="space-y-1">
                                <Label className="text-[11px] font-medium text-muted-foreground">Nacionalização / Impostos</Label>
                                <input
                                    type="date"
                                    value={dateNac}
                                    onChange={(e) => setDateNac(e.target.value)}
                                    disabled={syncFinancial}
                                    className="w-full h-8 text-xs bg-card border border-border rounded-lg px-2.5 font-mono disabled:opacity-70"
                                />
                            </div>
                        </div>
                    </div>

                </div>

                {/* ── 3. Footer ── */}
                <div className="px-6 py-3.5 border-t border-border/60 bg-card flex items-center justify-between shrink-0">
                    <div className="text-xs text-muted-foreground font-mono">
                        Duração total: <strong className="text-foreground">{totalDays} dias</strong>
                    </div>

                    <div className="flex items-center gap-2.5">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => onOpenChange(false)}
                            disabled={isSaving}
                            className="h-8 text-xs font-medium bg-card border-border hover:bg-muted text-foreground cursor-pointer rounded-lg"
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            onClick={handleSave}
                            disabled={isSaving}
                            className="h-8 px-4 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 rounded-lg gap-1.5 cursor-pointer transition-colors"
                        >
                            {isSaving ? (
                                <>
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    <span>Salvando...</span>
                                </>
                            ) : (
                                <>
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Salvar Cronograma</span>
                                </>
                            )}
                        </Button>
                    </div>
                </div>

            </DialogContent>
        </Dialog>
    );
}
