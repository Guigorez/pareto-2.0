"use client"

import React from "react"
import { CalendarDays, Columns3, ListTodo } from "lucide-react"
import { PageHeader } from "@/components/layout/page/PageHeader"
import { UnderlineTabs, type UnderlineTabItem } from "@/components/ui/tabs"

interface TasksHeaderProps {
  title?: string
  description?: string
  statusLabel?: string
  actions?: React.ReactNode
  activeTab?: string
  className?: string
}

const WORK_TABS: UnderlineTabItem[] = [
  { id: "kanban", label: "Kanban & Lista", icon: Columns3, href: "/tarefas" },
  { id: "my-day", label: "Meu Dia", icon: ListTodo, href: "/tarefas/meu-dia" },
  { id: "calendar", label: "Calendário", icon: CalendarDays, href: "/tarefas/calendario" },
]

export function TasksHeader({
  title = "Gestão de Tarefas & Fluxo",
  actions,
  activeTab,
  className,
}: TasksHeaderProps) {
  return (
    <div className={className}>
      <PageHeader
        title={title}
        actions={actions}
        className={activeTab ? "mb-3 sm:mb-4" : undefined}
      />
      {activeTab && (
        <UnderlineTabs
          layoutId="tasks-subnav-tabs"
          tabs={WORK_TABS}
          activeTab={activeTab}
          className="mb-0"
        />
      )}
    </div>
  )
}
