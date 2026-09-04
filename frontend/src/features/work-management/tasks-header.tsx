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
  actions,
}: TasksHeaderProps) {
  return (
    <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
      <div>
        <h1 className="font-display text-xl font-bold tracking-tight text-foreground">
          {title}
        </h1>
      </div>

      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  )
}
