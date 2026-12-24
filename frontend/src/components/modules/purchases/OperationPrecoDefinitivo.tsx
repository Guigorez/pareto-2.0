'use client';

import React, { useState, useEffect, useId } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ChevronDown, Info, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { getDefinitiveCosts, upsertDefinitiveCosts, DefinitiveCost, ImportOperation } from '@/api/purchase';
import { PdfUploader } from '@/components/modules/purchases/PdfUploader';
import { ClosingEmptyIllustration } from '@/features/compras/aurora/ClosingEmptyIllustration';
import { ClosingReceiptCard } from '@/features/compras/aurora/ClosingReceiptCard';
import styles from '@/features/compras/aurora/planning-tabs.module.css';
import { cn } from '@/lib/utils';

interface Props {
    operationId: number;
    operation?: ImportOperation;
    containerLabel?: string;
    forecastBrl?: number;
    totalUnits?: number;
    totalCbm?: number;
    onSaveDefinitive?: () => void;
    savingDefinitive?: boolean;
    onOpenPremissas?: () => void;
    onOpenFinanceiro?: () => void;
}

const fmt = (v: number) => {
    if (v === 0) return '';
    return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
};

const INPUT_CLASS =
    'border-[#eae8ee] bg-white focus-visible:border-[#7753d9] focus-visible:ring-[#7753d9]/20 dark:border-[#2a2736] dark:bg-[#131316]';

const TACTILE_TRANSITION = {
    transition: 'transform 180ms cubic-bezier(0.22,1,0.36,1), background-color 180ms cubic-bezier(0.22,1,0.36,1), color 180ms cubic-bezier(0.22,1,0.36,1), border-color 180ms cubic-bezier(0.22,1,0.36,1), box-shadow 180ms cubic-bezier(0.22,1,0.36,1), opacity 180ms cubic-bezier(0.22,1,0.36,1)',
} as const;

function CostInput({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
    const [local, setLocal] = useState(fmt(value));
    const [isFocused, setIsFocused] = useState(false);
    const inputId = useId();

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
            <Label htmlFor={inputId} className="text-xs font-medium text-zinc-600 dark:text-zinc-400 whitespace-nowrap">{label}</Label>
            <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-zinc-400 dark:text-zinc-500 font-mono">R$</span>
                <Input
                    id={inputId}
                    type="text"
                    inputMode="decimal"
                    value={local}
                    placeholder="0,00"
                    onChange={handleChange}
                    onFocus={() => setIsFocused(true)}
                    onBlur={handleBlur}
                    className={cn('w-28 h-8 text-right font-mono tabular-nums text-xs transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none', INPUT_CLASS)}
                />
            </div>
        </div>
    );
}

export function OperationPrecoDefinitivo({
    operationId,
    containerLabel,
    forecastBrl,
    totalUnits,
    totalCbm,
    onSaveDefinitive,
    savingDefinitive,
    onOpenPremissas,
    onOpenFinanceiro,
}: Props) {
    const [data, setData] = useState<DefinitiveCost | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [extrasOpen, setExtrasOpen] = useState<boolean | null>(null);
    const [fieldsOpened, setFieldsOpened] = useState(false);
    const inmetroNameId = useId();
    const extrasPanelId = useId();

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
        setFieldsOpened(true);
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

    function handleAddCost() {
        setData(prev => {
            if (!prev) return prev;
            const current = prev.dynamic_costs || {};
            let index = Object.keys(current).length + 1;
            let key = `Novo Custo ${index}`;
            while (key in current) {
                index += 1;
                key = `Novo Custo ${index}`;
            }
            return { ...prev, dynamic_costs: { ...current, [key]: 0 } };
        });
        setFieldsOpened(true);
    }

    if (loading) {
        return (
            <div className="mx-auto w-full max-w-[1480px] space-y-5 pt-4 animate-in fade-in duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:animate-none">
                <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
                    <div className="space-y-4">
                        <Skeleton className="h-8 w-52 rounded-lg" />
                        <Skeleton className="h-[260px] w-full rounded-2xl" />
                    </div>
                    <Skeleton className="h-[420px] w-full rounded-2xl" />
                </div>
            </div>
        );
    }

    if (!data) return null;

    // Calculate section totals
    const dynamicEntries = Object.entries(data.dynamic_costs || {});
    const dynamicTotal = Object.values(data.dynamic_costs || {}).reduce((acc, val) => acc + (Number(val) || 0), 0);
    const inmetroTotal = (data?.inmetro_value || 0);
    const taxasTotal = (data?.recebimento_lisa || 0) + (data?.inspecao_qima || 0);
    const produtosTotal = (data?.produtos_pi || 0) + (data?.produtos_mold || 0);
    const extrasTotal = inmetroTotal + taxasTotal + produtosTotal;
    const grandTotal = dynamicTotal + inmetroTotal + taxasTotal + produtosTotal;

    const hasFixedCosts = extrasTotal > 0;
    const extrasExpanded = extrasOpen ?? hasFixedCosts;
    const showWorkspace = dynamicEntries.length > 0 || hasFixedCosts || extrasExpanded || fieldsOpened;
    const hasActualCosts = grandTotal > 0 || dynamicEntries.length > 0;
    const isSaving = saving || Boolean(savingDefinitive);

    return (
        <div className="mx-auto w-full max-w-[1480px] animate-in fade-in slide-in-from-bottom-2 duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:animate-none">
            <div className={styles.closingLayout}>
                {/* Coluna esquerda: custos do fechamento */}
                <section className="min-w-0 motion-safe:animate-enter-smooth motion-reduce:animate-none">
                    <div className={styles.sectionTop}>
                        <div className="flex min-w-0 items-center gap-2.5">
                            <h3 className={styles.sectionHeading}>Custos do fechamento</h3>
                            <span className={styles.countPill}>{dynamicEntries.length}</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <PdfUploader onExtractionSuccess={handleExtractionSuccess} />
                            <button
                                type="button"
                                onClick={handleAddCost}
                                style={TACTILE_TRANSITION}
                                className={cn(styles.ghostAction, 'group motion-safe:active:scale-[0.97]')}
                            >
                                <Plus className="size-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:rotate-90 motion-reduce:transform-none" aria-hidden="true" />
                                <span>Adicionar</span>
                            </button>
                            {onSaveDefinitive ? (
                                <button
                                    type="button"
                                    onClick={onSaveDefinitive}
                                    disabled={isSaving}
                                    style={TACTILE_TRANSITION}
                                    className={cn(styles.primaryBtn, 'motion-safe:active:scale-[0.97]')}
                                >
                                    {isSaving ? (
                                        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                                    ) : (
                                        <Save className="size-3.5" aria-hidden="true" />
                                    )}
                                    <span>{isSaving ? 'Salvando...' : 'Salvar custos reais'}</span>
                                </button>
                            ) : null}
                        </div>
                    </div>

                    {!showWorkspace ? (
                        <div className={cn(styles.closingEmpty, 'motion-safe:animate-enter-smooth motion-reduce:animate-none')}>
                            <ClosingEmptyIllustration />
                            <b>Como deseja começar?</b>
                            <p>Adicione custos individualmente ou importe o extrato em PDF do despachante.</p>
                            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                                <button
                                    type="button"
                                    onClick={handleAddCost}
                                    style={TACTILE_TRANSITION}
                                    className={cn(styles.primaryBtn, 'group motion-safe:active:scale-[0.97]')}
                                >
                                    <Plus className="size-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:rotate-90 motion-reduce:transform-none" aria-hidden="true" />
                                    <span>Adicionar custo</span>
                                </button>
                                <PdfUploader onExtractionSuccess={handleExtractionSuccess} />
                            </div>
                        </div>
                    ) : (
                        <div className={styles.closingList}>
                            {dynamicEntries.map(([key, value], idx) => (
                                <div key={idx} className={cn(styles.closingRow, 'group motion-safe:animate-enter-smooth motion-reduce:animate-none')}>
                                    <Input
                                        value={key}
                                        aria-label="Nome do custo"
                                        onChange={(e) => {
                                            const newKey = e.target.value;
                                            setData(prev => {
                                                if (!prev) return prev;
                                                const newDict = { ...(prev.dynamic_costs || {}) };
                                                delete newDict[key];
                                                newDict[newKey] = value;
                                                return { ...prev, dynamic_costs: newDict };
                                            });
                                        }}
                                        placeholder="Nome do Custo"
                                        className="!border-transparent !bg-transparent !px-1 !text-left !shadow-none transition-[border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:!border-[#7753d9] motion-reduce:transition-none"
                                    />
                                    <div className="relative w-full">
                                        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-zinc-400 dark:text-zinc-500">
                                            R$
                                        </span>
                                        <Input
                                            type="number"
                                            aria-label={`Valor de ${key}`}
                                            value={value === 0 ? '' : value}
                                            onChange={(e) => {
                                                const nextValue = Number(e.target.value);
                                                setData(prev => {
                                                    if (!prev) return prev;
                                                    return {
                                                        ...prev,
                                                        dynamic_costs: { ...(prev.dynamic_costs || {}), [key]: nextValue },
                                                    };
                                                });
                                            }}
                                            onFocus={(e) => e.target.select()}
                                            className="!pl-8 font-mono text-xs tabular-nums transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                                            step="0.01"
                                            placeholder="0,00"
                                        />
                                    </div>
                                    <button
                                        type="button"
                                        aria-label={`Remover ${key}`}
                                        className="transition-[color,background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:!text-rose-600 motion-safe:active:scale-90 motion-reduce:transform-none dark:hover:!text-rose-400"
                                        onClick={() => {
                                            setData(prev => {
                                                if (!prev) return prev;
                                                const newDict = { ...(prev.dynamic_costs || {}) };
                                                delete newDict[key];
                                                return { ...prev, dynamic_costs: newDict };
                                            });
                                        }}
                                    >
                                        <Trash2 className="size-4" aria-hidden="true" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Bloco expansível dos campos reais: INMETRO, Taxas e Produtos */}
                    <div className="overflow-hidden rounded-2xl border border-[#eae8ee] bg-white dark:border-[#2a2736] dark:bg-[#131316] transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none">
                        <button
                            type="button"
                            onClick={() => setExtrasOpen(!extrasExpanded)}
                            aria-expanded={extrasExpanded}
                            aria-controls={extrasPanelId}
                            className="group flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-zinc-50/80 motion-safe:active:scale-[0.997] motion-reduce:transform-none dark:hover:bg-white/[0.03]"
                        >
                            <span className="flex min-w-0 items-center gap-2">
                                <ChevronDown
                                    className={cn('size-4 shrink-0 text-zinc-400 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:text-zinc-600 motion-reduce:transition-none dark:group-hover:text-zinc-300', extrasExpanded && 'rotate-180')}
                                    aria-hidden="true"
                                />
                                <span className="truncate text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                                    INMETRO, taxas e produtos
                                </span>
                            </span>
                            <span className="shrink-0 font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                                R$ {fmt(extrasTotal)}
                            </span>
                        </button>

                        <div
                            id={extrasPanelId}
                            aria-hidden={!extrasExpanded}
                            inert={!extrasExpanded}
                            className={cn(
                                'grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
                                extrasExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
                            )}
                        >
                            <div className="min-h-0 overflow-hidden">
                                <div className="grid gap-4 border-t border-[#eae8ee] p-4 dark:border-[#2a2736] md:grid-cols-3">
                                    <div className="min-w-0 space-y-1">
                                        <div className="flex items-center justify-between gap-2 pb-1">
                                            <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">INMETRO</h4>
                                            <span className="font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                                                R$ {fmt(inmetroTotal)}
                                            </span>
                                        </div>
                                        <div className="flex items-center justify-between gap-4 py-1.5">
                                            <Label htmlFor={inmetroNameId} className="whitespace-nowrap text-xs font-medium text-zinc-600 dark:text-zinc-400">
                                                Entidade
                                            </Label>
                                            <Input
                                                id={inmetroNameId}
                                                type="text"
                                                value={data.inmetro_name || ''}
                                                onChange={(e) => update('inmetro_name', e.target.value)}
                                                placeholder="Nome..."
                                                className={cn('h-8 w-28 text-xs transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none', INPUT_CLASS)}
                                            />
                                        </div>
                                        <CostInput label="Valor" value={data.inmetro_value || 0} onChange={(v) => update('inmetro_value', v)} />
                                    </div>

                                    <div className="min-w-0 space-y-1">
                                        <div className="flex items-center justify-between gap-2 pb-1">
                                            <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Taxas</h4>
                                            <span className="font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                                                R$ {fmt(taxasTotal)}
                                            </span>
                                        </div>
                                        <CostInput label="Recebimento Lisa" value={data.recebimento_lisa || 0} onChange={(v) => update('recebimento_lisa', v)} />
                                        <CostInput label="Inspeção QIMA" value={data.inspecao_qima || 0} onChange={(v) => update('inspecao_qima', v)} />
                                    </div>

                                    <div className="min-w-0 space-y-1">
                                        <div className="flex items-center justify-between gap-2 pb-1">
                                            <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Produtos (DI/impostos)</h4>
                                            <span className="font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                                                R$ {fmt(produtosTotal)}
                                            </span>
                                        </div>
                                        <CostInput label="PI" value={data.produtos_pi || 0} onChange={(v) => update('produtos_pi', v)} />
                                        <CostInput label="Mold" value={data.produtos_mold || 0} onChange={(v) => update('produtos_mold', v)} />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div>
                        {(onOpenPremissas || onOpenFinanceiro) ? (
                            <div className={styles.closingLinks}>
                                {onOpenPremissas ? (
                                    <button
                                        type="button"
                                        onClick={onOpenPremissas}
                                        style={TACTILE_TRANSITION}
                                        className={cn(styles.inlineLink, 'group motion-safe:active:scale-[0.97]')}
                                    >
                                        <span>Revisar premissas</span>
                                        <span aria-hidden="true" className="inline-block transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:translate-x-0.5 motion-reduce:transform-none">↗</span>
                                    </button>
                                ) : null}
                                {onOpenFinanceiro ? (
                                    <button
                                        type="button"
                                        onClick={onOpenFinanceiro}
                                        style={TACTILE_TRANSITION}
                                        className={cn(styles.inlineLink, 'group motion-safe:active:scale-[0.97]')}
                                    >
                                        <span>Conferir parcelas</span>
                                        <span aria-hidden="true" className="inline-block transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:translate-x-0.5 motion-reduce:transform-none">↗</span>
                                    </button>
                                ) : null}
                            </div>
                        ) : null}
                        <p className={styles.infoNote}>
                            <Info className="size-3.5" aria-hidden="true" />
                            <span>Os custos informados compõem o preço definitivo da operação e alimentam o comparativo do fechamento.</span>
                        </p>
                    </div>
                </section>

                {/* Coluna direita: recibo de fechamento */}
                <aside className="min-w-0 motion-safe:animate-enter-smooth motion-reduce:animate-none" style={{ animationDelay: '90ms' }}>
                    <ClosingReceiptCard
                        containerLabel={containerLabel || 'Operação'}
                        forecastBrl={forecastBrl ?? 0}
                        actualBrl={grandTotal}
                        hasActualCosts={hasActualCosts}
                        totalUnits={totalUnits ?? 0}
                        totalCbm={totalCbm ?? 0}
                    />
                </aside>
            </div>
        </div>
    );
}
