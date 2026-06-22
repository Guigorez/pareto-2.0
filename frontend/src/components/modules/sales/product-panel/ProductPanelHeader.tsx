"use client";

import { useState, useRef, useEffect } from "react";
import { ArrowLeft, ChevronDown, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DateRangeFilter } from "@/components/common/DateRangeFilter";
import { useRouter } from "next/navigation";
import { InventoryItem } from "@/types/inventory";

interface ProductPanelHeaderProps {
  products: InventoryItem[];
  selectedSku: string;
  onSkuSelect: (sku: string) => void;
}

export function ProductPanelHeader({ products, selectedSku, onSkuSelect }: ProductPanelHeaderProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedProduct = products.find(p => p.sku === selectedSku || p.material_id.toString() === selectedSku);
  const displayName = selectedProduct?.product_name || "Selecione o Produto";

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [isOpen]);

  return (
    <div className="flex flex-col gap-4 mb-6">
      <div className="flex items-center gap-3">
        <Button 
          variant="ghost" 
          size="icon" 
          onClick={() => router.back()}
          className="h-8 w-8 text-slate-500 hover:text-slate-900 border border-transparent hover:border-slate-200"
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Painel de Produto
          </h1>
          <p className="text-sm text-slate-500 font-mono tracking-tight">
            Análise consolidada multicanal
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-2">
        <div className="flex items-center gap-2 w-full sm:w-auto">
          {/* Seletor de Produto - Dropdown Inline */}
          <div ref={containerRef} className="relative min-w-[250px] w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setIsOpen(prev => !prev)}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 h-9 text-sm text-left rounded-md hover:bg-slate-50 transition-colors truncate border border-slate-100"
            >
              <span className="truncate font-medium text-slate-900">{displayName}</span>
              <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${isOpen ? "rotate-180" : ""}`} />
            </button>

            {isOpen && (
              <div className="absolute left-0 top-full mt-1 w-full min-w-[250px] max-h-[320px] overflow-y-auto rounded-md border border-slate-200 bg-white shadow-lg z-50">
                {products.map((p) => {
                  const value = p.sku || p.material_id.toString();
                  const isSelected = value === selectedSku;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => {
                        onSkuSelect(value);
                        setIsOpen(false);
                      }}
                      className={`w-full flex items-center gap-2 px-3 py-2 text-sm text-left hover:bg-slate-50 transition-colors ${isSelected ? "bg-slate-50 font-medium" : ""}`}
                    >
                      <span className="flex-1 truncate">{p.product_name}</span>
                      {isSelected && <Check className="h-4 w-4 text-slate-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 pr-2">
          <DateRangeFilter />
        </div>
      </div>
    </div>
  );
}
