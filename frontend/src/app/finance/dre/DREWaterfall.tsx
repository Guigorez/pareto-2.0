"use client";

import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    Cell,
    LabelList,
} from "recharts";
import { Info } from "lucide-react";
import { DREResponse, DRELineItem } from "@/types/finance";

// ─── Props ────────────────────────────────────────────────────────────────────

interface DREWaterfallProps {
    data: DREResponse;
}

// ─── Formatting helpers ───────────────────────────────────────────────────────

const formatCurrency = (value: number) =>
    `R$ ${new Intl.NumberFormat("pt-BR", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(value)}`;

const formatShort = (value: number) => {
    if (Math.abs(value) >= 1000) return `R$ ${(value / 1000).toFixed(1)}k`;
    return `R$ ${value.toFixed(0)}`;
};

// ─── Waterfall data builder ───────────────────────────────────────────────────

interface WaterfallBar {
    name: string;
    range: [number, number];
    color: string;
    isTotal: boolean;
}

function buildWaterfallData(dre: DREResponse): WaterfallBar[] {
    // Helper to find a line item by key across all blocks
    const findItem = (key: string): DRELineItem | undefined => {
        for (const block of dre.blocks) {
            const found = block.items.find((i) => i.key === key);
            if (found) return found;
        }
        return undefined;
    };

    const taxes = findItem("impostos")?.value ?? 0;
    const devolucoes = findItem("devolucoes")?.value ?? 0;
    const cmv = findItem("cmv")?.value ?? 0;
    const lisaVariavel = findItem("lisa_variavel")?.value ?? 0;
    const taxasMarketplace = findItem("taxas_marketplace")?.value ?? 0;
    const frete = findItem("frete")?.value ?? 0;
    const ads = findItem("ads")?.value ?? 0;

    // Sum all fixed expenses (Block 4 subitems)
    const fixedBlock = dre.blocks.find((b) => b.id === "fixed");
    const totalFixed = fixedBlock
        ? fixedBlock.items.reduce((acc, i) => acc + i.value, 0)
        : 0;

    // Sum all financial expenses (Block 5 subitems)
    const financialBlock = dre.blocks.find((b) => b.id === "financial");
    const totalFinancial = financialBlock
        ? financialBlock.items.reduce((acc, i) => acc + i.value, 0)
        : 0;

    const g = dre.gross_revenue;
    const nr = dre.net_revenue;
    const gp = dre.gross_profit;
    const cm = dre.contribution_margin;
    const ebitda = dre.ebitda;
    const ni = dre.net_income;

    const bars: WaterfallBar[] = [
        { name: "Fat. Bruto", range: [0, g], color: "#555555", isTotal: true },
        { name: "Impostos", range: [nr + devolucoes, g], color: "#e74c3c", isTotal: false },
        { name: "Devoluções", range: [nr, nr + devolucoes], color: "#e74c3c", isTotal: false },
        { name: "Rec. Líquida", range: [0, nr], color: "#7f8c8d", isTotal: true },
        { name: "CMV", range: [gp + lisaVariavel, nr], color: "#e74c3c", isTotal: false },
        { name: "Lisa Variável", range: [gp, gp + lisaVariavel], color: "#e74c3c", isTotal: false },
        { name: "Lucro Bruto", range: [0, gp], color: "#95a5a6", isTotal: true },
        { name: "Marketplace", range: [cm + frete + ads, gp], color: "#e74c3c", isTotal: false },
        { name: "Frete", range: [cm + ads, cm + frete + ads], color: "#e74c3c", isTotal: false },
        { name: "ADS", range: [cm, cm + ads], color: "#e74c3c", isTotal: false },
        { name: "Margem Contrib.", range: [0, cm], color: "#3498db", isTotal: true },
        { name: "Desp. Fixas", range: [ebitda, cm], color: "#e74c3c", isTotal: false },
        { name: "EBITDA", range: [0, ebitda], color: ebitda >= 0 ? "#2ecc71" : "#c0392b", isTotal: true },
        { name: "Desp. Fin.", range: [ni, ebitda], color: "#e74c3c", isTotal: false },
        {
            name: ni >= 0 ? "Lucro Líquido" : "Prejuízo Líquido",
            range: [0, ni],
            color: ni >= 0 ? "#27ae60" : "#c0392b",
            isTotal: true
        },
    ];

    // Filter out bars that are zero-width (no impact) to keep the chart clean
    return bars.filter((b) => Math.abs(b.range[1] - b.range[0]) > 0.01 || b.isTotal);
}

// ─── Custom tooltip ───────────────────────────────────────────────────────────

const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
        const item: WaterfallBar = payload[0].payload;
        const delta = Math.abs(item.range[1] - item.range[0]);
        return (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 rounded-lg shadow-xl z-50 text-xs text-slate-900 dark:text-slate-100">
                <div className="flex items-center gap-2 mb-1">
                    <span className="w-3 h-3 rounded-sm inline-block" style={{ backgroundColor: item.color }} />
                    <strong>{label}</strong>
                </div>
                <div className="font-mono text-sm font-bold">{formatCurrency(delta)}</div>
                <div className="text-xs text-slate-500 mt-1">{item.isTotal ? "Saldo" : "Movimentação"}</div>
            </div>
        );
    }
    return null;
};

// ─── Custom bar label ─────────────────────────────────────────────────────────

const renderBarLabel = ({ x, y, width, index, value }: any) => {
    // We only have access to entry via closure, so we re-read from the dataset
    // This is rendered as static SVG text above the bar
    const delta = Array.isArray(value) ? Math.abs(value[1] - value[0]) : Math.abs(value);
    return (
        <text x={x + width / 2} y={y - 6} fill="#666" textAnchor="middle" fontSize={9} fontWeight="bold">
            {formatShort(delta)}
        </text>
    );
};

// ─── Component ────────────────────────────────────────────────────────────────

export function DREWaterfall({ data }: DREWaterfallProps) {
    const waterfallData = buildWaterfallData(data);
    const netIncome = data.net_income;

    return (
        <div className="h-full w-full">
            <div className="px-6 py-3 flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300 uppercase tracking-widest">
                    Waterfall — DRE
                </h3>
                <Info size={14} className="text-slate-400" />
                <span className="text-xs text-slate-400">
                    Evolução do resultado — {data.period_label}.{" "}
                    {netIncome < 0 ? (
                        <span className="text-red-600 font-bold">● Prejuízo Líquido</span>
                    ) : (
                        <span className="text-emerald-600 font-bold">● Lucro Líquido</span>
                    )}
                </span>
            </div>

            <div className="w-full h-[500px] px-4">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                        data={waterfallData}
                        margin={{ top: 24, right: 30, left: 20, bottom: 5 }}
                    >
                        <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
                        <XAxis
                            dataKey="name"
                            axisLine={false}
                            tickLine={false}
                            tick={{ fontSize: 10, fill: "#888" }}
                            interval={0}
                            angle={-40}
                            textAnchor="end"
                            height={60}
                        />
                        <YAxis
                            tickFormatter={formatShort}
                            axisLine={false}
                            tickLine={false}
                            tick={{ fontSize: 10, fill: "#888" }}
                        />
                        <Tooltip content={<CustomTooltip />} cursor={{ fill: "transparent" }} />
                        <Bar dataKey="range" radius={[2, 2, 2, 2]} minPointSize={2}>
                            {waterfallData.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.color} />
                            ))}
                            <LabelList dataKey="range" content={renderBarLabel} />
                        </Bar>
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
}
