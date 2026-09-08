"use client"

import React from "react"
import { PageHeader } from "@/components/layout/page/PageHeader"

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
    <PageHeader
      title={title}
      actions={actions}
      className="mb-0 sm:mb-0 [&_[data-slot=button]:not([data-size^=icon]):not([data-size=xs])]:min-h-0 [&_[data-slot=select-trigger]]:min-h-0"
    />
  )
}
