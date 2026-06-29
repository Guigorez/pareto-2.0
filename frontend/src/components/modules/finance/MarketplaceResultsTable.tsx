"use client";

import type { MarketplaceSalesRecord, MarketplaceUploadResponse } from "@/types/marketplace";

function fmt(value: number) {
  // Normalize -0 to 0
  const normalizedValue = value === 0 ? 0 : value;
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
  }).format(normalizedValue);
}

interface Props {
  data: MarketplaceUploadResponse;
}

export function MarketplaceResultsTable({ data }: Props) {
  const { records, segregation } = data;

  if (!records.length) {
    return (
      <p className="text-sm text-slate-500 text-center py-8">
        Nenhum registro encontrado neste upload.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {/* Segregation summary */}
      {segregation.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {segregation.map((seg) => (
            <div
              key={seg.empresa_tag}
              className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-2 text-xs"
            >
              <p className="font-semibold text-slate-700 mb-1">{seg.empresa_tag}</p>
              <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-slate-500">
                <span>Registros</span>
                <span className="text-right font-medium text-slate-700">{seg.total_records}</span>
                <span>Faturamento</span>
                <span className="text-right font-medium text-slate-700">{fmt(seg.total_faturamento)}</span>
                <span>Frete</span>
                <span className="text-right font-medium text-slate-700">{fmt(seg.total_frete)}</span>
                <span>Comissoes</span>
                <span className="text-right font-medium text-red-600">-{fmt(seg.total_comissoes)}</span>
                <span>Lucro</span>
                <span className="text-right font-semibold text-emerald-600">{fmt(seg.total_lucro_liquido)}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Records table */}
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 text-slate-500 uppercase tracking-wide text-[10px]">
            <tr>
              <th className="px-3 py-2">Produto</th>
              <th className="px-3 py-2">SKU</th>
              <th className="px-3 py-2 text-right">Faturamento</th>
              <th className="px-3 py-2 text-right">Frete</th>
              <th className="px-3 py-2 text-right">Comissoes</th>
              <th className="px-3 py-2 text-right">Lucro</th>
              <th className="px-3 py-2">Periodo</th>
              <th className="px-3 py-2">Empresa</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {records.map((rec: MarketplaceSalesRecord, idx: number) => (
              <tr key={idx} className="hover:bg-slate-50 transition-colors">
                <td className="px-3 py-2 max-w-[180px] truncate text-slate-700 font-medium">
                  {rec.product_name ?? "—"}
                </td>
                <td className="px-3 py-2 text-slate-500">{rec.sku ?? "—"}</td>
                <td className="px-3 py-2 text-right text-slate-700">{fmt(rec.faturamento)}</td>
                <td className="px-3 py-2 text-right text-slate-500">{fmt(rec.frete)}</td>
                <td className="px-3 py-2 text-right text-red-600">{fmt(-rec.comissoes)}</td>
                <td
                  className={`px-3 py-2 text-right font-semibold ${
                    rec.lucro_liquido >= 0 ? "text-emerald-600" : "text-red-500"
                  }`}
                >
                  {fmt(rec.lucro_liquido)}
                </td>
                <td className="px-3 py-2 text-slate-500 whitespace-nowrap">
                  {rec.mes && rec.ano ? `${rec.mes}/${rec.ano}` : rec.mes ?? rec.ano ?? "—"}
                </td>
                <td className="px-3 py-2 text-slate-500">{rec.empresa_tag || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
