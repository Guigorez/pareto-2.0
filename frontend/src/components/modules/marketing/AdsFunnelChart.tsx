"use client";

import { BareButton } from "@/components/ui/button"
import { useId, useMemo, useState } from "react";
import type { AdSpendWeeklyGrid } from "@/hooks/use-ads";

type Props = {
  grid: AdSpendWeeklyGrid[];
  range: { start: string; end: string };
  loading: boolean;
  error: boolean;
};

export function AdsFunnelChart({ grid, range, loading, error }: Props) {
  const [active, setActive] = useState<number | null>(null);
  const patternId = useId();
  const stages = useMemo(() => {
    const totals = { impressions: 0, clicks: 0, carts: 0, orders: 0 };
    for (const row of grid) {
      for (const day of row.days) {
        if (day.date < range.start || day.date > range.end) continue;
        totals.impressions += day.impressions || 0;
        totals.clicks += day.clicks || 0;
        totals.carts += day.add_to_cart || 0;
        totals.orders += day.orders_with_ads || 0;
      }
    }
    return [
      { label: "Impressões", value: totals.impressions },
      { label: "Cliques", value: totals.clicks },
      { label: "Carrinhos", value: totals.carts },
      { label: "Pedidos Ads", value: totals.orders },
    ];
  }, [grid, range.start, range.end]);

  const maximum = Math.max(...stages.map((stage) => stage.value), 0);
  const heights = stages.map((stage) => maximum > 0
    ? (Math.log1p(Math.max(0, stage.value)) / Math.log1p(maximum)) * 190
    : 0);
  const xs = [35, 235, 435, 635];
  const baseline = 230;

  return (
    <section className="card-surface-elevated h-full overflow-hidden rounded-xl border border-border bg-card" aria-labelledby="ads-funnel-title">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-3 pt-4 sm:px-6 sm:pb-4 sm:pt-5">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 id="ads-funnel-title" className="text-base font-semibold tracking-tight">Jornada de anúncios</h2>
          <p className="text-xs text-muted-foreground">Atividade no período selecionado</p>
        </div>
      </div>
      {loading ? (
        <div className="flex h-64 items-center justify-center text-sm text-muted-foreground" role="status">Carregando dados de Ads…</div>
      ) : error ? (
        <div className="flex h-64 items-center justify-center px-4 text-center text-sm text-muted-foreground" role="alert">Não foi possível carregar os dados de Ads para este período.</div>
      ) : maximum === 0 ? (
        <div className="flex h-64 items-center justify-center px-4 text-center text-sm text-muted-foreground">Nenhuma atividade de Ads encontrada neste período.</div>
      ) : (
        <div className="px-4 pb-0 pt-0 sm:px-6">
          <div className="grid grid-cols-2 sm:hidden gap-2 pb-3">
            {stages.map((stage, index) => (
              <BareButton
                key={`mob-${stage.label}`}
                type="button"
                onClick={() => setActive(active === index ? null : index)}
                className={`rounded-lg border border-border/70 px-3 py-2 text-left transition-colors ${active === index ? "bg-primary/5 border-primary/40" : "bg-zinc-50/60 dark:bg-zinc-900/40"}`}
              >
                <span className="block text-[11px] text-muted-foreground">{stage.label}</span>
                <span className="mt-1 flex items-baseline justify-between gap-1.5">
                  <span className="font-mono text-base font-semibold tabular-nums">{stage.value.toLocaleString("pt-BR")}</span>
                  {index > 0 && stages[index - 1].value > 0 && (
                    <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                      {((stage.value / stages[index - 1].value) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%
                    </span>
                  )}
                </span>
              </BareButton>
            ))}
          </div>

          <div className="overflow-x-auto">
            <div className="relative min-w-0 sm:min-w-[580px]">
              {[25, 50, 75].map((position) => (
                <div key={position} aria-hidden="true" className="hidden sm:block pointer-events-none absolute inset-y-0 z-[1] w-px bg-border" style={{ left: `${position}%` }} />
              ))}
              <div className="hidden sm:grid grid-cols-4">
                {stages.map((stage, index) => (
                  <BareButton key={stage.label} type="button"
                    title={index > 0 && stages[index - 1].value > 0 ? `${((stage.value / stages[index - 1].value) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% da etapa anterior` : undefined}
                    onMouseEnter={() => setActive(index)} onMouseLeave={() => setActive(null)}
                    onFocus={() => setActive(index)} onBlur={() => setActive(null)}
                    className={`px-3 py-3 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary ${active === index ? "bg-primary/5" : "hover:bg-muted/40"}`}>
                    <span className="block text-xs text-muted-foreground">{stage.label}</span>
                    <span className="mt-1 flex items-baseline justify-center gap-2">
                      <span className="font-mono text-lg font-semibold tabular-nums">{stage.value.toLocaleString("pt-BR")}</span>
                      {index > 0 && stages[index - 1].value > 0 && (
                        <span className="font-mono text-xs tabular-nums text-muted-foreground">
                          {((stage.value / stages[index - 1].value) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%
                        </span>
                      )}
                    </span>
                  </BareButton>
                ))}
              </div>
              <div className="relative" onMouseLeave={() => setActive(null)}>
              {active !== null && (
                <div aria-hidden="true" className={`pointer-events-none absolute z-10 flex -translate-y-1/2 items-center gap-2 whitespace-nowrap rounded-xl border border-border bg-popover px-3 py-2 text-popover-foreground shadow-md ${active === stages.length - 1 ? "-translate-x-full" : ""}`} style={{ left: `${active === stages.length - 1 ? 78 : active * 25 + 20}%`, top: `${Math.max(20, Math.min(80, ((baseline - heights[active] / 2) / 230) * 100))}%` }}>
                  <span className="text-xs text-muted-foreground">{stages[active].label}</span>
                  <span className="font-mono text-xs font-semibold tabular-nums">{stages[active].value.toLocaleString("pt-BR")}</span>
                </div>
              )}
              <svg viewBox="0 0 800 231" className="block w-full" role="img" aria-label={`Jornada de anúncios: ${stages.map((stage) => `${stage.label}: ${stage.value.toLocaleString("pt-BR")}`).join(", ")}`}>
                <defs>
                  <pattern id={patternId} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <rect width="8" height="8" fill="var(--chart-1)" opacity="0.72" />
                    <rect width="3" height="8" fill="var(--card)" opacity="0.35" />
                  </pattern>
                </defs>
                {[60, 140].map((y) => <line key={y} x1="0" y1={y} x2="800" y2={y} stroke="var(--border)" strokeDasharray="3 5" opacity="0.6" />)}
                {stages.slice(0, -1).map((stage, index) => (
                  <polygon key={stage.label} points={`${xs[index] + 120},${baseline - heights[index]} ${xs[index + 1]},${baseline - heights[index + 1]} ${xs[index + 1]},${baseline} ${xs[index] + 120},${baseline}`} fill="var(--chart-1)" opacity="0.12" />
                ))}
                {stages.map((stage, index) => (
                  <rect key={stage.label} x={xs[index]} y={baseline - heights[index]} width="120" height={heights[index]} rx="4" fill={active === index ? "var(--chart-1)" : `url(#${patternId})`} />
                ))}
                {stages.map((stage, index) => (
                  <rect key={stage.label} x={index * 200} y="0" width="200" height="230" fill="transparent" className="cursor-pointer" onMouseEnter={() => setActive(index)} />
                ))}
              </svg>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
