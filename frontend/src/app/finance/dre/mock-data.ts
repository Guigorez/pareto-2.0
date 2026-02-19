export const DRE_MOCK_DATA = {
    period: "Dezembro 2025",
    grossRevenue: 112723.73, // 112465 + 257
    blocks: [
        {
            id: "revenue",
            label: "1. BLOCO DE RECEITA",
            total: 101394.97, // 112723 - 11328
            color: "text-emerald-600",
            items: [
                { label: "(+) FATURAMENTO BRUTO TOTAL", value: 112723.73, type: "total" },
                { label: "Faturamento Loja Virtual", value: 257.80, type: "item" },
                { label: "Faturamento Marketplaces", value: 112465.93, type: "item" },
                { label: "(-) Impostos (Simples)", value: -11328.76, type: "deduction" },
                { label: "(-) Devoluções e Cancelamentos", value: 0.00, type: "deduction" },
                { label: "(=) RECEITA LÍQUIDA", value: 101394.97, type: "result" }
            ]
        },
        {
            id: "cogs",
            label: "2. BLOCO DO PRODUTO (Custo da Mercadoria)",
            total: 37753.37, // 101394 - 55378 - 8263
            color: "text-blue-600",
            items: [
                { label: "(-) CMV (Custo Mercadoria Vendida)", value: -55378.25, type: "deduction" },
                { label: "(-) Lisa Variável", value: -8263.35, type: "deduction" },
                { label: "(=) LUCRO BRUTO", value: 37753.37, type: "result" }
            ]
        },
        {
            id: "variable",
            label: "3. BLOCO DE VENDAS (Despesas Variáveis)",
            total: 2889.58, // 37753 - 22776 - 8905 - 3181
            color: "text-amber-600",
            items: [
                { label: "(-) Taxas de Marketplace", value: -22776.91, type: "deduction" },
                { label: "(-) Frete de Envio", value: -8905.40, type: "deduction" },
                { label: "(-) ADS", value: -3181.48, type: "deduction" },
                { label: "(=) MARGEM DE CONTRIBUIÇÃO", value: 2889.58, type: "result" }
            ]
        },
        {
            id: "fixed",
            label: "4. BLOCO DE ESTRUTURA (Despesas Fixas)",
            total: -5020.58, // 2889 - 7910
            color: "text-slate-600",
            items: [
                { label: "(-) GASTOS FIXOS TOTAIS", value: -7910.16, type: "total_deduction" },
                { label: "> Logística: Lisa Fixo", value: -5462.13, type: "subitem" },
                { label: "> Pessoal: Salários", value: -2448.03, type: "subitem" },
                { label: "(=) EBITDA (RESULTADO OPERACIONAL)", value: -5020.58, type: "result" }
            ]
        },
        {
            id: "financial",
            label: "5. BLOCO FINANCEIRO",
            total: -11751.06, // -5020 - 6730
            color: "text-rose-600",
            items: [
                { label: "(-) DESPESAS FINANCEIRAS TOTAIS", value: -6730.48, type: "total_deduction" },
                { label: "> Juros Pronampe/BNDES", value: -6730.48, type: "subitem" },
                { label: "(=) LUCRO LÍQUIDO DO EXERCÍCIO", value: -11751.06, type: "final_result" }
            ]
        }
    ]
};
