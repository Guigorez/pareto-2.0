"use client"

import { useMemo } from "react"

import { TagBadge } from "@/components/ui/tag-badge"
import { cn } from "@/lib/utils"
import type { WorkTag } from "./types"

interface WorkTagsProps {
  tags: string[]
  max?: number
  className?: string
  definitions?: WorkTag[]
}

/** Compact, shared rendering for labels across board, list, and table views. */
export function WorkTags({ tags, max = 3, className, definitions = [] }: WorkTagsProps) {
  const definitionByKey = useMemo(
    () => new Map(definitions.map((definition) => [definition.title.toLocaleLowerCase("pt-BR"), definition])),
    [definitions],
  )
  if (tags.length === 0) return null

  const visibleTags = tags.slice(0, max)
  const hiddenCount = tags.length - visibleTags.length

  return (
    <div className={cn("flex min-w-0 flex-wrap items-center gap-1", className)}>
      {visibleTags.map((tag, index) => {
        const definition = definitionByKey.get(tag.toLocaleLowerCase("pt-BR"))
        return (
          <TagBadge
            key={`${tag}-${index}`}
            color={definition?.color}
            className="max-w-32 truncate"
            title={tag}
          >
            {tag}
          </TagBadge>
        )
      })}
      {hiddenCount > 0 ? (
        <span className="shrink-0 text-[10px] text-muted-foreground/70">+{hiddenCount}</span>
      ) : null}
    </div>
  )
}
