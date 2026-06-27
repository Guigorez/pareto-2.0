'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Loader2, Save } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { getDefinitiveCosts, upsertDefinitiveCosts, DefinitiveCost, ImportOperation } from '@/api/purchase';

interface Props {
    operationId: number;
    operation?: ImportOperation;
}

const fmt = (v: number) => {
    if (v === 0) return '';
    return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
};

function CostInput({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
    const [local, setLocal] = useState(fmt(value));

    useEffect(() => {
        setLocal(fmt(value));
    }, [value]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const raw = e.target.value;
        if (raw !== "" && !/^[0-9.,-]*$/.test(raw)) return;
        setLocal(raw);
        const normalized = raw.replace(/\./g, '').replace(',', '.');
        const parsed = parseFloat(normalized);
        if (!isNaN(parsed)) {
            onChange(parsed);
        } else if (raw === "") {
            onChange(0);
        }
    };

    const handleBlur = () => {
        const normalized = local.replace(/\./g, '').replace(',', '.');
        const parsed = parseFloat(normalized);
        if (isNaN(parsed) || local === "") {
            setLocal('');
            onChange(0);
        } else {
            setLocal(fmt(parsed));
        }
    };

    return (
        <div className="flex items-center justify-between gap-4 py-1.5">
            <Label className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">{label}</Label>
            <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-slate-400 font-bold">R$</span>
                <Input
                    type="text"
                    value={local}
                    placeholder="0,00"
                    onChange={handleChange}
                    onBlur={handleBlur}
                    onFocus={(e) => e.target.select()}
                    className="w-32 h-9 text-right font-mono tabular-nums text-sm border-slate-200 shadow-sm focus-visible:ring-1 focus-visible:ring-slate-300 focus-visible:border-slate-300 transition-all"
                />
            </div>
        </div>
    );
}

export function OperationPrecoDefinitivo({ operationId, operation }: Props) {
    const [data, setData] = useState<DefinitiveCost | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        loadData();

        const handleTriggerSave = () => {
            saveRef.current();
        };
        window.addEventListener('operation-trigger-save', handleTriggerSave);
        return () => {
            window.removeEventListener('operation-trigger-save', handleTriggerSave);
        };
    }, [operationId]);

    const saveRef = React.useRef(handleSave);
    useEffect(() => {
        saveRef.current = handleSave;
    });

    async function loadData() {
        try {
            const costs = await getDefinitiveCosts(operationId);
            setData(costs);
        } catch {
            setData({ operation_id: operationId } as DefinitiveCost);
        } finally {
            setLoading(false);
        }
    }

    async function handleSave() {
        if (!data || saving) return;
        setSaving(true);
        window.dispatchEvent(new CustomEvent('operation-saving-status', { detail: true }));
        try {
            const { id, operation_id, ...body } = data as any;
            const updated = await upsertDefinitiveCosts(operationId, body);
            setData(updated);
            toast.success('Preço definitivo salvo com sucesso!');
        } catch {
            toast.error('Erro ao salvar preço definitivo');
        } finally {
            setSaving(false);
            window.dispatchEvent(new CustomEvent('operation-saving-status', { detail: false }));
        }
    }

    function update(field: keyof DefinitiveCost, value: number | string) {
        setData(prev => prev ? { ...prev, [field]: value } : prev);
    }

    if (loading) {
        return (
            <div className="space-y-6 pt-4 animate-in fade-in">
                <Skeleton className="h-20 w-full rounded-xl" />
                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                    <Skeleton className="h-[300px] w-full rounded-xl" />
                    <Skeleton className="h-[300px] w-full rounded-xl" />
                    <div className="space-y-6">
                        <Skeleton className="h-[140px] w-full rounded-xl" />
                        <Skeleton className="h-[140px] w-full rounded-xl" />
                    </div>
                </div>
            </div>
        );
    }

    if (!data) return null;

    // Calculate section totals
    const importTaxTotal = (data.ii_value || 0) + (data.ipi_value || 0) + (data.pis_value || 0) + (data.cofins_value || 0) + (data.siscomex_value || 0);
    const nacTotal = (data.icms_value || 0) + (data.afrmm_value || 0) + (data.armazenagem_dtc || 0) + (data.armazenagem_clif || 0) + (data.transporte_dtc || 0) + (data.scanner_ioa || 0) + (data.honorarios_despacho || 0) + (data.emissao_li || 0) + (data.taxa_li || 0) + (data.sda_value || 0) + (data.transporte_value || 0) + (data.tarifas_bancarias || 0);
    const inmetroTotal = data.inmetro_value || 0;
    const taxasTotal = (data.recebimento_lisa || 0) + (data.inspecao_qima || 0);
    const produtosTotal = (data.produtos_pi || 0) + (data.produtos_mold || 0);
    const freteTotal = data.frete_gnh_value || 0;
    const grandTotal = importTaxTotal + nacTotal + inmetroTotal + taxasTotal + produtosTotal + freteTotal;

    return (
        <div className="space-y-6 pt-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
            {/* Grand Total */}
            <Card className="border-emerald-200 bg-emerald-50/30 shadow-sm rounded-2xl overflow-hidden">
                <CardContent className="p-6 flex items-center justify-between">
                    <div>
                        <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest">Total Container</p>
                        <p className="text-[11px] text-emerald-600/70 mt-0.5">Soma de todos os custos definitivos</p>
                    </div>
                    <p className="text-2xl font-bold text-emerald-700 font-mono tracking-tight tabular-nums">
                        R$ {fmt(grandTotal)}
                    </p>
                </CardContent>
            </Card>

            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {/* Impostos de Importação */}
                <Card className="border-slate-200 shadow-sm rounded-2xl overflow-hidden">
                    <CardHeader className="px-5 py-4 border-b border-slate-100">
                        <div className="flex items-center justify-between">
                            <CardTitle className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Impostos de Importação</CardTitle>
                            <span className="text-[11px] font-bold text-slate-600 font-mono">R$ {fmt(importTaxTotal)}</span>
                        </div>
                    </CardHeader>
                    <CardContent className="p-5 pt-5 space-y-0.5">
                        <CostInput label="II" value={data.ii_value || 0} onChange={(v) => update('ii_value', v)} />
                        <CostInput label="IPI" value={data.ipi_value || 0} onChange={(v) => update('ipi_value', v)} />
                        <CostInput label="PIS" value={data.pis_value || 0} onChange={(v) => update('pis_value', v)} />
                        <CostInput label="COFINS" value={data.cofins_value || 0} onChange={(v) => update('cofins_value', v)} />
                        <CostInput label="TAXA SISCOMEX" value={data.siscomex_value || 0} onChange={(v) => update('siscomex_value', v)} />
                    </CardContent>
                </Card>

                {/* Impostos de Nacionalização */}
                <Card className="border-slate-200 shadow-sm rounded-2xl overflow-hidden">
                    <CardHeader className="px-5 py-4 border-b border-slate-100">
                        <div className="flex items-center justify-between">
                            <CardTitle className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Impostos de Nacionalização</CardTitle>
                            <span className="text-[11px] font-bold text-slate-600 font-mono">R$ {fmt(nacTotal)}</span>
                        </div>
                    </CardHeader>
                    <CardContent className="p-5 pt-5 space-y-0.5">
                        <CostInput label="ICMS" value={data.icms_value || 0} onChange={(v) => update('icms_value', v)} />
                        <CostInput label="AFRMM" value={data.afrmm_value || 0} onChange={(v) => update('afrmm_value', v)} />
                        <CostInput label="Armazenagem DTC" value={data.armazenagem_dtc || 0} onChange={(v) => update('armazenagem_dtc', v)} />
                        <CostInput label="Armazenagem CLIF" value={data.armazenagem_clif || 0} onChange={(v) => update('armazenagem_clif', v)} />
                        <CostInput label="Transporte DTC" value={data.transporte_dtc || 0} onChange={(v) => update('transporte_dtc', v)} />
                        <CostInput label="Scanner IOA" value={data.scanner_ioa || 0} onChange={(v) => update('scanner_ioa', v)} />
                        <CostInput label="Honorários Desp." value={data.honorarios_despacho || 0} onChange={(v) => update('honorarios_despacho', v)} />
                        <CostInput label="Emissão LI" value={data.emissao_li || 0} onChange={(v) => update('emissao_li', v)} />
                        <CostInput label="Taxa LI" value={data.taxa_li || 0} onChange={(v) => update('taxa_li', v)} />
                        <CostInput label="S.D.A" value={data.sda_value || 0} onChange={(v) => update('sda_value', v)} />
                        <CostInput label="Transporte" value={data.transporte_value || 0} onChange={(v) => update('transporte_value', v)} />
                        <CostInput label="Tarifas Bancárias" value={data.tarifas_bancarias || 0} onChange={(v) => update('tarifas_bancarias', v)} />
                    </CardContent>
                </Card>

                {/* Right Column: INMETRO + Taxas + Produtos + Frete */}
                <div className="space-y-6">
                    <Card className="border-slate-200 shadow-sm rounded-2xl overflow-hidden">
                        <CardHeader className="px-5 py-4 border-b border-slate-100">
                            <div className="flex items-center justify-between">
                                <CardTitle className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">INMETRO</CardTitle>
                                <span className="text-[11px] font-bold text-slate-600 font-mono">R$ {fmt(inmetroTotal)}</span>
                            </div>
                        </CardHeader>
                        <CardContent className="p-5 pt-5 space-y-2">
                            <div className="flex items-center justify-between gap-4 py-1.5">
                                <Label className="text-[11px] font-semibold text-slate-500">Entidade</Label>
                                <Input
                                    type="text"
                                    value={data.inmetro_name || ''}
                                    onChange={(e) => update('inmetro_name', e.target.value)}
                                    placeholder="Nome..."
                                    className="w-32 h-9 text-sm border-slate-200 shadow-sm focus-visible:ring-1 focus-visible:ring-slate-300 transition-all"
                                />
                            </div>
                            <CostInput label="Valor" value={data.inmetro_value || 0} onChange={(v) => update('inmetro_value', v)} />
                        </CardContent>
                    </Card>

                    <Card className="border-slate-200 shadow-sm rounded-2xl overflow-hidden">
                        <CardHeader className="px-5 py-4 border-b border-slate-100">
                            <div className="flex items-center justify-between">
                                <CardTitle className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Taxas</CardTitle>
                                <span className="text-[11px] font-bold text-slate-600 font-mono">R$ {fmt(taxasTotal)}</span>
                            </div>
                        </CardHeader>
                        <CardContent className="p-5 pt-5 space-y-0.5">
                            <CostInput label="Recebimento Lisa" value={data.recebimento_lisa || 0} onChange={(v) => update('recebimento_lisa', v)} />
                            <CostInput label="Inspeção QIMA" value={data.inspecao_qima || 0} onChange={(v) => update('inspecao_qima', v)} />
                        </CardContent>
                    </Card>

                    <Card className="border-slate-200 shadow-sm rounded-2xl overflow-hidden">
                        <CardHeader className="px-5 py-4 border-b border-slate-100">
                            <div className="flex items-center justify-between">
                                <CardTitle className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Produtos</CardTitle>
                                <span className="text-[11px] font-bold text-slate-600 font-mono">R$ {fmt(produtosTotal)}</span>
                            </div>
                        </CardHeader>
                        <CardContent className="p-5 pt-5 space-y-0.5">
                            <CostInput label="PI" value={data.produtos_pi || 0} onChange={(v) => update('produtos_pi', v)} />
                            <CostInput label="Mold" value={data.produtos_mold || 0} onChange={(v) => update('produtos_mold', v)} />
                        </CardContent>
                    </Card>

                    <Card className="border-slate-200 shadow-sm rounded-2xl overflow-hidden">
                        <CardHeader className="px-5 py-4 border-b border-slate-100">
                            <div className="flex items-center justify-between">
                                <CardTitle className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Frete</CardTitle>
                                <span className="text-[11px] font-bold text-slate-600 font-mono">R$ {fmt(freteTotal)}</span>
                            </div>
                        </CardHeader>
                        <CardContent className="p-5 pt-5 space-y-0.5">
                            <CostInput label="GNH" value={data.frete_gnh_value || 0} onChange={(v) => update('frete_gnh_value', v)} />
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
}
