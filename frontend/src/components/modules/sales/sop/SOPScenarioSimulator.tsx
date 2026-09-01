"use client";

import React, { useState } from "react";
import {
  SlidersHorizontal,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

export interface ScenarioSimulatorProps {
  simulationPercent: number;
  onSimulationChange: (percent: number) => void;
  onResetSimulation: () => void;
  disabled?: boolean;
}

const PRESETS = [
  { label: "-30%", desc: "Crise", value: -30, color: "text-rose-600 border-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/40" },
  { label: "-20%", desc: "Pessimista", value: -20, color: "text-orange-600 border-orange-200 hover:bg-orange-50 dark:hover:bg-orange-950/40" },
  { label: "-10%", desc: "Conservador", value: -10, color: "text-amber-600 border-amber-200 hover:bg-amber-50 dark:hover:bg-amber-950/40" },
  { label: "0%", desc: "Plano Base", value: 0, color: "text-slate-700 border-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800" },
  { label: "+10%", desc: "Crescimento", value: 10, color: "text-emerald-600 border-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/40" },
  { label: "+20%", desc: "Otimista", value: 20, color: "text-teal-600 border-teal-200 hover:bg-teal-50 dark:hover:bg-teal-950/40" },
  { label: "+30%", desc: "Agressivo", value: 30, color: "text-indigo-600 border-indigo-200 hover:bg-indigo-50 dark:hover:bg-indigo-950/40" },
];

export function SOPScenarioSimulator({
  simulationPercent,
  onSimulationChange,
  onResetSimulation,
  disabled = false,
}: ScenarioSimulatorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const isActive = simulationPercent !== 0;

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={disabled}
          className={cn(
            "h-8 px-2.5 text-xs font-semibold gap-1.5 transition-all cursor-pointer rounded-xl border shadow-2xs",
            isActive
              ? "bg-amber-500 hover:bg-amber-600 text-white border-amber-600 ring-2 ring-amber-300 dark:ring-amber-800 font-bold"
              : "bg-white dark:bg-zinc-800 text-foreground hover:bg-slate-50 border-border"
          )}
          title="Simular cenarios de metas (+/- X%)"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Simular Metas</span>
          {isActive && (
            <Badge
              variant="secondary"
              className="ml-1 h-4 px-1.5 text-[10px] font-mono font-bold bg-white text-amber-700 rounded"
            >
              {simulationPercent > 0 ? `+${simulationPercent}%` : `${simulationPercent}%`}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent align="start" className="w-80 p-3.5 shadow-xl rounded-xl border border-border">
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-border/60 pb-2">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span className="text-xs font-bold text-foreground">Simulador de Cenários (What-If)</span>
            </div>
            {isActive && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onResetSimulation}
                className="h-6 px-2 text-[10px] text-muted-foreground hover:text-destructive gap-1"
                title="Voltar ao plano original"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </Button>
            )}
          </div>

          <div className="text-[11px] text-muted-foreground leading-relaxed">
            Simule variações na demanda futura para estressar coberturas e prever rupturas de estoque em tempo real.
          </div>

          {/* Quick Presets */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
              Cenários Rápidos:
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {PRESETS.map((p) => {
                const isCurrent = simulationPercent === p.value;
                return (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => onSimulationChange(p.value)}
                    className={cn(
                      "flex flex-col items-center justify-center p-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer",
                      p.color,
                      isCurrent && "ring-2 ring-foreground scale-105 font-bold shadow-xs bg-muted/60"
                    )}
                  >
                    <span>{p.label}</span>
                    <span className="text-[9px] font-normal opacity-80">{p.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Free Range Slider */}
          <div className="space-y-2 pt-1 border-t border-border/60">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-muted-foreground">Ajuste Livre:</span>
              <span
                className={cn(
                  "font-mono font-bold px-2 py-0.5 rounded text-xs",
                  simulationPercent > 0
                    ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                    : simulationPercent < 0
                    ? "bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300"
                    : "bg-muted text-muted-foreground"
                )}
              >
                {simulationPercent > 0 ? `+${simulationPercent}%` : `${simulationPercent}%`}
              </span>
            </div>

            <Slider
              value={[simulationPercent]}
              min={-50}
              max={100}
              step={5}
              onValueChange={(vals) => onSimulationChange(vals[0] ?? 0)}
              className="py-1 cursor-pointer"
            />
            <div className="flex justify-between text-[9px] text-muted-foreground">
              <span>-50%</span>
              <span>0% (Base)</span>
              <span>+50%</span>
              <span>+100%</span>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
