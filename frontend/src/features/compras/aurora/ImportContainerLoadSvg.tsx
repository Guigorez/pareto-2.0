"use client";

import { useMemo, useState, type JSX } from "react";
import { ChevronRight, Info, Maximize2, X } from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { ProductThumbnail } from "@/components/ui/product-thumbnail";

import { cn } from "@/lib/utils";
import { formatCbm, type ImportSkuSegment } from "./import-metrics";
import styles from "./importacoes-aurora.module.css";

export interface ImportContainerLoadSvgProps {
  segments: ImportSkuSegment[];
  totalCbm: number;
  selectedSku?: string | null;
  focusedSku?: string | null;
  highlightedKey?: string | null;
  onSelectSku?: (sku: string | null) => void;
}

export interface ImportContainerMiniArtworkProps {
  segments: ImportSkuSegment[];
  totalCbm: number;
  className?: string;
  focusedSku?: string | null;
  highlightedKey?: string | null;
}

export interface ImportContainerLoadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  segments: ImportSkuSegment[];
  totalCbm: number;
  focusedSku?: string | null;
  highlightedKey?: string | null;
  onOpenProduct?: (sku: string) => void;
}

type Point3 = readonly [number, number, number];
type BoxPalette = readonly [top: string, face: string, side: string];

interface PolygonSpec {
  points: string;
  fill: string;
}

interface LineSpec {
  d: string;
  stroke: string;
  width: number;
}

interface BoxShape {
  polygons: PolygonSpec[];
  lines: LineSpec[];
}

interface BoxStackGeometry {
  segmentIndex: number;
  key: string;
  sku: string;
  title: string;
  boxes: BoxShape[];
}

const CONTAINER_BEAM = "#383353";
const CONTAINER_WALL = "#61557c";
const CONTAINER_SIDE_WALL = "#746795";
const CONTAINER_RIM = "#67648c";

const BOX_PALETTE_BY_COLOR: Record<string, BoxPalette> = {
  "#8b6ce8": ["#d0bdfa", "#8b6ce8", "#6e51b3"],
  "#f0a352": ["#ffdc9e", "#f0a352", "#c06c45"],
  "#45b5a0": ["#a5e9da", "#45b5a0", "#367e88"],
  "#e57373": ["#ffc2c4", "#e57373", "#ad4f64"],
  "#5b8def": ["#b8dcff", "#5b8def", "#3a6ea8"],
  "#c07ae0": ["#f0c8f5", "#c07ae0", "#8a4ca4"],
};

const FALLBACK_BOX_PALETTES: readonly BoxPalette[] = [
  ["#d0bdfa", "#8b6ce8", "#6e51b3"],
  ["#ffdc9e", "#f0a352", "#c06c45"],
  ["#a5e9da", "#45b5a0", "#367e88"],
  ["#ffc2c4", "#e57373", "#ad4f64"],
  ["#b8dcff", "#5b8def", "#3a6ea8"],
  ["#f0c8f5", "#c07ae0", "#8a4ca4"],
];

const SHARE_FORMATTER = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const CONTAINER_STYLES = `
  .import-load-stack {
    cursor: pointer;
    opacity: 1;
  }
  .import-load-stack.is-dim {
    opacity: 0.26;
  }
  .import-load-stack.is-active {
    filter: saturate(1.06) brightness(1.03);
  }
  @media (prefers-reduced-motion: no-preference) {
    .import-load-stack {
      transition:
        opacity 280ms cubic-bezier(0.22, 1, 0.36, 1),
        filter 280ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    .import-load-box {
      transform-box: fill-box;
      transform-origin: center bottom;
      animation: import-load-rise 520ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }
  }
  @keyframes import-load-rise {
    from {
      opacity: 0;
      transform: translateY(8px) scale(0.96);
    }
    55% {
      opacity: 1;
    }
    to {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .import-load-stack,
    .import-load-box {
      transition: none;
      animation: none;
    }
  }
`;

/** Projeção oblíqua do protótipo: X percorre o comprimento, Y a profundidade, Z a altura. */
function projectPoint(x: number, y: number, z: number): string {
  return `${(13 + x + 1.23 * y).toFixed(1)},${(121 + 0.205 * x - 0.69 * y - z).toFixed(1)}`;
}

function polygon(fill: string, ...points: Point3[]): PolygonSpec {
  return {
    fill,
    points: points
      .map(([x, y, z]) => projectPoint(x, y, z))
      .join(" "),
  };
}

function line(
  stroke: string,
  width: number,
  from: Point3,
  to: Point3,
): LineSpec {
  return {
    d: `M${projectPoint(...from)}L${projectPoint(...to)}`,
    stroke,
    width,
  };
}

function mixHex(color: string, target: string, amount: number): string {
  const parse = (hex: string): [number, number, number] => {
    const value = hex.slice(1);
    return [
      Number.parseInt(value.slice(0, 2), 16),
      Number.parseInt(value.slice(2, 4), 16),
      Number.parseInt(value.slice(4, 6), 16),
    ];
  };
  const [r1, g1, b1] = parse(color);
  const [r2, g2, b2] = parse(target);
  const channel = (a: number, b: number): string =>
    Math.round(a + (b - a) * amount)
      .toString(16)
      .padStart(2, "0");
  return `#${channel(r1, r2)}${channel(g1, g2)}${channel(b1, b2)}`;
}

function resolveBoxPalette(
  color: string | undefined,
  index: number,
): BoxPalette {
  const normalized = typeof color === "string" ? color.trim().toLowerCase() : "";
  const known = BOX_PALETTE_BY_COLOR[normalized];
  if (known) return known;
  if (/^#[0-9a-f]{6}$/.test(normalized)) {
    return [
      mixHex(normalized, "#ffffff", 0.5),
      normalized,
      mixHex(normalized, "#1a1628", 0.36),
    ];
  }
  return FALLBACK_BOX_PALETTES[index % FALLBACK_BOX_PALETTES.length];
}

function segmentDisplayColor(
  segment: ImportSkuSegment,
  index: number,
): string {
  return resolveBoxPalette(segment.color, index)[1];
}

function formatSharePct(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${SHARE_FORMATTER.format(safe)}%`;
}

function clampShare(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(value, 100);
}

const BACKDROP_POLYGONS: PolygonSpec[] = [
  polygon(
    "#24173318",
    [-2, -9, -1],
    [328, -9, -1],
    [328, 67, -1],
    [-2, 67, -1],
  ),
  polygon(
    CONTAINER_BEAM,
    [0, 0, 0],
    [316, 0, 0],
    [316, 63, 0],
    [0, 63, 0],
  ),
  polygon(
    CONTAINER_WALL,
    [0, 61, 0],
    [316, 61, 0],
    [316, 61, 72],
    [0, 61, 72],
  ),
  polygon(
    CONTAINER_SIDE_WALL,
    [0, 0, 0],
    [0, 61, 0],
    [0, 61, 72],
    [0, 0, 72],
  ),
];

const BACKDROP_LINES: LineSpec[] = [
  ...Array.from({ length: 44 }, (_, index) =>
    line(
      "#392b5366",
      3,
      [(index + 1) * 7, 61, 0],
      [(index + 1) * 7, 61, 70],
    ),
  ),
  line(CONTAINER_RIM, 5, [0, 62, 72], [316, 62, 72]),
  line(CONTAINER_BEAM, 4, [0, 0, 72], [0, 62, 72]),
];

const FOREGROUND_POLYGONS: PolygonSpec[] = [
  polygon(
    CONTAINER_BEAM,
    [316, 0, 0],
    [316, 62, 0],
    [316, 62, 72],
    [316, 0, 72],
  ),
];

function buildForegroundLines(): LineSpec[] {
  const lines: LineSpec[] = [
    line(CONTAINER_BEAM, 6, [0, 0, 72], [316, 0, 72]),
    line(CONTAINER_RIM, 2, [0, 0, 75], [316, 0, 75]),
    line(CONTAINER_BEAM, 7, [0, 0, 0], [316, 0, 0]),
    line(CONTAINER_RIM, 1.8, [0, 0, 2], [316, 0, 2]),
    line(CONTAINER_BEAM, 6, [0, 0, 0], [0, 0, 72]),
    line(CONTAINER_BEAM, 6, [316, 0, 0], [316, 0, 72]),
    line(CONTAINER_RIM, 5, [316, 0, 72], [316, 62, 72]),
  ];

  for (let y = 4; y < 62; y += 5) {
    lines.push(line("#594e73", 3, [316, y, 4], [316, y, 67]));
  }
  for (const y of [7, 25, 37, 55]) {
    lines.push(line("#b2a5c9", 1.7, [317, y, 5], [317, y, 66]));
    lines.push(line("#ffcc96", 2, [317, y, 24], [317, y + 4, 24]));
  }
  for (let x = 9; x < 307; x += 38) {
    lines.push(line("#ffc883", 2.5, [x, 0, 0], [x + 9, 0, 0]));
  }

  return lines;
}

const FOREGROUND_LINES: LineSpec[] = buildForegroundLines();

function buildBoxStacks(segments: ImportSkuSegment[]): BoxStackGeometry[] {
  const shares = segments.map((segment) => clampShare(segment.sharePct));
  const totalShare = shares.reduce((sum, share) => sum + share, 0);
  const denominator = totalShare > 100 ? totalShare : 100;

  let x0 = 5;

  return segments.map((segment, index) => {
    const share = shares[index] ?? 0;
    const length = (306 * share) / denominator;
    const start = x0;
    const drawLength = Math.max(0, Math.min(length, 311 - start));
    x0 = start + length;

    const [top, face, side] = resolveBoxPalette(segment.color, index);
    const boxes: BoxShape[] = [];

    if (drawLength > 0.01) {
      const count = Math.max(1, Math.round(drawLength / 31));
      const width = drawLength / count;

      for (let a = 0; a < count; a += 1) {
        for (let j = 2; j >= 0; j -= 1) {
          for (let k = 0; k < 3; k += 1) {
            const x = start + a * width;
            const y = 2 + j * 19;
            const z = 3 + k * 20;
            const r = x + width - 1.5;
            const b = y + 18;
            const t = z + 19;

            const polygons: PolygonSpec[] = [
              polygon(face, [x, y, z], [r, y, z], [r, y, t], [x, y, t]),
              polygon(side, [r, y, z], [r, b, z], [r, b, t], [r, y, t]),
              polygon(top, [x, y, t], [r, y, t], [r, b, t], [x, b, t]),
            ];
            const lines: LineSpec[] = [
              line(
                "#fff4df95",
                4,
                [x + width * 0.5, y, t],
                [x + width * 0.5, b, t],
              ),
              line(
                "#fff4df94",
                4,
                [x + width * 0.5, y, t],
                [x + width * 0.5, y, t - 6],
              ),
            ];

            if (j === 0) {
              lines.push(
                line("#fff9efaa", 4, [x + 3, y, z + 5], [x + 10, y, z + 5]),
                line(side, 0.8, [x + 4, y, z + 5], [x + 9, y, z + 5]),
              );
            }

            boxes.push({ polygons, lines });
          }
        }
      }
    }

    return {
      segmentIndex: index,
      key: segment.key,
      sku: segment.sku,
      title: `${segment.name || segment.sku} · ${formatCbm(segment.cbm)}`,
      boxes,
    };
  });
}

interface ContainerArtworkProps {
  stacks: BoxStackGeometry[];
  totalCbm: number;
  selectedSku?: string | null;
  focusedSku?: string | null;
  highlightedKey?: string | null;
  onSelectSku?: (sku: string | null) => void;
}

function ContainerArtwork({
  stacks,
  totalCbm,
  selectedSku,
  focusedSku,
  highlightedKey,
  onSelectSku,
}: ContainerArtworkProps): JSX.Element {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const activeCandidate =
    hoveredKey ?? focusedSku ?? highlightedKey ?? selectedSku ?? null;
  const activeMatch =
    activeCandidate != null
      ? stacks.find(
          (stack) =>
            stack.key === activeCandidate || stack.sku === activeCandidate,
        )
      : undefined;
  const activeKey = activeMatch?.key ?? null;
  const hasSegments = stacks.length > 0;
  const ariaLabel = hasSegments
    ? `Contêiner em corte com a distribuição ilustrativa da carga de ${formatCbm(totalCbm)}`
    : "Contêiner vazio, sem produtos alocados neste embarque";

  return (
    <svg
      className="load-model h-full w-full overflow-visible"
      viewBox="0 0 420 202"
      role="img"
      aria-label={ariaLabel}
      style={{ filter: "drop-shadow(0 5px 5px #38264615)" }}
    >
      <style>{CONTAINER_STYLES}</style>
      {BACKDROP_POLYGONS.map((spec, index) => (
        <polygon
          key={`backdrop-polygon-${index}`}
          points={spec.points}
          fill={spec.fill}
        />
      ))}
      {BACKDROP_LINES.map((spec, index) => (
        <path
          key={`backdrop-line-${index}`}
          d={spec.d}
          stroke={spec.stroke}
          strokeWidth={spec.width}
          strokeLinecap="round"
          fill="none"
        />
      ))}

      {stacks.map((stack) => {
        const selected = selectedSku === stack.sku;
        const active = activeKey === stack.key;
        const dimmed = activeKey != null && !active;
        const canSelect = Boolean(onSelectSku);
        const className = `import-load-stack box-stack${
          dimmed ? " is-dim" : ""
        }${active ? " is-active" : ""}`;

        return (
          <g
            key={`${stack.key}-${stack.segmentIndex}`}
            className={className}
            data-stack={stack.segmentIndex}
            data-sku={stack.sku}
            onClick={
              canSelect
                ? () => onSelectSku?.(selected ? null : stack.sku)
                : undefined
            }
            onPointerEnter={() => setHoveredKey(stack.key)}
            onPointerLeave={() =>
              setHoveredKey((current) =>
                current === stack.key ? null : current,
              )
            }
            onFocus={() => setHoveredKey(stack.key)}
            onBlur={() =>
              setHoveredKey((current) =>
                current === stack.key ? null : current,
              )
            }
            tabIndex={canSelect ? 0 : undefined}
            style={{ cursor: canSelect ? "pointer" : undefined }}
          >
            <title>{stack.title}</title>
            {stack.boxes.map((box, boxIndex) => (
              <g
                key={`box-${stack.segmentIndex}-${boxIndex}`}
                className="import-load-box"
                style={{
                  animationDelay: `${Math.min(
                    boxIndex * 7 + stack.segmentIndex * 36,
                    260,
                  )}ms`,
                }}
              >
                {box.polygons.map((spec, index) => (
                  <polygon
                    key={`stack-${stack.segmentIndex}-box-${boxIndex}-polygon-${index}`}
                    points={spec.points}
                    fill={spec.fill}
                  />
                ))}
                {box.lines.map((spec, index) => (
                  <path
                    key={`stack-${stack.segmentIndex}-box-${boxIndex}-line-${index}`}
                    d={spec.d}
                    stroke={spec.stroke}
                    strokeWidth={spec.width}
                    strokeLinecap="round"
                    fill="none"
                  />
                ))}
              </g>
            ))}
          </g>
        );
      })}

      {FOREGROUND_POLYGONS.map((spec, index) => (
        <polygon
          key={`foreground-polygon-${index}`}
          points={spec.points}
          fill={spec.fill}
        />
      ))}
      {FOREGROUND_LINES.map((spec, index) => (
        <path
          key={`foreground-line-${index}`}
          d={spec.d}
          stroke={spec.stroke}
          strokeWidth={spec.width}
          strokeLinecap="round"
          fill="none"
        />
      ))}
    </svg>
  );
}

export function ImportContainerLoadDialog({
  open,
  onOpenChange,
  title,
  segments,
  totalCbm,
  focusedSku,
  highlightedKey,
  onOpenProduct,
}: ImportContainerLoadDialogProps): JSX.Element {
  const stacks = useMemo(() => buildBoxStacks(segments), [segments]);
  const [hoveredSku, setHoveredSku] = useState<string | null>(null);

  const handleOpenProduct = (sku: string) => {
    onOpenProduct?.(sku);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        overlayClassName="bg-[#1c1828]/35 backdrop-blur-[4px] dark:bg-black/55"
        className="max-w-[540px] rounded-2xl border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] p-4 sm:p-6 text-[var(--aurora-ink)]"
      >
        <div className="flex items-center justify-between gap-3">
          <DialogTitle className="min-w-0 text-[16px] leading-[1.3] font-semibold tracking-[-0.02em] text-foreground">
            {title} · {formatCbm(totalCbm)}
          </DialogTitle>
          <DialogClose
            aria-label="Fechar"
            className="-mt-0.5 -mr-0.5 inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-muted-foreground opacity-70 transition-opacity hover:opacity-100 focus-visible:ring-1 focus-visible:ring-ring focus:outline-none"
          >
            <X size={16} aria-hidden="true" />
          </DialogClose>
        </div>
        <DialogDescription className="sr-only">
          Contêiner em corte com caixas ilustrativas proporcionais à
          participação de cada SKU no volume dos produtos.
        </DialogDescription>

        <div className="relative flex h-[170px] sm:h-[210px] items-center justify-center overflow-hidden">
          <ContainerArtwork
            stacks={stacks}
            totalCbm={totalCbm}
            focusedSku={hoveredSku ?? focusedSku}
            highlightedKey={highlightedKey}
          />
        </div>

        {segments.length > 0 ? (
          <div className="-mx-2 flex flex-col">
            {segments.map((segment, index) => {
              const activeSku = hoveredSku ?? focusedSku ?? null;
              const isHighlighted =
                activeSku != null &&
                (segment.sku === activeSku || segment.key === activeSku);
              const isDimmed = activeSku != null && !isHighlighted;
              return (
                <button
                  key={`${segment.key}-${index}`}
                  type="button"
                  onClick={() => handleOpenProduct(segment.sku)}
                  onPointerEnter={() => setHoveredSku(segment.sku)}
                  onPointerLeave={() =>
                    setHoveredSku((current) =>
                      current === segment.sku ? null : current,
                    )
                  }
                  onFocus={() => setHoveredSku(segment.sku)}
                  onBlur={() =>
                    setHoveredSku((current) =>
                      current === segment.sku ? null : current,
                    )
                  }
                  className={cn(
                    "flex min-h-[44px] w-full cursor-pointer items-center gap-[11px] rounded-[10px] border-0 px-[11px] py-[9px] text-left transition-[background-color,opacity,color] duration-150 focus-visible:ring-2 focus-visible:ring-[var(--aurora-purple)] focus-visible:outline-none",
                    isHighlighted
                      ? "bg-[var(--aurora-tint)] text-[var(--aurora-deep)]"
                      : "bg-transparent text-[var(--aurora-ink)] hover:bg-[var(--aurora-hover)]",
                    isDimmed && "opacity-45",
                  )}
                >
                  <i
                    className="size-2 shrink-0 rounded-[2px]"
                    style={{ backgroundColor: segment.color }}
                    aria-hidden="true"
                  />
                  <ProductThumbnail
                    src={segment.photoUrl ?? null}
                    alt={segment.name}
                    size="sm"
                  />
                  <span className="grid min-w-0 flex-1 gap-0.5">
                    <b
                      className={cn(
                        "truncate text-[13.5px] leading-[1.3] font-semibold tracking-[-0.012em]",
                        isHighlighted
                          ? "text-[var(--aurora-deep)]"
                          : "text-[var(--aurora-ink)]",
                      )}
                    >
                      {segment.name}
                    </b>
                    <small className="truncate text-xs font-normal text-[var(--aurora-muted)]">
                      {segment.sku}
                    </small>
                  </span>
                  <span
                    className={cn(
                      "shrink-0 text-[13px] tabular-nums",
                      isHighlighted
                        ? "font-semibold text-[var(--aurora-deep)]"
                        : "text-[var(--aurora-ink)]",
                    )}
                  >
                    {formatCbm(segment.cbm)}
                  </span>
                  <ChevronRight
                    size={15}
                    aria-hidden="true"
                    className={cn(
                      "shrink-0",
                      isHighlighted
                        ? "text-[var(--aurora-deep)]"
                        : "text-[var(--aurora-muted)]",
                    )}
                  />
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-center text-xs text-muted-foreground">
            Nenhum produto alocado neste embarque
          </p>
        )}

        <div className="flex items-start gap-2 pt-[15px] pb-0.5 text-xs leading-[1.6] text-muted-foreground">
          <Info size={14} aria-hidden="true" className="mt-0.5 shrink-0" />
          <span>
            A cor indica a participação de cada SKU no volume dos produtos. As
            caixas são ilustrativas.
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function ImportContainerLoadSvg({
  segments,
  totalCbm,
  selectedSku = null,
  focusedSku,
  highlightedKey,
  onSelectSku,
}: ImportContainerLoadSvgProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const [hoveredLegendSku, setHoveredLegendSku] = useState<string | null>(
    null,
  );
  const stacks = useMemo(() => buildBoxStacks(segments), [segments]);

  const isEmpty = segments.length === 0;
  const activeCandidate =
    hoveredLegendSku ?? focusedSku ?? highlightedKey ?? selectedSku ?? null;
  const activeSegment =
    activeCandidate != null
      ? segments.find(
          (segment) =>
            segment.sku === activeCandidate || segment.key === activeCandidate,
        )
      : undefined;
  const activeSelectionKey = activeSegment?.key ?? null;
  const totalCbmLabel =
    Number.isFinite(totalCbm) && totalCbm > 0 ? formatCbm(totalCbm) : null;

  const toggleSku = (sku: string) => {
    if (!onSelectSku) return;
    onSelectSku(selectedSku === sku ? null : sku);
  };

  return (
    <section className="min-w-0">
      <div className={styles.panelHead}>
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <h3 className={styles.panelTitle}>
            Distribuição da carga
          </h3>
          {totalCbmLabel ? (
            <span className="text-xs font-medium whitespace-nowrap text-muted-foreground">
              {totalCbmLabel}
            </span>
          ) : null}
        </div>
        <button
          type="button"
          className="grid size-7 max-md:size-9 shrink-0 cursor-pointer place-items-center rounded-lg border border-transparent bg-transparent text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          onClick={() => setOpen(true)}
          aria-label="Ampliar distribuição da carga"
          title="Ampliar distribuição da carga"
        >
          <Maximize2 size={15} aria-hidden="true" />
        </button>
      </div>

      <div className="relative mt-[14px] flex h-[clamp(174px,18.2cqw,265px)] items-center justify-center overflow-hidden">
        <ContainerArtwork
          stacks={stacks}
          totalCbm={totalCbm}
          selectedSku={selectedSku}
          focusedSku={hoveredLegendSku ?? focusedSku}
          highlightedKey={highlightedKey}
          onSelectSku={onSelectSku}
        />
      </div>

      {isEmpty ? (
        <p className="mt-2 text-center text-xs text-muted-foreground">
          Nenhum produto alocado neste embarque
        </p>
      ) : (
        <div
          className="containerLegend flex min-h-[56px] flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 pt-3"
          role="group"
          aria-label="Distribuição por SKU"
        >
          {segments.map((segment, index) => {
            const selected = selectedSku === segment.sku;
            const active = activeSelectionKey === segment.key;
            const dimmed = activeSelectionKey != null && !active;
            const color = segmentDisplayColor(segment, index);

            return (
              <button
                key={`${segment.key}-${index}`}
                type="button"
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-0 px-[7px] py-1 text-xs transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
                  active || selected
                    ? "bg-muted text-foreground"
                    : "bg-transparent text-muted-foreground"
                }`}
                style={{ opacity: dimmed ? 0.45 : 1 }}
                data-stack={index}
                data-sku={segment.sku}
                aria-pressed={selected}
                title={segment.name || segment.sku}
                onPointerEnter={() => setHoveredLegendSku(segment.sku)}
                onPointerLeave={() =>
                  setHoveredLegendSku((current) =>
                    current === segment.sku ? null : current,
                  )
                }
                onFocus={() => setHoveredLegendSku(segment.sku)}
                onBlur={() =>
                  setHoveredLegendSku((current) =>
                    current === segment.sku ? null : current,
                  )
                }
                onClick={() => toggleSku(segment.sku)}
              >
                <i
                  className="h-dot inline-block size-[9px] shrink-0 rounded-[3px]"
                  style={{ background: color }}
                  aria-hidden="true"
                />
                <b className="font-medium text-foreground">{segment.sku}</b>
                <span>{formatSharePct(segment.sharePct)}</span>
              </button>
            );
          })}
        </div>
      )}

      <ImportContainerLoadDialog
        open={open}
        onOpenChange={setOpen}
        title="Distribuição da carga"
        segments={segments}
        totalCbm={totalCbm}
      />
    </section>
  );
}

export function ImportContainerMiniArtwork({
  segments,
  totalCbm,
  className,
  focusedSku,
  highlightedKey,
}: ImportContainerMiniArtworkProps): JSX.Element {
  const stacks = useMemo(() => buildBoxStacks(segments), [segments]);

  return (
    <div className={className}>
      <ContainerArtwork
        stacks={stacks}
        totalCbm={totalCbm}
        focusedSku={focusedSku}
        highlightedKey={highlightedKey}
      />
    </div>
  );
}
