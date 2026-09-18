/**
 * Tier 4: Real-World Workload Scenarios Specifications
 * 
 * End-to-end multi-step operational journeys:
 * - Scenario 1: Rotina Diária Operador de Compras (Stockout + Containers + Task Capture)
 * - Scenario 2: Rotina Matinal Diretor Financeiro (DRE + Payables/Receivables + Sales MTD)
 * - Scenario 3: Customização e Restauração de Sessão (Multi-device Lifecycle + Reset)
 * - Scenario 4: Degradação Graciosa em Falha Parcial (Finance outage with live recovery)
 */

import { expect, test } from "@playwright/test";
import {
    ResilientCockpitSimulator,
    cloneDefaultLayout,
    reorderWidgets,
    toggleWidgetVisibility,
    serializeLayoutPreference,
    deserializeLayoutPreference,
    createMockMyDayData,
    createMockSalesData,
    createMockFinanceData,
    createMockPurchasesData,
    createMockOperationsData,
    createMockExecutiveData,
    type TaskItem,
} from "./cockpit-test-harness";

test.describe("Tier 4: Workload Scenario 1 — Rotina Diária Operador de Compras", () => {
    test("TC-T4-01: Operador identifica rupturas críticas, inspeciona contêineres e cria ação no Meu Dia", () => {
        const simulator = new ResilientCockpitSimulator();
        const myDay = createMockMyDayData(2);
        const purchases = createMockPurchasesData(3);

        simulator.registerWidget("my_day", myDay);
        simulator.registerWidget("purchase_rupture", purchases);
        simulator.registerWidget("sales_mtd", createMockSalesData(true));
        simulator.registerWidget("operations", createMockOperationsData());

        // 1. Operador analisa rupturas críticas de estoque
        const purchasesState = simulator.getWidgetState<typeof purchases>("purchase_rupture");
        expect(purchasesState.data?.critical_ruptures_count).toBe(3);

        const criticalItem = purchasesState.data?.rupture_items[0];
        expect(criticalItem).toBeDefined();
        expect(criticalItem?.sku).toBe("SKU-CRIT-100");
        expect(criticalItem?.doi).toBeLessThan(5); // 4.2 dias de estoque

        // 2. Operador confere status de contêineres marítimos ativos
        const containers = purchasesState.data?.containers || [];
        expect(containers.length).toBe(2);
        const containerEnRoute = containers.find((c) => c.status === "em_transito");
        expect(containerEnRoute?.container_num).toBe("TGHU9876543");

        // 3. Operador cria nova tarefa de alta prioridade no "Meu Dia" para fornecedor nacional
        const newTask: TaskItem = {
            id: "task-emergency-01",
            title: `PO Emergencial Fornecedor Nacional para ${criticalItem?.sku}`,
            due_date: "2026-09-17T18:00:00Z",
            priority: "urgent",
            status: "todo",
        };
        myDay.pending_tasks.unshift(newTask);
        myDay.next_task = newTask;
        simulator.simulateSuccess("my_day", myDay);

        // 4. Operador reorganiza cockpit para colocar "Compras" no topo, ao lado de "Meu Dia"
        simulator.reorder("purchase_rupture", "sales_mtd");

        // 5. Validação da ordenação e dos dados do workflow
        const currentLayout = simulator.getLayout();
        expect(currentLayout[0].id).toBe("my_day");
        expect(currentLayout[1].id).toBe("purchase_rupture");
        expect(simulator.getWidgetState<typeof myDay>("my_day").data?.next_task?.id).toBe(
            "task-emergency-01",
        );
    });
});

test.describe("Tier 4: Workload Scenario 2 — Rotina Matinal Diretor Financeiro", () => {
    test("TC-T4-02: CFO avalia DRE, liquidez de contas, cruza com ritmo de vendas e ativa visão executiva", () => {
        const simulator = new ResilientCockpitSimulator();
        simulator.registerWidget("finance_dre", createMockFinanceData());
        simulator.registerWidget("sales_mtd", createMockSalesData(true));
        simulator.registerWidget("executive", createMockExecutiveData());

        // 1. CFO consulta DRE e Margem de Contribuição
        const finState = simulator.getWidgetState<ReturnType<typeof createMockFinanceData>>("finance_dre");
        expect(finState.data?.dre_revenue).toBe(485250.0);
        expect(finState.data?.contribution_margin).toBe(0.342);

        // 2. CFO confere posição de liquidez (Contas a Receber vs a Pagar)
        const netCashPosition =
            (finState.data?.accounts_receivable_due ?? 0) -
            (finState.data?.accounts_payable_due ?? 0);
        expect(netCashPosition).toBeGreaterThan(0); // Posição superavitária (+38.300)

        // 3. CFO cruza com ritmo de vendas MTD
        const salesState = simulator.getWidgetState<ReturnType<typeof createMockSalesData>>("sales_mtd");
        expect(salesState.data?.orders_count).toBe(1420);
        expect(salesState.data?.average_ticket).toBeGreaterThan(300);

        // 4. CFO personaliza cockpit: ativa "Visão Executiva" e posiciona junto ao Financeiro
        simulator.toggle("executive", true);
        simulator.reorder("finance_dre", "my_day"); // Financeiro no topo
        simulator.reorder("executive", "sales_mtd");

        const layout = simulator.getLayout();
        expect(layout[0].id).toBe("finance_dre");
        expect(layout.find((w) => w.id === "executive")?.visible).toBe(true);

        const execState = simulator.getWidgetState<ReturnType<typeof createMockExecutiveData>>("executive");
        expect(execState.data?.sales_mtd_achievement_rate).toBeCloseTo(0.942, 2);
    });
});

test.describe("Tier 4: Workload Scenario 3 — Customização e Restauração de Sessão", () => {
    test("TC-T4-03: Ciclo completo de personalização de grid, logout/login simulado e reset padrão", () => {
        // Sessão 1: Customização inicial do usuário
        let sessionLayout = cloneDefaultLayout();
        sessionLayout = reorderWidgets(sessionLayout, "operations", "my_day");
        sessionLayout = toggleWidgetVisibility(sessionLayout, "sales_mtd", false);
        sessionLayout = toggleWidgetVisibility(sessionLayout, "executive", true);

        // Persistência na sessão
        const storageDump = serializeLayoutPreference(sessionLayout);

        // Sessão 2: Novo login / recarregamento em outra aba
        const restoredSession = deserializeLayoutPreference(storageDump);
        expect(restoredSession.isValid).toBe(true);
        expect(restoredSession.widgets[0].id).toBe("operations");
        expect(restoredSession.widgets.find((w) => w.id === "sales_mtd")?.visible).toBe(false);
        expect(restoredSession.widgets.find((w) => w.id === "executive")?.visible).toBe(true);

        // Sessão 3: Usuário restaura layout recomendado com 1 clique
        const resetLayout = cloneDefaultLayout();
        const resetDump = serializeLayoutPreference(resetLayout);
        const finalRestored = deserializeLayoutPreference(resetDump);

        expect(finalRestored.widgets[0].id).toBe("my_day");
        expect(finalRestored.widgets[1].id).toBe("sales_mtd");
        expect(finalRestored.widgets.find((w) => w.id === "sales_mtd")?.visible).toBe(true);
        expect(finalRestored.widgets.find((w) => w.id === "executive")?.visible).toBe(false);
    });
});

test.describe("Tier 4: Workload Scenario 4 — Degradação Graciosa em Falha Parcial", () => {
    test("TC-T4-04: Queda do endpoint financeiro mantém vendas e tarefas ativas com recuperação via retry", () => {
        const simulator = new ResilientCockpitSimulator();
        const myDay = createMockMyDayData(2);
        const sales = createMockSalesData(true);

        simulator.registerWidget("my_day", myDay);
        simulator.registerWidget("sales_mtd", sales);
        simulator.registerWidget("finance_dre", null);

        // 1. Simula timeout/queda de 500 no endpoint de finanças durante pico de carga
        simulator.simulateError(
            "finance_dre",
            500,
            "Timeout na conexão com o banco de dados contábil.",
        );

        // 2. Verifica isolamento de falha: Financeiro com erro, Vendas e Meu Dia operacionais
        expect(simulator.getWidgetState("finance_dre").isError).toBe(true);
        expect(simulator.getWidgetState("finance_dre").statusCode).toBe(500);

        const salesState = simulator.getWidgetState("sales_mtd");
        expect(salesState.isError).toBe(false);
        expect(salesState.data).not.toBeNull();

        const myDayState = simulator.getWidgetState("my_day");
        expect(myDayState.isError).toBe(false);
        expect(myDayState.data).not.toBeNull();

        // 3. Usuário conclui uma tarefa em Meu Dia normalmente enquanto Financeiro está com falha
        myDay.pending_tasks[0].status = "done";
        simulator.simulateSuccess("my_day", myDay);
        expect(simulator.getWidgetState<typeof myDay>("my_day").data?.pending_tasks[0].status).toBe(
            "done",
        );

        // 4. Serviço financeiro se restabelece; usuário aciona "Tentar novamente"
        const recoveredFinance = createMockFinanceData();
        simulator.triggerIndividualRetry("finance_dre", recoveredFinance);

        // 5. Card financeiro recupera estado 200 sem recarregar o navegador ou impactar outros cards
        const recoveredState = simulator.getWidgetState<typeof recoveredFinance>("finance_dre");
        expect(recoveredState.isError).toBe(false);
        expect(recoveredState.statusCode).toBe(200);
        expect(recoveredState.data?.dre_revenue).toBe(485250.0);
        expect(recoveredState.retryCount).toBe(1);

        // Vendas e Meu Dia permanecem estáveis
        expect(simulator.getWidgetState("sales_mtd").isError).toBe(false);
        expect(simulator.getWidgetState("my_day").isError).toBe(false);
    });
});
