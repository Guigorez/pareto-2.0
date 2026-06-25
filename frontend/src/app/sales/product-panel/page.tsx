"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { ArrowLeft, Beaker, ChevronDown, Check, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useInventory } from "@/hooks/use-inventory";
import { Button } from "@/components/ui/button";
import { TerminalProductPanel } from "@/components/modules/sales/product-panel/TerminalProductPanel";
import { subDays, startOfToday, endOfToday } from "date-fns";

type Period = "hoje" | "7d" | "30d" | "90d";

function getDatesFromPeriod(period: Period) {
  const end = endOfToday();
  let start = startOfToday();
  
  if (period === "7d") start = subDays(start, 7);
  if (period === "30d") start = subDays(start, 30);
  if (period === "90d") start = subDays(start, 90);
  
  return { startDate: start, endDate: end };
}

export default function ProductPanelPage() {
  const router = useRouter();
  const { data: inventoryItems, isLoading } = useInventory(500);
  const [selectedSku, setSelectedSku] = useState<string>("ALL");
  const [period, setPeriod] = useState<Period>("30d");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const products = useMemo(() => {
    const list = inventoryItems || [];
    return [
      {
        id: -1,
        material_id: "ALL",
        sku: "ALL",
        product_name: "Geral (Todos os Produtos)",
        quantity: list.reduce((acc, curr) => acc + (curr.quantity || 0), 0),
        reserved: list.reduce((acc, curr) => acc + (curr.reserved || 0), 0)
      } as any,
      ...list
    ];
  }, [inventoryItems]);

  const filteredProducts = useMemo(() => {
    if (!searchQuery) return products;
    const lower = searchQuery.toLowerCase();
    return products.filter((p) => 
      p.product_name?.toLowerCase().includes(lower) || 
      p.sku?.toLowerCase().includes(lower) ||
      p.material_id.toString().includes(lower)
    );
  }, [products, searchQuery]);

  const selectedProduct = useMemo(() => {
    if (!products.length) return null;
    if (selectedSku) {
      return products.find((p) => p.sku === selectedSku || p.material_id.toString() === selectedSku) || products[0];
    }
    return products[0];
  }, [products, selectedSku]);

  const { startDate, endDate } = useMemo(() => getDatesFromPeriod(period), [period]);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
        setTimeout(() => setSearchQuery(""), 200); // Clear search query smoothly after closing
      }
    }
    if (isDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [isDropdownOpen]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-900">
        <div className="animate-pulse font-mono tracking-widest text-slate-500 uppercase">Carregando Painel...</div>
      </div>
    );
  }

  const displayName = selectedProduct?.product_name || "Selecione o Produto";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 animate-in fade-in duration-700 font-sans selection:bg-blue-100 p-4 xl:p-8">
      {/* ─── Top Navigation ─── */}
      <div className="sticky top-0 z-50 mb-6 border border-slate-200 bg-white/90 backdrop-blur-md rounded-2xl flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 px-6 py-4 shadow-sm">
        {/* Product Dropdown */}
          <div ref={dropdownRef} className="relative flex-1 min-w-[300px] max-w-[600px]">
            <button
              type="button"
              onClick={() => setIsDropdownOpen((prev) => !prev)}
              className="w-full flex items-center justify-between gap-3 h-10 px-4 rounded-xl border border-slate-200 bg-white hover:border-slate-300 transition-all group"
            >
              <div className="flex flex-col items-start min-w-0">
                <span className="truncate font-medium text-sm text-slate-900 max-w-full">{displayName}</span>
              </div>
              <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${isDropdownOpen ? "rotate-180" : ""}`} />
            </button>

            {isDropdownOpen && (
              <div className="absolute left-0 top-full mt-2 w-full max-h-[400px] flex flex-col rounded-xl border border-slate-200 bg-white shadow-xl z-50 overflow-hidden">
                <div className="p-2 border-b border-slate-100 bg-slate-50/90 backdrop-blur-md shrink-0 z-10">
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Buscar produto ou SKU..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 bg-white text-[13px] outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-400 transition-all placeholder:text-slate-400"
                      autoFocus
                    />
                  </div>
                </div>
                <div className="overflow-y-auto flex-1">
                  {filteredProducts.length === 0 ? (
                    <div className="p-4 text-center text-[13px] text-slate-500">Nenhum produto encontrado.</div>
                  ) : (
                    filteredProducts.map((p) => {
                      const value = p.sku || p.material_id.toString();
                      const isSelected = value === (selectedProduct?.sku || selectedProduct?.material_id.toString());
                      return (
                        <button
                          key={value}
                          type="button"
                          onClick={() => {
                            setSelectedSku(value);
                            setIsDropdownOpen(false);
                            setTimeout(() => setSearchQuery(""), 200);
                          }}
                          className={`w-full flex items-center gap-3 px-4 py-3 text-sm text-left transition-colors border-b border-slate-100 last:border-b-0 ${isSelected ? "bg-slate-50" : "hover:bg-slate-50"}`}
                        >
                          <div className="flex-1 flex flex-col min-w-0">
                            <span className="truncate font-medium text-slate-900">{p.product_name}</span>
                            <div className="flex gap-2 mt-0.5">
                              <span className="font-mono text-[10px] text-slate-500 tracking-widest">{p.sku}</span>
                              <span className="font-mono text-[10px] text-slate-300">•</span>
                              <span className="font-mono text-[10px] text-slate-500">{p.quantity} unid.</span>
                            </div>
                          </div>
                          {isSelected && <Check className="h-4 w-4 text-slate-600 shrink-0" />}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Period Selector */}
          <div className="flex items-center h-10 rounded-xl bg-slate-100 border border-slate-200 p-1 gap-1 shrink-0">
            {(["hoje", "7d", "30d", "90d"] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`h-8 px-5 rounded-lg text-[11px] font-semibold uppercase tracking-wide transition-all duration-200 ${
                  period === p
                    ? "bg-white text-slate-900 shadow-sm border border-slate-200/50"
                    : "text-slate-500 hover:text-slate-700 hover:bg-slate-200/50"
                }`}
              >
                {p}
              </button>
            ))}
          </div>
      </div>

      {/* ─── Main Content ─── */}
      <TerminalProductPanel 
        product={selectedProduct} 
        startDate={startDate} 
        endDate={endDate} 
      />
    </div>
  );
}
