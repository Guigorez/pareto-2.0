'use client';

import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import React, { useState, useEffect } from 'react';
import { ImportOperation } from '@/api/purchase';
import { cn } from '@/lib/utils';
import { Box } from 'lucide-react';
import { DataTableShell } from '@/components/layout/page/DataTableShell';
import { EmptyState } from '@/components/ui/empty-state';

interface Props {
    operation: ImportOperation;
    onUpdate: (data: Partial<ImportOperation>) => void;
}

const fmtBrl = (v: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);

const fmtUsd = (v: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'USD' }).format(v);

export function OperationFinanceiro({ operation, onUpdate }: Props) {
    const [pctPrimeiro, setPctPrimeiro] = useState<number>(operation.financeiro_pct_primeiro ?? 100);
    const [pctSegundo, setPctSegundo] = useState<number>(operation.financeiro_pct_segundo ?? 0);
    const [datePrimeiro, setDatePrimeiro] = useState<string>(
        operation.date_primeiro_pagamento ? operation.date_primeiro_pagamento.split('T')[0] : ''
    );
    const [dateSegundo, setDateSegundo] = useState<string>(
        operation.date_segundo_pagamento ? operation.date_segundo_pagamento.split('T')[0] : ''
    );
    const [dateNacionalizacao, setDateNacionalizacao] = useState<string>(
        operation.date_nacionalizacao ? operation.date_nacionalizacao.split('T')[0] : ''
    );

    useEffect(() => {
        setPctPrimeiro(operation.financeiro_pct_primeiro ?? 100);
        setPctSegundo(operation.financeiro_pct_segundo ?? 0);
        if (operation.date_primeiro_pagamento) setDatePrimeiro(operation.date_primeiro_pagamento.split('T')[0]);
        if (operation.date_segundo_pagamento) setDateSegundo(operation.date_segundo_pagamento.split('T')[0]);
        if (operation.date_nacionalizacao) setDateNacionalizacao(operation.date_nacionalizacao.split('T')[0]);
    }, [operation]);

    const handleChange = (fields: Partial<ImportOperation>) => {
        onUpdate(fields);
    };

    const allItems = operation.containers?.flatMap(c => c.items || []) || [];
    const PI = allItems.reduce((sum, item) => sum + (item.fob_30_percent || 0), 0);
    const Mold = allItems.reduce((sum, item) => sum + (item.fob_70_percent || 0), 0);
    const dolar = operation.exchange_rate || 1;

    const totalPagamentosBRL = (PI + Mold) * dolar;
    const realTotalImportCost = allItems.reduce((sum, item) => sum + (item.real_total_import_cost || 0), 0);
    const nacionalizacao = realTotalImportCost - totalPagamentosBRL;

    const valorPrimeiroPagamento = PI * (pctPrimeiro / 100);
    const valorSegundoPagamento = PI * (pctSegundo / 100) + Mold;

    return (
        <div className="space-y-6 pt-4 animate-in fade-in slide-in-from-bottom-2 duration-300 font-sans">
            <div className="rounded-xl border border-zinc-200/80 bg-white shadow-xs dark:border-zinc-800/80 dark:bg-[#131316] overflow-hidden grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-zinc-200/80 dark:divide-zinc-800/80">
                <StripMetric 
                    title="Primeiro pagamento" 
                    value={fmtUsd(valorPrimeiroPagamento)} 
                    color="text-indigo-600 dark:text-indigo-400"
                    pct={pctPrimeiro}
                    setPct={(val: number) => {
                        setPctPrimeiro(val);
                        const p2 = 100 - val;
                        setPctSegundo(p2);
                        handleChange({ financeiro_pct_primeiro: val, financeiro_pct_segundo: p2 });
                    }}
                    label="da PI"
                    date={datePrimeiro}
                    setDate={(val: string) => {
                        setDatePrimeiro(val);
                        handleChange({ date_primeiro_pagamento: val ? new Date(val).toISOString() : null });
                    }}
                />
                <StripMetric 
                    title="Segundo pagamento" 
                    value={fmtUsd(valorSegundoPagamento)} 
                    color="text-amber-600 dark:text-amber-400"
                    pct={pctSegundo}
                    setPct={(val: number) => {
                        setPctSegundo(val);
                        const p1 = 100 - val;
                        setPctPrimeiro(p1);
                        handleChange({ financeiro_pct_segundo: val, financeiro_pct_primeiro: p1 });
                    }}
                    label="da PI + Mold"
                    date={dateSegundo}
                    setDate={(val: string) => {
                        setDateSegundo(val);
                        handleChange({ date_segundo_pagamento: val ? new Date(val).toISOString() : null });
                    }}
                />
                <StripMetric 
                    title="Nacionalização" 
                    value={fmtBrl(nacionalizacao)} 
                    sub="Diferença Real / Pgto" 
                    color="text-emerald-600 dark:text-emerald-400"
                    date={dateNacionalizacao}
                    setDate={(val: string) => {
                        setDateNacionalizacao(val);
                        handleChange({ date_nacionalizacao: val ? new Date(val).toISOString() : null });
                    }}
                />
            </div>

            <DataTableShell
                title="Fluxo financeiro por contêiner"
                isEmpty={!operation.containers || operation.containers.length === 0}
                emptyState={
                    <EmptyState
                        size="compact"
                        icon={<Box />}
                        title="Nenhum contêiner vinculado"
                        description="Adicione contêineres à operação para visualizar os desembolsos."
                    />
                }
            >
                <div className="overflow-x-auto">
                    <Table className="w-full text-left border-collapse">
                        <TableHeader>
                            <TableRow className="border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                                <TableHead className="px-4 py-2.5">Contêiner</TableHead>
                                <TableHead className="px-4 py-2.5 text-right">PI</TableHead>
                                <TableHead className="px-4 py-2.5 text-right">Mold</TableHead>
                                <TableHead className="px-4 py-2.5 text-right">1º Pgto</TableHead>
                                <TableHead className="px-4 py-2.5 text-right">2º Pgto</TableHead>
                                <TableHead className="px-4 py-2.5 text-right">Real TTL Cost</TableHead>
                                <TableHead className="px-4 py-2.5 text-right">Nacionalização (R$)</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                            {(operation.containers || []).map((container) => {
                                const items = container.items || [];
                                const cPI = items.reduce((s, i) => s + (i.fob_30_percent || 0), 0);
                                const cMold = items.reduce((s, i) => s + (i.fob_70_percent || 0), 0);
                                const cReal = items.reduce((s, i) => s + (i.real_total_import_cost || 0), 0);
                                const cTotalPagosBRL = (cPI + cMold) * dolar;
                                const cNac = cReal - cTotalPagosBRL;
                                const cValorPrimeiro = cPI * (pctPrimeiro / 100);
                                const cValorSegundo = cPI * (pctSegundo / 100) + cMold;

                                return (
                                    <TableRow key={container.id} className="group hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors">
                                        <TableCell className="px-4 py-2.5 font-medium text-zinc-950 dark:text-zinc-50 text-xs">
                                            <div className="flex items-center gap-2">
                                                <Box className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500" />
                                                {container.name}
                                            </div>
                                        </TableCell>
                                        <TableCell className="px-4 py-2.5 text-right font-mono text-zinc-500 dark:text-zinc-400 text-xs tabular-nums">{fmtUsd(cPI)}</TableCell>
                                        <TableCell className="px-4 py-2.5 text-right font-mono text-zinc-500 dark:text-zinc-400 text-xs tabular-nums">{fmtUsd(cMold)}</TableCell>
                                        <TableCell className="px-4 py-2.5 text-right font-mono text-indigo-600 dark:text-indigo-400 text-xs tabular-nums font-semibold">{fmtUsd(cValorPrimeiro)}</TableCell>
                                        <TableCell className="px-4 py-2.5 text-right font-mono text-amber-600 dark:text-amber-400 text-xs tabular-nums font-semibold">{fmtUsd(cValorSegundo)}</TableCell>
                                        <TableCell className="px-4 py-2.5 text-right font-mono text-zinc-950 dark:text-zinc-50 text-xs tabular-nums font-medium">{fmtBrl(cReal)}</TableCell>
                                        <TableCell className="px-4 py-2.5 text-right font-mono text-emerald-600 dark:text-emerald-400 text-xs tabular-nums font-semibold">{fmtBrl(cNac)}</TableCell>
                                    </TableRow>
                                );
                            })}
                            <TableRow className="bg-zinc-50/70 dark:bg-zinc-900/40 border-t border-zinc-200/80 dark:border-zinc-800/80">
                                <TableCell className="px-4 py-3 font-semibold text-zinc-950 dark:text-zinc-50 text-xs">Total</TableCell>
                                <TableCell className="px-4 py-3 text-right font-mono text-zinc-950 dark:text-zinc-50 text-xs tabular-nums font-semibold">{fmtUsd(PI)}</TableCell>
                                <TableCell className="px-4 py-3 text-right font-mono text-zinc-950 dark:text-zinc-50 text-xs tabular-nums font-semibold">{fmtUsd(Mold)}</TableCell>
                                <TableCell className="px-4 py-3 text-right font-mono text-indigo-600 dark:text-indigo-400 text-xs tabular-nums font-semibold">{fmtUsd(valorPrimeiroPagamento)}</TableCell>
                                <TableCell className="px-4 py-3 text-right font-mono text-amber-600 dark:text-amber-400 text-xs tabular-nums font-semibold">{fmtUsd(valorSegundoPagamento)}</TableCell>
                                <TableCell className="px-4 py-3 text-right font-mono text-zinc-950 dark:text-zinc-50 text-xs tabular-nums font-semibold">{fmtBrl(realTotalImportCost)}</TableCell>
                                <TableCell className="px-4 py-3 text-right font-mono text-emerald-600 dark:text-emerald-400 text-xs tabular-nums font-semibold">{fmtBrl(nacionalizacao)}</TableCell>
                            </TableRow>
                        </TableBody>
                    </Table>
                </div>
            </DataTableShell>
        </div>
    );
}

interface StripMetricProps {
    title: string;
    value: string;
    sub?: string;
    color: string;
    pct?: number;
    setPct?: (val: number) => void;
    label?: string;
    date: string;
    setDate: (val: string) => void;
}

function StripMetric({ title, value, sub, color, pct, setPct, label, date, setDate }: StripMetricProps) {
    return (
        <div className="p-5 hover:bg-zinc-50/60 dark:hover:bg-zinc-900/30 transition-colors flex flex-col justify-between">
            <div>
                <div className="text-zinc-500 dark:text-zinc-400 text-xs mb-1.5 font-medium">{title}</div>
                <div className={cn("text-2xl font-mono tracking-tight font-semibold tabular-nums", color)}>{value}</div>
                {sub ? (
                    <div className="text-zinc-500 dark:text-zinc-400 text-xs mt-1.5 h-8 flex items-center font-mono">{sub}</div>
                ) : (
                    <div className="flex items-center gap-2 mt-1.5">
                        <div className="relative flex items-center">
                            <Input
                                type="number"
                                min="0"
                                max="100"
                                value={pct}
                                onChange={(e) => {
                                    let v = Number(e.target.value);
                                    if (v < 0) v = 0;
                                    if (v > 100) v = 100;
                                    setPct?.(v);
                                }}
                                className="w-16 h-8 bg-white dark:bg-zinc-900/60 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors rounded-lg px-2 pr-5 text-zinc-950 dark:text-zinc-50 text-xs font-mono tabular-nums outline-none border border-zinc-200/80 dark:border-zinc-800/80 focus:border-zinc-400 dark:focus:border-zinc-600"
                            />
                            <span className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500 text-[10px] font-medium">%</span>
                        </div>
                        <span className="text-zinc-500 dark:text-zinc-400 text-xs">{label}</span>
                    </div>
                )}
            </div>

            <div className="mt-5 pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80">
                <div className="text-zinc-500 dark:text-zinc-400 text-[11px] mb-1.5 font-medium">Data prevista</div>
                <div className="relative inline-flex group/date">
                    <Input 
                        type="date"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        className="absolute inset-0 opacity-0 cursor-pointer w-full h-full z-10"
                    />
                    <div className="h-8 bg-white dark:bg-zinc-900/60 group-hover/date:bg-zinc-50 dark:group-hover/date:bg-zinc-900 transition-colors rounded-lg px-3 flex items-center justify-center border border-zinc-200/80 dark:border-zinc-800/80 pointer-events-none">
                        <span className={cn("text-xs font-mono font-medium tabular-nums", date ? "text-zinc-950 dark:text-zinc-50" : "text-zinc-400 dark:text-zinc-500")}>
                            {date ? date.split('-').reverse().join('/') : '--/--/----'}
                        </span>
                    </div>
                </div>
            </div>
        </div>
    );
}
