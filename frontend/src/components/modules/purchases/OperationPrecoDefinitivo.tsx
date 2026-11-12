'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Trash2, Plus } from 'lucide-react';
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
            <Label className="text-xs font-medium text-zinc-600 dark:text-zinc-400 whitespace-nowrap">{label}</Label>
            <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-zinc-400 dark:text-zinc-500 font-mono">R$</span>
                <Input
                    type="text"
                    value={local}
                    placeholder="0,00"
                    onChange={handleChange}
                    onFocus={() => setIsFocused(true)}
                    onBlur={handleBlur}
                    className="w-32 h-8 text-right font-mono tabular-nums text-xs"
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
            <Card className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs overflow-hidden">
                <CardContent className="p-5 flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                        <div className="flex items-center gap-2">
                            <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Total do Container</p>
                            <Badge variant="emerald" size="xs" dot>Consolidado</Badge>
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Soma de todos os custos definitivos</p>
                    </div>
                    <div className="flex items-center gap-4">
                        <PdfUploader onExtractionSuccess={handleExtractionSuccess} />
                        <p className="text-2xl font-semibold text-emerald-700 dark:text-emerald-400 font-mono tracking-tight tabular-nums">
                            R$ {fmt(grandTotal)}
                        </p>
                    </div>
                </CardContent>
            </Card>

            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {/* Custos Dinâmicos */}
                <div className="md:col-span-2 space-y-4">
                    <Card className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs overflow-hidden h-full">
                        <CardHeader className="px-5 py-3.5 border-b border-zinc-200/70 dark:border-zinc-800/70">
                            <div className="flex items-center justify-between">
                                <CardTitle className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Custos do Fechamento</CardTitle>
                                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400 font-mono tabular-nums">R$ {fmt(dynamicTotal)}</span>
                            </div>
                        </CardHeader>
                        <CardContent className="p-5 space-y-3.5">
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
                                        className="w-full sm:w-1/2 h-8 text-xs"
                                    />
                                    <div className="relative w-full sm:w-1/3">
                                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500 text-[11px] font-mono">R$</span>
                                        <Input
                                            type="number"
                                            value={value === 0 ? '' : value}
                                            onChange={(e) => {
                                                const newDict = { ...data.dynamic_costs, [key]: Number(e.target.value) };
                                                setData({ ...data, dynamic_costs: newDict });
                                            }}
                                            onFocus={(e) => e.target.select()}
                                            className="w-full h-8 pl-8 pr-3 text-xs text-right font-mono tabular-nums"
                                            step="0.01"
                                            placeholder="0.00"
                                        />
                                    </div>
                                    <Button 
                                        variant="ghost" 
                                        size="icon"
                                        className="h-8 w-8 text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10"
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
                                className="w-full h-8 border-dashed text-xs text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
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
                    <Card className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs overflow-hidden">
                        <CardHeader className="px-5 py-3.5 border-b border-zinc-200/70 dark:border-zinc-800/70">
                            <div className="flex items-center justify-between">
                                <CardTitle className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">INMETRO</CardTitle>
                                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400 font-mono tabular-nums">R$ {fmt(inmetroTotal)}</span>
                            </div>
                        </CardHeader>
                        <CardContent className="p-5 space-y-2">
                            <div className="flex items-center justify-between gap-4 py-1.5">
                                <Label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Entidade</Label>
                                <Input
                                    type="text"
                                    value={data.inmetro_name || ''}
                                    onChange={(e) => update('inmetro_name', e.target.value)}
                                    placeholder="Nome..."
                                    className="w-32 h-8 text-xs"
                                />
                            </div>
                            <CostInput label="Valor" value={data.inmetro_value || 0} onChange={(v) => update('inmetro_value', v)} />
                        </CardContent>
                    </Card>

                    <Card className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs overflow-hidden">
                        <CardHeader className="px-5 py-3.5 border-b border-zinc-200/70 dark:border-zinc-800/70">
                            <div className="flex items-center justify-between">
                                <CardTitle className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Taxas</CardTitle>
                                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400 font-mono tabular-nums">R$ {fmt(taxasTotal)}</span>
                            </div>
                        </CardHeader>
                        <CardContent className="p-5 space-y-0.5">
                            <CostInput label="Recebimento Lisa" value={data.recebimento_lisa || 0} onChange={(v) => update('recebimento_lisa', v)} />
                            <CostInput label="Inspeção QIMA" value={data.inspecao_qima || 0} onChange={(v) => update('inspecao_qima', v)} />
                        </CardContent>
                    </Card>

                    <Card className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs overflow-hidden">
                        <CardHeader className="px-5 py-3.5 border-b border-zinc-200/70 dark:border-zinc-800/70">
                            <div className="flex items-center justify-between">
                                <CardTitle className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Produtos</CardTitle>
                                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400 font-mono tabular-nums">R$ {fmt(produtosTotal)}</span>
                            </div>
                        </CardHeader>
                        <CardContent className="p-5 space-y-0.5">
                            <CostInput label="PI" value={data.produtos_pi || 0} onChange={(v) => update('produtos_pi', v)} />
                            <CostInput label="Mold" value={data.produtos_mold || 0} onChange={(v) => update('produtos_mold', v)} />
                        </CardContent>
                    </Card>

                </div>
            </div>
        </div>
    );
}
