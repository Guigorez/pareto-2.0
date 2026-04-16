import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, ComposedChart, Line, Legend, LineChart } from "recharts";
import { MeetingChartCard } from "../ui/MeetingChartCard";
import { cn } from "@/lib/utils";

const intlCurrency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

// TODO: Integrar com a API via useMeetingBI (novo endpoint necessario para retornar matriz de UFs cruzada com Marketplace)
const MOCK_HEATMAP_DATA = [
  { uf: "SP", ML: 45000, Shopee: 18000, Amazon: 35000, Olist: 12000 },
  { uf: "RJ", ML: 15000, Shopee: 14000, Amazon: 9000, Olist: 5000 },
  { uf: "MG", ML: 12000, Shopee: 11000, Amazon: 7000, Olist: 6000 },
  { uf: "PR", ML: 9000, Shopee: 6000, Amazon: 5000, Olist: 4000 },
  { uf: "SC", ML: 8500, Shopee: 4000, Amazon: 4500, Olist: 3000 },
  { uf: "BA", ML: 5000, Shopee: 12000, Amazon: 2000, Olist: 1500 },
  { uf: "CE", ML: 3000, Shopee: 9000, Amazon: 1000, Olist: 1000 },
  { uf: "PE", ML: 4000, Shopee: 8000, Amazon: 1500, Olist: 1200 },
  { uf: "RS", ML: 7000, Shopee: 3000, Amazon: 4000, Olist: 3000 },
  { uf: "DF", ML: 6000, Shopee: 2000, Amazon: 3000, Olist: 2000 },
];
const HEATMAP_CHANNELS = ["ML", "Shopee", "Amazon", "Olist"];
const formatCompactCurrency = (val: number) => new Intl.NumberFormat('pt-BR', { notation: "compact", compactDisplay: "short" }).format(val);

export function FreightGeoView({ hookData }: { hookData: any }) {
  const { 
    topStatesSeries, 
    ufVolumeValueSeries, 
    freightTicketMonthlySeries 
  } = hookData;

  const maxHeatmapValue = useMemo(() => {
    let max = 0;
    MOCK_HEATMAP_DATA.forEach(row => {
      HEATMAP_CHANNELS.forEach(ch => {
        if (row[ch as keyof typeof row] > max) max = row[ch as keyof typeof row] as number;
      });
    });
    return max;
  }, []);

  return (
    <div className="grid gap-6 md:grid-cols-2">
      {/* Detalhamento por UF - Volume e Preço Médio */}
      <MeetingChartCard title="Métricas por Estado" subtitle="Volume vs Ticket Médio por UF">
        <ResponsiveContainer width="100%" height={260} className={"px-4"}>
          <ComposedChart data={ufVolumeValueSeries}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-slate-200 dark:stroke-white/5" />
            <XAxis dataKey="uf" tick={{ fontSize: 10, fill: "#64748b", fontWeight: "bold" }} axisLine={false} tickLine={false} />
            <YAxis yAxisId="left" tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
            <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} tickFormatter={(v) => `R$${v}`} />
            <Tooltip
              contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)" }}
            />
            <Legend wrapperStyle={{ fontSize: "11px", fontWeight: "bold" }} />
            <Bar yAxisId="left" dataKey="quantity" name="Volume" fill="#cbd5e1" radius={[4, 4, 0, 0]} barSize={20} />
            <Line yAxisId="right" type="monotone" dataKey="avgUnit" name="Ticket Médio" stroke="#0f172a" strokeWidth={2} dot={{ r: 3 }} />
          </ComposedChart>
        </ResponsiveContainer>
      </MeetingChartCard>

      {/* Top Estados */}
      <MeetingChartCard title="Faturamento Bruto Regional" subtitle="Ranking de UFs em Volume/Faturamento global">
        <ResponsiveContainer width="100%" height={260} className={"px-4"}>
          <BarChart data={topStatesSeries} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-slate-200 dark:stroke-white/5" />
            <XAxis dataKey="uf" tick={{ fontSize: 10, fill: "#64748b", fontWeight: "bold" }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} tickFormatter={(v) => `R$${v / 1000}k`} />
            <Tooltip
              cursor={{ fill: "transparent" }}
              contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)" }}
              formatter={(val: number) => intlCurrency.format(val)}
            />
            <Bar dataKey="revenue" name="Receita" fill="#0f172a" radius={[4, 4, 0, 0]} className="dark:fill-white" barSize={24} />
          </BarChart>
        </ResponsiveContainer>
      </MeetingChartCard>

      {/* Heatmap Novo */}
      <MeetingChartCard title="Matriz de Perfil Demográfico" subtitle="Faturamento fatiado por UF e Canal (Mocked data)" className="md:col-span-2 overflow-x-auto p-0 border-t-8 border-t-slate-900 dark:border-t-white">
        <div className="p-4 md:p-6 w-full min-w-[700px]">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className="p-3 text-left w-20"></th>
                {HEATMAP_CHANNELS.map(ch => (
                  <th key={ch} className="p-3 text-center text-[10px] font-black uppercase tracking-widest text-slate-500 w-32 border-b border-slate-100 dark:border-slate-800">
                    {ch}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {MOCK_HEATMAP_DATA.map((row) => (
                <tr key={row.uf} className="group">
                  <td className="p-3 text-[11px] font-black tracking-widest text-slate-400 group-hover:text-slate-900 transition-colors uppercase border-r border-slate-50 dark:border-slate-800/50">
                    {row.uf}
                  </td>
                  {HEATMAP_CHANNELS.map(ch => {
                    const val = row[ch as keyof typeof row] as number;
                    const intensity = val / maxHeatmapValue;
                    return (
                      <td key={ch} className="p-1">
                        <div className="relative h-12 w-full rounded-md flex items-center justify-center transition-all hover:scale-105 hover:shadow-md cursor-crosshair group/cell">
                          <div 
                            className="absolute inset-0 rounded-md bg-slate-900 dark:bg-white"
                            style={{ opacity: Math.max(0.04, intensity) }}
                          />
                          <span className={cn(
                            "relative z-10 text-[11px] font-mono font-bold font-black",
                            intensity > 0.4 ? "text-white dark:text-[#0a0a0a]" : "text-slate-700 dark:text-slate-300"
                          )}>
                            R${formatCompactCurrency(val)}
                          </span>
                          <div className="absolute opacity-0 group-hover/cell:opacity-100 transition-opacity z-50 bottom-full mb-2 bg-slate-900 text-white text-[10px] py-1 px-2 rounded-lg whitespace-nowrap pointer-events-none shadow-xl border border-slate-700">
                            {row.uf} - {ch}: {intlCurrency.format(val)}
                          </div>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-8 flex items-center gap-4 text-[9px] font-bold uppercase tracking-widest text-slate-400 justify-end pr-4">
            <span>Menos Relevante</span>
            <div className="w-48 h-3 rounded-full bg-gradient-to-r from-slate-100 dark:from-slate-800 to-slate-900 dark:to-white" />
            <span>Muito Forte</span>
          </div>
        </div>
      </MeetingChartCard>

      {/* Ticket vs Frete */}
      <MeetingChartCard title="Impacto do Frete" subtitle="Ticket Bruto vs Líquido Mensal" className="md:col-span-2">
        <ResponsiveContainer width="100%" height={280} className={"px-4"}>
          <LineChart data={freightTicketMonthlySeries}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-slate-200 dark:stroke-white/5" />
            <XAxis dataKey="monthLabel" tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} tickFormatter={(v) => `R$${v}`} />
            <Tooltip
              contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)" }}
              formatter={(val: number) => intlCurrency.format(val)}
            />
            <Legend wrapperStyle={{ fontSize: "11px", fontWeight: "bold" }} />
            <Line type="monotone" dataKey="ticketWithFreight" name="Ticket Bruto" stroke="#94a3b8" strokeDasharray="3 3" strokeWidth={2} dot={false} />
            <Line type="monotone" dataKey="ticketWithoutFreight" name="Ticket Líquido" stroke="#818cf8" strokeWidth={3} dot={{ r: 3 }} />
          </LineChart>
        </ResponsiveContainer>
      </MeetingChartCard>
    </div>
  );
}
