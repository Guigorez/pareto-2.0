import { describe, expect, it } from "vitest"
import { findInventoryItemBySku } from "../sku-prefill"

const inventory = [
    { material_id: 11, sku: "SKU-ABC", product_name: "Caneca", cost_price: 12.5 },
    { material_id: 22, sku: "N/A", product_name: "Sem cadastro", cost_price: 0 },
]

describe("findInventoryItemBySku", () => {
    it("encontra o produto ignorando caixa e espaços do parâmetro", () => {
        expect(findInventoryItemBySku(inventory, " sku-abc ")).toMatchObject({ material_id: 11 })
    })

    it("aceita o identificador do material como compatibilidade", () => {
        expect(findInventoryItemBySku(inventory, "22")).toMatchObject({ product_name: "Sem cadastro" })
    })

    it("devolve null para parâmetro vazio ou inventário sem correspondência", () => {
        expect(findInventoryItemBySku(inventory, "")).toBeNull()
        expect(findInventoryItemBySku(inventory, null)).toBeNull()
        expect(findInventoryItemBySku(inventory, "SKU-INEXISTENTE")).toBeNull()
        expect(findInventoryItemBySku([], "SKU-ABC")).toBeNull()
    })
})
