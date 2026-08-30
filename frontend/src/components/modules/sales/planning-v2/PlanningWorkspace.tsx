"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  Boxes,
  Calculator,
  CalendarRange,
  ChevronRight,
  CircleDollarSign,
  Loader2,
  WalletCards,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { buildOperationSchedules, buildPlannedSchedules, buildWeeklyCashProjection } from "./planningCalculations";
import type { PlanningSection } from "./types";
import { usePlanningWorkspace } from "./usePlanningWorkspace";
import { CashContainerView } from "./CashContainerView";
import { SalesInventoryView } from "./SalesInventoryView";
import { PlanningCostsView } from "./PlanningCostsView";
import { PlanningResultsView } from "./PlanningResultsView";

const SECTIONS: Array<{
  id: PlanningSection;
  label: string;
  description: string;
  icon: typeof WalletCards;
}> = [
  {
    id: "cash",
    label: "Caixa & Contêineres",
    description: "Pagamentos e dinheiro restante",
    icon: WalletCards,
  },
  {
    id: "operation",
    label: "Vendas, Compras & Estoque",
    description: "Metas e cobertura por produto",
    icon: Boxes,
  },
  {
    id: "costs",
    label: "Custos",
    description: "Fixos, variáveis, CMV e importação",
    icon: Calculator,
  },
  {
    id: "results",
    label: "Resultado",
    description: "DRE e margem do plano",
    icon: BarChart3,
  },
];

export default function PlanningWorkspace() {
  const [section, setSection] = useState<PlanningSection>("cash");
  const workspace = usePlanningWorkspace();

  const schedules = useMemo(
    () => [
      ...buildPlannedSchedules(workspace.financials, workspace.cashSettings),
      ...buildOperationSchedules(workspace.operations, workspace.cashSettings),
    ],
    [workspace.cashSettings, workspace.financials, workspace.operations],
  );

  const cashProjection = useMemo(
    () =>
      buildWeeklyCashProjection(
        workspace.activeSheet,
        workspace.financials,
        schedules,
        workspace.cashSettings,
      ),
    [schedules, workspace.activeSheet, workspace.cashSettings, workspace.financials],
  );

  return (
    <div className="min-h-screen bg-zinc-50/70 pb-12 text-foreground">
      <header className="border-b border-border bg-white">
        <div className="px-4 py-5 lg:px-6">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="min-w-0">
              <div className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
                <CircleDollarSign className="h-4 w-4" />
                Planejamento financeiro e operacional
              </div>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-zinc-950">
                Planejamento 360
              </h1>
              <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
                Caixa semanal, pagamentos de importação, metas, compras, estoque, custos e resultado em um único fluxo auditável.
              </p>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <label className="flex h-10 items-center gap-2 rounded-lg border border-border bg-white px-3 text-xs font-medium shadow-2xs">
                <CalendarRange className="h-4 w-4 text-muted-foreground" />
                <span className="text-muted-foreground">Ciclo</span>
                <select
                  aria-label="Selecionar ciclo de planejamento"
                  className="min-w-40 bg-transparent font-semibold text-foreground outline-none"
                  value={workspace.activeSheetId ?? ""}
                  onChange={(event) => workspace.setActiveSheetId(Number(event.target.value))}
                >
                  {workspace.sheets.map((sheet) => (
                    <option key={sheet.id} value={sheet.id}>
                      {sheet.name}
                    </option>
                  ))}
                </select>
              </label>
              <Link
                href="/vendas/planejamento"
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-border bg-white px-3 text-xs font-semibold text-foreground shadow-2xs transition-colors hover:bg-muted/50"
              >
                Abrir S&OP atual
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>

        <nav className="overflow-x-auto px-4 lg:px-6" aria-label="Seções do planejamento">
          <div className="flex min-w-max gap-1">
            {SECTIONS.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={cn(
                    "group relative flex min-w-52 items-center gap-3 rounded-t-lg px-4 py-3 text-left transition-colors",
                    active ? "bg-zinc-950 text-white" : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                  )}
                >
                  <Icon className={cn("h-4 w-4 shrink-0", active ? "text-emerald-400" : "text-muted-foreground")} />
                  <span>
                    <span className="block text-xs font-semibold">{item.label}</span>
                    <span className={cn("mt-0.5 block text-[10px]", active ? "text-zinc-400" : "text-muted-foreground")}>
                      {item.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      <main className="px-4 py-6 lg:px-6">
        {workspace.isLoading ? (
          <div className="flex min-h-80 items-center justify-center rounded-xl border border-dashed border-border bg-white">
            <div className="text-center">
              <Loader2 className="mx-auto h-7 w-7 animate-spin text-emerald-600" />
              <p className="mt-3 text-sm font-medium text-muted-foreground">Montando o planejamento ponta a ponta...</p>
            </div>
          </div>
        ) : workspace.error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
            Não foi possível carregar os dados do planejamento. Verifique a conexão com o backend e tente novamente.
          </div>
        ) : !workspace.activeSheet || !workspace.matrix ? (
          <div className="rounded-xl border border-dashed border-border bg-white p-10 text-center">
            <CalendarRange className="mx-auto h-8 w-8 text-muted-foreground" />
            <h2 className="mt-3 text-base font-semibold">Nenhum ciclo de planejamento disponível</h2>
            <p className="mt-1 text-sm text-muted-foreground">Crie o primeiro ciclo na página S&OP atual para iniciar a migração.</p>
          </div>
        ) : (
          <>
            {section === "cash" ? (
              <CashContainerView
                key={`${workspace.activeSheet.id}:${JSON.stringify(workspace.cashSettings)}`}
                projection={cashProjection}
                schedules={schedules}
                settings={workspace.cashSettings}
                onSaveSettings={workspace.saveCashSettings}
                onUpdateOperationDates={workspace.updateOperationDates}
                isSaving={workspace.isSavingCash || workspace.isUpdatingOperation}
              />
            ) : null}
            {section === "operation" ? (
              <SalesInventoryView
                sheet={workspace.activeSheet}
                matrix={workspace.matrix}
                pendingCount={workspace.pendingUpdates.size}
                isSaving={workspace.isSavingTargets}
                onUpdateMonth={workspace.updateMonth}
                onSave={workspace.saveTargets}
              />
            ) : null}
            {section === "costs" ? (
              <PlanningCostsView
                financials={workspace.financials}
                hasPendingChanges={workspace.pendingUpdates.size > 0}
              />
            ) : null}
            {section === "results" ? (
              <PlanningResultsView
                financials={workspace.financials}
                hasPendingChanges={workspace.pendingUpdates.size > 0}
              />
            ) : null}
          </>
        )}
      </main>
    </div>
  );
}
