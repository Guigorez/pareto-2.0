import type { ImportOperation, PurchaseItem } from "@/api/purchase";
import type { SOPFinancialsResponse, SOPSheet } from "@/components/modules/sales/sop/types";
import type {
  CashProjectionSummary,
  ContainerPaymentSchedule,
  PaymentDateSet,
  PlanningCashSettings,
  WeeklyCashProjection,
} from "./types";

export const DEFAULT_CASH_SETTINGS: PlanningCashSettings = {
  opening_balance: 0,
  movements: [],
  first_payment_lead_days: 150,
  mold_lead_days: 90,
  nationalization_lead_days: 15,
  excluded_schedule_ids: [],
  plan_date_overrides: {},
};

function toNumber(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseLocalDate(value: string): Date {
  return new Date(`${value.slice(0, 10)}T12:00:00`);
}

function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addDays(value: Date, days: number): Date {
  const result = new Date(value);
  result.setDate(result.getDate() + days);
  return result;
}

function startOfMonday(value: Date): Date {
  const result = new Date(value);
  const day = result.getDay();
  const offset = day === 0 ? -6 : 1 - day;
  result.setDate(result.getDate() + offset);
  return result;
}

function endOfSunday(value: Date): Date {
  return addDays(startOfMonday(value), 6);
}

function getUniqueItems(items: PurchaseItem[]): PurchaseItem[] {
  const byId = new Map<number, PurchaseItem>();
  for (const item of items) byId.set(item.id, item);
  return [...byId.values()];
}

function calculateItemScheduleAmounts(items: PurchaseItem[], operation: ImportOperation) {
  const uniqueItems = getUniqueItems(items);
  const piUsd = uniqueItems.reduce((total, item) => total + toNumber(item.fob_30_percent), 0);
  const moldUsd = uniqueItems.reduce((total, item) => total + toNumber(item.fob_70_percent), 0);
  const exchangeRate = toNumber(operation.exchange_rate) || 1;
  const firstPct = toNumber(operation.financeiro_pct_primeiro ?? 100) / 100;
  const secondPct = toNumber(operation.financeiro_pct_segundo ?? 0) / 100;
  const importCost = uniqueItems.reduce(
    (total, item) => total + toNumber(item.real_total_import_cost),
    0,
  );
  const firstPayment = piUsd * firstPct * exchangeRate;
  const mold = (piUsd * secondPct + moldUsd) * exchangeRate;
  const nationalization = importCost - (piUsd + moldUsd) * exchangeRate;

  return {
    units: uniqueItems.reduce((total, item) => total + toNumber(item.quantity), 0),
    firstPayment,
    mold,
    nationalization,
    total: firstPayment + mold + nationalization,
    hasCosts: importCost > 0 || piUsd > 0 || moldUsd > 0,
  };
}

function operationDates(operation: ImportOperation): PaymentDateSet {
  return {
    first_payment: operation.date_primeiro_pagamento?.slice(0, 10) ?? "",
    mold: operation.date_segundo_pagamento?.slice(0, 10) ?? "",
    nationalization: operation.date_nacionalizacao?.slice(0, 10) ?? "",
  };
}

export function buildOperationSchedules(
  operations: ImportOperation[],
  settings: PlanningCashSettings,
): ContainerPaymentSchedule[] {
  const excluded = new Set(settings.excluded_schedule_ids);
  const schedules: ContainerPaymentSchedule[] = [];

  for (const operation of operations) {
    if (["completed", "archived"].includes(operation.status.toLowerCase())) continue;
    const dates = operationDates(operation);
    const containers = operation.containers ?? [];
    const containerItemIds = new Set(
      containers.flatMap((container) => (container.items ?? []).map((item) => item.id)),
    );

    for (const container of containers) {
      const id = `operation:${operation.id}:container:${container.id}`;
      const amounts = calculateItemScheduleAmounts(container.items ?? [], operation);
      schedules.push({
        id,
        source: "operation",
        operation_id: operation.id,
        operation_name: operation.name,
        container_name: container.name,
        status: operation.status,
        units: amounts.units,
        first_payment: amounts.firstPayment,
        mold: amounts.mold,
        nationalization: amounts.nationalization,
        total: amounts.total,
        dates,
        included: !excluded.has(id),
        estimated_dates: false,
        has_costs: amounts.hasCosts,
      });
    }

    const directItems = (operation.items ?? []).filter((item) => !containerItemIds.has(item.id));
    if (directItems.length > 0 || containers.length === 0) {
      const id = `operation:${operation.id}:direct`;
      const amounts = calculateItemScheduleAmounts(directItems, operation);
      schedules.push({
        id,
        source: "operation",
        operation_id: operation.id,
        operation_name: operation.name,
        container_name: containers.length === 0 ? "Operação sem contêiner" : "Itens da operação",
        status: operation.status,
        units: amounts.units,
        first_payment: amounts.firstPayment,
        mold: amounts.mold,
        nationalization: amounts.nationalization,
        total: amounts.total,
        dates,
        included: !excluded.has(id),
        estimated_dates: false,
        has_costs: amounts.hasCosts,
      });
    }
  }

  return schedules;
}

export function buildPlannedSchedules(
  financials: SOPFinancialsResponse | null,
  settings: PlanningCashSettings,
): ContainerPaymentSchedule[] {
  if (!financials) return [];
  const excluded = new Set(settings.excluded_schedule_ids);

  return financials.monthly
    .filter((month) => month.planned_purchase_qty > 0 || month.total_import_cash > 0)
    .map((month) => {
      const id = `plan:${month.year}-${String(month.month).padStart(2, "0")}`;
      const arrivalDate = new Date(month.year, month.month - 1, 1);
      const defaultDates: PaymentDateSet = {
        first_payment: toIsoDate(addDays(arrivalDate, -settings.first_payment_lead_days)),
        mold: toIsoDate(addDays(arrivalDate, -settings.mold_lead_days)),
        nationalization: toIsoDate(addDays(arrivalDate, -settings.nationalization_lead_days)),
      };
      const dates = settings.plan_date_overrides[id] ?? defaultDates;

      return {
        id,
        source: "sop" as const,
        operation_name: `Plano S&OP ${String(month.month).padStart(2, "0")}/${month.year}`,
        container_name: `${month.planned_purchase_qty.toLocaleString("pt-BR")} unidades planejadas`,
        status: "planejado",
        units: month.planned_purchase_qty,
        first_payment: month.first_payment,
        mold: month.mold,
        nationalization: month.nationalization,
        total: month.total_import_cash,
        dates,
        included: !excluded.has(id),
        estimated_dates: !settings.plan_date_overrides[id],
        has_costs: month.total_import_cash > 0,
      };
    });
}

function weekKeyForDate(value: string): string {
  return toIsoDate(startOfMonday(parseLocalDate(value)));
}

function createWeeklyBuckets(start: Date, end: Date): WeeklyCashProjection[] {
  const weeks: WeeklyCashProjection[] = [];
  const formatter = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short" });
  let cursor = startOfMonday(start);
  const last = endOfSunday(end);

  while (cursor <= last) {
    const weekStart = toIsoDate(cursor);
    weeks.push({
      week_start: weekStart,
      label: formatter.format(cursor).replace(" de ", " "),
      operating_inflow: 0,
      operating_outflow: 0,
      contributions: 0,
      loans: 0,
      first_payment: 0,
      mold: 0,
      nationalization: 0,
      import_payments: 0,
      net_movement: 0,
      ending_balance: 0,
      events: [],
    });
    cursor = addDays(cursor, 7);
  }

  return weeks;
}

export function buildWeeklyCashProjection(
  sheet: SOPSheet | null,
  financials: SOPFinancialsResponse | null,
  schedules: ContainerPaymentSchedule[],
  settings: PlanningCashSettings,
): { weeks: WeeklyCashProjection[]; summary: CashProjectionSummary } {
  const today = new Date();
  const baseStart = sheet
    ? new Date(sheet.start_year, sheet.start_month - 1, 1)
    : new Date(today.getFullYear(), 0, 1);
  const baseEnd = sheet
    ? new Date(sheet.end_year, sheet.end_month, 0)
    : new Date(today.getFullYear(), 11, 31);
  const scheduledDates = schedules
    .filter((schedule) => schedule.included)
    .flatMap((schedule) => Object.values(schedule.dates))
    .filter(Boolean)
    .map(parseLocalDate);
  const movementDates = settings.movements.filter((movement) => movement.date).map((movement) => parseLocalDate(movement.date));
  const allDates = [baseStart, baseEnd, ...scheduledDates, ...movementDates];
  const start = new Date(Math.min(...allDates.map((date) => date.getTime())));
  const end = new Date(Math.max(...allDates.map((date) => date.getTime())));
  const weeks = createWeeklyBuckets(start, end);
  const weekMap = new Map(weeks.map((week) => [week.week_start, week]));

  for (const month of financials?.monthly ?? []) {
    const monthWeeks = weeks.filter((week) => {
      const date = parseLocalDate(week.week_start);
      return date.getFullYear() === month.year && date.getMonth() + 1 === month.month;
    });
    if (monthWeeks.length === 0) continue;

    const inflow = month.gross_revenue - month.commission_cost - month.freight_cost;
    const outflow = month.tax_cost + month.ads_cost + month.logistics_cost + month.fixed_cost;
    for (const week of monthWeeks) {
      week.operating_inflow += inflow / monthWeeks.length;
      week.operating_outflow += outflow / monthWeeks.length;
    }
  }

  for (const movement of settings.movements) {
    if (!movement.date) continue;
    const week = weekMap.get(weekKeyForDate(movement.date));
    if (!week) continue;
    if (movement.type === "contribution") week.contributions += toNumber(movement.amount);
    else week.loans += toNumber(movement.amount);
    if (movement.description) week.events.push(movement.description);
  }

  let unscheduledAmount = 0;
  let unscheduledCount = 0;
  for (const schedule of schedules) {
    if (!schedule.included) continue;
    const events: Array<[
      keyof PaymentDateSet,
      number,
      "first_payment" | "mold" | "nationalization",
      string,
    ]> = [
      ["first_payment", schedule.first_payment, "first_payment", "1º pagamento"],
      ["mold", schedule.mold, "mold", "Mold / 2º pagamento"],
      ["nationalization", schedule.nationalization, "nationalization", "Nacionalização"],
    ];

    for (const [dateKey, amount, bucketKey, label] of events) {
      if (Math.abs(amount) < 0.01) continue;
      const date = schedule.dates[dateKey];
      if (!date) {
        unscheduledAmount += amount;
        unscheduledCount += 1;
        continue;
      }
      const week = weekMap.get(weekKeyForDate(date));
      if (!week) continue;
      week[bucketKey] = toNumber(week[bucketKey]) + amount;
      week.events.push(`${label}: ${schedule.operation_name}`);
    }
  }

  let balance = settings.opening_balance;
  let minimumBalance = balance;
  let minimumWeek = weeks[0]?.week_start ?? "";
  let totalImportPayments = 0;
  for (const week of weeks) {
    week.import_payments = week.first_payment + week.mold + week.nationalization;
    week.net_movement =
      week.operating_inflow +
      week.contributions +
      week.loans -
      week.operating_outflow -
      week.import_payments;
    balance += week.net_movement;
    week.ending_balance = balance;
    totalImportPayments += week.import_payments;
    if (balance < minimumBalance) {
      minimumBalance = balance;
      minimumWeek = week.week_start;
    }
  }

  return {
    weeks,
    summary: {
      opening_balance: settings.opening_balance,
      ending_balance: balance,
      minimum_balance: minimumBalance,
      minimum_week: minimumWeek,
      required_capital: Math.max(0, -minimumBalance),
      total_import_payments: totalImportPayments,
      unscheduled_amount: unscheduledAmount,
      unscheduled_count: unscheduledCount,
    },
  };
}
