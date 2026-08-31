import { ActivityFeed } from "@/features/work-management/activity-feed"
import { TasksHeader } from "@/features/work-management/tasks-header"

export default function TaskHistoryPage() {
  return (
    <div className="space-y-4 animate-in fade-in duration-500 md:space-y-6 pb-[env(safe-area-inset-bottom)]">
      <TasksHeader
        activeTab="history"
        title="Histórico operacional"
        description="Entenda o custo das interrupções, os bloqueios e as mudanças que alteraram o fluxo de trabalho."
        statusLabel="AUDITORIA DO FLUXO"
      />
      <ActivityFeed />
    </div>
  )
}
