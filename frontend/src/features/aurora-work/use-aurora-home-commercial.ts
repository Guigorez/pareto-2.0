"use client"

import { useMemo } from "react"
import { useQuery } from "@tanstack/react-query"

import { PERMISSIONS } from "@/config/permissions"
import { useUserContext } from "@/context/UserContext"
import { useRBAC } from "@/hooks/useRBAC"
import { useSandbox } from "@/providers/SandboxProvider"
import api from "@/services/api"
import type { DashboardResponse } from "@/types/dashboard"

import {
  buildCommercialRange,
  commercialDateKey,
  commercialMonthFromKey,
  type AuroraCommercialMonth,
} from "./aurora-commercial-range"

export * from "./aurora-commercial-range"

export function useAuroraHomeCommercial(now: Date, month: AuroraCommercialMonth) {
  const { currentUser, activeCompanySlug, isLoading } = useUserContext()
  const { hasPermission, isLoading: isAccessLoading } = useRBAC()
  const { scenario } = useSandbox()

  const timezone = currentUser?.timezone || "America/Sao_Paulo"
  const todayKey = commercialDateKey(now, timezone)
  const currentMonth = useMemo(() => commercialMonthFromKey(todayKey), [todayKey])
  const selectedYear = month.year
  const selectedMonth = month.month
  const range = useMemo(
    () =>
      buildCommercialRange(
        { year: selectedYear, month: selectedMonth },
        todayKey,
      ),
    [selectedYear, selectedMonth, todayKey],
  )

  const ready =
    !isLoading && !isAccessLoading && Boolean(currentUser && activeCompanySlug)
  const canView = hasPermission(PERMISSIONS.PAGE_SALES_DASHBOARD)
  const scope = [activeCompanySlug, currentUser?.db_id || currentUser?.id, scenario]

  const query = useQuery<DashboardResponse>({
    queryKey: [
      "aurora-home-commercial",
      ...scope,
      range.start,
      range.end,
      range.previousStart,
      range.previousEnd,
    ],
    enabled: ready && canView,
    queryFn: async ({ signal }) => {
      if (scenario === "skeleton") {
        return new Promise<DashboardResponse>(() => {})
      }
      if (scenario !== "off") {
        const { getSandboxDashboard } = await import("@/data/sandbox-data")
        return getSandboxDashboard(scenario)
      }
      const { data } = await api.get<DashboardResponse>("/sales/dashboard", {
        signal,
        params: {
          start_date: range.start,
          end_date: range.end,
          include_products: false,
          include_previous: true,
          previous_start: range.previousStart,
          previous_end: range.previousEnd,
        },
      })
      return data
    },
    staleTime: scenario === "off" ? 60_000 : Infinity,
  })

  return {
    data: query.data ?? null,
    range,
    month,
    currentMonth,
    timezone,
    canView,
    ready,
    isLoading: !ready || (canView && query.isPending),
    isError: query.isError,
    isFetching: query.isFetching,
    refetch: query.refetch,
  }
}
