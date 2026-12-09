import { describe, expect, it } from "vitest"
import { calculateAverageTicket } from "../sales-metrics"

describe("calculateAverageTicket", () => {
    it("uses order count instead of the number of items", () => {
        expect(calculateAverageTicket(240, 2)).toBe(120)
    })

    it("returns zero when order count or revenue is missing", () => {
        expect(calculateAverageTicket(240, 0)).toBe(0)
        expect(calculateAverageTicket(240, undefined)).toBe(0)
        expect(calculateAverageTicket(undefined, 2)).toBe(0)
        expect(calculateAverageTicket(Number.NaN, 2)).toBe(0)
    })
})
