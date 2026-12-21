import { describe, expect, it } from "vitest"
import type { InventoryHistorySnapshot } from "@/hooks/use-product-profile"
import {
    KARDEX_ESTIMATED_DOC,
    KARDEX_SNAPSHOT_DOC,
    buildKardexRows,
} from "../kardex"

function snapshot(
    id: number,
    snapshotDate: string,
    quantity: number,
): InventoryHistorySnapshot {
    return {
        id,
        company_id: 1,
        material_id: 10,
        snapshot_date: snapshotDate,
        quantity,
        reserved: 0,
        cost_price: 10,
        synced_at: `${snapshotDate}T12:00:00`,
    }
}

describe("buildKardexRows", () => {
    it("não inventa movimento quando não há histórico", () => {
        expect(buildKardexRows([])).toEqual([])
        expect(buildKardexRows(null)).toEqual([])
        expect(buildKardexRows(undefined)).toEqual([])
    })

    it("trata o primeiro snapshot como saldo, não como entrada", () => {
        const rows = buildKardexRows([snapshot(1, "2026-12-01", 40)])

        expect(rows).toHaveLength(1)
        expect(rows[0]).toMatchObject({
            type: "snapshot",
            doc: KARDEX_SNAPSHOT_DOC,
            qty: null,
            balance: 40,
            estimated: false,
        })
    })

    it("rotula variações como estimadas em vez de afirmar o motivo", () => {
        const rows = buildKardexRows([
            snapshot(1, "2026-12-01", 10),
            snapshot(2, "2026-12-02", 25),
            snapshot(3, "2026-12-03", 5),
        ])

        expect(rows.map((row) => row.type)).toEqual(["out", "in", "snapshot"])
        expect(rows.slice(0, 2).every((row) => row.estimated)).toBe(true)
        expect(rows.slice(0, 2).every((row) => row.doc === KARDEX_ESTIMATED_DOC)).toBe(true)
        expect(rows.map((row) => row.qty)).toEqual([-20, 15, null])
    })

    it("não cria linha para snapshot com saldo inalterado", () => {
        const rows = buildKardexRows([
            snapshot(1, "2026-12-01", 10),
            snapshot(2, "2026-12-02", 10),
        ])

        expect(rows).toHaveLength(1)
        expect(rows[0].type).toBe("snapshot")
    })
})
