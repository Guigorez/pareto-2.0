import React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { GlobalKPI } from "@/types/inventory";
import { Gauge, HelpCircle } from "lucide-react";

interface GMROIGaugeProps {
    data: GlobalKPI;
}

export function GMROIGauge({ data }: GMROIGaugeProps) {
    // Simple color logic
    const color = data.status === "good" ? "text-emerald-500" : data.status === "bad" ? "text-red-500" : "text-yellow-500";
    const bgColor = data.status === "good" ? "bg-emerald-500/10" : data.status === "bad" ? "bg-red-500/10" : "bg-yellow-500/10";

    return (
        <Card>
            <CardHeader>
                <div className="flex items-center justify-between">
                    <CardTitle className="flex items-center gap-2 text-sm font-medium">
                        <Gauge className="h-4 w-4" />
                        GMROI
                    </CardTitle>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <HelpCircle className="h-4 w-4 text-muted-foreground cursor-help opacity-50 hover:opacity-100 transition-opacity" />
                        </TooltipTrigger>
                        <TooltipContent className="max-w-[200px]">
                            <p><strong>Retorno sobre Investimento</strong></p>
                            <p className="mt-1 text-xs">Para cada R$1,00 investido em estoque, quanto você recebe de margem bruta de volta. Ideal acima de 1.0.</p>
                        </TooltipContent>
                    </Tooltip>
                </div>
                <CardDescription>Retorno sobre Investimento</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="flex flex-col items-center justify-center py-4">
                    <div className={`text-5xl font-bold ${color}`}>
                        {data.value.toFixed(2)}x
                    </div>
                    <div className={`mt-2 px-2 py-1 rounded-full text-xs font-semibold ${bgColor} ${color}`}>
                        {data.status === "good" ? "Excelente" : data.status === "bad" ? "Abaixo da Meta" : "Regular"}
                    </div>
                    <p className="mt-4 text-xs text-muted-foreground text-center">
                        Margem Bruta / Custo Médio do Estoque
                    </p>
                </div>
            </CardContent>
        </Card>
    );
}
