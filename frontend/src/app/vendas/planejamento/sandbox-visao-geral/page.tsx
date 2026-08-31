import React from "react";
import { VisaoGeralSandboxHost } from "@/components/modules/sales/sop/sandbox-visao-geral/VisaoGeralSandboxHost";

export const metadata = {
  title: "Sandbox Visão Geral & DRE | Pareto",
  description: "Laboratório de design para a aba Visão Geral e DRE Mês a Mês do S&OP",
};

export default function SandboxVisaoGeralPage() {
  return (
    <div className="container mx-auto p-4 md:p-6 max-w-[1600px]">
      <VisaoGeralSandboxHost />
    </div>
  );
}
