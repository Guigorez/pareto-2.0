import { describe, it, expect } from "vitest"
import { resolveComparisonRange, resolveActiveRange } from "../periods"
import { distributeVolume } from "@/components/modules/sales/goals/goal-utils"

describe("resolveActiveRange - Range do mês atual limitado a hoje", () => {
    it("limita endDate a hoje quando dateFilter é 'mes', sem requisitar dias futuros", () => {
        // Simula dia 11 de Novembro de 2026
        const refDate = new Date(2026, 10, 11, 14, 0, 0)
        const range = resolveActiveRange("mes", undefined, refDate)

        expect(range.startDate.getFullYear()).toBe(2026)
        expect(range.startDate.getMonth()).toBe(10) // Novembro
        expect(range.startDate.getDate()).toBe(1)
        expect(range.startDate.getHours()).toBe(0)

        expect(range.endDate.getFullYear()).toBe(2026)
        expect(range.endDate.getMonth()).toBe(10) // Novembro
        expect(range.endDate.getDate()).toBe(11) // Limitado a HOJE, não dia 30
        expect(range.endDate.getHours()).toBe(23)
        expect(range.endDate.getMinutes()).toBe(59)
    })

    it("mantém endDate no fim do mês completo quando dateFilter é 'mes_passado'", () => {
        const refDate = new Date(2026, 10, 11, 14, 0, 0)
        const range = resolveActiveRange("mes_passado", undefined, refDate)

        expect(range.startDate.getMonth()).toBe(9) // Outubro
        expect(range.startDate.getDate()).toBe(1)

        expect(range.endDate.getMonth()).toBe(9) // Outubro tem 31 dias
        expect(range.endDate.getDate()).toBe(31)
    })
})

describe("resolveComparisonRange - Mês em andamento", () => {
    // 11 de Novembro de 2026
    const refDate = new Date(2026, 10, 11, 15, 30, 0)
    const startDate = new Date(2026, 10, 1, 0, 0, 0, 0)
    const endDate = new Date(2026, 10, 11, 23, 59, 59, 999)

    it("compara mês em andamento com dias equivalentes do mês anterior (01 a 11/10)", () => {
        const result = resolveComparisonRange(
            false,
            "previous_period",
            undefined,
            "mes",
            startDate,
            endDate,
            refDate
        )

        expect(result.prevStartDate).toEqual(new Date(2026, 9, 1, 0, 0, 0, 0))
        expect(result.prevEndDate.getDate()).toBe(11)
        expect(result.prevEndDate.getMonth()).toBe(9) // Outubro
        expect(result.prevEndDate.getFullYear()).toBe(2026)
        expect(result.comparisonLabel).toContain("vs. mês anterior")
        expect(result.comparisonLabel).toContain("01 Out 2026 - 11 Out 2026")
        expect(result.formattedCompareRange).toBe("01 Out 2026 - 11 Out 2026")
    })

    it("compara mês em andamento em modo comparativo explícito (previous_period)", () => {
        const result = resolveComparisonRange(
            true,
            "previous_period",
            undefined,
            "mes",
            startDate,
            endDate,
            refDate
        )

        expect(result.prevStartDate).toEqual(new Date(2026, 9, 1, 0, 0, 0, 0))
        expect(result.prevEndDate.getDate()).toBe(11)
        expect(result.prevEndDate.getMonth()).toBe(9)
        expect(result.formattedCompareRange).toBe("01 Out 2026 - 11 Out 2026")
    })
})

describe("Luneta - Distribuição de metas e contagem de períodos", () => {
    it("Abril/2026 tem 4 períodos de 7 dias (01-28/04) e preserva a soma exata da meta", () => {
        // Regra de maioria do backend: 29 e 30/04 pertencem a Maio (P310 tem 5 dias em maio e 2 em abril)
        const abrilPeriodsCount = 4
        const plannedItems = 105

        const distributed = distributeVolume(plannedItems, abrilPeriodsCount)
        expect(distributed).toHaveLength(4)
        expect(distributed).toEqual([26, 26, 26, 27])
        expect(distributed.reduce((acc, v) => acc + v, 0)).toBe(plannedItems)
    })

    it("Maio/2026 tem 5 períodos de 7 dias (iniciando em 29/04) e preserva a soma exata da meta", () => {
        const maioPeriodsCount = 5
        const plannedItems = 104

        const distributed = distributeVolume(plannedItems, maioPeriodsCount)
        expect(distributed).toHaveLength(5)
        expect(distributed).toEqual([20, 20, 20, 20, 24])
        expect(distributed.reduce((acc, v) => acc + v, 0)).toBe(plannedItems)
    })

    it("lida com total zero e contagem inválida de períodos", () => {
        expect(distributeVolume(0, 4)).toEqual([0, 0, 0, 0])
        expect(distributeVolume(20, 4)).toEqual([5, 5, 5, 5])
        expect(distributeVolume(10, 0)).toEqual([])
    })
})
