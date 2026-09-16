"use client"

import React from "react"
import { PageHeader } from "@/components/layout/page/PageHeader"

interface TasksHeaderProps {
  title?: string
  description?: string
  statusLabel?: string
  actions?: React.ReactNode
  activeTab?: string
  className?: string
}

export function TasksHeader({
  title = "Gestão de Tarefas & Fluxo",
  actions,
  className,
}: TasksHeaderProps) {
  return (
    <PageHeader
      title={title}
      actions={actions}
      className={className}
    />
  )
}

