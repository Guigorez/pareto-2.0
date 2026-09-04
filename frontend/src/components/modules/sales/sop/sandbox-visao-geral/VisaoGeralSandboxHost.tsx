"use client";

import React, { useState } from "react";
import Link from "next/link";
import { 
  ArrowLeft, FileSpreadsheet, BarChart2, PieChart, 
  Sparkles, Layers, DollarSign, Target, Percent 
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CockpitDREMatrixView } from "./CockpitDREMatrixView";
import { MetaVsRealVarianceView } from "./MetaVsRealVarianceView";
import { WaterfallMarginUnitEconomicsView } from "./WaterfallMarginUnitEconomicsView";

export function VisaoGeralSandboxHost() {
  const [activeTab, setActiveTab] = useState<"cockpit" | "variance" | "waterfall">("cockpit");

  return (
    <div className="space-y-4 pb-12">
      {/* TOP HEADER COM BADGES E NAVEGAÇÃO */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-border pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Link href="/vendas/planejamento">
              <Button variant="ghost" size="sm" className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground cursor-pointer">
                <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao S&OP
              </Button>
            </Link>
            <Badge variant="outline" className="bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20 text-xs font-semibold px-2 py-0.5">
              🧪 Laboratório Sandbox: Visão Geral (DRE & Rentabilidade)
            </Badge>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-foreground font-display flex items-center gap-2">
            Modelos de Visão Geral, DRE Mês a Mês & Análise de Margens 2026
          </h1>
          <p className="text-xs text-muted-foreground">
            Compare os 3 conceitos visuais para a aba &quot;Visão Geral&quot;: DRE clássico da planilha, Radar de performance Meta x Real e Cascata de Unit Economics.
          </p>
        </div>

        {/* NALA COPILOT BANNER CALLOUT */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 p-2 px-3 rounded-xl bg-primary/10 border border-primary/20 text-xs text-primary font-medium shadow-2xs">
            <Sparkles className="w-4 h-4 text-primary animate-pulse shrink-0" />
            <span>Nala AI: Monitorando DRE, Margens e Saques FIFO</span>
          </div>
        </div>
      </div>

      {/* TABS SWITCHER (3 TELAS DE VISÃO GERAL) */}
      <div className="flex items-center gap-2 border-b border-border pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab("cockpit")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === "cockpit"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          <span>Visão 1: Cockpit DRE Clássico da Planilha (Matriz Mês a Mês)</span>
        </button>

        <button
          onClick={() => setActiveTab("variance")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === "variance"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          <Target className="w-3.5 h-3.5 text-emerald-400" />
          <span>Visão 2: Radar de Performance (Meta vs Realizado + Variância)</span>
          <Badge variant="outline" className={`text-[10px] px-1 py-0 ${activeTab === "variance" ? "bg-white/20 text-white border-transparent" : "bg-emerald-500/20 text-emerald-600 border-emerald-500/30"}`}>
            Auditoria ★
          </Badge>
        </button>

        <button
          onClick={() => setActiveTab("waterfall")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === "waterfall"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          <PieChart className="w-3.5 h-3.5 text-indigo-400" />
          <span>Visão 3: Unit Economics & Cascata de Margem (Waterfall)</span>
          <Badge variant="outline" className={`text-[10px] px-1 py-0 ${activeTab === "waterfall" ? "bg-white/20 text-white border-transparent" : "bg-indigo-500/20 text-indigo-600 border-indigo-500/30"}`}>
            Rentabilidade
          </Badge>
        </button>
      </div>

      {/* RENDER ACTIVE TAB */}
      <div className="pt-2">
        {activeTab === "cockpit" && <CockpitDREMatrixView />}
        {activeTab === "variance" && <MetaVsRealVarianceView />}
        {activeTab === "waterfall" && <WaterfallMarginUnitEconomicsView />}
      </div>
    </div>
  );
}
