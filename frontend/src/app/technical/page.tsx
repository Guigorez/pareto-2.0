import type { Metadata } from "next";

import { TechnicalConsole } from "@/components/modules/technical/TechnicalConsole";

export const metadata: Metadata = {
  title: "Central Técnica | Pareto 2.0",
  description: "Saúde, disponibilidade e desempenho técnico do Pareto.",
};

export default function TechnicalPage() {
  return <TechnicalConsole />;
}
