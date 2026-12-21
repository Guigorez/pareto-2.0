import type { ImportOperation, PurchaseItem } from "@/api/purchase"

export type PurchaseOperation = ImportOperation & {
  date_embarque?: string | null
}

export type ImportFleetStatus = "transit" | "planned" | "past"

export interface ImportSkuSegment {
  key: string
  sku: string
  name: string
  quantity: number
  cbm: number
  sharePct: number
  color: string
  itemId?: number
  photoUrl?: string
}

export const IMPORT_SEGMENT_COLORS = [
  "#8b6ce8",
  "#f0a352",
  "#45b5a0",
  "#e57373",
  "#5b8def",
  "#c07ae0",
] as const

const PAST_STATUSES = new Set(["entregue", "completed", "finalizado"])
const TRANSIT_STATUSES = new Set([
  "transporte",
  "aduana",
  "embarcado",
  "in_transit",
  "em_transporte",
  "em_transito",
  "em_transito_maritimo",
])

const PT_MONTHS = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
]

const DAY_MS = 24 * 60 * 60 * 1000

function parseTime(value?: string | null): number | null {
  if (!value) return null
  const parsed = Date.parse(value)
  return Number.isNaN(parsed) ? null : parsed
}

function isPositiveFinite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0
}

export function getOperationStatusBucket(
  op: Pick<
    PurchaseOperation,
    "status" | "date_entregue" | "date_transporte" | "date_embarque"
  >,
  now: Date = new Date(),
): ImportFleetStatus {
  const nowMs = now.getTime()
  const status = (op.status ?? "").trim().toLowerCase()
  const entregue = parseTime(op.date_entregue)
  const embarque =
    parseTime(op.date_embarque) ??
    parseTime((op as { date_embarcado?: string | null }).date_embarcado)
  const transporte = parseTime(op.date_transporte)

  if (
    PAST_STATUSES.has(status) ||
    (entregue !== null && entregue < nowMs)
  ) {
    return "past"
  }

  if (TRANSIT_STATUSES.has(status)) {
    return "transit"
  }

  const departed =
    (embarque !== null && embarque <= nowMs) ||
    (transporte !== null && transporte <= nowMs)
  const arrivingInFuture = entregue !== null && entregue >= nowMs

  if (departed && arrivingInFuture) {
    return "transit"
  }

  return "planned"
}

export function getOperationStatusLabel(bucket: ImportFleetStatus): string {
  switch (bucket) {
    case "transit":
      return "Em trânsito"
    case "planned":
      return "Planejado"
    case "past":
      return "ETA passada"
  }
}

export function getOperationItemsFlat(op: PurchaseOperation): PurchaseItem[] {
  const result: PurchaseItem[] = []
  const seen = new Set<number>()

  const append = (items?: PurchaseItem[] | null) => {
    if (!Array.isArray(items)) return
    for (const item of items) {
      if (!item) continue
      if (typeof item.id === "number") {
        if (seen.has(item.id)) continue
        seen.add(item.id)
      }
      result.push(item)
    }
  }

  append(op.items)
  if (Array.isArray(op.containers)) {
    for (const container of op.containers) {
      append(container?.items)
    }
  }

  return result
}

export function computeOperationSegments(op: PurchaseOperation): {
  segments: ImportSkuSegment[]
  totalQty: number
  totalCbm: number
} {
  const items = getOperationItemsFlat(op)

  const base = items.map((item) => {
    const quantity = isPositiveFinite(item.quantity) ? item.quantity : 0
    const cartonCbm =
      isPositiveFinite(item.carton_cbm) && isPositiveFinite(item.carton_quantity)
        ? item.carton_cbm * item.carton_quantity
        : null
    const totalCbm = isPositiveFinite(item.total_cbm) ? item.total_cbm : null
    return { item, quantity, knownCbm: cartonCbm ?? totalCbm }
  })

  let knownCbmSum = 0
  let knownQtySum = 0
  let anyKnown = false
  for (const entry of base) {
    if (entry.knownCbm !== null) {
      anyKnown = true
      knownCbmSum += entry.knownCbm
      knownQtySum += entry.quantity
    }
  }

  const resolved = base.map((entry) => {
    let cbm: number
    if (entry.knownCbm !== null) {
      cbm = entry.knownCbm
    } else if (anyKnown && knownQtySum > 0) {
      cbm = entry.quantity * (knownCbmSum / knownQtySum)
    } else {
      cbm = entry.quantity
    }
    return { ...entry, cbm }
  })

  const totalQty = resolved.reduce((sum, entry) => sum + entry.quantity, 0)
  const totalCbm = resolved.reduce((sum, entry) => sum + entry.cbm, 0)

  const useCbm = totalCbm > 0
  const denominator = useCbm ? totalCbm : totalQty

  const rawShares = resolved.map((entry) => {
    if (denominator <= 0) return 0
    const weight = useCbm ? entry.cbm : entry.quantity
    return (weight / denominator) * 100
  })

  const roundedShares = rawShares.map((share) =>
    Number(share.toFixed(2)),
  )

  if (denominator > 0 && roundedShares.length > 0) {
    const sum = roundedShares.reduce((acc, value) => acc + value, 0)
    const diff = Number((100 - sum).toFixed(2))
    if (diff !== 0) {
      const lastIndex = roundedShares.length - 1
      roundedShares[lastIndex] = Number(
        (roundedShares[lastIndex] + diff).toFixed(2),
      )
    }
  }

  const segments: ImportSkuSegment[] = resolved.map((entry, index) => {
    const item = entry.item
    const sku =
      item.product_sku?.trim() ||
      item.product_code?.trim() ||
      `SKU-${item.id}`
    const photoUrl =
      typeof item.photo_url === "string" && item.photo_url.trim()
        ? item.photo_url.trim()
        : undefined
    return {
      key: `item-${item.id}`,
      sku,
      name: item.product_name,
      quantity: entry.quantity,
      cbm: entry.cbm,
      sharePct: roundedShares[index] ?? 0,
      color: IMPORT_SEGMENT_COLORS[index % IMPORT_SEGMENT_COLORS.length],
      itemId: item.id,
      photoUrl,
    }
  })

  return { segments, totalQty, totalCbm }
}

export function computeTransitDays(
  etd?: string | null,
  eta?: string | null,
): number | null {
  const start = parseTime(etd)
  const end = parseTime(eta)
  if (start === null || end === null) return null
  const days = Math.round((end - start) / DAY_MS)
  return Math.max(0, days)
}

export function formatShortPtDate(iso?: string | null): string {
  if (!iso) return "—"

  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim())
  let day: number
  let monthIndex: number
  let year: number

  if (dateOnly) {
    year = Number(dateOnly[1])
    monthIndex = Number(dateOnly[2]) - 1
    day = Number(dateOnly[3])
  } else {
    const parsed = new Date(iso)
    if (Number.isNaN(parsed.getTime())) return "—"
    day = parsed.getDate()
    monthIndex = parsed.getMonth()
    year = parsed.getFullYear()
  }

  if (
    !Number.isFinite(day) ||
    !Number.isFinite(monthIndex) ||
    !Number.isFinite(year) ||
    monthIndex < 0 ||
    monthIndex > 11 ||
    day < 1 ||
    day > 31
  ) {
    return "—"
  }

  return `${day} ${PT_MONTHS[monthIndex]} ${year}`
}

const BRL_FORMATTER = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const USD_FORMATTER = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const DECIMAL_FORMATTER = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

function formatWithIntl(formatter: Intl.NumberFormat, value: number): string {
  const safeValue = Number.isFinite(value) ? value : 0
  return formatter.format(safeValue).replace(/\u00A0/g, " ")
}

export function formatBrl(value: number): string {
  return formatWithIntl(BRL_FORMATTER, value)
}

export function formatUsd(value: number): string {
  return formatWithIntl(USD_FORMATTER, value)
}

export function formatCbm(value: number): string {
  const formatted = formatWithIntl(DECIMAL_FORMATTER, value)
  return `${formatted} m³`
}
