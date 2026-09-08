"use client";

import React, { useState } from "react";
import {
  Sparkles,
  Layout,
  PanelRightClose,
  Maximize2,
  CheckCircle2,
  TrendingUp,
  AlertTriangle,
  Play,
  ArrowRight,
  ExternalLink,
  Info,
  Calendar as CalendarIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { GuilherminaSheetModal } from "@/components/modules/marketing/sandbox/GuilherminaSheetModal";
import { GuilherminaDialogModal } from "@/components/modules/marketing/sandbox/GuilherminaDialogModal";
import { MOCK_RECOMMENDATIONS } from "@/components/modules/marketing/sandbox/mock-guilhermina-data";
import { cn } from "@/lib/utils";

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
};

export default function MarketingModalSandboxPage() {
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [initialStage, setInitialStage] = useState<"idle" | "running" | "completed">("idle");

  const openSheet = (stage: "idle" | "running" | "completed" = initialStage) => {
    setInitialStage(stage);
    setIsSheetOpen(true);
  };

  const openDialog = (stage: "idle" | "running" | "completed" = initialStage) => {
    setInitialStage(stage);
    setIsDialogOpen(true);
  };

  return (
    <div className="min-h-screen bg-background text-foreground p-6 sm:p-8 flex flex-col gap-6 max-w-7xl mx-auto">
      {/* ── Page Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border">
        <div>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium mb-1">
            <span>Marketing</span>
            <span>↳</span>
            <span>Central de ADS</span>
            <span>↳</span>
            <span className="text-foreground font-semibold">Sandbox de Comparação de Modais</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground font-display flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-primary" />
            Padronização Visual: Guilhermina IA
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Ambiente de testes para comparar o novo visual padronizado em formato de <strong>Gaveta Lateral (Sheet)</strong> vs. <strong>Modal Centralizado (Dialog)</strong>.
          </p>
        </div>

        {/* Global Stage Selector */}
        <div className="flex items-center gap-1.5 bg-muted/40 p-1.5 rounded-xl border border-border shrink-0">
          <span className="text-xs font-semibold px-2 text-muted-foreground">
            Estado inicial:
          </span>
          <button
            type="button"
            onClick={() => setInitialStage("idle")}
            className={cn(
              "px-2.5 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer",
              initialStage === "idle"
                ? "bg-card text-foreground shadow-2xs border border-border"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Idle (Seleção de Data)
          </button>
          <button
            type="button"
            onClick={() => setInitialStage("running")}
            className={cn(
              "px-2.5 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer",
              initialStage === "running"
                ? "bg-card text-foreground shadow-2xs border border-border"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Running (Execução)
          </button>
          <button
            type="button"
            onClick={() => setInitialStage("completed")}
            className={cn(
              "px-2.5 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer",
              initialStage === "completed"
                ? "bg-card text-foreground shadow-2xs border border-border"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Completed (Sugestões)
          </button>
        </div>
      </div>

      {/* ── Comparison Showcase Cards ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* CARD A: Opção A - Gaveta Lateral (Sheet) */}
        <div className="rounded-2xl border-2 border-primary/40 bg-card p-6 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between relative overflow-hidden">
          <div className="absolute -top-12 -right-12 w-36 h-36 bg-primary/10 rounded-full blur-2xl pointer-events-none" />

          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20 flex items-center gap-1.5">
                <PanelRightClose className="w-3.5 h-3.5" />
                Opção A: Gaveta Lateral à Direita (Sheet)
              </span>
              <span className="text-[11px] font-mono text-muted-foreground">
                Padrão Lançamentos / Compras
              </span>
            </div>

            <h3 className="text-lg font-bold text-foreground font-display">
              Deslizamento Lateral à Direita
            </h3>
            <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
              Abre deslizando da borda direita da tela, idêntico aos modais de Lançamentos Financeiros, Detalhes de Tarefas e Pesquisa de Importação.
            </p>

            {/* Pontos Positivos */}
            <ul className="mt-4 space-y-2 text-xs text-foreground/90">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />
                <span><strong>Consistência 100%:</strong> Unifica toda a navegação de painéis da aplicação no mesmo padrão.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />
                <span><strong>Visibilidade de Fundo:</strong> Permite visualizar a tabela de campanhas e métricas ao fundo simultaneamente.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />
                <span><strong>Ergonomia de Leitura:</strong> Altura total da tela (100vh) ideal para rolar a lista de sugestões e logs.</span>
              </li>
            </ul>
          </div>

          <div className="pt-6 mt-6 border-t border-border flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span>Largura:</span>
              <strong className="font-mono text-foreground">max-w-3xl (768px)</strong>
            </div>

            <Button
              onClick={() => openSheet()}
              className="h-9 px-4 gap-2 text-xs font-semibold bg-foreground hover:bg-foreground/90 text-background rounded-lg shadow-sm cursor-pointer"
            >
              <PanelRightClose className="w-4 h-4" />
              Abrir Gaveta Lateral (Sheet)
            </Button>
          </div>
        </div>

        {/* CARD B: Opção B - Modal Centralizado (Dialog) */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between relative overflow-hidden">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-muted text-foreground border border-border flex items-center gap-1.5">
                <Maximize2 className="w-3.5 h-3.5" />
                Opção B: Modal Centralizado (Dialog)
              </span>
              <span className="text-[11px] font-mono text-muted-foreground">
                Casca Unificada Pareto
              </span>
            </div>

            <h3 className="text-lg font-bold text-foreground font-display">
              Janela Central com Superfície Única
            </h3>
            <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
              Mantém a abertura no centro da viewport, porém substitui o antigo visual &quot;card-dentro-de-card&quot; por uma superfície única elegante e limpa.
            </p>

            {/* Pontos Positivos */}
            <ul className="mt-4 space-y-2 text-xs text-foreground/90">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-blue-500 mt-0.5 shrink-0" />
                <span><strong>Foco & Atenção Total:</strong> Modal centralizado com backdrop escuro, ideal para momentos de decisão crítica.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-blue-500 mt-0.5 shrink-0" />
                <span><strong>Eliminação do Efeito Duplo:</strong> Sem margens estranhas ou cantos duplicados arredondados.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-blue-500 mt-0.5 shrink-0" />
                <span><strong>Amplo Espaço Horizontal:</strong> Permite colunas e tabelas panorâmicas centralizadas.</span>
              </li>
            </ul>
          </div>

          <div className="pt-6 mt-6 border-t border-border flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span>Dimensões:</span>
              <strong className="font-mono text-foreground">max-w-4xl (896px) · 85vh</strong>
            </div>

            <Button
              variant="outline"
              onClick={() => openDialog()}
              className="h-9 px-4 gap-2 text-xs font-semibold bg-card border-border hover:bg-muted/50 rounded-lg shadow-2xs cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" />
              Abrir Modal Centralizado (Dialog)
            </Button>
          </div>
        </div>
      </div>

      {/* ── Contextual Background Data Table (Mock Central de Ads) ── */}
      <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-2xs mt-2">
        <div className="p-4 border-b border-border bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <Layout className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Tabela de Campanhas Ativas (Conta Hipotética)
              </h3>
              <p className="text-xs text-muted-foreground">
                Dados hipotéticos utilizados para alimentar as sugestões da Guilhermina IA nesta demonstração.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => openSheet("completed")}
              className="h-8 text-xs font-semibold gap-1.5 bg-card border-border hover:bg-muted/50 rounded-lg cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-primary" />
              Ver Sugestões na Gaveta
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => openDialog("completed")}
              className="h-8 text-xs font-semibold gap-1.5 bg-card border-border hover:bg-muted/50 rounded-lg cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-primary" />
              Ver Sugestões no Dialog
            </Button>
          </div>
        </div>

        {/* Tabela de Produtos */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-muted/30 border-b border-border text-[11px] font-semibold text-muted-foreground uppercase tracking-wider font-mono">
              <tr>
                <th className="px-4 py-3">Produto / SKU</th>
                <th className="px-4 py-3 text-center">Decisão Atual</th>
                <th className="px-4 py-3 text-right">Investimento</th>
                <th className="px-4 py-3 text-right">Pedidos</th>
                <th className="px-4 py-3 text-right">ACOS</th>
                <th className="px-4 py-3 text-right">TACOS</th>
                <th className="px-4 py-3 text-right">Receita Ads</th>
                <th className="px-4 py-3 text-center">Sugestão IA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {MOCK_RECOMMENDATIONS.map((rec) => (
                <tr key={rec.id} className="hover:bg-muted/20 transition-colors">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-foreground">{rec.name}</div>
                    <div className="font-mono text-[10px] text-muted-foreground">SKU: {rec.sku}</div>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-medium border border-border bg-muted/60 text-muted-foreground">
                      {rec.currentDecision}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-medium text-foreground tabular-nums">
                    {formatCurrency(rec.spend)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-foreground tabular-nums">
                    {rec.orders}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-primary">
                    {rec.acos.toFixed(1)}%
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {rec.tacos.toFixed(1)}%
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-muted-foreground tabular-nums">
                    {formatCurrency(rec.revenue)}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span
                      className={cn(
                        "inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border shadow-2xs",
                        rec.suggestedDecision === "Escalar" && "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
                        rec.suggestedDecision === "Aumentar" && "bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/30",
                        rec.suggestedDecision === "Manter" && "bg-muted text-muted-foreground border-border",
                        rec.suggestedDecision === "Reduzir" && "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30",
                        rec.suggestedDecision === "Pausar" && "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30"
                      )}
                    >
                      {rec.suggestedDecision}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Modais Renderizados ── */}
      <GuilherminaSheetModal
        open={isSheetOpen}
        onOpenChange={setIsSheetOpen}
        initialStage={initialStage}
      />

      <GuilherminaDialogModal
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        initialStage={initialStage}
      />
    </div>
  );
}
