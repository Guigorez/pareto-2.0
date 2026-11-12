"use client"
import { BareButton } from "@/components/ui/button"

import { BriefcaseBusiness, CalendarDays, CheckCircle2, ChevronRight, CircleAlert } from "lucide-react"

import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"

import type { TaskResponsibility, WorkItem, WorkTag } from "./types"
import { boardStatus, formatDueDate, isOverdue, PRIORITY_BADGE_VARIANT, PRIORITY_META, responsibilityName, WORKFLOW_COLUMNS } from "./work-config"
import { WorkTags } from "./work-tags"

interface WorkListProps {
  items: WorkItem[]
  tagDefinitions?: WorkTag[]
  responsibilityDefinitions?: TaskResponsibility[]
  onOpen: (item: WorkItem) => void
}

export function WorkList({ items, tagDefinitions = [], responsibilityDefinitions = [], onOpen }: WorkListProps) {
  return (
    <div className="space-y-4">
      {WORKFLOW_COLUMNS.map((column) => {
        const columnItems = items.filter((item) => boardStatus(item.status) === column.id)
        if (columnItems.length === 0) return null

        return (
          <section key={column.id} className="overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
            <div className="flex items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] px-3 py-2.5 md:px-4">
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-semibold text-foreground">{column.label}</h2>
              </div>
              <Badge variant="secondary" size="xs" className="tabular-nums">
                {columnItems.length} {columnItems.length === 1 ? "item" : "itens"}
              </Badge>
            </div>
            <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
              {columnItems.map((item) => {
                const overdue = isOverdue(item)
                const completed = item.subtasks.filter((subtask) => subtask.completed).length
                const responsibility = responsibilityName(item, responsibilityDefinitions)
                return (
                  <BareButton
                    key={item.id}
                    type="button"
                    onClick={() => onOpen(item)}
                    className="group grid min-h-16 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-3 text-left transition-colors hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 cursor-pointer md:min-h-0 md:gap-4 md:px-4"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {item.status === "blocked" ? <CircleAlert className="size-3.5 shrink-0 text-rose-600" /> : null}
                        <span className="line-clamp-2 text-xs font-semibold leading-snug text-foreground group-hover:text-primary transition-colors">
                          {item.title}
                        </span>
                        <Badge variant={PRIORITY_BADGE_VARIANT[item.priority]} size="sm" className="shrink-0" dot>{PRIORITY_META[item.priority].label}</Badge>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                        <span>{item.project || "Sem projeto"}</span>
                        {responsibility ? <span className="inline-flex min-w-0 items-center gap-1 text-primary/75"><BriefcaseBusiness className="size-3 shrink-0" /><span className="max-w-52 truncate">{responsibility}</span></span> : null}
                        <span className={cn("inline-flex items-center gap-1 font-mono tabular-nums", overdue && "font-semibold text-rose-600 dark:text-rose-400")}>
                          <CalendarDays className="size-3" /> {overdue ? "Atrasada" : formatDueDate(item.due_date)}
                        </span>
                        {item.subtasks.length > 0 ? (
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <CheckCircle2 className="size-3 text-emerald-600" /> {completed}/{item.subtasks.length}
                          </span>
                        ) : null}
                      </div>
                      <WorkTags tags={item.tags} definitions={tagDefinitions} className="mt-2" />
                    </div>
                    <ChevronRight className="size-4 text-muted-foreground/40 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                  </BareButton>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}
