import { describe, it, expect } from "vitest"
import { searchPresets } from "../preset-search"
import { BASE_DATE_PRESETS } from "../periods"

describe("searchPresets", () => {
    const refDate = new Date(2026, 9, 6, 12, 0, 0) // 06 Out 2026

    it("returns base presets when search query is empty", () => {
        const result = searchPresets("", BASE_DATE_PRESETS, refDate)
        expect(result).toEqual(BASE_DATE_PRESETS)
    })

    it("interprets smart natural language range query with highest priority", () => {
        const result = searchPresets("10 de abril 2025 até 10 de abril de 2026", BASE_DATE_PRESETS, refDate)
        expect(result).toHaveLength(1)
        const item = result[0]
        expect(item.parsed).toBe(true)
        expect(item.label).toBe("10 Abr 2025 - 10 Abr 2026")
        expect(item.key).toBe("range_2025-04-10_2026-04-10")
        expect(item.description).toContain("Intervalo interpretado")
        expect(item.description).toContain("366 dias")
        expect(item.from).toEqual(new Date(2025, 3, 10, 0, 0, 0, 0))
        expect(item.to).toEqual(new Date(2026, 3, 10, 23, 59, 59, 999))
    })

    it("interprets smart DD/MM/YYYY numeric format", () => {
        const result = searchPresets("10/04/2025 a 10/04/2026", BASE_DATE_PRESETS, refDate)
        expect(result).toHaveLength(1)
        const item = result[0]
        expect(item.parsed).toBe(true)
        expect(item.key).toBe("range_2025-04-10_2026-04-10")
    })

    it("does not regress on standard keyword presets", () => {
        // Hoje
        const hojeRes = searchPresets("hoje", BASE_DATE_PRESETS, refDate)
        expect(hojeRes.some((p) => p.key === "hoje")).toBe(true)

        // Ontem
        const ontemRes = searchPresets("ontem", BASE_DATE_PRESETS, refDate)
        expect(ontemRes.some((p) => p.key === "ontem")).toBe(true)

        // Últimos 7 dias
        const ult7Res = searchPresets("últimos 7 dias", BASE_DATE_PRESETS, refDate)
        expect(ult7Res.some((p) => p.key === "7dias")).toBe(true)

        // Mês passado
        const mesPassadoRes = searchPresets("mês passado", BASE_DATE_PRESETS, refDate)
        expect(mesPassadoRes.some((p) => p.key === "mes_passado")).toBe(true)

        // Abril 2025
        const abrilRes = searchPresets("abril 2025", BASE_DATE_PRESETS, refDate)
        expect(abrilRes.some((p) => p.key === "mes_abril_2025")).toBe(true)
    })
})
