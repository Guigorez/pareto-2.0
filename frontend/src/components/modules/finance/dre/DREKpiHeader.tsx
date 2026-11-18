"use client";

import React from "react";
import { KpiCard } from "@/components/layout/page/KpiCard";
import { TagBadge } from "@/components/ui/tag-badge";
import { formatCurrency } from "@/lib/utils";
import { DREClosingStatus } from "@/types/dre";
import {
  DollarSign,
  TrendingUp,
  PieChart,
  Wallet,
  ShieldCheck,
  Clock,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";

interface DREKpiHeaderProps {
  grossRevenue: number;
  netRevenue: number;
  grossMargin: number;
  contributionMargin?: number;
  netProfit: number;
  operatingCash: number;
  totalWithdrawals: number;
  totalExpenses: number;
  currentClosingStatus?: DREClosingStatus;
  periodLabel: string;
  onOpenClosingModal?: () => void;
  isLoading?: boolean;
}

export function DREKpiHeader({
  grossRevenue,
  netRevenue,
  grossMargin,
  contributionMargin,
  netProfit,
  operatingCash,
  totalWithdrawals,
  totalExpenses,
  currentClosingStatus = "draft",
  periodLabel,
  onOpenClosingModal,
  isLoading = false,
}: DREKpiHeaderProps) {
  const effectiveContrib = contributionMargin ?? grossMargin;
  const contribPct = grossRevenue > 0 ? (effectiveContrib / grossRevenue) * 100 : 0;
  const netMarginPct = grossRevenue > 0 ? (netProfit / grossRevenue) * 100 : 0;
  const deductionsTotal = grossRevenue - netRevenue;
  const deductionsPct = grossRevenue > 0 ? (deductionsTotal / grossRevenue) * 100 : 0;

  const getStatusBadge = (status: DREClosingStatus) => {
    switch (status) {
      case "approved":
        return (
          <TagBadge color="#10b981" className="cursor-pointer font-medium gap-1">
            <CheckCircle2 className="w-3 h-3" /> Aprovado
          </TagBadge>
        );
      case "presented":
        return (
          <TagBadge color="#6366f1" className="cursor-pointer font-medium gap-1">
            <ShieldCheck className="w-3 h-3" /> Apresentado
          </TagBadge>
        );
      case "in_review":
        return (
          <TagBadge color="#f59e0b" className="cursor-pointer font-medium gap-1">
            <Clock className="w-3 h-3" /> Em Revisão
          </TagBadge>
        );
      case "changes_requested":
        return (
          <TagBadge color="#ef4444" className="cursor-pointer font-medium gap-1">
            <AlertCircle className="w-3 h-3" /> Ajustes Solicitados
          </TagBadge>
        );
      case "draft":
      default:
        return (
          <TagBadge color="#71717a" className="cursor-pointer font-medium gap-1">
            <Clock className="w-3 h-3" /> Rascunho
          </TagBadge>
        );
    }
  };

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 sm:gap-3.5 w-full items-stretch mb-5 sm:mb-6">
      {/* 1. FATURAMENTO BRUTO */}
      <KpiCard
        title="Faturamento Bruto"
        value={formatCurrency(grossRevenue)}
        subtitle={
          <span>
            Impostos/Dev.: -{formatCurrency(deductionsTotal)} ({deductionsPct.toFixed(1)}%)
          </span>
        }
        icon={<DollarSign className="w-4 h-4 text-emerald-500" />}
        isLoading={isLoading}
      />

      {/* 2. RECEITA LÍQUIDA */}
      <KpiCard
        title="Receita Líquida"
        value={formatCurrency(netRevenue)}
        subtitle={`Pós impostos (${periodLabel})`}
        badge={<TagBadge color="#3b82f6">Líquida</TagBadge>}
        icon={<TrendingUp className="w-4 h-4 text-blue-500" />}
        isLoading={isLoading}
      />

      {/* 3. MARGEM DE CONTRIBUIÇÃO */}
      <KpiCard
        title="Margem de Contribuição"
        value={formatCurrency(effectiveContrib)}
        subtitle={`${contribPct.toFixed(1)}% s/ Faturamento Bruto`}
        badge={
          <TagBadge color={contribPct >= 15 ? "#10b981" : "#f59e0b"}>
            {contribPct >= 15 ? "Saudável" : "Atenção"}
          </TagBadge>
        }
        icon={<PieChart className="w-4 h-4 text-indigo-500" />}
        isLoading={isLoading}
      />

      {/* 4. LUCRO LÍQUIDO / EBITDA */}
      <KpiCard
        title="Lucro Líquido / EBITDA"
        value={formatCurrency(netProfit)}
        subtitle={`Margem Líquida: ${netMarginPct.toFixed(1)}%`}
        badge={
          <TagBadge color={netProfit >= 0 ? "#10b981" : "#ef4444"}>
            {netProfit >= 0 ? "Positivo" : "Déficit"}
          </TagBadge>
        }
        icon={<Wallet className="w-4 h-4 text-indigo-500" />}
        isLoading={isLoading}
      />

      {/* 5. GERAÇÃO OPERACIONAL LIVRE */}
      <KpiCard
        title="Giro Livre Operacional"
        value={formatCurrency(operatingCash)}
        subtitle={`Saques: +${formatCurrency(totalWithdrawals)} | Desp: -${formatCurrency(totalExpenses)}`}
        badge={
          onOpenClosingModal ? (
            <div onClick={onOpenClosingModal} title="Gerenciar status do período">
              {getStatusBadge(currentClosingStatus)}
            </div>
          ) : (
            getStatusBadge(currentClosingStatus)
          )
        }
        icon={<ShieldCheck className="w-4 h-4 text-emerald-500" />}
        isLoading={isLoading}
      />
    </div>
  );
}
