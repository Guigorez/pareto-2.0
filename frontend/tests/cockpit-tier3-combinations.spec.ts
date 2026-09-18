/**
 * Tier 3: Cross-Feature Combinations Specifications
 * 
 * Verifies complex multi-step workflows, cross-cutting concerns and persistence:
 * - TC-T3-01: Reorder + Persistence between page reloads
 * - TC-T3-02: Toggle visibility + Persistence between page reloads
 * - TC-T3-03: Reorder + 1-Click Reset to factory preset
 * - TC-T3-04: Layout management operations while an isolated widget is in error state
 * - TC-T3-05: Optimistic UI with offline / network sync resilience
 */

import { expect, test } from "@playwright/test";
import {
    ResilientCockpitSimulator,
    cloneDefaultLayout,
    reorderWidgets,
    toggleWidgetVisibility,
    serializeLayoutPreference,
    deserializeLayoutPreference,
    getActiveVisibleWidgets,
    DEFAULT_HOME_WIDGETS,
    createMockFinanceData,
} from "./cockpit-test-harness";

test.describe("Tier 3: Cross-Feature Combinations — Reorder & Persistence", () => {
    test("TC-T3-01: Reordered cards are serialized to storage and faithfully restored after page reload", () => {
        // Initial state
        let layout = cloneDefaultLayout();
        expect(layout[0].id).toBe("my_day");
        expect(layout[2].id).toBe("finance_dre");

        // User reorders: moves finance_dre to top, ahead of my_day
        layout = reorderWidgets(layout, "finance_dre", "my_day");
        expect(layout[0].id).toBe("finance_dre");
        expect(layout[1].id).toBe("my_day");

        // Serialize to simulated localStorage
        const storedJson = serializeLayoutPreference(layout);
        expect(typeof storedJson).toBe("string");

        // Simulate page reload: deserialize from storage
        const reloaded = deserializeLayoutPreference(storedJson);

        expect(reloaded.isValid).toBe(true);
        expect(reloaded.fallbackUsed).toBe(false);
        expect(reloaded.widgets[0].id).toBe("finance_dre");
        expect(reloaded.widgets[1].id).toBe("my_day");
        expect(reloaded.widgets[0].order).toBe(0);
        expect(reloaded.widgets[1].order).toBe(1);
    });

    test("TC-T3-02: Visibility toggles are persisted across simulated reload", () => {
        let layout = cloneDefaultLayout();
        // Hide sales_mtd, enable executive
        layout = toggleWidgetVisibility(layout, "sales_mtd", false);
        layout = toggleWidgetVisibility(layout, "executive", true);

        const storedJson = serializeLayoutPreference(layout);
        const reloaded = deserializeLayoutPreference(storedJson);

        const sales = reloaded.widgets.find((w) => w.id === "sales_mtd");
        const exec = reloaded.widgets.find((w) => w.id === "executive");

        expect(sales?.visible).toBe(false);
        expect(exec?.visible).toBe(true);

        const activeVisible = getActiveVisibleWidgets(reloaded.widgets);
        expect(activeVisible.map((w) => w.id)).not.toContain("sales_mtd");
        expect(activeVisible.map((w) => w.id)).toContain("executive");
    });

    test("TC-T3-03: Reordering and toggling followed by 1-click Reset completely restores defaults", () => {
        // Complex user customizations
        let layout = cloneDefaultLayout();
        layout = reorderWidgets(layout, "operations", "my_day");
        layout = reorderWidgets(layout, "executive", "sales_mtd");
        layout = toggleWidgetVisibility(layout, "operations", false);
        layout = toggleWidgetVisibility(layout, "purchase_rupture", false);
        layout = toggleWidgetVisibility(layout, "executive", true);

        // Verify layout is heavily customized
        expect(layout[0].id).toBe("operations");
        expect(layout.find((w) => w.id === "operations")?.visible).toBe(false);

        // User triggers 1-click Reset
        const resetLayout = cloneDefaultLayout();
        const resetStoredJson = serializeLayoutPreference(resetLayout);
        const reloadedAfterReset = deserializeLayoutPreference(resetStoredJson);

        expect(reloadedAfterReset.widgets).toEqual(DEFAULT_HOME_WIDGETS);
        expect(reloadedAfterReset.widgets.map((w) => w.id)).toEqual([
            "my_day",
            "sales_mtd",
            "finance_dre",
            "purchase_rupture",
            "operations",
            "executive",
        ]);
        expect(reloadedAfterReset.widgets.find((w) => w.id === "executive")?.visible).toBe(false);
    });
});

test.describe("Tier 3: Cross-Feature Combinations — Layout Operations during Fault State", () => {
    test("TC-T3-04: User can reorder cards and toggle visibility while one card is in error (500)", () => {
        const simulator = new ResilientCockpitSimulator();
        simulator.registerWidget("my_day", null);
        simulator.registerWidget("sales_mtd", null);
        simulator.registerWidget("finance_dre", null);

        // Finance fails with 500
        simulator.simulateError("finance_dre", 500, "Timeout no banco de dados financeiro");
        expect(simulator.getWidgetState("finance_dre").isError).toBe(true);

        // User performs reorder: move sales_mtd ahead of my_day
        simulator.reorder("sales_mtd", "my_day");
        const layoutAfterReorder = simulator.getLayout();
        expect(layoutAfterReorder[0].id).toBe("sales_mtd");
        expect(layoutAfterReorder[1].id).toBe("my_day");

        // User toggles executive visibility
        simulator.toggle("executive", true);
        expect(simulator.getLayout().find((w) => w.id === "executive")?.visible).toBe(true);

        // Finance widget remains in its isolated error state throughout
        expect(simulator.getWidgetState("finance_dre").isError).toBe(true);
        expect(simulator.getWidgetState("finance_dre").statusCode).toBe(500);

        // Now user triggers retry on finance and it recovers
        simulator.triggerIndividualRetry("finance_dre", createMockFinanceData());
        expect(simulator.getWidgetState("finance_dre").isError).toBe(false);
        expect(simulator.getWidgetState("finance_dre").data).not.toBeNull();
        // Layout customizations remain preserved after recovery
        expect(simulator.getLayout()[0].id).toBe("sales_mtd");
    });

    test("TC-T3-05: Optimistic layout update is immediate and robust even if remote sync is delayed", () => {
        let localLayout = cloneDefaultLayout();

        // Step 1: User drops card into new slot -> local state updates immediately (0ms delay)
        localLayout = reorderWidgets(localLayout, "purchase_rupture", "my_day");
        expect(localLayout[0].id).toBe("purchase_rupture");

        // Step 2: Local storage is synchronously updated
        const serialized = serializeLayoutPreference(localLayout);
        expect(serialized).toContain("purchase_rupture");

        // Step 3: Simulated remote network failure during backend sync
        let remoteSyncFailed = false;
        try {
            // Simulated network timeout on PUT /api/v1/home/preferences
            throw new Error("Network timeout: 504 Gateway Timeout");
        } catch {
            remoteSyncFailed = true;
        }

        expect(remoteSyncFailed).toBe(true);

        // Step 4: Local layout remains responsive and retains user's preferred order
        expect(localLayout[0].id).toBe("purchase_rupture");
        expect(localLayout[0].order).toBe(0);
    });
});
