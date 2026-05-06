import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Pie, PieChart, Cell } from "recharts";
import { MeetingChartCard } from "../ui/MeetingChartCard";

const intlCurrency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const intlPercent = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });

const CAT_COLORS = ["#0f172a", "#818cf8", "#94a3b8", "#cbd5e1"];

export function DeepDiveView({ hookData }: { hookData: any }) {
  const { 
    categoryRevenueSeries, 
    activeCategoryKeys, 
    genderByProduct, 
    freightTicketMonthlySeries,
    genderSeries,
    genderByChannel,
    categoryMarginSeries,
    categoryQtySeries
  } = hookData;

  return (
    <div className="grid gap-6 md:grid-cols-2">
      {/* Evolução de Margem por Categoria */}
      <MeetingChartCard title="Margem por Categoria" subtitle="Evolução percentual da margem bruta por família">
        <ResponsiveContainer width="100%" height={260} className={"px-4"}>
          <LineChart data={categoryMarginSeries}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-slate-200 dark:stroke-white/5" />
            <XAxis dataKey="monthLabel" tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} />
            <Tooltip
              contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)" }}
              formatter={(val: number | undefined) => `${(val ?? 0).toFixed(1)}%`}
            />
            <Legend wrapperStyle={{ fontSize: "11px", fontWeight: "bold" }} />
            {activeCategoryKeys.map((key: string, idx: number) => (
              <Line key={key} type="monotone" dataKey={key} stroke={CAT_COLORS[idx % CAT_COLORS.length]} strokeWidth={2} dot={{ r: 3 }} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </MeetingChartCard>

      {/* Evolução de Volume por Categoria */}
      <MeetingChartCard title="Volume por Categoria" subtitle="Quantidade mensal vendida por família">
        <ResponsiveContainer width="100%" height={260} className={"px-4"}>
          <BarChart data={categoryQtySeries}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-slate-200 dark:stroke-white/5" />
            <XAxis dataKey="monthLabel" tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} />
            <Tooltip
              contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)" }}
            />
            <Legend wrapperStyle={{ fontSize: "11px", fontWeight: "bold" }} />
            {activeCategoryKeys.map((key: string, idx: number) => (
              <Bar key={key} dataKey={key} stackId="a" fill={CAT_COLORS[idx % CAT_COLORS.length]} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </MeetingChartCard>

      {/* Categoria Faturamento Evolucao */}
      <MeetingChartCard title="Evolução por Categoria" subtitle="Receita mensal por top categorias" className="md:col-span-2">
        <ResponsiveContainer width="100%" height={280} className={"px-4"}>
          <LineChart data={categoryRevenueSeries}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-slate-200 dark:stroke-white/5" />
            <XAxis dataKey="monthLabel" tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} tickFormatter={(v) => `R$${v / 1000}k`} />
            <Tooltip
              contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)" }}
              formatter={(val: number | undefined) => intlCurrency.format(val ?? 0)}
            />
            <Legend wrapperStyle={{ fontSize: "11px", fontWeight: "bold" }} />
            {activeCategoryKeys.map((key: string, idx: number) => (
              <Line key={key} type="monotone" dataKey={key} stroke={CAT_COLORS[idx % CAT_COLORS.length]} strokeWidth={2} dot={{ r: 3 }} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </MeetingChartCard>

    </div>
  );
}

