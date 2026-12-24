'use client';

import { useEffect, useState } from 'react';
import {
    ChevronRight,
    Info,
    Landmark,
    Loader2,
    Save,
    Ship,
    Wallet,
} from 'lucide-react';
import type { ImportOperation } from '@/api/purchase';
import { Input } from '@/components/ui/input';
import { FinanceDonutCard } from '@/features/compras/aurora/FinanceDonutCard';
import styles from '@/features/compras/aurora/planning-tabs.module.css';
import { cn } from '@/lib/utils';
import {
    buildOperationInstallments,
    LOCAL_ASSUMPTION_BADGE,
    LOCAL_ASSUMPTIONS_NOTE,
    type OperationInstallment,
    type OperationInstallmentId,
} from './operation-presentation';

interface Props {
    operation: ImportOperation;
    onUpdate: (data: Partial<ImportOperation>) => void;
    onSaveFinanceiro?: () => void;
    savingFinanceiro?: boolean;
    onOpenVoyage?: () => void;
    onOpenClosing?: () => void;
}

type InstallmentDateField =
    | 'date_primeiro_pagamento'
    | 'date_segundo_pagamento'
    | 'date_nacionalizacao';

interface PaymentRow {
    id: OperationInstallmentId;
    title: string;
    installment: OperationInstallment;
    icon: typeof Wallet;
    toneClass: string | undefined;
    dateValue: string;
    percentValue?: number;
    percentLabel?: string;
    onPercentChange?: (raw: string) => void;
    onDateChange: (value: string) => void;
}

const PT_MONTHS_SHORT = [
    'Jan',
    'Fev',
    'Mar',
    'Abr',
    'Mai',
    'Jun',
    'Jul',
    'Ago',
    'Set',
    'Out',
    'Nov',
    'Dez',
] as const;

const fmtBrl = (v: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);

const fmtUsd = (v: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'USD' }).format(v);

const TACTILE_TRANSITION = {
    transition: 'transform 180ms cubic-bezier(0.22,1,0.36,1), background-color 180ms cubic-bezier(0.22,1,0.36,1), color 180ms cubic-bezier(0.22,1,0.36,1), border-color 180ms cubic-bezier(0.22,1,0.36,1), box-shadow 180ms cubic-bezier(0.22,1,0.36,1), opacity 180ms cubic-bezier(0.22,1,0.36,1)',
} as const;

function clampPercentInput(raw: string): number {
    let value = Number(raw);
    if (!Number.isFinite(value) || value < 0) value = 0;
    if (value > 100) value = 100;
    return value;
}

function formatSharePercent(value: number): string {
    const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
    try {
        return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(safe);
    } catch {
        return String(Math.round(safe * 10) / 10).replace('.', ',');
    }
}

/**
 * Base editorial `Semana de 07/Set · 2026` derivada da data prevista da parcela.
 * Retorna `null` quando a data não foi informada, para não inventar semana.
 */
function formatWeekDateLabel(value: string | null | undefined): string | null {
    const dateOnly = value?.slice(0, 10);
    if (!dateOnly || !/^\d{4}-\d{2}-\d{2}$/.test(dateOnly)) return null;
    const [year, month, day] = dateOnly.split('-');
    const monthIndex = Number(month) - 1;
    if (!Number.isInteger(monthIndex) || monthIndex < 0 || monthIndex > 11) return null;
    return `${day}/${PT_MONTHS_SHORT[monthIndex]} · ${year}`;
}

type RawPaymentRecord = Record<string, unknown>;

function asRecord(value: unknown): RawPaymentRecord | null {
    return value && typeof value === 'object' && !Array.isArray(value)
        ? (value as RawPaymentRecord)
        : null;
}

function normalizedText(value: unknown): string {
    if (typeof value !== 'string') return '';
    return value
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
}

const INSTALLMENT_ID_ALIASES: Record<OperationInstallmentId, ReadonlyArray<string>> = {
    first: ['first', '1', 'signal', 'signal_30', 'signal30', 'sinal', 'parcela_1', 'p1'],
    second: ['second', '2', 'shipping', 'shipping_70', 'shipping70', 'embarque', 'parcela_2', 'p2'],
    nationalization: [
        'nationalization',
        '3',
        'nationalization_brl',
        'desembaraco',
        'nacionalizacao',
        'third',
        'parcela_3',
        'p3',
        'broker',
    ],
};

function paymentMatchesInstallment(
    record: RawPaymentRecord,
    id: OperationInstallmentId,
    index: number,
): boolean {
    const rawId = normalizedText(record.id ?? record.key ?? record.type ?? record.kind);
    if (rawId && INSTALLMENT_ID_ALIASES[id].includes(rawId)) return true;

    const rawLabel = normalizedText(
        record.label ?? record.name ?? record.title ?? record.stage ?? record.etapa ?? record.parcela,
    );
    if (rawLabel) {
        if (id === 'first' && rawLabel.includes('sinal')) return true;
        if (id === 'second' && rawLabel.includes('embarque')) return true;
        if (
            id === 'nationalization' &&
            (rawLabel.includes('desembarac') ||
                rawLabel.includes('nacionalizac') ||
                rawLabel.includes('nationalization'))
        ) {
            return true;
        }
    }

    const rawIndex = Number(record.index ?? record.order);
    return Number.isInteger(rawIndex) && rawIndex === index;
}

function readPaidFlag(record: RawPaymentRecord): boolean | null {
    const rawStatus =
        record.status ?? record.situacao ?? record.payment_status ?? record.paymentStatus;
    if (typeof rawStatus === 'string') {
        const status = normalizedText(rawStatus);
        if (
            ['paid', 'pago', 'paga', 'settled', 'liquidado', 'concluido', 'confirmed', 'confirmado'].includes(
                status,
            )
        ) {
            return true;
        }
        if (status) return false;
    }

    for (const key of ['paid', 'is_paid', 'isPaid', 'pago', 'isPago', 'confirmed', 'confirmado']) {
        const value = record[key];
        if (typeof value === 'boolean') return value;
    }

    return null;
}

/**
 * O contrato de `ImportOperation` não guarda confirmação de pagamento; apenas
 * datas previstas. Por isso uma parcela só é marcada como paga quando existe
 * um status explícito de pagamento nos lançamentos brutos da operação. Sem
 * essa evidência, a parcela permanece `Agendado`. Se `payments` trouxer
 * registros com status (ex.: `status: "paid"`), eles são respeitados.
 */
function resolveInstallmentPaid(
    operation: ImportOperation,
    id: OperationInstallmentId,
    index: number,
): boolean {
    const rawPayments = (operation as unknown as { payments?: unknown }).payments;
    if (!Array.isArray(rawPayments)) return false;

    const records = rawPayments
        .map(asRecord)
        .filter((record): record is RawPaymentRecord => record !== null);
    if (records.length === 0) return false;

    const matched = records.find((record) => paymentMatchesInstallment(record, id, index));
    const record = matched ?? records[index];
    if (!record) return false;

    return readPaidFlag(record) === true;
}

export function OperationFinanceiro({
    operation,
    onUpdate,
    onSaveFinanceiro,
    savingFinanceiro = false,
    onOpenVoyage,
    onOpenClosing,
}: Props) {
    const [pctPrimeiro, setPctPrimeiro] = useState<number>(operation.financeiro_pct_primeiro ?? 100);
    const [pctSegundo, setPctSegundo] = useState<number>(operation.financeiro_pct_segundo ?? 0);
    const [datePrimeiro, setDatePrimeiro] = useState<string>(
        operation.date_primeiro_pagamento ? operation.date_primeiro_pagamento.split('T')[0] : '',
    );
    const [dateSegundo, setDateSegundo] = useState<string>(
        operation.date_segundo_pagamento ? operation.date_segundo_pagamento.split('T')[0] : '',
    );
    const [dateNacionalizacao, setDateNacionalizacao] = useState<string>(
        operation.date_nacionalizacao ? operation.date_nacionalizacao.split('T')[0] : '',
    );
    const [expandedPayment, setExpandedPayment] = useState<OperationInstallmentId | null>(null);
    const [isDirty, setIsDirty] = useState(false);

    useEffect(() => {
        setPctPrimeiro(operation.financeiro_pct_primeiro ?? 100);
        setPctSegundo(operation.financeiro_pct_segundo ?? 0);
        setDatePrimeiro(
            operation.date_primeiro_pagamento ? operation.date_primeiro_pagamento.split('T')[0] : '',
        );
        setDateSegundo(
            operation.date_segundo_pagamento ? operation.date_segundo_pagamento.split('T')[0] : '',
        );
        setDateNacionalizacao(
            operation.date_nacionalizacao ? operation.date_nacionalizacao.split('T')[0] : '',
        );
    }, [operation]);

    const [syncedOperationId, setSyncedOperationId] = useState(operation.id);
    if (syncedOperationId !== operation.id) {
        setSyncedOperationId(operation.id);
        setIsDirty(false);
        setExpandedPayment(null);
    }

    const [wasSaving, setWasSaving] = useState(savingFinanceiro);
    if (wasSaving !== savingFinanceiro) {
        setWasSaving(savingFinanceiro);
        if (wasSaving && !savingFinanceiro) {
            setIsDirty(false);
        }
    }

    const handleChange = (fields: Partial<ImportOperation>) => {
        setIsDirty(true);
        onUpdate(fields);
    };

    const handlePctPrimeiroChange = (raw: string) => {
        const value = clampPercentInput(raw);
        const complement = 100 - value;
        setPctPrimeiro(value);
        setPctSegundo(complement);
        handleChange({ financeiro_pct_primeiro: value, financeiro_pct_segundo: complement });
    };

    const handlePctSegundoChange = (raw: string) => {
        const value = clampPercentInput(raw);
        const complement = 100 - value;
        setPctSegundo(value);
        setPctPrimeiro(complement);
        handleChange({ financeiro_pct_segundo: value, financeiro_pct_primeiro: complement });
    };

    const handleDateChange = (field: InstallmentDateField, value: string) => {
        if (field === 'date_primeiro_pagamento') setDatePrimeiro(value);
        if (field === 'date_segundo_pagamento') setDateSegundo(value);
        if (field === 'date_nacionalizacao') setDateNacionalizacao(value);

        const payload: Partial<ImportOperation> = {};
        payload[field] = value ? new Date(value).toISOString() : null;
        handleChange(payload);
    };

    const installments = buildOperationInstallments({
        ...operation,
        financeiro_pct_primeiro: pctPrimeiro,
        financeiro_pct_segundo: pctSegundo,
        date_primeiro_pagamento: datePrimeiro || null,
        date_segundo_pagamento: dateSegundo || null,
        date_nacionalizacao: dateNacionalizacao || null,
    });
    const primeiroPagamento = installments[0];
    const segundoPagamento = installments[1];
    const nacionalizacaoParcela = installments[2];

    // Percentuais reais de sinal/embarque em relação ao total pago em moeda
    // estrangeira (não o recorte interno da PI), evitando rótulos "100%" e "0%"
    // quando o sinal representa, por exemplo, 30% do FOB.
    const firstUsd = primeiroPagamento.amountUsd ?? 0;
    const secondUsd = segundoPagamento.amountUsd ?? 0;
    const foreignPaymentsTotal = firstUsd + secondUsd;
    const signalSharePct =
        foreignPaymentsTotal > 0 ? (firstUsd / foreignPaymentsTotal) * 100 : pctPrimeiro;
    const shippingSharePct =
        foreignPaymentsTotal > 0 ? (secondUsd / foreignPaymentsTotal) * 100 : pctSegundo;

    const paymentRows: PaymentRow[] = [
        {
            id: 'first',
            title: `${formatSharePercent(signalSharePct)}% Sinal`,
            installment: primeiroPagamento,
            icon: Wallet,
            toneClass: styles.paymentIconPurple,
            dateValue: datePrimeiro,
            percentValue: pctPrimeiro,
            percentLabel: 'da PI',
            onPercentChange: handlePctPrimeiroChange,
            onDateChange: (value) => handleDateChange('date_primeiro_pagamento', value),
        },
        {
            id: 'second',
            title: `${formatSharePercent(shippingSharePct)}% Embarque`,
            installment: segundoPagamento,
            icon: Ship,
            toneClass: styles.paymentIconAmber,
            dateValue: dateSegundo,
            percentValue: pctSegundo,
            percentLabel: 'da PI + Mold',
            onPercentChange: handlePctSegundoChange,
            onDateChange: (value) => handleDateChange('date_segundo_pagamento', value),
        },
        {
            id: 'nationalization',
            title: 'Desembaraço',
            installment: nacionalizacaoParcela,
            icon: Landmark,
            toneClass: styles.paymentIconTeal,
            dateValue: dateNacionalizacao,
            onDateChange: (value) => handleDateChange('date_nacionalizacao', value),
        },
    ];

    const paidById: Record<OperationInstallmentId, boolean> = {
        first: resolveInstallmentPaid(operation, 'first', 0),
        second: resolveInstallmentPaid(operation, 'second', 1),
        nationalization: resolveInstallmentPaid(operation, 'nationalization', 2),
    };

    const totalBrl = installments.reduce((sum, installment) => sum + installment.amountBrl, 0);
    const paidBrl = installments.reduce(
        (sum, installment) =>
            paidById[installment.id] ? sum + installment.amountBrl : sum,
        0,
    );
    const remainingBrl = totalBrl - paidBrl;

    return (
        <div className="mx-auto w-full max-w-[1480px] font-sans animate-in fade-in slide-in-from-bottom-2 duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:animate-none">
            <div className={styles.financeLayout}>
                <section className="min-w-0">
                    <div className={cn(styles.sectionTop, 'flex-wrap')}>
                        <div className="flex min-w-0 items-center gap-2.5">
                            <h3 className={styles.sectionHeading}>Agenda de pagamentos</h3>
                            <span className={styles.countPill}>{paymentRows.length}</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                            {onOpenVoyage && (
                                <button
                                    type="button"
                                    onClick={onOpenVoyage}
                                    style={TACTILE_TRANSITION}
                                    className={cn(styles.inlineLink, 'group motion-safe:active:scale-[0.97]')}
                                >
                                    Embarque <span aria-hidden="true" className="inline-block transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5 motion-reduce:transform-none">↗</span>
                                </button>
                            )}
                            {onSaveFinanceiro && isDirty && (
                                <button
                                    type="button"
                                    onClick={onSaveFinanceiro}
                                    disabled={savingFinanceiro}
                                    className="inline-flex h-8 max-sm:h-10 items-center gap-1.5 rounded-lg bg-[#7753d9] px-3 text-xs font-semibold text-white transition-[background-color,transform,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#6845c4] motion-safe:animate-enter-smooth motion-safe:active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#8b6ee6] dark:hover:bg-[#9b82ee] motion-reduce:animate-none motion-reduce:transform-none"
                                >
                                    {savingFinanceiro ? (
                                        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                                    ) : (
                                        <Save className="size-3.5" aria-hidden="true" />
                                    )}
                                    <span>{savingFinanceiro ? 'Salvando...' : 'Salvar financeiro'}</span>
                                </button>
                            )}
                        </div>
                    </div>

                    <div className={styles.paymentList}>
                        {paymentRows.map((row) => {
                            const Icon = row.icon;
                            const isOpen = expandedPayment === row.id;
                            const isPaid = paidById[row.id];
                            const editorId = `payment-editor-${row.id}`;
                            const weekDateLabel = formatWeekDateLabel(row.installment.date);

                            return (
                                <div key={row.id}>
                                    <button
                                        type="button"
                                        aria-expanded={isOpen}
                                        aria-controls={editorId}
                                        onClick={() => setExpandedPayment(isOpen ? null : row.id)}
                                        style={TACTILE_TRANSITION}
                                        className={cn(styles.paymentRow, 'group motion-safe:active:scale-[0.997]')}
                                    >
                                        <span className={cn(styles.paymentIcon, row.toneClass, 'transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:scale-105 motion-reduce:transform-none')}>
                                            <Icon size={19} aria-hidden="true" />
                                        </span>

                                        <span className={styles.paymentMeta}>
                                            <b className="transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]">{row.title}</b>
                                            <small>
                                                {weekDateLabel
                                                    ? `Semana de ${weekDateLabel}`
                                                    : 'Semana sem data prevista'}
                                            </small>
                                        </span>

                                        <span
                                            className={cn(
                                                styles.paymentStatus,
                                                'transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]',
                                                isPaid
                                                    ? styles.paymentStatusPaid
                                                    : styles.paymentStatusScheduled,
                                            )}
                                        >
                                            {isPaid ? 'Pago' : 'Agendado'}
                                        </span>

                                        <span className={styles.paymentRight}>
                                            <b className="transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]">{fmtBrl(row.installment.amountBrl)}</b>
                                            <small>
                                                {row.installment.amountUsd != null
                                                    ? fmtUsd(row.installment.amountUsd)
                                                    : '—'}
                                            </small>
                                        </span>

                                        <ChevronRight
                                            className={cn(
                                                'size-4 shrink-0 text-[#a29db0] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none dark:text-[#8f88a6]',
                                                isOpen && 'rotate-90',
                                            )}
                                            aria-hidden="true"
                                        />
                                    </button>

                                    <div
                                        id={editorId}
                                        aria-hidden={!isOpen}
                                        inert={!isOpen}
                                        className={cn(
                                            'grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
                                            isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
                                        )}
                                    >
                                        <div className="min-h-0 overflow-hidden">
                                            <div className="mb-4 grid grid-cols-1 gap-3 rounded-xl border border-[#eae8ee] bg-[#fcfbfd] p-3 dark:border-[#2a2736] dark:bg-white/[0.02] sm:ml-[54px] sm:grid-cols-2">
                                                {row.percentValue != null && row.onPercentChange && (
                                                    <label className="grid gap-1.5">
                                                        <span className="text-[11px] font-medium text-[#736f7e] dark:text-[#b1abc0]">
                                                            Percentual
                                                            {row.percentLabel ? ` · ${row.percentLabel}` : ''}
                                                        </span>
                                                        <span className="relative flex items-center">
                                                            <Input
                                                                type="number"
                                                                min="0"
                                                                max="100"
                                                                step="0.1"
                                                                value={row.percentValue}
                                                                onChange={(e) =>
                                                                    row.onPercentChange?.(e.target.value)
                                                                }
                                                                className="h-9 w-full rounded-lg border-[#eae8ee] bg-white px-3 pr-8 text-xs font-mono tabular-nums text-[#24212e] transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none dark:border-[#2a2736] dark:bg-white/[0.03] dark:text-[#f1edf9]"
                                                            />
                                                            <span className="pointer-events-none absolute right-3 text-[11px] font-medium text-[#8a8696] dark:text-[#a099b4]">
                                                                %
                                                            </span>
                                                        </span>
                                                    </label>
                                                )}

                                                <label className="grid gap-1.5">
                                                    <span className="text-[11px] font-medium text-[#736f7e] dark:text-[#b1abc0]">
                                                        Data prevista
                                                    </span>
                                                    <Input
                                                        type="date"
                                                        value={row.dateValue}
                                                        onChange={(e) => row.onDateChange(e.target.value)}
                                                        className="h-9 w-full rounded-lg border-[#eae8ee] bg-white px-3 text-xs font-mono tabular-nums text-[#24212e] transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none dark:border-[#2a2736] dark:bg-white/[0.03] dark:text-[#f1edf9]"
                                                    />
                                                </label>

                                                <p className="text-[11px] leading-relaxed text-[#8a8696] dark:text-[#a099b4] sm:col-span-2">
                                                    Base: {row.installment.basisLabel} · Semana do caixa:{' '}
                                                    {row.installment.cashWeek != null
                                                        ? `Semana ${row.installment.cashWeek}`
                                                        : 'sem data'}{' '}
                                                    · {LOCAL_ASSUMPTION_BADGE}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    <div className={styles.infoNote}>
                        <Info className="size-3.5 shrink-0 text-[#7753d9]/70 dark:text-[#b095ff]/70" />
                        <p>{LOCAL_ASSUMPTIONS_NOTE}</p>
                    </div>
                </section>

                <div className="min-w-0">
                    <FinanceDonutCard
                        paidBrl={paidBrl}
                        remainingBrl={remainingBrl}
                        totalBrl={totalBrl}
                        onCompareClosing={onOpenClosing}
                    />
                </div>
            </div>
        </div>
    );
}
