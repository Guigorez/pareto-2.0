/**
 * Posição Consolidada — cálculo patrimonial por operação.
 *
 * Três escopos (Especificação Técnica de Conciliação Financeira Novoon, 06/11/2026):
 *  - "propria":     Novoon operação própria (CNPJ Novoon)
 *  - "animoshop":   Carteira da Novoon alocada na AnimoShop
 *  - "consolidado": Soma das duas operações
 *
 * Regra de conciliação: Diferença = Ativos − Passivos − PL Esperado.
 * O capital devolvido pela AnimoShop já está nos ativos da operação própria,
 * por isso o consolidado soma os PLs das operações e não registra a devolução
 * como novo aporte externo.
 */

export type PatrimonioScope = "propria" | "animoshop" | "consolidado";

export const PATRIMONIO_SCOPE_LABELS: Record<PatrimonioScope, string> = {
    propria: "Novoon · Operação Própria",
    animoshop: "Novoon · Operação AnimoShop",
    consolidado: "Novoon · Consolidado Global",
};

export type AssetColor = "blue" | "cyan" | "amber" | "emerald" | "purple" | "rose" | "neutral";

export interface PatrimonioLine {
    key: string;
    label: string;
    value: number;
    color: AssetColor;
    hint?: string;
    children?: { label: string; value: number }[];
}

export interface PatrimonioView {
    scope: PatrimonioScope;
    assets: PatrimonioLine[];
    totalAssets: number;
    liabilities: PatrimonioLine[];
    totalLiabilities: number;
    /** Composição do PL esperado (sinal já aplicado em `value`). */
    equityLines: PatrimonioLine[];
    expectedEquity: number;
    /** Ativos − Passivos − PL esperado. Positivo = sobra; negativo = dinheiro não localizado. */
    reconciliationDiff: number;
}

/** Entradas da operação própria (já resolvidas entre automático e override manual). */
export interface OwnOperationInputs {
    bankBalance: number;
    containers: number;
    stock: number;
    receivablesPending: number | null;
    receivablesAvailable: number | null;
    receivablesTotal: number;
    inmetros: number;
    equipamentos: number;
    devedoresSocio: number;
    debtSocioAngelo: number;
    debtFinimp: number;
    aporteHistorico: number;
    lucroHistorico: number;
}

/** Carteira da Novoon na AnimoShop (alimentação manual). */
export interface AnimoshopPortfolio {
    aporteContainer: number;
    aporteDespesas: number;
    capitalDevolvido: number;
    freteInterno: number;
    despesasDiversasAbsorvidas: number;
    correiosProporcional: number;
    resultadoOperacional: number;
    estoqueLisa: number;
    estoqueAssistencia: number;
    vendasTotal: number;
}

export const ANIMOSHOP_PORTFOLIO_FIELDS: { key: keyof AnimoshopPortfolio; label: string; group: string }[] = [
    { key: "aporteContainer", label: "Investimento Container 1 pago por Angelo (mercadoria + Inmetro)", group: "Aporte" },
    { key: "aporteDespesas", label: "Despesas diversas da operação pagas por Angelo", group: "Aporte" },
    { key: "capitalDevolvido", label: "Valor já devolvido em caixa para a Novoon", group: "Devolução" },
    { key: "freteInterno", label: "Custos do Container 1 pagos pelo caixa da AnimoShop (frete interno)", group: "Perdas" },
    { key: "despesasDiversasAbsorvidas", label: "Despesas diversas absorvidas na operação", group: "Perdas" },
    { key: "correiosProporcional", label: "Custos pagos dos Correios (proporcional)", group: "Perdas" },
    { key: "resultadoOperacional", label: "Resultado Novoon na AnimoShop (prejuízo como valor positivo)", group: "Perdas" },
    { key: "estoqueLisa", label: "Estoque físico remanescente na Lisa", group: "Ativos" },
    { key: "estoqueAssistencia", label: "Estoque físico remanescente na assistência", group: "Ativos" },
    { key: "vendasTotal", label: "Valor total das vendas da Novoon na AnimoShop (saldo final repasse)", group: "Ativos" },
];

/** Valores da Especificação Técnica aprovada (06/11/2026). Usados apenas quando o campo nunca foi preenchido. */
export const SPEC_ANIMOSHOP_PORTFOLIO: AnimoshopPortfolio = {
    aporteContainer: 410617.74,
    aporteDespesas: 28847.72,
    capitalDevolvido: 193711.97,
    freteInterno: 1222.89,
    despesasDiversasAbsorvidas: 28847.72,
    correiosProporcional: 12493.0,
    resultadoOperacional: 30080.77,
    estoqueLisa: 657.52,
    estoqueAssistencia: 0,
    vendasTotal: 367386.45,
};

export const SPEC_OWN_DEFAULTS = {
    inmetrosEmAndamento: 20000.0,
    equipamentosEscritorio: 2851.88,
    totalAporteHistorico: 1457292.93,
    lucroHistorico: -58871.93,
    marketplaceReceivablesPending: 72375.69,
    marketplaceReceivablesAvailable: 62776.78,
} as const;

const round2 = (n: number) => Math.round(n * 100) / 100;
const sum = (lines: { value: number }[]) => round2(lines.reduce((acc, l) => acc + l.value, 0));

export function resolveReceivables(inputs: Pick<OwnOperationInputs, "receivablesPending" | "receivablesAvailable" | "receivablesTotal">) {
    const hasSplit = inputs.receivablesPending !== null || inputs.receivablesAvailable !== null;
    const pending = inputs.receivablesPending ?? 0;
    const available = inputs.receivablesAvailable ?? 0;
    return {
        hasSplit,
        pending,
        available,
        total: hasSplit ? round2(pending + available) : inputs.receivablesTotal,
    };
}

export function computeOwnView(inputs: OwnOperationInputs): PatrimonioView {
    const receivables = resolveReceivables(inputs);
    const assets: PatrimonioLine[] = [
        { key: "bank", label: "Disponibilidade Bancária", value: inputs.bankBalance, color: "blue" },
        { key: "containers", label: "Pagamentos à Fábrica em Trânsito", value: inputs.containers, color: "cyan" },
        { key: "stock", label: "Estoque Físico (Galpão)", value: inputs.stock, color: "amber", hint: "Ambar x Custo Real" },
        {
            key: "receivables",
            label: "Recebíveis Marketplaces",
            value: receivables.total,
            color: "emerald",
            children: receivables.hasSplit
                ? [
                      { label: "A liberar dos marketplaces", value: receivables.pending },
                      { label: "Disponível para saque", value: receivables.available },
                  ]
                : undefined,
        },
        { key: "inmetros", label: "Certificações Inmetro em Andamento", value: inputs.inmetros, color: "purple", hint: "Intangível" },
        { key: "equipamentos", label: "Equipamentos de Escritório", value: inputs.equipamentos, color: "neutral", hint: "Imobilizado" },
    ];
    if (inputs.devedoresSocio) {
        assets.push({ key: "devedores", label: "Devedores (Sócio Investidor)", value: inputs.devedoresSocio, color: "purple" });
    }

    const liabilities: PatrimonioLine[] = [
        { key: "mutuo", label: "Mútuo com Sócio (Ângelo)", value: inputs.debtSocioAngelo, color: "rose" },
        { key: "finimp", label: "FINIMP Bancário (Importação)", value: inputs.debtFinimp, color: "rose" },
    ].filter((l) => l.value > 0) as PatrimonioLine[];

    const equityLines: PatrimonioLine[] = [
        { key: "aporte", label: "(+) Investimento Geral Angelo", value: inputs.aporteHistorico, color: "emerald" },
        { key: "lucro", label: "(+/−) Lucro Líquido Acumulado", value: inputs.lucroHistorico, color: inputs.lucroHistorico < 0 ? "rose" : "emerald" },
    ];

    return finalize("propria", assets, liabilities, equityLines);
}

export function computeAnimoshopView(p: AnimoshopPortfolio): PatrimonioView {
    const credit = round2(p.vendasTotal - p.freteInterno - p.capitalDevolvido);
    const assets: PatrimonioLine[] = [
        {
            key: "stockLisa",
            label: "Estoque Físico (Lisa + Assistência)",
            value: round2(p.estoqueLisa + p.estoqueAssistencia),
            color: "amber",
            children: [
                { label: "Estoque na Lisa", value: p.estoqueLisa },
                { label: "Estoque na assistência", value: p.estoqueAssistencia },
            ],
        },
        {
            key: "intercompany",
            label: "Crédito Intercompany (a receber AnimoShop)",
            value: credit,
            color: "emerald",
            children: [
                { label: "Total vendas Novoon na AnimoShop", value: p.vendasTotal },
                { label: "(−) Frete interno pago pela AnimoShop", value: -p.freteInterno },
                { label: "(−) Repasses já devolvidos ao caixa Novoon", value: -p.capitalDevolvido },
            ],
        },
    ];

    const losses = round2(p.freteInterno + p.despesasDiversasAbsorvidas + p.correiosProporcional + p.resultadoOperacional);
    const equityLines: PatrimonioLine[] = [
        {
            key: "aporte",
            label: "(+) Aporte inicial Angelo",
            value: round2(p.aporteContainer + p.aporteDespesas),
            color: "emerald",
            children: [
                { label: "Container 1 (mercadoria + Inmetro)", value: p.aporteContainer },
                { label: "Despesas diversas pagas por Angelo", value: p.aporteDespesas },
            ],
        },
        { key: "devolvido", label: "(−) Capital devolvido ao caixa Novoon", value: -p.capitalDevolvido, color: "rose" },
        {
            key: "perdas",
            label: "(−) Perdas e despesas absorvidas",
            value: -losses,
            color: "rose",
            children: [
                { label: "Frete interno do Container 1", value: -p.freteInterno },
                { label: "Despesas diversas", value: -p.despesasDiversasAbsorvidas },
                { label: "Correios (proporcional)", value: -p.correiosProporcional },
                { label: "Resultado operacional", value: -p.resultadoOperacional },
            ],
        },
    ];

    return finalize("animoshop", assets, [], equityLines);
}

export function computeConsolidatedView(own: PatrimonioView, animo: PatrimonioView): PatrimonioView {
    const assets: PatrimonioLine[] = [
        ...own.assets,
        ...animo.assets.map((l) => ({ ...l, key: `animo_${l.key}`, label: `${l.label} · AnimoShop` })),
    ];
    const equityLines: PatrimonioLine[] = [
        { key: "pl_propria", label: "PL Operação Própria", value: own.expectedEquity, color: "emerald", children: own.equityLines.map(toChild) },
        { key: "pl_animo", label: "PL Operação AnimoShop", value: animo.expectedEquity, color: "emerald", children: animo.equityLines.map(toChild) },
    ];
    return finalize("consolidado", assets, [...own.liabilities, ...animo.liabilities], equityLines);
}

function toChild(l: PatrimonioLine) {
    return { label: l.label, value: l.value };
}

function finalize(
    scope: PatrimonioScope,
    assets: PatrimonioLine[],
    liabilities: PatrimonioLine[],
    equityLines: PatrimonioLine[],
): PatrimonioView {
    const totalAssets = sum(assets);
    const totalLiabilities = sum(liabilities);
    const expectedEquity = sum(equityLines);
    return {
        scope,
        assets,
        totalAssets,
        liabilities,
        totalLiabilities,
        equityLines,
        expectedEquity,
        reconciliationDiff: round2(totalAssets - totalLiabilities - expectedEquity),
    };
}

export interface PatrimonioHistoryEntry {
    at: string;
    source: "indicadores" | "animoshop";
    changes: { field: string; from: number | null; to: number | null }[];
}

export function diffNumericRecords(
    before: Record<string, unknown>,
    after: Record<string, unknown>,
    labels: Record<string, string> = {},
): PatrimonioHistoryEntry["changes"] {
    const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
    const changes: PatrimonioHistoryEntry["changes"] = [];
    keys.forEach((k) => {
        const from = typeof before[k] === "number" ? (before[k] as number) : null;
        const to = typeof after[k] === "number" ? (after[k] as number) : null;
        if (from !== to) changes.push({ field: labels[k] ?? k, from, to });
    });
    return changes;
}
