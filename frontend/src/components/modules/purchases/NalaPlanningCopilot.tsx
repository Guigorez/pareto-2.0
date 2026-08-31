"use client";

import React, { useState } from "react";
import { 
  Sparkles, 
  RotateCw, 
  Package, 
  Boxes, 
  AlertTriangle, 
  CheckCircle2, 
  Clock, 
  DollarSign, 
  Truck, 
  ChevronDown, 
  ChevronUp, 
  Layers, 
  Info,
  ShieldCheck,
  Zap,
  Calendar,
  Check,
  X,
  ArrowRight
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  Sheet, 
  SheetContent, 
  SheetHeader, 
  SheetTitle, 
  SheetDescription 
} from "@/components/ui/sheet";
import { NalaSOPAnalysisResponse, NalaMonthlyAdjustment, NalaDecisionItem } from "@/components/modules/sales/sop/types";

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
        return <Badge className="bg-rose-500 hover:bg-rose-600 text-white font-bold px-2 py-0.5 text-xs shadow-sm">Urgência Crítica</Badge>;
      case "alta":
        return <Badge className="bg-amber-500 hover:bg-amber-600 text-white font-bold px-2 py-0.5 text-xs shadow-sm">Atenção Alta</Badge>;
      case "moderada":
        return <Badge className="bg-blue-500 hover:bg-blue-600 text-white font-bold px-2 py-0.5 text-xs shadow-sm">Moderada</Badge>;
      default:
        return <Badge className="bg-emerald-500 hover:bg-emerald-600 text-white font-bold px-2 py-0.5 text-xs shadow-sm">Equilibrada</Badge>;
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
        className="w-full sm:max-w-xl md:max-w-2xl lg:max-w-3xl p-0 flex flex-col h-full bg-slate-50 overflow-hidden border-l border-purple-200/80 shadow-2xl"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-purple-950 via-indigo-950 to-slate-950 text-white p-5 shrink-0 border-b border-purple-800/40">
          <SheetHeader className="text-left space-y-0 p-0 mb-0">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-purple-500 to-indigo-500 flex items-center justify-center text-white shadow-lg shadow-purple-500/30">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <SheetTitle className="text-base md:text-lg font-bold text-white m-0 p-0">
                      Nala AI · Relatório S&OP
                    </SheetTitle>
                    {macro && getUrgencyBadge(macro.urgency_level)}
                  </div>
                  <SheetDescription className="text-xs text-purple-200/80 m-0 p-0 mt-0.5">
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
                  className="min-h-11 md:min-h-0 md:h-8 px-2.5 text-xs bg-white/10 hover:bg-white/20 text-white border-white/20 font-semibold backdrop-blur-sm cursor-pointer"
                >
                  <RotateCw className={`w-3.5 h-3.5 mr-1.5 ${isLoading ? "animate-spin" : ""}`} />
                  {isLoading ? "Calculando..." : "Recalcular"}
                </Button>
              )}
            </div>
          </SheetHeader>

          {/* KPI Bar */}
          {macro && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4 pt-3 border-t border-white/10">
              <div className="bg-white/5 backdrop-blur-sm rounded-lg p-2 border border-white/10">
                <div className="text-[10px] text-purple-200 font-medium">Modificações</div>
                <div className="text-sm md:text-base font-extrabold text-white">{macro.total_modifications_count} células</div>
              </div>
              <div className="bg-white/5 backdrop-blur-sm rounded-lg p-2 border border-white/10">
                <div className="text-[10px] text-purple-200 font-medium">Qtd Sugerida</div>
                <div className="text-sm md:text-base font-extrabold text-white">
                  {macro.total_suggested_units.toLocaleString("pt-BR")} <span className="text-[10px] font-normal text-purple-300">un</span>
                </div>
              </div>
              <div className="bg-white/5 backdrop-blur-sm rounded-lg p-2 border border-white/10">
                <div className="text-[10px] text-purple-200 font-medium">Volume CBM</div>
                <div className="text-sm md:text-base font-extrabold text-indigo-300">
                  {macro.total_cbm} m³ <span className="text-[10px] font-normal text-purple-300">({macro.total_containers_40hc}x 40HC)</span>
                </div>
              </div>
              <div className="bg-white/5 backdrop-blur-sm rounded-lg p-2 border border-white/10">
                <div className="text-[10px] text-purple-200 font-medium">Investimento FOB</div>
                <div className="text-sm md:text-base font-extrabold text-emerald-400">
                  US$ {macro.total_investment_usd.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                </div>
              </div>
            </div>
          )}

          {/* Proposal Decision Action Buttons */}
          {analysisData && (onAcceptProposal || onRejectProposal) && (
            <div className="flex items-center gap-2.5 mt-3 pt-3 border-t border-white/10">
              {onAcceptProposal && (
                <Button
                  onClick={() => {
                    onAcceptProposal();
                    onOpenChange(false);
                  }}
                  size="sm"
                  className="min-h-11 md:min-h-0 md:h-8 flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs gap-1.5 shadow-md cursor-pointer"
                >
                  <Check className="w-4 h-4" />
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
                  className="min-h-11 md:min-h-0 md:h-8 px-3 bg-white/10 hover:bg-white/20 text-white border-white/20 text-xs font-semibold cursor-pointer"
                >
                  <X className="w-3.5 h-3.5 mr-1" />
                  <span>Descartar</span>
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-2 px-4 py-2 bg-white border-b border-slate-200 text-xs font-semibold shrink-0 overflow-x-auto">
          <button
            onClick={() => setActiveTab("timeline")}
            className={`min-h-11 sm:min-h-0 px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === "timeline" ? "bg-purple-600 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Decisões Mês a Mês ({timeline.length})</span>
          </button>
          <button
            onClick={() => setActiveTab("adjustments")}
            className={`min-h-11 sm:min-h-0 px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === "adjustments" ? "bg-purple-600 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Colunas Modificadas ({adjustments.length})</span>
          </button>
          <button
            onClick={() => setActiveTab("containers")}
            className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === "containers" ? "bg-purple-600 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            <span>Contêineres ({containers.length})</span>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4">
          {isLoading && !analysisData ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-400">
              <RotateCw className="w-8 h-8 animate-spin text-purple-600" />
              <span className="text-sm font-semibold text-slate-600">Nala analisando matriz S&OP mês a mês...</span>
            </div>
          ) : analysisData ? (
            <>
              {/* Executive Summary */}
              {macro && (
                <div className="bg-purple-50 border-l-4 border-purple-600 rounded-r-xl p-4 shadow-2xs">
                  <div className="font-bold text-purple-950 text-sm flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-purple-600 shrink-0" />
                    {macro.headline}
                  </div>
                  <p className="text-xs text-purple-900/90 mt-1.5 leading-relaxed">
                    {macro.executive_summary}
                  </p>
                  {analysisData.metadata?.generated_at && (
                    <div className="text-[10px] text-purple-600/70 mt-2 font-medium">
                      Gerado em {analysisData.metadata.generated_at}
                    </div>
                  )}
                </div>
              )}

              {/* Tab 1: Decisions Timeline */}
              {activeTab === "timeline" && (
                <div className="space-y-3">
                  <div className="bg-purple-50/70 border border-purple-200/80 rounded-xl p-3 text-xs text-purple-950 leading-relaxed">
                    <strong className="font-bold text-purple-950">⏱️ Regra de Lead Time de 4 Meses: </strong>
                    A grade de Compras na tabela S&OP representa a <strong>CHEGADA física</strong> do contêiner no estoque. A fabricação na China e o frete marítimo devem ser iniciados 4 meses antes da chegada.
                  </div>

                  <div className="space-y-3">
                    {timeline.map((item, idx) => {
                      const isExpanded = expandedPeriod === item.period;
                      return (
                        <div
                          key={idx}
                          className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs transition-all"
                        >
                          <div
                            onClick={() => setExpandedPeriod(isExpanded ? null : item.period)}
                            className="p-3.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50"
                          >
                            <div className="flex items-center gap-3">
                              <div className="w-12 h-12 rounded-xl bg-purple-100 text-purple-900 font-bold text-xs flex flex-col items-center justify-center border border-purple-200 shrink-0 text-center px-1">
                                <span className="text-[10px] text-purple-600 font-medium">Chegada</span>
                                <span className="text-xs font-bold leading-tight">{item.arrival_period || item.period}</span>
                              </div>
                              <div>
                                <h4 className="font-bold text-slate-900 text-xs md:text-sm">{item.action_title}</h4>
                                <div className="flex items-center gap-2 mt-0.5">
                                  {item.order_placement_period && (
                                    <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200/60">
                                      Ordem Fabril: {item.order_placement_period}
                                    </span>
                                  )}
                                  <span className="text-[11px] text-indigo-600 font-medium">
                                    {item.container_allocation}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-3">
                              <div className="text-right">
                                <div className="text-xs font-bold text-slate-800">{item.total_units.toLocaleString("pt-BR")} un</div>
                                <div className="text-[10px] text-slate-400 font-semibold">{item.total_cbm} m³</div>
                              </div>
                              {isExpanded ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="border-t border-slate-100 bg-slate-50/70 p-3.5 space-y-2">
                              <p className="text-xs text-slate-700 bg-white p-2.5 rounded-lg border border-slate-200/70 leading-relaxed">
                                <strong className="text-purple-900 font-bold">💡 Parecer da Nala: </strong>
                                {item.strategic_reason}
                              </p>
                              <div className="flex items-center gap-1.5 flex-wrap pt-1">
                                <span className="text-[10px] text-slate-400 font-semibold">SKUs incluídos no lote:</span>
                                {item.skus_involved.map((s, sIdx) => (
                                  <Badge key={sIdx} variant="outline" className="text-[10px] font-mono bg-white text-slate-700 border-slate-200">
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
                  <h3 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-purple-600" />
                    Células de Chegadas Modificadas pela Nala (Destaque Roxo na Tabela)
                  </h3>

                  <div className="space-y-2.5">
                    {adjustments.map((adj, idx) => (
                      <div
                        key={idx}
                        className="bg-white border border-purple-200 rounded-xl p-3.5 shadow-2xs bg-purple-50/20"
                      >
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <Badge className="bg-purple-600 text-white font-mono text-[10px] px-1.5 py-0">
                                Chegada: {String(adj.month).padStart(2, '0')}/{adj.year}
                              </Badge>
                              {adj.order_placement_period && (
                                <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200/60">
                                  Ordem: {adj.order_placement_period}
                                </span>
                              )}
                              <span className="font-mono text-xs font-bold text-slate-500">SKU {adj.sku}</span>
                            </div>
                            <h4 className="font-bold text-slate-900 text-xs mt-1">{adj.product_name}</h4>
                          </div>

                          <div className="text-right">
                            <div className="flex items-center gap-1 text-xs font-extrabold">
                              <span className="text-slate-400 line-through">{adj.original_purchase_qty} un</span>
                              <ArrowRight className="w-3 h-3 text-purple-600" />
                              <span className="text-purple-700 text-sm">{adj.suggested_purchase_qty} un</span>
                            </div>
                            <span className="text-[10px] font-bold text-emerald-600">(+{adj.diff_qty} un)</span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 bg-white rounded-lg p-2 text-[11px] mb-2 border border-purple-100">
                          <div>
                            <span className="text-slate-400 text-[10px]">Volume CBM: </span>
                            <span className="font-bold text-slate-800">{adj.total_cbm} m³</span>
                          </div>
                          <div>
                            <span className="text-slate-400 text-[10px]">Valor FOB: </span>
                            <span className="font-bold text-emerald-700">US$ {adj.total_fob_usd.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
                          </div>
                        </div>

                        <p className="text-xs text-purple-950/80 leading-relaxed">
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
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                      <Truck className="w-4 h-4 text-indigo-600" />
                      Estufagem de Contêineres 40HC (68 m³)
                    </h3>
                    <Badge className="bg-indigo-100 text-indigo-800 border-indigo-200 text-[10px] font-bold">
                      Padrão 100% High Cube (40HC)
                    </Badge>
                  </div>

                  <div className="bg-indigo-50/70 border border-indigo-200/80 rounded-xl p-3 text-xs text-indigo-900 leading-relaxed">
                    <strong className="font-bold text-indigo-950">📦 Diretriz de Embarque: </strong>
                    A empresa importa exclusivamente contêineres 40HC (68 m³). Todos os lotes sugeridos pela Nala já são 100% estufados com os produtos da família, respeitando o Lead Time de 4 meses da fábrica até o estoque.
                  </div>

                  <div className="space-y-3">
                    {containers.map((cont, idx) => {
                      const numContainersEst = Math.max(1, Math.round(cont.total_cbm / 68));
                      return (
                        <div key={idx} className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
                          <div className="flex items-center justify-between gap-3 mb-2">
                            <div className="flex items-center gap-2">
                              <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-xs">
                                <Boxes className="w-4 h-4" />
                              </div>
                              <div>
                                <h4 className="font-bold text-slate-900 text-xs md:text-sm">{cont.title}</h4>
                                <div className="flex items-center gap-2 mt-0.5">
                                  {cont.order_placement_period && (
                                    <span className="text-[10px] font-bold text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                                      Ordem Fabril: {cont.order_placement_period}
                                    </span>
                                  )}
                                  <span className="text-[11px] text-slate-400">{cont.items_count || cont.skus_involved?.length || 1} SKUs · Fábrica: {cont.supplier}</span>
                                </div>
                              </div>
                            </div>

                            <div className="text-right">
                              <div className="text-xs font-bold text-slate-800">{cont.total_cbm} m³</div>
                              <div className="text-[10px] text-emerald-600 font-bold">
                                {cont.occupancy_pct}% {numContainersEst > 1 ? `de ${numContainersEst}x 40HC` : "de 1x 40HC"}
                              </div>
                            </div>
                          </div>

                          <p className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-200/60 leading-relaxed">
                            <strong className="text-purple-900 font-bold">💡 Justificativa Logística: </strong>
                            {cont.strategic_reason}
                          </p>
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
      size="sm"
      disabled={isLoading}
      className={`h-8 px-3.5 text-xs font-bold shadow-sm rounded-lg gap-1.5 cursor-pointer transition-all border ${
        hasActiveProposal
          ? "bg-purple-700 hover:bg-purple-800 text-white border-purple-400 ring-2 ring-purple-400/50"
          : "bg-gradient-to-r from-purple-700 to-indigo-600 hover:from-purple-800 hover:to-indigo-700 text-white border-purple-400/30"
      }`}
    >
      {isLoading ? (
        <RotateCw className="w-3.5 h-3.5 animate-spin" />
      ) : (
        <Sparkles className="w-3.5 h-3.5 text-purple-200 animate-pulse" />
      )}
      <span>{isLoading ? "Nala Analisando..." : "Consultora Nala"}</span>
      <Badge className="bg-white/20 text-white text-[10px] font-extrabold px-1 py-0 ml-0.5 border-0">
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
    <div className="bg-gradient-to-r from-purple-900 via-indigo-900 to-slate-900 text-white p-3 md:p-3.5 rounded-xl border border-purple-400/40 shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 duration-300">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-purple-500/30 border border-purple-400/40 flex items-center justify-center shrink-0">
          <Sparkles className="w-4 h-4 text-purple-200 animate-pulse" />
        </div>
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs md:text-sm font-bold text-white">
              ✦ Simulação Nala Ativa: <span className="text-purple-300">{macro.total_modifications_count} células modificadas</span> (em roxo)
            </span>
            <Badge className="bg-purple-700/80 text-white text-[10px] font-bold border-0">
              ~{macro.total_containers_40hc}x 40HC ({macro.total_cbm} m³)
            </Badge>
          </div>
          <p className="text-[11px] text-purple-200/80 mt-0.5">
            Total sugerido: {macro.total_suggested_units.toLocaleString("pt-BR")} un · US$ {macro.total_investment_usd.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })} FOB
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 w-full md:w-auto justify-end">
        <Button
          onClick={onOpenDrawer}
          variant="outline"
          size="sm"
          className="min-h-11 md:min-h-0 md:h-7.5 px-3 bg-white/10 hover:bg-white/20 text-white border-white/20 text-xs font-semibold cursor-pointer backdrop-blur-sm"
        >
          <Info className="w-3.5 h-3.5 mr-1" />
          Ver Relatório
        </Button>

        <Button
          onClick={onAccept}
          size="sm"
          className="min-h-11 md:min-h-0 md:h-7.5 px-3.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md cursor-pointer gap-1"
        >
          <Check className="w-3.5 h-3.5" />
          <span>Aceitar Sugestões</span>
        </Button>

        <Button
          onClick={onReject}
          variant="ghost"
          size="sm"
          className="min-h-11 md:min-h-0 md:h-7.5 px-2 text-purple-200 hover:text-white hover:bg-white/10 text-xs cursor-pointer"
          title="Descartar proposta da Nala e voltar aos números originais"
        >
          <X className="w-3.5 h-3.5 mr-1" />
          Descartar
        </Button>
      </div>
    </div>
  );
}
