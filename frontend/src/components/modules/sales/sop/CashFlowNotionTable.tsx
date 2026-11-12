"use client";

import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import React, { useState, useMemo } from "react";
import {
  Ship,
  Calendar,
  DollarSign,
  Search,
  RotateCcw,
  SlidersHorizontal,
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
  Pin,
  PinOff,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { BareButton, Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { SegmentedControl } from "@/components/ui/segmented-control";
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
  "bg-indigo-600",
  "bg-red-600",
  "bg-teal-500",
  "bg-zinc-800",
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
        <BareButton
          type="button"
          className="w-full h-full min-h-[35px] px-2 py-1 flex items-center justify-center gap-1.5 transition-all cursor-pointer select-none"
          title="Clique para lançar ou alterar Aporte / Empréstimo nesta semana"
        >
          {amount > 0 ? (
            <>
              {/* Dinheiro Evidente / Protagonista */}
              <span className="whitespace-nowrap text-blue-950 dark:text-blue-100 font-mono text-xs font-semibold tracking-tight">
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
        </BareButton>
      </PopoverTrigger>
      <PopoverContent align="center" className="w-64 p-3 text-xs shadow-xl rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316]">
        <div className="space-y-2">
          <div className="flex items-center justify-between border-b border-zinc-200/70 dark:border-zinc-800/70 pb-1.5">
            <span className="font-semibold text-foreground text-xs flex items-center gap-1.5">
              <Landmark className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              Aporte ou Empréstimo
            </span>
            <Badge variant="outline" size="xs" className="font-mono">
              {weekId}
            </Badge>
          </div>

          <div className="space-y-1 text-muted-foreground text-[11px]">
            <p>Injeção de capital ou empréstimo para cobertura de fluxo de caixa.</p>
          </div>

          <div className="space-y-1 pt-1">
            <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Valor (R$)</label>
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
            <BareButton
              type="button"
              onClick={() => { setVal("50000"); handleApply(50000); }}
              className="px-1.5 py-1 text-[10px] font-mono bg-zinc-100 dark:bg-zinc-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded text-center cursor-pointer transition-colors"
            >
              +50k
            </BareButton>
            <BareButton
              type="button"
              onClick={() => { setVal("150000"); handleApply(150000); }}
              className="px-1.5 py-1 text-[10px] font-mono bg-zinc-100 dark:bg-zinc-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded text-center cursor-pointer transition-colors"
            >
              +150k
            </BareButton>
            <BareButton
              type="button"
              onClick={() => { setVal("300000"); handleApply(300000); }}
              className="px-1.5 py-1 text-[10px] font-mono bg-zinc-100 dark:bg-zinc-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded text-center cursor-pointer transition-colors"
            >
              +300k
            </BareButton>
          </div>

          <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70 flex items-center justify-between gap-1.5">
            {amount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => { setVal(""); handleApply(0); }}
                className="h-7 text-[11px] text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 px-2 cursor-pointer"
              >
                Remover
              </Button>
            )}
            <Button
              size="sm"
              onClick={() => handleApply(Number(val) || 0)}
              className="ml-auto"
            >
              Salvar Aporte
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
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
            <div className="w-4 h-4 rounded-sm bg-zinc-800 text-white dark:bg-zinc-200 dark:text-zinc-900 flex items-center justify-center shrink-0 font-bold text-[10px]">
              =
            </div>
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
              Saldo Final de Caixa
            </span>
          </div>
          <Badge variant="secondary" size="xs" className="shrink-0">
            {granularity === "week_and_month" ? "Semanal" : "Mensal"}
          </Badge>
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
  // Pode ser renderizado dentro de <TableHeader> (fixado no topo) ou dentro de <TableBody> (rolável)
  const renderFinancialRows = (isPinned: boolean) => {
    const leftZIndex = isPinned ? "z-50" : "z-20";
    return (
      <React.Fragment key="financial-summary-rows">
        {/* 1.1 ENTRADAS DE DINHEIRO */}
        <TableRow className="bg-white hover:bg-zinc-50/60 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 transition-colors h-9">
          <TableCell className={cn("sticky left-0 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-center border-b border-r border-zinc-200 dark:border-zinc-800", leftZIndex)} />
          <TableCell className={cn("sticky left-9 bg-white dark:bg-zinc-900 px-3.5 py-1.5 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[260px]", leftZIndex)}>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded-sm bg-emerald-500 text-white flex items-center justify-center shrink-0">
                <ArrowUpRight className="w-3 h-3" />
              </div>
              <span className="text-[13px] font-medium text-emerald-700 dark:text-emerald-400">
                Entradas de dinheiro
              </span>
            </div>
          </TableCell>
          {granularity === "week_and_month"
            ? monthsHierarchy.map((m) =>
                m.weeks.map((w) => (
                  <TableCell
                    key={`draw-${w.id}`}
                    className="px-2 py-1 text-right font-mono text-emerald-600 dark:text-emerald-400 border-b border-r border-zinc-200 dark:border-zinc-800 text-[11px] font-normal bg-white dark:bg-zinc-900"
                  >
                    +{formatBrl(w.marketplaceWithdrawals)}
                  </TableCell>
                ))
              )
            : monthsHierarchy.map((m) => {
                const monthSum = m.weeks.reduce((acc, w) => acc + w.marketplaceWithdrawals, 0);
                return (
                  <TableCell
                    key={`draw-m-${m.key}`}
                    className="px-3 py-1 text-right font-mono text-emerald-600 dark:text-emerald-400 border-b border-r border-zinc-200 dark:border-zinc-800 text-[11px] font-normal bg-white dark:bg-zinc-900"
                  >
                    +{formatBrl(monthSum)}
                  </TableCell>
                );
              })}
          <TableCell className="px-3 py-1.5 text-right font-mono font-medium text-emerald-600 dark:text-emerald-400 border-b border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs">
            +{formatBrl(displayedWeeks.reduce((acc, w) => acc + w.marketplaceWithdrawals, 0))}
          </TableCell>
        </TableRow>

        {/* 1.2 SAÍDAS DE DINHEIRO */}
        <TableRow className="bg-white hover:bg-zinc-50/60 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 transition-colors h-9">
          <TableCell className={cn("sticky left-0 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-center border-b border-r border-zinc-200 dark:border-zinc-800", leftZIndex)} />
          <TableCell className={cn("sticky left-9 bg-white dark:bg-zinc-900 px-3.5 py-1.5 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[260px]", leftZIndex)}>
            <div className="flex items-center justify-between gap-2 w-full">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-4 h-4 rounded-sm bg-rose-500 text-white flex items-center justify-center shrink-0">
                  <ArrowDownRight className="w-3 h-3" />
                </div>
                <span className="text-[13px] font-medium text-rose-700 dark:text-rose-400 truncate">
                  Saídas de dinheiro
                </span>
              </div>
              <BareButton
                type="button"
                onClick={() => setExpandOutflowDetails(!expandOutflowDetails)}
                className="text-[10px] text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 flex items-center gap-0.5 cursor-pointer"
                title="Ver detalhamento de Contêineres e Despesas Operacionais"
              >
                <span>{expandOutflowDetails ? "Ocultar" : "Detalhes"}</span>
                <ChevronDown className={cn("w-2.5 h-2.5 transition-transform", expandOutflowDetails && "rotate-180")} />
              </BareButton>
            </div>
          </TableCell>
          {granularity === "week_and_month"
            ? monthsHierarchy.map((m) =>
                m.weeks.map((w) => {
                  const totalOutflows = w.containerOutflows + w.operatingExpenses;
                  return (
                    <TableCell
                      key={`exp-${w.id}`}
                      className="px-2 py-1 text-right font-mono text-rose-600 dark:text-rose-400 border-b border-r border-zinc-200 dark:border-zinc-800 text-[11px] font-normal bg-white dark:bg-zinc-900"
                    >
                      -{formatBrl(totalOutflows)}
                    </TableCell>
                  );
                })
              )
            : monthsHierarchy.map((m) => {
                const monthOutflows = m.weeks.reduce((acc, w) => acc + w.containerOutflows + w.operatingExpenses, 0);
                return (
                  <TableCell
                    key={`exp-m-${m.key}`}
                    className="px-3 py-1 text-right font-mono text-rose-600 dark:text-rose-400 border-b border-r border-zinc-200 dark:border-zinc-800 text-[11px] font-normal bg-white dark:bg-zinc-900"
                  >
                    -{formatBrl(monthOutflows)}
                  </TableCell>
                );
              })}
          <TableCell className="px-3 py-1.5 text-right font-mono font-medium text-rose-600 dark:text-rose-400 border-b border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs">
            -{formatBrl(displayedWeeks.reduce((acc, w) => acc + w.containerOutflows + w.operatingExpenses, 0))}
          </TableCell>
        </TableRow>

        {/* 1.2.1 SUB-LINHAS QUANDO DETALHES ESTIVER EXPANDIDO */}
        {expandOutflowDetails && (
          <>
            <TableRow className="bg-zinc-50 dark:bg-zinc-900 text-[11px]">
              <TableCell className={cn("sticky left-0 bg-zinc-50 dark:bg-zinc-900 border-b border-r border-zinc-200 dark:border-zinc-800", leftZIndex)} />
              <TableCell className={cn("sticky left-9 bg-zinc-50 dark:bg-zinc-900 pl-8 pr-3.5 py-1 text-zinc-500 dark:text-zinc-400 border-b border-r border-zinc-200 dark:border-zinc-800 text-[11px]", leftZIndex)}>
                <span>↳ Desembolsos Contêineres</span>
              </TableCell>
              {granularity === "week_and_month"
                ? monthsHierarchy.map((m) =>
                    m.weeks.map((w) => (
                      <TableCell
                        key={`sub-cont-${w.id}`}
                        className="px-2 py-0.5 text-right font-mono text-indigo-600 dark:text-indigo-400 border-b border-r border-zinc-200 dark:border-zinc-800 text-[10px] bg-zinc-50 dark:bg-zinc-900"
                      >
                        {w.containerOutflows > 0 ? `-${formatBrl(w.containerOutflows)}` : "—"}
                      </TableCell>
                    ))
                  )
                : monthsHierarchy.map((m) => {
                    const sumCont = m.weeks.reduce((acc, w) => acc + w.containerOutflows, 0);
                    return (
                      <TableCell
                        key={`sub-cont-m-${m.key}`}
                        className="px-3 py-0.5 text-right font-mono text-indigo-600 dark:text-indigo-400 border-b border-r border-zinc-200 dark:border-zinc-800 text-[10px] bg-zinc-50 dark:bg-zinc-900"
                      >
                        {sumCont > 0 ? `-${formatBrl(sumCont)}` : "—"}
                      </TableCell>
                    );
                  })}
              <TableCell className="px-3 py-0.5 text-right font-mono text-indigo-600 dark:text-indigo-400 border-b border-l border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-[10px]">
                -{formatBrl(displayedWeeks.reduce((acc, w) => acc + w.containerOutflows, 0))}
              </TableCell>
            </TableRow>

            <TableRow className="bg-zinc-50 dark:bg-zinc-900 text-[11px]">
              <TableCell className={cn("sticky left-0 bg-zinc-50 dark:bg-zinc-900 border-b border-r border-zinc-200 dark:border-zinc-800", leftZIndex)} />
              <TableCell className={cn("sticky left-9 bg-zinc-50 dark:bg-zinc-900 pl-8 pr-3.5 py-1 text-zinc-500 dark:text-zinc-400 border-b border-r border-zinc-200 dark:border-zinc-800 text-[11px]", leftZIndex)}>
                <span>↳ Despesas Operacionais</span>
              </TableCell>
              {granularity === "week_and_month"
                ? monthsHierarchy.map((m) =>
                    m.weeks.map((w) => (
                      <TableCell
                        key={`sub-op-${w.id}`}
                        className="px-2 py-0.5 text-right font-mono text-zinc-500 dark:text-zinc-400 border-b border-r border-zinc-200 dark:border-zinc-800 text-[10px] bg-zinc-50 dark:bg-zinc-900"
                      >
                        -{formatBrl(w.operatingExpenses)}
                      </TableCell>
                    ))
                  )
                : monthsHierarchy.map((m) => {
                    const sumOp = m.weeks.reduce((acc, w) => acc + w.operatingExpenses, 0);
                    return (
                      <TableCell
                        key={`sub-op-m-${m.key}`}
                        className="px-3 py-0.5 text-right font-mono text-zinc-500 dark:text-zinc-400 border-b border-r border-zinc-200 dark:border-zinc-800 text-[10px] bg-zinc-50 dark:bg-zinc-900"
                      >
                        -{formatBrl(sumOp)}
                      </TableCell>
                    );
                  })}
              <TableCell className="px-3 py-0.5 text-right font-mono text-zinc-500 dark:text-zinc-400 border-b border-l border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-[10px]">
                -{formatBrl(displayedWeeks.reduce((acc, w) => acc + w.operatingExpenses, 0))}
              </TableCell>
            </TableRow>
          </>
        )}

        {/* 1.3 APORTES E EMPRÉSTIMOS */}
        <TableRow className="bg-white hover:bg-zinc-50/60 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 transition-colors h-9">
          <TableCell className={cn("sticky left-0 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-center border-b border-r border-zinc-200 dark:border-zinc-800", leftZIndex)} />
          <TableCell className={cn("sticky left-9 bg-white dark:bg-zinc-900 px-3.5 py-1.5 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[260px]", leftZIndex)}>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded-sm bg-blue-500 text-white flex items-center justify-center shrink-0">
                <Landmark className="w-3 h-3" />
              </div>
              <span className="text-[13px] font-medium text-blue-700 dark:text-blue-400">
                Aportes e empréstimos
              </span>
            </div>
          </TableCell>
          {granularity === "week_and_month"
            ? monthsHierarchy.map((m) =>
                m.weeks.map((w) => (
                  <TableCell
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
                  </TableCell>
                ))
              )
            : monthsHierarchy.map((m) => {
                const monthAporte = m.weeks.reduce((acc, w) => acc + w.specialInflows, 0);
                return (
                  <TableCell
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
                        <span className="whitespace-nowrap text-blue-950 dark:text-blue-100 font-mono text-xs font-semibold tracking-tight">
                          +{formatBrl(monthAporte)}
                        </span>
                        <span className="whitespace-nowrap text-blue-800/75 dark:text-blue-300/75 text-[10px] font-normal">
                          Aporte
                        </span>
                      </div>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                );
              })}
          <TableCell className="px-3 py-1.5 text-right font-mono font-medium text-blue-600 dark:text-blue-400 border-b border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs">
            +{formatBrl(displayedWeeks.reduce((acc, w) => acc + w.specialInflows, 0))}
          </TableCell>
        </TableRow>

        {/* 1.4 SALDO DE CAIXA */}
        <TableRow className="bg-zinc-50 dark:bg-zinc-900 transition-colors h-9">
          <TableCell className={cn("sticky left-0 bg-zinc-50 dark:bg-zinc-900 px-2.5 py-1.5 text-center border-b border-r border-zinc-200/80 dark:border-zinc-800/80", leftZIndex)} />
          <TableCell className={cn("sticky left-9 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-1.5 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 min-w-[260px]", leftZIndex)}>
            <div className="flex items-center justify-between gap-2 w-full">
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 rounded-sm bg-zinc-800 text-white dark:bg-zinc-200 dark:text-zinc-900 flex items-center justify-center shrink-0 font-bold text-[10px]">
                  =
                </div>
                <span className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                  Saldo de Caixa
                </span>
              </div>
              <Badge variant="secondary" size="xs">
                {granularity === "week_and_month" ? "Semanal" : "Mensal"}
              </Badge>
            </div>
          </TableCell>
          {granularity === "week_and_month"
            ? monthsHierarchy.map((m) =>
                m.weeks.map((w) => {
                  const isNeg = w.finalBalance < 0;
                  const isLow = w.finalBalance >= 0 && w.finalBalance < 150000;
                  return (
                    <TableCell
                      key={`bal-${w.id}`}
                      className={cn(
                        "px-2 py-1.5 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80 text-[11px] bg-zinc-50 dark:bg-zinc-900",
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
                    </TableCell>
                  );
                })
              )
            : monthsHierarchy.map((m) => {
                const lastWeek = m.weeks[m.weeks.length - 1];
                const bal = lastWeek ? lastWeek.finalBalance : 0;
                const isNeg = bal < 0;
                const isLow = bal >= 0 && bal < 150000;
                return (
                  <TableCell
                    key={`bal-m-${m.key}`}
                    className={cn(
                      "px-3 py-1.5 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80 text-[11px] bg-zinc-50 dark:bg-zinc-900",
                      isNeg
                        ? "text-rose-600 font-medium"
                        : isLow
                        ? "text-amber-600 font-medium"
                        : "text-emerald-600 font-medium"
                    )}
                  >
                    {formatBrl(bal)}
                  </TableCell>
                );
              })}
          <TableCell className="px-3 py-1.5 text-right font-mono font-medium text-zinc-900 dark:text-zinc-100 border-b border-l border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-zinc-900 text-xs">
            {displayedWeeks.length > 0
              ? formatBrl(displayedWeeks[displayedWeeks.length - 1].finalBalance)
              : "—"}
          </TableCell>
        </TableRow>
      </React.Fragment>
    );
  };

  return (
    <section aria-label="Fluxo de caixa e contêineres" className="w-full font-sans">
      <div
        data-slot="sop-cashflow-table"
        className="overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 px-4 py-3 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">Cronograma de Caixa</h2>
            <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">Fluxo semanal de caixa e pagamentos de contêineres.</p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {selectedIds.size > 0 && (
              <div className="flex items-center gap-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#18181b] px-2.5 py-1 text-xs text-foreground animate-in fade-in">
                <span>{selectedIds.size} selecionado(s)</span>
                <BareButton
                  onClick={() => setSelectedIds(new Set())}
                  className="ml-1 text-[11px] underline opacity-70 hover:opacity-100 cursor-pointer"
                >
                  Desmarcar
                </BareButton>
              </div>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={onResetSchedule}
              title="Restaurar o cronograma original da planilha"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Resetar Cronograma</span>
            </Button>
          </div>
        </div>

        {/* ── 1. BARRA DE CONTROLE SUPERIOR ── */}
        <div className="flex flex-wrap items-center gap-2.5 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] px-4 py-3 sm:px-6 sm:py-4">
        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Busca textual */}
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar contêiner, código, SKU..."
              className="h-8 pl-8 text-xs bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80 rounded-lg shadow-none placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
            />
          </div>

          {/* Granularidade: Semana & Mês vs Mês Consolidado */}
          <SegmentedControl
            size="sm"
            layoutId="cashflow-granularity"
            value={granularity}
            onChange={(val) => setGranularity(val as "week_and_month" | "month_only")}
            items={[
              { id: "week_and_month", label: "Por Semana e Mês", icon: Calendar },
              { id: "month_only", label: "Consolidado por Mês", icon: Layers },
            ]}
          />

          {/* Filtro de Período / Ano */}
          <SegmentedControl
            size="sm"
            layoutId="cashflow-year-filter"
            value={yearFilter}
            onChange={(val) => setYearFilter(val as "all" | "2026" | "2027")}
            items={[
              { id: "2026", label: "2026 (7m)" },
              { id: "2027", label: "2027 (12m)" },
              { id: "all", label: "Todos (19m)" },
            ]}
          />

          {/* Toggle de Linhas Financeiras */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowFinancialRows(!showFinancialRows)}
            className={cn(
              showFinancialRows
                ? "bg-zinc-100/80 dark:bg-zinc-800/80 text-foreground"
                : "text-muted-foreground"
            )}
            title="Alternar exibição de Entradas, Saídas, Aportes e Saldo de Caixa"
          >
            {showFinancialRows ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{showFinancialRows ? "Linhas Financeiras" : "Ocultar Financeiro"}</span>
          </Button>

          {/* Toggle de Fixar / Desafixar Linhas Financeiras no Topo */}
          {showFinancialRows && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPinFinancialRows(!pinFinancialRows)}
              className={cn(
                pinFinancialRows
                  ? "bg-zinc-100/80 dark:bg-zinc-800/80 text-foreground font-medium"
                  : "text-muted-foreground"
              )}
              title={pinFinancialRows ? "Desafixar linhas financeiras do topo" : "Fixar linhas financeiras no topo da tabela"}
            >
              {pinFinancialRows ? (
                <Pin className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 fill-indigo-600/20" />
              ) : (
                <PinOff className="w-3.5 h-3.5" />
              )}
              <span>{pinFinancialRows ? "Financeiro Fixo" : "Fixar Financeiro"}</span>
            </Button>
          )}
        </div>

      </div>

      {/* ── 2. TABELA DE CAIXA MOLEUI ── */}
        <div className="overflow-auto select-none max-h-[calc(100dvh-304px)]">
          <Table className="w-full text-left border-separate border-spacing-0 text-xs">
            {/* CABEÇALHO MOLEUI */}
            <TableHeader className="sticky top-0 z-40 bg-zinc-50 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 font-medium text-[11px]">
              {/* LINHA 1 DO CABEÇALHO: MÊS (COLSPAN) */}
              <TableRow className="bg-zinc-50 dark:bg-zinc-900">
                {/* 1. SELETOR (ROWSPAN) */}
                <TableHead
                  rowSpan={granularity === "week_and_month" ? 2 : 1}
                  className="sticky left-0 z-50 bg-zinc-50 dark:bg-zinc-900 w-9 px-2.5 py-2 text-center border-b border-r border-zinc-200/80 dark:border-zinc-800/80 align-middle"
                >
                  <div className="flex items-center justify-center">
                    <Checkbox
                      size="sm"
                      checked={isIndeterminate ? "indeterminate" : isAllSelected}
                      onClick={(event) => event.stopPropagation()}
                      onCheckedChange={() => toggleSelectAll()}
                      aria-label="Selecionar todos os contêineres"
                    />
                  </div>
                </TableHead>

                {/* 2. CONTÊINER (ROWSPAN) */}
                <TableHead
                  rowSpan={granularity === "week_and_month" ? 2 : 1}
                  className="sticky left-9 z-50 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 min-w-[260px] align-middle font-medium text-zinc-500 dark:text-zinc-400 text-[11px]"
                >
                  <div className="flex items-center gap-1.5">
                    <Ship className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    <span>Contêiner</span>
                  </div>
                </TableHead>

                {/* 4. MESES NO TOPO (COLSPAN COM AS SEMANAS) */}
                {monthsHierarchy.map((m) => {
                  const colSpan = granularity === "week_and_month" ? m.weeks.length : 1;
                  return (
                    <TableHead
                      key={`header-month-${m.key}`}
                      colSpan={colSpan}
                      className="px-3 py-1.5 text-center border-b border-r border-zinc-200/80 dark:border-zinc-800/80 font-medium text-[11px] text-zinc-600 dark:text-zinc-300 bg-zinc-50 dark:bg-zinc-900"
                    >
                      <div className="flex items-center justify-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        <span>{m.label}</span>
                        {m.isRealized && (
                          <Badge variant="secondary" size="xs">
                            Realizado
                          </Badge>
                        )}
                      </div>
                    </TableHead>
                  );
                })}

                {/* 5. TOTAL CONTÊINER (ROWSPAN) */}
                <TableHead
                  rowSpan={granularity === "week_and_month" ? 2 : 1}
                  className="px-3.5 py-2 text-right min-w-[130px] border-b border-l border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-zinc-900 align-middle font-medium text-zinc-500 dark:text-zinc-400 text-[11px]"
                >
                  <div className="flex items-center justify-end gap-1.5">
                    <DollarSign className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    <span>Total</span>
                  </div>
                </TableHead>
              </TableRow>

              {/* LINHA 2 DO CABEÇALHO: AS SEMANAS SOB CADA MÊS */}
              {granularity === "week_and_month" && (
                <TableRow className="bg-zinc-50 dark:bg-zinc-900 text-[11px]">
                  {monthsHierarchy.map((m) =>
                    m.weeks.map((w) => (
                      <TableHead
                        key={`header-week-${w.id}`}
                        className="px-2 py-1.5 text-center font-normal border-b border-r border-zinc-200/80 dark:border-zinc-800/80 min-w-[135px] text-zinc-500 dark:text-zinc-400 bg-zinc-50 dark:bg-zinc-900"
                      >
                        <div className="flex items-center justify-center gap-1">
                          <span className="font-normal text-zinc-600 dark:text-zinc-300">{w.weekLabel.split("(")[0].trim()}</span>
                          <span className="text-[10px] text-zinc-400 font-normal">({w.displayDate})</span>
                        </div>
                      </TableHead>
                    ))
                  )}
                </TableRow>
              )}

              {/* ── LINHAS FINANCEIRAS FIXADAS (PINNED) DENTRO DO <TableHeader> ── */}
              {showFinancialRows && pinFinancialRows && renderFinancialRows(true)}
            </TableHeader>

            {/* CORPO DA TABELA: CONTÊINERES (+ LINHAS FINANCEIRAS QUANDO NÃO FIXADAS) */}
            <TableBody className="font-sans">
              {/* ── 1. LINHAS FINANCEIRAS NÃO-FIXADAS (ROLÁVEIS) ── */}
              {showFinancialRows && !pinFinancialRows && renderFinancialRows(false)}

              {/* ── 2. OS CONTÊINERES COM TRANCHES EM PÍLULAS HORIZONTAIS ── */}
              {filteredContainers.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={displayedWeeks.length + 3}
                    className="p-0 border-b border-zinc-200/80 dark:border-zinc-800/80"
                  >
                    <EmptyState
                      size="sm"
                      icon={<Ship className="h-5 w-5" />}
                      title="Nenhum contêiner encontrado com os filtros."
                      action={
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setSearchTerm("")}
                        >
                          Limpar busca
                        </Button>
                      }
                    />
                  </TableCell>
                </TableRow>
              ) : (
                filteredContainers.map((container, index) => {
                  const isSelected = selectedIds.has(container.id);
                  const squircleColor =
                    SQUIRCLE_PALETTES[container.id % SQUIRCLE_PALETTES.length];

                  return (
                    <TableRow
                      key={container.id}
                      className={cn(
                        "group bg-white hover:bg-zinc-50/80 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 border-b border-zinc-100 dark:border-zinc-800/60 transition-colors h-9",
                        isSelected && "bg-zinc-50/90 dark:bg-zinc-800/60"
                      )}
                    >
                      {/* 1. SELETOR (CHECKBOX STICKY) */}
                      <TableCell className="sticky left-0 z-20 bg-white group-hover:bg-zinc-50/80 dark:bg-zinc-900 dark:group-hover:bg-zinc-800/40 px-2.5 py-1.5 text-center border-b border-r border-zinc-200 dark:border-zinc-800">
                        <div className="flex items-center justify-center">
                          <Checkbox
                            size="sm"
                            checked={isSelected}
                            onClick={(event) => event.stopPropagation()}
                            onCheckedChange={() => toggleSelectRow(container.id)}
                            aria-label={`Selecionar contêiner ${container.code}`}
                          />
                        </div>
                      </TableCell>

                      {/* 2. CONTÊINER / OPERAÇÃO (SQUIRCLE COLORIDO SÓLIDO COMO NA REFERÊNCIA) */}
                      <TableCell className="sticky left-9 z-20 bg-white group-hover:bg-zinc-50/80 dark:bg-zinc-900 dark:group-hover:bg-zinc-800/40 px-3.5 py-1.5 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[260px]">
                        <div className="flex items-center gap-2">
                          {/* Squircle sólido geométrico sem ícone no miolo, idêntico à referência */}
                          <div
                            className={cn(
                              "w-4 h-4 rounded-sm shrink-0",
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
                      </TableCell>

                      {/* 4. COLUNAS DINÂMICAS: SEMANAS OU MESES */}
                      {granularity === "week_and_month"
                        ? monthsHierarchy.map((m) =>
                            m.weeks.map((w) => {
                              const payment = container.payments.find((p) => p.weekId === w.id);

                              // Célula vazia: espaço em branco limpo, sem traços poluídos
                              if (!payment) {
                                return (
                                  <TableCell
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
                                    money: "text-amber-950 dark:text-amber-100 font-mono text-xs font-semibold tracking-tight",
                                    tag: "text-amber-800/75 dark:text-amber-300/75 text-[10px] font-normal",
                                    label: "30% Sinal",
                                  }
                                : isShip
                                ? {
                                    td: "bg-indigo-50 hover:bg-indigo-100/90 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/60 border-b border-r border-indigo-200/80 dark:border-indigo-800/60",
                                    dot: "bg-indigo-500",
                                    money: "text-indigo-950 dark:text-indigo-100 font-mono text-xs font-semibold tracking-tight",
                                    tag: "text-indigo-800/75 dark:text-indigo-300/75 text-[10px] font-normal",
                                    label: "70% Emb.",
                                  }
                                : {
                                    td: "bg-emerald-50 hover:bg-emerald-100/90 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/60 border-b border-r border-emerald-200/80 dark:border-emerald-800/60",
                                    dot: "bg-emerald-500",
                                    money: "text-emerald-950 dark:text-emerald-100 font-mono text-xs font-semibold tracking-tight",
                                    tag: "text-emerald-800/75 dark:text-emerald-300/75 text-[10px] font-normal",
                                    label: "Nacionaliz.",
                                  };

                              return (
                                <TableCell
                                  key={`cell-${container.id}-${w.id}`}
                                  className={cn(
                                    "p-0 text-center transition-colors relative",
                                    cardTheme.td,
                                    payment.status === "simulated" && "ring-2 ring-inset ring-blue-500/70"
                                  )}
                                >
                                  <Popover>
                                    <PopoverTrigger asChild>
                                      <BareButton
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
                                          <SlidersHorizontal className="w-2.5 h-2.5 text-indigo-600 dark:text-indigo-400 shrink-0 ml-0.5" />
                                        )}
                                      </BareButton>
                                    </PopoverTrigger>
                                    <PopoverContent align="center" className="w-72 p-3.5 text-xs shadow-xl rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316]">
                                      <div className="space-y-2">
                                        <div className="flex items-center justify-between border-b border-zinc-200/70 dark:border-zinc-800/70 pb-1.5">
                                          <span className="font-semibold text-foreground">
                                            {container.code} · {payment.label}
                                          </span>
                                          <Badge variant="outline" size="xs">
                                            {payment.status === "paid" ? "Pago" : payment.status === "simulated" ? "Simulado" : "Programado"}
                                          </Badge>
                                        </div>
                                        <div className="space-y-1 text-muted-foreground text-[11px]">
                                          <p className="flex items-center gap-1.5"><Ship className="w-3 h-3 shrink-0" /> <strong>Contêiner:</strong> {container.title}</p>
                                          <p className="flex items-center gap-1.5"><DollarSign className="w-3 h-3 shrink-0" /> <strong>Valor:</strong> {formatBrl(payment.amountBrl)} (US$ {payment.amountUsd.toLocaleString()})</p>
                                          <p className="flex items-center gap-1.5"><Calendar className="w-3 h-3 shrink-0" /> <strong>Semana:</strong> {w.monthName} · {w.weekLabel}</p>
                                        </div>
                                        <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70 space-y-1.5">
                                          <span className="text-[11px] font-medium text-muted-foreground block">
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
                                </TableCell>
                              );
                            })
                          )
                        : monthsHierarchy.map((m) => {
                            const paymentsInMonth = container.payments.filter((p) => p.weekId.startsWith(m.key));

                            if (paymentsInMonth.length === 0) {
                              return (
                                <TableCell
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
                                    money: "text-amber-950 dark:text-amber-100 font-mono text-xs font-semibold tracking-tight",
                                    tag: "text-amber-800/75 dark:text-amber-300/75 text-[10px] font-normal",
                                    label: "30% Sinal",
                                  }
                                : isShip
                                ? {
                                    td: "bg-indigo-50 hover:bg-indigo-100/90 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/60 border-b border-r border-indigo-200/80 dark:border-indigo-800/60",
                                    dot: "bg-indigo-500",
                                    money: "text-indigo-950 dark:text-indigo-100 font-mono text-xs font-semibold tracking-tight",
                                    tag: "text-indigo-800/75 dark:text-indigo-300/75 text-[10px] font-normal",
                                    label: "70% Emb.",
                                  }
                                : {
                                    td: "bg-emerald-50 hover:bg-emerald-100/90 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/60 border-b border-r border-emerald-200/80 dark:border-emerald-800/60",
                                    dot: "bg-emerald-500",
                                    money: "text-emerald-950 dark:text-emerald-100 font-mono text-xs font-semibold tracking-tight",
                                    tag: "text-emerald-800/75 dark:text-emerald-300/75 text-[10px] font-normal",
                                    label: "Nacionaliz.",
                                  };

                              return (
                                <TableCell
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
                                </TableCell>
                              );
                            }

                            return (
                              <TableCell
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
                                          money: "text-amber-950 dark:text-amber-100 font-mono font-semibold text-[10px]",
                                          tag: "text-amber-800/75 dark:text-amber-300/75 text-[10px] font-normal",
                                          label: "Sinal",
                                        }
                                      : isShip
                                      ? {
                                          bg: "bg-indigo-100/80 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800",
                                          dot: "bg-indigo-500",
                                          money: "text-indigo-950 dark:text-indigo-100 font-mono font-semibold text-[10px]",
                                          tag: "text-indigo-800/75 dark:text-indigo-300/75 text-[10px] font-normal",
                                          label: "Emb.",
                                        }
                                      : {
                                          bg: "bg-emerald-100/80 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800",
                                          dot: "bg-emerald-500",
                                          money: "text-emerald-950 dark:text-emerald-100 font-mono font-semibold text-[10px]",
                                          tag: "text-emerald-800/75 dark:text-emerald-300/75 text-[10px] font-normal",
                                          label: "Nac.",
                                        };

                                    return (
                                      <div
                                        key={`${container.id}-${p.type}-${p.weekId}`}
                                        className={cn(
                                          "flex-1 flex items-center justify-center gap-1 px-1.5 py-1 rounded-sm border",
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
                              </TableCell>
                            );
                          })}

                      {/* 5. TOTAL CONTÊINER */}
                      <TableCell className="px-3.5 py-1.5 text-right font-mono border-b border-l border-zinc-200 dark:border-zinc-800 bg-white group-hover:bg-zinc-50/80 dark:bg-zinc-900">
                        <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                          {formatBrl(container.totalCostBrl)}
                        </span>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>

            {/* ── 3. O RODAPÉ FIXO COM SALDO FINAL DE CAIXA DA SEMANA ── */}
            <TableFooter className="sticky bottom-0 z-30 bg-zinc-50 dark:bg-zinc-900 text-xs">
              <TableRow className="bg-zinc-50 dark:bg-zinc-900 text-xs h-9">
                {/* 1. Seletor vazio */}
                <TableCell className="sticky left-0 z-30 bg-zinc-50 dark:bg-zinc-900 px-2.5 py-1.5 border-t border-zinc-200/80 dark:border-zinc-800/80 border-r" />

                {/* 2. Contêiner */}
                <TableCell className="sticky left-9 z-30 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-1.5 border-t border-zinc-200/80 dark:border-zinc-800/80 border-r min-w-[260px]">
                  {renderColumnCalculation("container")}
                </TableCell>

                {/* 4. Colunas de Semanas ou Meses */}
                {granularity === "week_and_month"
                  ? monthsHierarchy.map((m) =>
                      m.weeks.map((w) => (
                        <TableCell
                          key={`foot-w-${w.id}`}
                          className="px-1 py-1.5 border-t border-zinc-200/80 dark:border-zinc-800/80 border-r text-center bg-zinc-50 dark:bg-zinc-900"
                        >
                          {renderColumnCalculation(w.id, w)}
                        </TableCell>
                      ))
                    )
                  : monthsHierarchy.map((m) => (
                      <TableCell
                        key={`foot-m-${m.key}`}
                        className="px-2 py-1.5 border-t border-zinc-200/80 dark:border-zinc-800/80 border-r text-center bg-zinc-50 dark:bg-zinc-900"
                      >
                        {renderColumnCalculation(m.key, undefined, m.key)}
                      </TableCell>
                    ))}

                {/* 5. Total Contêiner */}
                <TableCell className="px-3.5 py-1.5 text-right border-t border-zinc-200/80 dark:border-zinc-800/80 border-l bg-zinc-50 dark:bg-zinc-900">
                  <div className="flex justify-end">
                    {renderColumnCalculation("totalCost")}
                  </div>
                </TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </div>
      </div>
    </section>
  );
}
