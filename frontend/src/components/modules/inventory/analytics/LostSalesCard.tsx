import React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { AlertTriangle, HelpCircle } from "lucide-react";

interface LostSalesCardProps {
    value: number;
}

export function LostSalesCard({ value }: LostSalesCardProps) {
    return (
        <Card className="border-red-500/20 bg-red-500/5">
            <CardHeader>
                <div className="flex items-center justify-between">
                    <CardTitle className="flex items-center gap-2 text-sm font-medium text-red-500">
                        <AlertTriangle className="h-4 w-4" />
                        Custo de Oportunidade
                    </CardTitle>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <HelpCircle className="h-4 w-4 text-red-400 cursor-help opacity-50 hover:opacity-100 transition-opacity" />
                        </TooltipTrigger>
                        <TooltipContent className="max-w-[200px]">
                            <p><strong>Vendas Perdidas (Ruptura)</strong></p>
                            <p className="mt-1 text-xs">Estimativa de quanto dinheiro você deixou de ganhar hoje por não ter produtos que têm demanda.</p>
                        </TooltipContent>
                    </Tooltip>
                </div>
                <CardDescription className="text-red-500/70">
                    Estimativa de vendas perdidas por falta de estoque.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <div className="flex flex-col gap-1">
                    <span className="text-3xl font-bold text-red-600">
                        {value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                    </span>
                    <span className="text-xs text-red-500/60">
                        potencialmente perdido nos últimos 7 dias
                    </span>
                </div>
            </CardContent>
        </Card>
    );
}
