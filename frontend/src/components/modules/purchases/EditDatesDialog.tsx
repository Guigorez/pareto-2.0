'use client';

import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { ImportOperation, updateOperation } from '@/api/purchase';
import { toast } from 'sonner';
import { Loader2, Calendar, Check, Clock, Ship, CheckCircle2, DollarSign, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

interface EditDatesDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    operation: ImportOperation | null;
    onSave: (updated: ImportOperation) => void;
}

const formatDateToInput = (dateStr?: string | null): string => {
    if (!dateStr) return '';
    try {
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return '';
        return d.toISOString().split('T')[0];
    } catch {
        return '';
    }
};

const formatInputToIso = (inputVal: string): string | null => {
    if (!inputVal) return null;
    try {
        const d = new Date(`${inputVal}T12:00:00Z`);
        return d.toISOString();
    } catch {
        return null;
    }
};

const addDaysToDateStr = (dateStr: string, days: number): string => {
    if (!dateStr) return '';
    try {
        const [y, m, d] = dateStr.split('-').map(Number);
        const date = new Date(Date.UTC(y, m - 1, d));
        date.setUTCDate(date.getUTCDate() + days);
        return date.toISOString().split('T')[0];
    } catch {
        return '';
    }
};

interface DateFieldProps {
    label: string;
    icon?: any;
    value: string;
    onChange: (val: string) => void;
}

const DateField = ({ label, icon: Icon, value, onChange }: DateFieldProps) => (
    <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
            {Icon && <Icon className="w-3.5 h-3.5 text-muted-foreground" />}
            <Label className="text-xs font-medium text-foreground">{label}</Label>
        </div>
        <input
            type="date"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="w-full h-8 text-xs bg-background border border-border rounded-md px-2.5 shadow-2xs font-mono font-medium focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
        />
    </div>
);

export function EditDatesDialog({
    open,
    onOpenChange,
    operation,
    onSave,
}: EditDatesDialogProps) {
    const [isSaving, setIsSaving] = useState(false);

    // Timeline Operational Dates
    const [dateNegociacao, setDateNegociacao] = useState('');
    const [dateFabricacao, setDateFabricacao] = useState('');
    const [dateEstufagem, setDateEstufagem] = useState('');
    const [dateEmbarcado, setDateEmbarcado] = useState('');
    const [dateAduana, setDateAduana] = useState('');
    const [dateEntregue, setDateEntregue] = useState('');

    // Financial Payment Dates
    const [dateP1, setDateP1] = useState('');
    const [dateP2, setDateP2] = useState('');
    const [dateNac, setDateNac] = useState('');

    // Preenche as datas automaticamente a partir do Início (45d fábrica + 45d mar)
    const applyScheduleAutomation = (startDate: string) => {
        if (!startDate) return;
        const fabDate = addDaysToDateStr(startDate, 45);       // 45 dias de fabricação
        const estufagemDate = addDaysToDateStr(startDate, 47); // Prontidão + estufagem
        const embarqueDate = addDaysToDateStr(startDate, 50);  // Embarque (ETD)
        const chegadaDate = addDaysToDateStr(embarqueDate, 45); // + 45 dias de mar (ETA)
        const entregaDate = addDaysToDateStr(chegadaDate, 5);  // + 5 dias liberação e CD

        setDateFabricacao(fabDate);
        setDateEstufagem(estufagemDate);
        setDateEmbarcado(embarqueDate);
        setDateAduana(chegadaDate);
        setDateEntregue(entregaDate);

        // Preenchimento sugerido dos pagamentos
        setDateP1(startDate);
        setDateP2(embarqueDate);
        setDateNac(chegadaDate);
    };

    // Handler de alteração da data de Início / Kick-off
    const handleKickoffChange = (newDate: string) => {
        setDateNegociacao(newDate);
        if (newDate) {
            applyScheduleAutomation(newDate);
            toast.info('Datas calculadas automaticamente (45d fabricação + 45d mar)! Ajuste conforme desejar.', { duration: 3000 });
        }
    };

    // Handler de alteração da data de Fabricação
    const handleFabricacaoChange = (newDate: string) => {
        setDateFabricacao(newDate);
        if (newDate) {
            const estufagemDate = addDaysToDateStr(newDate, 2);
            const embarqueDate = addDaysToDateStr(newDate, 5);
            const chegadaDate = addDaysToDateStr(embarqueDate, 45); // 45 dias de mar
            const entregaDate = addDaysToDateStr(chegadaDate, 5);

            setDateEstufagem(estufagemDate);
            setDateEmbarcado(embarqueDate);
            setDateAduana(chegadaDate);
            setDateEntregue(entregaDate);
            setDateP2(embarqueDate);
            setDateNac(chegadaDate);
        }
    };

    // Handler de alteração da data de Embarque
    const handleEmbarqueChange = (newDate: string) => {
        setDateEmbarcado(newDate);
        if (newDate) {
            const chegadaDate = addDaysToDateStr(newDate, 45); // 45 dias de mar
            const entregaDate = addDaysToDateStr(chegadaDate, 5);

            setDateAduana(chegadaDate);
            setDateEntregue(entregaDate);
            setDateP2(newDate);
            setDateNac(chegadaDate);
        }
    };

    // Handler de alteração da data de Chegada
    const handleChegadaChange = (newDate: string) => {
        setDateAduana(newDate);
        if (newDate) {
            const entregaDate = addDaysToDateStr(newDate, 5);
            setDateEntregue(entregaDate);
            setDateNac(newDate);
        }
    };

    useEffect(() => {
        if (open && operation) {
            const initialNeg = formatDateToInput(operation.date_negociacao);
            setDateNegociacao(initialNeg);
            setDateFabricacao(formatDateToInput(operation.date_fabricacao));
            setDateEstufagem(formatDateToInput(operation.date_estufagem));
            setDateEmbarcado(formatDateToInput(operation.date_embarcado));
            setDateAduana(formatDateToInput(operation.date_aduana));
            setDateEntregue(formatDateToInput(operation.date_entregue));

            setDateP1(formatDateToInput(operation.date_primeiro_pagamento));
            setDateP2(formatDateToInput(operation.date_segundo_pagamento));
            setDateNac(formatDateToInput(operation.date_nacionalizacao));
        }
    }, [open, operation]);

    const handleSave = async () => {
        if (!operation) return;
        setIsSaving(true);
        try {
            const updated = await updateOperation(operation.id, {
                date_negociacao: formatInputToIso(dateNegociacao),
                date_fabricacao: formatInputToIso(dateFabricacao),
                date_estufagem: formatInputToIso(dateEstufagem),
                date_embarcado: formatInputToIso(dateEmbarcado),
                date_aduana: formatInputToIso(dateAduana),
                date_entregue: formatInputToIso(dateEntregue),

                date_primeiro_pagamento: formatInputToIso(dateP1),
                date_segundo_pagamento: formatInputToIso(dateP2),
                date_nacionalizacao: formatInputToIso(dateNac),
            });

            toast.success('Cronograma e datas atualizados com sucesso!');
            onSave(updated);
            onOpenChange(false);
        } catch (error) {
            console.error('Error updating dates:', error);
            toast.error('Erro ao atualizar as datas da operação.');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[560px] bg-white text-foreground border border-border rounded-xl shadow-2xl p-0 overflow-hidden">
                
                {/* Header */}
                <div className="px-6 py-4 bg-muted/20 border-b border-border flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0">
                            <Calendar className="w-4 h-4" />
                        </div>
                        <div>
                            <DialogTitle className="text-base font-bold tracking-tight text-foreground font-display">
                                Ajustar Datas do Cronograma
                            </DialogTitle>
                            <p className="text-xs text-muted-foreground mt-0.5">
                                Gerencie os prazos do ciclo operacional e pagamentos da importação
                            </p>
                        </div>
                    </div>
                </div>

                {/* Body Form */}
                <div className="p-6 space-y-5 text-xs max-h-[70vh] overflow-y-auto">
                    
                    {/* Automation Helper Banner */}
                    <div className="flex items-center justify-between bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2 text-[11px] text-emerald-800 dark:text-emerald-300">
                        <div className="flex items-center gap-1.5 font-medium">
                            <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>Automação: Ao definir a data de Início, preenchemos 45d fabricação + 45d mar (todos os campos editáveis).</span>
                        </div>
                        {dateNegociacao && (
                            <button
                                type="button"
                                onClick={() => { applyScheduleAutomation(dateNegociacao); toast.success('Datas recalculadas!'); }}
                                className="text-[10px] font-bold underline hover:opacity-80 cursor-pointer shrink-0 ml-2"
                            >
                                Recalcular
                            </button>
                        )}
                    </div>

                    {/* Section 1: Ciclo Operacional & Logístico */}
                    <div className="space-y-3">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Ciclo Operacional & Logística</span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-muted/10 p-3.5 rounded-lg border border-border">
                            <DateField
                                label="Início / Kick-off"
                                value={dateNegociacao}
                                onChange={handleKickoffChange}
                            />

                            <DateField
                                label="Prontidão / Fabricação"
                                value={dateFabricacao}
                                onChange={handleFabricacaoChange}
                            />

                            <DateField
                                label="Estufagem"
                                value={dateEstufagem}
                                onChange={setDateEstufagem}
                            />

                            <DateField
                                label="Embarque no Navio (ETD)"
                                icon={Ship}
                                value={dateEmbarcado}
                                onChange={handleEmbarqueChange}
                            />

                            <DateField
                                label="Chegada / Desembaraço (ETA)"
                                value={dateAduana}
                                onChange={handleChegadaChange}
                            />

                            <DateField
                                label="Previsão de Entrega no CD"
                                icon={CheckCircle2}
                                value={dateEntregue}
                                onChange={setDateEntregue}
                            />
                        </div>
                    </div>

                    {/* Section 2: Prazos Financeiros & Câmbio */}
                    <div className="space-y-3">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                            <DollarSign className="w-3.5 h-3.5" />
                            <span>Datas dos Pagamentos Financeiros</span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-muted/10 p-3.5 rounded-lg border border-border">
                            <DateField
                                label="1º Pagamento (Sinal PI)"
                                value={dateP1}
                                onChange={setDateP1}
                            />

                            <DateField
                                label="2º Pagamento (Saldo)"
                                value={dateP2}
                                onChange={setDateP2}
                            />

                            <DateField
                                label="Nacionalização / DI"
                                value={dateNac}
                                onChange={setDateNac}
                            />
                        </div>
                    </div>

                </div>

                {/* Footer */}
                <div className="px-6 py-3 bg-muted/20 border-t border-border flex items-center justify-end gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onOpenChange(false)}
                        disabled={isSaving}
                        className="h-8 text-xs font-medium bg-card border-border hover:bg-muted text-foreground cursor-pointer"
                    >
                        Cancelar
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        onClick={handleSave}
                        disabled={isSaving}
                        className="h-8 px-4 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 rounded-lg shadow-2xs gap-1.5 cursor-pointer"
                    >
                        {isSaving ? (
                            <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Salvando...</span>
                            </>
                        ) : (
                            <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Salvar Datas</span>
                            </>
                        )}
                    </Button>
                </div>

            </DialogContent>
        </Dialog>
    );
}
