"use client";

import React, { useState, useEffect } from "react";
import api from "@/services/api";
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
  X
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
import { toast } from "sonner";

export interface ContainerItemBreakdown {
  sku: string;
  name: string;
  quantity: number;
  cbm: number;
  share_pct: number;
  unit_fob_usd: number;
  total_fob_usd: number;
}

export interface ContainerProposal {
  container_id: string;
  title: string;
  strategy: "FULL_MONOPRODUTO" | "MIX_COMPARTILHADO" | string;
  supplier: string;
  container_type: string;
  total_cbm: number;
  occupancy_pct: number;
  cbm_free: number;
  items_breakdown: ContainerItemBreakdown[];
  strategic_reason: string;
}

export interface SkuRecommendation {
  sku: string;
  product_name: string;
  supplier: string;
  current_stock: number;
  coverage_days: number;
  coverage_with_incoming_days: number;
  suggested_order_qty: number;
  suggested_cbm: number;
  container_strategy: string;
  badge_type: "danger" | "warning" | "positive" | "neutral";
  action_command: string;
  detailed_rationale: string;
}

export interface NalaPlanningReport {
  macro: {
    headline: string;
    urgency_level: "critica" | "alta" | "moderada" | "equilibrada";
    executive_summary: string;
    total_containers_40hc: number;
    total_suggested_units: number;
    total_investment_usd: number;
  };
  container_proposals: ContainerProposal[];
  sku_recommendations: Record<string, SkuRecommendation>;
  metadata?: {
    is_cached: boolean;
    generated_at: string;
  };
}

interface NalaPlanningDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function NalaPlanningDrawer({ open, onOpenChange }: NalaPlanningDrawerProps) {
  const [data, setData] = useState<NalaPlanningReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [expandedContainer, setExpandedContainer] = useState<string | null>(null);
  const [filterStrategy, setFilterStrategy] = useState<string>("all");

  const fetchPlanningAnalysis = async (forceRefresh: boolean = false) => {
    setLoading(true);
    try {
      const res = await api.get("/nala/planning/analysis", {
        params: { force_refresh: forceRefresh },
      });
      setData(res.data);
      if (res.data?.container_proposals?.length > 0 && !expandedContainer) {
        setExpandedContainer(res.data.container_proposals[0].container_id);
      }
      if (forceRefresh) {
        toast.success("Novo diagnóstico de planejamento gerado pela Nala!");
      }
    } catch (err) {
      console.error("Erro ao carregar análise da Nala:", err);
      toast.error("Não foi possível carregar o diagnóstico de planejamento.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && !data) {
      fetchPlanningAnalysis(false);
    }
  }, [open, data]);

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

  const skuList = data ? Object.values(data.sku_recommendations || {}) : [];
  const filteredSkus = skuList.filter((s) => {
    if (filterStrategy === "all") return true;
    if (filterStrategy === "full") return s.container_strategy.toLowerCase().includes("full");
    if (filterStrategy === "mix") return s.container_strategy.toLowerCase().includes("compartilhado") || s.container_strategy.toLowerCase().includes("mix");
    if (filterStrategy === "healthy") return s.container_strategy.toLowerCase().includes("suficiente") || s.container_strategy.toLowerCase().includes("confortável");
    return true;
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent 
        side="right" 
        className="w-full sm:max-w-xl md:max-w-2xl lg:max-w-3xl p-0 flex flex-col h-full bg-slate-50 overflow-hidden border-l border-purple-200/80 shadow-2xl"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-purple-950 via-indigo-950 to-slate-950 text-white p-5 shrink-0 border-b border-purple-800/40">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-purple-500 to-indigo-500 flex items-center justify-center text-white shadow-lg shadow-purple-500/30">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base md:text-lg font-bold text-white">Nala AI · Consultora S&OP</h2>
                  {data && getUrgencyBadge(data.macro.urgency_level)}
                </div>
                <p className="text-xs text-purple-200/80">
                  Otimização de Contêineres (Full vs Compartilhado) e Reposição China
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => fetchPlanningAnalysis(true)}
                disabled={loading}
                className="h-8 px-2.5 text-xs bg-white/10 hover:bg-white/20 text-white border-white/20 font-semibold backdrop-blur-sm"
              >
                <RotateCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
                {loading ? "..." : "Recalcular"}
              </Button>
            </div>
          </div>

          {/* KPI Bar */}
          {data && (
            <div className="grid grid-cols-3 gap-2.5 mt-4 pt-3 border-t border-white/10">
              <div className="bg-white/5 backdrop-blur-sm rounded-lg p-2.5 border border-white/10">
                <div className="text-[10px] text-purple-200 font-medium">Contêineres 40HC</div>
                <div className="text-base font-extrabold text-white">~{data.macro.total_containers_40hc}</div>
              </div>
              <div className="bg-white/5 backdrop-blur-sm rounded-lg p-2.5 border border-white/10">
                <div className="text-[10px] text-purple-200 font-medium">Qtd Sugerida</div>
                <div className="text-base font-extrabold text-white">
                  {data.macro.total_suggested_units.toLocaleString("pt-BR")} <span className="text-[10px] font-normal text-purple-300">un</span>
                </div>
              </div>
              <div className="bg-white/5 backdrop-blur-sm rounded-lg p-2.5 border border-white/10">
                <div className="text-[10px] text-purple-200 font-medium">Investimento FOB</div>
                <div className="text-base font-extrabold text-emerald-400">
                  US$ {data.macro.total_investment_usd.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5">
          {loading && !data ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-400">
              <RotateCw className="w-8 h-8 animate-spin text-purple-600" />
              <span className="text-sm font-semibold text-slate-600">Nala calculando cubagens e contêineres...</span>
            </div>
          ) : data ? (
            <>
              {/* Executive Summary */}
              <div className="bg-purple-50 border-l-4 border-purple-600 rounded-r-xl p-4 shadow-2xs">
                <div className="font-bold text-purple-950 text-sm flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-purple-600 shrink-0" />
                  {data.macro.headline}
                </div>
                <p className="text-xs text-purple-900/90 mt-1.5 leading-relaxed">
                  {data.macro.executive_summary}
                </p>
                {data.metadata?.generated_at && (
                  <div className="text-[10px] text-purple-600/70 mt-2 font-medium">
                    Análise gerada em {data.metadata.generated_at}
                  </div>
                )}
              </div>

              {/* Container Proposals */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-indigo-600" />
                    Plano de Embarque ({data.container_proposals.length} Contêineres)
                  </h3>
                </div>

                {data.container_proposals.map((cont) => {
                  const isFull = cont.strategy.includes("FULL");
                  const isExpanded = expandedContainer === cont.container_id;

                  return (
                    <div
                      key={cont.container_id}
                      className={`bg-white border rounded-xl overflow-hidden shadow-2xs transition-all ${
                        isExpanded ? "border-purple-300 ring-1 ring-purple-200" : "border-slate-200"
                      }`}
                    >
                      <div
                        className="p-3.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50 transition-colors"
                        onClick={() => setExpandedContainer(isExpanded ? null : cont.container_id)}
                      >
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs ${
                              isFull
                                ? "bg-emerald-600 text-white"
                                : "bg-indigo-600 text-white"
                            }`}
                          >
                            <Boxes className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <h4 className="font-bold text-slate-900 text-xs md:text-sm">{cont.title}</h4>
                              <Badge
                                variant="outline"
                                className={`text-[9px] font-bold px-1.5 py-0 ${
                                  isFull
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                    : "bg-indigo-50 text-indigo-700 border-indigo-200"
                                }`}
                              >
                                {isFull ? "FCL Full" : "Mix"}
                              </Badge>
                            </div>
                            <span className="text-[11px] text-slate-400">
                              {cont.items_breakdown.length} itens · Fornecedor: {cont.supplier}
                            </span>
                          </div>
                        </div>

                        {/* CBM Progress */}
                        <div className="flex items-center gap-3">
                          <div className="text-right">
                            <div className="text-xs font-bold text-slate-800">
                              {cont.total_cbm.toFixed(1)} m³
                            </div>
                            <div className="text-[10px] text-slate-400 font-semibold">
                              {cont.occupancy_pct.toFixed(0)}% ocupado
                            </div>
                          </div>
                          {isExpanded ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="border-t border-slate-100 bg-slate-50/60 p-3.5 space-y-2.5">
                          <p className="text-xs text-slate-600 bg-white p-2.5 rounded-lg border border-slate-200/70 leading-relaxed">
                            <strong className="text-purple-900 font-bold">💡 Parecer Nala: </strong>
                            {cont.strategic_reason}
                          </p>

                          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                            <table className="w-full text-xs text-left">
                              <thead className="bg-slate-100/70 text-slate-600 font-semibold text-[10px] uppercase tracking-wider border-b border-slate-200">
                                <tr>
                                  <th className="py-2 px-2.5">SKU</th>
                                  <th className="py-2 px-2.5">Produto</th>
                                  <th className="py-2 px-2.5 text-right">Qtd</th>
                                  <th className="py-2 px-2.5 text-right">CBM</th>
                                  <th className="py-2 px-2.5 text-right">Total FOB</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 text-slate-700">
                                {cont.items_breakdown.map((item, idx) => (
                                  <tr key={idx} className="hover:bg-slate-50/80">
                                    <td className="py-2 px-2.5 font-mono font-bold text-slate-900">{item.sku}</td>
                                    <td className="py-2 px-2.5 font-medium text-slate-800 truncate max-w-[160px]">{item.name}</td>
                                    <td className="py-2 px-2.5 text-right font-bold text-slate-900">{item.quantity} un</td>
                                    <td className="py-2 px-2.5 text-right font-semibold text-indigo-700">{item.cbm.toFixed(1)} m³</td>
                                    <td className="py-2 px-2.5 text-right font-bold text-emerald-700">
                                      US$ {item.total_fob_usd.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* SKU Breakdown */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-purple-600" />
                    Recomendações por SKU
                  </h3>

                  <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-slate-200 text-[11px] font-semibold">
                    <button
                      onClick={() => setFilterStrategy("all")}
                      className={`px-2 py-0.5 rounded ${filterStrategy === "all" ? "bg-purple-600 text-white" : "text-slate-600"}`}
                    >
                      Todos
                    </button>
                    <button
                      onClick={() => setFilterStrategy("full")}
                      className={`px-2 py-0.5 rounded ${filterStrategy === "full" ? "bg-emerald-600 text-white" : "text-slate-600"}`}
                    >
                      Full
                    </button>
                    <button
                      onClick={() => setFilterStrategy("mix")}
                      className={`px-2 py-0.5 rounded ${filterStrategy === "mix" ? "bg-indigo-600 text-white" : "text-slate-600"}`}
                    >
                      Mix
                    </button>
                    <button
                      onClick={() => setFilterStrategy("healthy")}
                      className={`px-2 py-0.5 rounded ${filterStrategy === "healthy" ? "bg-slate-800 text-white" : "text-slate-600"}`}
                    >
                      Suficiente
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {filteredSkus.map((sku) => {
                    const isRupture = sku.coverage_days < 30;
                    const isFull = sku.container_strategy.toLowerCase().includes("full");
                    const isHealthy = sku.container_strategy.toLowerCase().includes("suficiente") || sku.container_strategy.toLowerCase().includes("confortável");

                    return (
                      <div
                        key={sku.sku}
                        className={`bg-white border rounded-xl p-3.5 shadow-2xs ${
                          isRupture ? "border-rose-200 bg-rose-50/20" : isFull ? "border-emerald-200" : "border-slate-200"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div>
                            <span className="font-mono text-[10px] font-bold text-slate-400">SKU {sku.sku}</span>
                            <h4 className="font-bold text-slate-900 text-xs">{sku.product_name}</h4>
                          </div>
                          <Badge
                            variant="outline"
                            className={`text-[9px] font-bold whitespace-nowrap ${
                              isHealthy
                                ? "bg-slate-100 text-slate-600 border-slate-200"
                                : isFull
                                ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                                : isRupture
                                ? "bg-rose-50 text-rose-700 border-rose-300"
                                : "bg-indigo-50 text-indigo-700 border-indigo-200"
                            }`}
                          >
                            {sku.container_strategy}
                          </Badge>
                        </div>

                        <div className="grid grid-cols-3 gap-2 bg-slate-50 rounded-lg p-2 text-[11px] mb-2 border border-slate-100">
                          <div>
                            <div className="text-[9px] text-slate-400">Estoque</div>
                            <div className="font-bold text-slate-800">{sku.current_stock} un</div>
                          </div>
                          <div>
                            <div className="text-[9px] text-slate-400">Cobertura</div>
                            <div className={`font-bold ${isRupture ? "text-rose-600" : "text-slate-800"}`}>
                              {sku.coverage_days}d
                            </div>
                          </div>
                          <div>
                            <div className="text-[9px] text-slate-400">Sugestão</div>
                            <div className="font-bold text-purple-700">
                              {sku.suggested_order_qty > 0 ? `${sku.suggested_order_qty} un` : "0 un"}
                            </div>
                          </div>
                        </div>

                        <p className="text-xs text-slate-600 leading-relaxed mb-2">
                          {sku.detailed_rationale}
                        </p>

                        <div className="pt-2 border-t border-slate-100 text-xs font-bold text-slate-800 flex items-center gap-1.5">
                          <Zap className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                          {sku.action_command}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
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
export function NalaPlanningTriggerButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      onClick={onClick}
      size="sm"
      className="h-8 px-3.5 text-xs font-bold bg-gradient-to-r from-purple-700 to-indigo-600 hover:from-purple-800 hover:to-indigo-700 text-white shadow-sm rounded-lg gap-1.5 cursor-pointer transition-all border border-purple-400/30"
    >
      <Sparkles className="w-3.5 h-3.5 text-purple-200 animate-pulse" />
      <span>Consultora Nala</span>
      <Badge className="bg-white/20 text-white text-[10px] font-extrabold px-1 py-0 ml-0.5 border-0">
        AI
      </Badge>
    </Button>
  );
}
