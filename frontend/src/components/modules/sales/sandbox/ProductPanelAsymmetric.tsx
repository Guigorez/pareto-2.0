"use client";

import { MOCK_CHANNELS, MOCK_TREND, MOCK_TOTALS, formatBRL, type MockProduct } from "./mockData";
import { Package, Clock, Truck, MapPin } from "lucide-react";
import { ResponsiveContainer, AreaChart, Area, XAxis, Tooltip, BarChart, Bar, Cell } from "recharts";

interface Props {
  product: MockProduct;
  period: string;
}

export function ProductPanelAsymmetric({ product, period }: Props) {
  const totalRev = MOCK_TOTALS.revenue;

  return (
    <div className="flex flex-col bg-black min-h-full animate-in fade-in duration-500">
      {/* ═══ PRODUCT INFO + CHART — Side by side ═══ */}
      <div className="flex flex-col lg:flex-row border-b border-white/[0.06]">
        {/* Left: Product Card */}
        <div className="flex items-start gap-5 p-8 lg:w-[420px] shrink-0 lg:border-r border-white/[0.06]">
          {/* Image */}
          <div className="w-28 h-28 shrink-0 rounded-2xl border border-white/[0.08] bg-[#0a0a0a] flex items-center justify-center overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={product.imageUrl} alt={product.name} className="w-full h-full object-contain p-2" />
          </div>
          <div className="flex flex-col gap-3 flex-1 min-w-0">
            <div>
              <span className="font-mono text-white/25 text-[10px] tracking-widest uppercase">{product.sku}</span>
              <h2 className="text-lg font-medium text-[#ededed] tracking-tight mt-0.5 leading-snug">{product.name}</h2>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              {[
                { icon: Package, label: "Estoque", value: `${product.stock.toLocaleString("pt-BR")}` },
                { icon: Clock, label: "Cobertura", value: `${product.coverageDays}d` },
                { icon: Truck, label: "Reserva", value: `${product.reserved.toLocaleString("pt-BR")}` },
                { icon: Package, label: "Custo", value: formatBRL(product.costPrice) },
              ].map(({ icon: Icon, label, value }) => (
                <div key={label} className="flex items-center gap-1.5">
                  <Icon className="h-3 w-3 text-white/15" />
                  <span className="text-white/30">{label}:</span>
                  <span className="font-mono text-white/70 tabular-nums">{value}</span>
                </div>
              ))}
            </div>
            {/* Mini totals */}
            <div className="flex gap-4 pt-3 border-t border-white/[0.04]">
              <div className="flex flex-col">
                <span className="font-mono text-[8px] uppercase tracking-widest text-white/20">Receita</span>
                <span className="font-mono text-sm text-[#ededed] tabular-nums">{formatBRL(MOCK_TOTALS.revenue)}</span>
              </div>
              <div className="flex flex-col">
                <span className="font-mono text-[8px] uppercase tracking-widest text-white/20">Margem</span>
                <span className="font-mono text-sm text-[#4ade80] tabular-nums">{MOCK_TOTALS.marginPercent.toFixed(1)}%</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Chart */}
        <div className="flex-1 flex flex-col p-6 min-w-0">
          <span className="text-white/30 text-[10px] uppercase tracking-widest font-mono mb-3">Evolução de Vendas</span>
          <div className="flex-1 min-h-[180px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={MOCK_TREND} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="hzGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0070f3" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#0070f3" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="date" tick={{ fill: "rgba(255,255,255,0.25)", fontSize: 9 }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                <Tooltip
                  contentStyle={{ background: "#000", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, fontSize: 11 }}
                  labelStyle={{ color: "rgba(255,255,255,0.4)" }}
                  formatter={(v: number) => [formatBRL(v), "Receita"]}
                />
                <Area type="monotone" dataKey="revenue" stroke="#0070f3" strokeWidth={1.5} fill="url(#hzGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* ═══ MARKETPLACE ROWS ═══ */}
      <div className="flex flex-col">
        {MOCK_CHANNELS.map((ch, i) => {
          const share = totalRev > 0 ? (ch.revenue / totalRev) * 100 : 0;

          return (
            <div
              key={ch.channel}
              className="group flex flex-col sm:flex-row border-b border-white/[0.04] hover:bg-white/[0.01] transition-colors"
            >
              {/* Brand Banner */}
              <div
                className="relative flex items-center justify-center shrink-0 overflow-hidden sm:w-[200px]"
                style={{ background: ch.brandHex, minHeight: 100 }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={ch.logo}
                  alt={ch.channel}
                  className="h-10 w-auto object-contain transition-transform duration-500 group-hover:scale-105"
                  style={{ filter: ch.textOnBg === "light" ? "brightness(0) invert(1)" : "none" }}
                />
                <div className="absolute top-2 left-2 font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-black/20 backdrop-blur-sm text-white">
                  #{i + 1}
                </div>
              </div>

              {/* Data zone */}
              <div className="flex-1 flex flex-wrap items-center gap-x-8 gap-y-3 px-6 py-5">
                {/* Revenue */}
                <div className="flex flex-col gap-0.5 min-w-[140px]">
                  <span className="font-mono text-[9px] uppercase tracking-widest text-white/20">Faturamento</span>
                  <span className="font-mono text-xl text-[#ededed] tabular-nums">{formatBRL(ch.revenue)}</span>
                </div>

                {/* Margin */}
                <div className="flex flex-col gap-0.5 min-w-[90px]">
                  <span className="font-mono text-[9px] uppercase tracking-widest text-white/20">Margem</span>
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-lg text-[#4ade80] tabular-nums">{ch.marginPercent.toFixed(1)}%</span>
                    <span className="font-mono text-xs text-white/30 tabular-nums">{formatBRL(ch.margin)}</span>
                  </div>
                </div>

                {/* Qty Sold */}
                <div className="flex flex-col gap-0.5 min-w-[70px]">
                  <span className="font-mono text-[9px] uppercase tracking-widest text-white/20">Qtd Vendida</span>
                  <span className="font-mono text-lg text-white/70 tabular-nums">{ch.qtySold}</span>
                </div>

                {/* Top Cities */}
                <div className="flex flex-col gap-1 min-w-[150px] flex-1">
                  <span className="font-mono text-[9px] uppercase tracking-widest text-white/20 flex items-center gap-1">
                    <MapPin className="w-2.5 h-2.5" /> Cidades
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {ch.topCities.slice(0, 4).map((city) => (
                      <span key={city} className="text-[10px] px-2 py-0.5 rounded-full border border-white/[0.05] text-white/40">
                        {city}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Share indicator */}
                <div className="flex flex-col items-end gap-1 ml-auto">
                  <span className="font-mono text-2xl text-white tabular-nums">{share.toFixed(0)}%</span>
                  <div className="w-20 h-[2px] bg-white/[0.05] rounded-full overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${share}%`, background: ch.brandHex }} />
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
