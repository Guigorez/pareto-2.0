"use client";

import { CalendarDays } from "lucide-react";
import { Card } from "@astryxdesign/core/Card";
import { Text } from "@astryxdesign/core/Text";
import { HStack, VStack } from "@astryxdesign/core/Layout";
import { marketplaceEvents } from "@/data/marketplace-calendar";

const colors: Record<string, string> = {
  Shopee: "bg-orange-50 text-orange-700",
  Magalu: "bg-blue-50 text-blue-700",
  "Mercado Livre": "bg-yellow-50 text-yellow-700",
  Amazon: "bg-slate-100 text-slate-700",
  Todos: "bg-violet-50 text-violet-700",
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
    <Card
      padding={5}
      className={`h-full max-h-[352px] overflow-hidden ${className}`}
    >
      <VStack gap={5} className="h-full">
        <HStack hAlign="between" vAlign="center">
          <HStack gap={2} vAlign="center">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-50">
              <CalendarDays className="h-4 w-4 text-indigo-600" />
            </div>
            <Text type="body" weight="bold">
              Calendário de eventos
            </Text>
          </HStack>
        </HStack>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
          {upcoming.map(([dateKey, events]) => {
            const date = new Date(`${dateKey}T00:00:00`);
            const marketplaces = Array.from(
              new Set(events.flatMap((event) => event.marketplaces)),
            );
            return (
              <div key={dateKey} className="flex items-start gap-3">
                <div className="w-10 shrink-0 text-center">
                  <div className="text-[10px] font-semibold uppercase text-slate-400">
                    {date
                      .toLocaleDateString("pt-BR", { month: "short" })
                      .replace(".", "")}
                  </div>
                  <div className="text-lg font-semibold leading-5 text-slate-800">
                    {date.getDate()}
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <Text type="supporting" weight="medium">
                    {events.map((event) => event.title).join(" · ")}
                  </Text>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {marketplaces.map((marketplace) => (
                      <span
                        key={marketplace}
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${colors[marketplace]}`}
                      >
                        {marketplace}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </VStack>
    </Card>
  );
}
