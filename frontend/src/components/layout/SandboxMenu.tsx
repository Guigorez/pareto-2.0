'use client'
import { BareButton } from "@/components/ui/button"

import React, { useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, FlaskConical } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Badge } from '@/components/ui/badge'
import { useSandbox, SANDBOX_SCENARIOS } from '@/providers/SandboxProvider'
import { cn } from '@/lib/utils'

export function SandboxMenu() {
  const [isOpen, setIsOpen] = useState(false)
  const { isSandbox, scenario, setScenario, currentScenarioMeta } = useSandbox()

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <BareButton
          type="button"
          className={cn(
            "relative flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/60 transition-colors cursor-pointer",
            isOpen && "bg-zinc-100 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50",
            isSandbox && "text-zinc-950 dark:text-zinc-50"
          )}
          title={`Modo Teste: ${currentScenarioMeta.label}`}
          aria-label="Abrir Modo Teste e Simulações"
        >
          <FlaskConical
            className={cn(
              "h-4 w-4 stroke-[1.6] transition-colors duration-200",
              isSandbox ? "text-emerald-600 dark:text-emerald-400" : "text-current"
            )}
          />
          {isSandbox && (
            <span
              className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full ring-1 ring-white dark:ring-[#09090b]"
              style={{ backgroundColor: currentScenarioMeta.dotColor || '#10b981' }}
            />
          )}
        </BareButton>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[320px] p-4 bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xl space-y-3 z-50 text-foreground"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-2 border-b border-zinc-200/80 dark:border-zinc-800/80">
          <div className="flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h4 className="text-xs font-semibold text-foreground">Modo Teste e Simulações</h4>
          </div>
          {isSandbox && (
            <BareButton
              type="button"
              onClick={() => {
                setScenario('off')
                setIsOpen(false)
              }}
              className="text-[11px] text-muted-foreground hover:text-foreground transition-colors underline cursor-pointer"
            >
              Desativar
            </BareButton>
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
              <BareButton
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
                      <Badge variant={sc.badgeVariant ?? "secondary"} size="xs" className="shrink-0">
                        {sc.badge}
                      </Badge>
                    )}
                  </div>
                  <p className="text-[10px] text-muted-foreground leading-tight mt-0.5 line-clamp-2">
                    {sc.description}
                  </p>
                </div>
              </BareButton>
            )
          })}
        </div>

        <Link
          href="/sandbox/componentes"
          onClick={() => setIsOpen(false)}
          className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted/60"
        >
          <span>Laboratório de componentes</span>
          <ArrowUpRight className="size-3.5" aria-hidden="true" />
        </Link>
      </PopoverContent>
    </Popover>
  )
}
