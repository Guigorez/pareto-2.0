"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { ArrowLeft, Beaker, ChevronDown, Check, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useInventory } from "@/hooks/use-inventory";
import { Button } from "@/components/ui/button";
import { TerminalProductPanel } from "@/components/modules/sales/product-panel/TerminalProductPanel";
import { subDays, startOfToday, endOfToday } from "date-fns";
import { SmartDatePicker } from "@/components/ui/smart-calendar";
import { DateRange } from "react-day-picker";

export default function ProductPanelPage() {
  const router = useRouter();
  const { data: inventoryItems, isLoading } = useInventory(500);
  const [selectedSku, setSelectedSku] = useState<string>("ALL");
  const [dateRange, setDateRange] = useState<DateRange | undefined>(() => ({
    from: subDays(startOfToday(), 30),
    to: endOfToday()
  }));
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

  const startDate = dateRange?.from || startOfToday();
  const endDate = dateRange?.to || endOfToday();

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
      <div className="flex min-h-screen items-center justify-center bg-background text-foreground">
        <div className="animate-pulse font-mono tracking-widest text-muted-foreground uppercase">Carregando Painel...</div>
      </div>
    );
  }

  const displayName = selectedProduct?.product_name || "Selecione o Produto";

  return (
    <div className="min-h-screen bg-background text-foreground animate-in fade-in duration-700 font-sans selection:bg-blue-100 p-4 xl:p-8">
      {/* ─── Top Navigation ─── */}
      <div className="sticky top-0 z-50 mb-6 border border-slate-200 bg-background/90 backdrop-blur-md rounded-2xl flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 px-6 py-4 shadow-vercel">
        {/* Product Dropdown */}
          <div ref={dropdownRef} className="relative flex-1 min-w-[300px] max-w-[600px]">
            <button
              type="button"
              onClick={() => setIsDropdownOpen((prev) => !prev)}
              className="w-full flex items-center justify-between gap-3 h-10 px-4 rounded-xl border border-slate-200 bg-background hover:border-slate-300 transition-all group"
            >
              <div className="flex flex-col items-start min-w-0">
                <span className="truncate font-medium text-sm text-foreground max-w-full">{displayName}</span>
              </div>
              <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 ${isDropdownOpen ? "rotate-180" : ""}`} />
            </button>

            {isDropdownOpen && (
              <div className="absolute left-0 top-full mt-2 w-full max-h-[400px] flex flex-col rounded-xl border border-slate-200 bg-background shadow-vercel z-50 overflow-hidden">
                <div className="p-2 border-b border-slate-100 bg-slate-50/90 backdrop-blur-md shrink-0 z-10">
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    <input
                      type="text"
                      placeholder="Buscar produto ou SKU..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 bg-background text-[13px] outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-400 transition-all placeholder:text-muted-foreground"
                      autoFocus
                    />
                  </div>
                </div>
                <div className="overflow-y-auto flex-1">
                  {filteredProducts.length === 0 ? (
                    <div className="p-4 text-center text-[13px] text-muted-foreground">Nenhum produto encontrado.</div>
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
                            <span className="truncate font-medium text-foreground">{p.product_name}</span>
                            <div className="flex gap-2 mt-0.5">
                              <span className="font-mono text-[10px] text-muted-foreground tracking-widest">{p.sku}</span>
                              <span className="font-mono text-[10px] text-slate-300">•</span>
                              <span className="font-mono text-[10px] text-muted-foreground">{p.quantity} unid.</span>
                            </div>
                          </div>
                          {isSelected && <Check className="h-4 w-4 text-muted-foreground shrink-0" />}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Date Picker */}
          <div className="flex-none flex items-center shrink-0">
            <SmartDatePicker 
              value={dateRange} 
              onChange={(range) => setDateRange(range)} 
              defaultPreset="Último mês" 
            />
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
