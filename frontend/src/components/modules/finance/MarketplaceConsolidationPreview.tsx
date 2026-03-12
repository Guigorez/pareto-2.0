"use client";

import { useState } from "react";
import { CheckCircle2, AlertTriangle, XCircle, ChevronDown, ChevronRight } from "lucide-react";
import {
  useConsolidationPreview,
  useConfirmConsolidation,
} from "@/hooks/use-marketplace";
import type {
  ConsolidationMatch,
  ConsolidationUnmatchedSale,
} from "@/types/marketplace";

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
  }).format(v);

const fmtDelta = (v: number) => {
  const s = fmt(Math.abs(v));
  const isPositive = v > 0.005;
  const isNegative = v < -0.005;

  if (isPositive) {
    return <span className="text-emerald-600">+{s}</span>;
  }
  if (isNegative) {
    return <span className="text-red-500">-{s}</span>;
  }
  return <span className="text-slate-400">—</span>;
};

const fmtPctDelta = (delta: number, base: number) => {
  if (!base || Math.abs(base) < 0.01) return <span className="text-slate-400">—</span>;
  // Use absolute base to ensure the percentage sign matches the delta improvement sign
  const pct = (delta / Math.abs(base)) * 100;
  const s = Math.abs(pct).toFixed(2) + "%";
  const isPositive = pct > 0.05;
  const isNegative = pct < -0.05;

  if (isPositive) {
    return <span className="text-emerald-600">+{s}</span>;
  }
  if (isNegative) {
    return <span className="text-red-500">-{s}</span>;
  }
  return <span className="text-slate-400">—</span>;
};

// ---------------------------------------------------------------------------
// Match Row — expandable to show per-item details
// ---------------------------------------------------------------------------
function MatchRow({
  match,
  accepted,
  onToggle,
}: {
  match: ConsolidationMatch;
  accepted: boolean;
  onToggle: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const totalRealComm = match.items.reduce((s, i) => s + i.real_commission, 0);
  const totalCommDelta = match.items.reduce((s, i) => s + i.commission_delta, 0);

  return (
    <>
      <tr
        className={`border-b border-slate-100 text-xs transition-colors ${accepted ? "bg-white" : "bg-slate-50 opacity-60"
          }`}
      >
        {/* Accept checkbox */}
        <td className="px-3 py-2 text-center">
          <input
            type="checkbox"
            checked={accepted}
            onChange={onToggle}
            className="rounded border-slate-300 text-slate-900 focus:ring-slate-500"
          />
        </td>
        {/* Match quality badge */}
        <td className="px-3 py-2 text-center">
          <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium bg-emerald-50 text-emerald-700">
            Exato
          </span>
        </td>
        <td className="px-3 py-2 text-center text-slate-500 whitespace-nowrap">{match.issue_date}</td>
        <td className="px-3 py-2 text-center text-slate-700 font-mono text-[11px]">#{match.erp_order_id}</td>
        <td className="px-3 py-2 text-center text-slate-500">{match.channel}</td>
        {/* Commission Real (Order total) */}
        <td className="px-3 py-2 text-center text-slate-700 font-medium whitespace-nowrap">
          <span className="text-[9px] uppercase tracking-wider text-slate-400 mr-1.5 font-normal">Real</span>
          {fmt(totalRealComm)}
        </td>
        <td className="px-3 py-2 text-center text-slate-700 whitespace-nowrap">
          <span className="text-[9px] uppercase tracking-wider text-slate-400 mr-1.5 font-normal">Real</span>
          {fmt(match.real_freight)}
        </td>
        <td className="px-3 py-2 text-center whitespace-nowrap">{fmtDelta(totalCommDelta)}</td>
        <td className="px-3 py-2 text-center whitespace-nowrap">{fmtDelta(match.freight_delta)}</td>
        {/* Expand toggle */}
        <td className="px-3 py-2 text-center w-8">
          <button
            onClick={() => setExpanded((p) => !p)}
            className="text-slate-400 hover:text-slate-700 transition-colors"
            aria-label={expanded ? "Recolher" : "Expandir itens"}
          >
            {expanded ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" />
            )}
          </button>
        </td>
      </tr>
      {expanded && (
        <>
          {match.items.map((item, idx) => (
            <tr key={item.sale_item_id} className="bg-slate-50/50 text-xs border-b border-slate-100 last:border-0 text-slate-500">
              <td />
              <td colSpan={4} className="px-3 py-1.5 text-center whitespace-nowrap overflow-hidden text-ellipsis max-w-[300px]">
                <span className="font-medium text-slate-600">
                  {item.product_name ?? item.sku ?? "—"}
                </span>
                {item.sku && item.product_name && (
                  <span className="ml-1 text-slate-400">({item.sku})</span>
                )}
                <span className="ml-2 text-slate-400">× {item.quantity}</span>
              </td>
              {/* Aligned with Comissao Real header */}
              <td className="px-3 py-1.5 text-center font-medium">
                <span className="text-[9px] uppercase tracking-wider text-slate-400 mr-1.5 font-normal">Previsto</span>
                {fmt(item.estimated_commission)}
              </td>
              {/* Aligned with Frete Real header (Only on first row) */}
              <td className="px-3 py-1.5 text-center">
                {idx === 0 ? (
                  <>
                    <span className="text-[9px] uppercase tracking-wider text-slate-400 mr-1.5 font-normal">Previsto</span>
                    {fmt(match.estimated_freight)}
                  </>
                ) : null}
              </td>
              <td className="px-3 py-1.5 text-center">
                {fmtPctDelta(item.commission_delta, item.estimated_commission)}
              </td>
              {/* Aligned with Dif. Frete header (Only on first row) */}
              <td className="px-3 py-1.5 text-center">
                {idx === 0 ? fmtPctDelta(match.freight_delta, match.estimated_freight) : null}
              </td>
              <td />
            </tr>
          ))}
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Ghost Sale Row — user selects which to mark as cancelled
// ---------------------------------------------------------------------------
function GhostSaleRow({
  sale,
  selected,
  onToggle,
}: {
  sale: ConsolidationUnmatchedSale;
  selected: boolean;
  onToggle: () => void;
}) {
  return (
    <tr className="border-b border-slate-100 text-xs">
      <td className="px-3 py-2 text-center">
        <input
          type="checkbox"
          checked={selected}
          onChange={onToggle}
          className="rounded border-slate-300 text-red-500 focus:ring-red-400"
        />
      </td>
      <td className="px-3 py-2 text-center text-slate-500 whitespace-nowrap">{sale.issue_date}</td>
      <td className="px-3 py-2 text-center text-slate-700 font-mono text-[11px]">#{sale.erp_order_id}</td>
      <td className="px-3 py-2 text-center text-slate-500">{sale.channel}</td>
      <td className="px-3 py-2 text-center text-slate-700">{fmt(sale.total_value)}</td>
    </tr>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------
interface Props {
  uploadId: number;
  marketplace: string;
  onClose: () => void;
  onConfirmed: () => void;
}

export function MarketplaceConsolidationPreview({
  uploadId,
  marketplace,
  onClose,
  onConfirmed,
}: Props) {
  const { data: preview, isLoading, error } = useConsolidationPreview(uploadId);
  const confirm = useConfirmConsolidation();

  const [acceptedIds, setAcceptedIds] = useState<Set<number>>(new Set());
  const [cancelIds, setCancelIds] = useState<Set<number>>(new Set());
  const [initialized, setInitialized] = useState(false);

  // Auto-accept all matches on first load
  if (preview && !initialized) {
    setAcceptedIds(new Set(preview.matched.map((m) => m.sale_id)));
    setInitialized(true);
  }

  const toggleAccept = (saleId: number) => {
    setAcceptedIds((prev) => {
      const next = new Set(prev);
      if (next.has(saleId)) next.delete(saleId);
      else next.add(saleId);
      return next;
    });
  };

  const toggleCancel = (saleId: number) => {
    setCancelIds((prev) => {
      const next = new Set(prev);
      if (next.has(saleId)) next.delete(saleId);
      else next.add(saleId);
      return next;
    });
  };

  const handleConfirm = () => {
    confirm.mutate(
      {
        upload_id: uploadId,
        accepted_match_ids: Array.from(acceptedIds),
        cancel_sale_ids: Array.from(cancelIds),
      },
      {
        onSuccess: () => {
          onConfirmed();
        },
      }
    );
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16 text-sm text-slate-500">
        Carregando preview de consolidacao...
      </div>
    );
  }

  if (error || !preview) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-red-500">
        <XCircle className="w-4 h-4" />
        Erro ao carregar preview. Tente novamente.
      </div>
    );
  }

  const matchedCount = preview.matched.length;
  const ghostCount = preview.unmatched_sales.length;
  const unmatchedRecordsCount = preview.unmatched_records.length;
  const acceptedCount = acceptedIds.size;
  const cancelCount = cancelIds.size;

  return (
    <div className="space-y-6">
      {/* Summary bar */}
      <div className="flex flex-wrap gap-3">
        <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 text-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="text-emerald-800 font-medium">{matchedCount} pedidos encontrados</span>
        </div>
        {unmatchedRecordsCount > 0 && (
          <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span className="text-amber-800 font-medium">
              {unmatchedRecordsCount} registros na planilha sem pedido no ERP
            </span>
          </div>
        )}
        {ghostCount > 0 && (
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs">
            <XCircle className="w-4 h-4 text-slate-400 shrink-0" />
            <span className="text-slate-600 font-medium">
              {ghostCount} vendas no ERP sem match na planilha
            </span>
          </div>
        )}
      </div>

      {/* Matches table */}
      {matchedCount > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-slate-800 mb-2">
            Pedidos encontrados — selecione os que deseja consolidar
          </h3>
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wide text-[10px]">
                <tr>
                  <th className="px-3 py-2 text-center w-8">
                    <input
                      type="checkbox"
                      checked={acceptedCount === matchedCount}
                      onChange={() => {
                        if (acceptedCount === matchedCount) {
                          setAcceptedIds(new Set());
                        } else {
                          setAcceptedIds(new Set(preview.matched.map((m) => m.sale_id)));
                        }
                      }}
                      className="rounded border-slate-300"
                    />
                  </th>
                  <th className="px-3 py-2 text-center">Match</th>
                  <th className="px-3 py-2 text-center">Data</th>
                  <th className="px-3 py-2 text-center">Pedido ERP</th>
                  <th className="px-3 py-2 text-center">Canal</th>
                  <th className="px-3 py-2 text-center">Comissao</th>
                  <th className="px-3 py-2 text-center">Frete</th>
                  <th className="px-3 py-2 text-center">Dif. Comissao</th>
                  <th className="px-3 py-2 text-center">Dif. Frete</th>
                  <th className="px-3 py-2 w-8" />
                </tr>
              </thead>
              <tbody>
                {preview.matched.map((match: ConsolidationMatch) => (
                  <MatchRow
                    key={match.sale_id}
                    match={match}
                    accepted={acceptedIds.has(match.sale_id)}
                    onToggle={() => toggleAccept(match.sale_id)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Section: Spreadsheet entries MISSING in ERP */}
      <div className="pt-4">
        <h3 className="text-sm font-semibold text-slate-800 mb-1">
          Vendas na Planilha mas não estão no ERP ({unmatchedRecordsCount})
        </h3>
        {unmatchedRecordsCount > 0 ? (
          <>
            <p className="text-xs text-slate-500 mb-2">
              Estas vendas existem na Planilha mas nao estao no ERP.
              Pode indicar pedidos ainda nao sincronizados ou faturamentos pendentes.
            </p>
            <div className="overflow-x-auto rounded-lg border border-amber-200 max-h-[300px]">
              <table className="w-full text-xs text-left">
                <thead className="bg-amber-50 text-amber-700 uppercase tracking-wide text-[10px] sticky top-0">
                  <tr>
                    <th className="px-3 py-2 text-center">Data</th>
                    <th className="px-3 py-2 text-center">ID Pedido (Shopee)</th>
                    <th className="px-3 py-2">Produto / SKU</th>
                    <th className="px-3 py-2 text-right">Faturamento</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.unmatched_records.map((r, idx) => (
                    <tr key={idx} className="border-b border-slate-100 text-[11px]">
                      <td className="px-3 py-2 text-center text-slate-500">{r.ano}-{r.mes}-{r.dia}</td>
                      <td className="px-3 py-2 text-center font-mono text-slate-700">{r.order_id}</td>
                      <td className="px-3 py-2 text-slate-600 truncate max-w-[200px]" title={r.product_name || r.sku || undefined}>
                        {r.product_name || r.sku}
                      </td>
                      <td className="px-3 py-2 text-right font-medium text-slate-700">{fmt(Number(r.faturamento))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="bg-emerald-50 border border-emerald-100 rounded-lg p-4 flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
            <div className="text-xs text-emerald-800">
              <p className="font-bold">Dados 100% integrados!</p>
              <p>Todos os IDs desta planilha foram encontrados no seu ERP. Nenhum pedido ficou faltando.</p>
            </div>
          </div>
        )}
      </div>

      {/* Discreet Section: ERP entries MISSING in Spreadsheet (Auditoria) */}
      {ghostCount > 0 && (
        <div className="pt-8 border-t border-slate-100 opacity-40 hover:opacity-100 transition-opacity">
          <details className="group">
            <summary className="flex items-center gap-2 cursor-pointer list-none text-slate-400 hover:text-slate-600 transition-colors">
              <ChevronRight className="w-3.5 h-3.5 group-open:rotate-90 transition-transform" />
              <span className="text-[10px] font-bold uppercase tracking-widest underline underline-offset-4">
                Ver Auditoria Técnica: Pedidos do ERP sem match nesta planilha específica ({ghostCount})
              </span>
            </summary>
            {/* ... rest of content same as before ... */}
            <div className="mt-4">
              <p className="text-[11px] text-slate-500 mb-3">
                Estes pedidos constam no ERP, mas não foram encontrados nesta planilha específica.
                Geralmente são pedidos cancelados ou de outros arquivos.
              </p>
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-[11px] text-left">
                  <thead className="bg-slate-50 text-slate-500 uppercase tracking-wide text-[9px]">
                    <tr>
                      <th className="px-3 py-2 text-center w-8">Marcar</th>
                      <th className="px-3 py-2 text-center">Data</th>
                      <th className="px-3 py-2 text-center">Pedido ERP</th>
                      <th className="px-3 py-2 text-center">Canal</th>
                      <th className="px-3 py-2 text-right">Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.unmatched_sales.map((sale: ConsolidationUnmatchedSale) => (
                      <tr key={sale.sale_id} className="border-b border-slate-50 last:border-0">
                        <td className="px-3 py-2 text-center">
                          <input
                            type="checkbox"
                            checked={cancelIds.has(sale.sale_id)}
                            onChange={() => toggleCancel(sale.sale_id)}
                            className="rounded border-slate-300 text-slate-400 focus:ring-slate-400"
                          />
                        </td>
                        <td className="px-3 py-2 text-center text-slate-400">{sale.issue_date}</td>
                        <td className="px-3 py-2 text-center font-mono text-slate-500">#{sale.erp_order_id}</td>
                        <td className="px-3 py-2 text-center text-slate-400 uppercase">{sale.channel}</td>
                        <td className="px-3 py-2 text-right text-slate-400">{fmt(sale.total_value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </details>
        </div>
      )}

      {/* Action buttons */}
      <div className="flex items-center justify-between pt-4 border-t border-slate-200">
        <button
          onClick={onClose}
          className="px-4 py-2 text-sm text-slate-600 hover:text-slate-900 transition-colors"
          disabled={confirm.isPending}
        >
          Cancelar
        </button>
        <div className="flex items-center gap-3">
          {confirm.isError && (
            <span className="text-xs text-red-500">Erro ao confirmar. Tente novamente.</span>
          )}
          {confirm.isSuccess && (
            <span className="text-xs text-emerald-600">Consolidacao aplicada com sucesso!</span>
          )}
          <button
            onClick={handleConfirm}
            disabled={confirm.isPending || acceptedCount === 0}
            className="px-5 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white
              hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {confirm.isPending
              ? "Aplicando..."
              : `Confirmar ${acceptedCount} pedido${acceptedCount !== 1 ? "s" : ""}${cancelCount > 0 ? ` + cancelar ${cancelCount}` : ""
              }`}
          </button>
        </div>
      </div>
    </div>
  );
}
