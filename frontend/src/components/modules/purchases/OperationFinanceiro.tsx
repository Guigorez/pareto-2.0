'use client';

import React, { useState, useEffect, useRef } from 'react';
import { ImportOperation, getOperation, updateOperation } from '@/api/purchase';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, DollarSign, Factory, Ship } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';

interface Props {
    operationId: number;
}

const fmt = (v: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);

const fmtUSD = (v: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'USD' }).format(v);

export function OperationFinanceiro({ operationId }: Props) {
    const [operation, setOperation] = useState<ImportOperation | null>(null);
    const [loading, setLoading] = useState(true);
    const [pctPrimeiro, setPctPrimeiro] = useState<number>(100);
    const [pctSegundo, setPctSegundo] = useState<number>(0);
    const [datePrimeiro, setDatePrimeiro] = useState<string>('');
    const [dateSegundo, setDateSegundo] = useState<string>('');
    const [dateNacionalizacao, setDateNacionalizacao] = useState<string>('');

    const pctPrimeiroRef = useRef<number>(100);
    const pctSegundoRef = useRef<number>(0);
    const datePrimeiroRef = useRef<string>('');
    const dateSegundoRef = useRef<string>('');
    const dateNacRef = useRef<string>('');

    useEffect(() => {
        loadData();
    }, [operationId]);

    useEffect(() => {
        pctPrimeiroRef.current = pctPrimeiro;
        pctSegundoRef.current = pctSegundo;
        datePrimeiroRef.current = datePrimeiro;
        dateSegundoRef.current = dateSegundo;
        dateNacRef.current = dateNacionalizacao;
    }, [pctPrimeiro, pctSegundo, datePrimeiro, dateSegundo, dateNacionalizacao]);

    useEffect(() => {
        async function handleSave() {
            try {
                window.dispatchEvent(new CustomEvent('operation-saving-status', { detail: true }));
                const op = await updateOperation(operationId, {
                    financeiro_pct_primeiro: pctPrimeiroRef.current,
                    financeiro_pct_segundo: pctSegundoRef.current,
                    date_primeiro_pagamento: datePrimeiroRef.current ? new Date(datePrimeiroRef.current).toISOString() : null,
                    date_segundo_pagamento: dateSegundoRef.current ? new Date(dateSegundoRef.current).toISOString() : null,
                    date_nacionalizacao: dateNacRef.current ? new Date(dateNacRef.current).toISOString() : null
                });
                setOperation(op);
                toast.success("Financeiro atualizado com sucesso");
                loadData(); // Reloads after success
            } catch (error) {
                console.error(error);
                toast.error("Erro ao salvar operação", {
                    description: "Não foi possível atualizar os dados financeiros."
                });
            } finally {
                window.dispatchEvent(new CustomEvent('operation-saving-status', { detail: false }));
            }
        }

        window.addEventListener('operation-trigger-save', handleSave);
        return () => window.removeEventListener('operation-trigger-save', handleSave);
    }, [operationId]);

    async function loadData() {
        try {
            const data = await getOperation(operationId);
            setOperation(data);
            setPctPrimeiro(data.financeiro_pct_primeiro ?? 100);
            setPctSegundo(data.financeiro_pct_segundo ?? 0);
            if (data.date_primeiro_pagamento) setDatePrimeiro(data.date_primeiro_pagamento.split('T')[0]);
            if (data.date_segundo_pagamento) setDateSegundo(data.date_segundo_pagamento.split('T')[0]);
            if (data.date_nacionalizacao) setDateNacionalizacao(data.date_nacionalizacao.split('T')[0]);
        } catch (error) {
            console.error(error);
            toast.error("Erro ao carregar os dados", {
                description: "Tente novamente ou recarregue a página."
            });
        } finally {
            setLoading(false);
        }
    }

    if (loading) {
        return (
            <div className="space-y-6 pt-4 animate-in fade-in">
                <div className="grid gap-6 md:grid-cols-3">
                    <Skeleton className="h-[180px] w-full rounded-xl" />
                    <Skeleton className="h-[180px] w-full rounded-xl" />
                    <Skeleton className="h-[180px] w-full rounded-xl" />
                </div>
                <Skeleton className="h-[300px] w-full rounded-xl mt-6" />
            </div>
        );
    }

    if (!operation) {
        return <div className="text-center py-20 text-slate-400">Operação não encontrada.</div>;
    }

    // Aggregate across all containers → all items
    const allItems = operation.containers?.flatMap(c => c.items || []) || [];

    // PI = 30% TTL FOB, Mold = 70% TTL FOB
    const PI = allItems.reduce((sum, item) => sum + (item.fob_30_percent || 0), 0);
    const Mold = allItems.reduce((sum, item) => sum + (item.fob_70_percent || 0), 0);
    const dolar = operation.exchange_rate || 1;

    // Total Pagamentos in BRL
    const totalPagamentosBRL = (PI + Mold) * dolar;

    // Real Total Cost in BRL
    const realTotalImportCost = allItems.reduce((sum, item) => sum + (item.real_total_import_cost || 0), 0);

    // Nacionalização (R$) = Real Total Import Cost - Total Pagamentos convertidos
    const nacionalizacao = realTotalImportCost - totalPagamentosBRL;

    const valorPrimeiroPagamento = PI * (pctPrimeiro / 100);
    const valorSegundoPagamento = PI * (pctSegundo / 100) + Mold;

    return (
        <div className="space-y-6 pt-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
            {/* Summary Cards */}
            <div className="grid gap-6 md:grid-cols-3">
                {/* Primeiro Pagamento */}
                <Card className="border shadow-sm border-blue-100">
                    <CardHeader className="pb-3 bg-blue-50 rounded-t-lg">
                        <div className="flex items-center justify-between">
                            <div>
                                <CardTitle className="text-sm font-bold text-blue-700">
                                    Primeiro Pagamento
                                </CardTitle>
                                <p className="text-[10px] font-medium text-slate-400 uppercase tracking-widest mt-0.5">
                                    % da PI
                                </p>
                            </div>
                            <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center">
                                <DollarSign className="w-5 h-5 text-blue-500" />
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="pt-4 space-y-3">
                        <p className="text-2xl font-bold text-slate-800 font-mono tracking-tight">
                            {fmtUSD(valorPrimeiroPagamento)}
                        </p>
                        <div className="flex items-center gap-2">
                            <input
                                type="number"
                                min="0"
                                max="100"
                                value={pctPrimeiro}
                                onChange={(e) => {
                                    let val = Number(e.target.value);
                                    if (val < 0) val = 0;
                                    if (val > 100) val = 100;
                                    setPctPrimeiro(val);
                                    setPctSegundo(100 - val);
                                }}
                                className="w-16 h-8 text-sm text-center border-slate-200 rounded font-mono"
                            />
                            <span className="text-xs text-slate-500 font-medium">% da PI</span>
                        </div>
                        <div className="pt-2 border-t border-slate-100/50">
                            <label className="text-xs text-slate-500 block mb-1">Data Prevista</label>
                            <input
                                type="date"
                                value={datePrimeiro}
                                onChange={(e) => setDatePrimeiro(e.target.value)}
                                className="w-full text-sm border-slate-200 rounded px-2 py-1 outline-none text-slate-600 focus:ring-1 focus:ring-blue-500/50"
                            />
                        </div>
                    </CardContent>
                </Card>

                {/* Segundo Pagamento */}
                <Card className="border shadow-sm border-amber-100">
                    <CardHeader className="pb-3 bg-amber-50 rounded-t-lg">
                        <div className="flex items-center justify-between">
                            <div>
                                <CardTitle className="text-sm font-bold text-amber-700">
                                    Segundo Pagamento
                                </CardTitle>
                                <p className="text-[10px] font-medium text-slate-400 uppercase tracking-widest mt-0.5">
                                    % da PI + Mold
                                </p>
                            </div>
                            <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center">
                                <Factory className="w-5 h-5 text-amber-500" />
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="pt-4 space-y-3">
                        <p className="text-2xl font-bold text-slate-800 font-mono tracking-tight">
                            {fmtUSD(valorSegundoPagamento)}
                        </p>
                        <div className="flex items-center gap-2">
                            <input
                                type="number"
                                min="0"
                                max="100"
                                value={pctSegundo}
                                onChange={(e) => {
                                    let val = Number(e.target.value);
                                    if (val < 0) val = 0;
                                    if (val > 100) val = 100;
                                    setPctSegundo(val);
                                    setPctPrimeiro(100 - val);
                                }}
                                className="w-16 h-8 text-sm text-center border-slate-200 rounded font-mono"
                            />
                            <span className="text-xs text-slate-500 font-medium">% da PI + Mold</span>
                        </div>
                        <div className="pt-2 border-t border-slate-100/50">
                            <label className="text-xs text-slate-500 block mb-1">Data Prevista</label>
                            <input
                                type="date"
                                value={dateSegundo}
                                onChange={(e) => setDateSegundo(e.target.value)}
                                className="w-full text-sm border-slate-200 rounded px-2 py-1 outline-none text-amber-600 focus:ring-1 focus:ring-amber-500/50"
                            />
                        </div>
                    </CardContent>
                </Card>

                {/* Nacionalização */}
                <Card className="border shadow-sm border-emerald-100">
                    <CardHeader className="pb-3 bg-emerald-50 rounded-t-lg">
                        <div className="flex items-center justify-between">
                            <div>
                                <CardTitle className="text-sm font-bold text-emerald-700">
                                    Nacionalização
                                </CardTitle>
                                <p className="text-[10px] font-medium text-slate-400 uppercase tracking-widest mt-0.5">
                                    REAL TTL IMPORT COST − Total Pagamentos
                                </p>
                            </div>
                            <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center">
                                <Ship className="w-5 h-5 text-emerald-500" />
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="pt-4">
                        <p className="text-2xl font-bold text-slate-800 font-mono tracking-tight">
                            {fmt(nacionalizacao)}
                        </p>
                        <p className="text-xs text-slate-400 mt-2">Diferença entre Custo Real e Pagamentos (Convertido a {fmt(dolar)})</p>
                        <div className="pt-3 border-t border-slate-100/50 mt-4">
                            <label className="text-xs text-slate-500 block mb-1">Data Prevista</label>
                            <input
                                type="date"
                                value={dateNacionalizacao}
                                onChange={(e) => setDateNacionalizacao(e.target.value)}
                                className="w-full text-sm border-slate-200 rounded px-2 py-1 outline-none text-emerald-600 focus:ring-1 focus:ring-emerald-500/50"
                            />
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Per-Container Breakdown */}
            <Card className="border-slate-100 shadow-sm">
                <CardHeader className="pb-3 border-b border-slate-50 bg-slate-50/50">
                    <CardTitle className="text-xs font-bold text-slate-500 uppercase tracking-widest">
                        Resumo por Contêiner
                    </CardTitle>
                </CardHeader>
                <CardContent className="pt-4">
                    {(!operation.containers || operation.containers.length === 0) ? (
                        <p className="text-sm text-slate-400 text-center py-8">Nenhum contêiner vinculado.</p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b border-slate-100">
                                        <th className="text-left py-2 px-3 text-xs font-bold text-slate-400">Contêiner</th>
                                        <th className="text-right py-2 px-3 text-xs font-bold text-slate-400">PI</th>
                                        <th className="text-right py-2 px-3 text-xs font-bold text-slate-400">Mold</th>
                                        <th className="text-right py-2 px-3 text-xs font-bold text-blue-500">1º Pgto</th>
                                        <th className="text-right py-2 px-3 text-xs font-bold text-amber-500">2º Pgto</th>
                                        <th className="text-right py-2 px-3 text-xs font-bold text-slate-400">REAL TTL IMPORT COST</th>
                                        <th className="text-right py-2 px-3 text-xs font-bold text-slate-400">Nacionalização (R$)</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {operation.containers.map((container) => {
                                        const items = container.items || [];
                                        const cPI = items.reduce((s, i) => s + (i.fob_30_percent || 0), 0);
                                        const cMold = items.reduce((s, i) => s + (i.fob_70_percent || 0), 0);
                                        const cReal = items.reduce((s, i) => s + (i.real_total_import_cost || 0), 0);

                                        // Total pagamentos for this container in BRL
                                        const cTotalPagosBRL = (cPI + cMold) * dolar;
                                        const cNac = cReal - cTotalPagosBRL;

                                        const cValorPrimeiro = cPI * (pctPrimeiro / 100);
                                        const cValorSegundo = cPI * (pctSegundo / 100) + cMold;

                                        return (
                                            <tr key={container.id} className="border-b border-slate-50 hover:bg-slate-50/30 transition-colors">
                                                <td className="py-2.5 px-3 font-semibold text-slate-700">{container.name}</td>
                                                <td className="py-2.5 px-3 text-right font-mono text-slate-500">{fmtUSD(cPI)}</td>
                                                <td className="py-2.5 px-3 text-right font-mono text-slate-500">{fmtUSD(cMold)}</td>
                                                <td className="py-2.5 px-3 text-right font-mono font-medium text-blue-600 bg-blue-50/30">{fmtUSD(cValorPrimeiro)}</td>
                                                <td className="py-2.5 px-3 text-right font-mono font-medium text-amber-600 bg-amber-50/30">{fmtUSD(cValorSegundo)}</td>
                                                <td className="py-2.5 px-3 text-right font-mono text-slate-600">{fmt(cReal)}</td>
                                                <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-600">{fmt(cNac)}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                                <tfoot>
                                    <tr className="bg-slate-50/50 font-bold">
                                        <td className="py-2.5 px-3 text-slate-700">Total</td>
                                        <td className="py-2.5 px-3 text-right font-mono text-slate-500">{fmtUSD(PI)}</td>
                                        <td className="py-2.5 px-3 text-right font-mono text-slate-500">{fmtUSD(Mold)}</td>
                                        <td className="py-2.5 px-3 text-right font-mono text-blue-700 bg-blue-50/30">{fmtUSD(valorPrimeiroPagamento)}</td>
                                        <td className="py-2.5 px-3 text-right font-mono text-amber-700 bg-amber-50/30">{fmtUSD(valorSegundoPagamento)}</td>
                                        <td className="py-2.5 px-3 text-right font-mono text-slate-800">{fmt(realTotalImportCost)}</td>
                                        <td className="py-2.5 px-3 text-right font-mono text-emerald-700">{fmt(nacionalizacao)}</td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div >
    );
}
