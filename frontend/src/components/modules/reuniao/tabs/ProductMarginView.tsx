import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis, ComposedChart, Line, Cell } from "recharts";
import { MeetingChartCard } from "../ui/MeetingChartCard";
import { MeetingProductStarTable } from "../ui/MeetingProductStarTable";

const intlCurrency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const intlPercent = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });

export function ProductMarginView({ hookData }: { hookData: any }) {
  const { 
    topProducts, 
    marginScatter, 
    idealScatterSeries, 
    cmvInvestmentSeries, 
    quadrantSeries, 
    worstMargins,
    topProductsVolumeSeries,
    ticketIdealBar
  } = hookData;

  return (
    <div className="grid gap-6 md:grid-cols-2">
      {/* Star Table - Ranking Global de Produtos */}
      <MeetingChartCard title="Desempenho de Produtos" subtitle="Ranking geral por volume, faturamento, ACOS/TACOS e margem" className="md:col-span-2 p-0 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.08)] ring-2 ring-slate-900/5 dark:ring-white/10 dark:shadow-[0_4px_20px_-4px_rgba(255,255,255,0.05)] bg-gradient-to-b from-white to-slate-50/50 dark:from-[#0a0a0a] dark:to-slate-900/20">
        <MeetingProductStarTable products={topProducts} />
      </MeetingChartCard>

      {/* Margem Bruta Dispersao */}
      <MeetingChartCard title="Dispersão de Margem Bruta" subtitle="Margem (Y) vs Volume (X)" className="md:col-span-2">
        <ResponsiveContainer width="100%" height={320} className={"px-4"}>
          <ScatterChart>
            <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-slate-200 dark:stroke-white/5" />
            <XAxis dataKey="x" type="number" name="Volume" tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
            <YAxis dataKey="y" type="number" name="Margem" tick={{ fontSize: 10, fill: "#64748b" }} tickFormatter={(v) => `R$${v}`} axisLine={false} tickLine={false} />
            <ZAxis dataKey="z" range={[50, 400]} name="Receita" />
            <Tooltip
              cursor={{ strokeDasharray: "3 3" }}
              contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)" }}
              formatter={(val: number, name: string) => [
                name === "Margem" || name === "Receita" ? intlCurrency.format(val) : val,
                name
              ]}
              labelFormatter={() => ""}
            />
            <Scatter name="Produtos" data={marginScatter} fill="#818cf8" fillOpacity={0.7} />
          </ScatterChart>
        </ResponsiveContainer>
      </MeetingChartCard>

      {/* Dispersao Real vs Ideal */}
      <MeetingChartCard title="Dispersão Ticket Ideal" subtitle="Receita (Y) vs Delta Ideal (X)" className="md:col-span-2">
        <ResponsiveContainer width="100%" height={300} className={"px-4"}>
          <ScatterChart>
            <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-slate-200 dark:stroke-white/5" />
            <XAxis dataKey="delta" type="number" name="Delta Ideal" tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} tickFormatter={(v) => `R$${v}`} />
            <YAxis dataKey="revenue" type="number" name="Receita" tick={{ fontSize: 10, fill: "#64748b" }} tickFormatter={(v) => `R$${v / 1000}k`} axisLine={false} tickLine={false} />
            <ZAxis dataKey="quantity" range={[50, 400]} name="Pedidos" />
            <Tooltip
              cursor={{ strokeDasharray: "3 3" }}
              contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)" }}
              formatter={(val: number, name: string) => [
                name === "Receita" || name === "Delta Ideal" ? intlCurrency.format(val) : val,
                name
              ]}
            />
            <Scatter name="Ticket" data={idealScatterSeries} fill="#cbd5e1" className="dark:fill-slate-600" />
          </ScatterChart>
        </ResponsiveContainer>
      </MeetingChartCard>

      {/* CMV x Investimento */}
      <MeetingChartCard title="CMV x Investimento" subtitle="Custo vs Ads vs Taxas (Mensal)" className="md:col-span-2">
        <ResponsiveContainer width="100%" height={260} className={"px-4"}>
          <ComposedChart data={cmvInvestmentSeries}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-slate-200 dark:stroke-white/5" />
            <XAxis dataKey="monthLabel" tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} tickFormatter={(v) => `R$${Math.abs(v) / 1000}k`} />
            <Tooltip
              contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)" }}
              formatter={(val: number, name: string) => [intlCurrency.format(Math.abs(val)), name]}
            />
            <Legend wrapperStyle={{ fontSize: "11px", fontWeight: "bold" }} />
            <Bar dataKey="cmv" name="CMV" fill="#94a3b8" radius={[0, 0, 4, 4]} />
            <Bar dataKey="taxas" name="Taxas" fill="#818cf8" radius={[0, 0, 4, 4]} />
            <Bar dataKey="frete" name="Frete" fill="#475569" radius={[0, 0, 4, 4]} />
            <Line type="monotone" dataKey="ads" name="Ads" stroke="#f43f5e" strokeWidth={3} dot={{ r: 4 }} />
          </ComposedChart>
        </ResponsiveContainer>
      </MeetingChartCard>

      {/* Ticket Ideal Bar Comparison */}
      <MeetingChartCard title="Ticket Médio: Real vs Ideal" subtitle="Ideal baseado em Mark-up (1.9x sobre custo)">
        <ResponsiveContainer width="100%" height={260} className={"px-4"}>
          <BarChart data={ticketIdealBar}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-slate-200 dark:stroke-white/5" />
            <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#64748b", fontWeight: "bold" }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} tickFormatter={(v) => `R$${v}`} />
            <Tooltip
              contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)" }}
              formatter={(val: number) => intlCurrency.format(val)}
            />
            <Bar dataKey="value" fill="#818cf8" radius={[4, 4, 0, 0]} barSize={40}>
              {ticketIdealBar.map((entry: any, index: number) => (
                <Cell key={`cell-${index}`} fill={index === 0 ? "#0f172a" : "#818cf8"} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </MeetingChartCard>

      {/* Faturamento por Quadrante */}
      <MeetingChartCard title="Faturamento por Quadrante" subtitle="Divisão por categoria de produto">
        <ResponsiveContainer width="100%" height={260} className={"px-4"}>
          <BarChart data={quadrantSeries} layout="vertical">
            <CartesianGrid strokeDasharray="3 3" horizontal={false} className="stroke-slate-200 dark:stroke-white/5" />
            <XAxis type="number" tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} tickFormatter={(v) => `R$${v / 1000}k`} />
            <YAxis type="category" dataKey="name" tick={{ fontSize: 10, fill: "#64748b", fontWeight: "bold" }} axisLine={false} tickLine={false} width={100} />
            <Tooltip
              contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)" }}
              formatter={(val: number) => intlCurrency.format(val)}
            />
            <Bar dataKey="value" fill="#94a3b8" radius={[0, 4, 4, 0]} barSize={20} />
          </BarChart>
        </ResponsiveContainer>
      </MeetingChartCard>

      {/* Top Produtos - Ranking de Volume */}
      <MeetingChartCard title="Top 20 por Volume" subtitle="Produtos com maior giro (unidades)" className="md:col-span-2">
        <div className="flex flex-col px-6 pb-6">
          <div className="flex justify-between border-b-2 border-slate-900 pb-2 mb-2 dark:border-white">
            <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Produto</span>
            <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Volume Vendido</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12">
            {[...topProductsVolumeSeries].slice(0, 20).map((p: any, i: number) => (
              <div key={i} className="flex justify-between py-1.5 border-b border-dashed border-slate-200 dark:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-white/[0.01] -mx-2 px-2 rounded-lg items-center transition-colors">
                <span className="text-[11px] font-bold tracking-tight text-slate-900 dark:text-white truncate pr-4">{i + 1}. {p.product_name}</span>
                <span className="text-[11px] font-mono font-black text-slate-950 dark:text-white">{p.qty} un</span>
              </div>
            ))}
          </div>
        </div>
      </MeetingChartCard>

      {/* Top Produtos removido para dar lugar à Star Table que agora é a principal e mais completa */}
      
    </div>
  );
}
