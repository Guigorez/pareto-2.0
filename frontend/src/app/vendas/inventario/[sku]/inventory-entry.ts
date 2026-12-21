export interface InventoryEntryInput {
    quantity: string | number | null | undefined
    unitCost: string | number | null | undefined
}

export interface InventoryEntryValidation {
    valid: boolean
    quantity: number | null
    unitCost: number | null
    errors: string[]
}

export function parseDecimalInput(value: string | number | null | undefined): number | null {
    if (value == null) return null
    if (typeof value === "number") return Number.isFinite(value) ? value : null

    const normalized = value.trim().replace(",", ".")
    if (normalized === "") return null

    const parsed = Number(normalized)
    return Number.isFinite(parsed) ? parsed : null
}

function isBlankInput(value: string | number | null | undefined): boolean {
    if (value == null) return true
    return typeof value === "string" && value.trim() === ""
}

/**
 * Uma entrada de estoque precisa de quantidade positiva. O custo unitário é
 * opcional: quando em branco, assume 0 para respeitar o contrato numérico do
 * servidor (`unit_cost >= 0`). Valores digitados inválidos (negativos ou não
 * numéricos) continuam bloqueando o envio.
 */
export function validateInventoryEntry(input: InventoryEntryInput): InventoryEntryValidation {
    const quantity = parseDecimalInput(input.quantity)
    const costBlank = isBlankInput(input.unitCost)
    const parsedUnitCost = parseDecimalInput(input.unitCost)
    const errors: string[] = []

    if (quantity == null || quantity <= 0) {
        errors.push("Informe a quantidade recebida (maior que zero).")
    }

    if (!costBlank && (parsedUnitCost == null || parsedUnitCost < 0)) {
        errors.push("Informe um custo unitário válido (zero ou maior).")
    }

    const resolvedUnitCost = costBlank ? 0 : parsedUnitCost

    return {
        valid: errors.length === 0,
        quantity: quantity != null && quantity > 0 ? quantity : null,
        unitCost: resolvedUnitCost != null && resolvedUnitCost >= 0 ? resolvedUnitCost : null,
        errors,
    }
}

export function computeWeightedCost(params: {
    currentQuantity: number
    currentCost: number
    incomingQuantity: number
    incomingCost: number
}): number | null {
    const { currentQuantity, currentCost, incomingQuantity, incomingCost } = params
    if (!Number.isFinite(currentQuantity) || currentQuantity < 0) return null
    if (!Number.isFinite(currentCost) || currentCost < 0) return null
    if (!Number.isFinite(incomingQuantity) || incomingQuantity <= 0) return null
    if (!Number.isFinite(incomingCost) || incomingCost < 0) return null

    const totalQuantity = currentQuantity + incomingQuantity
    if (totalQuantity <= 0) return null

    return ((currentQuantity * currentCost) + (incomingQuantity * incomingCost)) / totalQuantity
}
