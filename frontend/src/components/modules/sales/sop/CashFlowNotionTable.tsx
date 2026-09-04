"use client";

import React, { useState, useMemo } from "react";
import {
  Ship,
  Calendar,
  DollarSign,
  Search,
  RotateCcw,
  Sparkles,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  Eye,
  EyeOff,
  Layers,
  Landmark,
  TrendingUp,
  Plus,
  Trash2,
  Pin,
  PinOff,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import {
  SandboxContainer,
  SandboxWeek,
} from "@/data/cashflow-sandbox-data";

export interface CashFlowNotionTableProps {
  containers: SandboxContainer[];
  dynamicWeeks: (SandboxWeek & {
    containerOutflows: number;
    isRealized: boolean;
    isLowBuffer: boolean;
  })[];
  onMovePayment: (
    containerId: number,
    paymentType: string,
    currentWeekId: string,
    direction: "prev" | "next"
  ) => void;
  onResetSchedule: () => void;
  onUpdateSpecialInflow?: (weekId: string, amount: number) => void;
}

// Paleta sólida e vibrante para os squircles de cada contêiner (idêntico à referência do Notion/Airtable)
const SQUIRCLE_PALETTES = [
  "bg-amber-500",
  "bg-emerald-500",
  "bg-rose-500",
  "bg-sky-500",
  "bg-fuchsia-500",
  "bg-blue-600",
  "bg-green-600",
  "bg-purple-600",
  "bg-red-600",
  "bg-teal-500",
  "bg-slate-800",
  "bg-orange-500",
  "bg-pink-500",
];

// Componente Popover interativo para simular/lançar Aportes e Empréstimos na semana
function SpecialInflowPopover({
  weekId,
  amount,
  onSave,
  formatBrl,
}: {
  weekId: string;
  amount: number;
  onSave?: (weekId: string, amount: number) => void;
  formatBrl: (val: number) => string;
}) {
  const [val, setVal] = useState(amount > 0 ? amount.toString() : "");
  const [open, setOpen] = useState(false);

  const handleApply = (newAmount: number) => {
    if (onSave) {
      onSave(weekId, newAmount);
    }
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="w-full h-full min-h-[35px] px-2 py-1 flex items-center justify-center gap-1.5 transition-all cursor-pointer select-none"
          title="Clique para lançar ou alterar Aporte / Empréstimo nesta semana"
        >
          {amount > 0 ? (
            <>
              {/* Dinheiro Evidente / Protagonista */}
              <span className="whitespace-nowrap text-blue-950 dark:text-blue-100 font-mono text-[11.5px] font-bold tracking-tight">
                +{formatBrl(amount)}
              </span>
              {/* Etapa Secundário */}
              <span className="whitespace-nowrap text-blue-800/75 dark:text-blue-300/75 text-[10px] font-normal">
                Aporte
              </span>
            </>
          ) : (
            <span className="text-zinc-300 hover:text-blue-600 font-normal">—</span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="center" className="w-64 p-3 text-xs shadow-xl rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
        <div className="space-y-2">
          <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-1.5">
            <span className="font-semibold text-foreground text-xs flex items-center gap-1.5">
              <Landmark className="w-3.5 h-3.5 text-blue-600" />
              Aporte ou Empréstimo
            </span>
            <Badge variant="outline" className="text-[9px] font-mono">
              {weekId}
            </Badge>
          </div>

          <div className="space-y-1 text-muted-foreground text-[11px]">
            <p>Injeção de capital ou empréstimo para cobertura de fluxo de caixa.</p>
          </div>

          <div className="space-y-1 pt-1">
            <label className="text-[10px] uppercase font-bold text-zinc-400">Valor em R$</label>
            <Input
              type="number"
              value={val}
              onChange={(e) => setVal(e.target.value)}
              placeholder="Ex: 200000"
              className="h-7 text-xs font-mono"
            />
          </div>

          {/* Botões de preset rápido */}
          <div className="grid grid-cols-3 gap-1 pt-1">
            <button
              type="button"
              onClick={() => { setVal("50000"); handleApply(50000); }}
              className="px-1.5 py-1 text-[10px] bg-zinc-100 dark:bg-zinc-800 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded text-center cursor-pointer transition-colors"
            >
              +50k
            </button>
            <button
              type="button"
              onClick={() => { setVal("150000"); handleApply(150000); }}
              className="px-1.5 py-1 text-[10px] bg-zinc-100 dark:bg-zinc-800 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded text-center cursor-pointer transition-colors"
            >
              +150k
            </button>
            <button
              type="button"
              onClick={() => { setVal("300000"); handleApply(300000); }}
              className="px-1.5 py-1 text-[10px] bg-zinc-100 dark:bg-zinc-800 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded text-center cursor-pointer transition-colors"
            >
              +300k
            </button>
          </div>

          <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-1.5">
            {amount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => { setVal(""); handleApply(0); }}
                className="h-7 text-[10px] text-rose-600 hover:bg-rose-50 px-2 cursor-pointer"
              >
                Remover
              </Button>
            )}
            <Button
              size="sm"
              onClick={() => handleApply(Number(val) || 0)}
              className="h-7 text-[10px] bg-blue-600 hover:bg-blue-700 text-white ml-auto px-3 cursor-pointer"
            >
              Salvar Aporte
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

// Marcador/Checkbox minimalista idêntico à referência do Notion / Airtable
interface NotionCheckboxProps {
  checked: boolean;
  indeterminate?: boolean;
  onCheckedChange: (checked: boolean) => void;
  "aria-label"?: string;
  className?: string;
}

function NotionCheckbox({
  checked,
  indeterminate = false,
  onCheckedChange,
  "aria-label": ariaLabel,
  className,
}: NotionCheckboxProps) {
  const isChecked = checked || indeterminate;

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={indeterminate ? "mixed" : checked}
      aria-label={ariaLabel}
      onClick={(e) => {
        e.stopPropagation();
        onCheckedChange(!checked);
      }}
      className={cn(
        "w-3.5 h-3.5 rounded-[3.5px] inline-flex items-center justify-center transition-all cursor-pointer select-none",
        isChecked
          ? "bg-blue-600 dark:bg-blue-500 border border-blue-600 dark:border-blue-500 text-white shadow-2xs hover:bg-blue-700 dark:hover:bg-blue-600"
          : "bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-600 hover:border-zinc-400 dark:hover:border-zinc-500 shadow-2xs",
        className
      )}
    >
      {indeterminate ? (
        <svg
          viewBox="0 0 12 12"
          fill="none"
          className="w-2.5 h-2.5 text-white"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        >
          <line x1="2.5" y1="6" x2="9.5" y2="6" />
        </svg>
      ) : checked ? (
        <svg
          viewBox="0 0 12 12"
          fill="none"
          className="w-2.5 h-2.5 text-white"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="2.5 6 4.8 8.5 9.5 3.5" />
        </svg>
      ) : null}
    </button>
  );
}

export function CashFlowNotionTable({
  containers,
  dynamicWeeks,
  onMovePayment,
  onResetSchedule,
  onUpdateSpecialInflow,
}: CashFlowNotionTableProps) {
  // Estados de seleção de linhas
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());

  // Filtros rápidos
  const [searchTerm, setSearchTerm] = useState("");
  const [yearFilter, setYearFilter] = useState<"all" | "2026" | "2027">("2026");
  const [granularity, setGranularity] = useState<"week_and_month" | "month_only">("week_and_month");
  const [showFinancialRows, setShowFinancialRows] = useState(true);
  const [pinFinancialRows, setPinFinancialRows] = useState(true);
  const [expandOutflowDetails, setExpandOutflowDetails] = useState(false);

  // Formatter BRL e USD com 2 casas decimais
  const formatBrl = (val: number) =>
    new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(val);

  const formatUsd = (val: number) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(val);

  // Semanas filtradas pelo ano selecionado
  const displayedWeeks = useMemo(() => {
    if (yearFilter === "2026") return dynamicWeeks.filter((w) => w.monthKey.startsWith("2026"));
    if (yearFilter === "2027") return dynamicWeeks.filter((w) => w.monthKey.startsWith("2027"));
    return dynamicWeeks;
  }, [dynamicWeeks, yearFilter]);

  // Agrupamento hierárquico Mês ➔ Semanas
  const monthsHierarchy = useMemo(() => {
    const map = new Map<string, {
      key: string;
      label: string;
      year: number;
      month: number;
      isRealized: boolean;
      weeks: typeof displayedWeeks;
    }>();

    displayedWeeks.forEach((w) => {
      if (!map.has(w.monthKey)) {
        const [yStr, mStr] = w.monthKey.split("-");
        const y = parseInt(yStr, 10);
        const m = parseInt(mStr, 10);
        const monthNames = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
        const shortName = monthNames[m - 1] || mStr;

        map.set(w.monthKey, {
          key: w.monthKey,
          label: `${shortName} / ${y}`,
          year: y,
          month: m,
          isRealized: w.isRealized,
          weeks: [],
        });
      }
      map.get(w.monthKey)!.weeks.push(w);
    });

    return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [displayedWeeks]);

  // Contêineres filtrados pela busca
  const filteredContainers = useMemo(() => {
    return containers.filter((c) => {
      if (!searchTerm) return true;
      const term = searchTerm.toLowerCase();
      return (
        c.code.toLowerCase().includes(term) ||
        c.title.toLowerCase().includes(term) ||
        c.supplier.toLowerCase().includes(term) ||
        c.departurePort.toLowerCase().includes(term) ||
        c.arrivalPort.toLowerCase().includes(term) ||
        c.skus.some((s) => s.name.toLowerCase().includes(term) || s.sku.toLowerCase().includes(term))
      );
    });
  }, [containers, searchTerm]);

  // Gestão de seleção de linhas
  const isAllSelected =
    filteredContainers.length > 0 &&
    filteredContainers.every((c) => selectedIds.has(c.id));

  const isIndeterminate = selectedIds.size > 0 && !isAllSelected;

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredContainers.map((c) => c.id)));
    }
  };

  const toggleSelectRow = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Renderizador estático do Saldo Final de Caixa por coluna no rodapé
  const renderColumnCalculation = (columnKey: string, week?: typeof dynamicWeeks[0], monthKey?: string) => {
    if (columnKey === "container" || columnKey === "index") {
      return (
        <div className="flex items-center justify-between gap-2 w-full">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-4 h-4 rounded-[4px] bg-zinc-800 text-white dark:bg-zinc-200 dark:text-zinc-900 flex items-center justify-center shrink-0 font-bold text-[10px]">
              =
            </div>
            <span className="text-[12px] font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
              Saldo Final de Caixa
            </span>
          </div>
          <span className="text-[9px] px-1.5 py-0.5 rounded bg-zinc-200/80 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 font-normal shrink-0">
            {granularity === "week_and_month" ? "Semanal" : "Mensal"}
          </span>
        </div>
      );
    } else if (columnKey === "totalCost") {
      const finalBal = displayedWeeks.length > 0 ? displayedWeeks[displayedWeeks.length - 1].finalBalance : 0;
      const isNeg = finalBal < 0;
      const isLow = finalBal >= 0 && finalBal < 150000;
      const colorClass = isNeg
        ? "text-rose-600 dark:text-rose-400 font-semibold"
        : isLow
        ? "text-amber-600 dark:text-amber-400 font-semibold"
        : "text-zinc-900 dark:text-zinc-100 font-semibold";

      return (
        <div className="flex items-center justify-end gap-1 text-xs font-mono font-semibold py-0.5 px-1 whitespace-nowrap ml-auto">
          {isNeg && <AlertTriangle className="w-2.5 h-2.5 text-rose-600 shrink-0" />}
          <span className={colorClass}>{formatBrl(finalBal)}</span>
        </div>
      );
    } else if (week) {
      const isNeg = week.finalBalance < 0;
      const isLow = week.finalBalance >= 0 && week.finalBalance < 150000;
      const colorClass = isNeg
        ? "text-rose-600 dark:text-rose-400"
        : isLow
        ? "text-amber-600 dark:text-amber-400"
        : "text-emerald-600 dark:text-emerald-400";

      return (
        <div
          key={`bal-foot-${columnKey}`}
          className="flex items-center justify-center gap-1 text-[11px] font-mono font-semibold py-0.5 px-1 whitespace-nowrap mx-auto"
        >
          {isNeg && <AlertTriangle className="w-2.5 h-2.5 text-rose-600 shrink-0" />}
          <span className={colorClass}>{formatBrl(week.finalBalance)}</span>
        </div>
      );
    } else if (monthKey) {
      const monthWeeks = dynamicWeeks.filter((w) => w.monthKey === monthKey);
      const finalBal = monthWeeks.length > 0 ? monthWeeks[monthWeeks.length - 1].finalBalance : 0;
      const isNeg = finalBal < 0;
      const isLow = finalBal >= 0 && finalBal < 150000;
      const colorClass = isNeg
        ? "text-rose-600 dark:text-rose-400"
        : isLow
        ? "text-amber-600 dark:text-amber-400"
        : "text-emerald-600 dark:text-emerald-400";

      return (
        <div
          key={`bal-foot-${columnKey}`}
          className="flex items-center justify-center gap-1 text-[11px] font-mono font-semibold py-0.5 px-1 whitespace-nowrap mx-auto"
        >
          {isNeg && <AlertTriangle className="w-2.5 h-2.5 text-rose-600 shrink-0" />}
          <span className={colorClass}>{formatBrl(finalBal)}</span>
        </div>
      );
    }

    return null;
  };

  // Renderizador unificado das linhas financeiras (Entradas, Saídas, Aportes, Saldo)
  // Pode ser renderizado dentro de <thead> (fixado no topo) ou dentro de <tbody> (rolável)
  const renderFinancialRows = (isPinned: boolean) => {
    const leftZIndex = isPinned ? "z-50" : "z-20";
    return (
      <React.Fragment key="financial-summary-rows">
        {/* 1.1 ENTRADAS DE DINHEIRO */}
        <tr className="bg-white hover:bg-zinc-50/60 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 transition-colors h-9">
          <td className={cn("sticky left-0 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-center border-b border-r border-zinc-200 dark:border-zinc-800", leftZIndex)} />
          <td className={cn("sticky left-9 bg-white dark:bg-zinc-900 px-3.5 py-1.5 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[260px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.04)]", leftZIndex)}>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded-[4px] bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-2xs">
                <ArrowUpRight className="w-3 h-3" />
              </div>
              <span className="text-[13px] font-medium text-emerald-700 dark:text-emerald-400">
                Entradas de dinheiro
              </span>
            </div>
          </td>
          {granularity === "week_and_month"
            ? monthsHierarchy.map((m) =>
                m.weeks.map((w) => (
                  <td
                    key={`draw-${w.id}`}
                    className="px-2 py-1 text-right font-mono text-emerald-600 dark:text-emerald-400 border-b border-r border-zinc-200 dark:border-zinc-800 text-[11px] font-normal bg-white dark:bg-zinc-900"
                  >
                    +{formatBrl(w.marketplaceWithdrawals)}
                  </td>
                ))
              )
            : monthsHierarchy.map((m) => {
                const monthSum = m.weeks.reduce((acc, w) => acc + w.marketplaceWithdrawals, 0);
                return (
                  <td
                    key={`draw-m-${m.key}`}
                    className="px-3 py-1 text-right font-mono text-emerald-600 dark:text-emerald-400 border-b border-r border-zinc-200 dark:border-zinc-800 text-[11px] font-normal bg-white dark:bg-zinc-900"
                  >
                    +{formatBrl(monthSum)}
                  </td>
                );
              })}
          <td className="px-3 py-1.5 text-right font-mono font-medium text-emerald-600 dark:text-emerald-400 border-b border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs">
            +{formatBrl(displayedWeeks.reduce((acc, w) => acc + w.marketplaceWithdrawals, 0))}
          </td>
        </tr>

        {/* 1.2 SAÍDAS DE DINHEIRO */}
        <tr className="bg-white hover:bg-zinc-50/60 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 transition-colors h-9">
          <td className={cn("sticky left-0 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-center border-b border-r border-zinc-200 dark:border-zinc-800", leftZIndex)} />
          <td className={cn("sticky left-9 bg-white dark:bg-zinc-900 px-3.5 py-1.5 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[260px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.04)]", leftZIndex)}>
            <div className="flex items-center justify-between gap-2 w-full">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-4 h-4 rounded-[4px] bg-rose-500 text-white flex items-center justify-center shrink-0 shadow-2xs">
                  <ArrowDownRight className="w-3 h-3" />
                </div>
                <span className="text-[13px] font-medium text-rose-700 dark:text-rose-400 truncate">
                  Saídas de dinheiro
                </span>
              </div>
              <button
                type="button"
                onClick={() => setExpandOutflowDetails(!expandOutflowDetails)}
                className="text-[9px] text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 flex items-center gap-0.5 cursor-pointer"
                title="Ver detalhamento de Contêineres e Despesas Operacionais"
              >
                <span>{expandOutflowDetails ? "Ocultar" : "Detalhes"}</span>
                <ChevronDown className={cn("w-2.5 h-2.5 transition-transform", expandOutflowDetails && "rotate-180")} />
              </button>
            </div>
          </td>
          {granularity === "week_and_month"
            ? monthsHierarchy.map((m) =>
                m.weeks.map((w) => {
                  const totalOutflows = w.containerOutflows + w.operatingExpenses;
                  return (
                    <td
                      key={`exp-${w.id}`}
                      className="px-2 py-1 text-right font-mono text-rose-600 dark:text-rose-400 border-b border-r border-zinc-200 dark:border-zinc-800 text-[11px] font-normal bg-white dark:bg-zinc-900"
                    >
                      -{formatBrl(totalOutflows)}
                    </td>
                  );
                })
              )
            : monthsHierarchy.map((m) => {
                const monthOutflows = m.weeks.reduce((acc, w) => acc + w.containerOutflows + w.operatingExpenses, 0);
                return (
                  <td
                    key={`exp-m-${m.key}`}
                    className="px-3 py-1 text-right font-mono text-rose-600 dark:text-rose-400 border-b border-r border-zinc-200 dark:border-zinc-800 text-[11px] font-normal bg-white dark:bg-zinc-900"
                  >
                    -{formatBrl(monthOutflows)}
                  </td>
                );
              })}
          <td className="px-3 py-1.5 text-right font-mono font-medium text-rose-600 dark:text-rose-400 border-b border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs">
            -{formatBrl(displayedWeeks.reduce((acc, w) => acc + w.containerOutflows + w.operatingExpenses, 0))}
          </td>
        </tr>

        {/* 1.2.1 SUB-LINHAS QUANDO DETALHES ESTIVER EXPANDIDO */}
        {expandOutflowDetails && (
          <>
            <tr className="bg-zinc-50 dark:bg-zinc-900 text-[11px]">
              <td className={cn("sticky left-0 bg-zinc-50 dark:bg-zinc-900 border-b border-r border-zinc-200 dark:border-zinc-800", leftZIndex)} />
              <td className={cn("sticky left-9 bg-zinc-50 dark:bg-zinc-900 pl-8 pr-3.5 py-1 text-zinc-500 dark:text-zinc-400 border-b border-r border-zinc-200 dark:border-zinc-800 text-[11px]", leftZIndex)}>
                <span>↳ Desembolsos Contêineres</span>
              </td>
              {granularity === "week_and_month"
                ? monthsHierarchy.map((m) =>
                    m.weeks.map((w) => (
                      <td
                        key={`sub-cont-${w.id}`}
                        className="px-2 py-0.5 text-right font-mono text-purple-600 dark:text-purple-400 border-b border-r border-zinc-200 dark:border-zinc-800 text-[10px] bg-zinc-50 dark:bg-zinc-900"
                      >
                        {w.containerOutflows > 0 ? `-${formatBrl(w.containerOutflows)}` : "—"}
                      </td>
                    ))
                  )
                : monthsHierarchy.map((m) => {
                    const sumCont = m.weeks.reduce((acc, w) => acc + w.containerOutflows, 0);
                    return (
                      <td
                        key={`sub-cont-m-${m.key}`}
                        className="px-3 py-0.5 text-right font-mono text-purple-600 dark:text-purple-400 border-b border-r border-zinc-200 dark:border-zinc-800 text-[10px] bg-zinc-50 dark:bg-zinc-900"
                      >
                        {sumCont > 0 ? `-${formatBrl(sumCont)}` : "—"}
                      </td>
                    );
                  })}
              <td className="px-3 py-0.5 text-right font-mono text-purple-600 dark:text-purple-400 border-b border-l border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-[10px]">
                -{formatBrl(displayedWeeks.reduce((acc, w) => acc + w.containerOutflows, 0))}
              </td>
            </tr>

            <tr className="bg-zinc-50 dark:bg-zinc-900 text-[11px]">
              <td className={cn("sticky left-0 bg-zinc-50 dark:bg-zinc-900 border-b border-r border-zinc-200 dark:border-zinc-800", leftZIndex)} />
              <td className={cn("sticky left-9 bg-zinc-50 dark:bg-zinc-900 pl-8 pr-3.5 py-1 text-zinc-500 dark:text-zinc-400 border-b border-r border-zinc-200 dark:border-zinc-800 text-[11px]", leftZIndex)}>
                <span>↳ Despesas Operacionais</span>
              </td>
              {granularity === "week_and_month"
                ? monthsHierarchy.map((m) =>
                    m.weeks.map((w) => (
                      <td
                        key={`sub-op-${w.id}`}
                        className="px-2 py-0.5 text-right font-mono text-zinc-500 dark:text-zinc-400 border-b border-r border-zinc-200 dark:border-zinc-800 text-[10px] bg-zinc-50 dark:bg-zinc-900"
                      >
                        -{formatBrl(w.operatingExpenses)}
                      </td>
                    ))
                  )
                : monthsHierarchy.map((m) => {
                    const sumOp = m.weeks.reduce((acc, w) => acc + w.operatingExpenses, 0);
                    return (
                      <td
                        key={`sub-op-m-${m.key}`}
                        className="px-3 py-0.5 text-right font-mono text-zinc-500 dark:text-zinc-400 border-b border-r border-zinc-200 dark:border-zinc-800 text-[10px] bg-zinc-50 dark:bg-zinc-900"
                      >
                        -{formatBrl(sumOp)}
                      </td>
                    );
                  })}
              <td className="px-3 py-0.5 text-right font-mono text-zinc-500 dark:text-zinc-400 border-b border-l border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-[10px]">
                -{formatBrl(displayedWeeks.reduce((acc, w) => acc + w.operatingExpenses, 0))}
              </td>
            </tr>
          </>
        )}

        {/* 1.3 APORTES E EMPRÉSTIMOS */}
        <tr className="bg-white hover:bg-zinc-50/60 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 transition-colors h-9">
          <td className={cn("sticky left-0 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-center border-b border-r border-zinc-200 dark:border-zinc-800", leftZIndex)} />
          <td className={cn("sticky left-9 bg-white dark:bg-zinc-900 px-3.5 py-1.5 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[260px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.04)]", leftZIndex)}>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded-[4px] bg-blue-500 text-white flex items-center justify-center shrink-0 shadow-2xs">
                <Landmark className="w-3 h-3" />
              </div>
              <span className="text-[13px] font-medium text-blue-700 dark:text-blue-400">
                Aportes e empréstimos
              </span>
            </div>
          </td>
          {granularity === "week_and_month"
            ? monthsHierarchy.map((m) =>
                m.weeks.map((w) => (
                  <td
                    key={`aport-${w.id}`}
                    className={cn(
                      "p-0 text-center transition-colors relative",
                      w.specialInflows > 0
                        ? "bg-blue-50 hover:bg-blue-100/90 dark:bg-blue-950/40 dark:hover:bg-blue-900/60 border-b border-r border-blue-200/80 dark:border-blue-800/60"
                        : "border-b border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
                    )}
                  >
                    <SpecialInflowPopover
                      weekId={w.id}
                      amount={w.specialInflows}
                      onSave={onUpdateSpecialInflow}
                      formatBrl={formatBrl}
                    />
                  </td>
                ))
              )
            : monthsHierarchy.map((m) => {
                const monthAporte = m.weeks.reduce((acc, w) => acc + w.specialInflows, 0);
                return (
                  <td
                    key={`aport-m-${m.key}`}
                    className={cn(
                      "p-0 text-center transition-colors relative",
                      monthAporte > 0
                        ? "bg-blue-50 hover:bg-blue-100/90 dark:bg-blue-950/40 dark:hover:bg-blue-900/60 border-b border-r border-blue-200/80 dark:border-blue-800/60"
                        : "px-3 py-1 text-center font-mono text-zinc-300 border-b border-r border-zinc-200 dark:border-zinc-800 text-[11px] font-normal bg-white dark:bg-zinc-900"
                    )}
                  >
                    {monthAporte > 0 ? (
                      <div className="w-full h-full min-h-[35px] px-2 py-1 flex items-center justify-center gap-1.5">
                        <span className="whitespace-nowrap text-blue-950 dark:text-blue-100 font-mono text-[11.5px] font-bold tracking-tight">
                          +{formatBrl(monthAporte)}
                        </span>
                        <span className="whitespace-nowrap text-blue-800/75 dark:text-blue-300/75 text-[10px] font-normal">
                          Aporte
                        </span>
                      </div>
                    ) : (
                      "—"
                    )}
                  </td>
                );
              })}
          <td className="px-3 py-1.5 text-right font-mono font-medium text-blue-600 dark:text-blue-400 border-b border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs">
            +{formatBrl(displayedWeeks.reduce((acc, w) => acc + w.specialInflows, 0))}
          </td>
        </tr>

        {/* 1.4 SALDO DE CAIXA */}
        <tr className="bg-zinc-50 dark:bg-zinc-900 transition-colors h-9">
          <td className={cn("sticky left-0 bg-zinc-50 dark:bg-zinc-900 px-2.5 py-1.5 text-center border-b-2 border-zinc-300 dark:border-zinc-700 border-r border-zinc-200 dark:border-zinc-800", leftZIndex)} />
          <td className={cn("sticky left-9 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-1.5 border-b-2 border-zinc-300 dark:border-zinc-700 border-r border-zinc-200 dark:border-zinc-800 min-w-[260px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.04)]", leftZIndex)}>
            <div className="flex items-center justify-between gap-2 w-full">
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 rounded-[4px] bg-zinc-800 text-white dark:bg-zinc-200 dark:text-zinc-900 flex items-center justify-center shrink-0 font-bold text-[10px]">
                  =
                </div>
                <span className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                  Saldo de Caixa
                </span>
              </div>
              <span className="text-[9px] px-1 py-0.2 rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 font-normal">
                {granularity === "week_and_month" ? "Semanal" : "Mensal"}
              </span>
            </div>
          </td>
          {granularity === "week_and_month"
            ? monthsHierarchy.map((m) =>
                m.weeks.map((w) => {
                  const isNeg = w.finalBalance < 0;
                  const isLow = w.finalBalance >= 0 && w.finalBalance < 150000;
                  return (
                    <td
                      key={`bal-${w.id}`}
                      className={cn(
                        "px-2 py-1.5 text-right font-mono border-b-2 border-zinc-300 dark:border-zinc-700 border-r border-zinc-200 dark:border-zinc-800 text-[11px] bg-zinc-50 dark:bg-zinc-900",
                        isNeg
                          ? "text-rose-600 font-medium"
                          : isLow
                          ? "text-amber-600 font-medium"
                          : "text-emerald-600 font-medium"
                      )}
                    >
                      <div className="flex items-center justify-end gap-1">
                        {isNeg && <AlertTriangle className="w-2.5 h-2.5 text-rose-600 shrink-0" />}
                        <span>{formatBrl(w.finalBalance)}</span>
                      </div>
                    </td>
                  );
                })
              )
            : monthsHierarchy.map((m) => {
                const lastWeek = m.weeks[m.weeks.length - 1];
                const bal = lastWeek ? lastWeek.finalBalance : 0;
                const isNeg = bal < 0;
                const isLow = bal >= 0 && bal < 150000;
                return (
                  <td
                    key={`bal-m-${m.key}`}
                    className={cn(
                      "px-3 py-1.5 text-right font-mono border-b-2 border-zinc-300 dark:border-zinc-700 border-r border-zinc-200 dark:border-zinc-800 text-[11px] bg-zinc-50 dark:bg-zinc-900",
                      isNeg
                        ? "text-rose-600 font-medium"
                        : isLow
                        ? "text-amber-600 font-medium"
                        : "text-emerald-600 font-medium"
                    )}
                  >
                    {formatBrl(bal)}
                  </td>
                );
              })}
          <td className="px-3 py-1.5 text-right font-mono font-medium text-zinc-900 dark:text-zinc-100 border-b-2 border-zinc-300 dark:border-zinc-700 border-l border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs">
            {displayedWeeks.length > 0
              ? formatBrl(displayedWeeks[displayedWeeks.length - 1].finalBalance)
              : "—"}
          </td>
        </tr>
      </React.Fragment>
    );
  };

  return (
    <div className="space-y-2.5 font-sans">
      {/* ── 1. BARRA DE CONTROLE SUPERIOR (NOTION DATABASE VIEW STYLE) ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-0.5">
        <div className="flex items-center gap-2 flex-wrap">
          {/* Busca textual */}
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar contêiner, código, SKU..."
              className="h-8 pl-8 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 rounded-md shadow-2xs placeholder:text-zinc-400"
            />
          </div>

          {/* Granularidade: Semana & Mês vs Mês Consolidado */}
          <div className="flex items-center p-0.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-100/70 dark:bg-zinc-800/60 text-xs shadow-2xs">
            <button
              type="button"
              onClick={() => setGranularity("week_and_month")}
              className={cn(
                "px-2.5 py-1 rounded-[4px] text-[11px] font-normal transition-all cursor-pointer flex items-center gap-1",
                granularity === "week_and_month"
                  ? "bg-white text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100 shadow-2xs font-medium"
                  : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              )}
              title="Cabeçalho duplo com Meses no topo e Semanas embaixo"
            >
              <Calendar className="w-3 h-3 text-zinc-400" />
              <span>Por Semana e Mês</span>
            </button>
            <button
              type="button"
              onClick={() => setGranularity("month_only")}
              className={cn(
                "px-2.5 py-1 rounded-[4px] text-[11px] font-normal transition-all cursor-pointer flex items-center gap-1",
                granularity === "month_only"
                  ? "bg-white text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100 shadow-2xs font-medium"
                  : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              )}
              title="Consolidado apenas por Mês"
            >
              <Layers className="w-3 h-3 text-zinc-400" />
              <span>Consolidado por Mês</span>
            </button>
          </div>

          {/* Filtro de Período / Ano */}
          <div className="flex items-center p-0.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-100/70 dark:bg-zinc-800/60 text-xs shadow-2xs">
            <button
              type="button"
              onClick={() => setYearFilter("2026")}
              className={cn(
                "px-2.5 py-1 rounded-[4px] text-[11px] font-normal transition-all cursor-pointer",
                yearFilter === "2026"
                  ? "bg-white text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100 shadow-2xs font-medium"
                  : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              )}
            >
              2026 (7m)
            </button>
            <button
              type="button"
              onClick={() => setYearFilter("2027")}
              className={cn(
                "px-2.5 py-1 rounded-[4px] text-[11px] font-normal transition-all cursor-pointer",
                yearFilter === "2027"
                  ? "bg-white text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100 shadow-2xs font-medium"
                  : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              )}
            >
              2027 (12m)
            </button>
            <button
              type="button"
              onClick={() => setYearFilter("all")}
              className={cn(
                "px-2.5 py-1 rounded-[4px] text-[11px] font-normal transition-all cursor-pointer",
                yearFilter === "all"
                  ? "bg-white text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100 shadow-2xs font-medium"
                  : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              )}
            >
              Todos (19m)
            </button>
          </div>

          {/* Toggle de Linhas Financeiras */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowFinancialRows(!showFinancialRows)}
            className={cn(
              "h-8 text-xs gap-1.5 border-zinc-200 dark:border-zinc-800 cursor-pointer transition-all rounded-md shadow-2xs font-normal",
              showFinancialRows
                ? "bg-zinc-50 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200"
                : "bg-white text-zinc-400 dark:bg-zinc-900"
            )}
            title="Alternar exibição de Entradas, Saídas, Aportes e Saldo de Caixa"
          >
            {showFinancialRows ? <Eye className="w-3.5 h-3.5 text-zinc-500" /> : <EyeOff className="w-3.5 h-3.5 text-zinc-400" />}
            <span>{showFinancialRows ? "Linhas Financeiras" : "Ocultar Financeiro"}</span>
          </Button>

          {/* Toggle de Fixar / Desafixar Linhas Financeiras no Topo */}
          {showFinancialRows && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPinFinancialRows(!pinFinancialRows)}
              className={cn(
                "h-8 text-xs gap-1.5 border-zinc-200 dark:border-zinc-800 cursor-pointer transition-all rounded-md shadow-2xs font-normal",
                pinFinancialRows
                  ? "bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100 font-medium"
                  : "bg-white text-zinc-400 dark:bg-zinc-900"
              )}
              title={pinFinancialRows ? "Desafixar linhas financeiras do topo" : "Fixar linhas financeiras no topo da tabela"}
            >
              {pinFinancialRows ? (
                <Pin className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 fill-blue-600/20" />
              ) : (
                <PinOff className="w-3.5 h-3.5 text-zinc-400" />
              )}
              <span>{pinFinancialRows ? "Financeiro Fixo" : "Fixar Financeiro"}</span>
            </Button>
          )}
        </div>

        {/* Lado Direito: Ações em Lote e Reset */}
        <div className="flex items-center gap-2">
          {selectedIds.size > 0 && (
            <div className="flex items-center gap-2 bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 px-2.5 py-1 rounded-md text-xs text-zinc-700 dark:text-zinc-200 animate-in fade-in">
              <span>{selectedIds.size} selecionado(s)</span>
              <button
                onClick={() => setSelectedIds(new Set())}
                className="text-[11px] underline opacity-70 hover:opacity-100 cursor-pointer ml-1"
              >
                Desmarcar
              </button>
            </div>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={onResetSchedule}
            className="h-8 text-xs gap-1.5 border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 bg-white dark:bg-zinc-900 cursor-pointer rounded-md shadow-2xs font-normal"
            title="Restaurar o cronograma original da planilha"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Resetar Cronograma</span>
          </Button>
        </div>
      </div>

      {/* ── 2. A TABELA NOTION DATABASE: LIMPA, BRANCA, BORDAS SUTIS ── */}
      <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-950 shadow-2xs overflow-hidden">
        <div className="overflow-auto select-none max-h-[calc(100vh-220px)]">
          <table className="w-full text-left border-separate border-spacing-0 text-xs">
            {/* CABEÇALHO PURAMENTE NOTION: BRANCO, BORDAS SUTIS, SEM FAIXAS COLORIDAS */}
            <thead className="sticky top-0 z-40 bg-white dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 font-normal text-xs">
              {/* LINHA 1 DO CABEÇALHO: MÊS (COLSPAN) */}
              <tr className="bg-white dark:bg-zinc-900">
                {/* 1. SELETOR (ROWSPAN) */}
                <th
                  rowSpan={granularity === "week_and_month" ? 2 : 1}
                  className="sticky left-0 z-50 bg-white dark:bg-zinc-900 w-9 px-2.5 py-2 text-center border-b border-r border-zinc-200 dark:border-zinc-800 align-middle"
                >
                  <div className="flex items-center justify-center">
                    <NotionCheckbox
                      checked={isAllSelected}
                      indeterminate={isIndeterminate}
                      onCheckedChange={toggleSelectAll}
                      aria-label="Selecionar todos os contêineres"
                    />
                  </div>
                </th>

                {/* 2. CONTÊINER (ROWSPAN) */}
                <th
                  rowSpan={granularity === "week_and_month" ? 2 : 1}
                  className="sticky left-9 z-50 bg-white dark:bg-zinc-900 px-3.5 py-2 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[260px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.04)] align-middle font-normal text-zinc-500 dark:text-zinc-400 text-xs"
                >
                  <div className="flex items-center gap-1.5">
                    <Ship className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    <span>Contêiner</span>
                  </div>
                </th>

                {/* 4. MESES NO TOPO (COLSPAN COM AS SEMANAS) */}
                {monthsHierarchy.map((m) => {
                  const colSpan = granularity === "week_and_month" ? m.weeks.length : 1;
                  return (
                    <th
                      key={`header-month-${m.key}`}
                      colSpan={colSpan}
                      className="px-3 py-1.5 text-center border-b border-r border-zinc-200 dark:border-zinc-800 font-normal text-xs text-zinc-600 dark:text-zinc-300 bg-white dark:bg-zinc-900"
                    >
                      <div className="flex items-center justify-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        <span>{m.label}</span>
                        {m.isRealized && (
                          <span className="text-[9px] px-1 py-0.2 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-400 font-normal">
                            Realizado
                          </span>
                        )}
                      </div>
                    </th>
                  );
                })}

                {/* 5. TOTAL CONTÊINER (ROWSPAN) */}
                <th
                  rowSpan={granularity === "week_and_month" ? 2 : 1}
                  className="px-3.5 py-2 text-right min-w-[130px] border-b border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 align-middle font-normal text-zinc-500 dark:text-zinc-400 text-xs"
                >
                  <div className="flex items-center justify-end gap-1.5">
                    <DollarSign className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    <span>Total</span>
                  </div>
                </th>
              </tr>

              {/* LINHA 2 DO CABEÇALHO: AS SEMANAS SOB CADA MÊS */}
              {granularity === "week_and_month" && (
                <tr className="bg-white dark:bg-zinc-900 text-[11px]">
                  {monthsHierarchy.map((m) =>
                    m.weeks.map((w) => (
                      <th
                        key={`header-week-${w.id}`}
                        className="px-2 py-1.5 text-center font-normal border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[135px] text-zinc-500 dark:text-zinc-400 bg-white dark:bg-zinc-900"
                      >
                        <div className="flex items-center justify-center gap-1">
                          <span className="font-normal text-zinc-600 dark:text-zinc-300">{w.weekLabel.split("(")[0].trim()}</span>
                          <span className="text-[10px] text-zinc-400 font-normal">({w.displayDate})</span>
                        </div>
                      </th>
                    ))
                  )}
                </tr>
              )}

              {/* ── LINHAS FINANCEIRAS FIXADAS (PINNED) DENTRO DO <thead> ── */}
              {showFinancialRows && pinFinancialRows && renderFinancialRows(true)}
            </thead>

            {/* CORPO DA TABELA: CONTÊINERES (+ LINHAS FINANCEIRAS QUANDO NÃO FIXADAS) */}
            <tbody className="font-sans">
              {/* ── 1. LINHAS FINANCEIRAS NÃO-FIXADAS (ROLÁVEIS) ── */}
              {showFinancialRows && !pinFinancialRows && renderFinancialRows(false)}

              {/* ── 2. OS CONTÊINERES COM TRANCHES EM PÍLULAS HORIZONTAIS ESTILO NOTION ── */}
              {filteredContainers.length === 0 ? (
                <tr>
                  <td
                    colSpan={displayedWeeks.length + 3}
                    className="px-4 py-12 text-center text-zinc-400 border-b border-zinc-200 dark:border-zinc-800"
                  >
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Ship className="w-6 h-6 text-zinc-300" />
                      <p className="font-normal">Nenhum contêiner encontrado com os filtros.</p>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setSearchTerm("")}
                        className="text-xs text-zinc-600 underline"
                      >
                        Limpar busca
                      </Button>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredContainers.map((container, index) => {
                  const isSelected = selectedIds.has(container.id);
                  const squircleColor =
                    SQUIRCLE_PALETTES[container.id % SQUIRCLE_PALETTES.length];

                  return (
                    <tr
                      key={container.id}
                      className={cn(
                        "group bg-white hover:bg-zinc-50/80 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 border-b border-zinc-100 dark:border-zinc-800/60 transition-colors h-9",
                        isSelected && "bg-zinc-50/90 dark:bg-zinc-800/60"
                      )}
                    >
                      {/* 1. SELETOR (CHECKBOX STICKY) */}
                      <td className="sticky left-0 z-20 bg-white group-hover:bg-zinc-50/80 dark:bg-zinc-900 dark:group-hover:bg-zinc-800/40 px-2.5 py-1.5 text-center border-b border-r border-zinc-200 dark:border-zinc-800">
                        <div className="flex items-center justify-center">
                          <NotionCheckbox
                            checked={isSelected}
                            onCheckedChange={() => toggleSelectRow(container.id)}
                            aria-label={`Selecionar contêiner ${container.code}`}
                          />
                        </div>
                      </td>

                      {/* 2. CONTÊINER / OPERAÇÃO (SQUIRCLE COLORIDO SÓLIDO COMO NA REFERÊNCIA) */}
                      <td className="sticky left-9 z-20 bg-white group-hover:bg-zinc-50/80 dark:bg-zinc-900 dark:group-hover:bg-zinc-800/40 px-3.5 py-1.5 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[260px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.04)]">
                        <div className="flex items-center gap-2">
                          {/* Squircle sólido geométrico sem ícone no miolo, idêntico à referência */}
                          <div
                            className={cn(
                              "w-4 h-4 rounded-[4px] shrink-0 shadow-2xs",
                              squircleColor
                            )}
                          />

                          <span
                            className="text-[13px] font-normal text-zinc-900 dark:text-zinc-100 truncate max-w-[180px]"
                            title={container.title}
                          >
                            {container.title}
                          </span>

                          <span className="text-[11px] text-zinc-400 font-normal shrink-0">
                            #{container.code} · {container.totalCbm}m³
                          </span>
                        </div>
                      </td>

                      {/* 4. COLUNAS DINÂMICAS: SEMANAS OU MESES */}
                      {granularity === "week_and_month"
                        ? monthsHierarchy.map((m) =>
                            m.weeks.map((w) => {
                              const payment = container.payments.find((p) => p.weekId === w.id);

                              // Célula vazia: espaço em branco limpo, sem traços poluídos
                              if (!payment) {
                                return (
                                  <td
                                    key={`cell-${container.id}-${w.id}`}
                                    className="px-2 py-1 text-center border-b border-r border-zinc-200 dark:border-zinc-800"
                                  />
                                );
                              }

                              const isSignal = payment.type === "signal_30";
                              const isShip = payment.type === "shipping_70";

                              // Pintar o card/célula inteiro com dinheiro como protagonista
                              const cardTheme = isSignal
                                ? {
                                    td: "bg-amber-50 hover:bg-amber-100/90 dark:bg-amber-950/40 dark:hover:bg-amber-900/60 border-b border-r border-amber-200/80 dark:border-amber-800/60",
                                    dot: "bg-amber-500",
                                    money: "text-amber-950 dark:text-amber-100 font-mono text-[11.5px] font-bold tracking-tight",
                                    tag: "text-amber-800/75 dark:text-amber-300/75 text-[10px] font-normal",
                                    label: "30% Sinal",
                                  }
                                : isShip
                                ? {
                                    td: "bg-purple-50 hover:bg-purple-100/90 dark:bg-purple-950/40 dark:hover:bg-purple-900/60 border-b border-r border-purple-200/80 dark:border-purple-800/60",
                                    dot: "bg-purple-500",
                                    money: "text-purple-950 dark:text-purple-100 font-mono text-[11.5px] font-bold tracking-tight",
                                    tag: "text-purple-800/75 dark:text-purple-300/75 text-[10px] font-normal",
                                    label: "70% Emb.",
                                  }
                                : {
                                    td: "bg-emerald-50 hover:bg-emerald-100/90 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/60 border-b border-r border-emerald-200/80 dark:border-emerald-800/60",
                                    dot: "bg-emerald-500",
                                    money: "text-emerald-950 dark:text-emerald-100 font-mono text-[11.5px] font-bold tracking-tight",
                                    tag: "text-emerald-800/75 dark:text-emerald-300/75 text-[10px] font-normal",
                                    label: "Nacionaliz.",
                                  };

                              return (
                                <td
                                  key={`cell-${container.id}-${w.id}`}
                                  className={cn(
                                    "p-0 text-center transition-colors relative",
                                    cardTheme.td,
                                    payment.status === "simulated" && "ring-2 ring-inset ring-blue-500/70"
                                  )}
                                >
                                  <Popover>
                                    <PopoverTrigger asChild>
                                      <button
                                        type="button"
                                        className="w-full h-full min-h-[35px] px-2 py-1 flex items-center justify-center gap-1.5 transition-all cursor-pointer select-none"
                                        title={`Simulação: ${payment.label} (${formatBrl(payment.amountBrl)}) - Clique para adiantar/postergar`}
                                      >
                                        {/* Dinheiro Evidente / Protagonista */}
                                        <span className={cn("whitespace-nowrap", cardTheme.money)}>
                                          {formatBrl(payment.amountBrl)}
                                        </span>
                                        {/* Percentual / Etapa Secundário */}
                                        <span className={cn("whitespace-nowrap", cardTheme.tag)}>
                                          {cardTheme.label}
                                        </span>
                                        {payment.status === "simulated" && (
                                          <Sparkles className="w-2.5 h-2.5 text-blue-600 dark:text-blue-400 shrink-0 ml-0.5" />
                                        )}
                                      </button>
                                    </PopoverTrigger>
                                    <PopoverContent align="center" className="w-72 p-3.5 text-xs shadow-xl rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
                                      <div className="space-y-2">
                                        <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-1.5">
                                          <span className="font-semibold text-foreground">
                                            {container.code} · {payment.label}
                                          </span>
                                          <Badge variant="outline" className="text-[9px]">
                                            {payment.status === "paid" ? "Pago" : payment.status === "simulated" ? "Simulado" : "Programado"}
                                          </Badge>
                                        </div>
                                        <div className="space-y-1 text-muted-foreground text-[11px]">
                                          <p>🚢 <strong>Contêiner:</strong> {container.title}</p>
                                          <p>💵 <strong>Valor:</strong> {formatBrl(payment.amountBrl)} (US$ {payment.amountUsd.toLocaleString()})</p>
                                          <p>📅 <strong>Semana:</strong> {w.monthName} • {w.weekLabel}</p>
                                        </div>
                                        <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-1.5">
                                          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                            Simulador What-If:
                                          </span>
                                          <div className="grid grid-cols-2 gap-1.5">
                                            <Button
                                              variant="outline"
                                              size="sm"
                                              onClick={() => onMovePayment(container.id, payment.type, w.id, "prev")}
                                              className="h-7 text-[10px] gap-1 cursor-pointer"
                                            >
                                              <ArrowLeft className="w-3 h-3" /> Adiantar 1 Sem
                                            </Button>
                                            <Button
                                              variant="outline"
                                              size="sm"
                                              onClick={() => onMovePayment(container.id, payment.type, w.id, "next")}
                                              className="h-7 text-[10px] gap-1 cursor-pointer bg-primary/10 text-primary border-primary/30 hover:bg-primary/20"
                                            >
                                              Postergar 1 Sem <ArrowRight className="w-3 h-3" />
                                            </Button>
                                          </div>
                                        </div>
                                      </div>
                                    </PopoverContent>
                                  </Popover>
                                </td>
                              );
                            })
                          )
                        : monthsHierarchy.map((m) => {
                            const paymentsInMonth = container.payments.filter((p) => p.weekId.startsWith(m.key));

                            if (paymentsInMonth.length === 0) {
                              return (
                                <td
                                  key={`cell-m-${container.id}-${m.key}`}
                                  className="px-2 py-1.5 text-center border-b border-r border-zinc-200 dark:border-zinc-800"
                                />
                              );
                            }

                            const isSingle = paymentsInMonth.length === 1;
                            if (isSingle) {
                              const p = paymentsInMonth[0];
                              const isSignal = p.type === "signal_30";
                              const isShip = p.type === "shipping_70";
                              const cardTheme = isSignal
                                ? {
                                    td: "bg-amber-50 hover:bg-amber-100/90 dark:bg-amber-950/40 dark:hover:bg-amber-900/60 border-b border-r border-amber-200/80 dark:border-amber-800/60",
                                    dot: "bg-amber-500",
                                    money: "text-amber-950 dark:text-amber-100 font-mono text-[11.5px] font-bold tracking-tight",
                                    tag: "text-amber-800/75 dark:text-amber-300/75 text-[10px] font-normal",
                                    label: "30% Sinal",
                                  }
                                : isShip
                                ? {
                                    td: "bg-purple-50 hover:bg-purple-100/90 dark:bg-purple-950/40 dark:hover:bg-purple-900/60 border-b border-r border-purple-200/80 dark:border-purple-800/60",
                                    dot: "bg-purple-500",
                                    money: "text-purple-950 dark:text-purple-100 font-mono text-[11.5px] font-bold tracking-tight",
                                    tag: "text-purple-800/75 dark:text-purple-300/75 text-[10px] font-normal",
                                    label: "70% Emb.",
                                  }
                                : {
                                    td: "bg-emerald-50 hover:bg-emerald-100/90 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/60 border-b border-r border-emerald-200/80 dark:border-emerald-800/60",
                                    dot: "bg-emerald-500",
                                    money: "text-emerald-950 dark:text-emerald-100 font-mono text-[11.5px] font-bold tracking-tight",
                                    tag: "text-emerald-800/75 dark:text-emerald-300/75 text-[10px] font-normal",
                                    label: "Nacionaliz.",
                                  };

                              return (
                                <td
                                  key={`cell-m-${container.id}-${m.key}`}
                                  className={cn(
                                    "p-0 text-center transition-colors relative",
                                    cardTheme.td
                                  )}
                                >
                                  <div className="w-full h-full min-h-[35px] px-2 py-1 flex items-center justify-center gap-1.5">
                                    {/* Dinheiro Evidente / Protagonista */}
                                    <span className={cn("whitespace-nowrap", cardTheme.money)}>
                                      {formatBrl(p.amountBrl)}
                                    </span>
                                    {/* Percentual / Etapa Secundário */}
                                    <span className={cn("whitespace-nowrap", cardTheme.tag)}>
                                      {cardTheme.label}
                                    </span>
                                  </div>
                                </td>
                              );
                            }

                            return (
                              <td
                                key={`cell-m-${container.id}-${m.key}`}
                                className="p-1 text-center border-b border-r border-zinc-200 dark:border-zinc-800"
                              >
                                <div className="flex gap-1 items-center justify-center h-full">
                                  {paymentsInMonth.map((p) => {
                                    const isSignal = p.type === "signal_30";
                                    const isShip = p.type === "shipping_70";
                                    const cardTheme = isSignal
                                      ? {
                                          bg: "bg-amber-100/80 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800",
                                          dot: "bg-amber-500",
                                          money: "text-amber-950 dark:text-amber-100 font-mono font-bold text-[10px]",
                                          tag: "text-amber-800/75 dark:text-amber-300/75 text-[9px] font-normal",
                                          label: "Sinal",
                                        }
                                      : isShip
                                      ? {
                                          bg: "bg-purple-100/80 dark:bg-purple-950/60 border-purple-200 dark:border-purple-800",
                                          dot: "bg-purple-500",
                                          money: "text-purple-950 dark:text-purple-100 font-mono font-bold text-[10px]",
                                          tag: "text-purple-800/75 dark:text-purple-300/75 text-[9px] font-normal",
                                          label: "Emb.",
                                        }
                                      : {
                                          bg: "bg-emerald-100/80 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800",
                                          dot: "bg-emerald-500",
                                          money: "text-emerald-950 dark:text-emerald-100 font-mono font-bold text-[10px]",
                                          tag: "text-emerald-800/75 dark:text-emerald-300/75 text-[9px] font-normal",
                                          label: "Nac.",
                                        };

                                    return (
                                      <div
                                        key={`${container.id}-${p.type}-${p.weekId}`}
                                        className={cn(
                                          "flex-1 flex items-center justify-center gap-1 px-1.5 py-1 rounded-[4px] border shadow-2xs",
                                          cardTheme.bg
                                        )}
                                      >
                                        <span className={cn("whitespace-nowrap", cardTheme.money)}>
                                          {formatBrl(p.amountBrl)}
                                        </span>
                                        <span className={cn("whitespace-nowrap opacity-80", cardTheme.tag)}>
                                          {cardTheme.label}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              </td>
                            );
                          })}

                      {/* 5. TOTAL CONTÊINER */}
                      <td className="px-3.5 py-1.5 text-right font-mono border-b border-l border-zinc-200 dark:border-zinc-800 bg-white group-hover:bg-zinc-50/80 dark:bg-zinc-900">
                        <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                          {formatBrl(container.totalCostBrl)}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>

            {/* ── 3. O RODAPÉ FIXO COM SALDO FINAL DE CAIXA DA SEMANA ── */}
            <tfoot className="sticky bottom-0 z-30 bg-zinc-50 dark:bg-zinc-900 text-xs shadow-[0_-3px_6px_-2px_rgba(0,0,0,0.06)]">
              <tr className="bg-zinc-50 dark:bg-zinc-900 text-xs h-9">
                {/* 1. Seletor vazio */}
                <td className="sticky left-0 z-30 bg-zinc-50 dark:bg-zinc-900 px-2.5 py-1.5 border-t-2 border-zinc-300 dark:border-zinc-700 border-r border-zinc-200 dark:border-zinc-800" />

                {/* 2. Contêiner */}
                <td className="sticky left-9 z-30 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-1.5 border-t-2 border-zinc-300 dark:border-zinc-700 border-r border-zinc-200 dark:border-zinc-800 min-w-[260px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.04)]">
                  {renderColumnCalculation("container")}
                </td>

                {/* 4. Colunas de Semanas ou Meses */}
                {granularity === "week_and_month"
                  ? monthsHierarchy.map((m) =>
                      m.weeks.map((w) => (
                        <td
                          key={`foot-w-${w.id}`}
                          className="px-1 py-1.5 border-t-2 border-zinc-300 dark:border-zinc-700 border-r border-zinc-200 dark:border-zinc-800 text-center bg-zinc-50 dark:bg-zinc-900"
                        >
                          {renderColumnCalculation(w.id, w)}
                        </td>
                      ))
                    )
                  : monthsHierarchy.map((m) => (
                      <td
                        key={`foot-m-${m.key}`}
                        className="px-2 py-1.5 border-t-2 border-zinc-300 dark:border-zinc-700 border-r border-zinc-200 dark:border-zinc-800 text-center bg-zinc-50 dark:bg-zinc-900"
                      >
                        {renderColumnCalculation(m.key, undefined, m.key)}
                      </td>
                    ))}

                {/* 5. Total Contêiner */}
                <td className="px-3.5 py-1.5 text-right border-t-2 border-zinc-300 dark:border-zinc-700 border-l border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                  <div className="flex justify-end">
                    {renderColumnCalculation("totalCost")}
                  </div>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
