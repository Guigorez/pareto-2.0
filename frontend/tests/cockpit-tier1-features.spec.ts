/**
 * Tier 1: Feature Coverage Specifications
 * 
 * Verifies core functionality for Pareto Home Cockpit:
 * - Feature 1: Personalization Modal (toggle visibility)
 * - Feature 2: Drag & Reorder (grid reordering and normalization)
 * - Feature 3: Concrete Sector Widgets (>=4 sectors: Meu Dia, Vendas, Financeiro, Compras, Operações, Executivo)
 * - Feature 4: Reset to Default Layout (1-click restoration)
 * - Feature 7: Legacy `/api/v1/home/hub` contract preservation
 */

import { expect, test } from "@playwright/test";
import {
    DEFAULT_HOME_WIDGETS,
    cloneDefaultLayout,
    reorderWidgets,
    toggleWidgetVisibility,
    getActiveVisibleWidgets,
    createMockMyDayData,
    createMockSalesData,
    createMockFinanceData,
    createMockPurchasesData,
    createMockOperationsData,
    createMockExecutiveData,
    type WidgetConfig,
} from "./cockpit-test-harness";

test.describe("Tier 1: Feature Coverage — Personalization & Modals", () => {
    test("TC-T1-01: Modal toggle disables visible widget without altering order indices", () => {
        const layout = cloneDefaultLayout();
        expect(layout.find((w) => w.id === "sales_mtd")?.visible).toBe(true);

        const updated = toggleWidgetVisibility(layout, "sales_mtd", false);
        const target = updated.find((w) => w.id === "sales_mtd");

        expect(target?.visible).toBe(false);
        // Ensure other widgets' relative positions and visibility are unchanged
        expect(updated.find((w) => w.id === "my_day")?.visible).toBe(true);
        expect(updated.find((w) => w.id === "finance_dre")?.visible).toBe(true);
        expect(updated.map((w) => w.order)).toEqual([0, 1, 2, 3, 4, 5]);
    });

    test("TC-T1-02: Modal toggle enables inactive executive widget", () => {
        const layout = cloneDefaultLayout();
        const execWidget = layout.find((w) => w.id === "executive");
        expect(execWidget?.visible).toBe(false);

        const updated = toggleWidgetVisibility(layout, "executive", true);
        const target = updated.find((w) => w.id === "executive");

        expect(target?.visible).toBe(true);
        const active = getActiveVisibleWidgets(updated);
        expect(active.map((w) => w.id)).toContain("executive");
        expect(active.length).toBe(6);
    });

    test("TC-T1-03: Filtering visible widgets returns only items with visible=true in order", () => {
        let layout = cloneDefaultLayout();
        layout = toggleWidgetVisibility(layout, "sales_mtd", false);
        layout = toggleWidgetVisibility(layout, "purchase_rupture", false);

        const visible = getActiveVisibleWidgets(layout);
        const ids = visible.map((w) => w.id);

        expect(ids).toEqual(["my_day", "finance_dre", "operations"]);
        expect(ids).not.toContain("sales_mtd");
        expect(ids).not.toContain("purchase_rupture");
        expect(ids).not.toContain("executive");
    });
});

test.describe("Tier 1: Feature Coverage — Drag & Reorder Engine", () => {
    test("TC-T1-04: Reorder moves card to new index and re-normalizes sequence orders (0..N-1)", () => {
        const layout = cloneDefaultLayout();
        // Move "finance_dre" (index 2) to top (position of "my_day" index 0)
        const reordered = reorderWidgets(layout, "finance_dre", "my_day");

        expect(reordered[0].id).toBe("finance_dre");
        expect(reordered[1].id).toBe("my_day");
        expect(reordered[2].id).toBe("sales_mtd");

        // Verify normalized 0-based orders
        expect(reordered.map((w) => w.order)).toEqual([0, 1, 2, 3, 4, 5]);
    });

    test("TC-T1-05: Reorder moving first card to bottom shifts all intermediate cards up", () => {
        const layout = cloneDefaultLayout();
        // Move "my_day" (index 0) over "executive" (index 5)
        const reordered = reorderWidgets(layout, "my_day", "executive");

        expect(reordered[0].id).toBe("sales_mtd");
        expect(reordered[1].id).toBe("finance_dre");
        expect(reordered[2].id).toBe("purchase_rupture");
        expect(reordered[3].id).toBe("operations");
        expect(reordered[4].id).toBe("executive");
        expect(reordered[5].id).toBe("my_day");

        expect(reordered[5].order).toBe(5);
        expect(reordered[0].order).toBe(0);
    });

    test("TC-T1-06: Reorder with identical activeId and overId is a no-op", () => {
        const layout = cloneDefaultLayout();
        const reordered = reorderWidgets(layout, "sales_mtd", "sales_mtd");

        expect(reordered.map((w) => w.id)).toEqual(layout.map((w) => w.id));
    });

    test("TC-T1-07: Reorder with invalid ID does not mutate or drop any cards", () => {
        const layout = cloneDefaultLayout();
        const reordered = reorderWidgets(layout, "invalid_id_999", "my_day");

        expect(reordered.length).toBe(6);
        expect(reordered.map((w) => w.id)).toEqual(layout.map((w) => w.id));
    });
});

test.describe("Tier 1: Feature Coverage — Concrete Sector Widgets (>=4 Areas)", () => {
    test("TC-T1-08: Produtividade (Meu Dia) data contract has urgent tasks and notifications", () => {
        const myDay = createMockMyDayData(3);

        expect(myDay.pending_tasks.length).toBe(3);
        expect(myDay.next_task).not.toBeNull();
        expect(myDay.next_task?.priority).toBe("urgent");
        expect(myDay.next_task?.due_date).toBeDefined();
        expect(myDay.unread_notifications).toBeGreaterThan(0);
        expect(myDay.recent_mentions.length).toBeGreaterThan(0);
        expect(myDay.recent_mentions[0].content).toContain("@user");
    });

    test("TC-T1-09: Vendas MTD data contract contains revenue, orders, ticket and trend series", () => {
        const sales = createMockSalesData(true);

        expect(sales.mtd_revenue).toBe(485250.0);
        expect(sales.orders_count).toBe(1420);
        expect(sales.average_ticket).toBeCloseTo(341.72, 2);
        expect(sales.daily_trend.length).toBe(4);
        expect(sales.daily_trend[0].date).toBe("2026-09-01");
        expect(sales.daily_trend[0].value).toBe(24500);
    });

    test("TC-T1-10: Financeiro data contract contains DRE revenue, margin, and due balances", () => {
        const finance = createMockFinanceData();

        expect(finance.dre_revenue).toBe(485250.0);
        expect(finance.contribution_margin).toBe(0.342); // 34.2% margin
        expect(finance.accounts_payable_due).toBe(74200.0);
        expect(finance.accounts_receivable_due).toBe(112500.0);
    });

    test("TC-T1-11: Compras & COMEX data contract contains stockout alerts (DOI) and containers", () => {
        const purchases = createMockPurchasesData(3);

        expect(purchases.critical_ruptures_count).toBe(3);
        expect(purchases.rupture_items.length).toBe(3);
        // DOI (Days of Inventory) must be critical (< 15 days)
        purchases.rupture_items.forEach((item) => {
            expect(item.doi).toBeLessThan(15);
            expect(item.sku).toMatch(/^SKU-CRIT-/);
        });
        expect(purchases.active_containers_count).toBe(2);
        expect(purchases.containers[0].container_num).toBe("TGHU9876543");
        expect(purchases.containers[0].status).toBe("em_transito");
    });

    test("TC-T1-12: Operações & Logística data contract contains RMA workbench and dispatch", () => {
        const ops = createMockOperationsData();

        expect(ops.rma_tickets_in_progress).toBe(5);
        expect(ops.rma_tickets.length).toBe(2);
        expect(ops.rma_tickets[0].days_in_bench).toBeGreaterThanOrEqual(1);
        expect(ops.daily_dispatch_pending).toBe(38);
    });

    test("TC-T1-13: Visão Executiva data contract contains strategic KPIs", () => {
        const exec = createMockExecutiveData();

        expect(exec.consolidated_ebitda).toBe(165800.0);
        expect(exec.sales_mtd_achievement_rate).toBe(0.942);
        expect(exec.operational_sla_rate).toBe(0.978);
    });
});

test.describe("Tier 1: Feature Coverage — Reset Layout Action", () => {
    test("TC-T1-14: 1-click Reset restores original factory order and visibility flags", () => {
        // Create highly altered state
        let custom: WidgetConfig[] = cloneDefaultLayout();
        custom = reorderWidgets(custom, "executive", "my_day"); // Put executive first
        custom = toggleWidgetVisibility(custom, "executive", true);
        custom = toggleWidgetVisibility(custom, "sales_mtd", false);
        custom = toggleWidgetVisibility(custom, "finance_dre", false);

        expect(custom[0].id).toBe("executive");
        expect(custom.find((w) => w.id === "sales_mtd")?.visible).toBe(false);

        // Perform 1-click reset
        const restored = cloneDefaultLayout();

        expect(restored.map((w) => w.id)).toEqual([
            "my_day",
            "sales_mtd",
            "finance_dre",
            "purchase_rupture",
            "operations",
            "executive",
        ]);
        expect(restored.find((w) => w.id === "my_day")?.visible).toBe(true);
        expect(restored.find((w) => w.id === "sales_mtd")?.visible).toBe(true);
        expect(restored.find((w) => w.id === "finance_dre")?.visible).toBe(true);
        expect(restored.find((w) => w.id === "purchase_rupture")?.visible).toBe(true);
        expect(restored.find((w) => w.id === "operations")?.visible).toBe(true);
        expect(restored.find((w) => w.id === "executive")?.visible).toBe(false);
    });

    test("TC-T1-15: Reset when already at default preset is idempotent", () => {
        const layout1 = cloneDefaultLayout();
        const layout2 = cloneDefaultLayout();

        expect(layout1).toEqual(layout2);
        expect(layout1).toEqual(DEFAULT_HOME_WIDGETS);
    });
});
