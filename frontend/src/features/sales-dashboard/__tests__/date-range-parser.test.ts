import { describe, it, expect } from "vitest"
import { parseDateRangeQuery } from "../date-range-parser"

describe("parseDateRangeQuery", () => {
    // Reference date: 06 de Outubro de 2026 (local time)
    const refDate = new Date(2026, 9, 6, 12, 0, 0)

    it("parses explicit date range with full month names and years", () => {
        const result = parseDateRangeQuery("10 de abril 2025 até 10 de abril de 2026", refDate)
        expect(result).not.toBeNull()
        expect(result?.from).toEqual(new Date(2025, 3, 10, 0, 0, 0, 0))
        expect(result?.to).toEqual(new Date(2026, 3, 10, 23, 59, 59, 999))
        expect(result?.kind).toBe("range")
    })

    it("parses numeric dates in DD/MM/YYYY format with 'a'", () => {
        const result = parseDateRangeQuery("10/04/2025 a 10/04/2026", refDate)
        expect(result).not.toBeNull()
        expect(result?.from).toEqual(new Date(2025, 3, 10, 0, 0, 0, 0))
        expect(result?.to).toEqual(new Date(2026, 3, 10, 23, 59, 59, 999))
    })

    it("parses short 2-digit years with 'de ... até'", () => {
        const result = parseDateRangeQuery("de 10/04/25 até 10/04/26", refDate)
        expect(result).not.toBeNull()
        expect(result?.from).toEqual(new Date(2025, 3, 10, 0, 0, 0, 0))
        expect(result?.to).toEqual(new Date(2026, 3, 10, 23, 59, 59, 999))
    })

    it("parses 'entre ... e ...' syntax inheriting trailing year", () => {
        const result = parseDateRangeQuery("entre 1 de janeiro e 31 de março de 2026", refDate)
        expect(result).not.toBeNull()
        expect(result?.from).toEqual(new Date(2026, 0, 1, 0, 0, 0, 0))
        expect(result?.to).toEqual(new Date(2026, 2, 31, 23, 59, 59, 999))
    })

    it("parses range with month and year shared at the end (10 a 15 de abril de 2025)", () => {
        const result = parseDateRangeQuery("10 a 15 de abril de 2025", refDate)
        expect(result).not.toBeNull()
        expect(result?.from).toEqual(new Date(2025, 3, 10, 0, 0, 0, 0))
        expect(result?.to).toEqual(new Date(2025, 3, 15, 23, 59, 59, 999))
    })

    it("parses range with hyphen and short month names (10 abr 2025 - 10 abr 2026)", () => {
        const result = parseDateRangeQuery("10 abr 2025 - 10 abr 2026", refDate)
        expect(result).not.toBeNull()
        expect(result?.from).toEqual(new Date(2025, 3, 10, 0, 0, 0, 0))
        expect(result?.to).toEqual(new Date(2026, 3, 10, 23, 59, 59, 999))
    })

    it("parses 'desde' or 'a partir de' starting at date until reference date (today)", () => {
        const result1 = parseDateRangeQuery("desde 1 de setembro de 2026", refDate)
        expect(result1).not.toBeNull()
        expect(result1?.from).toEqual(new Date(2026, 8, 1, 0, 0, 0, 0))
        expect(result1?.to).toEqual(new Date(2026, 9, 6, 23, 59, 59, 999))

        const result2 = parseDateRangeQuery("a partir de 1 de setembro de 2026", refDate)
        expect(result2).not.toBeNull()
        expect(result2?.from).toEqual(new Date(2026, 8, 1, 0, 0, 0, 0))
        expect(result2?.to).toEqual(new Date(2026, 9, 6, 23, 59, 59, 999))
    })

    it("parses month-to-month range (março 2025 até agosto 2025)", () => {
        const result = parseDateRangeQuery("março 2025 até agosto 2025", refDate)
        expect(result).not.toBeNull()
        expect(result?.from).toEqual(new Date(2025, 2, 1, 0, 0, 0, 0))
        expect(result?.to).toEqual(new Date(2025, 7, 31, 23, 59, 59, 999))
    })

    it("parses year-to-year range (2025 até 2026)", () => {
        const result = parseDateRangeQuery("2025 até 2026", refDate)
        expect(result).not.toBeNull()
        expect(result?.from).toEqual(new Date(2025, 0, 1, 0, 0, 0, 0))
        expect(result?.to).toEqual(new Date(2026, 11, 31, 23, 59, 59, 999))
    })

    it("parses single explicit date (10 de abril de 2025)", () => {
        const result = parseDateRangeQuery("10 de abril de 2025", refDate)
        expect(result).not.toBeNull()
        expect(result?.from).toEqual(new Date(2025, 3, 10, 0, 0, 0, 0))
        expect(result?.to).toEqual(new Date(2025, 3, 10, 23, 59, 59, 999))
        expect(result?.kind).toBe("single")
    })

    it("parses single date without year using reference year (10 de abril)", () => {
        const result = parseDateRangeQuery("10 de abril", refDate)
        expect(result).not.toBeNull()
        expect(result?.from).toEqual(new Date(2026, 3, 10, 0, 0, 0, 0))
        expect(result?.to).toEqual(new Date(2026, 3, 10, 23, 59, 59, 999))
        expect(result?.kind).toBe("single")
    })

    it("swaps dates if start is after end and both have explicit years", () => {
        const result = parseDateRangeQuery("10 de abril de 2026 até 10 de abril de 2025", refDate)
        expect(result).not.toBeNull()
        expect(result?.from).toEqual(new Date(2025, 3, 10, 0, 0, 0, 0))
        expect(result?.to).toEqual(new Date(2026, 3, 10, 23, 59, 59, 999))
    })

    it("adjusts year for range crossing new year without explicit years (20 dez até 10 jan)", () => {
        const result = parseDateRangeQuery("20 dez até 10 jan", refDate)
        expect(result).not.toBeNull()
        // Reference year is 2026: December of previous year (2025) to January of reference year (2026)
        expect(result?.from).toEqual(new Date(2025, 11, 20, 0, 0, 0, 0))
        expect(result?.to).toEqual(new Date(2026, 0, 10, 23, 59, 59, 999))
    })

    it("returns null for invalid dates like 31/02/2025", () => {
        const result = parseDateRangeQuery("31/02/2025 até 10/03/2025", refDate)
        expect(result).toBeNull()
    })

    it("returns null for incomplete inputs ending with connector", () => {
        const result = parseDateRangeQuery("10 de abril 2025 até", refDate)
        expect(result).toBeNull()
    })

    it("returns null for bare relative keywords so searchPresets handles them as standard presets", () => {
        expect(parseDateRangeQuery("hoje", refDate)).toBeNull()
        expect(parseDateRangeQuery("ontem", refDate)).toBeNull()
        expect(parseDateRangeQuery("anteontem", refDate)).toBeNull()
    })

    it("handles relative keywords inside ranges", () => {
        const result = parseDateRangeQuery("de ontem até hoje", refDate)
        expect(result).not.toBeNull()
        expect(result?.from).toEqual(new Date(2026, 9, 5, 0, 0, 0, 0))
        expect(result?.to).toEqual(new Date(2026, 9, 6, 23, 59, 59, 999))
    })

    it("returns null for general queries that are not explicit dates", () => {
        expect(parseDateRangeQuery("vendas sp", refDate)).toBeNull()
        expect(parseDateRangeQuery("produto teste", refDate)).toBeNull()
        expect(parseDateRangeQuery("", refDate)).toBeNull()
    })

    // Regressões encontradas na revisão
    it("year-only start spans from January 1st even when the other end has month (2025 até agosto 2025)", () => {
        const result = parseDateRangeQuery("2025 até agosto 2025", refDate)
        expect(result?.from).toEqual(new Date(2025, 0, 1, 0, 0, 0, 0))
        expect(result?.to).toEqual(new Date(2025, 7, 31, 23, 59, 59, 999))
    })

    it("year-only start with a full date at the end (2025 até 15/03/2026)", () => {
        const result = parseDateRangeQuery("2025 até 15/03/2026", refDate)
        expect(result?.from).toEqual(new Date(2025, 0, 1, 0, 0, 0, 0))
        expect(result?.to).toEqual(new Date(2026, 2, 15, 23, 59, 59, 999))
    })

    it("year-only end spans to December 31st (1 de março de 2025 até 2026)", () => {
        const result = parseDateRangeQuery("1 de março de 2025 até 2026", refDate)
        expect(result?.from).toEqual(new Date(2025, 2, 1, 0, 0, 0, 0))
        expect(result?.to).toEqual(new Date(2026, 11, 31, 23, 59, 59, 999))
    })

    it("crosses the year when only the end has no year (20 de dezembro de 2025 até 10 jan)", () => {
        const result = parseDateRangeQuery("20 de dezembro de 2025 até 10 jan", refDate)
        expect(result?.from).toEqual(new Date(2025, 11, 20, 0, 0, 0, 0))
        expect(result?.to).toEqual(new Date(2026, 0, 10, 23, 59, 59, 999))
    })

    it("crosses the year when only the start has no year (20 dez até 10 jan de 2026)", () => {
        const result = parseDateRangeQuery("20 dez até 10 jan de 2026", refDate)
        expect(result?.from).toEqual(new Date(2025, 11, 20, 0, 0, 0, 0))
        expect(result?.to).toEqual(new Date(2026, 0, 10, 23, 59, 59, 999))
    })

    it("keeps today's real year when it is the end (1 de janeiro de 2024 até hoje)", () => {
        const result = parseDateRangeQuery("1 de janeiro de 2024 até hoje", refDate)
        expect(result?.from).toEqual(new Date(2024, 0, 1, 0, 0, 0, 0))
        expect(result?.to).toEqual(new Date(2026, 9, 6, 23, 59, 59, 999))
    })

    it("rejects 'desde' with a bare day number instead of guessing a month", () => {
        expect(parseDateRangeQuery("desde 10", refDate)).toBeNull()
    })

    it("accepts 'desde' with a year only (desde 2025)", () => {
        const result = parseDateRangeQuery("desde 2025", refDate)
        expect(result?.from).toEqual(new Date(2025, 0, 1, 0, 0, 0, 0))
        expect(result?.to).toEqual(new Date(2026, 9, 6, 23, 59, 59, 999))
    })

    it("does not hijack trailing-window searches (10 dias, ultimos 10 dias)", () => {
        expect(parseDateRangeQuery("10 dias", refDate)).toBeNull()
        expect(parseDateRangeQuery("ultimos 10 dias", refDate)).toBeNull()
    })
})
