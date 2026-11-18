"use client";

import { BareButton } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import React, { useState, useMemo } from "react";
import { formatCurrency, cn } from "@/lib/utils";
import { TagBadge } from "@/components/ui/tag-badge";
import { Input } from "@/components/ui/input";
import {
  NOVOON_MONTHLY_BALANCES,
  NovoonMonthlyBalance,
} from "@/data/novoon-dre-data";
import {
  Search,
  Store,
  Package,
  ShoppingCart,
  TrendingUp,
  Percent,
  Truck,
  ArrowUpDown,
  Calendar,
} from "lucide-react";

export const AVAILABLE_BALANCE_MONTHS = [
  { key: "2025-12", label: "Dez/2025" },
  { key: "2026-01", label: "Jan/2026" },
  { key: "2026-02", label: "Fev/2026" },
  { key: "2026-03", label: "Mar/2026" },
  { key: "2026-04", label: "Abr/2026" },
  { key: "2026-05", label: "Mai/2026" },
  { key: "2026-06", label: "Jun/2026" },
  { key: "2026-07", label: "Jul/2026" },
  { key: "2026-08", label: "Ago/2026" },
  { key: "2026-09", label: "Set/2026" },
];

interface DREMonthlyBalanceTableProps {
  selectedMonthKey: string;
  onSelectMonthKey?: (monthKey: string) => void;
}

type BalanceSortField =
  | "code"
  | "name"
  | "quantity"
  | "totalSales"
  | "marginAmount"
  | "marginPct";

export function DREMonthlyBalanceTable({
  selectedMonthKey,
  onSelectMonthKey,
}: DREMonthlyBalanceTableProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [sortField, setSortField] = useState<BalanceSortField>("totalSales");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");
  const [localMonthKey, setLocalMonthKey] = useState(selectedMonthKey);

  const activeKey = onSelectMonthKey ? selectedMonthKey : localMonthKey;

  // Get available monthly balance or default to the latest available (2026-09)
  const balanceData: NovoonMonthlyBalance | undefined = useMemo(() => {
    if (NOVOON_MONTHLY_BALANCES[activeKey]) {
      return NOVOON_MONTHLY_BALANCES[activeKey];
    }
    return NOVOON_MONTHLY_BALANCES["2026-09"];
  }, [activeKey]);

  const filteredAndSortedSkus = useMemo(() => {
    if (!balanceData) return [];
    const list = balanceData.skus.filter((item) => {
      if (!searchTerm.trim()) return true;
      const term = searchTerm.toLowerCase();
      return (
        item.name.toLowerCase().includes(term) ||
        item.code.toLowerCase().includes(term) ||
        item.category.toLowerCase().includes(term)
      );
    });

    list.sort((a, b) => {
      const valA = a[sortField] ?? 0;
      const valB = b[sortField] ?? 0;
      if (typeof valA === "string" && typeof valB === "string") {
        return sortDirection === "asc"
          ? valA.localeCompare(valB)
          : valB.localeCompare(valA);
      }
      const numA = Number(valA);
      const numB = Number(valB);
      return sortDirection === "asc" ? numA - numB : numB - numA;
    });

    return list;
  }, [balanceData, searchTerm, sortField, sortDirection]);

  const handleSort = (field: BalanceSortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDirection("desc");
    }
  };

  if (!balanceData) {
    return (
      <div className="card-surface-elevated p-8 text-center text-muted-foreground border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl bg-white dark:bg-[#131316] text-xs">
        Nenhum balanço por produto disponível para o mês selecionado.
      </div>
    );
  }

  const { summary, marketplaces } = balanceData;

  return (
    <div className="space-y-6">
      {/* ── BARRA DE SELEÇÃO RÁPIDA DE MÊS DO BALANÇO (PLANILHA NOVOON) ── */}
      <div className="card-surface-elevated flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-blue-500 shrink-0" />
          <div>
            <span className="text-xs font-semibold text-foreground">
              Balanço Mensal por Produto & SKU
            </span>
            <span className="text-[11px] text-muted-foreground ml-2">
              (Selecione qualquer mês para detalhamento unitário):
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {AVAILABLE_BALANCE_MONTHS.map((m) => {
            const isSel = activeKey === m.key;
            return (
              <BareButton
                key={m.key}
                type="button"
                onClick={() => {
                  if (onSelectMonthKey) {
                    onSelectMonthKey(m.key);
                  } else {
                    setLocalMonthKey(m.key);
                  }
                }}
                className={cn(
                  "px-2.5 py-1 text-xs rounded-md font-mono tabular-nums transition-all cursor-pointer",
                  isSel
                    ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 font-semibold shadow-xs"
                    : "bg-zinc-50/70 dark:bg-[#18181b] hover:bg-zinc-100 dark:hover:bg-zinc-800 text-muted-foreground hover:text-foreground border border-zinc-200/80 dark:border-zinc-800/80"
                )}
              >
                {m.label}
              </BareButton>
            );
          })}
        </div>
      </div>

      {/* ── 1. CARDS DE INDICADORES OPERACIONAIS DO MÊS ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        <div className="card-surface-elevated p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
          <div className="text-[10px] text-muted-foreground flex items-center gap-1">
            <ShoppingCart className="w-3 h-3 text-blue-500" />
            Pedidos do Mês
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-foreground mt-0.5">
            {summary.ordersCount.toLocaleString("pt-BR")}
          </div>
        </div>

        <div className="card-surface-elevated p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
          <div className="text-[10px] text-muted-foreground flex items-center gap-1">
            <Package className="w-3 h-3 text-indigo-500" />
            Itens Vendidos
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-foreground mt-0.5">
            {summary.itemsCount.toLocaleString("pt-BR")}
          </div>
          <div className="text-[10px] text-muted-foreground mt-0.5 tabular-nums">
            {summary.itemsPerCart.toFixed(2)} por cesta
          </div>
        </div>

        <div className="card-surface-elevated p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
          <div className="text-[10px] text-muted-foreground flex items-center gap-1">
            <TrendingUp className="w-3 h-3 text-emerald-500" />
            Ticket Médio
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-foreground mt-0.5">
            {formatCurrency(summary.avgTicket)}
          </div>
        </div>

        <div className="card-surface-elevated p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
          <div className="text-[10px] text-muted-foreground flex items-center gap-1">
            <Percent className="w-3 h-3 text-indigo-500" />
            Markup Médio
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-foreground mt-0.5">
            {summary.avgMarkup.toFixed(2)}x
          </div>
        </div>

        <div className="card-surface-elevated p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
          <div className="text-[10px] text-muted-foreground flex items-center gap-1">
            <Truck className="w-3 h-3 text-amber-500" />
            Custo Logístico
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
            {summary.logisticsCostPct.toFixed(1)}%
          </div>
          <div className="text-[10px] text-muted-foreground mt-0.5 tabular-nums">
            {formatCurrency(summary.freight + summary.logistics)}
          </div>
        </div>

        <div className="card-surface-elevated p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
          <div className="text-[10px] text-muted-foreground flex items-center gap-1">
            <Store className="w-3 h-3 text-rose-500" />
            Comissões Canais
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400 mt-0.5">
            {formatCurrency(summary.commissions)}
          </div>
        </div>

        <div className="card-surface-elevated p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
          <div className="text-[10px] text-muted-foreground flex items-center gap-1">
            <Percent className="w-3 h-3 text-emerald-500" />
            Margem Bruta
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
            {summary.grossMarginPct.toFixed(1)}%
          </div>
          <div className="text-[10px] text-muted-foreground mt-0.5 tabular-nums">
            {formatCurrency(summary.contributionMargin)}
          </div>
        </div>
      </div>

      {/* ── 2. CARDS DE CANAIS DE MARKETPLACE NO MÊS ── */}
      <div className="card-surface-elevated rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-4 shadow-xs">
        <h4 className="text-xs font-semibold text-foreground mb-3 flex items-center gap-2">
          <Store className="w-3.5 h-3.5 text-blue-500" />
          Detalhamento por Canal de Marketplace — {balanceData.monthName}
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {marketplaces.map((ch) => (
            <div
              key={ch.name}
              className="card-surface-elevated p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] text-xs space-y-1.5"
            >
              <div className="flex items-center justify-between font-semibold text-foreground">
                <span>{ch.name}</span>
                <TagBadge color="#3b82f6" className="text-[10px]">Canal</TagBadge>
              </div>
              <div className="flex justify-between text-muted-foreground text-[11px]">
                <span>Comissões:</span>
                <span className="font-mono tabular-nums text-foreground font-medium">
                  {formatCurrency(ch.commissions)}
                </span>
              </div>
              <div className="flex justify-between text-muted-foreground text-[11px]">
                <span>Frete Retido:</span>
                <span className="font-mono tabular-nums text-foreground font-medium">
                  {formatCurrency(ch.freight)}
                </span>
              </div>
              <div className="pt-1 border-t border-zinc-200/80 dark:border-zinc-800/80 flex justify-between font-semibold text-xs">
                <span>Total Retenção:</span>
                <span className="font-mono tabular-nums text-rose-600 dark:text-rose-400">
                  {formatCurrency(ch.commissions + ch.freight)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── 3. TABELA DE PRODUTOS / SKUS NO MÊS ── */}
      <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b]/40">
          <div>
            <h4 className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-emerald-500" />
              Balanço Mensal por Produto & SKU ({filteredAndSortedSkus.length} produtos vendidos)
            </h4>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Custos unitários, preços médios, deduções e margem de contribuição individual de cada produto.
            </p>
          </div>

          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar SKU ou produto..."
              className="h-8 pl-8 text-xs bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80"
            />
          </div>
        </div>

        <div className="overflow-x-auto max-h-[600px]">
          <Table className="w-full text-xs text-left border-collapse font-sans">
            <TableHeader className="sticky top-0 z-30 bg-zinc-50 dark:bg-[#18181b] text-zinc-500 dark:text-zinc-400 border-b border-zinc-200/80 dark:border-zinc-800/80 text-[11px]">
              <TableRow>
                <TableHead
                  onClick={() => handleSort("code")}
                  className="py-2 px-3 font-medium cursor-pointer hover:text-foreground"
                >
                  <div className="flex items-center gap-1">
                    <span>SKU</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </TableHead>
                <TableHead
                  onClick={() => handleSort("name")}
                  className="py-2 px-3 font-medium cursor-pointer hover:text-foreground min-w-[220px]"
                >
                  <div className="flex items-center gap-1">
                    <span>Produto</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </TableHead>
                <TableHead
                  onClick={() => handleSort("quantity")}
                  className="py-2 px-3 font-medium text-right cursor-pointer hover:text-foreground font-mono"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>Qtde</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </TableHead>
                <TableHead className="py-2 px-3 font-medium text-right font-mono">Custo Unit.</TableHead>
                <TableHead className="py-2 px-3 font-medium text-right font-mono">Preço Médio</TableHead>
                <TableHead
                  onClick={() => handleSort("totalSales")}
                  className="py-2 px-3 font-medium text-right cursor-pointer hover:text-foreground font-mono"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>Vendas Totais</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </TableHead>
                <TableHead className="py-2 px-3 font-medium text-right font-mono">CMV</TableHead>
                <TableHead className="py-2 px-3 font-medium text-right font-mono">Comissões</TableHead>
                <TableHead className="py-2 px-3 font-medium text-right font-mono">Frete</TableHead>
                <TableHead className="py-2 px-3 font-medium text-right font-mono">Logística</TableHead>
                <TableHead className="py-2 px-3 font-medium text-right font-mono">Impostos</TableHead>
                <TableHead
                  onClick={() => handleSort("marginAmount")}
                  className="py-2 px-3 font-medium text-right cursor-pointer hover:text-foreground font-mono"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>MC (R$)</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </TableHead>
                <TableHead
                  onClick={() => handleSort("marginPct")}
                  className="py-2 px-3 font-medium text-right cursor-pointer hover:text-foreground font-mono"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>MC (%)</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-zinc-200/60 dark:divide-zinc-800/60 font-mono tabular-nums text-[11px]">
              {filteredAndSortedSkus.map((sku) => {
                const isHealthy = sku.marginPct >= 20;
                const isAlert = sku.marginPct < 10;

                return (
                  <TableRow key={sku.code} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors">
                    <TableCell className="py-2 px-3 font-semibold text-foreground">{sku.code}</TableCell>
                    <TableCell className="py-2 px-3 font-sans text-foreground">
                      <div className="truncate max-w-[240px]" title={sku.name}>
                        {sku.name}
                      </div>
                      <span className="text-[10px] text-muted-foreground font-sans">
                        {sku.category} · {sku.origin}
                      </span>
                    </TableCell>
                    <TableCell className="py-2 px-3 text-right font-semibold text-foreground">
                      {sku.quantity}
                    </TableCell>
                    <TableCell className="py-2 px-3 text-right text-muted-foreground">
                      {formatCurrency(sku.unitCost)}
                    </TableCell>
                    <TableCell className="py-2 px-3 text-right text-foreground">
                      {formatCurrency(sku.unitPrice)}
                    </TableCell>
                    <TableCell className="py-2 px-3 text-right font-bold text-foreground">
                      {formatCurrency(sku.totalSales)}
                      <span className="text-[10px] text-muted-foreground block font-normal">
                        ({sku.revenuePct.toFixed(1)}%)
                      </span>
                    </TableCell>
                    <TableCell className="py-2 px-3 text-right text-rose-600 dark:text-rose-400">
                      -{formatCurrency(sku.totalCost)}
                    </TableCell>
                    <TableCell className="py-2 px-3 text-right text-amber-600 dark:text-amber-400">
                      -{formatCurrency(sku.commission)}
                    </TableCell>
                    <TableCell className="py-2 px-3 text-right text-orange-600 dark:text-orange-400">
                      -{formatCurrency(sku.freight)}
                    </TableCell>
                    <TableCell className="py-2 px-3 text-right text-zinc-500">
                      -{formatCurrency(sku.logistics)}
                    </TableCell>
                    <TableCell className="py-2 px-3 text-right text-zinc-500">
                      -{formatCurrency(sku.taxes)}
                    </TableCell>
                    <TableCell className="py-2 px-3 text-right font-bold text-emerald-700 dark:text-emerald-300">
                      {formatCurrency(sku.marginAmount)}
                    </TableCell>
                    <TableCell className="py-2 px-3 text-right">
                      <TagBadge
                        color={isHealthy ? "#10b981" : isAlert ? "#ef4444" : "#f59e0b"}
                        className="font-bold text-[10px]"
                      >
                        {sku.marginPct.toFixed(1)}%
                      </TagBadge>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
