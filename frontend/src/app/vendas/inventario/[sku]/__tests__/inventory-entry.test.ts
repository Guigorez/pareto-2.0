import { describe, expect, it } from "vitest"
import {
    computeWeightedCost,
    parseDecimalInput,
    validateInventoryEntry,
} from "../inventory-entry"

describe("validateInventoryEntry", () => {
    it("rejeita quantidade ausente e aceita custo em branco como opcional", () => {
        const result = validateInventoryEntry({ quantity: "", unitCost: "" })

        expect(result.valid).toBe(false)
        expect(result.quantity).toBeNull()
        expect(result.unitCost).toBe(0)
        expect(result.errors).toHaveLength(1)
        expect(result.errors[0]).toMatch(/quantidade/i)
    })

    it("rejeita quantidade zero ou negativa e custo negativo", () => {
        expect(validateInventoryEntry({ quantity: "0", unitCost: "10" }).valid).toBe(false)
        expect(validateInventoryEntry({ quantity: "-2", unitCost: "10" }).valid).toBe(false)
        expect(validateInventoryEntry({ quantity: "2", unitCost: "-0.01" }).valid).toBe(false)
        expect(validateInventoryEntry({ quantity: "2", unitCost: "-0.01" }).errors).toHaveLength(1)
    })

    it("aceita entrada com custo em branco como opcional", () => {
        const blank = validateInventoryEntry({ quantity: "200", unitCost: "" })
        expect(blank.valid).toBe(true)
        expect(blank.quantity).toBe(200)
        expect(blank.unitCost).toBe(0)
        expect(blank.errors).toEqual([])

        expect(validateInventoryEntry({ quantity: "10", unitCost: "   " }).valid).toBe(true)
        expect(validateInventoryEntry({ quantity: "10", unitCost: null }).valid).toBe(true)
        expect(validateInventoryEntry({ quantity: "10", unitCost: undefined }).valid).toBe(true)
    })

    it("rejeita apenas custo digitado inválido ou negativo", () => {
        const nonNumeric = validateInventoryEntry({ quantity: "10", unitCost: "abc" })
        expect(nonNumeric.valid).toBe(false)
        expect(nonNumeric.unitCost).toBeNull()
        expect(nonNumeric.errors).toHaveLength(1)
        expect(nonNumeric.errors[0]).toMatch(/custo/i)

        expect(validateInventoryEntry({ quantity: "10", unitCost: " -5 " }).valid).toBe(false)
    })

    it("aceita zero explícito quando declarado", () => {
        const result = validateInventoryEntry({ quantity: "10", unitCost: "0" })
        expect(result.valid).toBe(true)
        expect(result.unitCost).toBe(0)
    })

    it("aceita vírgula decimal", () => {
        const result = validateInventoryEntry({ quantity: "12", unitCost: "19,90" })

        expect(result.valid).toBe(true)
        expect(result.quantity).toBe(12)
        expect(result.unitCost).toBeCloseTo(19.9)
    })
})

describe("parseDecimalInput", () => {
    it("devolve null para entradas incompletas ou inválidas", () => {
        expect(parseDecimalInput("")).toBeNull()
        expect(parseDecimalInput("   ")).toBeNull()
        expect(parseDecimalInput("abc")).toBeNull()
        expect(parseDecimalInput(null)).toBeNull()
    })
})

describe("computeWeightedCost", () => {
    it("calcula o custo médio ponderado do lote", () => {
        expect(
            computeWeightedCost({
                currentQuantity: 10,
                currentCost: 10,
                incomingQuantity: 10,
                incomingCost: 20,
            }),
        ).toBe(15)
    })

    it("usa o custo do lote quando não havia saldo", () => {
        expect(
            computeWeightedCost({
                currentQuantity: 0,
                currentCost: 0,
                incomingQuantity: 5,
                incomingCost: 12.5,
            }),
        ).toBe(12.5)
    })

    it("não calcula com lote inválido", () => {
        expect(
            computeWeightedCost({
                currentQuantity: 10,
                currentCost: 10,
                incomingQuantity: 0,
                incomingCost: 20,
            }),
        ).toBeNull()
    })
})
