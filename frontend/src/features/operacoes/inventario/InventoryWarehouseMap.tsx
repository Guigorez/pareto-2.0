"use client"

import { memo, useMemo, useState, type CSSProperties } from "react"
import { useReducedMotion } from "framer-motion"

import { AURORA_EASE } from "@/components/aurora/AuroraMotion"
import styles from "@/features/operacoes/aurora/operacoes-aurora.module.css"

export interface InventoryFamilyMetric {
  name: string
  units: number
  color: string
}

export interface InventoryWarehouseMapProps {
  families: InventoryFamilyMetric[]
  selectedFamily: string | null
  onSelectFamily: (family: string | null) => void
  panelTitle?: string
}

type Point3 = readonly [number, number, number]
export type SlabColors = readonly [top: string, front: string, side: string]

interface Face {
  d: string
  fill: string
}

interface DockItem {
  familyIndex: number
  faces: Face[]
}

export const INVENTORY_FAMILY_PALETTE: readonly SlabColors[] = [
  ["#c9b9fb", "#8b6ce8", "#5f4ab0"],
  ["#ffd9a0", "#f0a352", "#b06c3a"],
  ["#a9eadc", "#45b5a0", "#2f7c76"],
  ["#ffc4c4", "#e57373", "#a94d5a"],
  ["#b8dcff", "#5c9ce6", "#3a6ea8"],
  ["#f5bde6", "#d46eb3", "#96417c"],
  ["#cbeea8", "#7cc453", "#4c8a31"],
  ["#c4ccfa", "#6c7ce0", "#4552a3"],
]

export function getInventoryFamilyColor(index: number): string {
  return INVENTORY_FAMILY_PALETTE[index % INVENTORY_FAMILY_PALETTE.length][1]
}

const UNITS_FORMATTER = new Intl.NumberFormat("pt-BR", {
  maximumFractionDigits: 0,
})

const FRAME: SlabColors = ["#9688b8", "#554870", "#3a354f"]
const DECKS: SlabColors = ["#ffd095", "#ed985e", "#a65758"]
const STRIPE: SlabColors = ["#fff8d9", "#fff8d9", "#fff8d9"]
const FLOOR_COLORS: SlabColors = ["#dad6ec", "#b1abc9", "#a198bd"]

const GOAL_EASE = `cubic-bezier(${AURORA_EASE.join(", ")})`
const GOAL_DURATION_MS = 520

interface ZoneInteractionState {
  faded: boolean
  hovered: boolean
  selected: boolean
  reducedMotion: boolean
}

function zoneInteractionStyle({
  faded,
  hovered,
  selected,
  reducedMotion,
}: ZoneInteractionState): CSSProperties {
  return {
    opacity: faded ? 0.29 : 1,
    filter: hovered
      ? "brightness(1.12) saturate(1.06) drop-shadow(0 5px 6px rgba(81, 56, 102, 0.24))"
      : selected
        ? "brightness(1.07) saturate(1.03) drop-shadow(0 4px 5px rgba(81, 56, 102, 0.2))"
        : faded
          ? "saturate(0.7) brightness(0.98)"
          : "brightness(1) saturate(1)",
    transformBox: "fill-box",
    transformOrigin: "center",
    transform: reducedMotion
      ? "none"
      : hovered
        ? "translateY(-2px) scale(1.014)"
        : selected
          ? "translateY(-1px) scale(1.006)"
          : "translateY(0) scale(1)",
    transition: reducedMotion
      ? "none"
      : `opacity ${GOAL_DURATION_MS}ms ${GOAL_EASE}, filter ${GOAL_DURATION_MS}ms ${GOAL_EASE}, transform ${GOAL_DURATION_MS}ms ${GOAL_EASE}`,
  }
}

function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ")
}

function project(x: number, y: number, z: number): string {
  return `${215 + x - y},${64 + 0.365 * (x + y) - z}`
}

/** Gera as três faces visíveis de um paralelepípedo no mesmo eixo do protótipo. */
function slabFaces(
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  colors: SlabColors,
): Face[] {
  const [top, front, side] = colors
  const face = (fill: string, ...points: Point3[]): Face => ({
    fill,
    d: `M${points.map((p) => project(...p)).join("L")}Z`,
  })

  return [
    face(
      front,
      [x, y + d, z],
      [x + w, y + d, z],
      [x + w, y + d, z + h],
      [x, y + d, z + h],
    ),
    face(
      side,
      [x + w, y, z],
      [x + w, y + d, z],
      [x + w, y + d, z + h],
      [x + w, y, z + h],
    ),
    face(
      top,
      [x, y, z + h],
      [x + w, y, z + h],
      [x + w, y + d, z + h],
      [x, y + d, z + h],
    ),
  ]
}

interface StockRoomGeometry {
  floor: Face[]
  shelves: Face[][]
  dockLines: Face[]
  dockItems: DockItem[]
  viewBox: string
}

function computeViewBox(
  floor: Face[],
  shelves: Face[][],
  dockLines: Face[],
  dockItems: DockItem[],
): string {
  const padX = 14
  const padY = 10
  let minX = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY

  const visit = (faces: Face[]) => {
    for (const face of faces) {
      const matches = face.d.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)
      for (const match of matches) {
        const px = Number(match[1])
        const py = Number(match[2])
        if (px < minX) minX = px
        if (px > maxX) maxX = px
        if (py < minY) minY = py
        if (py > maxY) maxY = py
      }
    }
  }

  visit(floor)
  for (const faces of shelves) visit(faces)
  visit(dockLines)
  for (const item of dockItems) visit(item.faces)

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    return "-14 -10 28 20"
  }

  const x = minX - padX
  const y = minY - padY
  const width = Math.max(1, maxX - minX + padX * 2)
  const height = Math.max(1, maxY - minY + padY * 2)
  return `${x} ${y} ${width} ${height}`
}

function buildStockRoomGeometry(count: number): StockRoomGeometry {
  const safeCount = Math.max(1, count)
  const floorW = 18 + 55 * safeCount

  const floor: Face[] = [
    ...slabFaces(0, 0, 0, floorW, 186, 7, FLOOR_COLORS),
  ]
  for (let i = 0; i < safeCount; i += 1) {
    floor.push(...slabFaces(42 + 55 * i, 6, 7, 2, 174, 0.5, STRIPE))
  }

  const shelves = Array.from({ length: safeCount }, (_, i) => {
    const x = 8 + 55 * i
    const colors = INVENTORY_FAMILY_PALETTE[i % INVENTORY_FAMILY_PALETTE.length]
    const faces: Face[] = []

    for (const y of [11, 50, 89]) {
      for (const j of [0, 38]) {
        faces.push(...slabFaces(x + j, y, 8, 3, 3, 64, FRAME))
      }

      for (const z of [10, 31, 52]) {
        faces.push(...slabFaces(x - 1, y - 1, z, 43, 39, 3, DECKS))

        for (let r = 0; r < 2; r += 1) {
          for (let k = 0; k < 2; k += 1) {
            if (z === 52 && (k + r + i + y) % 4 === 0) continue

            const boxX = x + 3 + 17 * r
            const boxY = y + 2 + 17 * k
            faces.push(...slabFaces(boxX, boxY, z + 3, 16, 16, 15, colors))
            faces.push(...slabFaces(boxX + 7, boxY, z + 18, 3, 16, 0.3, STRIPE))
            faces.push(...slabFaces(boxX + 3, boxY + 16, z + 6, 6, 0.2, 3, STRIPE))
          }
        }
      }

      for (const j of [0, 38]) {
        faces.push(...slabFaces(x + j, y + 35, 8, 3, 3, 65, FRAME))
      }
    }

    return faces
  })

  const dockLines: Face[] = []
  const dashCount = Math.max(1, Math.floor((floorW - 18) / 22))
  for (let i = 0; i < dashCount; i += 1) {
    dockLines.push(...slabFaces(10 + 22 * i, 142, 8, 12, 2, 0.1, STRIPE))
  }

  let dockLayout: Array<{ x: number; familyIndex: number }>
  if (safeCount === 1) {
    dockLayout = [{ x: 22, familyIndex: 0 }]
  } else if (safeCount === 2) {
    dockLayout = [
      { x: 18, familyIndex: 0 },
      { x: 76, familyIndex: 1 },
    ]
  } else if (safeCount === 3) {
    dockLayout = [
      { x: 16, familyIndex: 0 },
      { x: 52, familyIndex: 1 },
      { x: 132, familyIndex: 2 },
    ]
  } else if (safeCount === 4) {
    dockLayout = [
      { x: 22, familyIndex: 0 },
      { x: 57, familyIndex: 1 },
      { x: 173, familyIndex: 2 },
    ]
  } else {
    dockLayout = [
      { x: 22, familyIndex: 0 },
      { x: 57, familyIndex: 1 },
      { x: floorW - 96, familyIndex: safeCount - 2 },
      { x: floorW - 58, familyIndex: safeCount - 1 },
    ]
  }

  const dockItems: DockItem[] = dockLayout.map(({ x, familyIndex }) => {
    const colors =
      INVENTORY_FAMILY_PALETTE[familyIndex % INVENTORY_FAMILY_PALETTE.length]
    const faces: Face[] = [
      ...slabFaces(x, 153, 8, 29, 25, 3, FRAME),
      ...slabFaces(x + 2, 155, 11, 24, 21, 18, colors),
      ...slabFaces(x + 11, 155, 29, 5, 21, 0.2, STRIPE),
    ]
    return { familyIndex, faces }
  })

  const viewBox = computeViewBox(floor, shelves, dockLines, dockItems)

  return { floor, shelves, dockLines, dockItems, viewBox }
}

function renderFaces(faces: Face[], prefix: string) {
  return faces.map((face, index) => (
    <path key={`${prefix}-${index}`} d={face.d} fill={face.fill} />
  ))
}

function formatUnits(units: number): string {
  return UNITS_FORMATTER.format(units)
}

export const InventoryWarehouseMap = memo(function InventoryWarehouseMap({
  families,
  selectedFamily,
  onSelectFamily,
  panelTitle,
}: InventoryWarehouseMapProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)
  const reducedMotion = useReducedMotion() ?? false
  const title = panelTitle ?? "Estoque por família"
  const totalUnits = families.reduce(
    (sum, family) => sum + (Number.isFinite(family.units) ? family.units : 0),
    0,
  )
  const selectedIndex = families.findIndex((family) => family.name === selectedFamily)
  const geometry = useMemo(
    () => buildStockRoomGeometry(Math.max(1, families.length)),
    [families.length],
  )

  const toggleFamily = (family: InventoryFamilyMetric) => {
    onSelectFamily(selectedFamily === family.name ? null : family.name)
  }

  return (
    <div className={cx(styles.hubSplit, styles.warehouse)}>
      <section>
        <div className={styles.sectionHead}>
          <h2 className={styles.sectionTitle}>Mapa do inventário</h2>
          <span className={styles.push} />
          <span className={styles.hubMuted}>Ilustrativo</span>
        </div>

        <svg
          className={styles.stockRoom}
          viewBox={geometry.viewBox}
          role="img"
          aria-label="Corredores ilustrativos por família"
        >
          {renderFaces(geometry.floor, "floor")}
          {geometry.shelves.map((faces, index) => {
            const family = families[index]
            const hovered = hoveredIndex === index
            const selected = Boolean(family && family.name === selectedFamily)
            const faded = selectedIndex !== -1 && selectedIndex !== index && !hovered
            const label = family
              ? `${family.name} — ${formatUnits(family.units)} un.`
              : "Corredor ilustrativo"

            return (
              <g
                key={index}
                className={cx(
                  styles.stockAisle,
                  faded && styles.fade,
                  family && hovered && styles.stockAisleHovered,
                )}
                style={
                  family
                    ? zoneInteractionStyle({
                        faded,
                        hovered,
                        selected,
                        reducedMotion,
                      })
                    : undefined
                }
                role={family ? "button" : undefined}
                tabIndex={family ? 0 : undefined}
                aria-label={family ? label : undefined}
                aria-pressed={family ? family.name === selectedFamily : undefined}
                onClick={family ? () => toggleFamily(family) : undefined}
                onKeyDown={
                  family
                    ? (event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault()
                          toggleFamily(family)
                        }
                      }
                    : undefined
                }
                onMouseEnter={family ? () => setHoveredIndex(index) : undefined}
                onMouseLeave={family ? () => setHoveredIndex(null) : undefined}
                onFocus={family ? () => setHoveredIndex(index) : undefined}
                onBlur={family ? () => setHoveredIndex(null) : undefined}
              >
                <title>{label}</title>
                {renderFaces(faces, `shelf-${index}`)}
              </g>
            )
          })}
          {renderFaces(geometry.dockLines, "dock-lines")}
          {geometry.dockItems.map((item, itemIndex) => {
            const family = families[item.familyIndex]
            const hovered = hoveredIndex === item.familyIndex
            const selected = Boolean(family && family.name === selectedFamily)
            const faded =
              selectedIndex !== -1 &&
              selectedIndex !== item.familyIndex &&
              !hovered
            const label = family
              ? `${family.name} — ${formatUnits(family.units)} un.`
              : "Palete ilustrativo"

            return (
              <g
                key={`dock-${item.familyIndex}-${itemIndex}`}
                className={cx(
                  styles.stockAisle,
                  faded && styles.fade,
                  family && hovered && styles.stockAisleHovered,
                )}
                style={
                  family
                    ? zoneInteractionStyle({
                        faded,
                        hovered,
                        selected,
                        reducedMotion,
                      })
                    : undefined
                }
                role={family ? "button" : undefined}
                tabIndex={family ? 0 : undefined}
                aria-label={family ? label : undefined}
                aria-pressed={family ? family.name === selectedFamily : undefined}
                onClick={family ? () => toggleFamily(family) : undefined}
                onKeyDown={
                  family
                    ? (event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault()
                          toggleFamily(family)
                        }
                      }
                    : undefined
                }
                onMouseEnter={
                  family ? () => setHoveredIndex(item.familyIndex) : undefined
                }
                onMouseLeave={family ? () => setHoveredIndex(null) : undefined}
                onFocus={family ? () => setHoveredIndex(item.familyIndex) : undefined}
                onBlur={family ? () => setHoveredIndex(null) : undefined}
              >
                <title>{label}</title>
                {renderFaces(item.faces, `dock-${item.familyIndex}-${itemIndex}`)}
              </g>
            )
          })}
        </svg>
      </section>

      <section>
        <div className={styles.sectionHead}>
          <h2 className={styles.sectionTitle}>{title}</h2>
          <span className={styles.push} />
          <button
            type="button"
            className={styles.addTask}
            style={{
              transition: reducedMotion
                ? "none"
                : `background-color 220ms ${GOAL_EASE}, color 220ms ${GOAL_EASE}`,
            }}
            onClick={() => onSelectFamily(null)}
          >
            Todas
          </button>
        </div>

        {families.length === 0 ? (
          <p className={styles.hubMuted}>Nenhuma família cadastrada.</p>
        ) : (
          families.map((family, index) => {
            const selected = family.name === selectedFamily
            const hovered = hoveredIndex === index
            const safeUnits = Number.isFinite(family.units) ? family.units : 0
            const percent =
              totalUnits > 0
                ? Math.max(0, Math.min(100, (100 * safeUnits) / totalUnits))
                : 0
            const color = getInventoryFamilyColor(index)

            return (
              <button
                key={family.name}
                type="button"
                className={cx(
                  styles.familyLine,
                  selected && styles.selected,
                  hovered && styles.familyLineHovered,
                )}
                style={{
                  transition: reducedMotion
                    ? "none"
                    : `background-color ${GOAL_DURATION_MS}ms ${GOAL_EASE}, color 260ms ${GOAL_EASE}, transform 320ms ${GOAL_EASE}`,
                  transform: reducedMotion
                    ? "none"
                    : hovered
                      ? "translateX(2px)"
                      : "translateX(0)",
                }}
                aria-pressed={selected}
                onClick={() => toggleFamily(family)}
                onMouseEnter={() => setHoveredIndex(index)}
                onMouseLeave={() => setHoveredIndex(null)}
                onFocus={() => setHoveredIndex(index)}
                onBlur={() => setHoveredIndex(null)}
              >
                <i
                  className={styles.hDot}
                  style={{
                    background: color,
                    transition: reducedMotion
                      ? "none"
                      : `transform 320ms ${GOAL_EASE}, box-shadow 320ms ${GOAL_EASE}, background-color ${GOAL_DURATION_MS}ms ${GOAL_EASE}`,
                    transform: reducedMotion
                      ? "none"
                      : selected
                        ? "scale(1.18)"
                        : hovered
                          ? "scale(1.08)"
                          : "scale(1)",
                    boxShadow: selected
                      ? `0 0 0 3px ${color}33`
                      : hovered
                        ? `0 0 0 2px ${color}22`
                        : "none",
                  }}
                  aria-hidden="true"
                />
                <span>{family.name}</span>
                <b>{formatUnits(family.units)} un.</b>
                <span className={styles.hubBar} aria-hidden="true">
                  <i
                    style={{
                      width: `${percent}%`,
                      background: color,
                      transition: reducedMotion
                        ? "none"
                        : `width ${GOAL_DURATION_MS}ms ${GOAL_EASE}, background-color ${GOAL_DURATION_MS}ms ${GOAL_EASE}, filter 320ms ${GOAL_EASE}`,
                      filter:
                        hovered || selected
                          ? "saturate(1.16) brightness(1.05)"
                          : "saturate(1) brightness(1)",
                    }}
                  />
                </span>
              </button>
            )
          })
        )}
      </section>
    </div>
  )
})

export default InventoryWarehouseMap
