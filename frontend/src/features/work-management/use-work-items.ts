"use client"

import { useQuery } from "@tanstack/react-query"
import { useSandbox } from "@/providers/SandboxProvider"
import { getSandboxWorkItems } from "@/data/sandbox-data"

import { fetchWorkBoards, fetchWorkItems } from "./api"
import type { WorkItem } from "./types"

const WORK_ITEMS_QUERY_KEY = ["work-items"] as const
const WORK_BOARDS_QUERY_KEY = ["work-boards"] as const

export function useWorkItems(enabled = true) {
  const { scenario } = useSandbox()

  return useQuery({
    queryKey: [...WORK_ITEMS_QUERY_KEY, scenario],
    enabled,
    queryFn: async () => {
      if (scenario === "skeleton") {
        return new Promise<WorkItem[]>(() => {})
      }
      if (scenario !== "off") {
        return getSandboxWorkItems(scenario)
      }
      return fetchWorkItems()
    },
    staleTime: scenario !== "off" ? Infinity : 30_000,
  })
}

export function useWorkBoards(enabled = true) {
  return useQuery({
    queryKey: WORK_BOARDS_QUERY_KEY,
    queryFn: fetchWorkBoards,
    enabled,
    staleTime: 60_000,
  })
}
