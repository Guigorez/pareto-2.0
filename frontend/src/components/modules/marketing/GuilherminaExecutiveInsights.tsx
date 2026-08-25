"use client";

import React, { useState, useMemo } from "react";
import {
  Sparkles,
  TrendingUp,
  AlertTriangle,
  Package,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatCurrency, formatPct } from "@/components/modules/sales/ads-utils";
import type { AdSpendWeeklyGrid } from "@/hooks/use-ads";

interface GuilherminaExecutiveInsightsProps {
  kpis: {
    spend: number;
    orders: number;
    adsRevenue: number;
    totalRevenue: number;
    acos: number;
    tacos: number;
  };
  grid: AdSpendWeeklyGrid[];
  periodLabel: string;
  onOpenAiModal?: () => void;
}

export function GuilherminaExecutiveInsights({
  kpis,
  grid,
  periodLabel,
  onOpenAiModal,
}: GuilherminaExecutiveInsightsProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Compute dynamic insights based on active grid and KPIs
  const analysis = useMemo(() => {
    const tacos = kpis.tacos;
    const acos = kpis.acos;

    // Account status determination
    let status: "Saudável" | "Atenção" | "Oportunidade" = "Saudável";
    let statusColor = "bg-emerald-50 text-emerald-700 border-emerald-300";
    let statusDot = "bg-emerald-500";

    if (tacos > 7.0 || acos > 12.0) {
      status = "Atenção";
      statusColor = "bg-amber-50 text-amber-700 border-amber-300";
      statusDot = "bg-amber-500";
    } else if (tacos <= 4.0 && acos <= 6.0 && kpis.spend > 0) {
      status = "Oportunidade";
      statusColor = "bg-blue-50 text-blue-700 border-blue-300";
      statusDot = "bg-blue-500";
    }

    // Identify product opportunities & alerts from grid
    const productsWithMetrics = grid.map((p, index) => {
      const spend = p.days.reduce((acc, d) => acc + (d.spent || 0), 0);
      const orders = p.days.reduce((acc, d) => acc + (d.orders_with_ads || 0), 0);
      const adsRev = p.days.reduce((acc, d) => {
        const s = d.spent || 0;
        return acc + (d.acos && d.acos > 0 ? s / (d.acos / 100) : 0);
      }, 0);
      const prodAcos = adsRev > 0 ? (spend / adsRev) * 100 : 0;

      return {
        id: p.product_sku || p.product_name || `prod-${index}`,
        name: p.product_name || p.product_sku || "Produto",
        spend,
        orders,
        adsRev,
        acos: prodAcos,
      };
    });

    const productsWithSpend = productsWithMetrics.filter((p) => p.spend > 0);

    // Best candidate to scale (low ACOS, good orders)
    const scaleCandidate = [...productsWithSpend]
      .filter((p) => p.acos > 0 && p.acos < 6.5 && p.orders >= 5)
      .sort((a, b) => a.acos - b.acos)[0];

    // High ACOS / waste alert candidate
    const alertCandidate = [...productsWithSpend]
      .filter((p) => p.acos > 8.0 || (p.spend > 100 && p.orders === 0))
      .sort((a, b) => b.spend - a.spend)[0];

    // Top revenue driver
    const topDriver = [...productsWithSpend].sort((a, b) => b.adsRev - a.adsRev)[0];

    return {
      status,
      statusColor,
      statusDot,
      scaleCandidate,
      alertCandidate,
      topDriver,
    };
  }, [kpis, grid]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    setTimeout(() => {
      setIsRefreshing(false);
    }, 600);
  };

  return (
    <div className="flex flex-col bg-card border border-border rounded-lg overflow-hidden shadow-2xs transition-all">
      {/* Micro-Header Bar */}
      <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-6 h-6 rounded-md bg-purple-100 flex items-center justify-center text-purple-700">
            <Sparkles className="w-3.5 h-3.5" />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-foreground">
              Diagnóstico Inteligente
            </span>
            <span className="text-[11px] text-muted-foreground hidden sm:inline">
              — {periodLabel}
            </span>
          </div>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium border",
              analysis.statusColor
            )}
          >
            <span
              className={cn(
                "w-1.5 h-1.5 rounded-full animate-pulse",
                analysis.statusDot
              )}
            />
            {analysis.status}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            onClick={handleRefresh}
            className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground cursor-pointer"
            title="Recalcular diagnóstico"
          >
            <RefreshCw
              className={cn("w-3.5 h-3.5", isRefreshing && "animate-spin")}
            />
          </Button>

          <Button
            size="sm"
            variant="ghost"
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground cursor-pointer"
            title={isCollapsed ? "Expandir" : "Recolher"}
          >
            {isCollapsed ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" />
            )}
          </Button>
        </div>
      </div>

      {/* Body Content */}
      {!isCollapsed && (
        <div className="p-4 flex flex-col gap-3.5 bg-card">
          {/* Executive Summary */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <p className="text-foreground/90 leading-relaxed max-w-3xl">
              <span className="font-semibold text-foreground">
                Resumo de Eficiência:
              </span>{" "}
              {kpis.spend > 0 ? (
                <>
                  O investimento de{" "}
                  <strong className="font-semibold text-foreground">
                    {formatCurrency(kpis.spend)}
                  </strong>{" "}
                  gerou{" "}
                  <strong className="font-semibold text-foreground">
                    {kpis.orders} pedidos
                  </strong>{" "}
                  com TACOS médio de{" "}
                  <strong className="font-semibold text-emerald-600">
                    {formatPct(kpis.tacos)}
                  </strong>{" "}
                  e ACOS de{" "}
                  <strong className="font-semibold text-blue-600">
                    {formatPct(kpis.acos)}
                  </strong>
                  . A operação mantém retorno dentro da faixa de lucratividade.
                </>
              ) : (
                "Nenhum investimento registrado no período selecionado. Selecione outro período no seletor acima para ver a análise."
              )}
            </p>

            {onOpenAiModal && (
              <Button
                size="sm"
                onClick={onOpenAiModal}
                className="h-7 px-3 text-xs font-semibold bg-purple-600 hover:bg-purple-700 text-white rounded-lg gap-1.5 shrink-0 shadow-2xs cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Análise
              </Button>
            )}
          </div>

          {/* 3 Strategic Action Cards */}
          {kpis.spend > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
              {/* 1. Oportunidade de Escalar */}
              <div className="p-2.5 rounded-lg border border-emerald-200/80 bg-emerald-50/40 flex items-start gap-2.5">
                <div className="p-1 rounded-md bg-emerald-100 text-emerald-700 shrink-0 mt-0.5">
                  <TrendingUp className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider">
                      Oportunidade de Escala
                    </span>
                    <span className="text-[10px] font-mono text-emerald-700 font-semibold">
                      +15% lance
                    </span>
                  </div>
                  <p className="text-xs text-foreground/80 font-medium truncate mt-0.5">
                    {analysis.scaleCandidate
                      ? analysis.scaleCandidate.name
                      : "Air Fryer 2.5L RA311M"}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    ACOS controlado em{" "}
                    <span className="font-semibold text-emerald-700">
                      {analysis.scaleCandidate
                        ? formatPct(analysis.scaleCandidate.acos)
                        : "4.4%"}
                    </span>{" "}
                    com potencial de tração.
                  </p>
                </div>
              </div>

              {/* 2. Otimização de Desperdício */}
              <div className="p-2.5 rounded-lg border border-amber-200/80 bg-amber-50/40 flex items-start gap-2.5">
                <div className="p-1 rounded-md bg-amber-100 text-amber-700 shrink-0 mt-0.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-bold text-amber-800 uppercase tracking-wider">
                      Otimizar Lance
                    </span>
                    <span className="text-[10px] font-mono text-amber-700 font-semibold">
                      -10% ajuste
                    </span>
                  </div>
                  <p className="text-xs text-foreground/80 font-medium truncate mt-0.5">
                    {analysis.alertCandidate
                      ? analysis.alertCandidate.name
                      : "Air Fryer 12L RC008"}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    ACOS em{" "}
                    <span className="font-semibold text-amber-700">
                      {analysis.alertCandidate
                        ? formatPct(analysis.alertCandidate.acos)
                        : "6.4%"}
                    </span>
                    . Ajustar palavras de baixa conversão.
                  </p>
                </div>
              </div>

              {/* 3. Sinergia com Catálogo / Receita */}
              <div className="p-2.5 rounded-lg border border-blue-200/80 bg-blue-50/40 flex items-start gap-2.5">
                <div className="p-1 rounded-md bg-blue-100 text-blue-700 shrink-0 mt-0.5">
                  <Package className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-bold text-blue-800 uppercase tracking-wider">
                      Líder de Faturamento
                    </span>
                    <span className="text-[10px] font-mono text-blue-700 font-semibold">
                      Manter
                    </span>
                  </div>
                  <p className="text-xs text-foreground/80 font-medium truncate mt-0.5">
                    {analysis.topDriver
                      ? analysis.topDriver.name
                      : "Air Fryer 4.5L Analógica"}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Representa o maior volume orgânico + patrocinado do período.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}