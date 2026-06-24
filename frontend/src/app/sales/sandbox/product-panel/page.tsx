"use client";

import { useState } from "react";
import { ArrowLeft, Beaker, ChevronDown, Check, Package } from "lucide-react";
import { useRouter } from "next/navigation";
import { MOCK_PRODUCTS } from "@/components/modules/sales/sandbox/mockData";

import { ProductPanelBrutalist } from "@/components/modules/sales/sandbox/ProductPanelBrutalist";
import { ProductPanelAsymmetric } from "@/components/modules/sales/sandbox/ProductPanelAsymmetric";
import { ProductPanelLayered } from "@/components/modules/sales/sandbox/ProductPanelLayered";
import { Button } from "@/components/ui/button";

type DesignMode = "signal" | "horizon" | "terminal";
type Period = "hoje" | "7d" | "30d" | "90d";

const MODES: { key: DesignMode; label: string }[] = [
  { key: "signal", label: "Signal" },
  { key: "horizon", label: "Horizon" },
  { key: "terminal", label: "Terminal" },
];

export default function SandboxProductPanelPage() {
  const router = useRouter();
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [mode, setMode] = useState<DesignMode>("signal");
  const [period, setPeriod] = useState<Period>("30d");
  const [isProductOpen, setIsProductOpen] = useState(false);

  const product = MOCK_PRODUCTS[selectedIdx];

  return (
    <div className="min-h-screen bg-[#000000] text-[#ededed] animate-in fade-in duration-700 font-sans selection:bg-white/20 flex flex-col">
      {/* ─── Top Navigation ─── */}
      <div className="sticky top-0 z-50 border-b border-white/[0.08] bg-black/90 backdrop-blur-md">
        <div className="flex items-center justify-between px-6 py-3">
          {/* Left: Back + Title */}
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => router.back()}
              className="h-8 w-8 text-white/40 hover:text-white hover:bg-white/5 transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <Beaker className="h-4 w-4 text-white/25" />
            <span className="text-sm font-medium text-white/60">Sandbox</span>
          </div>

          {/* Center: Period Selector — sleek segmented control */}
          <div className="flex items-center h-8 rounded-lg bg-[#0a0a0a] border border-white/[0.06] p-0.5 gap-0.5">
            {(["hoje", "7d", "30d", "90d"] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`h-7 px-4 rounded-md text-[11px] font-semibold uppercase tracking-wide transition-all duration-200 ${
                  period === p
                    ? "bg-white text-black shadow-sm"
                    : "text-white/35 hover:text-white/70"
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          {/* Right: Design Mode Toggle */}
          <div className="flex items-center h-8 rounded-lg bg-[#0a0a0a] border border-white/[0.06] p-0.5 gap-0.5">
            {MODES.map(({ key, label }) => (
              <button
                key={key}
                onClick={() => setMode(key)}
                className={`h-7 px-4 rounded-md text-[11px] font-semibold uppercase tracking-wide transition-all duration-200 ${
                  mode === key
                    ? "bg-white text-black shadow-sm"
                    : "text-white/35 hover:text-white/70"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Product Selector — custom inline picker with thumbnail */}
        <div className="relative px-6 pb-3">
          <button
            type="button"
            onClick={() => setIsProductOpen(!isProductOpen)}
            className="w-full flex items-center gap-4 h-14 px-4 rounded-xl border border-white/[0.06] bg-[#0a0a0a] hover:border-white/15 transition-all group"
          >
            {/* Mini thumbnail */}
            <div className="w-10 h-10 rounded-lg bg-[#111] border border-white/[0.06] flex items-center justify-center overflow-hidden shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={product.imageUrl} alt="" className="w-full h-full object-contain p-1" />
            </div>

            <div className="flex-1 text-left min-w-0">
              <div className="text-sm font-medium text-[#ededed] truncate">{product.name}</div>
              <div className="text-[10px] font-mono text-white/30 tracking-wider">{product.sku}</div>
            </div>

            <ChevronDown className={`h-4 w-4 text-white/30 transition-transform duration-200 ${isProductOpen ? "rotate-180" : ""}`} />
          </button>

          {/* Dropdown */}
          {isProductOpen && (
            <div className="absolute left-6 right-6 top-full mt-1 rounded-xl border border-white/[0.08] bg-[#0a0a0a] shadow-2xl z-50 overflow-hidden">
              {MOCK_PRODUCTS.map((p, idx) => {
                const isSelected = idx === selectedIdx;
                return (
                  <button
                    key={p.sku}
                    type="button"
                    onClick={() => { setSelectedIdx(idx); setIsProductOpen(false); }}
                    className={`w-full flex items-center gap-4 px-4 py-3 text-left transition-colors ${
                      isSelected ? "bg-white/[0.04]" : "hover:bg-white/[0.02]"
                    }`}
                  >
                    <div className="w-9 h-9 rounded-lg bg-[#111] border border-white/[0.06] flex items-center justify-center overflow-hidden shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.imageUrl} alt="" className="w-full h-full object-contain p-1" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm text-[#ededed] truncate">{p.name}</div>
                      <div className="text-[10px] font-mono text-white/25">{p.sku} · {p.stock} un</div>
                    </div>
                    {isSelected && <Check className="h-4 w-4 text-white/50 shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ─── Design View ─── */}
      <div className="flex-1 w-full relative" onClick={() => isProductOpen && setIsProductOpen(false)}>
        {mode === "signal" && <ProductPanelBrutalist product={product} period={period} />}
        {mode === "horizon" && <ProductPanelAsymmetric product={product} period={period} />}
        {mode === "terminal" && <ProductPanelLayered product={product} period={period} />}
      </div>
    </div>
  );
}
