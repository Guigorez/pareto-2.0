"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  Check,
  CircleDollarSign,
  Landmark,
  Plus,
  Save,
  Ship,
  Trash2,
  TrendingDown,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatCompactCurrency, formatCurrency, formatNumber, formatShortDate } from "./formatters";
import type {
  ContainerPaymentSchedule,
  PaymentDateSet,
  PlanningCashSettings,
} from "./types";
import type { CashProjectionSummary, WeeklyCashProjection } from "./types";

interface CashContainerViewProps {
  projection: { weeks: WeeklyCashProjection[]; summary: CashProjectionSummary };
  schedules: ContainerPaymentSchedule[];
  settings: PlanningCashSettings;
  onSaveSettings: (settings: PlanningCashSettings) => Promise<unknown>;
  onUpdateOperationDates: (operationId: number, dates: PaymentDateSet) => Promise<unknown>;
  isSaving: boolean;
}

export function CashContainerView({
  projection,
  schedules,
  settings,
  onSaveSettings,
  onUpdateOperationDates,
  isSaving,
}: Readonly<CashContainerViewProps>) {
  const [draft, setDraft] = useState(settings);

  const plannedSchedules = useMemo(
    () => schedules.filter((schedule) => schedule.source === "sop"),
    [schedules],
  );
  const operationSchedules = useMemo(
    () => schedules.filter((schedule) => schedule.source === "operation"),
    [schedules],
  );

  const toggleSchedule = (scheduleId: string, included: boolean) => {
    setDraft((current) => {
      const excluded = new Set(current.excluded_schedule_ids);
      if (included) excluded.delete(scheduleId);
      else excluded.add(scheduleId);
      return { ...current, excluded_schedule_ids: [...excluded] };
    });
  };

  const updatePlannedDates = (scheduleId: string, dates: PaymentDateSet) => {
    setDraft((current) => ({
      ...current,
      plan_date_overrides: {
        ...current.plan_date_overrides,
        [scheduleId]: dates,
      },
    }));
  };

  const addMovement = () => {
    setDraft((current) => ({
      ...current,
      movements: [
        ...current.movements,
        {
          id: crypto.randomUUID(),
          type: "contribution",
          description: "Novo aporte",
          date: "",
          amount: 0,
        },
      ],
    }));
  };

  const summaryCards = [
    {
      label: "Saldo final projetado",
      value: formatCurrency(projection.summary.ending_balance),
      detail: `Partindo de ${formatCurrency(projection.summary.opening_balance)}`,
      icon: Wallet,
      tone: projection.summary.ending_balance >= 0 ? "emerald" : "red",
    },
    {
      label: "Pior posição de caixa",
      value: formatCurrency(projection.summary.minimum_balance),
      detail: formatShortDate(projection.summary.minimum_week),
      icon: TrendingDown,
      tone: projection.summary.minimum_balance >= 0 ? "emerald" : "red",
    },
    {
      label: "Capital necessário",
      value: formatCurrency(projection.summary.required_capital),
      detail: projection.summary.required_capital > 0 ? "Para não deixar o caixa negativo" : "Plano financiado pelo próprio caixa",
      icon: Landmark,
      tone: projection.summary.required_capital > 0 ? "amber" : "emerald",
    },
    {
      label: "Pagamentos de importação",
      value: formatCurrency(projection.summary.total_import_payments),
      detail: `${schedules.filter((schedule) => schedule.included).length} linhas incluídas no caixa`,
      icon: Ship,
      tone: "blue",
    },
  ];

  return (
    <div className="space-y-6">
      {projection.summary.unscheduled_count > 0 ? (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="text-sm font-semibold">Existem pagamentos sem data</p>
            <p className="mt-0.5 text-xs text-amber-800">
              {projection.summary.unscheduled_count} pagamento(s), somando {formatCurrency(projection.summary.unscheduled_amount)}, ainda não entram no saldo semanal. Preencha as datas abaixo.
            </p>
          </div>
        </div>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Resumo do caixa">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="rounded-xl border border-border bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">{card.label}</span>
                <span className={cn(
                  "rounded-lg p-2",
                  card.tone === "emerald" && "bg-emerald-50 text-emerald-700",
                  card.tone === "red" && "bg-red-50 text-red-700",
                  card.tone === "amber" && "bg-amber-50 text-amber-700",
                  card.tone === "blue" && "bg-blue-50 text-blue-700",
                )}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-4 font-mono text-2xl font-semibold tracking-tight text-zinc-950">{card.value}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">{card.detail}</p>
            </div>
          );
        })}
      </section>

      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1.55fr)_minmax(340px,0.65fr)]">
        <section className="overflow-hidden rounded-xl border border-border bg-white shadow-2xs">
          <div className="border-b border-border px-4 py-3">
            <h2 className="text-sm font-semibold text-zinc-950">Dinheiro restante por semana</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Entradas líquidas de marketplace menos despesas operacionais e os três pagamentos de cada importação.
            </p>
          </div>
          <div className="h-64 px-2 py-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={projection.weeks} margin={{ top: 8, right: 18, left: 8, bottom: 0 }}>
                <defs>
                  <linearGradient id="planningCashFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#059669" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#059669" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4e4e7" />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#71717a" }} minTickGap={28} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={formatCompactCurrency} tick={{ fontSize: 10, fill: "#71717a" }} axisLine={false} tickLine={false} width={72} />
                <Tooltip
                  formatter={(value) => [formatCurrency(Number(value)), "Saldo"]}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.week_start ? `Semana de ${formatShortDate(payload[0].payload.week_start)}` : ""}
                />
                <ReferenceLine y={0} stroke="#dc2626" strokeDasharray="4 4" />
                <Area type="monotone" dataKey="ending_balance" name="Saldo" stroke="#059669" strokeWidth={2} fill="url(#planningCashFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <CashSettingsCard
          draft={draft}
          setDraft={setDraft}
          onAddMovement={addMovement}
          onSave={() => onSaveSettings(draft)}
          isSaving={isSaving}
        />
      </div>

      <WeeklyCashTable weeks={projection.weeks} />

      <section className="overflow-hidden rounded-xl border border-border bg-white shadow-2xs">
        <div className="flex flex-col gap-3 border-b border-border px-4 py-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-zinc-950">Cronograma de pagamentos dos contêineres</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              O plano S&OP usa datas projetadas; operações existentes usam as datas financeiras cadastradas em Importação.
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-violet-500" />Plano S&OP</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-blue-500" />Operação criada</span>
          </div>
        </div>

        <div className="divide-y divide-border">
          {plannedSchedules.length > 0 ? (
            <ScheduleGroup
              title="Compras planejadas no S&OP"
              schedules={plannedSchedules}
              draft={draft}
              onToggle={toggleSchedule}
              onPlanDatesChange={updatePlannedDates}
              onOperationDatesChange={onUpdateOperationDates}
              isSaving={isSaving}
            />
          ) : null}
          {operationSchedules.length > 0 ? (
            <ScheduleGroup
              title="Operações de importação existentes"
              schedules={operationSchedules}
              draft={draft}
              onToggle={toggleSchedule}
              onPlanDatesChange={updatePlannedDates}
              onOperationDatesChange={onUpdateOperationDates}
              isSaving={isSaving}
            />
          ) : null}
          {schedules.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground">Nenhuma compra ou operação encontrada neste ciclo.</div>
          ) : null}
        </div>
      </section>
    </div>
  );
}

interface CashSettingsCardProps {
  draft: PlanningCashSettings;
  setDraft: React.Dispatch<React.SetStateAction<PlanningCashSettings>>;
  onAddMovement: () => void;
  onSave: () => Promise<unknown>;
  isSaving: boolean;
}

function CashSettingsCard({ draft, setDraft, onAddMovement, onSave, isSaving }: Readonly<CashSettingsCardProps>) {
  return (
    <section className="rounded-xl border border-border bg-white p-4 shadow-2xs">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-zinc-950">Premissas do caixa</h2>
          <p className="mt-0.5 text-[11px] text-muted-foreground">Entradas que não vêm das vendas.</p>
        </div>
        <CircleDollarSign className="h-5 w-5 text-emerald-600" />
      </div>

      <label className="mt-4 block text-xs font-medium text-muted-foreground">
        Saldo inicial
        <Input
          className="mt-1.5 h-9 font-mono"
          type="number"
          value={draft.opening_balance}
          onChange={(event) => setDraft((current) => ({ ...current, opening_balance: Number(event.target.value) }))}
        />
      </label>

      <div className="mt-4">
        <div className="text-xs font-semibold text-zinc-900">Prazos padrão antes da chegada</div>
        <p className="mt-0.5 text-[10px] text-muted-foreground">Usados somente enquanto a compra ainda está no S&OP.</p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          <LeadDaysInput
            label="1º pgto."
            value={draft.first_payment_lead_days}
            onChange={(value) => setDraft((current) => ({ ...current, first_payment_lead_days: value }))}
          />
          <LeadDaysInput
            label="Mold"
            value={draft.mold_lead_days}
            onChange={(value) => setDraft((current) => ({ ...current, mold_lead_days: value }))}
          />
          <LeadDaysInput
            label="Nacional."
            value={draft.nationalization_lead_days}
            onChange={(value) => setDraft((current) => ({ ...current, nationalization_lead_days: value }))}
          />
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between">
        <span className="text-xs font-semibold text-zinc-900">Aportes e empréstimos</span>
        <button type="button" onClick={onAddMovement} className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800">
          <Plus className="h-3.5 w-3.5" /> Adicionar
        </button>
      </div>

      <div className="mt-2 max-h-48 space-y-2 overflow-y-auto pr-1">
        {draft.movements.map((movement, index) => (
          <div key={movement.id} className="rounded-lg border border-border bg-zinc-50 p-2.5">
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <select
                aria-label="Tipo de entrada de caixa"
                className="h-8 rounded-md border border-border bg-white px-2 text-xs font-medium"
                value={movement.type}
                onChange={(event) => setDraft((current) => ({
                  ...current,
                  movements: current.movements.map((item, itemIndex) => itemIndex === index ? { ...item, type: event.target.value as "contribution" | "loan" } : item),
                }))}
              >
                <option value="contribution">Aporte</option>
                <option value="loan">Empréstimo</option>
              </select>
              <button
                type="button"
                aria-label="Remover entrada"
                onClick={() => setDraft((current) => ({ ...current, movements: current.movements.filter((_, itemIndex) => itemIndex !== index) }))}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-red-50 hover:text-red-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            <Input
              className="mt-2 h-8 text-xs"
              value={movement.description}
              onChange={(event) => setDraft((current) => ({
                ...current,
                movements: current.movements.map((item, itemIndex) => itemIndex === index ? { ...item, description: event.target.value } : item),
              }))}
            />
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Input
                className="h-8 text-xs"
                type="date"
                value={movement.date}
                onChange={(event) => setDraft((current) => ({
                  ...current,
                  movements: current.movements.map((item, itemIndex) => itemIndex === index ? { ...item, date: event.target.value } : item),
                }))}
              />
              <Input
                className="h-8 text-xs font-mono"
                type="number"
                value={movement.amount}
                onChange={(event) => setDraft((current) => ({
                  ...current,
                  movements: current.movements.map((item, itemIndex) => itemIndex === index ? { ...item, amount: Number(event.target.value) } : item),
                }))}
              />
            </div>
          </div>
        ))}
        {draft.movements.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border py-4 text-center text-[11px] text-muted-foreground">Nenhum aporte ou empréstimo.</p>
        ) : null}
      </div>

      <Button type="button" onClick={() => void onSave()} disabled={isSaving} className="mt-4 h-9 w-full bg-zinc-950 text-xs text-white hover:bg-zinc-800">
        {isSaving ? <CalendarClock className="mr-2 h-3.5 w-3.5 animate-pulse" /> : <Save className="mr-2 h-3.5 w-3.5" />}
        Salvar premissas de caixa
      </Button>
    </section>
  );
}

function LeadDaysInput({ label, value, onChange }: Readonly<{ label: string; value: number; onChange: (value: number) => void }>) {
  return (
    <label className="text-[10px] font-medium text-muted-foreground">
      {label}
      <div className="relative mt-1">
        <Input
          type="number"
          min="0"
          value={value}
          onChange={(event) => onChange(Math.max(0, Number(event.target.value)))}
          className="h-8 pr-7 text-right font-mono text-xs"
        />
        <span className="pointer-events-none absolute right-2 top-2 text-[9px] text-muted-foreground">dias</span>
      </div>
    </label>
  );
}

function WeeklyCashTable({ weeks }: Readonly<{ weeks: WeeklyCashProjection[] }>) {
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-white shadow-2xs">
      <div className="border-b border-border px-4 py-3">
        <h2 className="text-sm font-semibold text-zinc-950">Fluxo semanal detalhado</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">A mesma lógica da primeira página da planilha, organizada como extrato de caixa.</p>
      </div>
      <div className="max-h-[520px] overflow-auto">
        <table className="w-full min-w-[1180px] border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-zinc-950 text-white">
            <tr>
              <th className="px-3 py-2.5 text-left font-semibold">Semana</th>
              <th className="px-3 py-2.5 text-right font-semibold">Entradas operacionais</th>
              <th className="px-3 py-2.5 text-right font-semibold">Aportes / empréstimos</th>
              <th className="px-3 py-2.5 text-right font-semibold">Despesas operacionais</th>
              <th className="px-3 py-2.5 text-right font-semibold">1º pagamento</th>
              <th className="px-3 py-2.5 text-right font-semibold">Mold</th>
              <th className="px-3 py-2.5 text-right font-semibold">Nacionalização</th>
              <th className="px-3 py-2.5 text-right font-semibold">Movimento</th>
              <th className="px-3 py-2.5 text-right font-semibold">Dinheiro restante</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {weeks.map((week) => (
              <tr key={week.week_start} className={cn("hover:bg-muted/30", week.ending_balance < 0 && "bg-red-50/70")}>
                <td className="px-3 py-2.5">
                  <div className="font-semibold text-zinc-900">{formatShortDate(week.week_start)}</div>
                  {week.events.length > 0 ? <div className="mt-0.5 max-w-64 truncate text-[10px] text-muted-foreground" title={week.events.join(" · ")}>{week.events.join(" · ")}</div> : null}
                </td>
                <MoneyCell value={week.operating_inflow} positive />
                <MoneyCell value={week.contributions + week.loans} positive />
                <MoneyCell value={week.operating_outflow} />
                <MoneyCell value={week.first_payment} />
                <MoneyCell value={week.mold} />
                <MoneyCell value={week.nationalization} />
                <MoneyCell value={week.net_movement} signed />
                <td className={cn("px-3 py-2.5 text-right font-mono font-bold tabular-nums", week.ending_balance < 0 ? "text-red-700" : "text-emerald-700")}>
                  {formatCurrency(week.ending_balance)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function MoneyCell({ value, positive = false, signed = false }: Readonly<{ value: number; positive?: boolean; signed?: boolean }>) {
  const display = Math.abs(value) < 0.01 ? "—" : `${signed && value > 0 ? "+" : ""}${formatCurrency(value)}`;
  return (
    <td className={cn(
      "px-3 py-2.5 text-right font-mono tabular-nums",
      positive && value > 0 && "text-emerald-700",
      signed && value < 0 && "text-red-700",
      signed && value > 0 && "text-emerald-700",
      !positive && !signed && value > 0 && "text-zinc-700",
      Math.abs(value) < 0.01 && "text-zinc-300",
    )}>
      {display}
    </td>
  );
}

interface ScheduleGroupProps {
  title: string;
  schedules: ContainerPaymentSchedule[];
  draft: PlanningCashSettings;
  onToggle: (scheduleId: string, included: boolean) => void;
  onPlanDatesChange: (scheduleId: string, dates: PaymentDateSet) => void;
  onOperationDatesChange: (operationId: number, dates: PaymentDateSet) => Promise<unknown>;
  isSaving: boolean;
}

function ScheduleGroup({
  title,
  schedules,
  draft,
  onToggle,
  onPlanDatesChange,
  onOperationDatesChange,
  isSaving,
}: Readonly<ScheduleGroupProps>) {
  return (
    <div>
      <div className="bg-zinc-50 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{title}</div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1260px] border-collapse text-xs">
          <thead className="border-y border-border bg-white text-muted-foreground">
            <tr>
              <th className="w-12 px-3 py-2 text-center">Caixa</th>
              <th className="px-3 py-2 text-left font-medium">Contêiner / operação</th>
              <th className="px-3 py-2 text-right font-medium">Unidades</th>
              <th className="px-3 py-2 text-right font-medium">1º pagamento</th>
              <th className="px-3 py-2 text-left font-medium">Data</th>
              <th className="px-3 py-2 text-right font-medium">Mold</th>
              <th className="px-3 py-2 text-left font-medium">Data</th>
              <th className="px-3 py-2 text-right font-medium">Nacionalização</th>
              <th className="px-3 py-2 text-left font-medium">Data</th>
              <th className="px-3 py-2 text-right font-medium">Total</th>
              <th className="w-24 px-3 py-2 text-center font-medium">Ação</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {schedules.map((schedule) => (
              <ScheduleRow
              key={`${schedule.id}:${schedule.dates.first_payment}:${schedule.dates.mold}:${schedule.dates.nationalization}`}
                schedule={schedule}
                included={!draft.excluded_schedule_ids.includes(schedule.id)}
                draftDates={draft.plan_date_overrides[schedule.id] ?? schedule.dates}
                onToggle={onToggle}
                onPlanDatesChange={onPlanDatesChange}
                onOperationDatesChange={onOperationDatesChange}
                isSaving={isSaving}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface ScheduleRowProps {
  schedule: ContainerPaymentSchedule;
  included: boolean;
  draftDates: PaymentDateSet;
  onToggle: (scheduleId: string, included: boolean) => void;
  onPlanDatesChange: (scheduleId: string, dates: PaymentDateSet) => void;
  onOperationDatesChange: (operationId: number, dates: PaymentDateSet) => Promise<unknown>;
  isSaving: boolean;
}

function ScheduleRow({
  schedule,
  included,
  draftDates,
  onToggle,
  onPlanDatesChange,
  onOperationDatesChange,
  isSaving,
}: Readonly<ScheduleRowProps>) {
  const [operationDates, setOperationDates] = useState(schedule.dates);
  const dates = schedule.source === "sop" ? draftDates : operationDates;
  const setDates = (next: PaymentDateSet) => {
    if (schedule.source === "sop") onPlanDatesChange(schedule.id, next);
    else setOperationDates(next);
  };

  return (
    <tr className={cn("transition-colors hover:bg-muted/20", !included && "opacity-45")}>
      <td className="px-3 py-2.5 text-center">
        <button
          type="button"
          aria-label={included ? "Remover do fluxo de caixa" : "Incluir no fluxo de caixa"}
          onClick={() => onToggle(schedule.id, !included)}
          className={cn("inline-flex h-5 w-5 items-center justify-center rounded border", included ? "border-emerald-600 bg-emerald-600 text-white" : "border-zinc-300 bg-white")}
        >
          {included ? <Check className="h-3.5 w-3.5" /> : null}
        </button>
      </td>
      <td className="px-3 py-2.5">
        <div className="flex items-center gap-2">
          <span className={cn("h-2 w-2 rounded-full", schedule.source === "sop" ? "bg-violet-500" : "bg-blue-500")} />
          <div>
            <div className="font-semibold text-zinc-900">{schedule.operation_name}</div>
            <div className="mt-0.5 flex items-center gap-2 text-[10px] text-muted-foreground">
              <span>{schedule.container_name}</span>
              {schedule.estimated_dates ? <span className="rounded bg-violet-50 px-1.5 py-0.5 text-violet-700">datas estimadas</span> : null}
              {!schedule.has_costs ? <span className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-700">custos incompletos</span> : null}
            </div>
          </div>
        </div>
      </td>
      <td className="px-3 py-2.5 text-right font-mono">{formatNumber(schedule.units)}</td>
      <td className="px-3 py-2.5 text-right font-mono text-blue-700">{formatCurrency(schedule.first_payment)}</td>
      <DateCell value={dates.first_payment} onChange={(value) => setDates({ ...dates, first_payment: value })} />
      <td className="px-3 py-2.5 text-right font-mono text-amber-700">{formatCurrency(schedule.mold)}</td>
      <DateCell value={dates.mold} onChange={(value) => setDates({ ...dates, mold: value })} />
      <td className="px-3 py-2.5 text-right font-mono text-emerald-700">{formatCurrency(schedule.nationalization)}</td>
      <DateCell value={dates.nationalization} onChange={(value) => setDates({ ...dates, nationalization: value })} />
      <td className="px-3 py-2.5 text-right font-mono font-bold text-zinc-950">{formatCurrency(schedule.total)}</td>
      <td className="px-3 py-2.5 text-center">
        {schedule.source === "operation" && schedule.operation_id ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isSaving}
            onClick={() => void onOperationDatesChange(schedule.operation_id!, operationDates)}
            className="h-7 px-2 text-[10px]"
          >
            <Save className="mr-1 h-3 w-3" />Datas
          </Button>
        ) : (
          <span className="text-[10px] text-muted-foreground">salva nas premissas</span>
        )}
      </td>
    </tr>
  );
}

function DateCell({ value, onChange }: Readonly<{ value: string; onChange: (value: string) => void }>) {
  return (
    <td className="px-2 py-2">
      <Input type="date" value={value} onChange={(event) => onChange(event.target.value)} className={cn("h-8 w-36 text-[11px]", !value && "border-amber-300 bg-amber-50")} />
    </td>
  );
}
