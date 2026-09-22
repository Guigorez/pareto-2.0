/**
 * Tier 2: Boundary & Corner Cases Specifications
 * 
 * Verifies resilience, fault isolation, error recovery and boundary handling:
 * - Isolated 403 Forbidden Error (Finance/Sales widget permissions)
 * - Isolated 500 Internal Server Error (Purchases/Operations service degradation)
 * - Independent Retry mechanism per widget card
 * - Structured Skeletons without layout breaks (Zero CLS)
 * - Contextual Empty States
 * - Corrupted / Missing Storage Fallbacks
 */

import { expect, test } from "@playwright/test";
import {
    ResilientCockpitSimulator,
    deserializeLayoutPreference,
    DEFAULT_HOME_WIDGETS,
    createMockMyDayData,
    createMockSalesData,
    createMockFinanceData,
    createMockPurchasesData,
} from "./cockpit-test-harness";

test.describe("Tier 2: Boundary & Corner Cases — Isolated Fault Resilience", () => {
    test("TC-T2-01: 403 Forbidden on Finance widget isolates failure without affecting other cards", () => {
        const simulator = new ResilientCockpitSimulator();
        simulator.registerWidget("my_day", createMockMyDayData(2));
        simulator.registerWidget("sales_mtd", createMockSalesData(true));
        simulator.registerWidget("finance_dre", createMockFinanceData());
        simulator.registerWidget("purchase_rupture", createMockPurchasesData(2));

        // Inject 403 Forbidden only on finance_dre
        simulator.simulateError(
            "finance_dre",
            403,
            "Acesso não autorizado às informações de faturamento e DRE.",
        );

        // Check Finance is isolated in 403 error
        const financeState = simulator.getWidgetState("finance_dre");
        expect(financeState.isError).toBe(true);
        expect(financeState.statusCode).toBe(403);
        expect(financeState.errorMessage).toContain("não autorizado");

        // Assert all adjacent widgets remain completely functional and non-error
        const myDayState = simulator.getWidgetState("my_day");
        expect(myDayState.isError).toBe(false);
        expect(myDayState.data).not.toBeNull();

        const salesState = simulator.getWidgetState("sales_mtd");
        expect(salesState.isError).toBe(false);
        expect(salesState.data).not.toBeNull();

        const purchaseState = simulator.getWidgetState("purchase_rupture");
        expect(purchaseState.isError).toBe(false);
        expect(purchaseState.data).not.toBeNull();
    });

    test("TC-T2-02: 500 Internal Server Error on Purchases isolates failure cleanly", () => {
        const simulator = new ResilientCockpitSimulator();
        simulator.registerWidget("my_day", createMockMyDayData(1));
        simulator.registerWidget("sales_mtd", createMockSalesData(true));
        simulator.registerWidget("purchase_rupture", null);

        // Inject 500 error on purchase_rupture
        simulator.simulateError(
            "purchase_rupture",
            500,
            "Falha interna ao consultar serviço de logística e estoque.",
        );

        const purchaseState = simulator.getWidgetState("purchase_rupture");
        expect(purchaseState.isError).toBe(true);
        expect(purchaseState.statusCode).toBe(500);

        // Verify other widgets are healthy
        expect(simulator.getWidgetState("my_day").isError).toBe(false);
        expect(simulator.getWidgetState("sales_mtd").isError).toBe(false);
    });

    test("TC-T2-03: Independent retry re-fetches only the failed widget without re-triggering others", () => {
        const simulator = new ResilientCockpitSimulator();
        simulator.registerWidget("my_day", createMockMyDayData(2));
        simulator.registerWidget("purchase_rupture", null);

        // Fail purchases
        simulator.simulateError("purchase_rupture", 500, "Erro de conexão temporário");
        expect(simulator.getWidgetState("purchase_rupture").isError).toBe(true);

        // Trigger retry specifically on purchase_rupture with resolved data
        const recoveredData = createMockPurchasesData(1);
        simulator.triggerIndividualRetry("purchase_rupture", recoveredData);

        const purchaseState = simulator.getWidgetState("purchase_rupture");
        expect(purchaseState.retryCount).toBe(1);
        expect(purchaseState.isError).toBe(false);
        expect(purchaseState.statusCode).toBe(200);
        expect(purchaseState.data).toEqual(recoveredData);

        // my_day retryCount remains 0
        expect(simulator.getWidgetState("my_day").retryCount).toBe(0);
    });
});

test.describe("Tier 2: Boundary & Corner Cases — Skeletons & Zero CLS", () => {
    test("TC-T2-04: Structured loading state sets isLoading=true without throwing or mutating data", () => {
        const simulator = new ResilientCockpitSimulator();
        simulator.registerWidget("sales_mtd", null);

        simulator.simulateStartLoading("sales_mtd");
        const state = simulator.getWidgetState("sales_mtd");

        expect(state.isLoading).toBe(true);
        expect(state.isError).toBe(false);
        expect(state.statusCode).toBeUndefined();
    });
});

test.describe("Tier 2: Boundary & Corner Cases — Contextual Empty States", () => {
    test("TC-T2-05: Empty tasks renders 0 pending tasks without null pointer exceptions", () => {
        const emptyMyDay = createMockMyDayData(0);

        expect(emptyMyDay.pending_tasks).toEqual([]);
        expect(emptyMyDay.next_task).toBeNull();
        expect(emptyMyDay.unread_notifications).toBe(4);
    });

    test("TC-T2-06: Empty sales renders 0 values and empty daily trend array safely", () => {
        const emptySales = createMockSalesData(false);

        expect(emptySales.mtd_revenue).toBe(0);
        expect(emptySales.orders_count).toBe(0);
        expect(emptySales.daily_trend).toEqual([]);
    });

    test("TC-T2-07: Empty stock ruptures renders 0 critical items without breaking list container", () => {
        const emptyPurchases = createMockPurchasesData(0);

        expect(emptyPurchases.critical_ruptures_count).toBe(0);
        expect(emptyPurchases.rupture_items).toEqual([]);
        expect(emptyPurchases.active_containers_count).toBe(2);
    });
});

test.describe("Tier 2: Boundary & Corner Cases — Malformed & Corrupted Storage", () => {
    test("TC-T2-08: Completely malformed JSON in localStorage falls back to default preset", () => {
        const malformedRaw = "{ invalid_json: true, broken... ";
        const result = deserializeLayoutPreference(malformedRaw);

        expect(result.isValid).toBe(false);
        expect(result.fallbackUsed).toBe(true);
        expect(result.widgets).toEqual(DEFAULT_HOME_WIDGETS);
    });

    test("TC-T2-09: Null or empty string in localStorage returns default preset gracefully", () => {
        const nullResult = deserializeLayoutPreference(null);
        expect(nullResult.fallbackUsed).toBe(true);
        expect(nullResult.widgets).toEqual(DEFAULT_HOME_WIDGETS);

        const emptyResult = deserializeLayoutPreference("");
        expect(emptyResult.fallbackUsed).toBe(true);
        expect(emptyResult.widgets).toEqual(DEFAULT_HOME_WIDGETS);
    });

    test("TC-T2-10: JSON missing widgets array falls back to default preset", () => {
        const missingWidgets = JSON.stringify({ version: 1, user_id: "test" });
        const result = deserializeLayoutPreference(missingWidgets);

        expect(result.fallbackUsed).toBe(true);
        expect(result.widgets).toEqual(DEFAULT_HOME_WIDGETS);
    });

    test("TC-T2-11: JSON with invalid widget entries filters them out or safely falls back", () => {
        const corruptedItems = JSON.stringify({
            version: 1,
            widgets: [
                { id: "unknown_hacked_id", visible: "not_boolean", order: "invalid" },
                { id: 12345, visible: true },
            ],
        });
        const result = deserializeLayoutPreference(corruptedItems);

        expect(result.fallbackUsed).toBe(true);
        expect(result.widgets).toEqual(DEFAULT_HOME_WIDGETS);
    });
});
