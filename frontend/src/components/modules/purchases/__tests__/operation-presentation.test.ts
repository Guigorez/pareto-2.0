import { describe, expect, it } from 'vitest';

import type { ImportOperation, PurchaseItem } from '@/api/purchase';
import {
    buildOperationInstallments,
    CASH_ORIGIN_UNKNOWN,
    getCashWeekFromDate,
    getCashWeekIndex,
    getDocumentTypeLabel,
    getOperationItems,
    resolveOperationDocumentUrl,
} from '../operation-presentation';

function item(overrides: Partial<PurchaseItem>): PurchaseItem {
    return {
        id: 1,
        product_name: 'Produto',
        ncm_code: '0000.00.00',
        products_value_brl: 0,
        quantity: 1,
        unit_exw: 0,
        unit_fob: 0,
        quantity_per_carton: 0,
        carton_quantity: 0,
        carton_length: 0,
        carton_width: 0,
        carton_height: 0,
        carton_cbm: 0,
        carton_net_weight: 0,
        carton_gross_weight: 0,
        total_exw: 0,
        total_fob: 0,
        fob_30_percent: 0,
        fob_70_percent: 0,
        total_cbm: 0,
        cbm_percent: 0,
        unit_net_weight: 0,
        unit_gross_weight: 0,
        total_net_weight: 0,
        total_gross_weight: 0,
        net_weight_percent: 0,
        payment_exw: 0,
        payment_est: 0,
        payment_100_usd: 0,
        total_payment: 0,
        payment_percent: 0,
        freight_cost: 0,
        freight_di: 0,
        thc_cost: 0,
        insurance_cost: 0,
        insurance_di: 0,
        customs_value: 0,
        customs_value_percent: 0,
        ii_tax_rate: 0,
        ii_value: 0,
        ipi_tax_rate: 0,
        ipi_value: 0,
        pis_tax_rate: 0,
        pis_value: 0,
        cofins_tax_rate: 0,
        cofins_value: 0,
        siscomex_value: 0,
        di_taxes_value: 0,
        icms_value: 0,
        icms_rate: 0,
        handling_cost: 0,
        enter_invoice: 0,
        enter_invoice_percent: 0,
        coaching_cost: 0,
        total_import_cost: 0,
        inland_cost: 0,
        fca_cost: 0,
        extra_cost: 0,
        total_extra_cost: 0,
        real_total_import_cost: 0,
        final_total_cost: 0,
        unit_import_cost: 0,
        unit_final_cost: 0,
        sale_price: 0,
        market_price_comp: 0,
        our_price: 0,
        markup: 0,
        margin_contribution: 0,
        margin_contribution_percent: 0,
        margin_net: 0,
        margin_net_percent: 0,
        margin_no_difal: 0,
        margin_no_difal_percent: 0,
        difal_venda_cost: 0,
        icms_venda_cost: 0,
        pis_cofins_venda_cost: 0,
        shopee_cost: 0,
        shopee_fixed_cost: 0,
        shopee_coupon_cost: 0,
        other_sales_cost: 0,
        icms_acre_cost: 0,
        pis_cofins_acre_cost: 0,
        pis_cofins_shopee_cost: 0,
        inland_freight_cost: 0,
        ipi_acre_cost: 0,
        difal_cost: 0,
        voltage_mode: 'single',
        variants: [],
        ...overrides,
    };
}

function operation(overrides: Partial<ImportOperation> = {}): ImportOperation {
    return {
        id: 7,
        name: 'OP-7',
        status: 'negociacao',
        calculation_mode: 'premissas',
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        exchange_rate: 5,
        freight_value: 0,
        insurance_value: 0,
        thc_value: 0,
        siscomex_value: 0,
        freight_agent_fee: 0,
        merchant_marine_tax: 0,
        storage_fee: 0,
        li_licensing_fee: 0,
        li_emission_fee: 0,
        pro_employment_fund: 0,
        customs_broker_fee: 0,
        national_transport_cost: 0,
        icms_fixed_cost: 0,
        inspection_fee: 0,
        advisory_fee: 0,
        containers: [],
        items: [],
        ...overrides,
    };
}

describe('operation presentation', () => {
    it('maps payment days to deterministic cash weeks', () => {
        expect(getCashWeekIndex(1)).toBe(1);
        expect(getCashWeekIndex(7)).toBe(1);
        expect(getCashWeekIndex(8)).toBe(2);
        expect(getCashWeekIndex(14)).toBe(2);
        expect(getCashWeekIndex(15)).toBe(3);
        expect(getCashWeekIndex(21)).toBe(3);
        expect(getCashWeekIndex(22)).toBe(4);
        expect(getCashWeekIndex(31)).toBe(4);
        expect(getCashWeekIndex(0)).toBeNull();
        expect(getCashWeekIndex(32)).toBeNull();
        expect(getCashWeekIndex(Number.NaN)).toBeNull();
    });

    it('reads cash weeks from ISO dates without timezone drift', () => {
        expect(getCashWeekFromDate('2026-08-01T03:00:00.000Z')).toBe(1);
        expect(getCashWeekFromDate('2026-08-15')).toBe(3);
        expect(getCashWeekFromDate(null)).toBeNull();
        expect(getCashWeekFromDate('')).toBeNull();
        expect(getCashWeekFromDate('data-invalida')).toBeNull();
    });

    it('derives installments, currencies and cash weeks from contract fields', () => {
        const installments = buildOperationInstallments(
            operation({
                financeiro_pct_primeiro: 60,
                financeiro_pct_segundo: 40,
                date_primeiro_pagamento: '2026-08-05T00:00:00Z',
                date_segundo_pagamento: '2026-08-20T00:00:00Z',
                date_nacionalizacao: '2026-08-31T00:00:00Z',
                containers: [
                    {
                        id: 10,
                        name: 'Container 1',
                        status: 'draft',
                        created_at: '',
                        updated_at: '',
                        exchange_rate: 5,
                        total_products_value: 0,
                        total_freight: 0,
                        total_insurance: 0,
                        total_cif: 0,
                        total_ii: 0,
                        total_ipi: 0,
                        total_pis: 0,
                        total_cofins: 0,
                        total_siscomex: 0,
                        total_di_taxes: 0,
                        total_handling: 0,
                        total_import_cost: 0,
                        final_total_cost: 0,
                        items: [
                            item({
                                fob_30_percent: 300,
                                fob_70_percent: 700,
                                real_total_import_cost: 8000,
                            }),
                        ],
                    },
                ],
            }),
        );

        expect(installments).toHaveLength(3);

        const [first, second, nationalization] = installments;
        expect(first).toMatchObject({
            id: 'first',
            label: '1º pagamento',
            basisLabel: 'PI',
            percent: 60,
            amountUsd: 180,
            amountBrl: 900,
            cashWeek: 1,
            cashOrigin: CASH_ORIGIN_UNKNOWN,
            isLocalAssumption: true,
        });
        expect(second).toMatchObject({
            id: 'second',
            percent: 40,
            amountUsd: 820,
            amountBrl: 4100,
            cashWeek: 3,
        });
        expect(nationalization).toMatchObject({
            id: 'nationalization',
            percent: null,
            amountUsd: null,
            amountBrl: 3000,
            cashWeek: 4,
        });
    });

    it('falls back to operation items when no container is present', () => {
        const sharedItem = item({ fob_30_percent: 100, fob_70_percent: 50 });
        const source = operation({ items: [sharedItem] });

        expect(getOperationItems(source)).toEqual([sharedItem]);
        expect(buildOperationInstallments(source)[0].amountUsd).toBe(100);
        expect(buildOperationInstallments(source)[1].amountUsd).toBe(50);
    });

    it('keeps empty operations explicit instead of inventing installments', () => {
        const installments = buildOperationInstallments(operation({ exchange_rate: 0 }));

        expect(installments.map((entry) => entry.cashWeek)).toEqual([null, null, null]);
        expect(installments.map((entry) => entry.amountBrl)).toEqual([0, 0, 0]);
        expect(installments[0].percent).toBe(100);
        expect(installments[1].percent).toBe(0);
        expect(installments.every((entry) => entry.cashOrigin === CASH_ORIGIN_UNKNOWN)).toBe(true);
    });

    it('labels known document types and preserves unknown ones', () => {
        expect(getDocumentTypeLabel('pl')).toBe('Packing List (PL)');
        expect(getDocumentTypeLabel('commercial-invoice')).toBe('Commercial Invoice (CI)');
        expect(getDocumentTypeLabel('bl')).toBe('Bill of Lading (BL)');
        expect(getDocumentTypeLabel('invoice-extra')).toBe('invoice-extra');
        expect(getDocumentTypeLabel('  ')).toBe('Outro documento');
    });

    it('resolves document URLs against the configured API origin', () => {
        const fileUrl = '/api/v1/purchase/operations/documents/file/123_pi.pdf';

        expect(
            resolveOperationDocumentUrl(fileUrl, 'http://localhost:8000/api/v1', 'http://localhost:3000'),
        ).toBe(`http://localhost:8000${fileUrl}`);
        expect(
            resolveOperationDocumentUrl(fileUrl, '/api/v1', 'http://tauri.localhost'),
        ).toBe(`http://tauri.localhost${fileUrl}`);
        expect(
            resolveOperationDocumentUrl('uploads/pi.pdf', '/api/v1', 'http://tauri.localhost'),
        ).toBe('http://tauri.localhost/api/v1/uploads/pi.pdf');
        expect(
            resolveOperationDocumentUrl('https://cdn.example.com/pi.pdf', '/api/v1', 'http://tauri.localhost'),
        ).toBe('https://cdn.example.com/pi.pdf');
        expect(resolveOperationDocumentUrl('', '/api/v1', 'http://tauri.localhost')).toBe('');
    });
});
