import type { ReactNode } from "react"

import { Badge, type BadgeProps } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

export type StatusBadgeStatus =
  | "healthy"
  | "completed"
  | "success"
  | "online"
  | "warning"
  | "scheduled"
  | "attention"
  | "failing"
  | "failed"
  | "critical"
  | "blocked"
  | "waiting"
  | "active"
  | "inactive"
  | "pending"
  | "approved"
  | "changes_requested"
  | "reopened"
  | "not_required"
  | "extended"
  | "paused"
  | "unknown"
  | "neutral"

const STATUS_VARIANT: Record<StatusBadgeStatus, NonNullable<BadgeProps["variant"]>> = {
  healthy: "success",
  completed: "success",
  success: "success",
  online: "success",
  warning: "warning",
  scheduled: "warning",
  attention: "warning",
  failing: "danger",
  failed: "danger",
  critical: "danger",
  blocked: "danger",
  waiting: "warning",
  active: "success",
  inactive: "secondary",
  pending: "warning",
  approved: "success",
  changes_requested: "warning",
  reopened: "info",
  not_required: "secondary",
  extended: "info",
  paused: "secondary",
  unknown: "secondary",
  neutral: "secondary",
}

export interface StatusBadgeProps extends Omit<BadgeProps, "variant" | "dot" | "children"> {
  status: StatusBadgeStatus
  children: ReactNode
}

/** Canonical compact badge for semantic states across the application. */
export function StatusBadge({ status, children, className, ...props }: StatusBadgeProps) {
  return (
    <Badge
      variant={STATUS_VARIANT[status]}
      dot
      className={cn(
        "transition-[background-color,border-color,color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] [&>span:first-child]:transition-colors [&>span:first-child]:duration-200 [&>span:first-child]:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:[&>span:first-child]:transition-none",
        className,
      )}
      {...props}
    >
      {children}
    </Badge>
  )
}
