"use client";

import React, { useState, useMemo, useEffect } from "react";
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
];

interface DREMonthlyBalanceTableProps {
  selectedMonthKey: string;
  onSelectMonthKey?: (monthKey: string) => void;
}

export function DREMonthlyBalanceTable({
  selectedMonthKey,
  onSelectMonthKey,
}: DREMonthlyBalanceTableProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [sortField, setSortField] = useState<string>("totalSales");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");
  const [localMonthKey, setLocalMonthKey] = useState(selectedMonthKey);

  // Sync if selectedMonthKey changes from parent
  useEffect(() => {
    setLocalMonthKey(selectedMonthKey);
  }, [selectedMonthKey]);

  const activeKey = onSelectMonthKey ? selectedMonthKey : localMonthKey;

  // Get available monthly balance or default to the latest available (2026-08)
  const balanceData: NovoonMonthlyBalance | undefined = useMemo(() => {
    if (NOVOON_MONTHLY_BALANCES[activeKey]) {
      return NOVOON_MONTHLY_BALANCES[activeKey];
    }
    return NOVOON_MONTHLY_BALANCES["2026-08"];
  }, [activeKey]);

  const filteredAndSortedSkus = useMemo(() => {
    if (!balanceData) return [];
    let list = balanceData.skus.filter((item) => {
      if (!searchTerm.trim()) return true;
      const term = searchTerm.toLowerCase();
      return (
        item.name.toLowerCase().includes(term) ||
        item.code.toLowerCase().includes(term) ||
        item.category.toLowerCase().includes(term)
      );
    });

    list.sort((a, b) => {
      const valA = (a as any)[sortField] ?? 0;
      const valB = (b as any)[sortField] ?? 0;
      if (typeof valA === "string") {
        return sortDirection === "asc"
          ? valA.localeCompare(valB)
          : valB.localeCompare(valA);
      }
      return sortDirection === "asc" ? valA - valB : valB - valA;
    });

    return list;
  }, [balanceData, searchTerm, sortField, sortDirection]);

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDirection("desc");
    }
  };

  if (!balanceData) {
    return (
      <div className="p-8 text-center text-muted-foreground border border-border rounded-lg bg-card text-xs">
        Nenhum balanço por produto disponível para o mês selecionado.
      </div>
    );
  }

  const { summary, marketplaces } = balanceData;

  return (
    <div className="space-y-6">
      {/* ── BARRA DE SELEÇÃO RÁPIDA DE MÊS DO BALANÇO (PLANILHA NOVOON) ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg border border-border bg-card shadow-xs">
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
              <button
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
                  "px-2.5 py-1 text-xs rounded-md font-mono transition-all cursor-pointer",
                  isSel
                    ? "bg-blue-600 text-white font-semibold shadow-xs"
                    : "bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground border border-border"
                )}
              >
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── 1. CARDS DE INDICADORES OPERACIONAIS DO MÊS ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        <div className="p-3 rounded-lg border border-border bg-card shadow-xs">
          <div className="text-[10px] text-muted-foreground flex items-center gap-1">
            <ShoppingCart className="w-3 h-3 text-blue-500" />
            Pedidos do Mês
          </div>
          <div className="text-base font-bold font-mono text-foreground mt-0.5">
            {summary.ordersCount.toLocaleString("pt-BR")}
          </div>
        </div>

        <div className="p-3 rounded-lg border border-border bg-card shadow-xs">
          <div className="text-[10px] text-muted-foreground flex items-center gap-1">
            <Package className="w-3 h-3 text-indigo-500" />
            Itens Vendidos
          </div>
          <div className="text-base font-bold font-mono text-foreground mt-0.5">
            {summary.itemsCount.toLocaleString("pt-BR")}
          </div>
          <div className="text-[10px] text-muted-foreground mt-0.5">
            {summary.itemsPerCart.toFixed(2)} por cesta
          </div>
        </div>

        <div className="p-3 rounded-lg border border-border bg-card shadow-xs">
          <div className="text-[10px] text-muted-foreground flex items-center gap-1">
            <TrendingUp className="w-3 h-3 text-emerald-500" />
            Ticket Médio
          </div>
          <div className="text-base font-bold font-mono text-foreground mt-0.5">
            {formatCurrency(summary.avgTicket)}
          </div>
        </div>

        <div className="p-3 rounded-lg border border-border bg-card shadow-xs">
          <div className="text-[10px] text-muted-foreground flex items-center gap-1">
            <Percent className="w-3 h-3 text-purple-500" />
            Markup Médio
          </div>
          <div className="text-base font-bold font-mono text-foreground mt-0.5">
            {summary.avgMarkup.toFixed(2)}x
          </div>
        </div>

        <div className="p-3 rounded-lg border border-border bg-card shadow-xs">
          <div className="text-[10px] text-muted-foreground flex items-center gap-1">
            <Truck className="w-3 h-3 text-amber-500" />
            Custo Logístico
          </div>
          <div className="text-base font-bold font-mono text-amber-600 dark:text-amber-400 mt-0.5">
            {summary.logisticsCostPct.toFixed(1)}%
          </div>
          <div className="text-[10px] text-muted-foreground mt-0.5">
            {formatCurrency(summary.freight + summary.logistics)}
          </div>
        </div>

        <div className="p-3 rounded-lg border border-border bg-card shadow-xs">
          <div className="text-[10px] text-muted-foreground flex items-center gap-1">
            <Store className="w-3 h-3 text-rose-500" />
            Comissões Canais
          </div>
          <div className="text-base font-bold font-mono text-rose-600 dark:text-rose-400 mt-0.5">
            {formatCurrency(summary.commissions)}
          </div>
        </div>

        <div className="p-3 rounded-lg border border-border bg-card shadow-xs">
          <div className="text-[10px] text-muted-foreground flex items-center gap-1">
            <Percent className="w-3 h-3 text-emerald-500" />
            Margem Bruta
          </div>
          <div className="text-base font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
            {summary.grossMarginPct.toFixed(1)}%
          </div>
          <div className="text-[10px] text-muted-foreground mt-0.5">
            {formatCurrency(summary.contributionMargin)}
          </div>
        </div>
      </div>

      {/* ── 2. CARDS DE CANAIS DE MARKETPLACE NO MÊS ── */}
      <div className="rounded-lg border border-border bg-card p-4 shadow-xs">
        <h4 className="text-xs font-semibold text-foreground mb-3 flex items-center gap-2">
          <Store className="w-3.5 h-3.5 text-blue-500" />
          Detalhamento por Canal de Marketplace — {balanceData.monthName}
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {marketplaces.map((ch) => (
            <div
              key={ch.name}
              className="p-3 rounded-lg border border-border bg-muted/20 text-xs space-y-1.5"
            >
              <div className="flex items-center justify-between font-semibold text-foreground">
                <span>{ch.name}</span>
                <TagBadge color="#3b82f6" className="text-[10px]">Canal</TagBadge>
              </div>
              <div className="flex justify-between text-muted-foreground text-[11px]">
                <span>Comissões:</span>
                <span className="font-mono text-foreground font-medium">
                  {formatCurrency(ch.commissions)}
                </span>
              </div>
              <div className="flex justify-between text-muted-foreground text-[11px]">
                <span>Frete Retido:</span>
                <span className="font-mono text-foreground font-medium">
                  {formatCurrency(ch.freight)}
                </span>
              </div>
              <div className="pt-1 border-t border-border/60 flex justify-between font-semibold text-xs">
                <span>Total Retenção:</span>
                <span className="font-mono text-rose-600 dark:text-rose-400">
                  {formatCurrency(ch.commissions + ch.freight)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── 3. TABELA DE PRODUTOS / SKUS NO MÊS ── */}
      <div className="rounded-lg border border-border bg-card shadow-xs overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 border-b border-border bg-muted/10">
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
              className="h-8 pl-8 text-xs bg-card border-border"
            />
          </div>
        </div>

        <div className="overflow-x-auto max-h-[600px]">
          <table className="w-full text-xs text-left border-collapse font-sans">
            <thead className="sticky top-0 z-30 bg-muted/30 backdrop-blur-md text-muted-foreground border-b border-border text-[11px]">
              <tr>
                <th
                  onClick={() => handleSort("code")}
                  className="py-2 px-3 font-medium cursor-pointer hover:text-foreground"
                >
                  <div className="flex items-center gap-1">
                    <span>SKU</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort("name")}
                  className="py-2 px-3 font-medium cursor-pointer hover:text-foreground min-w-[220px]"
                >
                  <div className="flex items-center gap-1">
                    <span>Produto</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort("quantity")}
                  className="py-2 px-3 font-medium text-right cursor-pointer hover:text-foreground font-mono"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>Qtde</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th className="py-2 px-3 font-medium text-right font-mono">Custo Unit.</th>
                <th className="py-2 px-3 font-medium text-right font-mono">Preço Médio</th>
                <th
                  onClick={() => handleSort("totalSales")}
                  className="py-2 px-3 font-medium text-right cursor-pointer hover:text-foreground font-mono"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>Vendas Totais</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th className="py-2 px-3 font-medium text-right font-mono">CMV</th>
                <th className="py-2 px-3 font-medium text-right font-mono">Comissões</th>
                <th className="py-2 px-3 font-medium text-right font-mono">Frete</th>
                <th className="py-2 px-3 font-medium text-right font-mono">Logística</th>
                <th className="py-2 px-3 font-medium text-right font-mono">Impostos</th>
                <th
                  onClick={() => handleSort("marginAmount")}
                  className="py-2 px-3 font-medium text-right cursor-pointer hover:text-foreground font-mono"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>MC (R$)</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort("marginPct")}
                  className="py-2 px-3 font-medium text-right cursor-pointer hover:text-foreground font-mono"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>MC (%)</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60 font-mono text-[11px]">
              {filteredAndSortedSkus.map((sku) => {
                const isHealthy = sku.marginPct >= 20;
                const isAlert = sku.marginPct < 10;

                return (
                  <tr key={sku.code} className="hover:bg-muted/40 transition-colors">
                    <td className="py-2 px-3 font-semibold text-foreground">{sku.code}</td>
                    <td className="py-2 px-3 font-sans text-foreground">
                      <div className="truncate max-w-[240px]" title={sku.name}>
                        {sku.name}
                      </div>
                      <span className="text-[10px] text-muted-foreground font-sans">
                        {sku.category} · {sku.origin}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right font-semibold text-foreground">
                      {sku.quantity}
                    </td>
                    <td className="py-2 px-3 text-right text-muted-foreground">
                      {formatCurrency(sku.unitCost)}
                    </td>
                    <td className="py-2 px-3 text-right text-foreground">
                      {formatCurrency(sku.unitPrice)}
                    </td>
                    <td className="py-2 px-3 text-right font-bold text-foreground">
                      {formatCurrency(sku.totalSales)}
                      <span className="text-[9px] text-muted-foreground block font-normal">
                        ({sku.revenuePct.toFixed(1)}%)
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right text-rose-600 dark:text-rose-400">
                      -{formatCurrency(sku.totalCost)}
                    </td>
                    <td className="py-2 px-3 text-right text-amber-600 dark:text-amber-400">
                      -{formatCurrency(sku.commission)}
                    </td>
                    <td className="py-2 px-3 text-right text-orange-600 dark:text-orange-400">
                      -{formatCurrency(sku.freight)}
                    </td>
                    <td className="py-2 px-3 text-right text-zinc-500">
                      -{formatCurrency(sku.logistics)}
                    </td>
                    <td className="py-2 px-3 text-right text-zinc-500">
                      -{formatCurrency(sku.taxes)}
                    </td>
                    <td className="py-2 px-3 text-right font-bold text-emerald-700 dark:text-emerald-300">
                      {formatCurrency(sku.marginAmount)}
                    </td>
                    <td className="py-2 px-3 text-right">
                      <TagBadge
                        color={isHealthy ? "#10b981" : isAlert ? "#ef4444" : "#f59e0b"}
                        className="font-bold text-[10px]"
                      >
                        {sku.marginPct.toFixed(1)}%
                      </TagBadge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
