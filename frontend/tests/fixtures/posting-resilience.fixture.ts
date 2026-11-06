/**
 * Posting Resilience Synthetic Fixtures (TypeScript Contract Definitions)
 * 
 * Fixture de dados 100% sintéticos para testes de resiliência e limites do PostingList.
 * Importa o contrato FinancialPosting oficial para validação estática de tipos.
 */

import { FinancialPosting } from "@/types/finance";

function createPosting(overrides: Partial<FinancialPosting> & { id: number; title: string }): FinancialPosting {
    return {
        id: overrides.id,
        type: overrides.type ?? "payable",
        title: overrides.title,
        category_id: overrides.category_id ?? 10,
        category_name: overrides.category_name ?? "Operacional Padrão",
        dre_subcategory: overrides.dre_subcategory ?? null,
        competence_date: overrides.competence_date ?? "2026-10-01",
        due_date: overrides.due_date ?? "2026-10-30",
        payment_date: overrides.payment_date ?? null,
        amount: overrides.amount ?? 1500.00,
        fines: overrides.fines ?? 0,
        interest: overrides.interest ?? 0,
        status: overrides.status ?? "pending",
        barcode: overrides.barcode ?? null,
        beneficiary: overrides.beneficiary ?? "Fornecedor Sintético Padrão",
        payment_method: overrides.payment_method ?? "pix",
        payment_pix_key: overrides.payment_pix_key ?? null,
        payment_bank: overrides.payment_bank ?? null,
        payment_agency: overrides.payment_agency ?? null,
        payment_account: overrides.payment_account ?? null,
        observation: overrides.observation ?? null,
        attachments: overrides.attachments ?? [],
        created_at: overrides.created_at ?? "2026-10-01T12:00:00Z",
        updated_at: overrides.updated_at ?? "2026-10-01T12:00:00Z",
    };
}

export const MONETARY_SCENARIOS = {
    zeroPayable: createPosting({
        id: 101,
        type: "payable",
        amount: 0.00,
        title: "Estorno de Despesa Operacional",
        beneficiary: "Fornecedor Logística Alfa",
        status: "pending",
        due_date: "2026-10-30",
    }),
    zeroReceivable: createPosting({
        id: 102,
        type: "receivable",
        amount: 0.00,
        title: "Bonificação Promocional de Cliente",
        beneficiary: "Cliente Sintético Beta",
        status: "pending",
        due_date: "2026-10-30",
    }),
    smallAmount: createPosting({
        id: 103,
        type: "payable",
        amount: 0.01,
        title: "Tarifa Residual Simbólica de Ajuste",
        beneficiary: "Banco Sintético Inter",
        status: "pending",
        due_date: "2026-10-30",
    }),
    standardAmount: createPosting({
        id: 104,
        type: "payable",
        amount: 1540.50,
        title: "Material de Escritório e Suprimentos",
        beneficiary: "Papelaria Central Sintética",
        status: "pending",
        due_date: "2026-10-30",
    }),
    extremeAmount: createPosting({
        id: 105,
        type: "payable",
        amount: 148950250.75,
        title: "Importação Marítima Contêiner Lote Maquinário Pesado",
        beneficiary: "Ocean Global Shipping Logistics Ltd",
        status: "pending",
        due_date: "2026-10-30",
    }),
    subCentPrecision: createPosting({
        id: 106,
        type: "payable",
        amount: 100.005,
        title: "Ajuste Cambial com Sub-centavo de Float",
        beneficiary: "Corretora de Câmbio Sintética",
        status: "pending",
        due_date: "2026-10-30",
    }),
};

export function generatePostings(count: number, baseId = 200): FinancialPosting[] {
    return Array.from({ length: count }, (_, idx) => {
        const id = baseId + idx + 1;
        const day = String((idx % 28) + 1).padStart(2, "0");
        return createPosting({
            id,
            title: `Lançamento Sintético #${id}`,
            amount: 100 * (idx + 1),
            due_date: `2026-10-${day}`,
            beneficiary: `Beneficiário Sintético #${id}`,
            status: idx % 3 === 0 ? "paid" : "pending",
            type: idx % 2 === 0 ? "payable" : "receivable",
        });
    });
}

export const COLLECTION_SCENARIOS = {
    empty: [] as FinancialPosting[],
    exactPage10: generatePostings(10, 200),
    threshold11: generatePostings(11, 200),
    multiPage25: generatePostings(25, 200),
};

export const TEXT_SCENARIOS = {
    unbrokenLongTitle: createPosting({
        id: 301,
        title: "PAGAMENTO-IMPORTACAO-CONTAINER-TEMPO-INTEGRAL-CNTR992834-BL-SUDU19283849102938472910",
        beneficiary: "Terminal Retroportuário Santos Sintético",
        category_name: "Importação",
        amount: 50000.00,
    }),
    titleWithInstallmentSuffix: createPosting({
        id: 302,
        title: "Contrato de Manutenção de Servidores Cloud (03/12)",
        beneficiary: "Provedor Cloud Sintético",
        category_name: "TI e Infra",
        amount: 3200.00,
    }),
    unbrokenLongBeneficiary: createPosting({
        id: 303,
        title: "Frete Internacional de Cabotagem",
        beneficiary: "COMPANHIA_DE_NAVEGACAO_E_LOGISTICA_MARITIMA_INTERNACIONAL_TRANSOCEANICA_S_A",
        category_name: "Frete",
        amount: 125000.00,
    }),
    longCategoryName: createPosting({
        id: 304,
        title: "Serviços Aduaneiros Portuários",
        beneficiary: "Despachante Sintético",
        category_name: "Custos Operacionais Aduaneiros de Importação Marítima Direta e Desembaraço Alfandegário",
        amount: 8700.00,
    }),
    nullBeneficiaryAndCategory: createPosting({
        id: 305,
        title: "Despesa Avulsa de Pequeno Porte",
        beneficiary: "",
        category_name: undefined,
        amount: 45.00,
    }),
};

export const DATE_MISSING_SCENARIOS = {
    emptyDueDate: createPosting({
        id: 401,
        title: "Lançamento com due_date string vazia",
        due_date: "",
        created_at: "2026-10-01T10:00:00Z",
        status: "pending",
        amount: 1200.00,
    }),
    nullDueDate: createPosting({
        id: 402,
        title: "Lançamento com due_date nulo",
        due_date: null as unknown as string,
        created_at: "2026-10-02T10:00:00Z",
        status: "pending",
        amount: 1300.00,
    }),
    undefinedDueDate: createPosting({
        id: 403,
        title: "Lançamento com due_date indefinido",
        due_date: undefined as unknown as string,
        created_at: "2026-10-03T10:00:00Z",
        status: "pending",
        amount: 1400.00,
    }),
    paidWithoutPaymentDate: createPosting({
        id: 404,
        title: "Lançamento Pago sem payment_date preenchido",
        due_date: "2026-10-15",
        status: "paid",
        payment_date: null,
        amount: 2500.00,
    }),
};

export const DATE_MALFORMED_SCENARIOS = {
    impossibleCalendarDate: createPosting({
        id: 411,
        title: "Lançamento Vencimento 30 de Fevereiro",
        due_date: "2026-02-30",
        status: "pending",
        amount: 900.00,
    }),
    nonIsoBrazilianDate: createPosting({
        id: 412,
        title: "Lançamento Vencimento em formato pt-BR dd/mm/aaaa",
        due_date: "25/12/2026",
        status: "pending",
        amount: 950.00,
    }),
    corruptedStringDate: createPosting({
        id: 413,
        title: "Lançamento Vencimento com texto aleatório corrompido",
        due_date: "DATA_CORROMPIDA_2026_XX_YY",
        status: "pending",
        amount: 990.00,
    }),
};

export const STATE_HETEROGENEITY_SCENARIOS = {
    mixedList: [
        createPosting({
            id: 501,
            title: "Lançamento A Pagar Vencido",
            type: "payable",
            status: "pending",
            due_date: "2026-09-10",
            amount: 1500.00,
        }),
        createPosting({
            id: 502,
            title: "Lançamento A Pagar Vence Hoje",
            type: "payable",
            status: "pending",
            due_date: "2026-10-24",
            amount: 2500.00,
        }),
        createPosting({
            id: 503,
            title: "Lançamento A Pagar Já Pago",
            type: "payable",
            status: "paid",
            due_date: "2026-10-20",
            payment_date: "2026-10-20",
            amount: 3500.00,
        }),
        createPosting({
            id: 504,
            title: "Lançamento A Receber Pendente Futuro",
            type: "receivable",
            status: "pending",
            due_date: "2026-11-05",
            amount: 4500.00,
        }),
        createPosting({
            id: 505,
            title: "Lançamento A Receber Já Recebido (Pago)",
            type: "receivable",
            status: "paid",
            due_date: "2026-10-22",
            payment_date: "2026-10-22",
            amount: 5500.00,
        }),
    ],
};
