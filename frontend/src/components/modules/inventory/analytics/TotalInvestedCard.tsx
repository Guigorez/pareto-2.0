import React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Banknote, HelpCircle } from "lucide-react";

interface TotalInvestedCardProps {
    value: number;
}

export function TotalInvestedCard({ value }: TotalInvestedCardProps) {
    const formattedValue = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);

    return (
        <Card className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
            <CardHeader>
                <div className="flex items-center justify-between">
                    <CardTitle className="flex items-center gap-2 text-sm font-medium text-foreground">
                        <Banknote className="h-4 w-4 text-muted-foreground" />
                        Capital Imobilizado
                    </CardTitle>
                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <HelpCircle className="h-4 w-4 text-muted-foreground cursor-help opacity-60 hover:opacity-100 transition-opacity" />
                            </TooltipTrigger>
                            <TooltipContent className="max-w-[200px]">
                                <p><strong>Capital Total Imobilizado</strong></p>
                                <p className="mt-1 text-xs">A soma do custo de aquisição de todas as unidades de estoque que você possui armazenadas hoje.</p>
                            </TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                </div>
                <CardDescription>Dinheiro retido no galpão.</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="flex flex-col items-center justify-center py-4">
                    <div className="text-3xl font-bold font-mono tabular-nums tracking-tight text-foreground">
                        {formattedValue}
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground text-center">
                        Custo global de estoque.
                    </p>
                </div>
            </CardContent>
        </Card>
    );
}
