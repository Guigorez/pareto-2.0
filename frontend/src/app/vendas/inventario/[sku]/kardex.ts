import type { InventoryHistorySnapshot } from "@/hooks/use-product-profile"

/**
 * O histórico disponível é composto por snapshots de saldo (data + quantidade),
 * não por movimentos documentados. Qualquer variação derivada deles é uma
 * estimativa e precisa ser rotulada como tal na interface.
 */
export type KardexMovementType = "in" | "out" | "snapshot"

export interface KardexRow {
    id: string
    date: string
    type: KardexMovementType
    doc: string
    qty: number | null
    balance: number
    estimated: boolean
}

export const KARDEX_SNAPSHOT_DOC = "Saldo do snapshot"
export const KARDEX_ESTIMATED_DOC = "Variação estimada de saldo"

function formatSnapshotDate(snapshotDate: string): string {
    const date = new Date(`${snapshotDate}T12:00:00`)
    if (Number.isNaN(date.getTime())) return snapshotDate
    return date.toLocaleDateString("pt-BR")
}

/**
 * Constrói as linhas do Kardex a partir dos snapshots de saldo.
 *
 * - Nunca inventa um movimento quando não existe histórico.
 * - O primeiro snapshot vira uma linha de saldo, não uma entrada.
 * - As variações seguintes são marcadas como estimadas.
 * - O resultado mantém a ordem mais recente primeiro.
 */
export function buildKardexRows(
    history: InventoryHistorySnapshot[] | null | undefined,
): KardexRow[] {
    if (!history || history.length === 0) return []

    const sorted = history
        .filter((snapshot) => Number.isFinite(Number(snapshot.quantity)))
        .sort((a, b) => new Date(a.snapshot_date).getTime() - new Date(b.snapshot_date).getTime())

    const rows: KardexRow[] = []
    let previousQuantity: number | null = null

    sorted.forEach((snapshot, index) => {
        const balance = Number(snapshot.quantity)
        const date = formatSnapshotDate(snapshot.snapshot_date)

        if (index === 0) {
            rows.push({
                id: `snapshot-${snapshot.id}`,
                date,
                type: "snapshot",
                doc: KARDEX_SNAPSHOT_DOC,
                qty: null,
                balance,
                estimated: false,
            })
        } else {
            const difference = balance - (previousQuantity ?? balance)
            if (difference !== 0) {
                rows.push({
                    id: `${difference > 0 ? "in" : "out"}-${snapshot.id}`,
                    date,
                    type: difference > 0 ? "in" : "out",
                    doc: KARDEX_ESTIMATED_DOC,
                    qty: difference,
                    balance,
                    estimated: true,
                })
            }
        }

        previousQuantity = balance
    })

    return rows.reverse()
}
