import type { FinancialPosting, PostingStatus, PostingType } from "@/types/finance";
import { buildPostingDetailHref } from "./dre-sources";

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTH_LABELS = [
    "Janeiro",
    "Fevereiro",
    "Março",
    "Abril",
    "Maio",
    "Junho",
    "Julho",
    "Agosto",
    "Setembro",
    "Outubro",
    "Novembro",
    "Dezembro",
];

export interface WeeklyAgendaEntry {
    postingId: number;
    title: string;
    origin: string;
    dueDate: string;
    dayOfMonth: number;
    amount: number;
    type: PostingType;
    status: PostingStatus;
}

export interface WeeklyAgendaWeek {
    index: number;
    label: string;
    startDate: string;
    endDate: string;
    entries: WeeklyAgendaEntry[];
    inflow: number;
    outflow: number;
    net: number;
}

export interface MonthlyWeeklyAgenda {
    monthKey: string;
    monthLabel: string;
    monthStart: string;
    monthEnd: string;
    weeks: WeeklyAgendaWeek[];
    inflow: number;
    outflow: number;
    net: number;
    /** Lançamentos sem data de vencimento válida: não entram na agenda. */
    withoutDueDateCount: number;
    withoutDueDateAmount: number;
}

function toIsoDate(date: Date): string {
    return date.toISOString().slice(0, 10);
}

export function parseDateOnly(value?: string | null): Date | null {
    if (!value) return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
        date.getUTCFullYear() !== year ||
        date.getUTCMonth() !== month - 1 ||
        date.getUTCDate() !== day
    ) {
        return null;
    }
    return date;
}

function parseAmount(value: number | string | null | undefined): number {
    const amount = typeof value === "number" ? value : Number.parseFloat(String(value ?? 0));
    return Number.isFinite(amount) ? amount : 0;
}

function round2(value: number): number {
    return Math.round(value * 100) / 100;
}

function weekRangeLabel(startDay: number, endDay: number, month: number): string {
    const pad = (n: number) => String(n).padStart(2, "0");
    const monthLabel = MONTH_LABELS[month]?.slice(0, 3).toLowerCase() ?? "";
    return `${pad(startDay)}–${pad(endDay)} ${monthLabel}`;
}

/**
 * Agenda semanal do mês a partir dos lançamentos reais do ERP.
 *
 * Regras para não inventar dado:
 * - só entram lançamentos com `due_date` válida dentro do mês;
 * - lançamentos sem vencimento são contabilizados à parte e não viram linha;
 * - a "origem" é a categoria/beneficiário registrado no lançamento;
 * - a semana é apenas um recorte de 7 dias do mês, não uma projeção.
 */
export function buildMonthlyWeeklyAgenda(
    postings: FinancialPosting[] | null | undefined,
    monthDate: Date,
): MonthlyWeeklyAgenda {
    const year = monthDate.getFullYear();
    const month = monthDate.getMonth();
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const monthStart = new Date(Date.UTC(year, month, 1));
    const monthEnd = new Date(Date.UTC(year, month, daysInMonth));
    const weeksCount = Math.ceil(daysInMonth / 7);

    const weeks: WeeklyAgendaWeek[] = Array.from({ length: weeksCount }, (_, index) => {
        const startDay = index * 7 + 1;
        const endDay = Math.min(daysInMonth, startDay + 6);
        return {
            index,
            label: `Semana ${index + 1} · ${weekRangeLabel(startDay, endDay, month)}`,
            startDate: toIsoDate(new Date(Date.UTC(year, month, startDay))),
            endDate: toIsoDate(new Date(Date.UTC(year, month, endDay))),
            entries: [],
            inflow: 0,
            outflow: 0,
            net: 0,
        };
    });

    let withoutDueDateCount = 0;
    let withoutDueDateAmount = 0;

    (postings ?? []).forEach((posting) => {
        const amount = parseAmount(posting.amount);
        const dueDate = parseDateOnly(posting.due_date);

        if (!dueDate) {
            withoutDueDateCount += 1;
            withoutDueDateAmount += amount;
            return;
        }
        if (dueDate.getTime() < monthStart.getTime() || dueDate.getTime() > monthEnd.getTime()) {
            return;
        }

        const dayOfMonth = dueDate.getUTCDate();
        const weekIndex = Math.min(weeksCount - 1, Math.floor((dayOfMonth - 1) / 7));
        const week = weeks[weekIndex];

        week.entries.push({
            postingId: posting.id,
            title: posting.title,
            origin: posting.category_name || posting.beneficiary || "Sem origem informada",
            dueDate: toIsoDate(dueDate),
            dayOfMonth,
            amount,
            type: posting.type,
            status: posting.status,
        });
    });

    let inflow = 0;
    let outflow = 0;

    weeks.forEach((week) => {
        week.entries.sort((a, b) => {
            if (a.dayOfMonth !== b.dayOfMonth) return a.dayOfMonth - b.dayOfMonth;
            return a.postingId - b.postingId;
        });
        week.inflow = round2(
            week.entries
                .filter((entry) => entry.type === "receivable")
                .reduce((sum, entry) => sum + entry.amount, 0),
        );
        week.outflow = round2(
            week.entries
                .filter((entry) => entry.type === "payable")
                .reduce((sum, entry) => sum + entry.amount, 0),
        );
        week.net = round2(week.inflow - week.outflow);
        inflow += week.inflow;
        outflow += week.outflow;
    });

    return {
        monthKey: `${year}-${String(month + 1).padStart(2, "0")}`,
        monthLabel: `${MONTH_LABELS[month]} / ${year}`,
        monthStart: toIsoDate(monthStart),
        monthEnd: toIsoDate(monthEnd),
        weeks,
        inflow: round2(inflow),
        outflow: round2(outflow),
        net: round2(inflow - outflow),
        withoutDueDateCount,
        withoutDueDateAmount: round2(withoutDueDateAmount),
    };
}

export function agendaEntryHref(entry: WeeklyAgendaEntry, monthStart: string, monthEnd: string): string {
    return buildPostingDetailHref(entry.postingId, monthStart, monthEnd);
}

export function daysBetweenIso(start: string, end: string): number {
    const a = parseDateOnly(start);
    const b = parseDateOnly(end);
    if (!a || !b) return 0;
    return Math.round((b.getTime() - a.getTime()) / DAY_MS);
}
