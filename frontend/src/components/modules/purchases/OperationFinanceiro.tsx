'use client';

import React, { useState, useEffect } from 'react';
import { ImportOperation } from '@/api/purchase';
import { cn } from '@/lib/utils';
import { Box } from 'lucide-react';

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
            <div className="border border-slate-200 rounded-2xl bg-white overflow-hidden shadow-sm flex flex-col md:flex-row divide-y md:divide-y-0 md:divide-x divide-slate-200">
                <StripMetric 
                    title="Primeiro Pagamento" 
                    value={fmtUsd(valorPrimeiroPagamento)} 
                    color="text-blue-600"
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
                    title="Segundo Pagamento" 
                    value={fmtUsd(valorSegundoPagamento)} 
                    color="text-amber-600"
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
                    sub="Diferença Real/Pgto" 
                    color="text-emerald-600"
                    date={dateNacionalizacao}
                    setDate={(val: string) => {
                        setDateNacionalizacao(val);
                        handleChange({ date_nacionalizacao: val ? new Date(val).toISOString() : null });
                    }}
                />
            </div>

            <div className="border border-slate-200 rounded-2xl bg-white p-1 overflow-hidden shadow-sm">
                {(!operation.containers || operation.containers.length === 0) ? (
                    <p className="text-sm text-slate-400 text-center py-8">Nenhum contêiner vinculado.</p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-slate-50/50 border-b border-slate-100">
                                    <th className="px-6 py-3 text-slate-400 text-[10px] uppercase tracking-wider font-bold">Contêiner</th>
                                    <th className="px-6 py-3 text-slate-400 text-[10px] uppercase tracking-wider font-bold text-right">PI</th>
                                    <th className="px-6 py-3 text-slate-400 text-[10px] uppercase tracking-wider font-bold text-right">Mold</th>
                                    <th className="px-6 py-3 text-slate-400 text-[10px] uppercase tracking-wider font-bold text-right">1º Pgto</th>
                                    <th className="px-6 py-3 text-slate-400 text-[10px] uppercase tracking-wider font-bold text-right">2º Pgto</th>
                                    <th className="px-6 py-3 text-slate-400 text-[10px] uppercase tracking-wider font-bold text-right">Real TTL Cost</th>
                                    <th className="px-6 py-3 text-slate-400 text-[10px] uppercase tracking-wider font-bold text-right">Nacionalização (R$)</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {operation.containers.map((container) => {
                                    const items = container.items || [];
                                    const cPI = items.reduce((s, i) => s + (i.fob_30_percent || 0), 0);
                                    const cMold = items.reduce((s, i) => s + (i.fob_70_percent || 0), 0);
                                    const cReal = items.reduce((s, i) => s + (i.real_total_import_cost || 0), 0);
                                    const cTotalPagosBRL = (cPI + cMold) * dolar;
                                    const cNac = cReal - cTotalPagosBRL;
                                    const cValorPrimeiro = cPI * (pctPrimeiro / 100);
                                    const cValorSegundo = cPI * (pctSegundo / 100) + cMold;

                                    return (
                                        <tr key={container.id} className="group hover:bg-slate-50/50 transition-colors">
                                            <td className="px-6 py-3 font-medium text-slate-700 text-xs">
                                                <div className="flex items-center gap-2">
                                                    <Box className="w-3 h-3 text-slate-400" />
                                                    {container.name}
                                                </div>
                                            </td>
                                            <td className="px-6 py-3 text-right font-mono text-slate-500 text-xs tabular-nums">{fmtUsd(cPI)}</td>
                                            <td className="px-6 py-3 text-right font-mono text-slate-500 text-xs tabular-nums">{fmtUsd(cMold)}</td>
                                            <td className="px-6 py-3 text-right font-mono text-blue-600 text-xs tabular-nums font-medium">{fmtUsd(cValorPrimeiro)}</td>
                                            <td className="px-6 py-3 text-right font-mono text-amber-600 text-xs tabular-nums font-medium">{fmtUsd(cValorSegundo)}</td>
                                            <td className="px-6 py-3 text-right font-mono text-slate-600 text-xs tabular-nums">{fmtBrl(cReal)}</td>
                                            <td className="px-6 py-3 text-right font-mono text-emerald-600 text-xs tabular-nums font-medium">{fmtBrl(cNac)}</td>
                                        </tr>
                                    );
                                })}
                                <tr className="bg-slate-50/50 border-t border-slate-200">
                                    <td className="px-6 py-4 font-bold text-slate-700 text-xs">TOTAL</td>
                                    <td className="px-6 py-4 text-right font-mono text-slate-600 text-xs tabular-nums font-bold">{fmtUsd(PI)}</td>
                                    <td className="px-6 py-4 text-right font-mono text-slate-600 text-xs tabular-nums font-bold">{fmtUsd(Mold)}</td>
                                    <td className="px-6 py-4 text-right font-mono text-blue-700 text-xs tabular-nums font-bold">{fmtUsd(valorPrimeiroPagamento)}</td>
                                    <td className="px-6 py-4 text-right font-mono text-amber-700 text-xs tabular-nums font-bold">{fmtUsd(valorSegundoPagamento)}</td>
                                    <td className="px-6 py-4 text-right font-mono text-slate-800 text-xs tabular-nums font-bold">{fmtBrl(realTotalImportCost)}</td>
                                    <td className="px-6 py-4 text-right font-mono text-emerald-700 text-xs tabular-nums font-bold">{fmtBrl(nacionalizacao)}</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}

function StripMetric({ title, value, sub, color, pct, setPct, label, date, setDate }: any) {
    return (
        <div className="flex-1 p-6 hover:bg-slate-50/50 transition-colors group flex flex-col justify-between">
            <div>
                <div className="text-slate-400 text-[10px] uppercase tracking-wider mb-2 font-bold">{title}</div>
                <div className={cn("text-2xl font-mono tracking-tight font-bold", color)}>{value}</div>
                {sub ? (
                    <div className="text-slate-400 text-xs mt-1 h-[26px] flex items-center font-medium">{sub}</div>
                ) : (
                    <div className="flex items-center gap-2 mt-1">
                        <div className="relative flex items-center">
                            <input
                                type="number"
                                min="0"
                                max="100"
                                value={pct}
                                onChange={(e) => {
                                    let v = Number(e.target.value);
                                    if (v < 0) v = 0;
                                    if (v > 100) v = 100;
                                    setPct(v);
                                }}
                                className="w-16 bg-slate-100 hover:bg-slate-200 focus:bg-slate-200 transition-colors rounded-md py-1 px-2 pr-5 text-slate-700 text-xs font-mono outline-none border border-slate-200 focus:border-slate-300 shadow-sm"
                            />
                            <span className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 text-[10px] font-medium">%</span>
                        </div>
                        <span className="text-slate-400 text-xs font-medium">{label}</span>
                    </div>
                )}
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100">
                <div className="text-slate-400 text-[10px] mb-2 font-bold">Data Prevista</div>
                <div className="relative inline-flex group/date">
                    <input 
                        type="date"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        className="absolute inset-0 opacity-0 cursor-pointer w-full h-full z-10"
                    />
                    <div className="bg-slate-50 group-hover/date:bg-slate-100 transition-colors rounded-md px-4 py-1.5 flex items-center justify-center border border-slate-200 shadow-sm group-focus-within/date:border-slate-300 pointer-events-none">
                        <span className={cn("text-xs font-mono font-medium", date ? "text-slate-700" : "text-slate-400 tracking-[0.2em]")}>
                            {date ? date.split('-').reverse().join('/') : '--/--/----'}
                        </span>
                    </div>
                </div>
            </div>
        </div>
    );
}
