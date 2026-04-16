import { useMemo } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { MeetingKPI } from "../ui/MeetingKPI";
import { MeetingChartCard } from "../ui/MeetingChartCard";

const intlCurrency = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const intlNumber = new Intl.NumberFormat("pt-BR", {
  maximumFractionDigits: 0,
});

export function ExecutiveView({ hookData }: { hookData: any }) {
  const {
    kpiRevenue,
    kpiOrders,
    kpiTicket,
    displayedContributionMargin,
    revenueDelta,
    ordersDelta,
    ticketDelta,
    dailySeries,
    annualRevenueComparisonSeries,
    monthSeries,
    dreEvolution,
    dailyVolumeSeries,
    monthlyChannelSeries,
  } = hookData;

  return (
    <div className="flex flex-col gap-6 w-full">
      {/* KPIs */}
      <div className="grid gap-4 md:grid-cols-4">
        <MeetingKPI
          label="RECEITA BRUTA"
          value={intlCurrency.format(kpiRevenue)}
          trend={revenueDelta}
        />
        <MeetingKPI
          label="PEDIDOS"
          value={intlNumber.format(kpiOrders)}
          trend={ordersDelta}
        />
        <MeetingKPI
          label="TICKET MÉDIO"
          value={intlCurrency.format(kpiTicket)}
          trend={ticketDelta}
        />
        <MeetingKPI
          label="MARGEM DE CONTRIBUIÇÃO"
          value={intlCurrency.format(displayedContributionMargin)}
          trend={null} // Margem nao tem comparativo automatico de KPI aqui
        />
      </div>

      {/* Charts Grid */}
      <div className="grid gap-6 md:grid-cols-2">
        <MeetingChartCard title="Evolução Diária" subtitle="Receita e Pedidos no mês atual">
          <ResponsiveContainer width="100%" height={260} className={"px-4"}>
            <ComposedChart data={dailySeries}>
              <defs>
                <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#818cf8" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#818cf8" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-slate-200 dark:stroke-white/5" />
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} />
              <YAxis yAxisId="left" tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} tickFormatter={(v) => `R$${v / 1000}k`} />
              <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)" }}
                formatter={(val: number, name: string) => [name === "revenue" ? intlCurrency.format(val) : val, name === "revenue" ? "Receita" : "Pedidos"]}
                labelStyle={{ fontWeight: "bold", color: "#0f172a" }}
              />
              <Area yAxisId="left" type="monotone" dataKey="revenue" stroke="#818cf8" strokeWidth={2} fillOpacity={1} fill="url(#colorRevenue)" />
              <Line yAxisId="right" type="monotone" dataKey="orders" stroke="#cbd5e1" strokeWidth={2} dot={{ r: 3, fill: "#cbd5e1" }} />
            </ComposedChart>
          </ResponsiveContainer>
        </MeetingChartCard>

        <MeetingChartCard title="Comparativo YOY" subtitle="Receita mensal: Ano Atual vs Anterior">
          <ResponsiveContainer width="100%" height={260} className={"px-4"}>
            <BarChart data={annualRevenueComparisonSeries}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-slate-200 dark:stroke-white/5" />
              <XAxis dataKey="month" tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} tickFormatter={(v) => `R$${v / 1000}k`} />
              <Tooltip
                contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)" }}
                formatter={(val: number) => intlCurrency.format(val)}
                labelStyle={{ fontWeight: "bold", color: "#0f172a" }}
              />
              <Legend wrapperStyle={{ fontSize: "11px", fontWeight: "bold" }} />
              <Bar dataKey="anterior" name="Ano Anterior" fill="#e2e8f0" radius={[4, 4, 0, 0]} barSize={20} />
              <Bar dataKey="atual" name="Ano Atual" fill="#0f172a" radius={[4, 4, 0, 0]} className="dark:fill-white" barSize={20} />
            </BarChart>
          </ResponsiveContainer>
        </MeetingChartCard>

        <MeetingChartCard title="Evolução Diária de Volume" subtitle="Quantidade de itens vendidos no mês atual">
          <ResponsiveContainer width="100%" height={260} className={"px-4"}>
            <BarChart data={dailyVolumeSeries}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-slate-200 dark:stroke-white/5" />
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)" }}
                formatter={(val: number) => [val, "Itens"]}
                labelStyle={{ fontWeight: "bold", color: "#0f172a" }}
              />
              <Bar dataKey="qty" fill="#94a3b8" radius={[4, 4, 0, 0]} barSize={20} />
            </BarChart>
          </ResponsiveContainer>
        </MeetingChartCard>

        <MeetingChartCard title="Evolução por Canal (Histórico)" subtitle="Faturamento mensal dos principais canais" className="md:col-span-2">
          <ResponsiveContainer width="100%" height={280} className={"px-4"}>
            <ComposedChart data={monthlyChannelSeries}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-slate-200 dark:stroke-white/5" />
              <XAxis dataKey="monthLabel" tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} tickFormatter={(v) => `R$${v / 1000}k`} />
              <Tooltip
                contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)" }}
                formatter={(val: number) => intlCurrency.format(val)}
              />
              <Legend wrapperStyle={{ fontSize: "11px", fontWeight: "bold" }} />
              {monthlyChannelSeries.length > 0 && Object.keys(monthlyChannelSeries[0])
                .filter(k => k !== 'monthLabel')
                .map((key, idx) => (
                  <Area
                    key={key}
                    type="monotone"
                    dataKey={key}
                    stackId="1"
                    stroke={['#0f172a', '#818cf8', '#94a3b8', '#cbd5e1'][idx % 4]}
                    fill={['#0f172a', '#818cf8', '#94a3b8', '#cbd5e1'][idx % 4]}
                    fillOpacity={0.6}
                  />
                ))
              }
            </ComposedChart>
          </ResponsiveContainer>
        </MeetingChartCard>

        <MeetingChartCard title="Evolução Geral" subtitle="Receita, Ticket Médio e Pedidos" className="md:col-span-2">
          <ResponsiveContainer width="100%" height={280} className={"px-4"}>
            <ComposedChart data={monthSeries}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-slate-200 dark:stroke-white/5" />
              <XAxis dataKey="monthLabel" tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} />
              <YAxis yAxisId="left" tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} tickFormatter={(v) => `R$${v / 1000}k`} />
              <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)" }}
                formatter={(val: number, name: string) => [
                  name === "revenue" ? intlCurrency.format(val) : name === "ticket" ? intlCurrency.format(val) : val,
                  name === "revenue" ? "Receita" : name === "ticket" ? "Ticket Médio" : "Pedidos"
                ]}
              />
              <Legend wrapperStyle={{ fontSize: "11px", fontWeight: "bold" }} />
              <Bar yAxisId="left" dataKey="revenue" name="Receita" fill="#e2e8f0" radius={[4, 4, 0, 0]} />
              <Line yAxisId="right" type="monotone" dataKey="ticket" name="Ticket Médio" stroke="#818cf8" strokeWidth={3} dot={{ r: 4 }} />
              <Line yAxisId="right" type="monotone" dataKey="orders" name="Pedidos" stroke="#0f172a" strokeDasharray="4 4" strokeWidth={2} className="dark:stroke-white" />
            </ComposedChart>
          </ResponsiveContainer>
        </MeetingChartCard>
      </div>
    </div>
  );
}
