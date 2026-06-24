"use client";

import { MOCK_CHANNELS, MOCK_TREND, MOCK_TOTALS, formatBRL, type MockProduct } from "./mockData";
import { Package, Clock, Truck, MapPin } from "lucide-react";
import { ResponsiveContainer, ComposedChart, Area, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { cn } from "@/lib/utils";

interface Props {
  product: MockProduct;
  period: string;
}

export function ProductPanelLayered({ product, period }: Props) {
  const totalRev = MOCK_TOTALS.revenue;

  return (
    <div className="flex flex-col bg-[#000] min-h-full animate-in fade-in duration-500">
      {/* ═══ TOP STRIP: Product + KPIs ═══ */}
      <div className="flex flex-col md:flex-row border-b border-white/[0.06]">
        {/* Product info */}
        <div className="flex items-center gap-5 px-8 py-5 md:border-r border-white/[0.06] md:w-[380px] shrink-0">
          <div className="w-20 h-20 shrink-0 rounded-xl border border-white/[0.08] bg-[#0a0a0a] flex items-center justify-center overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={product.imageUrl} alt={product.name} className="w-full h-full object-contain p-1.5" />
          </div>
          <div className="flex flex-col gap-1 min-w-0">
            <h2 className="text-base font-medium text-[#ededed] tracking-tight leading-snug truncate">{product.name}</h2>
            <span className="font-mono text-white/25 text-[10px] tracking-widest">{product.sku}</span>
            <div className="flex gap-3 mt-1 text-[10px]">
              <span className="text-white/30 flex items-center gap-1"><Package className="w-2.5 h-2.5" />{product.stock}</span>
              <span className="text-white/30 flex items-center gap-1"><Clock className="w-2.5 h-2.5" />{product.coverageDays}d</span>
              <span className="text-white/30 flex items-center gap-1"><Truck className="w-2.5 h-2.5" />{product.reserved}</span>
            </div>
          </div>
        </div>

        {/* KPI strip */}
        <div className="flex-1 flex flex-wrap items-center gap-0">
          {[
            { label: "Receita", value: formatBRL(MOCK_TOTALS.revenue), color: "text-[#ededed]" },
            { label: "Margem R$", value: formatBRL(MOCK_TOTALS.margin), color: "text-[#4ade80]" },
            { label: "Margem %", value: `${MOCK_TOTALS.marginPercent.toFixed(1)}%`, color: "text-[#4ade80]" },
            { label: "Qtd Total", value: `${MOCK_TOTALS.qtySold}`, color: "text-white/70" },
            { label: "Pedidos", value: `${MOCK_TOTALS.orders}`, color: "text-white/70" },
            { label: "Ticket", value: formatBRL(MOCK_TOTALS.ticket), color: "text-white/70" },
          ].map(({ label, value, color }) => (
            <div key={label} className="flex flex-col gap-0.5 px-6 py-4 border-r border-white/[0.04] last:border-r-0">
              <span className="font-mono text-[8px] uppercase tracking-widest text-white/20">{label}</span>
              <span className={`font-mono text-sm tabular-nums ${color}`}>{value}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ═══ SALES CHART (Composed: bars + line) ═══ */}
      <div className="border-b border-white/[0.06] px-6 py-5">
        <span className="text-white/30 text-[10px] uppercase tracking-widest font-mono mb-3 block">Evolução de Vendas</span>
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={MOCK_TREND} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="termGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f5a623" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#f5a623" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" vertical={false} />
              <XAxis dataKey="date" tick={{ fill: "rgba(255,255,255,0.2)", fontSize: 9 }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
              <YAxis yAxisId="rev" tick={{ fill: "rgba(255,255,255,0.2)", fontSize: 9 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
              <YAxis yAxisId="ord" orientation="right" tick={{ fill: "rgba(255,255,255,0.15)", fontSize: 9 }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{ background: "#000", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, fontSize: 11 }}
                labelStyle={{ color: "rgba(255,255,255,0.4)" }}
                formatter={(v: number, name: string) => [name === "revenue" ? formatBRL(v) : v, name === "revenue" ? "Receita" : "Pedidos"]}
              />
              <Bar yAxisId="ord" dataKey="orders" fill="rgba(255,255,255,0.06)" radius={[2, 2, 0, 0]} />
              <Area yAxisId="rev" type="monotone" dataKey="revenue" stroke="#f5a623" strokeWidth={1.5} fill="url(#termGrad)" />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ═══ MARKETPLACE GRID — tall cards with brand banner ═══ */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5 gap-px bg-white/[0.03]">
        {MOCK_CHANNELS.map((ch, i) => {
          const share = totalRev > 0 ? (ch.revenue / totalRev) * 100 : 0;
          const abcCurve = share > 30 ? "A" : share > 12 ? "B" : "C";

          return (
            <div
              key={ch.channel}
              className="group flex flex-col bg-[#000] hover:bg-[#0a0a0a] transition-all duration-300 overflow-hidden"
            >
              {/* Brand banner */}
              <div
                className="relative flex items-center justify-center overflow-hidden"
                style={{ height: 100, background: ch.brandHex }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={ch.logo}
                  alt={ch.channel}
                  className="h-10 w-auto object-contain transition-transform duration-500 group-hover:scale-110"
                  style={{ filter: ch.textOnBg === "light" ? "brightness(0) invert(1)" : "none" }}
                />
                <div className={cn(
                  "absolute top-2.5 right-2.5 w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black",
                  "bg-black/25 backdrop-blur-sm text-white"
                )}>
                  {abcCurve}
                </div>
                <div className="absolute top-2.5 left-2.5 font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-black/25 backdrop-blur-sm text-white">
                  #{i + 1}
                </div>
              </div>

              {/* Data zone */}
              <div className="flex flex-col gap-4 p-5 flex-1">
                {/* Revenue */}
                <div className="flex flex-col gap-0.5">
                  <span className="font-mono text-[9px] uppercase tracking-widest text-white/20">Faturamento</span>
                  <span className="font-mono text-2xl tabular-nums text-[#ededed] tracking-tight">{formatBRL(ch.revenue)}</span>
                </div>

                {/* Metrics grid */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-mono text-[9px] uppercase tracking-widest text-white/20">Margem</span>
                    <span className="font-mono text-base tabular-nums text-[#4ade80]">{ch.marginPercent.toFixed(1)}%</span>
                    <span className="font-mono text-[10px] text-white/20 tabular-nums">{formatBRL(ch.margin)}</span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="font-mono text-[9px] uppercase tracking-widest text-white/20">Qtd Vendida</span>
                    <span className="font-mono text-base tabular-nums text-white/60">{ch.qtySold}</span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="font-mono text-[9px] uppercase tracking-widest text-white/20">Pedidos</span>
                    <span className="font-mono text-base tabular-nums text-white/60">{ch.orders}</span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="font-mono text-[9px] uppercase tracking-widest text-white/20">Ticket</span>
                    <span className="font-mono text-base tabular-nums text-white/60">{formatBRL(ch.ticket)}</span>
                  </div>
                </div>

                {/* Top Cities */}
                <div className="flex flex-col gap-1.5 pt-3 border-t border-white/[0.04]">
                  <span className="font-mono text-[9px] uppercase tracking-widest text-white/20 flex items-center gap-1">
                    <MapPin className="w-2.5 h-2.5" /> Principais Cidades
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {ch.topCities.map((city) => (
                      <span key={city} className="text-[10px] px-2 py-0.5 rounded-full border border-white/[0.05] bg-white/[0.02] text-white/40">
                        {city}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Share bar */}
                <div className="mt-auto h-[3px] w-full bg-white/[0.04] rounded-full overflow-hidden">
                  <div className="h-full rounded-full transition-all duration-1000" style={{ width: `${share}%`, background: ch.brandHex }} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
