"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "@/services/api";
import { getOperations, updateOperation } from "@/api/purchase";
import type { SOPMatrixResponse, SOPMonthData, SOPSheet } from "@/components/modules/sales/sop/types";
import { DEFAULT_CASH_SETTINGS } from "./planningCalculations";
import type {
  PaymentDateSet,
  PlanningCashSettings,
  PlanningTargetUpdate,
} from "./types";

const CASH_CONFIG_KEY = "sop_planning_v2_cash_settings";

interface AppConfigResponse {
  key: string;
  value: string;
  description?: string | null;
}

function parseCashSettings(config: AppConfigResponse | null): PlanningCashSettings {
  if (!config?.value) return DEFAULT_CASH_SETTINGS;
  try {
    const parsed = JSON.parse(config.value) as Partial<PlanningCashSettings>;
    return {
      ...DEFAULT_CASH_SETTINGS,
      ...parsed,
      movements: Array.isArray(parsed.movements) ? parsed.movements : [],
      excluded_schedule_ids: Array.isArray(parsed.excluded_schedule_ids)
        ? parsed.excluded_schedule_ids
        : [],
      plan_date_overrides: parsed.plan_date_overrides ?? {},
    };
  } catch {
    return DEFAULT_CASH_SETTINGS;
  }
}

function getMatrixUrl(sheet: SOPSheet): string {
  const params = new URLSearchParams({
    sheet_id: String(sheet.id),
    start_year: String(sheet.start_year),
    start_month: String(sheet.start_month),
    end_year: String(sheet.end_year),
    end_month: String(sheet.end_month),
  });
  return `/sales/sop/matrix?${params.toString()}`;
}

export function usePlanningWorkspace() {
  const queryClient = useQueryClient();
  const [activeSheetId, setActiveSheetId] = useState<number | null>(null);
  const [pendingUpdates, setPendingUpdates] = useState<Map<string, PlanningTargetUpdate>>(
    () => new Map(),
  );

  const sheetsQuery = useQuery({
    queryKey: ["planning-v2", "sheets"],
    queryFn: async () => {
      const { data } = await api.get<SOPSheet[]>("/sales/sop/sheets");
      return data;
    },
  });

  const operationsQuery = useQuery({
    queryKey: ["planning-v2", "operations"],
    queryFn: () => getOperations(),
  });

  const cashSettingsQuery = useQuery({
    queryKey: ["planning-v2", "cash-settings"],
    queryFn: async () => {
      const { data } = await api.get<AppConfigResponse | null>(`/config/${CASH_CONFIG_KEY}`);
      return parseCashSettings(data);
    },
  });

  const effectiveActiveSheetId = activeSheetId ?? sheetsQuery.data?.[0]?.id ?? null;

  const activeSheet = useMemo(
    () => sheetsQuery.data?.find((sheet) => sheet.id === effectiveActiveSheetId) ?? null,
    [effectiveActiveSheetId, sheetsQuery.data],
  );

  const matrixQuery = useQuery({
    queryKey: ["planning-v2", "matrix", activeSheet?.id, activeSheet?.start_year, activeSheet?.start_month, activeSheet?.end_year, activeSheet?.end_month],
    enabled: activeSheet !== null,
    queryFn: async () => {
      const { data } = await api.get<SOPMatrixResponse>(getMatrixUrl(activeSheet!));
      return data;
    },
  });

  const changeActiveSheet = (sheetId: number) => {
    setActiveSheetId(sheetId);
    setPendingUpdates(new Map());
  };

  const updateMonth = (
    materialId: number,
    year: number,
    month: number,
    updates: Partial<Pick<SOPMonthData, "target_qty" | "target_price" | "planned_purchase_qty">>,
  ) => {
    if (!activeSheet) return;
    const queryKey = ["planning-v2", "matrix", activeSheet.id, activeSheet.start_year, activeSheet.start_month, activeSheet.end_year, activeSheet.end_month];
    queryClient.setQueryData<SOPMatrixResponse>(queryKey, (current) => {
      if (!current) return current;
      const today = new Date();
      const rows = current.rows.map((matrixRow) => {
        if (matrixRow.material_id !== materialId) return matrixRow;
        const months = matrixRow.months.map((item) => ({ ...item }));
        const changedIndex = months.findIndex((item) => item.year === year && item.month === month);
        if (changedIndex < 0) return matrixRow;
        months[changedIndex] = { ...months[changedIndex], ...updates };

        for (let index = changedIndex; index < months.length; index += 1) {
          const currentMonth = months[index];
          if (index === 0) {
            currentMonth.physical_stock = matrixRow.initial_stock + currentMonth.planned_purchase_qty;
          } else {
            const previous = months[index - 1];
            const previousIsPast =
              previous.year < today.getFullYear() ||
              (previous.year === today.getFullYear() && previous.month < today.getMonth() + 1);
            const previousSales = previousIsPast ? previous.consolidated_qty : previous.target_qty;
            currentMonth.physical_stock =
              previous.projected_stock - previousSales + currentMonth.planned_purchase_qty;
          }
          currentMonth.projected_stock = currentMonth.physical_stock;
          currentMonth.revenue = currentMonth.target_qty * currentMonth.target_price;
        }

        return { ...matrixRow, months };
      });
      return { ...current, rows };
    });

    const key = `${materialId}-${year}-${month}`;
    setPendingUpdates((current) => {
      const next = new Map(current);
      next.set(key, {
        ...(next.get(key) ?? { material_id: materialId, year, month }),
        ...updates,
      });
      return next;
    });
  };

  const saveTargetsMutation = useMutation({
    mutationFn: async () => {
      const updates = [...pendingUpdates.values()];
      if (updates.length === 0) return;
      await api.post("/sales/sop/targets", { updates });
    },
    onSuccess: async () => {
      setPendingUpdates(new Map());
      await queryClient.invalidateQueries({ queryKey: ["planning-v2", "matrix", activeSheet?.id] });
    },
  });

  const saveCashSettingsMutation = useMutation({
    mutationFn: async (settings: PlanningCashSettings) => {
      await api.post("/config/", {
        key: CASH_CONFIG_KEY,
        value: JSON.stringify(settings),
        description: "Premissas do caixa semanal e cronograma do Planejamento 360",
      });
      return settings;
    },
    onSuccess: (settings) => {
      queryClient.setQueryData(["planning-v2", "cash-settings"], settings);
    },
  });

  const updateOperationDatesMutation = useMutation({
    mutationFn: async ({ operationId, dates }: { operationId: number; dates: PaymentDateSet }) =>
      updateOperation(operationId, {
        date_primeiro_pagamento: dates.first_payment
          ? new Date(`${dates.first_payment}T12:00:00`).toISOString()
          : null,
        date_segundo_pagamento: dates.mold
          ? new Date(`${dates.mold}T12:00:00`).toISOString()
          : null,
        date_nacionalizacao: dates.nationalization
          ? new Date(`${dates.nationalization}T12:00:00`).toISOString()
          : null,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["planning-v2", "operations"] });
    },
  });

  return {
    sheets: sheetsQuery.data ?? [],
    activeSheet,
    activeSheetId: effectiveActiveSheetId,
    setActiveSheetId: changeActiveSheet,
    matrix: matrixQuery.data ?? null,
    financials: matrixQuery.data?.financials ?? null,
    operations: operationsQuery.data ?? [],
    cashSettings: cashSettingsQuery.data ?? DEFAULT_CASH_SETTINGS,
    pendingUpdates,
    updateMonth,
    saveTargets: () => saveTargetsMutation.mutateAsync(),
    saveCashSettings: (settings: PlanningCashSettings) => saveCashSettingsMutation.mutateAsync(settings),
    updateOperationDates: (operationId: number, dates: PaymentDateSet) =>
      updateOperationDatesMutation.mutateAsync({ operationId, dates }),
    isLoading:
      sheetsQuery.isLoading ||
      operationsQuery.isLoading ||
      cashSettingsQuery.isLoading ||
      (activeSheet !== null && matrixQuery.isLoading),
    isSavingTargets: saveTargetsMutation.isPending,
    isSavingCash: saveCashSettingsMutation.isPending,
    isUpdatingOperation: updateOperationDatesMutation.isPending,
    error: sheetsQuery.error ?? operationsQuery.error ?? cashSettingsQuery.error ?? matrixQuery.error,
  };
}
