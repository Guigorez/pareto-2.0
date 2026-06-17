import React from "react";
import { useInventoryAnalytics } from "@/hooks/use-inventory";
import { GMROIGauge } from "./GMROIGauge";
import { SellThroughChart } from "./SellThroughChart";
import { LostSalesCard } from "./LostSalesCard";
import { AgingInventoryChart } from "./AgingInventoryChart";
import { TotalInvestedCard } from "./TotalInvestedCard";
import { Loader2 } from "lucide-react";

export function InventoryAnalyticsDashboard() {
    const { data: analytics, isLoading, error } = useInventoryAnalytics();

    if (isLoading) {
        return (
            <div className="flex h-40 items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <span className="ml-2 text-muted-foreground">Calculando métricas avançadas...</span>
            </div>
        );
    }

    if (error || !analytics) {
        return (
            <div className="flex h-40 items-center justify-center text-red-500">
                Erro ao carregar dados analíticos.
            </div>
        );
    }

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <GMROIGauge data={analytics.gmroi} />
                <SellThroughChart data={analytics.sell_through_rate} />
                <TotalInvestedCard value={analytics.total_invested} />
                <LostSalesCard value={analytics.opportunity_cost} />
            </div>

            <div className="grid grid-cols-1 gap-6">
                <AgingInventoryChart data={analytics.aging_breakdown} />
            </div>
        </div>
    );
}
