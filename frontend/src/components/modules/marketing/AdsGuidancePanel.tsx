"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  Info,
  Layers,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { BareButton, Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusDot } from "@/components/ui/status-dot";
import { useAdsGuidance } from "@/hooks/use-ads-guidance";
import Link from "next/link";

interface AdsGuidancePanelProps {
  selectedSku?: string;
}

export function AdsGuidancePanel({ selectedSku }: AdsGuidancePanelProps) {
  const { data: signals = [], isLoading, isError, refetch } = useAdsGuidance(selectedSku);
  const [expandedSignalId, setExpandedSignalId] = useState<string | null>(null);

  if (isLoading) {
    return (
      <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs mb-6">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Skeleton className="h-5 w-5 rounded-full" />
            <Skeleton className="h-5 w-48" />
          </div>
        </CardHeader>
        <CardContent>
          <Skeleton className="h-24 w-full rounded-lg" />
        </CardContent>
      </Card>
    );
  }

  if (isError) {
    return (
      <Card className="border-amber-500/25 bg-amber-500/5 mb-6 shadow-xs">
        <CardContent className="py-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm text-amber-700 dark:text-amber-300">
            <AlertCircle className="w-4 h-4" />
            <span>Não foi possível carregar as orientações operacionais de ADS.</span>
          </div>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Tentar novamente
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!signals || signals.length === 0) {
    return null;
  }

  return (
    <div className="space-y-4 mb-6">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-indigo-500" />
          <h3 className="text-base font-semibold text-foreground tracking-tight">
            Orientações Operacionais de ADS (L1-06)
          </h3>
          <Badge variant="outline" className="text-xs font-mono tabular-nums bg-zinc-50/70 dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80">
            {signals.length} {signals.length === 1 ? "sinal" : "sinais"}
          </Badge>
        </div>
        <span className="text-xs text-muted-foreground">
          Conexão determinística: Estoque · Compras · Reembolsos · Tarefas
        </span>
      </div>

      <div className="grid gap-4">
        {signals.map((signal) => {
          const isExpanded = expandedSignalId === signal.signal_id;
          const isDecide = signal.state === "DECIDE";
          const isInvestigate = signal.state === "INVESTIGATE";
          const isMonitor = signal.state === "MONITOR";

          return (
            <Card
              key={signal.signal_id}
              className={`border shadow-xs transition-colors bg-white dark:bg-[#131316] ${
                isDecide
                  ? "border-amber-500/35"
                  : isInvestigate
                  ? "border-blue-500/35"
                  : "border-zinc-200/80 dark:border-zinc-800/80"
              }`}
            >
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary" size="sm" className="font-mono">
                        {signal.sku}
                      </Badge>
                      <span className="text-sm font-medium text-foreground">
                        {signal.product_name}
                      </span>

                      {/* State Badge */}
                      {isDecide && (
                        <Badge variant="warning" size="sm">
                          <AlertTriangle className="w-3 h-3" />
                          Decidir: Ruptura Prevista
                        </Badge>
                      )}
                      {isInvestigate && (
                        <Badge variant="info" size="sm">
                          <Info className="w-3 h-3" />
                          Investigar: Dados Pendentes
                        </Badge>
                      )}
                      {isMonitor && (
                        <Badge variant="success" size="sm">
                          <CheckCircle2 className="w-3 h-3" />
                          Acompanhar: Sob Gestão
                        </Badge>
                      )}

                      {/* Invalidation Alert Badge */}
                      {signal.is_invalidated && (
                    <Badge variant="danger" size="sm">
                          <StatusDot variant="critical" size="sm" ping={false} pulse={false} />
                          <Clock className="w-3 h-3" />
                          Orientação Reavaliada (Atraso em Compras)
                        </Badge>
                      )}
                    </div>
                    <CardTitle className="text-base font-semibold text-foreground pt-1">
                      {signal.title}
                    </CardTitle>
                    <CardDescription className="text-xs text-muted-foreground">
                      {signal.summary}
                    </CardDescription>
                  </div>

                  {/* Operational Task / Case Button */}
                  {signal.linked_case_id && (
                    <div className="flex items-center gap-2">
                      <Link href="/tarefas">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 gap-1 text-xs"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Caso: {signal.linked_case_id.split(":").slice(-1)[0]}
                        </Button>
                      </Link>
                    </div>
                  )}
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                {/* Recommended Action Prescriptive Box */}
                <div
                  className={`p-3 rounded-xl border text-sm flex items-start gap-3 ${
                    isDecide
                      ? "bg-amber-500/10 border-amber-500/20 text-amber-800 dark:text-amber-200"
                      : isInvestigate
                      ? "bg-blue-500/10 border-blue-500/20 text-blue-800 dark:text-blue-200"
                      : "bg-zinc-50/70 dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80 text-foreground"
                  }`}
                >
                  <ArrowRight className="w-4 h-4 mt-0.5 shrink-0 text-indigo-500" />
                  <div className="space-y-0.5">
                    <span className="font-semibold text-[11px] opacity-90 block">
                      Ação Recomendada para o Operador
                    </span>
                    <p className="text-xs leading-relaxed font-medium">
                      {signal.recommended_action}
                    </p>
                  </div>
                </div>

                {/* Supply Gap details bar */}
                {signal.supply_gap && (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-1">
                    <div className="p-2.5 rounded-lg bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80">
                      <span className="text-[11px] text-muted-foreground block">Estoque Disponível</span>
                      <span className="text-sm font-semibold font-mono tabular-nums text-foreground">
                        {signal.supply_gap.current_stock} un.
                      </span>
                    </div>

                    <div className="p-2.5 rounded-lg bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80">
                      <span className="text-[11px] text-muted-foreground block">Estimativa de Ruptura</span>
                      <span className="text-sm font-semibold font-mono tabular-nums text-foreground">
                        {signal.supply_gap.days_until_stockout !== null
                          ? `D+${signal.supply_gap.days_until_stockout}`
                          : "Indeterminada"}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-lg bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80">
                      <span className="text-[11px] text-muted-foreground block">Chegada da Reposição</span>
                      <span className="text-sm font-semibold font-mono tabular-nums text-foreground">
                        {signal.supply_gap.days_until_inbound !== null
                          ? `D+${signal.supply_gap.days_until_inbound}`
                          : "Sem pedido em trânsito"}
                      </span>
                    </div>

                    <div
                      className={`p-2.5 rounded-lg border ${
                        signal.supply_gap.has_supply_gap
                          ? "bg-amber-500/10 border-amber-500/20 text-amber-700 dark:text-amber-300"
                          : "bg-zinc-50/70 dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80 text-foreground"
                      }`}
                    >
                      <span className="text-[11px] opacity-80 block">Lacuna de Ruptura</span>
                      <span className="text-sm font-semibold font-mono tabular-nums">
                        {signal.supply_gap.has_supply_gap
                          ? `${signal.supply_gap.supply_gap_days} dias sem estoque`
                          : "0 dias (coberto)"}
                      </span>
                    </div>
                  </div>
                )}

                {/* Data Governance & Invalidation Details Toggle */}
                <div className="pt-1">
                  <BareButton
                    type="button"
                    onClick={() => setExpandedSignalId(isExpanded ? null : signal.signal_id)}
                    className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground font-medium transition-colors cursor-pointer"
                  >
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    <span>{isExpanded ? "Ocultar evidências e governança" : "Ver evidências e governança de dados"}</span>
                  </BareButton>

                  {isExpanded && (
                    <div className="mt-3 space-y-3 pt-3 border-t border-zinc-200/60 dark:border-zinc-800/60 text-xs">
                      {/* Invalidation note */}
                      {signal.is_invalidated && signal.invalidation_reason && (
                        <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300">
                          <span className="font-semibold block mb-0.5">Motivo da Invalidação Recente:</span>
                          <p>{signal.invalidation_reason}</p>
                        </div>
                      )}

                      {/* Evidence bullets */}
                      <div>
                        <span className="font-semibold text-foreground block mb-1">Evidências Auditáveis:</span>
                        <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                          {signal.evidence.map((ev, i) => (
                            <li key={i}>{ev}</li>
                          ))}
                        </ul>
                      </div>

                      {/* Gates GF and GR Status */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                        <div className="p-2.5 rounded-lg bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80">
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-semibold text-foreground">Portão GF (Forecast):</span>
                            <Badge variant="outline" className="text-[10px] font-mono text-amber-600 dark:text-amber-400">
                              {signal.gate_gf.status}
                            </Badge>
                          </div>
                          <p className="text-muted-foreground text-[11px] leading-relaxed">
                            {signal.gate_gf.details}
                          </p>
                        </div>

                        <div className="p-2.5 rounded-lg bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80">
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-semibold text-foreground">Portão GR (Reembolsos):</span>
                            <Badge variant="outline" className="text-[10px] font-mono text-amber-600 dark:text-amber-400">
                              {signal.gate_gr.status}
                            </Badge>
                          </div>
                          <p className="text-muted-foreground text-[11px] leading-relaxed">
                            {signal.gate_gr.details}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
