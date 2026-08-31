import React from "react";
import { CashFlowSandboxHost } from "@/components/modules/sales/sop/sandbox-cashflow/CashFlowSandboxHost";

export const metadata = {
  title: "Sandbox de Fluxo de Caixa & Contêineres | Pareto S&OP",
  description: "Laboratório de prototipagem para os 3 modelos visuais de fluxo de caixa semanal, 22 contêineres e DRE.",
};

export default function CashFlowSandboxPage() {
  return (
    <div className="container mx-auto p-4 md:p-6 max-w-[1700px]">
      <CashFlowSandboxHost />
    </div>
  );
}
