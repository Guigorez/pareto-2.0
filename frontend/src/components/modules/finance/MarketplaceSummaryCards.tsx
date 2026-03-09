"use client";

import { useState, useMemo } from "react";
import { TrendingUp, TrendingDown, Package, UploadCloud, Truck, ChevronDown, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useMarketplaceSummary, useConsolidationCoverage } from "@/hooks/use-marketplace";
import type { MarketplaceSummaryItem } from "@/types/marketplace";

const MESES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

const MES_TO_INT: Record<string, number> = {
  Janeiro: 1, Fevereiro: 2, Março: 3, Abril: 4, Maio: 5, Junho: 6,
  Julho: 7, Agosto: 8, Setembro: 9, Outubro: 10, Novembro: 11, Dezembro: 12,
};

const CURRENT_YEAR = new Date().getFullYear();
const ANOS = [CURRENT_YEAR - 1, CURRENT_YEAR, CURRENT_YEAR + 1];

function fmt(value: number) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
  }).format(value);
}

function MetricCard({
  label,
  value,
  icon: Icon,
  colorClass,
}: {
  label: string;
  value: string;
  icon: React.ElementType;
  colorClass: string;
}) {
  return (
    <div className="flex items-center gap-3 p-3 rounded-lg bg-white border border-slate-100">
      <div className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 ${colorClass}`}>
        <Icon className="h-4 w-4" />
      </div>
      <div>
        <p className="text-[10px] text-slate-500 uppercase tracking-wide leading-none mb-0.5">{label}</p>
        <p className="text-sm font-semibold text-slate-800 leading-none">{value}</p>
      </div>
    </div>
  );
}

function SummaryRow({ item }: { item: MarketplaceSummaryItem }) {
  const lucroPct =
    item.total_faturamento > 0
      ? ((item.total_lucro_liquido / item.total_faturamento) * 100).toFixed(1)
      : "0.0";

  const isPositive = item.total_lucro_liquido >= 0;

  return (
    <Card className="border border-slate-200">
      <CardHeader className="pb-2 pt-4 px-4">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-semibold text-slate-800">
            {item.marketplace_label}
          </CardTitle>
          <span
            className={`flex items-center gap-1 text-xs font-semibold ${isPositive ? "text-emerald-600" : "text-red-500"
              }`}
          >
            {isPositive ? (
              <TrendingUp className="h-3.5 w-3.5" />
            ) : (
              <TrendingDown className="h-3.5 w-3.5" />
            )}
            {lucroPct}%
          </span>
        </div>
      </CardHeader>
      <CardContent className="px-4 pb-4">
        <div className="grid grid-cols-2 gap-2">
          <MetricCard
            label="Faturamento"
            value={fmt(item.total_faturamento)}
            icon={TrendingUp}
            colorClass="bg-blue-50 text-blue-600"
          />
          <MetricCard
            label="Frete"
            value={fmt(item.total_frete)}
            icon={Truck}
            colorClass="bg-slate-100 text-slate-500"
          />
          <MetricCard
            label="Comissoes"
            value={fmt(item.total_comissoes)}
            icon={TrendingDown}
            colorClass="bg-red-50 text-red-500"
          />
          <MetricCard
            label="Lucro Liquido"
            value={fmt(item.total_lucro_liquido)}
            icon={isPositive ? TrendingUp : TrendingDown}
            colorClass={isPositive ? "bg-emerald-50 text-emerald-600" : "bg-red-50 text-red-500"}
          />
          <MetricCard
            label="Uploads"
            value={`${item.total_uploads} (${item.total_records} reg)`}
            icon={UploadCloud}
            colorClass="bg-slate-100 text-slate-500"
          />
        </div>
      </CardContent>
    </Card>
  );
}

function CoverageBadge({ pct, consolidated, total }: { pct: number; consolidated: number; total: number }) {
  const color =
    pct >= 80 ? "text-emerald-700 bg-emerald-50 border-emerald-200"
      : pct >= 40 ? "text-yellow-700 bg-yellow-50 border-yellow-200"
        : "text-slate-500 bg-slate-50 border-slate-200";

  return (
    <div className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium ${color}`}>
      <ShieldCheck className="h-4 w-4 shrink-0" />
      <span>
        <span className="font-bold">{pct.toFixed(1)}%</span> consolidado
        <span className="font-normal text-inherit opacity-70 ml-1">
          ({consolidated}/{total} pedidos com dados reais)
        </span>
      </span>
    </div>
  );
}

export function MarketplaceSummaryCards() {
  const [mes, setMes] = useState<string>("");
  const [ano, setAno] = useState<number>(CURRENT_YEAR);

  const filters = {
    mes: mes || undefined,
    ano: ano || undefined,
  };

  const { data: summary, isLoading } = useMarketplaceSummary(filters);

  // Calcula intervalo de datas para o indicador de cobertura
  const coverageDates = useMemo(() => {
    const monthInt = mes ? MES_TO_INT[mes] : null;
    if (monthInt && ano) {
      const lastDay = new Date(ano, monthInt, 0).getDate();
      return {
        startDate: `${ano}-${String(monthInt).padStart(2, "0")}-01`,
        endDate: `${ano}-${String(monthInt).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`,
      };
    }
    // Sem filtro de mês: usa o ano inteiro
    return {
      startDate: `${ano}-01-01`,
      endDate: `${ano}-12-31`,
    };
  }, [mes, ano]);

  const { data: coverage } = useConsolidationCoverage({
    startDate: coverageDates.startDate,
    endDate: coverageDates.endDate,
  });

  const periodoLabel = mes
    ? `${mes} / ${ano}`
    : `Todos os periodos — ${ano}`;

  return (
    <div className="space-y-5">
      {/* Filtros de periodo */}
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Periodo:</span>

        {/* Seletor de Mes */}
        <div className="relative">
          <select
            value={mes}
            onChange={(e) => setMes(e.target.value)}
            className="appearance-none h-9 pl-3 pr-8 text-sm font-medium bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-300 cursor-pointer"
          >
            <option value="">Todos os meses</option>
            {MESES.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        </div>

        {/* Seletor de Ano */}
        <div className="relative">
          <select
            value={ano}
            onChange={(e) => setAno(Number(e.target.value))}
            className="appearance-none h-9 pl-3 pr-8 text-sm font-medium bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-300 cursor-pointer"
          >
            {ANOS.map((a) => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        </div>

        <span className="text-xs text-slate-400 ml-1">{periodoLabel}</span>

        {/* Badge de cobertura */}
        {coverage && coverage.total_sales > 0 && (
          <CoverageBadge
            pct={coverage.coverage_pct}
            consolidated={coverage.consolidated_sales}
            total={coverage.total_sales}
          />
        )}
      </div>

      {/* Loading */}
      {isLoading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-40 rounded-xl bg-slate-100 animate-pulse" />
          ))}
        </div>
      )}

      {/* Empty */}
      {!isLoading && !summary?.length && (
        <div className="flex flex-col items-center justify-center py-12 text-slate-400">
          <Package className="h-10 w-10 mb-3" />
          <p className="text-sm font-medium">Nenhum dado para este periodo</p>
          <p className="text-xs mt-1">
            {mes
              ? `Sem registros em ${mes} / ${ano}. Tente outro periodo.`
              : "Faca o upload de uma planilha para ver o resumo."}
          </p>
        </div>
      )}

      {!isLoading && !!summary?.length && (
        <>
          {/* Aggregate KPIs */}
          {(() => {
            const totals = summary.reduce(
              (acc, item) => ({
                faturamento: acc.faturamento + item.total_faturamento,
                frete: acc.frete + item.total_frete,
                comissoes: acc.comissoes + item.total_comissoes,
                lucro: acc.lucro + item.total_lucro_liquido,
                uploads: acc.uploads + item.total_uploads,
              }),
              { faturamento: 0, frete: 0, comissoes: 0, lucro: 0, uploads: 0 }
            );
            return (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="bg-white border border-slate-200 rounded-xl p-4 text-center">
                  <p className="text-[10px] text-slate-400 uppercase tracking-wide mb-1">Faturamento Total</p>
                  <p className="text-lg font-bold text-slate-800">{fmt(totals.faturamento)}</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4 text-center">
                  <p className="text-[10px] text-slate-400 uppercase tracking-wide mb-1">Frete Total</p>
                  <p className="text-lg font-bold text-slate-600">{fmt(totals.frete)}</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4 text-center">
                  <p className="text-[10px] text-slate-400 uppercase tracking-wide mb-1">Comissoes Total</p>
                  <p className="text-lg font-bold text-red-500">-{fmt(totals.comissoes)}</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4 text-center">
                  <p className="text-[10px] text-slate-400 uppercase tracking-wide mb-1">Lucro Liquido</p>
                  <p className={`text-lg font-bold ${totals.lucro >= 0 ? "text-emerald-600" : "text-red-500"}`}>
                    {fmt(totals.lucro)}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4 text-center">
                  <p className="text-[10px] text-slate-400 uppercase tracking-wide mb-1">Uploads</p>
                  <p className="text-lg font-bold text-slate-700">{totals.uploads}</p>
                </div>
              </div>
            );
          })()}

          {/* Per-marketplace breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {summary.map((item) => (
              <SummaryRow key={item.marketplace} item={item} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
