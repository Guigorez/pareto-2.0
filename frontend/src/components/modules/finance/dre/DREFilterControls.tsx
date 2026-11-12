"use client";

import React from "react";
import {
  Eye,
  EyeOff,
  Download,
  Printer,
  Calendar,
  Layers,
  Target,
  ShieldAlert,
  Settings2,
} from "lucide-react";
import { SearchInput } from "@/components/ui/search-input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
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
  const months: Array<{ value: number | "all"; label: string }> = [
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
    <div className="card-surface-elevated flex flex-wrap items-center justify-between gap-3 p-3 sm:p-4 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] mb-6 shadow-xs">
      {/* Esquerda: Filtros de Ano, Mês e Busca */}
      <div className="flex items-center gap-2.5 flex-wrap">
        {/* Seletor de Ano */}
        <SegmentedControl
          size="sm"
          layoutId="dre-year-seg"
          value={String(year)}
          onChange={(val) => onYearChange(Number(val))}
          items={[
            { id: "2026", label: "2026" },
            { id: "2025", label: "2025" },
            { id: "2024", label: "2024" },
          ]}
        />

        {/* Seletor de Mês ou Ano Completo */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="h-9 text-xs gap-1.5"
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
            <DropdownMenuLabel>
              Período de Análise
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {months.map((m) => (
              <DropdownMenuItem
                key={m.value}
                selected={selectedMonth === m.value}
                onClick={() => onMonthChange(m.value)}
              >
                {m.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Seletor de Fonte: Realizado vs Planejado vs Comparativo */}
        <SegmentedControl<DREViewMode>
          size="sm"
          layoutId="dre-view-seg"
          value={viewMode}
          onChange={onViewModeChange}
          items={[
            { id: "realized", label: "Realizado", icon: Layers },
            { id: "planned", label: "Planejado", icon: Target },
            { id: "variance", label: "Real vs Orçado" },
          ]}
        />

        {/* Alternador Sintética vs Analítica */}
        <SegmentedControl<DREDensity>
          size="sm"
          layoutId="dre-density-seg"
          value={density}
          onChange={onDensityChange}
          items={[
            { id: "synthetic", label: "Sintética", icon: EyeOff },
            { id: "analytical", label: "Analítica", icon: Eye },
          ]}
        />

        {/* Busca textual */}
        <SearchInput
          size="sm"
          value={searchTerm}
          onChange={(e) => onSearchTermChange(e.target.value)}
          onClear={() => onSearchTermChange("")}
          placeholder="Buscar conta ou despesa..."
          wrapperClassName="w-56"
        />
      </div>

      {/* Direita: Ações, Configurações de Impostos, Governança e Exportação */}
      <div className="flex items-center gap-2 flex-wrap">
        {/* Menu de Impostos */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="h-9 text-xs gap-1.5"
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
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>Regime Tributário</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              selected={taxesMode === "auto"}
              onClick={() => onTaxesModeChange("auto")}
            >
              Automático (Efetivo se pago / Alíquota)
            </DropdownMenuItem>
            <DropdownMenuItem
              selected={taxesMode === "estimated"}
              onClick={() => onTaxesModeChange("estimated")}
            >
              Estimado (Alíquota fiscal configurada)
            </DropdownMenuItem>
            <DropdownMenuItem
              selected={taxesMode === "actual"}
              onClick={() => onTaxesModeChange("actual")}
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
          className="h-9 text-xs gap-1.5"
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
          className="h-9 text-xs gap-1.5"
        >
          <span>Fechamento Mensal</span>
        </Button>

        {/* Exportações */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="default"
              size="sm"
              className="h-9 text-xs gap-1.5"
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
