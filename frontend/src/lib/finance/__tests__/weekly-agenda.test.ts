import { describe, expect, it } from "vitest";
import type { FinancialPosting } from "@/types/finance";
import {
    agendaEntryHref,
    buildMonthlyWeeklyAgenda,
    parseDateOnly,
} from "../weekly-agenda";

function posting(overrides: Partial<FinancialPosting>): FinancialPosting {
    return {
        id: 1,
        type: "payable",
        title: "Parcela",
        category_name: "Fornecedores",
        due_date: "2026-09-03",
        payment_date: null,
        amount: 100,
        status: "pending",
        beneficiary: "Fornecedor",
        attachments: [],
        created_at: "2026-09-01T10:00:00Z",
        updated_at: "2026-09-01T10:00:00Z",
        ...overrides,
    };
}

describe("agenda semanal do caixa", () => {
    it("agrupa por vencimento e soma entradas/saídas por semana", () => {
        const agenda = buildMonthlyWeeklyAgenda(
            [
                posting({ id: 1, type: "receivable", title: "Recebimento A", amount: 500, due_date: "2026-09-03" }),
                posting({ id: 2, type: "payable", title: "Parcela B", amount: 200, due_date: "2026-09-05" }),
                posting({ id: 3, type: "payable", title: "Parcela C", amount: 50, due_date: "2026-09-10" }),
            ],
            new Date(2026, 8, 15),
        );

        expect(agenda.monthKey).toBe("2026-09");
        expect(agenda.weeks).toHaveLength(5);
        expect(agenda.weeks[0].entries.map((entry) => entry.postingId)).toEqual([1, 2]);
        expect(agenda.weeks[0].inflow).toBe(500);
        expect(agenda.weeks[0].outflow).toBe(200);
        expect(agenda.weeks[0].net).toBe(300);
        expect(agenda.weeks[1].outflow).toBe(50);
        expect(agenda.weeks[2].entries).toHaveLength(0);
        expect(agenda.inflow).toBe(500);
        expect(agenda.outflow).toBe(250);
        expect(agenda.net).toBe(250);
    });

    it("não inventa vencimento e não traz lançamento de outro mês", () => {
        const agenda = buildMonthlyWeeklyAgenda(
            [
                posting({ id: 1, due_date: null as unknown as string, amount: 300 }),
                posting({ id: 2, due_date: "2026-08-31", amount: 400 }),
                posting({ id: 3, due_date: "2026-10-01", amount: 500 }),
                posting({ id: 4, due_date: "2026-09-30", amount: 70 }),
            ],
            new Date(2026, 8, 15),
        );

        expect(agenda.withoutDueDateCount).toBe(1);
        expect(agenda.withoutDueDateAmount).toBe(300);
        expect(agenda.outflow).toBe(70);
        expect(agenda.weeks.flatMap((week) => week.entries).map((entry) => entry.postingId)).toEqual([4]);
    });

    it("usa categoria/beneficiário como origem registrada e preserva o link", () => {
        const agenda = buildMonthlyWeeklyAgenda(
            [
                posting({ id: 9, title: "Parcela 2/3", category_name: null, beneficiary: "Fornecedor XPTO", amount: 10, due_date: "2026-09-08" }),
            ],
            new Date(2026, 8, 15),
        );

        const entry = agenda.weeks[1].entries[0];
        expect(entry.title).toBe("Parcela 2/3");
        expect(entry.origin).toBe("Fornecedor XPTO");

        const href = agendaEntryHref(entry, agenda.monthStart, agenda.monthEnd);
        expect(href).toContain("/financeiro/lancamentos?");
        expect(href).toContain("posting_id=9");
        expect(href).toContain("start_date=2026-09-01");
        expect(href).toContain("end_date=2026-09-30");
        expect(href).toContain("date_basis=due_date");
    });

    it("rejeita datas inválidas sem deslocar para outro dia", () => {
        expect(parseDateOnly("2026-02-30")).toBeNull();
        expect(parseDateOnly(undefined)).toBeNull();
        expect(parseDateOnly("2026-09-03")).not.toBeNull();
    });
});
