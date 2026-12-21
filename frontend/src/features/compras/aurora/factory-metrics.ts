import type { SupplierFactory } from "@/api/factory"
import type { ImportOperation } from "@/api/purchase"

import {
  computeOperationSegments,
  getOperationItemsFlat,
} from "./import-metrics"

type PurchaseOperation = ImportOperation & {
  date_embarque?: string | null
  date_embarcado?: string | null
  manufacturer?: string | null
  factory?: string | null
  supplier?: string | null
  total_cost_brl?: number | null
  total_cost_usd?: number | null
  totalCostBrl?: number | null
  totalCostUsd?: number | null
}

export interface FactorySummary {
  factory: SupplierFactory
  operationCount: number
  units: number
  cbm: number
  skuCount: number
  costBrl: number
  costUsd: number
  sharePct: number
  port: string | null
  tone: number
}

export const FACTORY_BAR_COLORS = [
  "#9978e2",
  "#f1a75d",
  "#56b6ae",
  "#e88390",
] as const

const DIACRITICS = /[\u0300-\u036f]/g

export function normalizeFactoryName(value?: string | null): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(DIACRITICS, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
}

function positive(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : 0
}

function factoryAliases(factory: SupplierFactory): string[] {
  const values = [
    factory.name,
    factory.factory_name,
    factory.signatory_company,
    factory.shipper_name,
  ]
  const aliases = new Set<string>()
  for (const value of values) {
    const normalized = normalizeFactoryName(value)
    if (normalized) aliases.add(normalized)
  }
  return [...aliases]
}

function operationSuppliers(
  operation: PurchaseOperation,
  items: ReturnType<typeof getOperationItemsFlat>,
): string[] {
  const values: Array<string | null | undefined> = [
    operation.manufacturer,
    operation.factory,
    operation.supplier,
  ]
  for (const container of operation.containers ?? []) {
    values.push(container?.supplier)
  }
  for (const item of items) {
    values.push(item.supplier, item.exporter)
  }
  const suppliers = new Set<string>()
  for (const value of values) {
    const normalized = normalizeFactoryName(value)
    if (normalized) suppliers.add(normalized)
  }
  return [...suppliers]
}

function findFactoryIndex(
  suppliers: string[],
  factories: SupplierFactory[],
  aliases: string[][],
): number {
  for (const supplier of suppliers) {
    const exact = factories.findIndex((_, index) =>
      aliases[index]?.includes(supplier),
    )
    if (exact !== -1) return exact
  }

  for (const supplier of suppliers) {
    if (supplier.length < 4) continue
    const partial = factories.findIndex((_, index) =>
      (aliases[index] ?? []).some(
        (alias) =>
          alias.length >= 4 &&
          (supplier.includes(alias) || alias.includes(supplier)),
      ),
    )
    if (partial !== -1) return partial
  }

  return -1
}

function operationCostBrl(
  operation: PurchaseOperation,
  items: ReturnType<typeof getOperationItemsFlat>,
): number {
  const fromContainers = (operation.containers ?? []).reduce(
    (sum, container) =>
      sum +
      (positive(container?.final_total_cost) ||
        positive(container?.total_cif) ||
        positive(container?.total_import_cost)),
    0,
  )
  if (fromContainers > 0) return fromContainers

  const fromItems = items.reduce((sum, item) => {
    const value =
      positive(item.real_total_import_cost) || positive(item.final_total_cost)
    return sum + value
  }, 0)
  if (fromItems > 0) return fromItems

  return (
    positive(operation.total_cost_brl) ||
    positive(operation.totalCostBrl) ||
    positive(operation.approved_total_landed_cost)
  )
}

function operationCostUsd(
  operation: PurchaseOperation,
  items: ReturnType<typeof getOperationItemsFlat>,
  costBrl: number,
): number {
  const explicit =
    positive(operation.total_cost_usd) || positive(operation.totalCostUsd)
  if (explicit > 0) return explicit

  const fromContainers = (operation.containers ?? []).reduce(
    (sum, container) => sum + positive(container?.total_products_value),
    0,
  )
  if (fromContainers > 0) return fromContainers

  const fromItems = items.reduce((sum, item) => {
    const totalFob =
      positive(item.total_fob) || positive(item.unit_fob) * positive(item.quantity)
    return sum + totalFob
  }, 0)
  if (fromItems > 0) return fromItems

  if (positive(operation.approved_total_fob) > 0) {
    return positive(operation.approved_total_fob)
  }

  const exchangeRate = positive(operation.exchange_rate)
  if (exchangeRate > 0 && costBrl > 0) return costBrl / exchangeRate
  return 0
}

function operationTimestamp(operation: PurchaseOperation): number {
  const candidates = [
    operation.date_entregue,
    operation.date_aduana,
    operation.date_embarque,
    operation.date_embarcado,
    operation.date_transporte,
    operation.date_estufagem,
    operation.created_at,
  ]
  for (const candidate of candidates) {
    if (!candidate) continue
    const parsed = Date.parse(candidate)
    if (!Number.isNaN(parsed)) return parsed
  }
  return 0
}

interface FactoryAccumulator {
  operationCount: number
  units: number
  cbm: number
  skus: Set<string>
  costBrl: number
  costUsd: number
  latestTimestamp: number
  latestPort: string | null
}

function emptyAccumulator(): FactoryAccumulator {
  return {
    operationCount: 0,
    units: 0,
    cbm: 0,
    skus: new Set<string>(),
    costBrl: 0,
    costUsd: 0,
    latestTimestamp: -1,
    latestPort: null,
  }
}

export function buildFactorySummaries(
  factories: SupplierFactory[],
  operations: PurchaseOperation[],
): FactorySummary[] {
  if (factories.length === 0) return []

  const aliases = factories.map(factoryAliases)
  const accumulators = factories.map(emptyAccumulator)

  for (const operation of operations) {
    const items = getOperationItemsFlat(operation)
    const suppliers = operationSuppliers(operation, items)
    if (suppliers.length === 0) continue

    const factoryIndex = findFactoryIndex(suppliers, factories, aliases)
    if (factoryIndex === -1) continue

    const accumulator = accumulators[factoryIndex]
    const segments = computeOperationSegments(operation)
    const units =
      segments.totalQty > 0
        ? segments.totalQty
        : items.reduce((sum, item) => sum + positive(item.quantity), 0)
    const cbm = segments.totalCbm
    const costBrl = operationCostBrl(operation, items)
    const costUsd = operationCostUsd(operation, items, costBrl)

    accumulator.operationCount += 1
    accumulator.units += units
    accumulator.cbm += cbm
    accumulator.costBrl += costBrl
    accumulator.costUsd += costUsd
    for (const segment of segments.segments) {
      accumulator.skus.add(segment.sku)
    }

    const timestamp = operationTimestamp(operation)
    if (timestamp >= accumulator.latestTimestamp) {
      accumulator.latestTimestamp = timestamp
      accumulator.latestPort = operation.dispatch_port?.trim() || null
    }
  }

  const totalUnits = accumulators.reduce(
    (sum, accumulator) => sum + accumulator.units,
    0,
  )

  return factories.map((factory, index) => {
    const accumulator = accumulators[index]
    return {
      factory,
      operationCount: accumulator.operationCount,
      units: accumulator.units,
      cbm: accumulator.cbm,
      skuCount: accumulator.skus.size,
      costBrl: accumulator.costBrl,
      costUsd: accumulator.costUsd,
      sharePct:
        totalUnits > 0 ? (accumulator.units / totalUnits) * 100 : 0,
      port:
        accumulator.latestPort?.trim() ||
        factory.port_of_loading?.trim() ||
        null,
      tone: index % FACTORY_BAR_COLORS.length,
    }
  })
}
