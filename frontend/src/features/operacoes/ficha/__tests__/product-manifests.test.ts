import { describe, expect, it } from 'vitest';

import { extractSkuManifests } from '../product-manifests';

function makeOperation(overrides: Record<string, unknown> = {}) {
    return {
        id: 1,
        name: 'OP-1',
        status: 'transporte',
        dispatch_port: 'Shanghai',
        dispatch_destination: 'Manaus',
        date_embarcado: '2026-12-20',
        items: [],
        containers: [],
        ...overrides,
    };
}

function makeItem(overrides: Record<string, unknown> = {}) {
    return {
        id: 10,
        product_sku: 'SKU-1',
        product_code: 'COD-1',
        quantity: 100,
        carton_cbm: 0.08,
        carton_quantity: 50,
        variants: [],
        ...overrides,
    };
}

describe('extractSkuManifests', () => {
    it('returns an empty summary without throwing when operations is not an array', () => {
        const fromNull = extractSkuManifests('SKU-1', null);
        const fromObject = extractSkuManifests('SKU-1', {});

        for (const summary of [fromNull, fromObject]) {
            expect(summary).toEqual({
                receipts: [],
                totalIncoming: 0,
                nextArrival: null,
            });
        }
    });

    it('extracts receipts by product_sku and variants, ignoring inactive operations', () => {
        const operations = [
            makeOperation({
                id: 1,
                name: 'OP-ATIVA',
                status: 'transporte',
                dispatch_port: 'Shanghai',
                dispatch_destination: 'Manaus',
                date_transporte: '2027-03-01',
                items: [makeItem({ id: 10, product_sku: 'sku-1', quantity: 120 })],
            }),
            makeOperation({
                id: 2,
                name: 'OP-ENTREGUE',
                status: 'entregue',
                date_entregue: '2026-01-01',
                items: [makeItem({ id: 20, product_sku: 'SKU-1', quantity: 999 })],
            }),
            makeOperation({
                id: 3,
                name: 'OP-CANCELADA',
                status: 'cancelado',
                date_entregue: '2026-02-01',
                items: [makeItem({ id: 30, product_sku: 'SKU-1', quantity: 888 })],
            }),
            makeOperation({
                id: 4,
                name: 'OP-VARIANTE',
                status: 'aduana',
                dispatch_port: 'Ningbo',
                dispatch_destination: 'Santos',
                date_aduana: '2027-02-10',
                items: [
                    makeItem({
                        id: 40,
                        product_sku: 'SKU-PAI',
                        quantity: 300,
                        carton_cbm: 0.1,
                        carton_quantity: 100,
                        variants: [
                            { id: 41, sku: 'SKU-1', quantity: 60 },
                            { id: 42, sku: 'SKU-2', quantity: 40 },
                        ],
                    }),
                ],
            }),
        ];

        const summary = extractSkuManifests(' sku-1 ', operations);

        expect(summary.receipts).toHaveLength(2);
        expect(summary.totalIncoming).toBe(180);
        expect(summary.nextArrival).toBe(summary.receipts[0]);

        const [first, second] = summary.receipts;
        expect(first.operationId).toBe(4);
        expect(first.shipment).toBe('OP-VARIANTE');
        expect(first.route).toBe('Ningbo → Santos');
        expect(first.eta).toBe('2027-02-10');
        expect(first.etaLabel).toBe('10 fev 2027');
        expect(first.status).toBe('Aduana');
        expect(first.isInTransit).toBe(true);
        expect(first.units).toBe(60);
        expect(first.cbm).toBeCloseTo(6, 5);
        expect(first.volume).toBe('6,00 m³');

        expect(second.operationId).toBe(1);
        expect(second.route).toBe('Shanghai → Manaus');
        expect(second.etaLabel).toBe('1 mar 2027');
        expect(second.status).toBe('Em trânsito');
        expect(second.isInTransit).toBe(true);
        expect(second.units).toBe(120);
        expect(second.cbm).toBeCloseTo(4, 5);
        expect(second.volume).toBe('4,00 m³');
    });

    it('reads items from containers, deduplicates by item.id and handles missing volume', () => {
        const sharedItem = makeItem({
            id: 50,
            product_sku: 'SKU-1',
            quantity: 25,
            carton_cbm: 0,
            carton_quantity: 0,
        });
        const operations = [
            makeOperation({
                id: 9,
                name: 'OP-CONTINER',
                status: 'planejamento',
                dispatch_port: '',
                dispatch_destination: '',
                date_entregue: null,
                date_aduana: null,
                date_transporte: null,
                date_embarcado: null,
                items: [sharedItem],
                containers: [{ id: 1, items: [sharedItem] }],
            }),
        ];

        const summary = extractSkuManifests('SKU-1', operations);

        expect(summary.receipts).toHaveLength(1);
        const [receipt] = summary.receipts;
        expect(receipt.units).toBe(25);
        expect(receipt.cbm).toBeNull();
        expect(receipt.volume).toBeUndefined();
        expect(receipt.route).toBeUndefined();
        expect(receipt.eta).toBeUndefined();
        expect(receipt.etaLabel).toBe('—');
        expect(receipt.status).toBe('Planejado');
        expect(receipt.isInTransit).toBe(false);
    });

    it('falls back to fallbackTransitQty when there are no matching manifests', () => {
        const summary = extractSkuManifests('SKU-1', [], 42);

        expect(summary).toEqual({
            receipts: [],
            totalIncoming: 42,
            nextArrival: null,
        });
    });
});
