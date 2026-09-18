/**
 * Cockpit Test Harness & Contract Definitions
 * Authoritative source: PROJECT.md, TEST_INFRA.md, ORIGINAL_REQUEST.md (§ 2026-09-17T16:55:04Z)
 */

import { arrayMove } from "@dnd-kit/sortable";

export type WidgetId =
    | "my_day"
    | "sales_mtd"
    | "finance_dre"
    | "purchase_rupture"
    | "operations"
    | "executive";

export type WidgetSize = "full" | "half";

export interface WidgetConfig {
    id: WidgetId | string;
    visible: boolean;
    order: number;
    size: WidgetSize;
}

export interface HomePreferencesResponse {
    version: number;
    widgets: WidgetConfig[];
    preset: string;
}

export interface HomePreferencesUpdateRequest {
    widgets: WidgetConfig[];
}

export const STORAGE_KEY = "pareto_home_layout_v1";

export const DEFAULT_HOME_WIDGETS: readonly WidgetConfig[] = Object.freeze([
    { id: "my_day", visible: true, order: 0, size: "full" as WidgetSize },
    { id: "sales_mtd", visible: true, order: 1, size: "half" as WidgetSize },
    { id: "finance_dre", visible: true, order: 2, size: "half" as WidgetSize },
    { id: "purchase_rupture", visible: true, order: 3, size: "half" as WidgetSize },
    { id: "operations", visible: true, order: 4, size: "half" as WidgetSize },
    { id: "executive", visible: false, order: 5, size: "full" as WidgetSize },
]);

export function cloneDefaultLayout(): WidgetConfig[] {
    return DEFAULT_HOME_WIDGETS.map((w) => ({ ...w }));
}

/**
 * Reorders widgets according to dnd-kit active/over semantics
 * and re-normalizes sequence order values (0, 1, 2, ...).
 */
export function reorderWidgets(
    widgets: WidgetConfig[],
    activeId: string,
    overId: string,
): WidgetConfig[] {
    const oldIndex = widgets.findIndex((w) => w.id === activeId);
    const newIndex = widgets.findIndex((w) => w.id === overId);

    if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) {
        return [...widgets];
    }

    const moved = arrayMove(widgets, oldIndex, newIndex);
    return moved.map((w, index) => ({
        ...w,
        order: index,
    }));
}

/**
 * Toggles a widget's visibility without altering order indices.
 */
export function toggleWidgetVisibility(
    widgets: WidgetConfig[],
    id: string,
    visible: boolean,
): WidgetConfig[] {
    return widgets.map((w) => {
        if (w.id === id) {
            return { ...w, visible };
        }
        return w;
    });
}

/**
 * Filters visible widgets in proper sort order.
 */
export function getActiveVisibleWidgets(widgets: WidgetConfig[]): WidgetConfig[] {
    return [...widgets]
        .filter((w) => w.visible)
        .sort((a, b) => a.order - b.order);
}

/**
 * Safely deserializes layout preference from storage with fallback.
 */
export function deserializeLayoutPreference(raw: string | null): {
    widgets: WidgetConfig[];
    isValid: boolean;
    fallbackUsed: boolean;
} {
    if (!raw) {
        return {
            widgets: cloneDefaultLayout(),
            isValid: false,
            fallbackUsed: true,
        };
    }

    try {
        const parsed = JSON.parse(raw);
        if (!parsed || !Array.isArray(parsed.widgets)) {
            return {
                widgets: cloneDefaultLayout(),
                isValid: false,
                fallbackUsed: true,
            };
        }

        const validIds = new Set([
            "my_day",
            "sales_mtd",
            "finance_dre",
            "purchase_rupture",
            "operations",
            "executive",
        ]);

        const widgets: WidgetConfig[] = [];
        for (const item of parsed.widgets) {
            if (
                typeof item === "object" &&
                item !== null &&
                typeof item.id === "string" &&
                validIds.has(item.id) &&
                typeof item.visible === "boolean" &&
                typeof item.order === "number" &&
                (item.size === "full" || item.size === "half")
            ) {
                widgets.push({
                    id: item.id,
                    visible: item.visible,
                    order: item.order,
                    size: item.size,
                });
            }
        }

        if (widgets.length === 0) {
            return {
                widgets: cloneDefaultLayout(),
                isValid: false,
                fallbackUsed: true,
            };
        }

        // Sort by order ascending
        widgets.sort((a, b) => a.order - b.order);

        return {
            widgets,
            isValid: true,
            fallbackUsed: false,
        };
    } catch {
        return {
            widgets: cloneDefaultLayout(),
            isValid: false,
            fallbackUsed: true,
        };
    }
}

/**
 * Serializes layout preference to storage JSON string.
 */
export function serializeLayoutPreference(widgets: WidgetConfig[]): string {
    return JSON.stringify({
        version: 1,
        widgets,
        updated_at: new Date().toISOString(),
    });
}

/**
 * Mock Data Fixtures for Sector Widgets
 */
export interface TaskItem {
    id: string;
    title: string;
    due_date: string | null;
    priority: "low" | "medium" | "high" | "urgent";
    status: "todo" | "in_progress" | "done";
}

export interface MyDayWidgetData {
    pending_tasks: TaskItem[];
    next_task: TaskItem | null;
    unread_notifications: number;
    recent_mentions: Array<{
        id: number;
        operation_id: number;
        author: string;
        content: string;
        created_at: string;
    }>;
}

export interface SalesWidgetData {
    mtd_revenue: number;
    orders_count: number;
    average_ticket: number;
    daily_trend: Array<{ date: string; value: number }>;
}

export interface FinanceWidgetData {
    dre_revenue: number;
    contribution_margin: number;
    accounts_payable_due: number;
    accounts_receivable_due: number;
}

export interface PurchasesWidgetData {
    critical_ruptures_count: number;
    rupture_items: Array<{ sku: string; name: string; doi: number }>;
    active_containers_count: number;
    containers: Array<{ container_num: string; eta: string; status: string }>;
}

export interface OperationsWidgetData {
    rma_tickets_in_progress: number;
    rma_tickets: Array<{ ticket_id: string; item: string; days_in_bench: number }>;
    daily_dispatch_pending: number;
}

export interface ExecutiveWidgetData {
    consolidated_ebitda: number;
    sales_mtd_achievement_rate: number;
    inventory_health_index: number;
    operational_sla_rate: number;
}

export function createMockMyDayData(taskCount = 3): MyDayWidgetData {
    const tasks: TaskItem[] = [];
    for (let i = 1; i <= taskCount; i++) {
        tasks.push({
            id: `task-${i}`,
            title: `Prioridade do dia ${i}: Auditoria de faturas pendentes`,
            due_date: "2026-09-18T18:00:00Z",
            priority: i === 1 ? "urgent" : "high",
            status: "todo",
        });
    }

    return {
        pending_tasks: tasks,
        next_task: tasks[0] ?? null,
        unread_notifications: 4,
        recent_mentions: [
            {
                id: 101,
                operation_id: 42,
                author: "Carlos Silva",
                content: "@user favor verificar desembaraço aduaneiro do contêiner MSCU1234567",
                created_at: "2026-09-17T13:45:00Z",
            },
        ],
    };
}

export function createMockSalesData(hasData = true): SalesWidgetData {
    if (!hasData) {
        return {
            mtd_revenue: 0,
            orders_count: 0,
            average_ticket: 0,
            daily_trend: [],
        };
    }

    return {
        mtd_revenue: 485250.0,
        orders_count: 1420,
        average_ticket: 341.72,
        daily_trend: [
            { date: "2026-09-01", value: 24500 },
            { date: "2026-09-02", value: 31200 },
            { date: "2026-09-03", value: 28900 },
            { date: "2026-09-04", value: 35400 },
        ],
    };
}

export function createMockFinanceData(): FinanceWidgetData {
    return {
        dre_revenue: 485250.0,
        contribution_margin: 0.342,
        accounts_payable_due: 74200.0,
        accounts_receivable_due: 112500.0,
    };
}

export function createMockPurchasesData(ruptureCount = 3): PurchasesWidgetData {
    const ruptures = [];
    for (let i = 1; i <= ruptureCount; i++) {
        ruptures.push({
            sku: `SKU-CRIT-${i}00`,
            name: `Componente Eletrônico Industrial Rev-${i}`,
            doi: 4.2 * i,
        });
    }

    return {
        critical_ruptures_count: ruptureCount,
        rupture_items: ruptures,
        active_containers_count: 2,
        containers: [
            { container_num: "TGHU9876543", eta: "2026-09-22", status: "em_transito" },
            { container_num: "MSCU1234567", eta: "2026-09-28", status: "aduana" },
        ],
    };
}

export function createMockOperationsData(): OperationsWidgetData {
    return {
        rma_tickets_in_progress: 5,
        rma_tickets: [
            { ticket_id: "RMA-2026-091", item: "Placa Controladora Smart", days_in_bench: 2 },
            { ticket_id: "RMA-2026-094", item: "Fonte Chaveada 24V", days_in_bench: 1 },
        ],
        daily_dispatch_pending: 38,
    };
}

export function createMockExecutiveData(): ExecutiveWidgetData {
    return {
        consolidated_ebitda: 165800.0,
        sales_mtd_achievement_rate: 0.942,
        inventory_health_index: 0.885,
        operational_sla_rate: 0.978,
    };
}

/**
 * Isolated Widget Query Harness for Fault Isolation Testing
 */
export interface WidgetQueryState<T> {
    isLoading: boolean;
    isError: boolean;
    statusCode?: number;
    errorMessage?: string;
    data: T | null;
    retryCount: number;
}

export class ResilientCockpitSimulator {
    private states: Map<string, WidgetQueryState<unknown>> = new Map();
    private layout: WidgetConfig[];

    constructor(initialLayout?: WidgetConfig[]) {
        this.layout = initialLayout ? initialLayout.map((w) => ({ ...w })) : cloneDefaultLayout();
    }

    public registerWidget<T>(id: string, initialData: T | null = null): void {
        this.states.set(id, {
            isLoading: false,
            isError: false,
            data: initialData,
            retryCount: 0,
        });
    }

    public getWidgetState<T>(id: string): WidgetQueryState<T> {
        const state = this.states.get(id);
        if (!state) {
            throw new Error(`Widget ${id} is not registered`);
        }
        return state as WidgetQueryState<T>;
    }

    public simulateStartLoading(id: string): void {
        const state = this.getWidgetState(id);
        state.isLoading = true;
        state.isError = false;
        state.statusCode = undefined;
        state.errorMessage = undefined;
    }

    public simulateSuccess<T>(id: string, data: T): void {
        const state = this.getWidgetState(id);
        state.isLoading = false;
        state.isError = false;
        state.statusCode = 200;
        state.errorMessage = undefined;
        state.data = data;
    }

    public simulateError(id: string, statusCode: number, message: string): void {
        const state = this.getWidgetState(id);
        state.isLoading = false;
        state.isError = true;
        state.statusCode = statusCode;
        state.errorMessage = message;
    }

    public triggerIndividualRetry(id: string, succeedOnRetryWith?: unknown): void {
        const state = this.getWidgetState(id);
        state.retryCount += 1;
        state.isLoading = true;

        if (succeedOnRetryWith !== undefined) {
            state.isLoading = false;
            state.isError = false;
            state.statusCode = 200;
            state.errorMessage = undefined;
            state.data = succeedOnRetryWith;
        }
    }

    public getLayout(): WidgetConfig[] {
        return this.layout;
    }

    public reorder(activeId: string, overId: string): void {
        this.layout = reorderWidgets(this.layout, activeId, overId);
    }

    public toggle(id: string, visible: boolean): void {
        this.layout = toggleWidgetVisibility(this.layout, id, visible);
    }

    public reset(): void {
        this.layout = cloneDefaultLayout();
    }
}
