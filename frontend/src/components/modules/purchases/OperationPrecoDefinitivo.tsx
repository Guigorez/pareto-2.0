'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Loader2, Save, Trash2, Plus } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { getDefinitiveCosts, upsertDefinitiveCosts, DefinitiveCost, ImportOperation } from '@/api/purchase';
import { PdfUploader } from '@/app/compras/pesquisa-importacao/components/PdfUploader';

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
    const [isFocused, setIsFocused] = useState(false);

    useEffect(() => {
        if (!isFocused) {
            setLocal(fmt(value));
        }
    }, [value, isFocused]);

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
        setIsFocused(false);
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
                    onFocus={() => setIsFocused(true)}
                    onBlur={handleBlur}
                    className="w-32 h-8 text-right font-mono tabular-nums text-xs border-slate-200 dark:border-border focus-visible:ring-1 focus-visible:ring-slate-300 focus-visible:border-slate-300 transition-all"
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

    
    const handleExtractionSuccess = (extracted: any) => {
        if (!data) return;
        
        const currentDynamic = { ...(data.dynamic_costs || {}) };
        
        const addIfVal = (name: string, val: number) => {
            if (val > 0) {
                currentDynamic[name] = val;
            }
        };

        addIfVal("Imposto II", extracted.ii_value);
        addIfVal("Imposto IPI", extracted.ipi_value);
        addIfVal("Imposto PIS", extracted.pis_value);
        addIfVal("Imposto COFINS", extracted.cofins_value);
        addIfVal("Imposto ICMS", extracted.icms_value);
        addIfVal("AFRMM", extracted.merchant_marine_tax);
        addIfVal("Despachante", extracted.customs_broker_fee);
        addIfVal("Taxa Siscomex", extracted.siscomex_value);
        addIfVal("Taxa LI", extracted.li_licensing_fee);
        addIfVal("Frete GNH + THC", (extracted.freight_agent_fee || 0) + (extracted.thc_value || 0));
        addIfVal("Armazenagem DTC", extracted.storage_fee);

        setData({
            ...data,
            dynamic_costs: currentDynamic,
        });
        toast.success('Valores extraídos e adicionados aos custos dinâmicos!');
    };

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
            window.dispatchEvent(new CustomEvent('operation-definitive-costs-updated', { detail: updated }));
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
        const dynamicTotal = Object.values(data?.dynamic_costs || {}).reduce((acc, val) => acc + (Number(val) || 0), 0);
    const inmetroTotal = (data?.inmetro_value || 0);
    const taxasTotal = (data?.recebimento_lisa || 0) + (data?.inspecao_qima || 0);
    const produtosTotal = (data?.produtos_pi || 0) + (data?.produtos_mold || 0);
    const grandTotal = dynamicTotal + inmetroTotal + taxasTotal + produtosTotal;

    return (
        <div className="space-y-6 pt-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
            {/* Grand Total */}
            <Card className="border-emerald-200 bg-emerald-50/30 rounded-2xl overflow-hidden">
                <CardContent className="p-6 flex items-center justify-between">
                    <div>
                        <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest">Total Container</p>
                        <p className="text-[11px] text-emerald-600/70 mt-0.5">Soma de todos os custos definitivos</p>
                    </div>
                    <div className="flex items-center gap-4">
                        <PdfUploader onExtractionSuccess={handleExtractionSuccess} />
                        <p className="text-2xl font-bold text-emerald-700 font-mono tracking-tight tabular-nums">
                            R$ {fmt(grandTotal)}
                        </p>
                    </div>
                </CardContent>
            </Card>

            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                                {/* Custos Dinâmicos */}
                <div className="md:col-span-2 space-y-4">
                    <Card className="border-slate-200 rounded-2xl overflow-hidden h-full">
                        <CardHeader className="px-5 py-4 border-b border-slate-100">
                            <div className="flex items-center justify-between">
                                <CardTitle className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Custos do Fechamento</CardTitle>
                                <span className="text-[11px] font-bold text-slate-600 font-mono">R$ {fmt(dynamicTotal)}</span>
                            </div>
                        </CardHeader>
                        <CardContent className="p-5 pt-5 space-y-4">
                            {Object.entries(data.dynamic_costs || {}).map(([key, value], idx) => (
                                <div key={idx} className="flex flex-col sm:flex-row items-center gap-3">
                                    <Input
                                        value={key}
                                        onChange={(e) => {
                                            const newKey = e.target.value;
                                            const newDict = { ...data.dynamic_costs };
                                            delete newDict[key];
                                            newDict[newKey] = value;
                                            setData({ ...data, dynamic_costs: newDict });
                                        }}
                                        placeholder="Nome do Custo"
                                        className="w-full sm:w-1/2 h-8 text-xs border-slate-200 dark:border-border"
                                    />
                                    <div className="relative w-full sm:w-1/3">
                                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-semibold">R$</span>
                                        <Input
                                            type="number"
                                            value={value === 0 ? '' : value}
                                            onChange={(e) => {
                                                const newDict = { ...data.dynamic_costs, [key]: Number(e.target.value) };
                                                setData({ ...data, dynamic_costs: newDict });
                                            }}
                                            onFocus={(e) => e.target.select()}
                                            className="w-full h-8 pl-8 pr-3 text-xs text-right font-mono border-slate-200 dark:border-border"
                                            step="0.01"
                                            placeholder="0.00"
                                        />
                                    </div>
                                    <Button 
                                        variant="ghost" 
                                        size="icon"
                                        className="h-8 w-8 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                                        onClick={() => {
                                            const newDict = { ...data.dynamic_costs };
                                            delete newDict[key];
                                            setData({ ...data, dynamic_costs: newDict });
                                        }}
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </Button>
                                </div>
                            ))}
                            <Button 
                                variant="outline" 
                                size="sm"
                                className="w-full h-8 border-dashed text-xs text-slate-500 hover:text-slate-800 dark:hover:text-foreground cursor-pointer"
                                onClick={() => {
                                    const newDict = { ...data.dynamic_costs, [`Novo Custo ${Object.keys(data.dynamic_costs || {}).length + 1}`]: 0 };
                                    setData({ ...data, dynamic_costs: newDict });
                                }}
                            >
                                <Plus className="w-3.5 h-3.5 mr-1.5" />
                                Adicionar Custo
                            </Button>
                        </CardContent>
                    </Card>
                </div>

                {/* Right Column: INMETRO + Taxas + Produtos */}
                <div className="space-y-6">
                    <Card className="border-slate-200 rounded-2xl overflow-hidden">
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
                                    className="w-32 h-8 text-xs border-slate-200 dark:border-border focus-visible:ring-1 focus-visible:ring-slate-300 transition-all"
                                />
                            </div>
                            <CostInput label="Valor" value={data.inmetro_value || 0} onChange={(v) => update('inmetro_value', v)} />
                        </CardContent>
                    </Card>

                    <Card className="border-slate-200 rounded-2xl overflow-hidden">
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

                    <Card className="border-slate-200 rounded-2xl overflow-hidden">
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

                </div>
            </div>
        </div>
    );
}
