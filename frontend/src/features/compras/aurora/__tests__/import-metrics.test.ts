import { describe, expect, it } from "vitest"

import type { ImportOperation, PurchaseItem } from "@/api/purchase"

import {
  IMPORT_SEGMENT_COLORS,
  computeOperationSegments,
  computeTransitDays,
  formatBrl,
  formatCbm,
  formatShortPtDate,
  formatUsd,
  getOperationItemsFlat,
  getOperationStatusBucket,
  getOperationStatusLabel,
  type ImportFleetStatus,
} from "../import-metrics"

function makeItem(overrides: Partial<PurchaseItem> = {}): PurchaseItem {
  return {
    id: 1,
    product_name: "Produto",
    product_sku: "SKU-1",
    ncm_code: "0000.00.00",
    quantity: 1,
    carton_cbm: 0,
    carton_quantity: 0,
    total_cbm: 0,
    ...overrides,
  } as PurchaseItem
}

function makeOp(overrides: Partial<ImportOperation> = {}): ImportOperation {
  return {
    id: 1,
    name: "Operação",
    status: "planejado",
    ...overrides,
  } as ImportOperation
}

describe("getOperationStatusBucket", () => {
  const now = new Date("2026-06-15T12:00:00.000Z")

  it("classifies past statuses", () => {
    for (const status of ["entregue", "completed", "finalizado", "ENTREGUE"]) {
      expect(
        getOperationStatusBucket({ status }, now),
      ).toBe("past")
    }
  })

  it("classifies as past when date_entregue is before now", () => {
    expect(
      getOperationStatusBucket(
        { status: "transporte", date_entregue: "2026-06-01T00:00:00.000Z" },
        now,
      ),
    ).toBe("past")
  })

  it("classifies transit statuses regardless of dates", () => {
    for (const status of ["transporte", "aduana", "embarcado", "in_transit"]) {
      expect(getOperationStatusBucket({ status }, now)).toBe("transit")
    }
  })

  it("classifies as transit when departed and ETA is in the future", () => {
    expect(
      getOperationStatusBucket(
        {
          status: "planejado",
          date_embarque: "2026-06-10T00:00:00.000Z",
          date_entregue: "2026-07-20T00:00:00.000Z",
        },
        now,
      ),
    ).toBe("transit")

    expect(
      getOperationStatusBucket(
        {
          status: "planejado",
          date_transporte: "2026-06-15T12:00:00.000Z",
          date_entregue: "2026-06-15T12:00:00.000Z",
        },
        now,
      ),
    ).toBe("transit")
  })

  it("defaults to planned when nothing has happened yet", () => {
    expect(
      getOperationStatusBucket(
        {
          status: "planejado",
          date_embarque: "2026-07-01T00:00:00.000Z",
          date_entregue: "2026-08-01T00:00:00.000Z",
        },
        now,
      ),
    ).toBe("planned")

    expect(getOperationStatusBucket({ status: "negociacao" }, now)).toBe(
      "planned",
    )
  })

  it("keeps planned when departed but there is no ETA", () => {
    expect(
      getOperationStatusBucket(
        {
          status: "planejado",
          date_embarque: "2026-06-10T00:00:00.000Z",
          date_entregue: null,
        },
        now,
      ),
    ).toBe("planned")
  })
})

describe("getOperationStatusLabel", () => {
  const cases: Array<[ImportFleetStatus, string]> = [
    ["transit", "Em trânsito"],
    ["planned", "Planejado"],
    ["past", "ETA passada"],
  ]

  it.each(cases)("maps %s to %s", (bucket, label) => {
    expect(getOperationStatusLabel(bucket)).toBe(label)
  })
})

describe("getOperationItemsFlat", () => {
  it("collects operation items and container items deduplicated by id", () => {
    const a = makeItem({ id: 1, product_name: "A" })
    const b = makeItem({ id: 2, product_name: "B" })
    const c = makeItem({ id: 3, product_name: "C" })

    const op = makeOp({
      items: [a],
      containers: [
        { items: [a, b] } as never,
        { items: [b, c] } as never,
      ],
    })

    expect(getOperationItemsFlat(op).map((item) => item.id)).toEqual([1, 2, 3])
  })

  it("handles missing arrays", () => {
    expect(getOperationItemsFlat(makeOp())).toEqual([])
    expect(
      getOperationItemsFlat(makeOp({ containers: [] })),
    ).toEqual([])
  })
})

describe("computeOperationSegments", () => {
  it("prefers carton_cbm * carton_quantity for real CBM", () => {
    const result = computeOperationSegments(
      makeOp({
        items: [
          makeItem({
            id: 1,
            product_sku: "A",
            quantity: 10,
            carton_cbm: 0.5,
            carton_quantity: 4,
            total_cbm: 99,
          }),
          makeItem({
            id: 2,
            product_sku: "B",
            quantity: 20,
            carton_cbm: 0.1,
            carton_quantity: 10,
            total_cbm: 1,
          }),
        ],
      }),
    )

    expect(result.totalQty).toBe(30)
    expect(result.totalCbm).toBeCloseTo(3, 6)
    expect(result.segments).toHaveLength(2)
    expect(result.segments[0]).toMatchObject({
      key: "item-1",
      sku: "A",
      name: "Produto",
      quantity: 10,
      cbm: 2,
      color: IMPORT_SEGMENT_COLORS[0],
      itemId: 1,
    })
    expect(result.segments[1].cbm).toBeCloseTo(1, 6)
    expect(result.segments[0].sharePct).toBeCloseTo(66.67, 2)
    expect(result.segments[1].sharePct).toBeCloseTo(33.33, 2)
    expect(
      result.segments.reduce((sum, segment) => sum + segment.sharePct, 0),
    ).toBe(100)
  })

  it("falls back to total_cbm when carton data is absent", () => {
    const result = computeOperationSegments(
      makeOp({
        items: [
          makeItem({ id: 1, quantity: 5, total_cbm: 4 }),
          makeItem({ id: 2, quantity: 5, total_cbm: 6 }),
        ],
      }),
    )
    expect(result.totalCbm).toBe(10)
    expect(result.segments[0].cbm).toBe(4)
    expect(result.segments[0].sharePct).toBe(40)
    expect(result.segments[1].sharePct).toBe(60)
  })

  it("falls back proportionally by quantity when no CBM data exists", () => {
    const result = computeOperationSegments(
      makeOp({
        items: [
          makeItem({ id: 1, quantity: 1 }),
          makeItem({ id: 2, quantity: 3 }),
        ],
      }),
    )
    expect(result.totalQty).toBe(4)
    expect(result.totalCbm).toBe(4)
    expect(result.segments[0].cbm).toBe(1)
    expect(result.segments[1].cbm).toBe(3)
    expect(result.segments[0].sharePct).toBe(25)
    expect(result.segments[1].sharePct).toBe(75)
  })

  it("uses known average CBM per unit to estimate missing items", () => {
    const result = computeOperationSegments(
      makeOp({
        items: [
          makeItem({ id: 1, quantity: 10, total_cbm: 5 }),
          makeItem({ id: 2, quantity: 20 }),
        ],
      }),
    )
    expect(result.segments[0].cbm).toBe(5)
    expect(result.segments[1].cbm).toBe(10)
    expect(result.totalCbm).toBe(15)
    expect(result.segments[1].sharePct).toBeCloseTo(66.67, 2)
  })

  it("cycles colors and derives sku fallback from product_code or id", () => {
    const items = Array.from({ length: 7 }, (_, index) =>
      makeItem({
        id: index + 1,
        product_sku: undefined,
        product_code: index === 0 ? "CODE-1" : undefined,
        quantity: 1,
        total_cbm: 1,
      }),
    )
    const result = computeOperationSegments(makeOp({ items }))
    expect(result.segments[0].sku).toBe("CODE-1")
    expect(result.segments[1].sku).toBe("SKU-2")
    expect(result.segments[6].color).toBe(IMPORT_SEGMENT_COLORS[0])
    expect(result.segments[5].color).toBe(IMPORT_SEGMENT_COLORS[5])
  })

  it("handles an empty operation", () => {
    expect(computeOperationSegments(makeOp())).toEqual({
      segments: [],
      totalQty: 0,
      totalCbm: 0,
    })
  })

  it("keeps shares at zero when quantity and CBM are zero", () => {
    const result = computeOperationSegments(
      makeOp({
        items: [
          makeItem({ id: 1, quantity: 0 }),
          makeItem({ id: 2, quantity: 0 }),
        ],
      }),
    )
    expect(result.totalQty).toBe(0)
    expect(result.totalCbm).toBe(0)
    expect(result.segments.map((segment) => segment.sharePct)).toEqual([0, 0])
  })
})

describe("computeTransitDays", () => {
  it("returns whole days between etd and eta", () => {
    expect(computeTransitDays("2026-06-01", "2026-07-15")).toBe(44)
    expect(computeTransitDays("2026-06-01T00:00:00.000Z", "2026-06-02T00:00:00.000Z")).toBe(1)
  })

  it("returns null when dates are missing or invalid", () => {
    expect(computeTransitDays(null, "2026-07-15")).toBeNull()
    expect(computeTransitDays("2026-06-01", undefined)).toBeNull()
    expect(computeTransitDays("not-a-date", "2026-07-15")).toBeNull()
  })

  it("clamps negative intervals to zero and accepts same day", () => {
    expect(computeTransitDays("2026-07-15", "2026-06-01")).toBe(0)
    expect(computeTransitDays("2026-06-01", "2026-06-01")).toBe(0)
  })
})

describe("formatShortPtDate", () => {
  it("formats ISO dates in Portuguese", () => {
    expect(formatShortPtDate("2026-06-15")).toBe("15 jun 2026")
    expect(formatShortPtDate("2026-06-05T10:20:30.000Z")).toBe("5 jun 2026")
    expect(formatShortPtDate("2026-01-01")).toBe("1 jan 2026")
    expect(formatShortPtDate("2026-12-31")).toBe("31 dez 2026")
  })

  it("falls back to an em dash for missing or invalid values", () => {
    expect(formatShortPtDate(null)).toBe("—")
    expect(formatShortPtDate(undefined)).toBe("—")
    expect(formatShortPtDate("")).toBe("—")
    expect(formatShortPtDate("invalid")).toBe("—")
  })
})

describe("currency and CBM formatters", () => {
  it("formats BRL values in pt-BR", () => {
    expect(formatBrl(1234.56)).toBe("R$ 1.234,56")
    expect(formatBrl(0)).toBe("R$ 0,00")
  })

  it("formats USD values in pt-BR", () => {
    expect(formatUsd(1234.56)).toBe("US$ 1.234,56")
    expect(formatUsd(0)).toBe("US$ 0,00")
  })

  it("formats CBM with two decimals and unit", () => {
    expect(formatCbm(68.2)).toBe("68,20 m³")
    expect(formatCbm(1234.5)).toBe("1.234,50 m³")
    expect(formatCbm(0)).toBe("0,00 m³")
  })
})
