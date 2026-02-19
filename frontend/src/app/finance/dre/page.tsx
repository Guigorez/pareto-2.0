"use client";

import { DRETable } from "./DRETable";
import { DREWaterfall } from "./DREWaterfall";
import { Badge } from "@/components/ui/badge";
import { DRE_MOCK_DATA } from "./mock-data";

export default function DREPage() {
    return (
        <div className="space-y-6 animate-in fade-in duration-500 px-[10%] py-8">
            <div className="flex flex-col gap-1">
                <div className="flex items-center gap-3">
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Demonstração do Resultado</h1>
                    <Badge variant="outline" className="text-xs font-mono text-amber-500 border-amber-500/20 bg-amber-500/10">
                        SIMULAÇÃO
                    </Badge>
                </div>
                <p className="text-slate-500 text-sm">
                    Análise vertical e horizontal do resultado financeiro. Competência: <strong>{DRE_MOCK_DATA.period}</strong>.
                </p>
            </div>

            {/* Waterfall Chart Section (Full Width) */}
            <div className="h-[700px]">
                <DREWaterfall />
            </div>

            {/* Table Section */}
            <div className="space-y-6">
                <DRETable />
            </div>
        </div>
    );
}
