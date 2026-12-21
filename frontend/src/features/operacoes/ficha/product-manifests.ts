import type { ImportOperation } from '@/api/purchase';

export interface ProductManifestReceipt {
    id: string;
    operationId: number;
    shipment: string;
    route?: string;
    eta?: string;
    etaLabel: string;
    status: string;
    isInTransit: boolean;
    units: number;
    cbm: number | null;
    volume?: string;
}

export interface ProductManifestSummary {
    receipts: ProductManifestReceipt[];
    totalIncoming: number;
    nextArrival: ProductManifestReceipt | null;
}

const INACTIVE_OPERATION_STATUSES = new Set([
    'entregue',
    'delivered',
    'completed',
    'concluido',
    'cancelado',
    'cancelled',
]);

const etaFormatter = new Intl.DateTimeFormat('pt-BR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
});

const cbmFormatter = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

function foldText(value: string): string {
    return value
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
}

function normalizeSku(value: unknown): string {
    return typeof value === 'string' ? value.trim().toUpperCase() : '';
}

function toFiniteNumber(value: unknown): number {
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
    if (typeof value === 'string' && value.trim() !== '') {
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : 0;
    }
    return 0;
}

function toPositiveNumber(value: unknown): number {
    const parsed = toFiniteNumber(value);
    return parsed > 0 ? parsed : 0;
}

function cleanString(value: unknown): string {
    return typeof value === 'string' ? value.trim() : '';
}

function firstFilledString(...values: unknown[]): string | undefined {
    for (const value of values) {
        const cleaned = cleanString(value);
        if (cleaned) return cleaned;
    }
    return undefined;
}

function parseEtaDate(value: string | null | undefined): Date | null {
    if (!value) return null;
    const raw = value.trim();
    if (!raw) return null;

    const dateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
    if (dateOnly) {
        const parsed = new Date(
            Date.UTC(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3])),
        );
        return Number.isNaN(parsed.getTime()) ? null : parsed;
    }

    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatEtaLabel(value: string | undefined): string {
    if (!value) return '—';
    const parsed = parseEtaDate(value);
    if (!parsed) return '—';

    const parts = etaFormatter.formatToParts(parsed);
    const day = parts.find((part) => part.type === 'day')?.value;
    const month = parts.find((part) => part.type === 'month')?.value.replace(/\./g, '');
    const year = parts.find((part) => part.type === 'year')?.value;
    if (!day || !month || !year) return '—';
    return `${day} ${month} ${year}`;
}

function describeOperationStatus(status: unknown): { status: string; isInTransit: boolean } {
    const raw = cleanString(status);
    const normalized = foldText(raw);

    switch (normalized) {
        case 'negociacao':
            return { status: 'Negociação', isInTransit: false };
        case 'planning':
        case 'planejamento':
        case 'draft':
        case 'pendente':
        case 'pending':
            return { status: 'Planejado', isInTransit: false };
        case 'fabricacao':
        case 'manufacturing':
        case 'producao':
            return { status: 'Fabricação', isInTransit: false };
        case 'estufagem':
        case 'stuffing':
            return { status: 'Estufagem', isInTransit: false };
        case 'embarcado':
        case 'shipped':
        case 'embarque':
            return { status: 'Embarcado', isInTransit: true };
        case 'transporte':
        case 'transito':
        case 'em_transito':
        case 'em transito':
        case 'in_transit':
            return { status: 'Em trânsito', isInTransit: true };
        case 'aduana':
        case 'customs':
        case 'desembaraco':
            return { status: 'Aduana', isInTransit: true };
        default: {
            if (!normalized) return { status: 'Planejado', isInTransit: false };
            const readable = raw.replace(/[_-]+/g, ' ');
            return {
                status: readable.charAt(0).toUpperCase() + readable.slice(1),
                isInTransit: false,
            };
        }
    }
}

function resolveRoute(operation: Record<string, unknown>): string | undefined {
    const port = cleanString(operation.dispatch_port);
    const destination = cleanString(operation.dispatch_destination);
    if (port && destination) return `${port} → ${destination}`;
    return destination || port || undefined;
}

function resolveEta(operation: Record<string, unknown>): string | undefined {
    return firstFilledString(
        operation.date_entregue,
        operation.date_aduana,
        operation.date_transporte,
        operation.date_embarcado,
    );
}

function collectOperationItems(operation: Record<string, unknown>): Record<string, unknown>[] {
    const items: Record<string, unknown>[] = [];
    const seenIds = new Set<unknown>();

    const push = (candidate: unknown) => {
        if (!candidate || typeof candidate !== 'object') return;
        const item = candidate as Record<string, unknown>;
        const id = item.id;
        if (id !== undefined && id !== null) {
            if (seenIds.has(id)) return;
            seenIds.add(id);
        }
        items.push(item);
    };

    if (Array.isArray(operation.items)) {
        for (const item of operation.items) push(item);
    }

    if (Array.isArray(operation.containers)) {
        for (const container of operation.containers) {
            if (!container || typeof container !== 'object') continue;
            const containerItems = (container as Record<string, unknown>).items;
            if (!Array.isArray(containerItems)) continue;
            for (const item of containerItems) push(item);
        }
    }

    return items;
}

interface ItemMatch {
    units: number;
    cbm: number | null;
}

function matchItemForSku(
    item: Record<string, unknown>,
    skuKey: string,
): ItemMatch | null {
    const variants = Array.isArray(item.variants)
        ? item.variants.filter(
            (variant): variant is Record<string, unknown> =>
                Boolean(variant) && typeof variant === 'object',
        )
        : [];

    const cartonCbm = toPositiveNumber(item.carton_cbm);
    const cartonQuantity = toPositiveNumber(item.carton_quantity);
    const fullCbm = cartonCbm > 0 && cartonQuantity > 0 ? cartonCbm * cartonQuantity : null;

    const matchedVariants = variants.filter(
        (variant) => normalizeSku(variant.sku) === skuKey,
    );
    if (matchedVariants.length > 0) {
        const units = matchedVariants.reduce(
            (sum, variant) => sum + toFiniteNumber(variant.quantity),
            0,
        );
        let cbm: number | null = null;
        if (fullCbm !== null) {
            const totalVariantQty = variants.reduce(
                (sum, variant) => sum + toFiniteNumber(variant.quantity),
                0,
            );
            cbm = totalVariantQty > 0 ? fullCbm * (units / totalVariantQty) : null;
        }
        return { units, cbm };
    }

    const directSku = normalizeSku(item.product_sku);
    const directCode = normalizeSku(item.product_code);
    if (directSku === skuKey || directCode === skuKey) {
        return { units: toFiniteNumber(item.quantity), cbm: fullCbm };
    }

    return null;
}

function emptySummary(fallbackTransitQty?: number): ProductManifestSummary {
    const totalIncoming =
        typeof fallbackTransitQty === 'number' &&
        Number.isFinite(fallbackTransitQty) &&
        fallbackTransitQty > 0
            ? fallbackTransitQty
            : 0;
    return { receipts: [], totalIncoming, nextArrival: null };
}

export function extractSkuManifests(
    sku: string,
    operations: unknown,
    fallbackTransitQty?: number,
): ProductManifestSummary {
    if (!Array.isArray(operations)) {
        return emptySummary(fallbackTransitQty);
    }

    const skuKey = normalizeSku(sku);
    if (!skuKey) {
        return emptySummary(fallbackTransitQty);
    }

    const receipts: ProductManifestReceipt[] = [];

    for (const rawOperation of operations) {
        if (!rawOperation || typeof rawOperation !== 'object') continue;
        const operation = rawOperation as Record<string, unknown> & Partial<ImportOperation>;

        const statusKey = foldText(cleanString(operation.status));
        if (INACTIVE_OPERATION_STATUSES.has(statusKey)) continue;

        let matched = false;
        let units = 0;
        let cbmTotal = 0;
        let hasCbm = false;

        for (const item of collectOperationItems(operation)) {
            const match = matchItemForSku(item, skuKey);
            if (!match) continue;
            matched = true;
            units += match.units;
            if (match.cbm !== null) {
                hasCbm = true;
                cbmTotal += match.cbm;
            }
        }

        if (!matched) continue;

        const operationId = toFiniteNumber(operation.id);
        const shipment =
            cleanString(operation.name) || `Operação #${operationId}`;
        const route = resolveRoute(operation);
        const eta = resolveEta(operation);
        const { status, isInTransit } = describeOperationStatus(operation.status);
        const cbm = hasCbm && cbmTotal > 0 ? cbmTotal : null;
        const volume =
            cbm !== null && cbm > 0 ? `${cbmFormatter.format(cbm)} m³` : undefined;

        receipts.push({
            id: `${operationId}:${skuKey}`,
            operationId,
            shipment,
            ...(route ? { route } : {}),
            ...(eta ? { eta } : {}),
            etaLabel: formatEtaLabel(eta),
            status,
            isInTransit,
            units,
            cbm,
            ...(volume ? { volume } : {}),
        });
    }

    receipts.sort((a, b) => {
        const aDate = parseEtaDate(a.eta);
        const bDate = parseEtaDate(b.eta);
        if (!aDate && !bDate) return a.shipment.localeCompare(b.shipment, 'pt-BR');
        if (!aDate) return 1;
        if (!bDate) return -1;
        const diff = aDate.getTime() - bDate.getTime();
        return diff !== 0 ? diff : a.shipment.localeCompare(b.shipment, 'pt-BR');
    });

    const manifestUnits = receipts.reduce((sum, receipt) => sum + receipt.units, 0);
    const totalIncoming =
        manifestUnits === 0 &&
        typeof fallbackTransitQty === 'number' &&
        Number.isFinite(fallbackTransitQty) &&
        fallbackTransitQty > 0
            ? fallbackTransitQty
            : manifestUnits;

    return {
        receipts,
        totalIncoming,
        nextArrival: receipts[0] ?? null,
    };
}
