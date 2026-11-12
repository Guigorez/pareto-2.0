"use client";

import React, { useState } from "react";
import { 
  Bot,
  RotateCw, 
  Package, 
  Boxes, 
  Lightbulb,
  Clock, 
  Truck, 
  ChevronDown, 
  ChevronUp, 
  Info,
  Calendar,
  Check,
  X,
  ArrowRight,
  Layers
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { StatusDot } from "@/components/ui/status-dot";
import { Spinner } from "@/components/ui/spinner";
import { 
  Sheet, 
  SheetContent, 
  SheetHeader, 
  SheetTitle, 
  SheetDescription 
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { NalaSOPAnalysisResponse } from "@/components/modules/sales/sop/types";

interface NalaPlanningDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  analysisData?: NalaSOPAnalysisResponse | null;
  onAcceptProposal?: () => void;
  onRejectProposal?: () => void;
  onRunAnalysis?: (forceRefresh?: boolean) => void;
  isLoading?: boolean;
  isProposalApplied?: boolean;
}

export function NalaPlanningDrawer({ 
  open, 
  onOpenChange,
  analysisData,
  onAcceptProposal,
  onRejectProposal,
  onRunAnalysis,
  isLoading = false,
  isProposalApplied = false
}: NalaPlanningDrawerProps) {
  const [activeTab, setActiveTab] = useState<"timeline" | "adjustments" | "containers">("timeline");
  const [expandedPeriod, setExpandedPeriod] = useState<string | null>(null);

  const getUrgencyBadge = (level?: string) => {
    switch (level) {
      case "critica":
        return <Badge variant="rose" size="xs" dot className="font-semibold">Urgência Crítica</Badge>;
      case "alta":
        return <Badge variant="amber" size="xs" dot className="font-semibold">Atenção Alta</Badge>;
      case "moderada":
        return <Badge variant="indigo" size="xs" dot className="font-semibold">Moderada</Badge>;
      default:
        return <Badge variant="emerald" size="xs" dot className="font-semibold">Equilibrada</Badge>;
    }
  };

  const macro = analysisData?.macro_summary;
  const adjustments = analysisData?.monthly_adjustments || [];
  const timeline = analysisData?.decisions_timeline || [];
  const containers = analysisData?.container_proposals || [];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent 
        side="right" 
        className="w-full sm:max-w-xl md:max-w-2xl lg:max-w-3xl p-0 flex flex-col h-full bg-zinc-50 dark:bg-[#09090b] overflow-hidden border-l border-zinc-200/80 dark:border-zinc-800/80 shadow-xl"
      >
        {/* Header */}
        <div className="bg-white dark:bg-[#131316] text-zinc-950 dark:text-zinc-50 p-5 shrink-0 border-b border-zinc-200/80 dark:border-zinc-800/80">
          <SheetHeader className="text-left space-y-0 p-0 mb-0">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <SheetTitle className="text-base font-semibold text-zinc-950 dark:text-zinc-50 m-0 p-0">
                      Nala · Relatório S&OP
                    </SheetTitle>
                    {macro && getUrgencyBadge(macro.urgency_level)}
                  </div>
                  <SheetDescription className="text-xs text-zinc-500 dark:text-zinc-400 m-0 p-0 mt-0.5">
                    Planejamento Mês a Mês, MOQs de Fábrica e Otimização de Frete
                  </SheetDescription>
                </div>
              </div>

              {onRunAnalysis && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onRunAnalysis(true)}
                  disabled={isLoading}
                  className="min-h-11 md:min-h-0 md:h-8 px-2.5 text-xs font-medium cursor-pointer"
                >
                  <RotateCw className={`w-3.5 h-3.5 mr-1.5 ${isLoading ? "animate-spin" : ""}`} />
                  {isLoading ? "Calculando..." : "Recalcular"}
                </Button>
              )}
            </div>
          </SheetHeader>

          {/* KPI Bar */}
          {macro && (
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200/80 dark:divide-zinc-800/80 mt-4 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 overflow-hidden">
              <div className="p-2.5">
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">Modificações</div>
                <div className="text-sm font-semibold font-mono tabular-nums text-zinc-950 dark:text-zinc-50 mt-0.5">{macro.total_modifications_count} células</div>
              </div>
              <div className="p-2.5">
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">Qtd Sugerida</div>
                <div className="text-sm font-semibold font-mono tabular-nums text-zinc-950 dark:text-zinc-50 mt-0.5">
                  {macro.total_suggested_units.toLocaleString("pt-BR")} <span className="text-[10px] font-normal text-zinc-500 dark:text-zinc-400">un</span>
                </div>
              </div>
              <div className="p-2.5">
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">Volume CBM</div>
                <div className="text-sm font-semibold font-mono tabular-nums text-indigo-600 dark:text-indigo-400 mt-0.5">
                  {macro.total_cbm} m³ <span className="text-[10px] font-normal text-zinc-500 dark:text-zinc-400">({macro.total_containers_40hc}x 40HC)</span>
                </div>
              </div>
              <div className="p-2.5">
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">Investimento FOB</div>
                <div className="text-sm font-semibold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                  US$ {macro.total_investment_usd.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                </div>
              </div>
            </div>
          )}

          {/* Proposal Decision Action Buttons */}
          {analysisData && (onAcceptProposal || onRejectProposal) && (
            <div className="flex items-center gap-2 mt-3.5 pt-3.5 border-t border-zinc-200/80 dark:border-zinc-800/80">
              {onAcceptProposal && (
                <Button
                  onClick={() => {
                    onAcceptProposal();
                    onOpenChange(false);
                  }}
                  size="sm"
                  className="min-h-11 md:min-h-0 md:h-8 flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{isProposalApplied ? "Proposta Já Aplicada" : "Aceitar Sugestões na Matriz"}</span>
                </Button>
              )}
              {onRejectProposal && (
                <Button
                  onClick={() => {
                    onRejectProposal();
                    onOpenChange(false);
                  }}
                  variant="outline"
                  size="sm"
                  className="min-h-11 md:min-h-0 md:h-8 px-3 text-xs font-medium cursor-pointer"
                >
                  <X className="w-3.5 h-3.5 mr-1" />
                  <span>Descartar</span>
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Tab Navigation */}
        <div className="px-4 py-2 bg-white dark:bg-[#131316] border-b border-zinc-200/80 dark:border-zinc-800/80 shrink-0 overflow-x-auto">
          <SegmentedControl
            size="sm"
            layoutId="nala-sop-drawer-tabs"
            value={activeTab}
            onChange={setActiveTab}
            items={[
              { id: "timeline", label: `Decisões Mês a Mês (${timeline.length})`, icon: Calendar },
              { id: "adjustments", label: `Colunas Modificadas (${adjustments.length})`, icon: Package },
              { id: "containers", label: `Contêineres (${containers.length})`, icon: Truck },
            ]}
          />
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 md:p-5 space-y-4">
          {isLoading && !analysisData ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3 text-zinc-500 dark:text-zinc-400">
              <Spinner size="lg" variant="primary" />
              <span className="text-xs font-medium">Nala analisando matriz S&OP mês a mês...</span>
            </div>
          ) : analysisData ? (
            <>
              {/* Executive Summary */}
              {macro && (
                <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/5 dark:bg-indigo-500/10 p-4">
                  <div className="font-semibold text-zinc-950 dark:text-zinc-50 text-sm flex items-center gap-2">
                    <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <span>{macro.headline}</span>
                  </div>
                  <p className="text-xs text-zinc-700 dark:text-zinc-300 mt-1.5 leading-relaxed">
                    {macro.executive_summary}
                  </p>
                  {analysisData.metadata?.generated_at && (
                    <div className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400 mt-2">
                      Gerado em {analysisData.metadata.generated_at}
                    </div>
                  )}
                </div>
              )}

              {/* Tab 1: Decisions Timeline */}
              {activeTab === "timeline" && (
                <div className="space-y-3">
                  <div className="card-surface-elevated rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-3 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed flex items-start gap-2 shadow-xs">
                    <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                    <div>
                      <strong className="font-semibold text-zinc-950 dark:text-zinc-50">Regra de Lead Time de 4 Meses: </strong>
                      A grade de Compras na tabela S&OP representa a <strong>chegada física</strong> do contêiner no estoque. A fabricação na China e o frete marítimo devem ser iniciados 4 meses antes da chegada.
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {timeline.map((item, idx) => {
                      const isExpanded = expandedPeriod === item.period;
                      return (
                        <div
                          key={idx}
                          className="bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl overflow-hidden shadow-xs transition-colors"
                        >
                          <div
                            onClick={() => setExpandedPeriod(isExpanded ? null : item.period)}
                            className="p-3.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-zinc-50/60 dark:hover:bg-zinc-900/40 transition-colors"
                          >
                            <div className="flex items-center gap-3">
                              <div className="w-12 h-12 rounded-xl bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-semibold text-xs flex flex-col items-center justify-center border border-indigo-500/20 shrink-0 text-center px-1">
                                <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium">Chegada</span>
                                <span className="text-xs font-mono tabular-nums font-semibold leading-tight">{item.arrival_period || item.period}</span>
                              </div>
                              <div>
                                <h4 className="font-semibold text-zinc-950 dark:text-zinc-50 text-xs md:text-sm">{item.action_title}</h4>
                                <div className="flex items-center gap-2 mt-1 flex-wrap">
                                  {item.order_placement_period && (
                                    <Badge variant="amber" size="xs" className="font-medium">
                                      Ordem Fabril: {item.order_placement_period}
                                    </Badge>
                                  )}
                                  <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium">
                                    {item.container_allocation}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-3 shrink-0">
                              <div className="text-right font-mono tabular-nums">
                                <div className="text-xs font-semibold text-zinc-950 dark:text-zinc-50">{item.total_units.toLocaleString("pt-BR")} un</div>
                                <div className="text-[10px] text-zinc-500 dark:text-zinc-400">{item.total_cbm} m³</div>
                              </div>
                              {isExpanded ? <ChevronUp className="w-4 h-4 text-zinc-400" /> : <ChevronDown className="w-4 h-4 text-zinc-400" />}
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 p-3.5 space-y-2.5">
                              <div className="text-xs text-zinc-700 dark:text-zinc-300 bg-white dark:bg-[#131316] p-2.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 leading-relaxed flex items-start gap-2">
                                <Lightbulb className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                                <div>
                                  <strong className="text-zinc-950 dark:text-zinc-50 font-semibold">Parecer da Nala: </strong>
                                  {item.strategic_reason}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                                <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-medium">SKUs incluídos no lote:</span>
                                {item.skus_involved.map((s, sIdx) => (
                                  <Badge key={sIdx} variant="outline" size="xs" className="font-mono">
                                    SKU {s}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Tab 2: Monthly Adjustments by SKU */}
              {activeTab === "adjustments" && (
                <div className="space-y-3">
                  <h3 className="font-semibold text-zinc-950 dark:text-zinc-50 text-xs flex items-center gap-1.5">
                    <Package className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    Células de chegadas modificadas pela Nala (destaque na tabela)
                  </h3>

                  <div className="space-y-2.5">
                    {adjustments.map((adj, idx) => (
                      <div
                        key={idx}
                        className="card-surface-elevated bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl p-3.5 shadow-xs"
                      >
                        <div className="flex items-start justify-between gap-2 mb-2.5">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <Badge variant="indigo" size="xs" className="font-mono">
                                Chegada: {String(adj.month).padStart(2, '0')}/{adj.year}
                              </Badge>
                              {adj.order_placement_period && (
                                <Badge variant="amber" size="xs" className="font-medium">
                                  Ordem: {adj.order_placement_period}
                                </Badge>
                              )}
                              <span className="font-mono text-xs font-medium text-zinc-500 dark:text-zinc-400">SKU {adj.sku}</span>
                            </div>
                            <h4 className="font-semibold text-zinc-950 dark:text-zinc-50 text-xs mt-1.5">{adj.product_name}</h4>
                          </div>

                          <div className="text-right font-mono tabular-nums shrink-0">
                            <div className="flex items-center gap-1.5 text-xs font-semibold">
                              <span className="text-zinc-400 line-through">{adj.original_purchase_qty} un</span>
                              <ArrowRight className="w-3 h-3 text-indigo-500" />
                              <span className="text-indigo-600 dark:text-indigo-400 text-sm">{adj.suggested_purchase_qty} un</span>
                            </div>
                            <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">(+{adj.diff_qty} un)</span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 bg-zinc-50/70 dark:bg-zinc-900/40 rounded-lg p-2 text-[11px] mb-2 border border-zinc-200/60 dark:border-zinc-800/60 font-mono tabular-nums">
                          <div>
                            <span className="text-zinc-500 dark:text-zinc-400 font-sans text-[10px]">Volume CBM: </span>
                            <span className="font-semibold text-zinc-950 dark:text-zinc-50">{adj.total_cbm} m³</span>
                          </div>
                          <div>
                            <span className="text-zinc-500 dark:text-zinc-400 font-sans text-[10px]">Valor FOB: </span>
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">US$ {adj.total_fob_usd.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
                          </div>
                        </div>

                        <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                          {adj.rationale}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tab 3: Containers Proposals */}
              {activeTab === "containers" && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h3 className="font-semibold text-zinc-950 dark:text-zinc-50 text-xs flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      Estufagem de Contêineres 40HC (68 m³)
                    </h3>
                    <Badge variant="indigo" size="xs" className="font-medium">
                      Padrão 100% High Cube (40HC)
                    </Badge>
                  </div>

                  <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/5 dark:bg-indigo-500/10 p-3 text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed flex items-start gap-2">
                    <Package className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                    <div>
                      <strong className="font-semibold text-zinc-950 dark:text-zinc-50">Diretriz de Embarque: </strong>
                      A empresa importa exclusivamente contêineres 40HC (68 m³). Todos os lotes sugeridos pela Nala já são 100% estufados com os produtos da família, respeitando o Lead Time de 4 meses da fábrica até o estoque.
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {containers.map((cont, idx) => {
                      const numContainersEst = Math.max(1, Math.round(cont.total_cbm / 68));
                      return (
                        <div key={idx} className="card-surface-elevated bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl p-4 shadow-xs">
                          <div className="flex items-center justify-between gap-3 mb-2.5">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                                <Boxes className="w-4 h-4" />
                              </div>
                              <div>
                                <h4 className="font-semibold text-zinc-950 dark:text-zinc-50 text-xs md:text-sm">{cont.title}</h4>
                                <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                                  {cont.order_placement_period && (
                                    <Badge variant="amber" size="xs" className="font-medium">
                                      Ordem Fabril: {cont.order_placement_period}
                                    </Badge>
                                  )}
                                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">{cont.items_count || cont.skus_involved?.length || 1} SKUs · Fábrica: {cont.supplier}</span>
                                </div>
                              </div>
                            </div>

                            <div className="text-right font-mono tabular-nums shrink-0">
                              <div className="text-xs font-semibold text-zinc-950 dark:text-zinc-50">{cont.total_cbm} m³</div>
                              <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                                {cont.occupancy_pct}% {numContainersEst > 1 ? `de ${numContainersEst}x 40HC` : "de 1x 40HC"}
                              </div>
                            </div>
                          </div>

                          <div className="text-xs text-zinc-600 dark:text-zinc-300 bg-zinc-50/70 dark:bg-zinc-900/40 p-2.5 rounded-lg border border-zinc-200/60 dark:border-zinc-800/60 leading-relaxed flex items-start gap-2">
                            <Lightbulb className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                            <div>
                              <strong className="text-zinc-950 dark:text-zinc-50 font-semibold">Justificativa Logística: </strong>
                              {cont.strategic_reason}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}

/**
 * Top Trigger Button for S&OP Header Action Bar
 */
export function NalaPlanningTriggerButton({ 
  onClick, 
  isLoading = false,
  hasActiveProposal = false 
}: { 
  onClick: () => void;
  isLoading?: boolean;
  hasActiveProposal?: boolean;
}) {
  return (
    <Button
      onClick={onClick}
      variant={hasActiveProposal ? "default" : "outline"}
      size="sm"
      disabled={isLoading}
      className={cn(
        "px-3 text-xs font-medium gap-1.5 cursor-pointer transition-colors",
        hasActiveProposal && "ring-2 ring-indigo-500/25"
      )}
    >
      {isLoading ? (
        <RotateCw className="w-3.5 h-3.5 animate-spin text-indigo-500" />
      ) : (
        <Bot className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
      )}
      <span>{isLoading ? "Nala Analisando..." : "Consultora Nala"}</span>
      <Badge variant="indigo" size="xs" className="font-mono font-semibold">
        AI
      </Badge>
    </Button>
  );
}

/**
 * Floating / Top Banner when Nala Proposal is Active on Table
 */
export function NalaProposalTopBanner({
  analysisData,
  onAccept,
  onReject,
  onOpenDrawer
}: {
  analysisData: NalaSOPAnalysisResponse;
  onAccept: () => void;
  onReject: () => void;
  onOpenDrawer: () => void;
}) {
  const macro = analysisData.macro_summary;

  return (
    <div className="card-surface-elevated bg-white dark:bg-[#131316] text-zinc-950 dark:text-zinc-50 p-3 md:p-3.5 rounded-xl border border-indigo-500/30 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center shrink-0 text-indigo-600 dark:text-indigo-400">
          <Bot className="w-4 h-4" />
        </div>
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <StatusDot variant="ai" size="sm" />
            <span className="text-xs md:text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              Simulação Nala Ativa: <span className="text-indigo-600 dark:text-indigo-400 font-mono tabular-nums">{macro.total_modifications_count} células modificadas</span>
            </span>
            <Badge variant="indigo" size="xs" className="font-mono font-semibold">
              ~{macro.total_containers_40hc}x 40HC ({macro.total_cbm} m³)
            </Badge>
          </div>
          <p className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 mt-0.5">
            Total sugerido: {macro.total_suggested_units.toLocaleString("pt-BR")} un · US$ {macro.total_investment_usd.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })} FOB
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 w-full md:w-auto justify-end">
        <Button
          onClick={onOpenDrawer}
          variant="outline"
          size="sm"
          className="min-h-11 md:min-h-0 md:h-8 px-3 text-xs font-medium cursor-pointer"
        >
          <Info className="w-3.5 h-3.5 mr-1" />
          Ver Relatório
        </Button>

        <Button
          onClick={onAccept}
          size="sm"
          className="min-h-11 md:min-h-0 md:h-8 px-3.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer gap-1"
        >
          <Check className="w-3.5 h-3.5" />
          <span>Aceitar Sugestões</span>
        </Button>

        <Button
          onClick={onReject}
          variant="ghost"
          size="sm"
          className="min-h-11 md:min-h-0 md:h-8 px-2.5 text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50 text-xs cursor-pointer"
          title="Descartar proposta da Nala e voltar aos números originais"
        >
          <X className="w-3.5 h-3.5 mr-1" />
          Descartar
        </Button>
      </div>
    </div>
  );
}
