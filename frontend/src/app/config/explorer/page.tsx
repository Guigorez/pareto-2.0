import ExplorerCanvas from "@/components/modules/config/VisualExplorer/ExplorerCanvas";
import { Metadata } from "next";

export const metadata: Metadata = {
    title: "Visual SQL Explorer | Pareto ERP",
    description: "Explore ERP database schema visually",
};

export default function ExplorerPage() {
    return (
        <div className="h-[calc(100vh-4rem)] w-full flex flex-col">
            <div className="p-6 border-b bg-background">
                <h1 className="text-2xl font-bold tracking-tight">ERP Data Explorer</h1>
                <p className="text-muted-foreground">
                    Visual map of the SQL Server database schema. Drag columns to verify relationships.
                </p>
            </div>
            <div className="flex-1 overflow-hidden">
                <ExplorerCanvas />
            </div>
        </div>
    );
}
