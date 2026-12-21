import { expect, it } from "vitest"

import {
  AURORA_COMMERCIAL_MONTH_NAMES,
  AURORA_COMMERCIAL_MONTH_SHORT,
  buildCommercialRange,
  commercialDateKey,
  commercialMonthFromKey,
  commercialMonthLabel,
  isFutureCommercialMonth,
  previousCommercialMonth,
} from "../aurora-commercial-range"

it("uses the local day across the year boundary", () => {
  const day = commercialDateKey(new Date("2026-01-02T01:00:00Z"), "America/Sao_Paulo")
  expect(day).toBe("2026-01-01")
  expect(commercialMonthFromKey(day)).toEqual({ year: 2026, month: 1 })
})

it("derives month and year from the user's timezone", () => {
  expect(
    commercialMonthFromKey(
      commercialDateKey(new Date("2027-01-01T02:30:00Z"), "America/Sao_Paulo"),
    ),
  ).toEqual({ year: 2026, month: 12 })
})

it("builds a complete past month and its previous calendar month", () => {
  expect(
    buildCommercialRange({ year: 2024, month: 2 }, "2026-12-20"),
  ).toEqual({
    start: "2024-02-01",
    end: "2024-02-29",
    previousStart: "2024-01-01",
    previousEnd: "2024-01-31",
  })
})

it("stops the current month at today and compares the same day span", () => {
  expect(
    buildCommercialRange({ year: 2026, month: 12 }, "2026-12-20"),
  ).toEqual({
    start: "2026-12-01",
    end: "2026-12-20",
    previousStart: "2026-11-01",
    previousEnd: "2026-11-20",
  })
})

it("clamps the previous month span to its last day", () => {
  expect(
    buildCommercialRange({ year: 2026, month: 3 }, "2026-03-31"),
  ).toEqual({
    start: "2026-03-01",
    end: "2026-03-31",
    previousStart: "2026-02-01",
    previousEnd: "2026-02-28",
  })
})

it("crosses the year boundary for January", () => {
  expect(
    buildCommercialRange({ year: 2026, month: 1 }, "2026-12-20"),
  ).toEqual({
    start: "2026-01-01",
    end: "2026-01-31",
    previousStart: "2025-12-01",
    previousEnd: "2025-12-31",
  })
})

it("never produces a future range", () => {
  expect(
    buildCommercialRange({ year: 2027, month: 1 }, "2026-12-20"),
  ).toEqual({
    start: "2026-12-01",
    end: "2026-12-20",
    previousStart: "2026-11-01",
    previousEnd: "2026-11-20",
  })
})

it("flags only months after the current month as future", () => {
  const current = { year: 2026, month: 12 }
  expect(isFutureCommercialMonth({ year: 2026, month: 12 }, current)).toBe(false)
  expect(isFutureCommercialMonth({ year: 2026, month: 11 }, current)).toBe(false)
  expect(isFutureCommercialMonth({ year: 2027, month: 1 }, current)).toBe(true)
  expect(isFutureCommercialMonth({ year: 2026, month: 1 }, { year: 2026, month: 6 })).toBe(false)
  expect(isFutureCommercialMonth({ year: 2026, month: 7 }, { year: 2026, month: 6 })).toBe(true)
})

it("labels months and walks monthly comparisons back across years", () => {
  expect(AURORA_COMMERCIAL_MONTH_NAMES).toHaveLength(12)
  expect(AURORA_COMMERCIAL_MONTH_SHORT).toHaveLength(12)
  expect(commercialMonthLabel(2026, 12)).toBe("Dezembro 2026")
  expect(previousCommercialMonth({ year: 2026, month: 1 })).toEqual({
    year: 2025,
    month: 12,
  })
  expect(previousCommercialMonth({ year: 2026, month: 12 })).toEqual({
    year: 2026,
    month: 11,
  })
})
