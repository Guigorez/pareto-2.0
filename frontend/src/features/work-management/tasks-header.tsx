"use client"

import React from "react"

interface TasksHeaderProps {
  title?: string
  description?: string
  statusLabel?: string
  actions?: React.ReactNode
  activeTab?: string
}

export function TasksHeader({
  title = "Gestão de Tarefas & Fluxo",
  description = "Controle de demandas, priorização contínua, compromissos diários e gestão visual de gargalos.",
  statusLabel = "FLUXO ATIVO",
  actions,
}: TasksHeaderProps) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-2xs">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-xl font-bold tracking-tight text-foreground">
              {title}
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-700 shadow-2xs dark:text-emerald-300">
              <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
              {statusLabel}
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {description}
          </p>
        </div>

        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  )
}
