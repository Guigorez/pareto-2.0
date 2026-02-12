import React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { CalendarClock, HelpCircle } from "lucide-react";

interface StockCoverageCardProps {
    value: number;
}

export function StockCoverageCard({ value }: StockCoverageCardProps) {
    return (
        <Card>
            <CardHeader>
                <div className="flex items-center justify-between">
                    <CardTitle className="flex items-center gap-2 text-sm font-medium">
                        <CalendarClock className="h-4 w-4" />
                        Cobertura de Estoque
                    </CardTitle>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <HelpCircle className="h-4 w-4 text-muted-foreground cursor-help opacity-50 hover:opacity-100 transition-opacity" />
                        </TooltipTrigger>
                        <TooltipContent className="max-w-[200px]">
                            <p><strong>Dias de Cobertura</strong></p>
                            <p className="mt-1 text-xs">Quantos dias seu estoque atual vai durar se você continuar vendendo no ritmo atual (média 30 dias).</p>
                        </TooltipContent>
                    </Tooltip>
                </div>
                <CardDescription>Dias que o estoque atual dura.</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="flex flex-col items-center justify-center py-4">
                    <div className="text-4xl font-bold">
                        {value.toFixed(0)} <span className="text-lg font-normal text-muted-foreground">dias</span>
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground text-center">
                        Baseado na média de vendas dos últimos 30 dias.
                    </p>
                </div>
            </CardContent>
        </Card>
    );
}
