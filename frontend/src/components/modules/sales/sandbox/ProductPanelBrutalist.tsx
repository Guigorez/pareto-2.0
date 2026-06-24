"use client";

import { MOCK_CHANNELS, MOCK_TREND, MOCK_TOTALS, formatBRL, type MockProduct } from "./mockData";
import { Package, Clock, Truck, MapPin } from "lucide-react";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";

interface Props {
  product: MockProduct;
  period: string;
}

export function ProductPanelBrutalist({ product, period }: Props) {
  const totalRev = MOCK_TOTALS.revenue;

  return (
    <div className="p-6 md:p-10 flex flex-col gap-10 bg-[#000] min-h-full animate-in fade-in duration-500">
      {/* ═══ PRODUCT INFO ═══ */}
      <div className="flex flex-col md:flex-row gap-6 border border-white/[0.08] rounded-2xl bg-[#0a0a0a] p-6 overflow-hidden relative">
        {/* Subtle glow */}
        <div className="absolute -top-20 -right-20 w-60 h-60 bg-white/[0.03] rounded-full blur-[100px] pointer-events-none" />

        {/* Product Image */}
        <div className="w-36 h-36 shrink-0 rounded-xl border border-white/[0.08] bg-[#050505] flex items-center justify-center overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={product.imageUrl} alt={product.name} className="w-full h-full object-contain p-3" />
        </div>

        {/* Product Details */}
        <div className="flex-1 flex flex-col justify-between gap-4 relative">
          <div>
            <span className="font-mono text-white/25 text-[10px] tracking-widest uppercase">{product.sku}</span>
            <h2 className="text-2xl font-semibold tracking-tight text-[#ededed] mt-1 leading-tight">{product.name}</h2>
          </div>

          <div className="flex flex-wrap gap-6">
            {[
              { icon: Package, label: "Estoque", value: `${product.stock.toLocaleString("pt-BR")} un` },
              { icon: Clock, label: "Cobertura", value: `${product.coverageDays} dias` },
              { icon: Truck, label: "Reservados", value: `${product.reserved.toLocaleString("pt-BR")} un` },
              { icon: Package, label: "Custo", value: formatBRL(product.costPrice) },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label} className="flex items-center gap-2">
                <Icon className="h-3.5 w-3.5 text-white/20" />
                <div className="flex flex-col">
                  <span className="text-white/30 text-[9px] uppercase tracking-widest font-mono">{label}</span>
                  <span className="font-mono text-sm text-[#ededed] tabular-nums">{value}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="flex flex-row md:flex-col gap-4 md:gap-2 md:border-l md:border-white/[0.06] md:pl-6 shrink-0 justify-center">
          {[
            { label: "Receita Total", value: formatBRL(MOCK_TOTALS.revenue), color: "text-[#ededed]" },
            { label: "Margem Total", value: formatBRL(MOCK_TOTALS.margin), color: "text-[#4ade80]" },
            { label: "Margem %", value: `${MOCK_TOTALS.marginPercent.toFixed(1)}%`, color: "text-[#4ade80]" },
          ].map(({ label, value, color }) => (
            <div key={label} className="flex flex-col gap-0.5">
              <span className="text-white/25 text-[9px] uppercase tracking-widest font-mono">{label}</span>
              <span className={`font-mono text-lg tabular-nums ${color}`}>{value}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ═══ SALES EVOLUTION CHART ═══ */}
      <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.06]">
          <h3 className="text-sm font-medium text-white/60">Evolução de Vendas</h3>
        </div>
        <div className="h-56 px-4 py-4">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={MOCK_TREND} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="sigGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ededed" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#ededed" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" vertical={false} />
              <XAxis dataKey="date" tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
              <Tooltip
                contentStyle={{ background: "#000", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, fontSize: 12 }}
                labelStyle={{ color: "rgba(255,255,255,0.5)" }}
                formatter={(v: number) => [formatBRL(v), "Receita"]}
              />
              <Area type="monotone" dataKey="revenue" stroke="#ededed" strokeWidth={1.5} fill="url(#sigGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ═══ MARKETPLACE CARDS ═══ */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {MOCK_CHANNELS.map((ch) => {
          const share = totalRev > 0 ? (ch.revenue / totalRev) * 100 : 0;

          return (
            <div
              key={ch.channel}
              className="group relative flex flex-col overflow-hidden rounded-2xl border border-white/[0.06] bg-[#0a0a0a] transition-all duration-500 hover:border-white/20 hover:shadow-2xl"
            >
              {/* Logo watermark background */}
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={ch.logo}
                  alt=""
                  aria-hidden
                  className="w-[80%] object-contain opacity-[0.03] group-hover:opacity-[0.07] transition-opacity duration-700 scale-110"
                />
              </div>

              {/* Brand glow on hover */}
              <div
                className="absolute top-0 right-0 w-36 h-36 rounded-full blur-[70px] opacity-0 group-hover:opacity-20 transition-opacity duration-700 pointer-events-none"
                style={{ background: ch.brandHex }}
              />

              {/* Logo strip */}
              <div className="relative flex items-center gap-3 px-5 pt-5 pb-4 border-b border-white/[0.04]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={ch.logo}
                  alt={ch.channel}
                  className="h-7 w-auto object-contain max-w-[130px]"
                  style={{ filter: "brightness(0) invert(1)" }}
                />
                <span className="ml-auto font-mono text-xs text-white/25 tabular-nums">{share.toFixed(0)}%</span>
              </div>

              {/* Metrics */}
              <div className="relative flex-1 px-5 py-5 flex flex-col gap-4">
                {/* Primary: Revenue */}
                <div className="flex flex-col gap-0.5">
                  <span className="text-white/30 text-[10px] uppercase tracking-widest font-mono">Faturamento</span>
                  <span className="font-mono text-2xl text-[#ededed] tabular-nums tracking-tight">{formatBRL(ch.revenue)}</span>
                </div>

                {/* Secondary row */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-white/25 text-[9px] uppercase tracking-wider font-mono">Margem</span>
                    <span className="font-mono text-sm text-[#4ade80] tabular-nums">{ch.marginPercent.toFixed(1)}%</span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-white/25 text-[9px] uppercase tracking-wider font-mono">Qtd</span>
                    <span className="font-mono text-sm text-white/70 tabular-nums">{ch.qtySold}</span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-white/25 text-[9px] uppercase tracking-wider font-mono">Ticket</span>
                    <span className="font-mono text-sm text-white/70 tabular-nums">{formatBRL(ch.ticket)}</span>
                  </div>
                </div>

                {/* Top Cities */}
                <div className="flex flex-col gap-2 pt-3 border-t border-white/[0.04]">
                  <span className="text-white/25 text-[9px] uppercase tracking-widest font-mono flex items-center gap-1">
                    <MapPin className="w-2.5 h-2.5" /> Principais Cidades
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {ch.topCities.map((city) => (
                      <span key={city} className="text-[10px] px-2 py-0.5 rounded-full border border-white/[0.06] bg-white/[0.02] text-white/50">
                        {city}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Share bar */}
                <div className="h-[2px] w-full bg-white/[0.04] rounded-full overflow-hidden mt-auto">
                  <div className="h-full rounded-full transition-all duration-700" style={{ width: `${share}%`, background: ch.brandHex }} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
