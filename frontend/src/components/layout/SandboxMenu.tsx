'use client'

import React, { useState } from 'react'
import { FlaskConical } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useSandbox, SANDBOX_SCENARIOS } from '@/providers/SandboxProvider'
import { cn } from '@/lib/utils'

export function SandboxMenu() {
  const [isOpen, setIsOpen] = useState(false)
  const { isSandbox, scenario, setScenario, currentScenarioMeta } = useSandbox()

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <button
          className={cn(
            "relative flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer",
            isOpen && "bg-muted text-foreground",
            isSandbox && "text-foreground"
          )}
          title={`Modo Teste: ${currentScenarioMeta.label}`}
          aria-label="Abrir Modo Teste e Simulações"
        >
          <FlaskConical
            className={cn(
              "h-4 w-4 transition-colors duration-200",
              isSandbox ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"
            )}
          />
          {isSandbox && (
            <span
              className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full ring-2 ring-background animate-pulse"
              style={{ backgroundColor: currentScenarioMeta.dotColor || '#10b981' }}
            />
          )}
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[320px] p-4 bg-card border border-border rounded-xl shadow-2xl space-y-3 z-50 text-foreground"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-2 border-b border-border">
          <div className="flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h4 className="text-xs font-bold text-foreground">Modo Teste & Simulações</h4>
          </div>
          {isSandbox && (
            <button
              type="button"
              onClick={() => {
                setScenario('off')
                setIsOpen(false)
              }}
              className="text-[11px] text-muted-foreground hover:text-foreground transition-colors underline cursor-pointer"
            >
              Desativar
            </button>
          )}
        </div>

        <p className="text-[11px] text-muted-foreground leading-relaxed">
          Escolha um cenário para simular o comportamento visual e dados no dashboard:
        </p>

        {/* Scenario Options List */}
        <div className="space-y-1.5 pt-1">
          {SANDBOX_SCENARIOS.map((sc) => {
            const isSelected = scenario === sc.id
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => {
                  setScenario(sc.id)
                  if (sc.id === 'off') setIsOpen(false)
                }}
                className={cn(
                  "w-full text-left p-2.5 rounded-lg border transition-all flex items-start gap-3 cursor-pointer",
                  isSelected
                    ? "bg-accent/70 border-primary/40 shadow-2xs text-foreground"
                    : "bg-transparent border-transparent hover:bg-muted/60 text-muted-foreground hover:text-foreground"
                )}
              >
                <div className="pt-0.5 shrink-0">
                  <div
                    className={cn(
                      "w-3.5 h-3.5 rounded-full border flex items-center justify-center transition-all",
                      isSelected
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-muted-foreground/50 bg-transparent"
                    )}
                  >
                    {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                  </div>
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className={cn("text-xs font-semibold truncate", isSelected && "text-foreground")}>
                      {sc.label}
                    </span>
                    {sc.badge && (
                      <span className={cn("text-[9px] font-bold px-1.5 py-0.2 rounded shrink-0 border border-border/40", sc.badgeColor)}>
                        {sc.badge}
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-muted-foreground leading-tight mt-0.5 line-clamp-2">
                    {sc.description}
                  </p>
                </div>
              </button>
            )
          })}
        </div>
      </PopoverContent>
    </Popover>
  )
}
