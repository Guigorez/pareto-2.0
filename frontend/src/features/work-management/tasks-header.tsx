"use client"

import React from "react"
import { PageHeader } from "@/components/layout/page/PageHeader"
import { MascotWidget } from "@/components/mascot"

interface TasksHeaderProps {
  title?: string
  description?: string
  statusLabel?: string
  actions?: React.ReactNode
  activeTab?: string
  showMascot?: boolean
}

export function TasksHeader({
  title = "Gestão de Tarefas & Fluxo",
  actions,
  showMascot = true,
}: TasksHeaderProps) {
  const combinedActions = showMascot ? (
    <div className="flex items-center gap-2 flex-wrap">
      <MascotWidget />
      {actions}
    </div>
  ) : (
    actions
  )

  return (
    <PageHeader
      title={title}
      actions={combinedActions}
      className="mb-0 sm:mb-0"
    />
  )
}

