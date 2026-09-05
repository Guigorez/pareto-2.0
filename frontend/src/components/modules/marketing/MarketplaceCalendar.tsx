"use client";

import { marketplaceEvents } from "@/data/marketplace-calendar";
import { TagBadge } from "@/components/ui/tag-badge";

const MARKETPLACE_TAG_COLORS: Record<string, string> = {
  Shopee: "#f97316",
  Magalu: "#3b82f6",
  "Mercado Livre": "#fb923c",
  Amazon: "#94a3b8",
  Todos: "#8b5cf6",
};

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
      className={`border border-border rounded-lg bg-card overflow-hidden shadow-2xs flex flex-col h-full ${className}`}
    >
      {/* Header Bar */}
      <div className="px-6 py-4 border-b border-border bg-muted/20 flex items-center justify-between shrink-0">
        <h3 className="text-sm font-semibold text-foreground tracking-tight">
          Calendário de Eventos
        </h3>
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
                      <TagBadge
                        key={marketplace}
                        color={MARKETPLACE_TAG_COLORS[marketplace] ?? "#94a3b8"}
                      >
                        {marketplace}
                      </TagBadge>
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
