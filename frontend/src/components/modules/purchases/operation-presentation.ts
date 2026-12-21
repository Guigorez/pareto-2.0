import type { ImportOperation, PurchaseItem } from '@/api/purchase';

/**
 * Apresentação de parcelas, caixa e anexos de uma operação de compra.
 *
 * As parcelas são derivadas apenas dos campos existentes em `ImportOperation`
 * (percentuais, datas e totais dos itens). O contrato não expõe conta ou caixa
 * pagador; por isso a origem é sempre marcada como premissa local.
 */

export type OperationInstallmentId = 'first' | 'second' | 'nationalization';

export interface OperationInstallment {
    id: OperationInstallmentId;
    label: string;
    basisLabel: string;
    percent: number | null;
    amountUsd: number | null;
    amountBrl: number;
    date: string | null;
    /** Semana do mês usada pela previsão de caixa (1 a 4). */
    cashWeek: number | null;
    cashOrigin: string;
    isLocalAssumption: boolean;
}

export const CASH_ORIGIN_UNKNOWN = 'Não informada no contrato';
export const LOCAL_ASSUMPTION_BADGE = 'Premissa local';
export const LOCAL_ASSUMPTIONS_NOTE =
    'Valores, semanas e origem do caixa são premissas locais calculadas com os dados da operação. Não substituem a confirmação de pagamento nem o vínculo com uma conta de caixa.';

type OperationInstallmentSource = Pick<
    ImportOperation,
    | 'containers'
    | 'items'
    | 'exchange_rate'
    | 'financeiro_pct_primeiro'
    | 'financeiro_pct_segundo'
    | 'date_primeiro_pagamento'
    | 'date_segundo_pagamento'
    | 'date_nacionalizacao'
>;

const DOCUMENT_TYPE_LABELS: Record<string, string> = {
    proforma: 'Proforma Invoice (PI)',
    pi: 'Proforma Invoice (PI)',
    'proforma-mold': 'Proforma Mold (70%)',
    mold: 'Proforma Mold (70%)',
    'packing-list': 'Packing List (PL)',
    pl: 'Packing List (PL)',
    'commercial-invoice': 'Commercial Invoice (CI)',
    ci: 'Commercial Invoice (CI)',
    bl: 'Bill of Lading (BL)',
    'bill-of-lading': 'Bill of Lading (BL)',
    di: 'DI / Desembaraço',
};

function toFiniteNumber(value: number | null | undefined): number {
    return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

export function getOperationItems(
    operation: Pick<ImportOperation, 'containers' | 'items'>,
): PurchaseItem[] {
    const fromContainers = (operation.containers ?? []).flatMap(
        (container) => container.items ?? [],
    );
    if (fromContainers.length > 0) return fromContainers;
    return operation.items ?? [];
}

export function getCashWeekIndex(day: number): number | null {
    if (!Number.isFinite(day) || day < 1 || day > 31) return null;
    if (day <= 7) return 1;
    if (day <= 14) return 2;
    if (day <= 21) return 3;
    return 4;
}

export function getCashWeekFromDate(value: string | null | undefined): number | null {
    if (!value) return null;

    const isoDate = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
    if (isoDate) {
        return getCashWeekIndex(Number(isoDate[3]));
    }

    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return null;
    return getCashWeekIndex(parsed.getDate());
}

export function buildOperationInstallments(
    operation: OperationInstallmentSource,
): OperationInstallment[] {
    const items = getOperationItems(operation);
    const productsPi = items.reduce((sum, item) => sum + toFiniteNumber(item.fob_30_percent), 0);
    const mold = items.reduce((sum, item) => sum + toFiniteNumber(item.fob_70_percent), 0);
    const realTotalBrl = items.reduce(
        (sum, item) => sum + toFiniteNumber(item.real_total_import_cost),
        0,
    );

    const exchangeRate = toFiniteNumber(operation.exchange_rate) || 1;
    const firstPercent = toFiniteNumber(operation.financeiro_pct_primeiro ?? 100);
    const secondPercent = toFiniteNumber(operation.financeiro_pct_segundo ?? 0);

    const firstUsd = productsPi * (firstPercent / 100);
    const secondUsd = productsPi * (secondPercent / 100) + mold;
    const nationalizationBrl = realTotalBrl - (productsPi + mold) * exchangeRate;

    return [
        {
            id: 'first',
            label: '1º pagamento',
            basisLabel: 'PI',
            percent: firstPercent,
            amountUsd: firstUsd,
            amountBrl: firstUsd * exchangeRate,
            date: operation.date_primeiro_pagamento ?? null,
            cashWeek: getCashWeekFromDate(operation.date_primeiro_pagamento),
            cashOrigin: CASH_ORIGIN_UNKNOWN,
            isLocalAssumption: true,
        },
        {
            id: 'second',
            label: '2º pagamento',
            basisLabel: 'PI + Mold',
            percent: secondPercent,
            amountUsd: secondUsd,
            amountBrl: secondUsd * exchangeRate,
            date: operation.date_segundo_pagamento ?? null,
            cashWeek: getCashWeekFromDate(operation.date_segundo_pagamento),
            cashOrigin: CASH_ORIGIN_UNKNOWN,
            isLocalAssumption: true,
        },
        {
            id: 'nationalization',
            label: 'Nacionalização',
            basisLabel: 'Custo real − pagamentos',
            percent: null,
            amountUsd: null,
            amountBrl: nationalizationBrl,
            date: operation.date_nacionalizacao ?? null,
            cashWeek: getCashWeekFromDate(operation.date_nacionalizacao),
            cashOrigin: CASH_ORIGIN_UNKNOWN,
            isLocalAssumption: true,
        },
    ];
}

export function getDocumentTypeLabel(docType: string): string {
    const normalized = docType.trim().toLowerCase();
    if (!normalized) return 'Outro documento';
    return DOCUMENT_TYPE_LABELS[normalized] ?? docType.trim();
}

export function resolveOperationDocumentUrl(
    fileUrl: string,
    baseApiUrl: string,
    origin: string,
): string {
    const trimmed = fileUrl.trim();
    if (!trimmed) return '';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;

    const normalizedOrigin = origin.replace(/\/+$/, '');
    const base = baseApiUrl.trim().replace(/\/+$/, '');

    if (trimmed.startsWith('/')) {
        if (/^https?:\/\//i.test(base)) {
            return `${new URL(base).origin}${trimmed}`;
        }
        return `${normalizedOrigin}${trimmed}`;
    }

    if (/^https?:\/\//i.test(base)) {
        return `${base}/${trimmed.replace(/^\/+/, '')}`;
    }

    const relativeBase = base.startsWith('/') ? base : `/${base}`;
    return `${normalizedOrigin}${relativeBase}/${trimmed.replace(/^\/+/, '')}`;
}
