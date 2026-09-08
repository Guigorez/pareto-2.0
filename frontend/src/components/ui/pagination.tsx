"use client"

import * as React from "react"
import { ChevronLeft, ChevronRight, MoreHorizontal } from "lucide-react"
import { cn } from "@/lib/utils"
import { buttonVariants } from "@/components/ui/button"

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
    <button
      aria-current={isActive ? "page" : undefined}
      data-slot="pagination-link"
      data-active={isActive}
      className={cn(
        buttonVariants({
          variant: isActive ? "outline" : "ghost",
          size,
        }),
        "h-8 min-w-8 px-2 text-xs font-medium cursor-pointer transition-colors",
        isActive && "bg-muted text-foreground font-bold border-border shadow-2xs",
        !isActive && "text-muted-foreground hover:text-foreground hover:bg-muted/50",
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
      aria-label="Ir para a página anterior"
      size={showLabel ? "sm" : "icon"}
      className={cn("gap-1 text-xs", className)}
      {...props}
    >
      <ChevronLeft className="size-3.5" />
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
      aria-label="Ir para a próxima página"
      size={showLabel ? "sm" : "icon"}
      className={cn("gap-1 text-xs", className)}
      {...props}
    >
      {showLabel && <span>{label}</span>}
      <ChevronRight className="size-3.5" />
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
      className={cn("flex size-8 items-center justify-center text-muted-foreground", className)}
      {...props}
    >
      <MoreHorizontal className="size-3.5" />
      <span className="sr-only">Mais páginas</span>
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
  disabled?: boolean
  className?: string
  siblingCount?: number
}

export function DataTablePagination({
  currentPage,
  totalPages,
  onPageChange,
  totalItems,
  pageSize,
  pageSizeOptions,
  onPageSizeChange,
  itemLabel = "itens",
  disabled = false,
  className,
  siblingCount = 1,
}: DataTablePaginationProps) {
  const safePage = Math.max(1, Math.min(currentPage, Math.max(1, totalPages)))
  const safeTotalPages = Math.max(1, totalPages)

  const startIndex = pageSize ? (safePage - 1) * pageSize : 0
  const endIndex = pageSize && totalItems !== undefined ? Math.min(startIndex + pageSize, totalItems) : 0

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

  return (
    <div
      data-slot="data-table-pagination"
      className={cn(
        "flex w-full flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground",
        className
      )}
    >
      {/* Items Summary & Optional Page Size */}
      <div className="flex items-center gap-3">
        {totalItems !== undefined && pageSize !== undefined ? (
          <span className="tabular-nums font-mono">
            {totalItems > 0
              ? `${startIndex + 1} - ${endIndex} de ${totalItems} ${itemLabel}`
              : `0 de 0 ${itemLabel}`}
          </span>
        ) : totalItems !== undefined ? (
          <span className="tabular-nums font-mono">
            {totalItems} {itemLabel}
          </span>
        ) : null}

        {pageSizeOptions && onPageSizeChange && pageSize && (
          <div className="flex items-center gap-1.5 pl-2 border-l border-border">
            <span>Linhas:</span>
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              disabled={disabled}
              className="h-7 rounded-md border border-border bg-card px-2 text-xs font-medium text-foreground outline-none focus:ring-1 focus:ring-ring"
              aria-label="Quantidade de linhas por página"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Pagination Controls */}
      <div className="flex items-center gap-1">
        <PaginationPrevious
          disabled={disabled || safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          className="disabled:opacity-40 disabled:cursor-not-allowed"
        />

        <div className="flex items-center gap-1">
          {pages.map((item, idx) => {
            if (item === "ellipsis") {
              return <PaginationEllipsis key={`ellipsis-${idx}`} />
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
          })}
        </div>

        <PaginationNext
          disabled={disabled || safePage >= safeTotalPages}
          onClick={() => onPageChange(safePage + 1)}
          className="disabled:opacity-40 disabled:cursor-not-allowed"
        />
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
