"use client";

import { ResponsiveSankey } from "@nivo/sankey";
import { Info } from "lucide-react";

// ============================================================
// DRE Sankey — Amazon Topology
// Cost of Sales vs Gross Profit + Operating Expenses Consolidation
// Lucro Bruto e Injeção de Déficit fluem para Despesas Operacionais
// ============================================================

const data = {
    nodes: [
        // 1. Origens e Injeção
        { id: "Mercado Livre", nodeColor: "#f1c40f" },
        { id: "Shopee", nodeColor: "#e74c3c" },
        { id: "Amazon", nodeColor: "#336699" },
        { id: "Magalu", nodeColor: "#3498db" },
        { id: "MadeiraMadeira", nodeColor: "#e67e22" },
        { id: "Olist", nodeColor: "#9b59b6" },
        { id: "Loja Virtual", nodeColor: "#888888" },
        { id: "Prejuízo Líquido (Injeção)", nodeColor: "#c0392b" },

        // 2. Tronco Principal 
        { id: "Faturamento Bruto", nodeColor: "#bdc3c7" },
        { id: "Receita Líquida", nodeColor: "#95a5a6" },

        // 3. Os Dois Grandes Cortes da Amazon (Cost of Sales e Gross Profit)
        { id: "Custo de Vendas", nodeColor: "#e05252" },
        { id: "Lucro Bruto", nodeColor: "#7f8c8d" },

        // 4. A Barrigada Operacional (Operating Expenses)
        { id: "Despesas Operacionais", nodeColor: "#e05252" },

        // 5. Destinos Finais (Folhas)
        { id: "Impostos", nodeColor: "#c0392b" },
        { id: "CMV", nodeColor: "#c0392b" },
        { id: "Lisa Variável", nodeColor: "#c0392b" },
        { id: "Fulfillment (Frete)", nodeColor: "#c0392b" },
        { id: "Sales & Marketing", nodeColor: "#c0392b" },
        { id: "General & Admin (Fixos)", nodeColor: "#c0392b" },
        { id: "Despesas Financeiras", nodeColor: "#c0392b" }
    ],
    links: [
        // ENTRADAS -> FATURAMENTO
        { source: "Mercado Livre", target: "Faturamento Bruto", value: 50000.00 },
        { source: "Shopee", target: "Faturamento Bruto", value: 30000.00 },
        { source: "Amazon", target: "Faturamento Bruto", value: 15000.00 },
        { source: "Magalu", target: "Faturamento Bruto", value: 10000.00 },
        { source: "MadeiraMadeira", target: "Faturamento Bruto", value: 5000.00 },
        { source: "Olist", target: "Faturamento Bruto", value: 2465.93 },
        { source: "Loja Virtual", target: "Faturamento Bruto", value: 257.80 },

        // IMPOSTOS & RECEITA LÍQUIDA
        { source: "Faturamento Bruto", target: "Impostos", value: 11328.76 },
        { source: "Faturamento Bruto", target: "Receita Líquida", value: 101394.97 },

        // A DIVISÃO PRIMÁRIA DA AMAZON: COST OF SALES vs GROSS PROFIT
        { source: "Receita Líquida", target: "Custo de Vendas", value: 63641.60 },
        { source: "Receita Líquida", target: "Lucro Bruto", value: 37753.37 },
        // Abertura do Custo de Vendas
        { source: "Custo de Vendas", target: "CMV", value: 55378.25 },
        { source: "Custo de Vendas", target: "Lisa Variável", value: 8263.35 },

        // FORMAÇÃO DAS DESPESAS OPERACIONAIS (O Lucro Bruto inteiro entra aqui, mais o déficit operacional)
        { source: "Lucro Bruto", target: "Despesas Operacionais", value: 37753.37 },
        { source: "Prejuízo Líquido (Injeção)", target: "Despesas Operacionais", value: 5020.58 },

        // Abertura das Despesas Operacionais (Estilo Amazon)
        { source: "Despesas Operacionais", target: "Fulfillment (Frete)", value: 8905.40 },
        { source: "Despesas Operacionais", target: "Sales & Marketing", value: 25958.39 }, // Taxas + ADS
        { source: "Despesas Operacionais", target: "General & Admin (Fixos)", value: 7910.16 }, // Estrutura Fixa

        // DESPESAS FINANCEIRAS (Pagas puramente com injeção de déficit)
        { source: "Prejuízo Líquido (Injeção)", target: "Despesas Financeiras", value: 6730.48 }
    ]
};

const formatCurrency = (value: number) =>
    `R$ ${new Intl.NumberFormat("pt-BR", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(value)}`;

const formatShort = (value: number) => {
    if (value >= 1000) return `R$ ${(value / 1000).toFixed(1)}k`;
    return `R$ ${value.toFixed(0)}`;
};

export function DRESankey() {
    return (
        <div className="h-full w-full">
            <div className="px-6 py-3 flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300 uppercase tracking-widest">
                    Amazon-Style DRE Topology
                </h3>
                <Info size={14} className="text-slate-400" />
                <span className="text-xs text-slate-400">
                    Visão Amazon: Gross Profit vs Cost of Sales.
                    <span className="ml-1 text-red-700 font-bold">● Prejuízo Líquido</span> financia o déficit das Despesas Operacionais.
                </span>
            </div>

            <div className="w-full" style={{ height: "650px" }}>
                <ResponsiveSankey
                    data={data}
                    margin={{ top: 40, right: 160, bottom: 40, left: 50 }}
                    align="start"
                    sort="auto"
                    colors={(node: any) => node.nodeColor || "#cccccc"}
                    nodeOpacity={1}
                    nodeHoverOthersOpacity={0.35}
                    nodeThickness={24}
                    nodeInnerPadding={3}
                    nodeSpacing={32}
                    nodeBorderWidth={0}
                    nodeBorderRadius={3}
                    linkOpacity={0.4}
                    linkHoverOthersOpacity={0.1}
                    linkContract={3}
                    enableLinkGradient={true}
                    labelPosition="outside"
                    labelOrientation="horizontal"
                    labelPadding={12}
                    labelTextColor={{
                        from: "color",
                        modifiers: [["darker", 1]],
                    }}
                    label={(node: any) =>
                        `${node.id}  ${formatShort(node.value)}`
                    }
                    nodeTooltip={({ node }: { node: any }) => (
                        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 rounded-lg shadow-xl z-50 text-xs text-slate-900 dark:text-slate-100">
                            <div className="flex items-center gap-2 mb-1">
                                <span
                                    className="w-3 h-3 rounded-sm inline-block"
                                    style={{ backgroundColor: node.color }}
                                />
                                <strong>{node.id}</strong>
                            </div>
                            <div className="font-mono text-sm font-bold">
                                {formatCurrency(node.value)}
                            </div>
                        </div>
                    )}
                    linkTooltip={({ link }: { link: any }) => (
                        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 rounded-lg shadow-xl z-50 text-xs text-slate-900 dark:text-slate-100">
                            <div className="flex items-center gap-1">
                                <span
                                    className="w-2 h-2 rounded-full inline-block"
                                    style={{
                                        backgroundColor:
                                            link.source.color,
                                    }}
                                />
                                <strong>{link.source.id}</strong>
                                <span className="mx-1 text-slate-400">→</span>
                                <span
                                    className="w-2 h-2 rounded-full inline-block"
                                    style={{
                                        backgroundColor:
                                            link.target.color,
                                    }}
                                />
                                <strong>{link.target.id}</strong>
                            </div>
                            <div className="mt-1 font-mono text-sm font-bold">
                                {formatCurrency(link.value)}
                            </div>
                        </div>
                    )}
                />
            </div>
        </div>
    );
}
