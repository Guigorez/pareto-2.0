"use client";

import { useState } from "react";
import { Store, GitMerge } from "lucide-react";
import { MarketplaceUploadCard } from "@/components/modules/finance/MarketplaceUploadCard";
import { MarketplaceResultsTable } from "@/components/modules/finance/MarketplaceResultsTable";
import { MarketplaceSummaryCards } from "@/components/modules/finance/MarketplaceSummaryCards";
import { MarketplaceConsolidationPreview } from "@/components/modules/finance/MarketplaceConsolidationPreview";
import type { MarketplaceKey, MarketplaceUploadResponse } from "@/types/marketplace";
import { MARKETPLACE_LABELS } from "@/types/marketplace";

const MARKETPLACES: MarketplaceKey[] = [
  "shopee",
  "amazon",
  "mercado_livre",
  "magalu",
  "olist",
  "madeira_madeira",
];

type Tab = "uploads" | "summary";

export default function MarketplacePage() {
  const [activeTab, setActiveTab] = useState<Tab>("uploads");
  const [lastResult, setLastResult] = useState<MarketplaceUploadResponse | null>(null);
  const [consolidatingUploadId, setConsolidatingUploadId] = useState<number | null>(null);

  const handleResult = (result: MarketplaceUploadResponse) => {
    setLastResult(result);
    setActiveTab("uploads");
  };

  const handleConsolidationDone = () => {
    setConsolidatingUploadId(null);
  };

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-screen-xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
          <Store className="h-5 w-5 text-slate-600" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-slate-900 leading-tight">Marketplaces</h1>
          <p className="text-sm text-slate-500">
            Faca o upload das planilhas de vendas e visualize as metricas financeiras.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-slate-200">
        {(
          [
            { key: "uploads", label: "Upload de Planilhas" },
            { key: "summary", label: "Resumo Consolidado" },
          ] as { key: Tab; label: string }[]
        ).map(({ key, label }) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors -mb-px ${
              activeTab === key
                ? "border-slate-900 text-slate-900"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab: Upload de Planilhas */}
      {activeTab === "uploads" && (
        <div className="space-y-8">
          {/* Upload Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {MARKETPLACES.map((mk) => (
              <MarketplaceUploadCard
                key={mk}
                marketplace={mk}
                label={MARKETPLACE_LABELS[mk]}
                onResult={handleResult}
              />
            ))}
          </div>

          {/* Latest Upload Results + Consolidation */}
          {lastResult && !consolidatingUploadId && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-slate-700">
                    Resultado do ultimo upload —{" "}
                    <span className="text-slate-500 font-normal">{lastResult.marketplace_label}</span>
                  </h2>
                  <span className="text-xs text-slate-400 bg-slate-100 rounded-full px-2 py-0.5">
                    {lastResult.total_records} registros
                  </span>
                </div>
                <button
                  onClick={() => setConsolidatingUploadId(lastResult.upload_id)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium
                    rounded-lg bg-slate-900 text-white hover:bg-slate-700 transition-colors"
                >
                  <GitMerge className="w-3.5 h-3.5" />
                  Consolidar com ERP
                </button>
              </div>
              <MarketplaceResultsTable data={lastResult} />
            </div>
          )}

          {/* Consolidation preview panel */}
          {consolidatingUploadId && lastResult && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center gap-2">
                <GitMerge className="w-4 h-4 text-slate-600" />
                <h2 className="text-sm font-semibold text-slate-800">
                  Consolidacao — {lastResult.marketplace_label}
                </h2>
                <span className="text-xs text-slate-400 bg-slate-100 rounded-full px-2 py-0.5">
                  Upload #{consolidatingUploadId}
                </span>
              </div>
              <MarketplaceConsolidationPreview
                uploadId={consolidatingUploadId}
                marketplace={lastResult.marketplace}
                onClose={() => setConsolidatingUploadId(null)}
                onConfirmed={handleConsolidationDone}
              />
            </div>
          )}
        </div>
      )}

      {/* Tab: Resumo Consolidado */}
      {activeTab === "summary" && <MarketplaceSummaryCards />}
    </div>
  );
}

