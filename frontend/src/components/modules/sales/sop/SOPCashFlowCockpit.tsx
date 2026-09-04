"use client";

import React, { useState, useMemo } from "react";
import { 
  SANDBOX_WEEKS, 
  SANDBOX_CONTAINERS, 
  SandboxWeek, 
  SandboxContainer 
} from "@/data/cashflow-sandbox-data";
import { CashFlowNotionTable } from "./CashFlowNotionTable";

export function SOPCashFlowCockpit() {
  const [containers, setContainers] = useState<SandboxContainer[]>(SANDBOX_CONTAINERS);
  const [specialInflowsMap, setSpecialInflowsMap] = useState<Record<string, number>>({});

  // Recálculo dinâmico em cascata de todas as 24 semanas quando contêineres ou aportes são movidos/simulados
  const dynamicWeeks = useMemo(() => {
    type DynamicWeek = SandboxWeek & {
      containerOutflows: number;
      isRealized: boolean;
      isLowBuffer: boolean;
    };

    return SANDBOX_WEEKS.reduce<DynamicWeek[]>((weeks, baseWeek, idx) => {
      // Total de saídas de contêineres nesta semana específica
      const containerOutflows = containers.flatMap((c) => c.payments)
        .filter((p) => p.weekId === baseWeek.id)
        .reduce((sum, p) => sum + p.amountBrl, 0);

      const specialInflow = specialInflowsMap[baseWeek.id] !== undefined
        ? specialInflowsMap[baseWeek.id]
        : baseWeek.specialInflows;

      const previousWeek = weeks[idx - 1];
      const initial = idx === 0 ? baseWeek.initialBalance : previousWeek.finalBalance;
      const operationalCash = baseWeek.marketplaceWithdrawals - baseWeek.operatingExpenses;
      const final = initial + operationalCash + specialInflow - containerOutflows;

      // Status: Junho é Realizado, Julho em diante é Previsão
      const isRealized = baseWeek.monthKey === "2026-06";

      return [...weeks, {
        ...baseWeek,
        specialInflows: specialInflow,
        initialBalance: initial,
        operationalCashGeneration: operationalCash,
        containerOutflows,
        finalBalance: final,
        isRealized,
        isAlertRupture: final < 0,
        isLowBuffer: final >= 0 && final < 150000,
      }];
    }, []);
  }, [containers, specialInflowsMap]);

  // Ação What-If: Mover pagamento de um contêiner para a semana anterior ou seguinte
  const handleMovePayment = (
    containerId: number, 
    paymentType: string, 
    currentWeekId: string, 
    direction: "prev" | "next"
  ) => {
    const weekIndex = SANDBOX_WEEKS.findIndex((w) => w.id === currentWeekId);
    if (weekIndex === -1) return;

    const targetWeekIndex = direction === "next" ? weekIndex + 1 : weekIndex - 1;
    if (targetWeekIndex < 0 || targetWeekIndex >= SANDBOX_WEEKS.length) return;

    const targetWeekId = SANDBOX_WEEKS[targetWeekIndex].id;

    setContainers((prevContainers) => 
      prevContainers.map((c) => {
        if (c.id !== containerId) return c;
        return {
          ...c,
          payments: c.payments.map((p) => {
            if (p.type === paymentType && p.weekId === currentWeekId) {
              return { ...p, weekId: targetWeekId, status: "simulated" };
            }
            return p;
          }),
        };
      })
    );
  };

  // Resetar simulação para o cronograma oficial
  const handleResetSchedule = () => {
    setContainers(SANDBOX_CONTAINERS);
    setSpecialInflowsMap({});
  };

  const handleUpdateSpecialInflow = (weekId: string, amount: number) => {
    setSpecialInflowsMap((prev) => ({
      ...prev,
      [weekId]: amount,
    }));
  };

  return (
    <div className="w-full">
      <CashFlowNotionTable
        containers={containers}
        dynamicWeeks={dynamicWeeks}
        onMovePayment={handleMovePayment}
        onResetSchedule={handleResetSchedule}
        onUpdateSpecialInflow={handleUpdateSpecialInflow}
      />
    </div>
  );
}
