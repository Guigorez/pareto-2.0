"use client";

import { Fragment, memo, useId, useState, type JSX, type ReactNode } from "react";
import { ChevronRight, Factory, Info, Maximize2, Ship, X } from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import styles from "./importacoes-aurora.module.css";

export interface ImportPortShipSvgProps {
  title: string;
  factoryName?: string | null;
  onOpenFactory?: () => void;
  originPort?: string | null;
  destinationPort?: string | null;
  etdLabel: string;
  etaLabel: string;
  transitDays: number | null;
  containerLabel?: string;
  onOpenLoadDistribution?: () => void;
  onViewVoyage?: () => void;
}

type Coord = [number, number, number?];
type BlockColors = readonly [string, string, string];

const PORT_SHIP_STYLES = `
  .import-port-ship,
  .import-port-crane,
  .import-port-birds,
  .import-port-birds path,
  .import-port-foam,
  .import-port-beacon {
    transform-box: fill-box;
  }
  .import-port-ship {
    transform-origin: 50% 88%;
  }
  .import-port-crane {
    transform-origin: 50% 100%;
  }
  .import-port-birds {
    transform-origin: 50% 50%;
  }
  .import-port-birds path {
    transform-origin: 50% 50%;
  }
  .import-port-foam {
    transform-origin: 50% 50%;
  }
  .import-port-beacon {
    transform-origin: 50% 50%;
  }
  @media (prefers-reduced-motion: no-preference) {
    .import-port-ripples {
      animation: import-port-ripple-drift 13s ease-in-out infinite alternate;
    }
    .import-port-ripples-b {
      animation-duration: 17s;
      animation-direction: alternate-reverse;
      animation-delay: -4s;
    }
    .import-port-ship {
      animation: import-port-bob 7.6s cubic-bezier(0.37, 0, 0.63, 1) infinite;
    }
    .import-port-crane {
      animation: import-port-crane-sway 10.5s ease-in-out infinite;
    }
    .import-port-birds {
      animation: import-port-birds-glide 19s ease-in-out infinite alternate;
    }
    .import-port-birds path {
      animation: import-port-wing 3.6s ease-in-out infinite;
    }
    .import-port-birds path:nth-child(2) {
      animation-delay: -1.2s;
    }
    .import-port-birds path:nth-child(3) {
      animation-delay: -2.4s;
    }
    .import-port-foam {
      animation: import-port-foam-shift 8.8s ease-in-out infinite alternate;
    }
    .import-port-beacon {
      animation: import-port-beacon-pulse 4.4s ease-in-out infinite;
    }
  }
  @keyframes import-port-ripple-drift {
    from {
      transform: translate(-4px, 0.5px);
      opacity: 0.72;
    }
    to {
      transform: translate(4px, -0.5px);
      opacity: 0.96;
    }
  }
  @keyframes import-port-bob {
    0%, 100% {
      transform: translateY(0) rotate(0deg);
    }
    22% {
      transform: translateY(-1.4px) rotate(-0.42deg);
    }
    48% {
      transform: translateY(0.5px) rotate(0.12deg);
    }
    74% {
      transform: translateY(-0.7px) rotate(0.34deg);
    }
  }
  @keyframes import-port-crane-sway {
    0%, 100% {
      transform: rotate(-0.12deg);
    }
    50% {
      transform: rotate(0.48deg);
    }
  }
  @keyframes import-port-birds-glide {
    from {
      transform: translate(-5px, 2px) rotate(-1.5deg);
    }
    to {
      transform: translate(10px, -4px) rotate(1.5deg);
    }
  }
  @keyframes import-port-wing {
    0%, 100% {
      transform: rotate(-1.5deg) scaleY(1);
    }
    50% {
      transform: rotate(2deg) scaleY(0.82);
    }
  }
  @keyframes import-port-foam-shift {
    from {
      transform: translateX(-5px) scaleX(0.98);
      opacity: 0.55;
    }
    to {
      transform: translateX(5px) scaleX(1.03);
      opacity: 0.82;
    }
  }
  @keyframes import-port-beacon-pulse {
    0%, 100% {
      opacity: 0.2;
      transform: scale(0.9);
    }
    50% {
      opacity: 0.5;
      transform: scale(1.16);
    }
  }
`;

function rep(count: number, render: (index: number) => ReactNode): ReactNode {
  return Array.from({ length: count }, (_, index) => (
    <Fragment key={index}>{render(index)}</Fragment>
  ));
}

const pt = (x: number, y: number, z = 0): [number, number] => [
  Number((50 + x + 0.78 * y).toFixed(2)),
  Number((153 - 0.28 * x + 0.49 * y - z).toFixed(2)),
];

const points = (ps: readonly Coord[]): string =>
  ps.map(([x, y, z = 0]) => pt(x, y, z)).join(" ");

const face = (color: string, ...ps: Coord[]): JSX.Element => (
  <polygon fill={color} points={points(ps)} />
);

const line = (color: string, width: number, ...ps: Coord[]): JSX.Element => (
  <polyline
    points={points(ps)}
    stroke={color}
    fill="none"
    strokeWidth={width}
    strokeLinejoin="round"
  />
);

const lid = (
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  color: string
): JSX.Element => face(color, [x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z]);

function block(
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  [a, b, t]: BlockColors
): JSX.Element {
  return (
    <>
      {face(a, [x, y, z], [x, y + d, z], [x, y + d, z + h], [x, y, z + h])}
      {face(b, [x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h])}
      {lid(x, y, z + h, w, d, t)}
    </>
  );
}

const cargo: readonly BlockColors[] = [
  ["#ad493b", "#ea6545", "#ffa56d"],
  ["#305476", "#447098", "#86b0c4"],
  ["#ba7035", "#f49a36", "#ffd26f"],
  ["#196261", "#268a86", "#70c6b6"],
  ["#79475a", "#a65468", "#df8380"],
  ["#a3928d", "#eee5cd", "#fff5db"],
];
const cabin: BlockColors = ["#9dacb7", "#eee2c9", "#fff7e3"];
const navy: BlockColors = ["#222c49", "#2c4162", "#506584"];
const orange: BlockColors = ["#af4a30", "#ed6a31", "#ffb449"];

function container(x: number, y: number, z: number, k: number): JSX.Element {
  return (
    <>
      {block(x, y, z, 43, 18.5, 16, cargo[((k % cargo.length) + cargo.length) % cargo.length])}
      <g opacity="0.21">
        {rep(9, (i) =>
          line(
            "#282442",
            1.5,
            [x + 3 + 4.5 * i, y + 18.6, z + 2],
            [x + 3 + 4.5 * i, y + 18.6, z + 14]
          )
        )}
        {line("#fff", 1.3, [x, y + 3, z + 2], [x, y + 3, z + 14], [x, y + 14, z + 14], [x, y + 14, z + 2])}
      </g>
    </>
  );
}

function crane(x: number, delay = 0): JSX.Element {
  const steel = "#65394a";
  const gold = "#ff9a40";
  return (
    <g className="import-port-crane" style={{ animationDelay: `${delay}s` }}>
      {[0, 38].map((j) => {
        const a = x - j;
        return (
          <Fragment key={j}>
            {line(steel, 10, [a, -43, 15], [a, -13, 96], [a, 2, 15])}
            {line("#ec5f32", 6, [a, -43, 15], [a, -13, 96], [a, 2, 15])}
            {line(steel, 2, [a, -43, 47], [a, 5, 47], [a, -38, 20])}
            {line("#82484b", 2, [a, -80, 95], [a, -13, 124], [a, 85, 96])}
            {line(gold, 4, [a, -13, 80], [a, -13, 124])}
          </Fragment>
        );
      })}
      {block(x - 43, -80, 88, 48, 159, 8, orange)}
      {rep(10, (i) =>
        line(
          "#ffe4a0",
          2,
          [x - 43, -78 + 15 * i, 94],
          [x - 43, -73 + 15 * i, 89],
          [x - 43, -64 + 15 * i, 94]
        )
      )}
      {lid(x - 38, -76, 97, 37, 151, "#813942")}
      {block(x - 37, -56, 97, 34, 32, 14, cabin)}
      {block(x - 43, 34, 79, 15, 18, 10, navy)}
      {line(steel, 1.5, [x - 34, 64, 88], [x - 34, 64, 63], [x, 64, 63], [x, 64, 88])}
      {block(x - 39, 55, 57, 42, 17, 6, navy)}
      {container(x - 40, 55, 41, 2)}
    </g>
  );
}

const hull: readonly Coord[] = [
  [-48, 127, 0],
  [-32, 199, 0],
  [0, 210, 0],
  [334, 210, 0],
  [379, 192, 0],
  [407, 162, 0],
  [366, 117, 0],
  [0, 112, 0],
];

const lift = (p: Coord, z: number): Coord => [p[0], p[1], z];

function edge(z: number, h: number, colors: readonly string[]): ReactNode {
  return hull.slice(0, 5).map((p, i) => {
    const next = hull[i + 1];
    return (
      <Fragment key={i}>
        {face(
          colors[i],
          lift(p, z),
          lift(next, z),
          lift(next, z + h),
          lift(p, z + h)
        )}
      </Fragment>
    );
  });
}

const PortShipArtwork = memo(function PortShipArtwork({ gradientId }: { gradientId: string }): JSX.Element {
  const land = (
    <>
      {lid(-200, -430, 13, 1150, 431, "#cec6b8")}
      {face("#75667c", [-200, 1, 0], [900, 1, 0], [900, 1, 13], [-200, 1, 13])}
      {lid(-180, -101, 14, 1050, 39, "#868598")}
      {rep(25, (i) => lid(32 * i - 80, -83, 14, 17, 2, "#f9ecd1"))}
      {rep(14, (i) => block(i * 46, -154, 14, 44, 44, 31, i % 3 ? cabin : navy))}
      {rep(17, (i) => block(-44 + i * 40, -1, 0, 7, 3, 15, navy))}
      {rep(11, (i) => container(-60 + 46 * i, -50, 14, (i * 5 + 2) % 6))}
      {rep(3, (i) => container(80 + 46 * i, -50, 31, i))}
      {block(173, -82, 15, 56, 17, 12, navy)}
      {block(215, -82, 20, 16, 17, 13, cabin)}
      {container(171, -82, 19, 0)}
      {crane(256, 0)}
      {crane(56, -3.2)}
    </>
  );

  const ship = (
    <>
      {face("#12627786", ...hull.map(([x, y]): Coord => [x - 9, y + 8]))}
      {line("#cdfff4", 5, [-89, 222], [-34, 208], [0, 215], [340, 215], [383, 198], [412, 162], [386, 134])}
      {edge(0, 8, ["#a43843", "#c93c38", "#ea5b42", "#d4493a", "#b73c37"])}
      {edge(8, 29, ["#20253f", "#232c45", "#263252", "#293958", "#314266"])}
      {face("#53637a", ...hull.map((p) => lift(p, 37)))}
      {line("#ffd399", 2, ...hull.map((p) => lift(p, 37)))}
      <text
        transform={`matrix(1 -0.28 0 1 ${pt(86, 210, 16).join(" ")})`}
        fill="#fff7d5"
        fontSize="15"
        fontWeight="700"
        letterSpacing="5"
      >
        PARETO
      </text>
      {rep(7, (i) =>
        line("#ffbd64", 2, [247 + i * 12, 210, 28], [252 + i * 12, 210, 28])
      )}
      {block(328, 146, 37, 27, 41, 9, navy)}
      {block(344, 160, 46, 4, 4, 27, cabin)}
      {line("#31334c", 1, [321, 190, 37], [347, 163, 73], [388, 162, 37])}
      {rep(5, (row) =>
        rep(6, (col) => {
          const tiers =
            [2, 3, 2, 3, 3, 2][col] - (row === 4 && col % 3 === 1 ? 1 : 0);
          return rep(tiers, (h) =>
            container(
              48 + 46 * (5 - col),
              115 + 19 * row,
              38 + h * 16.4,
              row * 2 + col * 5 + h * (1 + (col % 3))
            )
          );
        })
      )}
      {block(-15, 123, 37, 43, 72, 33, cabin)}
      {block(-6, 119, 70, 28, 81, 22, cabin)}
      {rep(4, (i) => line("#35455b", 3, [-12, 195, 46 + i * 6], [25, 195, 46 + i * 6]))}
      {block(-10, 116, 91, 36, 88, 8, navy)}
      {block(-12, 115, 99, 40, 90, 3, cabin)}
      {block(-30, 142, 40, 15, 34, 42, orange)}
      {block(-30, 142, 82, 15, 34, 6, navy)}
      {block(4, 158, 102, 4, 4, 26, cabin)}
      {line("#293352", 2, [-2, 143, 119], [-2, 174, 119])}
    </>
  );

  const shore = (
    <>
      <path
        d="M431 322L500 292 552 284 566 270 588 266 620 238 687 201V322Z"
        fill="#426777"
      />
      <path
        d="M461 322L517 288 572 273 578 264 618 242 684 211V322Z"
        fill="#7b946a"
      />
      {rep(9, (i) => (
        <path
          d={`M${500 + 23 * i} ${301 - 9 * i}l13 -31 12 30`}
          fill={i % 2 ? "#2f6358" : "#274c50"}
        />
      ))}
      <g transform="translate(609 268)">
        <ellipse rx="24" ry="10" fill="#4d6860" />
        <path d="M-16 0L-10 -62H10L16 0Q-2 8 -16 0Z" fill="#ffefd3" />
        <path d="M-14 -15Q0 -11 14 -15L12 -34Q0 -30 -12 -34Z" fill="#db5439" />
        <path d="M-15 -60H15V-65H-15ZM-10 -65V-80L0 -90 10 -80V-65Z" fill="#30324c" />
        <path d="M-7 -68V-78H7V-68Z" fill="#ffcf73" />
        <circle className="import-port-beacon" cy="-73" r="18" fill="#ffedb5" opacity="0.29" />
        <path fill="#423048" opacity="0.24" d="M0 -62H10L16 0 6 3Z" />
      </g>
    </>
  );

  return (
    <svg
      className="port-model"
      viewBox="0 0 680 312"
      role="img"
      aria-label="Porto em miniatura com cargueiro, guindastes e farol"
    >
      <defs>
        <linearGradient id={gradientId} x2="0.4" y2="1">
          <stop stopColor="#61bfc2" />
          <stop offset="1" stopColor="#a4dfcf" />
        </linearGradient>
      </defs>
      <style>{PORT_SHIP_STYLES}</style>
      <rect width="680" height="312" fill={`url(#${gradientId})`} />
      <g className="import-port-ripples">
        {rep(138, (i) =>
          i % 2 === 0 ? (
            <path
              d={`M${(i * 157) % 683} ${(i * 67) % 315}l${7 + (i % 31)} ${-2 - (i % 8)}`}
              fill="none"
              stroke={i % 2 ? "#197e90" : "#e4fff2"}
              strokeLinecap="round"
              strokeWidth={1 + (i % 3)}
              opacity="0.32"
            />
          ) : null,
        )}
      </g>
      <g className="import-port-ripples import-port-ripples-b">
        {rep(138, (i) =>
          i % 2 === 1 ? (
            <path
              d={`M${(i * 157) % 683} ${(i * 67) % 315}l${7 + (i % 31)} ${-2 - (i % 8)}`}
              fill="none"
              stroke={i % 2 ? "#197e90" : "#e4fff2"}
              strokeLinecap="round"
              strokeWidth={1 + (i % 3)}
              opacity="0.32"
            />
          ) : null,
        )}
      </g>
      {land}
      <g className="import-port-ship">{ship}</g>
      {shore}
      <path
        className="import-port-foam"
        d="M-9 211Q12 219 90 219M0 304L129 265M-8 309L86 286"
        stroke="#e3fff9"
        strokeWidth="4"
        strokeLinecap="round"
        fill="none"
        opacity="0.69"
      />
      <g className="import-port-birds">
        {[
          [518, 175],
          [487, 198],
          [553, 189],
        ].map(([x, y]) => (
          <path
            key={`${x}-${y}`}
            d={`M${x} ${y}q10 -3 13 4 2 -8 11 -9`}
            stroke="#fff"
            strokeWidth="3"
            fill="none"
            strokeLinecap="round"
          />
        ))}
      </g>
    </svg>
  );
});

export function ImportPortShipSvg({
  title,
  factoryName,
  onOpenFactory,
  originPort,
  destinationPort,
  etdLabel,
  etaLabel,
  transitDays,
  containerLabel,
  onOpenLoadDistribution,
  onViewVoyage,
}: ImportPortShipSvgProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const gradientId = `lagoon-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <section className="min-w-0">
      <div className="flex items-start justify-between gap-3">
        <h2 className="m-0 min-w-0 text-[15px] leading-[1.32] font-semibold tracking-[-0.02em]">
          {title}
        </h2>
        {factoryName ? (
          <button
            type="button"
            onClick={onOpenFactory}
            className="inline-flex max-w-[46%] shrink-0 cursor-pointer items-center gap-1.5 text-right text-[12.5px] tracking-[-0.012em] text-muted-foreground transition-colors hover:text-foreground"
          >
            <Factory size={15} aria-hidden="true" className="shrink-0" />
            <span className="truncate">{factoryName}</span>
            <ChevronRight size={13} aria-hidden="true" className="shrink-0" />
          </button>
        ) : null}
      </div>

      <div className={`${styles.portStage} relative mt-[14px] mb-[17px] overflow-hidden rounded-[14px]`}>
        <PortShipArtwork gradientId={gradientId} />
        <button
          type="button"
          className={styles.portExpandBtn}
          onClick={() => setOpen(true)}
          aria-label="Ampliar ilustração do porto"
        >
          <Maximize2 size={15} aria-hidden="true" />
        </button>
      </div>

      <div className={`${styles.portTimeline} grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 px-0.5 sm:gap-4`}>
        <span className="grid gap-1">
          <b className="text-[15px] font-semibold tracking-[-0.02em]">
            {originPort || "Origem"}
          </b>
          <small className="text-xs whitespace-nowrap text-muted-foreground">
            ETD · {etdLabel}
          </small>
        </span>

        <span className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
          <span className="relative min-w-4 flex-1 border-b border-dashed border-border">
            <i
              className="absolute -top-[3px] left-0 size-[7px] rounded-full"
              style={{ background: "var(--aurora-purple, #7753d9)" }}
            />
          </span>
          <span className="inline-flex items-center gap-1.5 px-1 whitespace-nowrap text-xs text-[var(--aurora-muted)]">
            <Ship size={15} aria-hidden="true" />
            {transitDays != null ? `${transitDays} dias` : "—"}
          </span>
          <span className="relative min-w-4 flex-1 border-b border-dashed border-border">
            <i
              className="absolute -top-[3px] right-0 size-[7px] rounded-full"
              style={{ background: "var(--aurora-green, #2aa7a0)" }}
            />
          </span>
        </span>

        <span className="grid gap-1 text-right">
          <b className="text-[15px] font-semibold tracking-[-0.02em]">
            {destinationPort || "Destino"}
          </b>
          <small className="text-xs whitespace-nowrap text-muted-foreground">
            ETA · {etaLabel}
          </small>
        </span>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          className="max-w-[min(860px,calc(100vw-2rem))] rounded-2xl p-4 sm:p-6"
        >
          <div className="flex items-start justify-between gap-3">
            <DialogTitle className="min-w-0 text-[15px] leading-[1.32] font-semibold tracking-[-0.02em]">
              {containerLabel || title}
              {originPort ? ` · ${originPort}` : ""}
            </DialogTitle>
            <DialogClose
              aria-label="Fechar"
              className="-mt-1 -mr-1 inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-muted-foreground opacity-70 transition-opacity hover:opacity-100 focus-visible:ring-1 focus-visible:ring-ring focus:outline-none"
            >
              <X size={16} aria-hidden="true" />
            </DialogClose>
          </div>
          <DialogDescription className="sr-only">
            Ilustração ampliada do navio porta-contêineres no porto.
          </DialogDescription>
          <div className="overflow-hidden rounded-[14px]">
            <PortShipArtwork gradientId={`${gradientId}-dialog`} />
          </div>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Info size={14} aria-hidden="true" className="shrink-0" />
            <span>
              Ilustração da operação. A quantidade de caixas e a posição do navio são ilustrativas.
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 pt-1">
            {onOpenLoadDistribution ? (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenLoadDistribution();
                }}
                className="cursor-pointer rounded-lg border border-border bg-background px-3.5 py-2 text-[13px] font-medium hover:bg-muted"
              >
                Distribuição da carga
              </button>
            ) : null}
            {onViewVoyage ? (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onViewVoyage();
                }}
                className="cursor-pointer rounded-lg bg-[#7753d9] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#6842c2]"
              >
                Ver embarque
              </button>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
