"use client"

import * as React from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { cn } from "@/lib/utils"
import { BareButton } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

function Pagination({ className, ...props }: React.ComponentProps<"nav">) {
  return (
    <nav
      role="navigation"
      aria-label="paginação"
      data-slot="pagination"
      className={cn("mx-auto flex w-full justify-center", className)}
      {...props}
    />
  )
}

function PaginationContent({
  className,
  ...props
}: React.ComponentProps<"ul">) {
  return (
    <ul
      data-slot="pagination-content"
      className={cn("flex flex-row items-center gap-1", className)}
      {...props}
    />
  )
}

function PaginationItem({ className, ...props }: React.ComponentProps<"li">) {
  return <li data-slot="pagination-item" className={cn("", className)} {...props} />
}

type PaginationLinkProps = {
  isActive?: boolean
  size?: "default" | "sm" | "icon"
} & React.ComponentProps<"button">

function PaginationLink({
  className,
  isActive,
  size = "icon",
  ...props
}: PaginationLinkProps) {
  return (
    <BareButton
      aria-current={isActive ? "page" : undefined}
      data-slot="pagination-link"
      data-active={isActive}
      className={cn(
        "size-8 sm:size-[26px] text-xs rounded-md flex items-center justify-center transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.94] motion-reduce:transition-none motion-reduce:active:scale-100 cursor-pointer disabled:opacity-30 disabled:pointer-events-none select-none",
        isActive
          ? "border border-border bg-white dark:bg-card text-foreground font-semibold shadow-xs"
          : "text-muted-foreground hover:text-foreground font-normal hover:bg-muted/40",
        className
      )}
      {...props}
    />
  )
}

function PaginationPrevious({
  className,
  label = "Anterior",
  showLabel = false,
  ...props
}: React.ComponentProps<typeof PaginationLink> & {
  label?: string
  showLabel?: boolean
}) {
  return (
    <PaginationLink
      aria-label="Página anterior"
      size={showLabel ? "sm" : "icon"}
      className={cn(
        "group size-8 sm:size-[26px] rounded-md border border-border bg-white dark:bg-card hover:bg-muted/40 disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center text-muted-foreground hover:text-foreground transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.94] motion-reduce:transition-none motion-reduce:active:scale-100 cursor-pointer shadow-xs",
        className
      )}
      {...props}
    >
      <ChevronLeft className="size-3 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:-translate-x-0.5 motion-reduce:transition-none motion-reduce:transform-none" />
      {showLabel && <span>{label}</span>}
    </PaginationLink>
  )
}

function PaginationNext({
  className,
  label = "Próximo",
  showLabel = false,
  ...props
}: React.ComponentProps<typeof PaginationLink> & {
  label?: string
  showLabel?: boolean
}) {
  return (
    <PaginationLink
      aria-label="Próxima página"
      size={showLabel ? "sm" : "icon"}
      className={cn(
        "group size-8 sm:size-[26px] rounded-md border border-border bg-white dark:bg-card hover:bg-muted/40 disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center text-muted-foreground hover:text-foreground transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.94] motion-reduce:transition-none motion-reduce:active:scale-100 cursor-pointer shadow-xs",
        className
      )}
      {...props}
    >
      {showLabel && <span>{label}</span>}
      <ChevronRight className="size-3 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:transform-none" />
    </PaginationLink>
  )
}

function PaginationEllipsis({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      aria-hidden
      data-slot="pagination-ellipsis"
      className={cn("px-1 text-xs text-muted-foreground select-none flex items-center justify-center", className)}
      {...props}
    >
      ...
    </span>
  )
}

/* ─────────────────────────────────────────────────────────
   HIGH-LEVEL DATA TABLE PAGINATION COMPONENT
   ───────────────────────────────────────────────────────── */

export interface DataTablePaginationProps {
  currentPage: number
  totalPages: number
  onPageChange: (page: number) => void
  totalItems?: number
  pageSize?: number
  pageSizeOptions?: number[]
  onPageSizeChange?: (size: number) => void
  itemLabel?: string
  rowsPerPageLabel?: string
  disabled?: boolean
  className?: string
  siblingCount?: number
  formatSummary?: "of" | "de"
}

export function DataTablePagination({
  currentPage,
  totalPages,
  onPageChange,
  totalItems,
  pageSize,
  pageSizeOptions,
  onPageSizeChange,
  itemLabel,
  rowsPerPageLabel = "Linhas por página",
  disabled = false,
  className,
  siblingCount = 1,
  formatSummary = "de",
}: DataTablePaginationProps) {
  const safePage = Math.max(1, Math.min(currentPage, Math.max(1, totalPages)))
  const safeTotalPages = Math.max(1, totalPages)

  const startIndex = pageSize ? (safePage - 1) * pageSize : 0
  const endIndex = pageSize && totalItems !== undefined ? Math.min(startIndex + pageSize, totalItems) : 0

  const summaryText = React.useMemo(() => {
    if (totalItems === undefined) return null
    if (totalItems === 0) return formatSummary === "of" ? "0 of 0" : `0 de 0 ${itemLabel || "itens"}`
    if (pageSize !== undefined) {
      if (formatSummary === "of") {
        return `${startIndex + 1} - ${endIndex} of ${totalItems}`
      }
      return `${startIndex + 1} - ${endIndex} de ${totalItems} ${itemLabel || "itens"}`
    }
    return `${totalItems} ${itemLabel || "itens"}`
  }, [totalItems, pageSize, startIndex, endIndex, formatSummary, itemLabel])

  // Generates page list with ellipsis
  const pages = React.useMemo(() => {
    const list: (number | "ellipsis")[] = []

    if (safeTotalPages <= 7) {
      for (let i = 1; i <= safeTotalPages; i++) list.push(i)
      return list
    }

    const leftSibling = Math.max(safePage - siblingCount, 1)
    const rightSibling = Math.min(safePage + siblingCount, safeTotalPages)

    const showLeftDots = leftSibling > 2
    const showRightDots = rightSibling < safeTotalPages - 1

    if (!showLeftDots && showRightDots) {
      const leftRange = Array.from({ length: 3 + 2 * siblingCount }, (_, i) => i + 1)
      list.push(...leftRange, "ellipsis", safeTotalPages)
    } else if (showLeftDots && !showRightDots) {
      const rightRange = Array.from(
        { length: 3 + 2 * siblingCount },
        (_, i) => safeTotalPages - (3 + 2 * siblingCount) + i + 1
      )
      list.push(1, "ellipsis", ...rightRange)
    } else {
      list.push(1, "ellipsis")
      for (let i = leftSibling; i <= rightSibling; i++) list.push(i)
      list.push("ellipsis", safeTotalPages)
    }

    return list
  }, [safePage, safeTotalPages, siblingCount])

  const sanitizedPageSizeOptions = React.useMemo(() => {
    const options = pageSizeOptions || [10, 20, 50]
    return options.filter((opt) => opt <= 50)
  }, [pageSizeOptions])

  return (
    <div
      data-slot="data-table-pagination"
      className={cn(
        "flex w-full flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 text-xs text-muted-foreground",
        className
      )}
    >
      {/* Left: Page Size Selector (plus mobile summary) */}
      <div className="flex w-full sm:w-auto items-center justify-between gap-2">
        {sanitizedPageSizeOptions.length > 0 && onPageSizeChange && pageSize ? (
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground whitespace-nowrap font-medium">
              {rowsPerPageLabel}
            </span>
            <Select
              value={String(pageSize)}
              onValueChange={(val) => onPageSizeChange(Number(val))}
              disabled={disabled}
            >
              <SelectTrigger
                size="sm"
                className="h-8 sm:h-[26px] min-h-0 w-auto justify-start gap-1 px-2 py-0 text-xs font-medium rounded-md border-border bg-white dark:bg-card text-foreground hover:bg-muted/30 transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 shadow-xs [&_svg]:size-3"
                aria-label={rowsPerPageLabel}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="start" className="min-w-[58px] rounded-lg p-1 bg-white dark:bg-card border border-border shadow-lg">
                {sanitizedPageSizeOptions.map((opt) => (
                  <SelectItem
                    key={opt}
                    value={String(opt)}
                    className="text-xs min-h-7 py-1 px-2 cursor-pointer rounded-md"
                  >
                    {opt}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : <div />}

        {summaryText && (
          <span className="text-xs text-muted-foreground tabular-nums sm:hidden">
            {summaryText}
          </span>
        )}
      </div>

      {/* Right: Summary & Pagination Controls */}
      <div className="flex items-center justify-center sm:justify-end gap-3 sm:gap-4">
        {summaryText && (
          <span className="hidden sm:inline text-xs text-muted-foreground tabular-nums">
            {summaryText}
          </span>
        )}

        <div className="flex w-full sm:w-auto items-center justify-between sm:justify-center gap-1 sm:gap-1.5">
          <PaginationPrevious
            className="max-sm:w-auto max-sm:px-2 max-sm:gap-1 [&_span]:sm:hidden"
            showLabel
            disabled={disabled || safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
          />

          <span className="sm:hidden whitespace-nowrap">Pág. {safePage} de {safeTotalPages}</span>
          <span className="hidden sm:contents">{pages.map((item, idx) => {
            if (item === "ellipsis") {
              return (
                <span key={`ellipsis-${idx}`} className="px-1 text-xs text-muted-foreground select-none">
                  ...
                </span>
              )
            }
            return (
              <PaginationLink
                key={item}
                isActive={item === safePage}
                disabled={disabled}
                onClick={() => onPageChange(item)}
              >
                {item}
              </PaginationLink>
            )
          })}</span>

          <PaginationNext
            className="max-sm:w-auto max-sm:px-2 max-sm:gap-1 [&_span]:sm:hidden"
            showLabel
            label="Próxima"
            disabled={disabled || safePage >= safeTotalPages}
            onClick={() => onPageChange(safePage + 1)}
          />
        </div>
      </div>
    </div>
  )
}

export {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationPrevious,
  PaginationNext,
  PaginationEllipsis,
}
