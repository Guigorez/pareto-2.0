"use client";

import React, { useState } from "react";
import Link from "next/link";
import { 
  DollarSign, Ship, FileSpreadsheet, Sparkles, 
  ArrowLeft, RefreshCw, Layers, ShieldCheck, ShieldAlert, Check, Lightbulb
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CockpitWeeklyCashFlow } from "./CockpitWeeklyCashFlow";
import { CashLiquidityRadarView } from "./CashLiquidityRadarView";
import { TreasuryCashFlowPlanner } from "./TreasuryCashFlowPlanner";

export function CashFlowSandboxHost() {
  const [activeTab, setActiveTab] = useState<"cockpit" | "radar" | "treasury">("cockpit");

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
            <Badge variant="outline" className="bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20 text-xs font-semibold px-2 py-0.5">
              🧪 Laboratório Sandbox: 100% Fluxo de Caixa
            </Badge>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-foreground font-display flex items-center gap-2">
            Modelos de Fluxo de Caixa, Liquidez & Tesouraria 2026
          </h1>
          <p className="text-xs text-muted-foreground">
            Explore e compare as 3 visões criadas exclusivamente para planejar entradas, saídas, déficit, superávit e saldo bancário.
          </p>
        </div>

        {/* NALA COPILOT BANNER CALLOUT */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 p-2 px-3 rounded-xl bg-primary/10 border border-primary/20 text-xs text-primary font-medium shadow-2xs">
            <Sparkles className="w-4 h-4 text-primary animate-pulse shrink-0" />
            <span>Nala AI: Foco 100% em Fluxo de Caixa & Previsão de Rombos</span>
          </div>
        </div>
      </div>

      {/* TABS SWITCHER (3 TELAS DE FLUXO DE CAIXA PURO) */}
      <div className="flex items-center gap-2 border-b border-border pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab("cockpit")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === "cockpit"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          <DollarSign className="w-3.5 h-3.5" />
          <span>Visão 1: Cockpit Semanal da Planilha (Matriz Mestre)</span>
        </button>

        <button
          onClick={() => setActiveTab("radar")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === "radar"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
          <span>Visão 2: Radar de Liquidez & Análise de Déficit/Superávit</span>
          <Badge variant="outline" className={`text-[10px] px-1 py-0 ${activeTab === "radar" ? "bg-white/20 text-white border-transparent" : "bg-amber-500/20 text-amber-600 border-amber-500/30"}`}>
            Nova ★
          </Badge>
        </button>

        <button
          onClick={() => setActiveTab("treasury")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === "treasury"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          <Layers className="w-3.5 h-3.5 text-indigo-400" />
          <span>Visão 3: Tesouraria & Fluxo de Caixa Direto</span>
          <Badge variant="outline" className={`text-[10px] px-1 py-0 ${activeTab === "treasury" ? "bg-white/20 text-white border-transparent" : "bg-indigo-500/20 text-indigo-600 border-indigo-500/30"}`}>
            100% Caixa
          </Badge>
        </button>
      </div>

      {/* RENDER ACTIVE TAB */}
      <div className="pt-2">
        {activeTab === "cockpit" && <CockpitWeeklyCashFlow />}
        {activeTab === "radar" && <CashLiquidityRadarView />}
        {activeTab === "treasury" && <TreasuryCashFlowPlanner />}
      </div>
    </div>
  );
}
