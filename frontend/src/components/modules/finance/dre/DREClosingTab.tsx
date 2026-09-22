"use client";

import React, { useState } from "react";
import { useDREPeriods } from "@/hooks/use-dre";
import { formatCurrency } from "@/lib/utils";
import { TagBadge } from "@/components/ui/tag-badge";
import { Button } from "@/components/ui/button";
import { DREClosingGovernanceModal } from "./DREClosingGovernanceModal";
import { DREClosingStatus } from "@/types/dre";
import {
  ShieldCheck,
  Clock,
  AlertCircle,
  CheckCircle2,
  Calendar,
  ExternalLink,
} from "lucide-react";

interface DREClosingTabProps {
  year: number;
}

export function DREClosingTab({ year }: DREClosingTabProps) {
  const { data: periods, isLoading } = useDREPeriods(year);
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const handleOpenMonth = (m: number) => {
    setSelectedMonth(m);
    setModalOpen(true);
  };

  const getStatusBadge = (status: DREClosingStatus) => {
    switch (status) {
      case "approved":
        return (
          <TagBadge color="#10b981" className="gap-1 font-medium">
            <CheckCircle2 className="w-3 h-3" /> Aprovado
          </TagBadge>
        );
      case "presented":
        return (
          <TagBadge color="#6366f1" className="gap-1 font-medium">
            <ShieldCheck className="w-3 h-3" /> Apresentado
          </TagBadge>
        );
      case "in_review":
        return (
          <TagBadge color="#f59e0b" className="gap-1 font-medium">
            <Clock className="w-3 h-3" /> Em Revisão
          </TagBadge>
        );
      case "changes_requested":
        return (
          <TagBadge color="#ef4444" className="gap-1 font-medium">
            <AlertCircle className="w-3 h-3" /> Ajustes Solicitados
          </TagBadge>
        );
      case "draft":
      default:
        return (
          <TagBadge color="#71717a" className="gap-1 font-medium">
            <Clock className="w-3 h-3" /> Rascunho
          </TagBadge>
        );
    }
  };

  const monthNames = [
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

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-border bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Calendar className="w-4 h-4 text-emerald-500" />
              Ciclo Anual de Fechamento & Governança ({year})
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Acompanhe a prontidão contábil, homologações de fechamento mensal e congelamento de snapshots oficiais.
            </p>
          </div>
        </div>

        {isLoading ? (
          <div className="py-12 text-center text-xs text-muted-foreground">
            Carregando status dos períodos do ano {year}...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-2.5 px-3 font-medium">Mês</th>
                  <th className="py-2.5 px-3 font-medium">Status Oficial</th>
                  <th className="py-2.5 px-3 font-medium text-right font-mono">Receita Líquida</th>
                  <th className="py-2.5 px-3 font-medium text-right font-mono">Lucro Líquido</th>
                  <th className="py-2.5 px-3 font-medium text-right font-mono">Margem</th>
                  <th className="py-2.5 px-3 font-medium">Responsável / Supervisor</th>
                  <th className="py-2.5 px-3 font-medium text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {(periods && periods.length > 0
                  ? periods
                  : monthNames.map((name, idx) => ({
                      year,
                      month: idx + 1,
                      month_name: name,
                      status: "draft" as DREClosingStatus,
                      net_revenue: null,
                      net_income: null,
                      profit_margin: null,
                      closing: null,
                    }))
                ).map((period) => (
                  <tr
                    key={period.month}
                    className="hover:bg-muted/40 transition-colors"
                  >
                    <td className="py-2.5 px-3 font-medium text-foreground">
                      {period.month_name || monthNames[period.month - 1]} / {year}
                    </td>
                    <td className="py-2.5 px-3">{getStatusBadge(period.status)}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-medium">
                      {period.net_revenue != null
                        ? formatCurrency(period.net_revenue)
                        : "—"}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-medium text-emerald-600 dark:text-emerald-400">
                      {period.net_income != null
                        ? formatCurrency(period.net_income)
                        : "—"}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-muted-foreground">
                      {period.profit_margin != null
                        ? `${period.profit_margin.toFixed(1)}%`
                        : "—"}
                    </td>
                    <td className="py-2.5 px-3 text-muted-foreground text-[11px]">
                      {period.closing?.reviewed_by_name ||
                        period.closing?.submitted_by_name ||
                        "Aguardando submissão"}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleOpenMonth(period.month)}
                        className="h-7 text-xs gap-1 border-border"
                      >
                        <span>Gerenciar</span>
                        <ExternalLink className="w-3 h-3 text-muted-foreground" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal de Governança para o mês selecionado */}
      {selectedMonth && (
        <DREClosingGovernanceModal
          open={modalOpen}
          onOpenChange={setModalOpen}
          year={year}
          month={selectedMonth}
        />
      )}
    </div>
  );
}
