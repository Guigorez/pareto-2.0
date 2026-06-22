"use client";

import { useState, useMemo } from "react";
import { ProductPanelHeader } from "@/components/modules/sales/product-panel/ProductPanelHeader";
import { MarketplaceCardsGrid } from "@/components/modules/sales/product-panel/MarketplaceCardsGrid";
import { ProductDetailSidebar } from "@/components/modules/sales/product-panel/ProductDetailSidebar";
import { PerformanceComboChart } from "@/components/modules/sales/product-panel/PerformanceComboChart";
import { useInventory } from "@/hooks/use-inventory";

export default function ProductPanelPage() {
  const { data: inventoryItems, isLoading } = useInventory(500);
  const [selectedSku, setSelectedSku] = useState<string>("");

  const products = useMemo(() => inventoryItems || [], [inventoryItems]);

  const selectedProduct = useMemo(() => {
    if (!products.length) return null;
    if (selectedSku) return products.find(p => p.sku === selectedSku) || products[0];
    return products[0];
  }, [products, selectedSku]);

  if (isLoading) {
    return <div className="p-8 text-center text-slate-500">Carregando painel de produto...</div>;
  }

  return (
    <div className="space-y-6 px-4 py-6 xl:px-6 2xl:px-8 bg-slate-50 min-h-screen">
      <ProductPanelHeader 
        products={products} 
        selectedSku={selectedProduct?.sku || ""} 
        onSkuSelect={setSelectedSku} 
      />

      <div className="flex flex-col xl:flex-row gap-6 items-start">
        {/* Main Content Area */}
        <div className="flex-1 w-full space-y-6 min-w-0">
          <MarketplaceCardsGrid product={selectedProduct} />
          <PerformanceComboChart product={selectedProduct} />
        </div>

        {/* Sidebar Area */}
        <aside className="w-full xl:w-[450px] shrink-0 xl:sticky xl:top-6">
          <ProductDetailSidebar product={selectedProduct} />
        </aside>
      </div>
    </div>
  );
}
