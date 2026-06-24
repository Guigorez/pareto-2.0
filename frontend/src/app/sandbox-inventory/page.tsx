"use client";

import { useState } from "react";
import { Loader2, AlertCircle } from "lucide-react";
import { useInventory, useInventoryAnalytics } from "@/hooks/use-inventory";
import { InventoryViewV1 } from "@/components/modules/inventory/sandbox/components/InventoryViewV1_Cards";
import { InventoryViewV2 } from "@/components/modules/inventory/sandbox/components/InventoryViewV2_Table";
import { InventoryViewV3 } from "@/components/modules/inventory/sandbox/components/InventoryViewV3_Split";

export default function InventorySandboxPage() {
    const [activeTab, setActiveTab] = useState<'v1' | 'v2' | 'v3'>('v1');

    const { data: inventoryItems, isLoading, error } = useInventory(500);

    // Transform raw inventory data into the shape our views expect
    const PRODUCTS_SORTED = (inventoryItems || []).map((item: any) => {
        const salesPeriod30d = item.sales_period || 0;
        const dailySales = salesPeriod30d / 30;

        return {
            id: item.material_id.toString(),
            name: item.product_name,
            sku: item.sku || "N/A",
            stock: item.quantity,
            cost: item.cost_price,
            dailySales,
            leadTime: 30,
            abc: 'C' as 'A' | 'B' | 'C',
            totalValue: item.sales_revenue || 0,
        };
    }).sort((a: any, b: any) => b.totalValue - a.totalValue);

    // Calculate ABC classification
    const totalInventoryValue = PRODUCTS_SORTED.reduce((acc: number, p: any) => acc + p.totalValue, 0);
    let accumulatedValue = 0;

    const products = PRODUCTS_SORTED.map((p: any) => {
        accumulatedValue += p.totalValue;
        const percentage = totalInventoryValue > 0 ? accumulatedValue / totalInventoryValue : 0;

        let abc: 'A' | 'B' | 'C' = 'C';
        if (percentage <= 0.80) abc = 'A';
        else if (percentage <= 0.95) abc = 'B';

        return { ...p, abc };
    });

    // Global KPIs
    const totalSkus = products.length;
    const totalStockUnits = products.reduce((acc: number, p: any) => acc + p.stock, 0);
    const totalStockValue = products.reduce((acc: number, p: any) => acc + (p.stock * p.cost), 0);

    if (isLoading) {
        return (
            <div className="flex h-screen w-full items-center justify-center bg-[#000000]">
                <Loader2 className="h-8 w-8 text-[#ededed] animate-spin" />
            </div>
        );
    }

    if (error || !inventoryItems) {
        return (
            <div className="flex h-screen items-center justify-center bg-[#000000] p-4">
                <div className="max-w-md bg-[#0a0a0a] border border-red-500/50 text-red-400 p-6 rounded-xl flex items-start gap-3">
                    <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
                    <div>
                        <p className="font-bold text-sm mb-1">Erro ao carregar dados</p>
                        <p className="text-xs text-red-400/70">Falha ao conectar com o servidor de inventário.</p>
                    </div>
                </div>
            </div>
        );
    }

    const viewProps = { products, totalSkus, totalStockUnits, totalStockValue };

    return (
        <div className="min-h-screen bg-[#000000] text-[#ededed] font-sans selection:bg-white/20">
            
            {/* The Vercel Navbar */}
            <div className="sticky top-0 z-50 backdrop-blur-md bg-[#000]/80 border-b border-white/[0.08] px-6 py-4 flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                        <div className="w-4 h-4 rounded-full bg-white" />
                        <span className="font-bold text-sm tracking-tight text-[#ededed]">PARETO OS</span>
                    </div>
                    <span className="text-white/20">/</span>
                    <span className="text-white/60 text-sm font-medium">Sandbox Inventory</span>
                </div>
                
                {/* Visual Options Selector */}
                <div className="flex bg-[#0a0a0a] border border-white/[0.08] rounded-lg p-1 overflow-x-auto">
                    {[
                        { id: 'v1', label: 'V1: Integrated' },
                        { id: 'v2', label: 'V2: Wide Table' },
                        { id: 'v3', label: 'V3: Split Detail' },
                    ].map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id as any)}
                            className={`px-4 py-1.5 rounded-md text-xs font-medium transition-all whitespace-nowrap ${
                                activeTab === tab.id 
                                    ? 'bg-white/10 text-white shadow-sm' 
                                    : 'text-white/40 hover:text-white/80 hover:bg-white/5'
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>
            </div>

            <main className="animate-in fade-in duration-700">
                {activeTab === 'v1' && <InventoryViewV1 {...viewProps} />}
                {activeTab === 'v2' && <InventoryViewV2 {...viewProps} />}
                {activeTab === 'v3' && <InventoryViewV3 {...viewProps} />}
            </main>
        </div>
    );
}
