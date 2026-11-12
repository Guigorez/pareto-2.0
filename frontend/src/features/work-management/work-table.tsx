"use client"
import { BareButton } from "@/components/ui/button"

import { BriefcaseBusiness, CalendarDays, CircleAlert, LockKeyhole, Users } from "lucide-react"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"

import type { TaskResponsibility, WorkItem, WorkItemStatus, WorkTag } from "./types"
import { boardStatus, formatDueDate, isOverdue, PRIORITY_BADGE_VARIANT, PRIORITY_META, responsibilityName, SCOPE_META, WORKFLOW_COLUMNS } from "./work-config"
import { WorkTags } from "./work-tags"

interface WorkTableProps {
  items: WorkItem[]
  tagDefinitions?: WorkTag[]
  responsibilityDefinitions?: TaskResponsibility[]
  onOpen: (item: WorkItem) => void
  onMove: (item: WorkItem, status: WorkItemStatus) => void
  canMove?: (item: WorkItem) => boolean
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase()
}

export function WorkTable({ items, tagDefinitions = [], responsibilityDefinitions = [], onOpen, onMove, canMove = () => true }: WorkTableProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 hover:bg-zinc-50/70 dark:bg-zinc-900/40 dark:hover:bg-zinc-900/40">
              <TableHead className="min-w-[320px] text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Trabalho / Projeto</TableHead>
              <TableHead className="w-[180px] text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Etapa</TableHead>
              <TableHead className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Prioridade</TableHead>
              <TableHead className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Visibilidade</TableHead>
              <TableHead className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Responsáveis</TableHead>
              <TableHead className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Etiquetas</TableHead>
              <TableHead className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Prazo</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => {
              const priority = PRIORITY_META[item.priority]
              const scope = SCOPE_META[item.visibility_scope]
              const overdue = isOverdue(item)
              const responsibility = responsibilityName(item, responsibilityDefinitions)
              return (
                <TableRow key={item.id} className="group border-b border-zinc-200/70 dark:border-zinc-800/70 hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors">
                  <TableCell className="py-3">
                    <BareButton type="button" onClick={() => onOpen(item)} className="block w-full text-left outline-none cursor-pointer">
                      <div className="flex items-center gap-2">
                        {item.status === "blocked" ? (
                          <CircleAlert className="size-3.5 shrink-0 text-rose-600" />
                        ) : null}
                        <span className="block text-xs font-semibold text-foreground group-hover:text-primary transition-colors">
                          {item.title}
                        </span>
                      </div>
                      <span className="mt-0.5 flex max-w-md items-center gap-2 truncate text-[11px] text-muted-foreground">
                        <span className="truncate">{item.project || (item.description ? item.description.replace(/<[^>]*>?/gm, "").trim() : "") || "Sem projeto vinculado"}</span>
                        {responsibility ? <span className="inline-flex shrink-0 items-center gap-1 text-primary/75" title={responsibility}><BriefcaseBusiness className="size-3" /><span className="max-w-36 truncate">{responsibility}</span></span> : null}
                      </span>
                    </BareButton>
                  </TableCell>
                  <TableCell className="py-3">
                    <Select value={boardStatus(item.status)} onValueChange={(value) => onMove(item, value as WorkItemStatus)} disabled={!canMove(item)}>
                      <SelectTrigger className="h-8 w-36 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] px-2.5 text-xs text-foreground outline-none transition-colors focus:border-ring focus:ring-1 focus:ring-ring/30">
                        <SelectValue>
                          <span className="truncate text-xs text-foreground">{WORKFLOW_COLUMNS.find((c) => c.id === boardStatus(item.status))?.label ?? item.status}</span>
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {WORKFLOW_COLUMNS.map((column) => (
                          <SelectItem key={column.id} value={column.id}>
                            <span className="text-xs">{column.label}</span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell className="py-3">
                    <Badge variant={PRIORITY_BADGE_VARIANT[item.priority]} size="sm" dot>{priority.label}</Badge>
                  </TableCell>
                  <TableCell className="py-3">
                    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                      {item.visibility_scope === "personal" ? <LockKeyhole className="size-3.5" /> : <Users className="size-3.5" />}
                      {scope.shortLabel}
                    </span>
                  </TableCell>
                  <TableCell className="py-3">
                    <div className="flex -space-x-1.5">
                      {item.assignees.length === 0 ? (
                        <span className="text-xs text-muted-foreground/60 italic">Sem responsável</span>
                      ) : (
                        item.assignees.slice(0, 3).map((assignee) => (
                          <Avatar key={assignee.id} className="size-6 border border-white dark:border-[#131316]">
                            <AvatarImage src={assignee.avatar} alt={assignee.name} />
                            <AvatarFallback className="text-[10px] font-semibold">{getInitials(assignee.name)}</AvatarFallback>
                          </Avatar>
                        ))
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="py-3">
                    <WorkTags tags={item.tags} definitions={tagDefinitions} max={2} />
                  </TableCell>
                  <TableCell className="py-3">
                    <span className={cn("inline-flex items-center gap-1.5 text-xs font-mono tabular-nums text-muted-foreground", overdue && "font-semibold text-rose-600 dark:text-rose-400")}>
                      <CalendarDays className="size-3.5" />
                      {overdue ? "Atrasada" : formatDueDate(item.due_date)}
                    </span>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
