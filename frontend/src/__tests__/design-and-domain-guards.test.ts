import { describe, expect, it } from "vitest";
import { DataTableShell, KpiCard, KpiGrid, PageHeader, PageShell } from "@/components/layout/page";
import { formatCurrency, formatCurrencyWithCents, formatNumber } from "@/lib/utils";
import { NAVIGATION_GROUPS, flattenNavigationItems } from "@/config/navigation";

describe("Pareto frontend architectural & design-system invariants", () => {
  it("exports canonical shared page layout primitives instead of prose copy-paste templates", () => {
    expect(PageShell).toBeDefined();
    expect(PageHeader).toBeDefined();
    expect(KpiCard).toBeDefined();
    expect(KpiGrid).toBeDefined();
    expect(DataTableShell).toBeDefined();
  });

  it("formats BRL currency deterministically via formatCurrency and formatCurrencyWithCents", () => {
    const formatted = formatCurrency(1234.5);
    expect(formatted).toContain("1.234,50");
    expect(formatCurrencyWithCents(1234.5)).toBe(formatted);
    expect(formatCurrency(null)).toContain("0,00");
    expect(formatNumber(1000)).toBe("1.000");
  });

  it("uses canonical Portuguese routes and never exposes legacy /sales/goals UI links", () => {
    const items = flattenNavigationItems(NAVIGATION_GROUPS);
    const hrefs = items.map((item) => item.href).filter((h): h is string => Boolean(h));
    expect(hrefs.length).toBeGreaterThan(0);
    for (const href of hrefs) {
      expect(href).not.toMatch(/^\/sales\/goals(\/|$)/);
    }
  });
});
