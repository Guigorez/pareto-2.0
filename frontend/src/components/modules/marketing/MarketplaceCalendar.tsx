"use client";

import { CalendarDays } from "lucide-react";
import { marketplaceEvents } from "@/data/marketplace-calendar";

const colors: Record<string, string> = {
  Shopee: "bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20",
  Magalu: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20",
  "Mercado Livre": "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20",
  Amazon: "bg-zinc-500/10 text-zinc-700 dark:text-zinc-300 border-zinc-500/20",
  Todos: "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20",
};

export function MarketplaceCalendar({
  className = "",
}: {
  className?: string;
}) {
  const today = new Date();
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
      className={`border border-border rounded-lg bg-card overflow-hidden shadow-2xs flex flex-col h-full ${className}`}
    >
      {/* Header Bar */}
      <div className="px-6 py-4 border-b border-border bg-muted/20 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-muted-foreground" />
          <h3 className="text-sm font-semibold text-foreground tracking-tight">
            Calendário de Eventos
          </h3>
        </div>
        <span className="text-[11px] font-mono text-muted-foreground">
          {upcoming.length} próximos
        </span>
      </div>

      {/* Events List */}
      <div className="p-5 min-h-0 flex-1 space-y-3.5 overflow-y-auto">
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
              <div key={dateKey} className="flex items-start gap-3 group">
                <div className="w-10 shrink-0 text-center py-1 px-1 rounded-md bg-muted/30 border border-border/60">
                  <div className="text-[9px] font-mono font-bold uppercase text-muted-foreground">
                    {date
                      .toLocaleDateString("pt-BR", { month: "short" })
                      .replace(".", "")}
                  </div>
                  <div className="text-base font-bold leading-tight font-display tabular-nums text-foreground">
                    {date.getDate()}
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-foreground truncate">
                    {events.map((event) => event.title).join(" · ")}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {marketplaces.map((marketplace) => (
                      <span
                        key={marketplace}
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium border ${colors[marketplace] || "bg-muted text-muted-foreground border-border"}`}
                      >
                        {marketplace}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
