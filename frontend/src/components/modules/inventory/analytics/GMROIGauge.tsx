import React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { GlobalKPI } from "@/types/inventory";
import { Gauge, HelpCircle } from "lucide-react";

interface GMROIGaugeProps {
    data: GlobalKPI;
}

export function GMROIGauge({ data }: GMROIGaugeProps) {
    const color =
        data.status === "good"
            ? "text-emerald-600 dark:text-emerald-400"
            : data.status === "bad"
              ? "text-rose-600 dark:text-rose-400"
              : "text-amber-600 dark:text-amber-400";
    const badgeVariant = data.status === "good" ? "emerald" : data.status === "bad" ? "rose" : "amber";

    return (
        <Card className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
            <CardHeader>
                <div className="flex items-center justify-between">
                    <CardTitle className="flex items-center gap-2 text-sm font-medium text-foreground">
                        <Gauge className="h-4 w-4 text-muted-foreground" />
                        GMROI
                    </CardTitle>
                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <HelpCircle className="h-4 w-4 text-muted-foreground cursor-help opacity-60 hover:opacity-100 transition-opacity" />
                            </TooltipTrigger>
                            <TooltipContent className="max-w-[200px]">
                                <p><strong>Retorno sobre Investimento</strong></p>
                                <p className="mt-1 text-xs">Para cada R$ 1,00 investido em estoque, quanto você recebe de margem bruta de volta. Ideal acima de 1.0.</p>
                            </TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                </div>
                <CardDescription>Retorno sobre Investimento</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="flex flex-col items-center justify-center py-4">
                    <div className={`text-4xl font-bold font-mono tabular-nums ${color}`}>
                        {data.value.toFixed(2)}x
                    </div>
                    <Badge variant={badgeVariant} size="sm" className="mt-2.5">
                        {data.status === "good" ? "Excelente" : data.status === "bad" ? "Abaixo da Meta" : "Regular"}
                    </Badge>
                    <p className="mt-4 text-xs text-muted-foreground text-center">
                        Margem Bruta / Custo Médio do Estoque
                    </p>
                </div>
            </CardContent>
        </Card>
    );
}
