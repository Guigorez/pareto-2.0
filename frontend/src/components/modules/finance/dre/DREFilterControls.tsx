"use client";

import React from "react";
import {
  Search,
  Eye,
  EyeOff,
  Download,
  Printer,
  Calendar,
  Layers,
  Sparkles,
  ShieldAlert,
  Settings2,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { DREViewMode, DREDensity, DRETaxesMode } from "@/types/dre";

interface DREFilterControlsProps {
  year: number;
  onYearChange: (year: number) => void;
  selectedMonth: number | "all";
  onMonthChange: (month: number | "all") => void;
  viewMode: DREViewMode;
  onViewModeChange: (mode: DREViewMode) => void;
  density: DREDensity;
  onDensityChange: (density: DREDensity) => void;
  taxesMode: DRETaxesMode;
  onTaxesModeChange: (mode: DRETaxesMode) => void;
  searchTerm: string;
  onSearchTermChange: (term: string) => void;
  onExportCSV: () => void;
  onPrintReport: () => void;
  onOpenClosingModal: () => void;
  onOpenSubcategoriesModal: () => void;
}

export function DREFilterControls({
  year,
  onYearChange,
  selectedMonth,
  onMonthChange,
  viewMode,
  onViewModeChange,
  density,
  onDensityChange,
  taxesMode,
  onTaxesModeChange,
  searchTerm,
  onSearchTermChange,
  onExportCSV,
  onPrintReport,
  onOpenClosingModal,
  onOpenSubcategoriesModal,
}: DREFilterControlsProps) {
  const months = [
    { value: "all", label: "Ano Completo (Consolidado)" },
    { value: 1, label: "Janeiro" },
    { value: 2, label: "Fevereiro" },
    { value: 3, label: "Março" },
    { value: 4, label: "Abril" },
    { value: 5, label: "Maio" },
    { value: 6, label: "Junho" },
    { value: 7, label: "Julho" },
    { value: 8, label: "Agosto" },
    { value: 9, label: "Setembro" },
    { value: 10, label: "Outubro" },
    { value: 11, label: "Novembro" },
    { value: 12, label: "Dezembro" },
  ];

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 p-3 sm:p-4 rounded-lg border border-border bg-card mb-6 shadow-sm">
      {/* Esquerda: Filtros de Ano, Mês e Busca */}
      <div className="flex items-center gap-2.5 flex-wrap">
        {/* Seletor de Ano */}
        <div className="flex items-center rounded-lg border border-border bg-muted/40 p-1 text-xs h-9">
          {[2026, 2025, 2024].map((y) => (
            <button
              key={y}
              type="button"
              onClick={() => onYearChange(y)}
              className={cn(
                "h-full px-2.5 rounded-md font-mono transition-all cursor-pointer",
                year === y
                  ? "bg-card text-foreground font-semibold shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {y}
            </button>
          ))}
        </div>

        {/* Seletor de Mês ou Ano Completo */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="h-9 text-xs font-medium border-border gap-1.5"
            >
              <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
              <span>
                {selectedMonth === "all"
                  ? "Ano Completo"
                  : months.find((m) => m.value === selectedMonth)?.label}
              </span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-48">
            <DropdownMenuLabel className="text-[11px] text-muted-foreground">
              Período de Análise
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {months.map((m) => (
              <DropdownMenuItem
                key={m.value}
                onClick={() => onMonthChange(m.value as any)}
                className={cn(
                  "text-xs cursor-pointer",
                  selectedMonth === m.value && "font-semibold bg-accent"
                )}
              >
                {m.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Seletor de Fonte: Realizado vs Planejado vs Comparativo */}
        <div className="flex items-center rounded-lg border border-border bg-muted/40 p-1 text-xs h-9">
          <button
            type="button"
            onClick={() => onViewModeChange("realized")}
            className={cn(
              "h-full px-2.5 rounded-md transition-all cursor-pointer flex items-center gap-1.5",
              viewMode === "realized"
                ? "bg-card text-foreground font-medium shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
            title="Exibir dados realizados do ERP/Financeiro"
          >
            <Layers className="w-3 h-3 text-emerald-500" />
            <span>Realizado</span>
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange("planned")}
            className={cn(
              "h-full px-2.5 rounded-md transition-all cursor-pointer flex items-center gap-1.5",
              viewMode === "planned"
                ? "bg-card text-foreground font-medium shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
            title="Exibir metas e planejamento S&OP"
          >
            <Sparkles className="w-3 h-3 text-blue-500" />
            <span>Planejado</span>
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange("variance")}
            className={cn(
              "h-full px-2.5 rounded-md transition-all cursor-pointer flex items-center gap-1.5",
              viewMode === "variance"
                ? "bg-card text-foreground font-medium shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
            title="Comparativo Real vs Planejado com desvios"
          >
            <span>Real vs Orçado</span>
          </button>
        </div>

        {/* Alternador Sintética vs Analítica */}
        <div className="flex items-center rounded-lg border border-border bg-muted/40 p-1 text-xs h-9">
          <button
            type="button"
            onClick={() => onDensityChange("synthetic")}
            className={cn(
              "h-full px-2.5 rounded-md transition-all cursor-pointer flex items-center gap-1.5",
              density === "synthetic"
                ? "bg-card text-foreground font-medium shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
            title="Visão resumida com totais consolidados"
          >
            <EyeOff className="w-3 h-3 text-zinc-400" />
            <span>Sintética</span>
          </button>
          <button
            type="button"
            onClick={() => onDensityChange("analytical")}
            className={cn(
              "h-full px-2.5 rounded-md transition-all cursor-pointer flex items-center gap-1.5",
              density === "analytical"
                ? "bg-card text-foreground font-medium shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
            title="Visão analítica detalhada com deduções, comissões, fretes e semanas abertas"
          >
            <Eye className="w-3 h-3 text-zinc-400" />
            <span>Analítica</span>
          </button>
        </div>

        {/* Busca textual */}
        <div className="relative w-56">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchTerm}
            onChange={(e) => onSearchTermChange(e.target.value)}
            placeholder="Buscar conta ou despesa..."
            className="h-9 pl-8 text-xs bg-card border-border rounded-md placeholder:text-muted-foreground"
          />
        </div>
      </div>

      {/* Direita: Ações, Configurações de Impostos, Governança e Exportação */}
      <div className="flex items-center gap-2 flex-wrap">
        {/* Menu de Impostos */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="h-9 text-xs border-border gap-1.5"
              title="Regime de apuração de impostos"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
              <span>
                Impostos:{" "}
                <strong className="capitalize">
                  {taxesMode === "auto"
                    ? "Auto"
                    : taxesMode === "estimated"
                    ? "Estimado"
                    : "Real"}
                </strong>
              </span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48 text-xs">
            <DropdownMenuLabel>Regime Tributário</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => onTaxesModeChange("auto")}
              className={cn(taxesMode === "auto" && "font-semibold bg-accent")}
            >
              Automático (Efetivo se pago / Alíquota)
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => onTaxesModeChange("estimated")}
              className={cn(taxesMode === "estimated" && "font-semibold bg-accent")}
            >
              Estimado (Alíquota fiscal configurada)
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => onTaxesModeChange("actual")}
              className={cn(taxesMode === "actual" && "font-semibold bg-accent")}
            >
              Real (Apenas DAS/impostos pagos)
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Gerenciar Plano de Subcategorias DRE */}
        <Button
          variant="outline"
          size="sm"
          onClick={onOpenSubcategoriesModal}
          className="h-9 text-xs border-border gap-1.5"
          title="Parametrizar plano de contas e subcategorias do DRE"
        >
          <Settings2 className="w-3.5 h-3.5 text-muted-foreground" />
          <span>Contas DRE</span>
        </Button>

        {/* Governança e Fechamento Mensal */}
        <Button
          variant="outline"
          size="sm"
          onClick={onOpenClosingModal}
          className="h-9 text-xs border-border gap-1.5 bg-muted/20"
        >
          <span>Fechamento Mensal</span>
        </Button>

        {/* Exportações */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="default"
              size="sm"
              className="h-9 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44 text-xs">
            <DropdownMenuItem onClick={onExportCSV} className="cursor-pointer gap-2">
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              Exportar CSV / Excel
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onPrintReport} className="cursor-pointer gap-2">
              <Printer className="w-3.5 h-3.5 text-blue-600" />
              Imprimir / Salvar PDF
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
