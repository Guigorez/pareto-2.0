"use client";

import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    ResponsiveContainer,
    Cell,
    LabelList,
} from "recharts";
import { Info } from "lucide-react";

// ============================================================
// DRE Waterfall Chart
// Visualiza a evolução do resultado mês a mês
// ============================================================

const data = [
    { name: "Faturamento Bruto", range: [0, 112723.73], color: "#555555", isTotal: true },
    { name: "Impostos", range: [101394.97, 112723.73], color: "#e74c3c", isTotal: false },
    { name: "Receita Líquida", range: [0, 101394.97], color: "#7f8c8d", isTotal: true },
    { name: "CMV", range: [46016.72, 101394.97], color: "#e74c3c", isTotal: false },
    { name: "Lisa Variável", range: [37753.37, 46016.72], color: "#e74c3c", isTotal: false },
    { name: "Lucro Bruto", range: [0, 37753.37], color: "#95a5a6", isTotal: true },
    { name: "Fulfillment", range: [28847.97, 37753.37], color: "#e74c3c", isTotal: false },
    { name: "Sales & Mkt", range: [2889.58, 28847.97], color: "#e74c3c", isTotal: false },
    { name: "Gastos Fixos", range: [-5020.58, 2889.58], color: "#e74c3c", isTotal: false },
    { name: "Desp. Financeiras", range: [-11751.06, -5020.58], color: "#e74c3c", isTotal: false },
    { name: "Prejuízo Líquido", range: [0, -11751.06], color: "#c0392b", isTotal: true },
];

const formatCurrency = (value: number) =>
    `R$ ${new Intl.NumberFormat("pt-BR", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(value)}`;

const formatShort = (value: number) => {
    if (Math.abs(value) >= 1000) return `R$ ${(value / 1000).toFixed(1)}k`;
    return `R$ ${value.toFixed(0)}`;
};

// Custom Tooltip
const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
        const item = payload[0].payload;
        // Range is [min, max]. Calculate delta.
        // If isTotal, value is just the max (or min if negative).
        // Actually, let's just show range end - start.
        const start = item.range[0];
        const end = item.range[1];
        const delta = end - start;

        // However, for negative columns (Despesas), the delta is positive in magnitude but represents a cost.
        // Wait, range [101394.97, 112723.73] -> delta is positive.
        // But semantically it's a subtraction from Faturamento.

        const displayValue = item.isTotal ? (end !== 0 ? end : start) : delta;
        // Logic for total: if range [0, 100], value is 100. If [0, -100], value is -100.
        // Logic for parts: range [100, 110] -> delta 10.
        // Let's refine based on user intent.

        return (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 rounded-lg shadow-xl z-50 text-xs text-slate-900 dark:text-slate-100">
                <div className="flex items-center gap-2 mb-1">
                    <span
                        className="w-3 h-3 rounded-sm inline-block"
                        style={{ backgroundColor: item.color }}
                    />
                    <strong>{label}</strong>
                </div>
                <div className="font-mono text-sm font-bold">
                    {/* Show simple delta if not total, or absolute value if total? */}
                    {/* The array represents [start, end]. The magnitude is abs(end - start). */}
                    {formatCurrency(Math.abs(end - start))}
                </div>
                <div className="text-xs text-slate-500 mt-1">
                    {item.isTotal ? "Saldo Final" : "Movimentação"}
                </div>
            </div>
        );
    }
    return null;
};

// Custom Label
const renderCustomBarLabel = ({ x, y, width, height, value, index }: any) => {
    const item = data[index];
    const range = item.range;
    // We want to label the top of positive bars and bottom of negative bars?
    // Or just simple value.
    const val = item.isTotal ? (range[1] !== 0 ? range[1] : range[0]) : (range[1] - range[0]);
    // Simplification: just show magnitude formatted.

    // Position: if bar is tall enough, put inside. Else outside.
    // Let's put on top for positive, bottom for negative.
    // For floating bars, put on top of the bar always?

    // Nivo logic was simpler. Recharts labels are inside by default or controlled by `position`.
    return (
        <text
            x={x + width / 2}
            y={y - 10}
            fill="#666"
            textAnchor="middle"
            fontSize={10}
            fontWeight="bold"
        >
            {formatShort(Math.abs(range[1] - range[0]))}
        </text>
    );
};

export function DREWaterfall() {
    return (
        <div className="h-full w-full">
            <div className="px-6 py-3 flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300 uppercase tracking-widest">
                    Waterfall — DRE
                </h3>
                <Info size={14} className="text-slate-400" />
                <span className="text-xs text-slate-400">
                    Evolução do resultado.
                    <span className="ml-1 text-red-700 font-bold">● Prejuízo Líquido</span> cruza a linha zero.
                </span>
            </div>

            <div className="w-full h-[500px] px-4">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                        data={data}
                        margin={{
                            top: 20,
                            right: 30,
                            left: 20,
                            bottom: 5,
                        }}
                    >
                        <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
                        <XAxis
                            dataKey="name"
                            axisLine={false}
                            tickLine={false}
                            tick={{ fontSize: 10, fill: '#888' }}
                            interval={0}
                            angle={-45} // Rotate labels if tight
                            textAnchor="end"
                            height={60}
                        />
                        <YAxis
                            tickFormatter={formatShort}
                            axisLine={false}
                            tickLine={false}
                            tick={{ fontSize: 10, fill: '#888' }}
                        />
                        <Tooltip content={<CustomTooltip />} cursor={{ fill: 'transparent' }} />
                        <Bar dataKey="range" radius={[2, 2, 2, 2]} minPointSize={2}>
                            {data.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.color} />
                            ))}
                            <LabelList content={renderCustomBarLabel} />
                        </Bar>
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
}
