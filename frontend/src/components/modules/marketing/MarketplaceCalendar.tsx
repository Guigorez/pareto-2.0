"use client";

import { marketplaceEvents } from "@/data/marketplace-calendar";

export function MarketplaceCalendar({
  className = "",
}: {
  className?: string;
}) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const upcoming = Array.from(
    marketplaceEvents
      .reduce((groups, event) => {
        if (new Date(`${event.date}T00:00:00`) >= today) {
          const events = groups.get(event.date) ?? [];
          events.push(event);
          groups.set(event.date, events);
        }
        return groups;
      }, new Map<string, typeof marketplaceEvents>())
      .entries(),
  ).slice(0, 8);

  return (
    <div
      className={`card-surface-elevated rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] overflow-hidden flex flex-col h-full ${className}`}
    >
      {/* Header Bar */}
      <div className="px-5 py-3.5 border-b border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between shrink-0">
        <h3 className="text-sm font-semibold text-foreground tracking-tight">
          Calendário de Eventos
        </h3>
        <span className="text-[11px] font-mono tabular-nums text-muted-foreground">
          {upcoming.length} próximos
        </span>
      </div>

      {/* Events List */}
      <div className="px-4 py-3 min-h-0 flex-1 overflow-y-auto">
        {upcoming.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground py-8">
            Nenhum evento próximo.
          </div>
        ) : (
          upcoming.map(([dateKey, events]) => {
            const date = new Date(`${dateKey}T00:00:00`);
            const marketplaces = Array.from(
              new Set(events.flatMap((event) => event.marketplaces)),
            );
            return (
              <div key={dateKey} className="flex items-start gap-3 border-b border-border/60 py-3 first:pt-1 last:border-0 last:pb-1">
                <div className="w-10 shrink-0 text-center pt-0.5">
                  <div className="text-[10px] font-medium uppercase text-muted-foreground">
                    {date
                      .toLocaleDateString("pt-BR", { month: "short" })
                      .replace(".", "")}
                  </div>
                  <div className="text-lg font-semibold leading-5 tabular-nums text-foreground">
                    {date.getDate()}
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold leading-5 text-foreground">
                    {events.map((event) => event.title).join(" · ")}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">
                    {marketplaces.join(" · ")}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
