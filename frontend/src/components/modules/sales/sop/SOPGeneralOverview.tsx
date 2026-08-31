"use client";

import React, { useState } from "react";
import Link from "next/link";
import { 
  FileSpreadsheet, Sparkles, Layers, DollarSign, 
  ArrowUpRight, ArrowDownRight, TrendingUp, Percent
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CockpitDREMatrixView } from "./sandbox-visao-geral/CockpitDREMatrixView";

export function SOPGeneralOverview() {
  return (
    <div className="space-y-4">
      {/* HEADER BANNER COM ACESSO AO SANDBOX */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-muted/40 border border-border rounded-xl shadow-2xs">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-primary" />
            <h2 className="text-sm font-bold text-foreground font-display">
              Visão Geral Executiva: DRE Mês a Mês & Motor Semanal de Saques FIFO
            </h2>
            <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20 text-[10px] font-semibold">
              Oficial 2026
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Demonstrativo consolidado de faturamento, margem de contribuição, CMV e fluxo semanal de saques e despesas.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link href="/vendas/planejamento/sandbox-visao-geral">
            <Button
              variant="outline"
              size="sm"
              className="h-8 px-3 text-xs font-semibold bg-indigo-500/10 border-indigo-500/30 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 gap-1.5 shadow-2xs rounded-lg cursor-pointer"
            >
              🧪 Abrir Sandbox Visão Geral (3 Telas)
            </Button>
          </Link>
        </div>
      </div>

      {/* RENDER MASTER COCKPIT DRE MATRIX COM OS MOTORES DE SAQUES E DESPESAS */}
      <CockpitDREMatrixView />
    </div>
  );
}
