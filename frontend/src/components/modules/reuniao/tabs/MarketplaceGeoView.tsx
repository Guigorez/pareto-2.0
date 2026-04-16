import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Pie, PieChart, Cell, ComposedChart, Line, Legend } from "recharts";
import { MeetingChartCard } from "../ui/MeetingChartCard";

const intlCurrency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const intlPercent = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });
const intlNumber = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });

const COLORS = ["#0f172a", "#818cf8", "#94a3b8", "#cbd5e1"];

export function MarketplaceGeoView({ hookData }: { hookData: any }) {
  const { 
    channelSeries, 
    storeShareSeries, 
    topStatesSeries, 
    monthlyChannelSeries,
    channelVolumeSeries,
    ufVolumeValueSeries,
    productMarketplaceRevenueSeries
  } = hookData;

  return (
    <div className="grid gap-6 md:grid-cols-2">
      {/* Receita por Canal */}
      <MeetingChartCard title="Faturamento por Canal" subtitle="Marketplaces vs Loja Virtual" className="md:col-span-2">
        <ResponsiveContainer width="100%" height={280} className={"px-4"}>
          <BarChart data={channelSeries} layout="vertical" margin={{ top: 0, right: 30, left: 20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} className="stroke-slate-200 dark:stroke-white/5" />
            <XAxis type="number" tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} tickFormatter={(v) => `R$${v / 1000}k`} />
            <YAxis type="category" dataKey="name" tick={{ fontSize: 10, fill: "#64748b", fontWeight: "bold" }} tickLine={false} axisLine={false} width={120} />
            <Tooltip
              contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)" }}
              cursor={{ fill: "transparent" }}
              formatter={(val: number, name: string) => [
                name === "revenue" ? intlCurrency.format(val) : val,
                name === "revenue" ? "Receita" : name
              ]}
              labelStyle={{ fontWeight: "bold", color: "#0f172a" }}
            />
            <Bar dataKey="revenue" name="Receita" fill="#818cf8" radius={[0, 4, 4, 0]} barSize={20} />
          </BarChart>
        </ResponsiveContainer>
      </MeetingChartCard>

      {/* Share de Vendas da Loja */}
      <MeetingChartCard title="Evolução Loja Própria" subtitle="Share do Site vs Marketplaces">
        <ResponsiveContainer width="100%" height={240} className={"px-4"}>
          <ComposedChart data={storeShareSeries}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-slate-200 dark:stroke-white/5" />
            <XAxis dataKey="monthLabel" tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} />
            <YAxis yAxisId="left" tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} tickFormatter={(v) => `R$${v / 1000}k`} />
            <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} />
            <Tooltip
              contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)" }}
              formatter={(val: number, name: string) => [
                name === "storeShare" ? intlPercent.format(val / 100) : intlCurrency.format(val),
                name === "storeShare" ? "Share Loja" : name === "storeRevenue" ? "Loja Própria" : "Marketplaces"
              ]}
            />
            <Bar yAxisId="left" dataKey="marketplaceRevenue" name="Marketplaces" stackId="a" fill="#e2e8f0" />
            <Bar yAxisId="left" dataKey="storeRevenue" name="Loja Própria" stackId="a" fill="#818cf8" />
            <Line yAxisId="right" type="monotone" dataKey="storeShare" name="Share Loja" stroke="#0f172a" strokeWidth={2} dot={{ r: 3 }} className="dark:stroke-white" />
          </ComposedChart>
        </ResponsiveContainer>
      </MeetingChartCard>

      {/* Volume por Canal */}
      <MeetingChartCard title="Canais por Volume" subtitle="Marketplaces vs Loja Virtual (unidades)">
        <ResponsiveContainer width="100%" height={240} className={"px-4"}>
          <PieChart>
            <Pie
              data={channelVolumeSeries}
              cx="50%"
              cy="50%"
              innerRadius={60}
              outerRadius={80}
              paddingAngle={5}
              dataKey="value"
            >
              {channelVolumeSeries.map((entry: any, index: number) => (
                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)" }}
            />
            <Legend wrapperStyle={{ fontSize: "11px", fontWeight: "bold" }} />
          </PieChart>
        </ResponsiveContainer>
      </MeetingChartCard>

      {/* Top Produtos por Canal / Marketplace */}
      <MeetingChartCard title="Top Produtos por Canal" subtitle="Maiores receitas cruzadas Marketplace vs Produto" className="md:col-span-2">
        <div className="flex flex-col px-6 pb-6">
          <div className="flex justify-between border-b-2 border-slate-900 pb-2 mb-2 dark:border-white">
            <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Canal - Produto</span>
            <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Receita</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12">
            {productMarketplaceRevenueSeries.map((p: any, i: number) => (
              <div key={i} className="flex justify-between py-1.5 border-b border-dashed border-slate-200 dark:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-white/[0.01] -mx-2 px-2 rounded-lg items-center transition-colors">
                <div className="flex flex-col truncate pr-4">
                  <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">{p.channel}</span>
                  <span className="text-[11px] font-bold tracking-tight text-slate-900 dark:text-white truncate">{p.product}</span>
                </div>
                <span className="text-[11px] font-mono font-black text-slate-950 dark:text-white">{intlCurrency.format(p.revenue)}</span>
              </div>
            ))}
          </div>
        </div>
      </MeetingChartCard>
    </div>
  );
}
