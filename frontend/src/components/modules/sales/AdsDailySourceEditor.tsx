"use client";

import type { AdSpendDailyGrid, AdSpendWeeklyGrid } from "@/hooks/use-ads";
import { DailyInputCell } from "./DailyInputCell";

interface AdsDailySourceEditorProps {
  row: AdSpendWeeklyGrid;
  day: AdSpendDailyGrid;
  onSaveDailyField: (
    row: AdSpendWeeklyGrid,
    date: string,
    field: keyof AdSpendDailyGrid,
    value: number | null,
  ) => void;
}

const EDITABLE_FIELDS = [
  ["budget", "Investimento", "spent"],
  ["spent", "Despesas", "spent"],
  ["items_sold", "Itens Vendidos", "orders"],
  ["impressions", "Impressões", "orders"],
  ["clicks", "Cliques", "orders"],
  ["add_to_cart", "Carrinho", "orders"],
  ["orders_with_ads", "Pedidos Ads", "orders"],
] as const;

export function AdsDailySourceEditor({ row, day, onSaveDailyField }: AdsDailySourceEditorProps) {
  const sources = day.sources?.length ? day.sources : [{ ...day, product_sku: row.product_sku }];
  return (
    <>
      <p className="mb-2 text-[11px] text-muted-foreground">
        Pedidos totais do produto: {day.total_orders}. ACOS e TACOS consolidam as voltagens.
      </p>
      {sources.map(source => (
        <div key={source.product_sku} className="mb-3 last:mb-0">
          <p className="mb-1 text-[11px] font-medium text-muted-foreground">SKU {source.product_sku}</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
            {EDITABLE_FIELDS.map(([field, label, type]) => (
              <DailyInputCell
                key={`${day.date}-${source.product_sku}-${field}`}
                serverValue={source[field]}
                type={type}
                label={label}
                step={type === "orders" ? "1" : "0.01"}
                onCommit={value => onSaveDailyField({ ...row, product_sku: source.product_sku }, day.date, field, value)}
              />
            ))}
          </div>
        </div>
      ))}
    </>
  );
}
