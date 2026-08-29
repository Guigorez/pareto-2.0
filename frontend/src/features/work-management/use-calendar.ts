"use client"

import { useQuery } from "@tanstack/react-query"

import { fetchUnifiedCalendar } from "./calendar-api"

export function useUnifiedCalendar(start: string, end: string, scope: string) {
  return useQuery({
    queryKey: ["unified-calendar", start, end, scope],
    queryFn: () => fetchUnifiedCalendar(start, end, scope),
    staleTime: 30_000,
  })
}
