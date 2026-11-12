"use client";

import React, { useState } from "react";
import {
  SlidersHorizontal,
  RotateCcw,
} from "lucide-react";
import { BareButton, Button } from "@/components/ui/button";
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
  { label: "-30%", desc: "Crise", value: -30, color: "text-rose-600 dark:text-rose-400 border-rose-500/20 hover:bg-rose-500/10" },
  { label: "-20%", desc: "Pessimista", value: -20, color: "text-orange-600 dark:text-orange-400 border-orange-500/20 hover:bg-orange-500/10" },
  { label: "-10%", desc: "Conservador", value: -10, color: "text-amber-600 dark:text-amber-400 border-amber-500/20 hover:bg-amber-500/10" },
  { label: "0%", desc: "Plano Base", value: 0, color: "text-zinc-700 dark:text-zinc-300 border-zinc-200/80 dark:border-zinc-800/80 hover:bg-zinc-100 dark:hover:bg-zinc-800/60" },
  { label: "+10%", desc: "Crescimento", value: 10, color: "text-emerald-600 dark:text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/10" },
  { label: "+20%", desc: "Otimista", value: 20, color: "text-teal-600 dark:text-teal-400 border-teal-500/20 hover:bg-teal-500/10" },
  { label: "+30%", desc: "Agressivo", value: 30, color: "text-indigo-600 dark:text-indigo-400 border-indigo-500/20 hover:bg-indigo-500/10" },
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
            "h-8 px-2.5 text-xs font-medium gap-1.5 transition-all cursor-pointer",
            isActive && "bg-amber-500/10 hover:bg-amber-500/15 text-amber-800 border-amber-500/30 dark:text-amber-300"
          )}
          title="Simular cenários de metas (+/- X%)"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
          <span>Simular Metas</span>
          {isActive && (
            <Badge
              variant="amber"
              size="xs"
              className="ml-0.5 font-mono font-semibold"
            >
              {simulationPercent > 0 ? `+${simulationPercent}%` : `${simulationPercent}%`}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent align="start" className="w-80 p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] text-zinc-950 dark:text-zinc-50 shadow-lg font-sans">
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800/80 pb-2">
            <div className="flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-amber-500" />
              <span className="text-xs font-semibold text-zinc-950 dark:text-zinc-50">Simulador de Cenários (What-If)</span>
            </div>
            {isActive && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onResetSimulation}
                className="h-6 px-2 text-[11px] text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50 gap-1"
                title="Voltar ao plano original"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </Button>
            )}
          </div>

          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
            Simule variações na demanda futura para estressar coberturas e prever rupturas de estoque em tempo real.
          </div>

          {/* Quick Presets */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Cenários rápidos
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {PRESETS.map((p) => {
                const isCurrent = simulationPercent === p.value;
                return (
                  <BareButton
                    key={p.value}
                    type="button"
                    onClick={() => onSimulationChange(p.value)}
                    className={cn(
                      "flex flex-col items-center justify-center p-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer",
                      p.color,
                      isCurrent && "ring-1 ring-inset ring-zinc-400 dark:ring-zinc-600 font-semibold bg-zinc-100/80 dark:bg-zinc-800/70"
                    )}
                  >
                    <span className="font-mono tabular-nums">{p.label}</span>
                    <span className="text-[10px] font-normal opacity-80">{p.desc}</span>
                  </BareButton>
                );
              })}
            </div>
          </div>

          {/* Free Range Slider */}
          <div className="space-y-2 pt-2 border-t border-zinc-200/80 dark:border-zinc-800/80">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-zinc-500 dark:text-zinc-400">Ajuste livre</span>
              <Badge
                variant={simulationPercent > 0 ? "emerald" : simulationPercent < 0 ? "rose" : "zinc"}
                size="xs"
                className="font-mono tabular-nums font-semibold"
              >
                {simulationPercent > 0 ? `+${simulationPercent}%` : `${simulationPercent}%`}
              </Badge>
            </div>

            <Slider
              value={[simulationPercent]}
              min={-50}
              max={100}
              step={5}
              onValueChange={(vals) => onSimulationChange(vals[0] ?? 0)}
              className="py-1 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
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
