'use client';

import React, { useState, useEffect } from 'react';
import { Info, AlertCircle, Table } from 'lucide-react';
import { RefreshCw, Save } from 'lucide-react';
import { fetchCosts, updateImportCost, fetchSiscomexFees, ImportCost, SiscomexTax } from '@/api/purchase';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

export default function SiscomexTab() {
    const [costs, setCosts] = useState<ImportCost[]>([]);
    const [fees, setFees] = useState<SiscomexTax[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            const [costsData, feesData] = await Promise.all([
                fetchCosts(),
                fetchSiscomexFees()
            ]);
            setCosts(costsData);
            setFees(feesData);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const handleUpdate = async (id: number, val: string) => {
        setCosts(costs.map(c => c.id === id ? { ...c, value: Number(val) } : c));
    };

    const saveAll = async () => {
        setSaving(true);
        try {
            // Assuming 'activeParams' and 'api' are defined elsewhere or this is a conceptual change.
            // For now, I'll adapt the existing loop to use toast.
            // If the intention was to replace the loop with a single API call, the user should provide the full context for 'api' and 'activeParams'.
            for (const cost of costs) {
                await updateImportCost(cost.id, { value: cost.value });
            }
            toast.success("Parâmetros salvos com sucesso!");
        } catch (error) {
            console.error("Erro ao salvar parâmetros:", error);
            toast.error("Erro ao salvar parâmetros.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="w-full space-y-6">

            <Card className="border-slate-200">
                <CardContent className="p-8">
                    <div className="flex items-center gap-3 mb-6">
                        <Table className="text-slate-400" size={20} />
                        <h4 className="font-bold text-slate-800 text-sm">Escala SISCOMEX por NCM (Portaria ME nº 4.131/2021)</h4>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                        <div className="lg:col-span-2">
                            <div className="bg-slate-50 rounded-lg border border-slate-100 overflow-hidden">
                                <div className="grid grid-cols-2 bg-slate-100 p-2 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                    <div className="px-4">Nº de NCMs</div>
                                    <div className="px-4 text-right">Valor da Taxa (BRL)</div>
                                </div>
                                <div className="max-h-[400px] overflow-y-auto divide-y divide-slate-100">
                                    {loading ? (
                                        <div className="p-8 text-center text-slate-400 text-xs italic">Carregando escala...</div>
                                    ) : fees.length === 0 ? (
                                        <div className="p-8 text-center text-slate-400 text-xs italic">Nenhuma taxa cadastrada.</div>
                                    ) : (
                                        fees.map(fee => (
                                            <div key={fee.num_ncms} className="grid grid-cols-2 p-2.5 hover:bg-white transition-colors text-sm text-slate-600">
                                                <div className="px-4 font-medium">{fee.num_ncms} NCM{fee.num_ncms > 1 ? 's' : ''}</div>
                                                <div className="px-4 text-right font-mono text-slate-900">
                                                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(fee.value)}
                                                </div>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="lg:col-span-1 space-y-4">
                            <div className="bg-slate-50 p-6 rounded-lg border border-slate-100 h-full">
                                <h5 className="font-bold text-slate-800 text-sm mb-3">Como funciona o cálculo?</h5>
                                <div className="space-y-4 text-xs text-slate-600 leading-relaxed">
                                    <p>
                                        A Taxa de Utilização do Siscomex é devida no registro da Declaração de Importação (DI).
                                        O valor é composto por um valor fixo por DI mais um valor variável dependendo do número de adições (NCMs diferentes).
                                    </p>
                                    <div className="p-3 bg-white rounded border border-slate-100 space-y-2 font-medium">
                                        <div className="flex justify-between items-center text-slate-700">
                                            <span>1 NCM:</span>
                                            <span className="font-bold">R$ 214,50</span>
                                        </div>
                                        <div className="flex justify-between items-center text-slate-700">
                                            <span>2 NCMs:</span>
                                            <span className="font-bold">R$ 244,00</span>
                                        </div>
                                        <div className="pt-2 border-t border-slate-50 text-[10px] text-slate-500">
                                            Acima de 2: <span className="text-slate-700 font-bold">R$ 244,00 + R$ 23,60</span> por NCM adicional
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="mt-6 flex items-center gap-2 p-3 bg-amber-50 border border-amber-100 rounded-md">
                        <AlertCircle className="text-amber-500 shrink-0" size={16} />
                        <p className="text-[10px] text-amber-800 leading-relaxed">
                            <strong>Nota:</strong> Esta tabela é usada automaticamente no cálculo de custos.
                            O sistema identifica o número de NCMs únicos no seu pedido e aplica o valor correspondente desta escala.
                        </p>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
