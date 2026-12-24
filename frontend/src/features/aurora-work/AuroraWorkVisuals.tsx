"use client";

import { memo, useId, useMemo } from "react";
import { cn } from "@/lib/utils";
import { useAuroraFocusTimer } from "./focus-session-store";
import styles from "./AuroraWorkBanner.module.css";

/* --------------------------------------------------------------------------
 * 1. FocusDeskIllustration
 * Exact port of the flip-clock desk SVG from
 * `prototipos/pareto-desktop/trabalho/mesa.js`
 * (potted plant, flip clock displaying `timeLabel`, steaming coffee mug,
 * sunrise/night window with mountains and birds).
 * -------------------------------------------------------------------------- */

export interface FocusDeskIllustrationProps {
  /** Clock readout formatted as `"MM:SS"` (default `"25:00"`). */
  timeLabel?: string;
  /** When true, the flip clock subscribes to the live focus timer itself. */
  liveFocusTime?: boolean;
  /** Idle label shown by the live clock when no focus session is active. */
  fallbackTimeLabel?: string;
  /** Highlights the active focus state (subtle colon glow and steam drift). */
  running?: boolean;
  className?: string;
}

const DESK_STALKS: ReadonlyArray<{
  x: number;
  y: number;
  angle: number;
  size: number;
  color: string;
}> = [
  { x: 86, y: 144, angle: -63, size: 0.96, color: "#327468" },
  { x: 84, y: 145, angle: -33, size: 1.33, color: "#398575" },
  { x: 86, y: 145, angle: -9, size: 1.52, color: "#275565" },
  { x: 82, y: 144, angle: 31, size: 1.19, color: "#327162" },
  { x: 81, y: 146, angle: 59, size: 0.91, color: "#4a9b70" },
  { x: 84, y: 146, angle: 19, size: 1.08, color: "#59975b" },
  { x: 84, y: 146, angle: -38, size: 0.84, color: "#68ad7e" },
];

const DESK_STARS = Array.from({ length: 52 }, (_, i) => ({
  cx: 17 + ((i * 73) % 476),
  cy: 7 + ((i * 19) % 62),
  r: 0.6 + (i % 3) * 0.3,
}));

const DESK_RIPPLES = Array.from({ length: 26 }, (_, i) => ({
  x: (i * 71) % 475,
  y: 126 + ((i * 21) % 23),
  w: (i % 4) * 6 + 7,
  darkTone: i % 3 === 0,
}));

const DESK_TREES = Array.from({ length: 11 }, (_, i) => {
  const h = 33 + ((i * 17) % 55);
  return `M${411 + i * 9} 129l10 -${h} 10 ${h}Z`;
});

function splitTimeLabel(timeLabel: string): [string, string] {
  const parts = timeLabel.split(":");
  if (parts.length >= 2) {
    return [parts[0].trim() || "25", parts[1].trim() || "00"];
  }
  return [timeLabel.slice(0, 2) || "25", "00"];
}

function FlipClockDigits({ minutes, seconds }: { minutes: string; seconds: string }) {
  return (
    <g
      fill="#fff2cd"
      fontFamily="var(--font-sans), Geist, Segoe UI, sans-serif"
      fontWeight="590"
      fontSize="65"
      letterSpacing="-3.4"
      transform="translate(0 -9)"
      style={{ fontVariantNumeric: "tabular-nums" }}
    >
      <text x="201" y="175" textAnchor="middle">
        {minutes}
      </text>
      <text x="304" y="175" textAnchor="middle">
        {seconds}
      </text>
    </g>
  );
}

const FocusLiveTimeDigits = memo(function FocusLiveTimeDigits({
  fallbackLabel,
}: {
  fallbackLabel: string;
}) {
  const { formattedTime, hasSession } = useAuroraFocusTimer();
  const [minutes, seconds] = splitTimeLabel(hasSession ? formattedTime : fallbackLabel);
  return <FlipClockDigits minutes={minutes} seconds={seconds} />;
});

export const FocusDeskIllustration = memo(function FocusDeskIllustration({
  timeLabel = "25:00",
  liveFocusTime = false,
  fallbackTimeLabel = "25:00",
  running = false,
  className,
}: FocusDeskIllustrationProps) {
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const ids = {
    skyDay: `${rawId}-sky-day`,
    skyNight: `${rawId}-sky-night`,
    tableDay: `${rawId}-table-day`,
    tableNight: `${rawId}-table-night`,
    mug: `${rawId}-mug`,
    caseGrad: `${rawId}-case`,
    sun: `${rawId}-sun`,
    fade: `${rawId}-fade`,
  };
  const [minutes, seconds] = splitTimeLabel(timeLabel);

  return (
    <svg
      viewBox="0 0 500 235"
      className={cn(
        "block w-full h-auto select-none",
        styles.deskScene,
        running && styles.deskRunning,
        className,
      )}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={ids.skyDay} x2="0" y2="1">
          <stop stopColor="#ab9ddd" />
          <stop offset="0.45" stopColor="#ffa394" />
          <stop offset="0.83" stopColor="#ffdc9b" />
        </linearGradient>
        <linearGradient id={ids.skyNight} x2="0" y2="1">
          <stop stopColor="#26274f" />
          <stop offset="0.45" stopColor="#674779" />
          <stop offset="0.83" stopColor="#e08a79" />
        </linearGradient>
        <linearGradient id={ids.tableDay} x2="0" y2="1">
          <stop stopColor="#ce825d" />
          <stop offset="1" stopColor="#fbb27b" />
        </linearGradient>
        <linearGradient id={ids.tableNight} x2="0" y2="1">
          <stop stopColor="#755467" />
          <stop offset="1" stopColor="#45334f" />
        </linearGradient>
        <linearGradient id={ids.mug}>
          <stop stopColor="#f7aa75" />
          <stop offset="0.4" stopColor="#ffdb9b" />
          <stop offset="1" stopColor="#e48460" />
        </linearGradient>
        <linearGradient id={ids.caseGrad} x2="0.25" y2="1">
          <stop stopColor="#645373" />
          <stop offset="0.42" stopColor="#42354f" />
          <stop offset="1" stopColor="#261f38" />
        </linearGradient>
        <radialGradient id={ids.sun}>
          <stop stopColor="#ffee99" />
          <stop offset="1" stopColor="#ffbf84" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={ids.fade} x2="0" y2="1">
          <stop stopColor="#251d42" stopOpacity="0" />
          <stop offset="1" stopColor="#24142f" stopOpacity="0.24" />
        </linearGradient>
      </defs>

      {/* Sky */}
      <rect
        width="500"
        height="170"
        fill={`url(#${ids.skyDay})`}
        className="dark:hidden"
      />
      <rect
        width="500"
        height="170"
        fill={`url(#${ids.skyNight})`}
        className="hidden dark:block"
      />

      {/* Sun (day) vs Stars + Crescent Moon (night) */}
      <g className="dark:hidden">
        <ellipse
          cx="305"
          cy="63"
          rx="134"
          ry="91"
          fill={`url(#${ids.sun})`}
          className={styles.deskSunGlow}
        />
        <circle cx="305" cy="63" r="31" fill="#fff7cd" />
        <path
          d="M45 27h71l-14-3-18 1-16-5-11 3ZM244 70h98l-13-4-11 1-29-4-12 3-18-1ZM388 55h86l-19-8-30 4-10-2ZM119 63h53l-21-7-12 1Z"
          fill="#ffeace"
          opacity="0.64"
          className={styles.deskClouds}
        />
      </g>
      <g className="hidden dark:block">
        {DESK_STARS.map((star, idx) => (
          <circle
            key={idx}
            cx={star.cx}
            cy={star.cy}
            r={star.r}
            fill="#ffeec5"
            className={styles.deskStar}
          />
        ))}
        <path
          d="M326 24a24 24 0 1 0 23 38A23 23 0 0 1 326 24"
          fill="#fff5d5"
        />
        <path
          d="M45 27h71l-14-3-18 1-16-5-11 3ZM244 70h98l-13-4-11 1-29-4-12 3-18-1ZM388 55h86l-19-8-30 4-10-2ZM119 63h53l-21-7-12 1Z"
          fill="#ffeace"
          opacity="0.1"
          className={styles.deskClouds}
        />
      </g>

      {/* Distant mountain ridges */}
      <path
        d="M0 93L65 60L119 82L148 68L189 89L238 60L286 84L320 79L380 63L411 76L478 56L500 76V128H0Z"
        fill="#99647a"
        opacity="0.54"
        className="dark:hidden"
      />
      <path
        d="M0 93L65 60L119 82L148 68L189 89L238 60L286 84L320 79L380 63L411 76L478 56L500 76V128H0Z"
        fill="#3a324f"
        opacity="0.54"
        className="hidden dark:block"
      />

      <path
        d="M0 112L63 78L98 99L145 82L200 109L231 89L278 107L340 80L369 85L422 61L500 94V137H0Z"
        fill="#996589"
        className="dark:hidden"
      />
      <path
        d="M0 112L63 78L98 99L145 82L200 109L231 89L278 107L340 80L369 85L422 61L500 94V137H0Z"
        fill="#3e3864"
        className="hidden dark:block"
      />

      <path
        d="M0 101L43 86L157 124L199 100L238 115L288 102L327 107L387 90L423 96L500 73V145H0Z"
        fill="#55436a"
      />

      {/* Water & ripples */}
      <path d="M0 124H500V161H0Z" fill="#fdad86" className="dark:hidden" />
      <path
        d="M0 124H500V161H0Z"
        fill="#49436d"
        className="hidden dark:block"
      />
      <g opacity="0.6" className={cn("dark:hidden", styles.deskWater)}>
        {DESK_RIPPLES.map((r, idx) => (
          <rect
            key={idx}
            x={r.x}
            y={r.y}
            width={r.w}
            height="1.3"
            fill={r.darkTone ? "#3b2945" : "#fff2c8"}
          />
        ))}
      </g>
      <g
        opacity="0.6"
        className={cn("hidden dark:block", styles.deskWater)}
      >
        {DESK_RIPPLES.map((r, idx) => (
          <rect
            key={idx}
            x={r.x}
            y={r.y}
            width={r.w}
            height="1.3"
            fill={r.darkTone ? "#3b2945" : "#ffca80"}
          />
        ))}
      </g>

      {/* Birds */}
      <path
        d="M125 41q6-2 10 4 4-5 9-5M155 33q3 0 7 3 3-4 7-4M183 47q4-1 8 3 2-4 6-4"
        fill="none"
        stroke="#743f61"
        strokeWidth="1.65"
        className={cn("dark:hidden", styles.deskBirds)}
      />
      <path
        d="M125 41q6-2 10 4 4-5 9-5M155 33q3 0 7 3 3-4 7-4M183 47q4-1 8 3 2-4 6-4"
        fill="none"
        stroke="#cba8b9"
        strokeWidth="1.65"
        className={cn("hidden dark:block", styles.deskBirds)}
      />

      {/* Right treeline */}
      {DESK_TREES.map((d, idx) => (
        <path key={idx} d={d} fill="#392f50" />
      ))}

      {/* Window frames & curtains */}
      <path d="M47 0h18v155H47ZM371 0h14v155H371Z" fill="#63394e" />
      <path
        d="M60 0h7v155h-7ZM381 0h6v155h-6Z"
        fill="#eda375"
        className="dark:hidden"
      />
      <path
        d="M60 0h7v155h-7ZM381 0h6v155h-6Z"
        fill="#855060"
        className="hidden dark:block"
      />

      <path
        d="M0 0H48Q16 80 33 164H0ZM500 0H466Q493 76 462 153H500Z"
        fill="#be7377"
        className="dark:hidden"
      />
      <path
        d="M0 0H48Q16 80 33 164H0ZM500 0H466Q493 76 462 153H500Z"
        fill="#412f52"
        className="hidden dark:block"
      />
      <path
        d="M0 0h33L13 114H0ZM500 0h-20Q494 70 476 144H500Z"
        fill="#693f5f"
        opacity="0.45"
      />

      {/* Window sill & desk surface */}
      <rect y="141" width="500" height="14" fill="#693f54" />
      <rect y="141" width="500" height="3" fill="#ffc48c" />
      <rect
        y="154"
        width="500"
        height="81"
        fill={`url(#${ids.tableDay})`}
        className="dark:hidden"
      />
      <rect
        y="154"
        width="500"
        height="81"
        fill={`url(#${ids.tableNight})`}
        className="hidden dark:block"
      />
      <path
        d="M0 177H500M0 209H500M116 155L78 235M390 177L401 208"
        stroke="#7b454c"
        strokeWidth="1.1"
        opacity="0.5"
      />
      <path
        d="M138 154L33 235H142L254 154ZM260 154L174 235H285L370 154Z"
        fill="#ffdd8b"
        opacity="0.36"
        className="dark:hidden"
      />
      <path
        d="M138 154L33 235H142L254 154ZM260 154L174 235H285L370 154Z"
        fill="#ffdd8b"
        opacity="0.09"
        className="hidden dark:block"
      />

      {/* Cast shadows */}
      <g fill="#2b1e3a" opacity="0.36">
        <ellipse cx="247" cy="197" rx="149" ry="12" />
        <ellipse cx="75" cy="186" rx="58" ry="9" />
        <ellipse cx="416" cy="201" rx="58" ry="9" />
      </g>

      {/* Potted plant */}
      {DESK_STALKS.map((stalk, idx) => (
        <g
          key={idx}
          className={styles.deskLeaf}
          style={{ animationDelay: `${-0.7 * idx}s` }}
        >
          <g
            transform={`translate(${stalk.x} ${stalk.y}) rotate(${stalk.angle}) scale(${stalk.size})`}
          >
            <path
              d="M0 0Q-2-25 0-48"
              fill="none"
              stroke="#38695f"
              strokeWidth="2.3"
            />
            <path d="M0-27C-21-38-24-57 0-77Q24-56 0-27" fill={stalk.color} />
            <path
              d="M0-27L0-69"
              stroke="#c3d885"
              strokeWidth="1.2"
              opacity="0.78"
            />
          </g>
        </g>
      ))}
      <path d="M51 137H116L109 175Q91 185 61 178Z" fill="#b35250" />
      <path d="M51 137H95L92 181L61 178Z" fill="#e68459" />
      <rect x="47" y="129" width="74" height="13" rx="3" fill="#ffb36c" />
      <path
        d="M58 151h42M63 157h39"
        stroke="#ffca82"
        strokeWidth="2.4"
        opacity="0.66"
      />

      {/* Stacked notebooks */}
      <g transform="translate(12 182) rotate(-6)">
        <rect y="16" width="111" height="14" rx="3" fill="#534269" />
        <path d="M4 23h98" stroke="#f2d6aa" strokeWidth="8" />
        <rect x="13" y="2" width="106" height="16" rx="3" fill="#367880" />
        <path d="M18 10h96" stroke="#ffe9bf" strokeWidth="9" />
        <path d="M87 11h11v16l-5-4-6 4Z" fill="#e87568" />
      </g>

      {/* Flip clock */}
      <rect x="176" y="86" width="34" height="8" rx="3" fill="#f5ad7b" />
      <rect x="288" y="86" width="32" height="8" rx="3" fill="#eab187" />
      <path
        d="M162 194h28m119 0h28"
        stroke="#392842"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <rect
        x="137"
        y="91"
        width="226"
        height="102"
        rx="19"
        fill={`url(#${ids.caseGrad})`}
        stroke="#f0b097"
        strokeWidth="1.7"
      />
      <rect x="145" y="99" width="210" height="86" rx="13" fill="#241d35" />
      {[151, 255].map((x) => (
        <g key={x}>
          <rect x={x} y="105" width="94" height="74" rx="7" fill="#433751" />
          <path
            d={`M${x} 142h94v30q0 7-7 7h-80q-7 0-7-7Z`}
            fill="#372e4a"
          />
        </g>
      ))}
      {liveFocusTime ? (
        <FocusLiveTimeDigits fallbackLabel={fallbackTimeLabel} />
      ) : (
        <FlipClockDigits minutes={minutes} seconds={seconds} />
      )}
      <path d="M150 142H350" stroke="#191525" strokeWidth="2.1" opacity="0.8" />
      <g fill="#ffd78a" className={running ? styles.deskColonLive : undefined}>
        <circle cx="250" cy="134" r="2.7" />
        <circle cx="250" cy="150" r="2.7" />
      </g>
      <g fill="#ac7e78">
        <rect x="148" y="136" width="6" height="11" rx="1" />
        <rect x="346" y="136" width="6" height="11" rx="1" />
      </g>

      {/* Steaming coffee mug */}
      <path
        d="M435 147C478 133 468 185 433 181"
        fill="none"
        stroke="#ffc183"
        strokeWidth="10"
      />
      <path
        d="M380 139H443L439 186Q436 203 392 196Q383 195 383 183Z"
        fill={`url(#${ids.mug})`}
      />
      <ellipse cx="411.5" cy="139" rx="31.5" ry="8" fill="#fff1c2" />
      <ellipse cx="411.5" cy="140" rx="27.5" ry="5.3" fill="#673548" />
      <path
        d="M397 141Q411 135 424 141"
        fill="none"
        stroke="#d78b51"
        strokeWidth="2.4"
      />
      <path
        d="M403 122C389 110 413 106 402 89M417 124C406 111 431 99 417 85"
        stroke="#fff4dc"
        strokeWidth="3.5"
        strokeLinecap="round"
        opacity={running ? "0.95" : "0.78"}
        fill="none"
        className={styles.deskSteam}
      />
      <path d="M406 158a9 9 0 1 0 13 12a10 10 0 1 1-13-12" fill="#ae5e53" />

      {/* Bottom edge fade + pencil */}
      <rect y="204" width="500" height="31" fill={`url(#${ids.fade})`} />
      <g transform="translate(288 220) rotate(-6)">
        <path d="M0 3L14 0h68v6H14Z" fill="#ffc05b" />
        <path d="M14 5h65" stroke="#d06948" strokeWidth="2" />
        <path d="M80 3h7" stroke="#df727b" strokeWidth="6" />
        <path d="M-3 3l7-1v2Z" fill="#392343" />
      </g>
    </svg>
  );
});

/* --------------------------------------------------------------------------
 * 2. TaskCoverIllustration
 * Geometric/illustrated task cover cards ported from
 * `prototipos/pareto-desktop/trabalho/quadro.js` (`jobCover`).
 * -------------------------------------------------------------------------- */

export type TaskCoverVariant =
  | "sop"
  | "financeiro"
  | "importacoes"
  | "operacoes"
  | "comercial"
  | "marketing";

export interface TaskCoverIllustrationProps {
  variant: TaskCoverVariant;
  className?: string;
}

const BOX_COLORS: ReadonlyArray<readonly [string, string, string]> = [
  ["#d0bdfa", "#9978e2", "#6e51b3"],
  ["#ffdc9e", "#f1a75d", "#c06c45"],
  ["#a5e9da", "#56b6ae", "#367e88"],
  ["#ffc2c4", "#e88390", "#ad4f64"],
];

function IsometricParcel({
  x,
  y,
  scale,
  colors,
}: {
  x: number;
  y: number;
  scale: number;
  colors: readonly [string, string, string];
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M0 0L26-11L55 0L28 12Z" fill={colors[0]} />
      <path d="M0 0L28 12V39L0 27Z" fill={colors[1]} />
      <path d="M28 12L55 0V27L28 39Z" fill={colors[2]} />
      <path
        d="M11-5L40 7V16L46 13V4L17-7Z"
        fill="#fff4d0"
        opacity="0.8"
      />
      <path d="M5 15l12 5v7L5 22Z" fill="#fff2d5" />
    </g>
  );
}

function CoinStack({ x, y, count }: { x: number; y: number; count: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {Array.from({ length: count }, (_, i) => (
        <g key={i}>
          <ellipse cy={-i * 6} rx="22" ry="6.6" fill="#c66b3a" />
          <ellipse cy={-3 - i * 6} rx="22" ry="6.5" fill="#ffc669" />
          <path d={`M-16 ${1 - i * 6}h8`} stroke="#ffeb99" strokeWidth="2" />
        </g>
      ))}
      <ellipse cy={3 - count * 6} rx="15" ry="4.2" fill="#eea653" />
    </g>
  );
}

const SOP_POINTS: ReadonlyArray<readonly [number, number]> = [
  [187, 54],
  [215, 33],
  [247, 26],
  [268, 17],
  [291, 14],
];

const SHIP_CONTAINER_COLORS = ["#654078", "#b2515e", "#48858e", "#d96b57"];

export const TaskCoverIllustration = memo(function TaskCoverIllustration({
  variant,
  className,
}: TaskCoverIllustrationProps) {
  return (
    <svg
      viewBox="0 0 380 100"
      preserveAspectRatio="xMidYMid slice"
      className={cn(
        "block w-full h-full select-none",
        styles.coverScene,
        className,
      )}
      aria-hidden="true"
    >
      {variant === "sop" ? (
        <>
          <path fill="#e9dffa" d="M0 0H380V100H0Z" />
          <path d="M0 100L334 0H380V100Z" fill="#e0d5f5" />
          <ellipse cx="179" cy="86" rx="106" ry="9" fill="#d0bdeb" />
          {Array.from({ length: 6 }, (_, i) => (
            <rect
              key={i}
              x={184 + i * 20}
              y={27 + i * 9}
              height={56 - i * 9}
              width="13"
              rx="2"
              fill="#a587e0"
              className={styles.coverBar}
              style={{ animationDelay: `${60 + i * 45}ms` }}
            />
          ))}
          <path
            d="M187 54L215 33L247 26L268 17L291 14"
            fill="none"
            stroke="#7250c5"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          {SOP_POINTS.map(([cx, cy], idx) => (
            <circle
              key={idx}
              cx={cx}
              cy={cy}
              r="4"
              fill="#ffffff"
              stroke="#7250c5"
              strokeWidth="2"
            />
          ))}
          <g className={styles.coverBob} style={{ animationDelay: "-0.2s" }}>
            <IsometricParcel x={108} y={44} scale={1} colors={BOX_COLORS[2]} />
          </g>
          <g className={styles.coverBob} style={{ animationDelay: "-1.3s" }}>
            <IsometricParcel x={108} y={16} scale={1} colors={BOX_COLORS[1]} />
          </g>
          <g className={styles.coverBob} style={{ animationDelay: "-2.1s" }}>
            <IsometricParcel x={74} y={54} scale={0.86} colors={BOX_COLORS[0]} />
          </g>
          <g className={styles.coverBob} style={{ animationDelay: "-0.8s" }}>
            <IsometricParcel x={139} y={54} scale={0.95} colors={BOX_COLORS[1]} />
          </g>
        </>
      ) : null}

      {variant === "financeiro" ? (
        <>
          <path fill="#c4e8dc" d="M0 0H380V100H0Z" />
          <path
            fill="#aedbcf"
            d="M0 76L169 0H228L66 100H0ZM258 100L380 40V100Z"
          />
          <ellipse cx="184" cy="85" rx="115" ry="9" fill="#8acbc1" />
          <g className={styles.coverBob} style={{ animationDelay: "-0.8s" }}>
            <g transform="rotate(-9 158 52)">
              <path d="M99 19H210V81H99Z" fill="#309589" />
              <path
                d="M104 24H205V76H104Z"
                stroke="#94ddc5"
                strokeWidth="2"
                fill="none"
              />
              <circle cx="156" cy="50" r="19" fill="#80d7b1" />
              <text
                x="156"
                y="57"
                fontSize="20"
                textAnchor="middle"
                fill="#19776b"
                fontWeight="700"
              >
                $
              </text>
            </g>
          </g>
          <g className={styles.coverBob} style={{ animationDelay: "-2.4s" }}>
            <g transform="rotate(8 138 65)">
              <rect x="91" y="46" width="107" height="39" rx="5" fill="#513f7c" />
              <path d="M93 54H197V65H93Z" fill="#8067bc" />
              <path
                d="M101 74H143"
                stroke="#ffdc80"
                strokeWidth="4"
                strokeDasharray="7 3"
              />
            </g>
          </g>
          <g className={styles.coverBob} style={{ animationDelay: "-0.3s" }}>
            <CoinStack x={233} y={75} count={8} />
          </g>
          <g className={styles.coverBob} style={{ animationDelay: "-1.8s" }}>
            <CoinStack x={265} y={84} count={4} />
          </g>
          <g className={styles.coverBob} style={{ animationDelay: "-1.1s" }}>
            <CoinStack x={201} y={85} count={3} />
          </g>
        </>
      ) : null}

      {variant === "importacoes" ? (
        <>
          <path fill="#ffd3ae" d="M0 0H380V100H0Z" />
          <circle
            cx="223"
            cy="49"
            r="39"
            fill="#fff4c3"
            className={styles.coverPulse}
          />
          <path
            d="M0 63L32 36L83 52L127 42L166 61L223 52L249 62L297 31L351 54L380 39V100H0Z"
            fill="#cf8690"
          />
          <path d="M0 70H380V100H0Z" fill="#7cb1c4" />
          <path
            d="M0 100L96 76L168 79L258 75L380 86V100Z"
            fill="#5c84a7"
          />
          <g className={styles.coverBob} style={{ animationDelay: "-1.2s" }}>
            {Array.from({ length: 12 }, (_, i) => (
              <rect
                key={i}
                x={96 + (i % 6) * 22}
                y={41 + Math.floor(i / 6) * 11}
                width="21"
                height="10"
                fill={SHIP_CONTAINER_COLORS[i % SHIP_CONTAINER_COLORS.length]}
              />
            ))}
          </g>
          <path
            d="M235 65V29H253V65Z"
            fill="#fff6ce"
            className={styles.coverPulse}
            style={{ animationDelay: "-1.6s" }}
          />
          <path
            d="M231 32h27M235 40h18M244 30V15"
            stroke="#4b395c"
            strokeWidth="4"
          />
          <path
            d="M72 60H107L115 64H254L259 57H285L267 82H93Z"
            fill="#3b2f50"
          />
          <path d="M88 76H272L267 82H93Z" fill="#ec7653" />
          <path
            d="M67 86H217M218 90H290M52 81H84"
            stroke="#ffe3bd"
            strokeWidth="2"
            strokeDasharray="35 3 12 6"
          />
        </>
      ) : null}

      {variant === "operacoes" ? (
        <>
          <path fill="#f7e7f0" d="M0 0H380V100H0Z" />
          <path d="M0 100L280 0H380V100Z" fill="#eed6e4" />
          <ellipse cx="192" cy="86" rx="116" ry="9" fill="#d9b4cb" />
          <g className={styles.coverBob} style={{ animationDelay: "-0.5s" }}>
            <IsometricParcel x={144} y={40} scale={1.06} colors={BOX_COLORS[3]} />
          </g>
          <g className={styles.coverBob} style={{ animationDelay: "-1.6s" }}>
            <IsometricParcel x={144} y={12} scale={1.02} colors={BOX_COLORS[1]} />
          </g>
          <g className={styles.coverBob} style={{ animationDelay: "-2.3s" }}>
            <IsometricParcel x={100} y={50} scale={0.92} colors={BOX_COLORS[2]} />
          </g>
          <g className={styles.coverBob} style={{ animationDelay: "-0.9s" }}>
            <IsometricParcel x={188} y={50} scale={0.94} colors={BOX_COLORS[0]} />
          </g>
          <g className={styles.coverBob} style={{ animationDelay: "-1.9s" }}>
            <g transform="translate(262 24)">
              <rect width="46" height="54" rx="7" fill="#ffffff" stroke="#c889ae" strokeWidth="2" />
              <path d="M11 17l5 5 11-11" fill="none" stroke="#309589" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M11 33h24M11 42h17" stroke="#b987a7" strokeWidth="3" strokeLinecap="round" />
            </g>
          </g>
        </>
      ) : null}

      {variant === "comercial" ? (
        <>
          <path fill="#fff0de" d="M0 0H380V100H0Z" />
          <path d="M0 100L310 0H380V100Z" fill="#ffe2c6" />
          <ellipse cx="190" cy="86" rx="114" ry="9" fill="#f0c8a8" />
          {[
            { x: 108, y: 58, h: 26, fill: "#d0bdfa" },
            { x: 136, y: 48, h: 36, fill: "#b698f0" },
            { x: 164, y: 38, h: 46, fill: "#9978e2" },
            { x: 192, y: 26, h: 58, fill: "#7753d9" },
            { x: 220, y: 18, h: 66, fill: "#5a3ab5" },
          ].map((bar, idx) => (
            <rect
              key={idx}
              x={bar.x}
              y={bar.y}
              width="20"
              height={bar.h}
              rx="4"
              fill={bar.fill}
              className={styles.coverBar}
              style={{ animationDelay: `${60 + idx * 55}ms` }}
            />
          ))}
          <g className={styles.coverBob} style={{ animationDelay: "-0.7s" }}>
            <path
              d="M118 46L146 37L174 28L202 19L230 12"
              fill="none"
              stroke="#e87a53"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="230" cy="12" r="5" fill="#fff5d6" stroke="#e87a53" strokeWidth="2.5" />
          </g>
          <g className={styles.coverBob} style={{ animationDelay: "-1.8s" }}>
            <g transform="translate(268 38)">
              <rect width="38" height="38" rx="10" fill="#118366" />
              <path
                d="M11 23l5-5 4 4 8-9"
                fill="none"
                stroke="#e6f6ef"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          </g>
        </>
      ) : null}

      {variant === "marketing" ? (
        <>
          <path fill="#ffebea" d="M0 0H380V100H0Z" />
          <path d="M0 78L190 0H265L80 100H0ZM260 100L380 34V100Z" fill="#ffd9d6" />
          <ellipse cx="192" cy="86" rx="112" ry="9" fill="#ebb9b9" />
          {/* Campaign bars */}
          {[
            { x: 214, y: 54, h: 28, fill: "#f2a58c" },
            { x: 238, y: 40, h: 42, fill: "#ed8a67" },
            { x: 262, y: 26, h: 56, fill: "#d66858" },
          ].map((bar, idx) => (
            <rect
              key={idx}
              x={bar.x}
              y={bar.y}
              width="17"
              height={bar.h}
              rx="3.5"
              fill={bar.fill}
              className={styles.coverBar}
              style={{ animationDelay: `${80 + idx * 60}ms` }}
            />
          ))}
          {/* Megaphone */}
          <g className={styles.coverSway} style={{ animationDelay: "-1.4s" }}>
            <g transform="translate(106 24) rotate(-10)">
              <path d="M10 26L56 10V52L10 36Z" fill="#7753d9" />
              <path d="M56 10L64 8V54L56 52Z" fill="#ffca7a" />
              <rect x="0" y="24" width="12" height="14" rx="4" fill="#4c357c" />
              <path d="M14 37L20 55H29L22 39Z" fill="#4c357c" />
              <path
                d="M72 20L84 14M74 31H88M72 42L84 48"
                stroke="#ed8a67"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
            </g>
          </g>
        </>
      ) : null}
    </svg>
  );
});

/* --------------------------------------------------------------------------
 * 3. FocusPortNightScene
 * Exact fullscreen starry night port SVG ported from
 * `prototipos/pareto-desktop/porto.js` (`porto(true)` + immersion palette).
 * Uses a deterministic PRNG (`seed = 4928`) so SSR and hydration match 100%.
 * -------------------------------------------------------------------------- */

export interface FocusPortNightSceneProps {
  className?: string;
}

interface PortGeometry {
  zenithStars: Array<{ cx: number; cy: number; r: number; opacity: number }>;
  lowerStars: Array<{ cx: number; cy: number; r: number }>;
  wispLines: Array<{ x: number; y: number; w: number }>;
  ridges: string[];
  cityBuildings: Array<{ x: number; y: number; w: number; h: number }>;
  cityWindows: Array<{ x: number; y: number; w: number }>;
  ripples: Array<{ x: number; y: number; w: number; h: number; fill: string }>;
  moonRipples: Array<{ x: number; y: number; w: number; h: number }>;
  pierWindows: Array<{ x: number; y: number; w: number }>;
  shipContainers: Array<{ x: number; y: number; color: string }>;
  shipWaterMarks: Array<{ x: number; y: number; w: number; h: number }>;
}

function buildPortNightGeometry(): PortGeometry {
  let seed = 4928;
  const random = (n: number) => {
    seed = (seed * 16807) % 2147483647;
    return Math.floor((seed / 2147483647) * n);
  };

  const ridgePath = (points: Array<[number, number]>, jitter = 3) => {
    let d = `M${points[0][0]} 230`;
    for (let i = 1; i < points.length; i++) {
      const [a, b] = points[i - 1];
      const [x, y] = points[i];
      for (let j = a; j < x; j += 3) {
        d += `L${j} ${Math.round(b + ((y - b) * (j - a)) / (x - a)) + random(jitter)}`;
      }
    }
    return `${d}L${points[points.length - 1][0]} 230Z`;
  };

  const zenithStars = Array.from({ length: 125 }, () => ({
    cx: 150 + random(1010),
    cy: -random(320),
    r: Number(`0.${2 + random(7)}`),
    opacity: Number(`0.${3 + random(7)}`),
  }));

  const lowerStars = Array.from({ length: 82 }, () => ({
    cx: 390 + random(780),
    cy: random(162),
    r: Number(`0.${4 + random(6)}`),
  }));

  const wispLines = Array.from({ length: 20 }, () => ({
    x: 433 + random(630),
    y: 30 + random(119),
    w: 18 + random(72),
  }));

  const ridges = [
    ridgePath(
      [
        [0, 127],
        [351, 126],
        [421, 90],
        [457, 100],
        [502, 129],
        [529, 130],
        [568, 144],
        [616, 130],
        [650, 157],
        [688, 158],
        [747, 185],
        [798, 179],
        [831, 154],
        [844, 157],
        [869, 142],
        [881, 143],
        [959, 96],
        [971, 104],
        [992, 99],
        [1044, 153],
        [1087, 138],
        [1160, 91],
      ],
      3,
    ),
    ridgePath(
      [
        [0, 179],
        [438, 144],
        [549, 158],
        [572, 164],
        [583, 160],
        [630, 166],
        [707, 191],
        [763, 193],
        [785, 181],
        [820, 171],
        [864, 166],
        [886, 150],
        [916, 154],
        [943, 147],
        [993, 131],
        [1024, 116],
        [1039, 120],
        [1055, 117],
        [1121, 154],
        [1160, 132],
      ],
      3,
    ),
    ridgePath(
      [
        [0, 146],
        [313, 96],
        [358, 107],
        [380, 125],
        [431, 134],
        [464, 146],
        [495, 143],
        [569, 179],
        [608, 185],
        [625, 182],
        [701, 211],
        [749, 211],
        [824, 189],
        [870, 187],
        [952, 150],
        [963, 153],
        [1022, 166],
        [1103, 130],
        [1137, 132],
        [1160, 124],
      ],
      4,
    ),
    ridgePath(
      [
        [0, 137],
        [263, 120],
        [306, 158],
        [409, 168],
        [477, 191],
        [506, 195],
        [522, 190],
        [549, 193],
        [574, 198],
        [625, 218],
        [917, 211],
        [992, 183],
        [1028, 179],
        [1080, 164],
        [1128, 164],
        [1160, 147],
      ],
      4,
    ),
  ];

  const cityBuildings = Array.from({ length: 63 }, (_, i) => ({
    x: 462 + i * 3,
    y: 211 - random(13),
    w: 3 + random(4),
    h: 23,
  }));

  const cityWindows = Array.from({ length: 35 }, () => ({
    x: 467 + random(166),
    y: 203 + random(9),
    w: 1 + random(3),
  }));

  const ripplePalette = ["#6845714f", "#ffdfa359", "#523b742d", "#fde0bb8a"];
  const ripples = Array.from({ length: 159 }, () => ({
    x: 211 + random(940),
    y: 216 + random(82),
    w: 3 + random(58),
    h: 1 + random(2),
    fill: ripplePalette[random(4)],
  }));

  const moonRipples = Array.from({ length: 52 }, () => ({
    x: 650 + random(133),
    y: 216 + random(82),
    w: 4 + random(40),
    h: 1 + random(2),
  }));

  const pierWindows = Array.from({ length: 20 }, () => ({
    x: 968 + random(193),
    y: 213 + random(7),
    w: 2 + random(6),
  }));

  const containerPalette = [
    "#b44f50",
    "#55395b",
    "#e88858",
    "#c06559",
    "#584064",
    "#7c506e",
    "#eb975a",
  ];
  const shipContainers: Array<{ x: number; y: number; color: string }> = [];
  [2, 2, 3, 3, 2, 3, 2].forEach((rows, colIdx) => {
    for (let j = 0; j < rows; j++) {
      shipContainers.push({
        x: 673 + 27 * colIdx,
        y: 225 - j * 13,
        color: containerPalette[random(containerPalette.length)],
      });
    }
  });

  const shipWaterMarks = Array.from({ length: 32 }, () => ({
    x: 662 + random(264),
    y: 251 + random(21),
    w: random(29) + 6,
    h: 1 + random(2),
  }));

  return {
    zenithStars,
    lowerStars,
    wispLines,
    ridges,
    cityBuildings,
    cityWindows,
    ripples,
    moonRipples,
    pierWindows,
    shipContainers,
    shipWaterMarks,
  };
}

function PortCrane({
  x,
  y,
  scale,
  color,
}: {
  x: number;
  y: number;
  scale: number;
  color: string;
}) {
  return (
    <g
      transform={`translate(${x} ${y}) scale(${scale})`}
      fill={color}
      stroke={color}
      strokeLinejoin="round"
    >
      <path
        d="M-22 159 -14 5H-6L19 159M-13 56 28 159M8 129H-20L5 64"
        fill="none"
        strokeWidth="4.6"
      />
      <path
        d="M-10 6 -132 54H64L-10 6M-10 8 -78 54M2 152 40 68"
        fill="none"
        strokeWidth="1.25"
      />
      <path d="M-144 54H66V59H-134ZM-22 144H32V150H-22Z" />
      <path
        d="M-137 51H58M-124 62H39M-10 0V-6M-90 61V108M-76 61V108M-25 67H25M-20 76H10"
        fill="none"
        strokeWidth="1"
      />
      <path d="M-100 108H-67V112H-100ZM-90 60H-75V65H-90ZM-15 0H-6V7H-15ZM24 43H55V55H24ZM34 59H60V69H34Z" />
      <path
        d="M-18 16H-4M-18 18H-4M-22 24H-6M-22 26H-6M-90 48H-72M-125 51V56M-36 51V54"
        strokeWidth="1"
      />
      <path
        d="M-17 1H-8M-124 55H-18M25 44H43"
        fill="none"
        stroke="#ffa373"
        strokeWidth="1.5"
      />
      <circle cx="-10" cy="-6" r="2.1" fill="#ff8751" stroke="none" />
      {Array.from({ length: 6 }, (_, i) => (
        <rect
          key={i}
          x={28 + i * 4}
          y="46"
          width="2"
          height="3"
          fill="#ffbc8a"
          stroke="none"
        />
      ))}
    </g>
  );
}

const PORT_INK = "#342644";

export const FocusPortNightScene = memo(function FocusPortNightScene({ className }: FocusPortNightSceneProps) {
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const ids = {
    zenith: `${rawId}-zenith`,
    sky: `${rawId}-sky`,
    sea: `${rawId}-sea`,
    shipShadow: `${rawId}-ship-shadow`,
    cliff: `${rawId}-cliff`,
    moonlight: `${rawId}-moonlight`,
    grain: `${rawId}-grain`,
  };

  const geo = useMemo(() => buildPortNightGeometry(), []);

  return (
    <svg
      viewBox="150 -320 1010 620"
      preserveAspectRatio="xMidYMax slice"
      className={cn(
        "block w-full h-full pointer-events-none select-none",
        styles.portScene,
        className,
      )}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={ids.zenith} x2="0" y2="1">
          <stop offset="0" stopColor="#110f25" />
          <stop offset="1" stopColor="#292550" />
        </linearGradient>
        <linearGradient id={ids.sky} x2="0" y2="1">
          <stop offset="0" stopColor="#292550" />
          <stop offset="0.34" stopColor="#644161" />
          <stop offset="0.75" stopColor="#ef946f" />
          <stop offset="1" stopColor="#ffc292" />
        </linearGradient>
        <linearGradient id={ids.sea} x2="0" y2="1">
          <stop offset="0" stopColor="#f39878" />
          <stop offset="0.34" stopColor="#a96589" />
          <stop offset="1" stopColor="#322e5d" />
        </linearGradient>
        <linearGradient id={ids.shipShadow} x2="0" y2="1">
          <stop offset="0" stopColor="#2a183e" />
          <stop offset="1" stopColor="#61385b" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={ids.cliff} x2="0" y2="1">
          <stop offset="0" stopColor="#694364" />
          <stop offset="1" stopColor="#b76970" />
        </linearGradient>
        <radialGradient id={ids.moonlight}>
          <stop stopColor="#fcf1d6" stopOpacity="0.7" />
          <stop offset="0.6" stopColor="#c9b5fb" stopOpacity="0.16" />
          <stop offset="1" stopColor="#eabfff" stopOpacity="0" />
        </radialGradient>
        <filter id={ids.grain} x="0" y="0" width="100%" height="100%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.76"
            numOctaves="3"
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
      </defs>

      {/* Night zenith + twilight horizon */}
      <rect x="0" y="-320" width="1160" height="321" fill={`url(#${ids.zenith})`} />
      <rect x="0" y="0" width="1160" height="300" fill={`url(#${ids.sky})`} />

      {/* High night stars */}
      <g fill="#ece4ff" className={styles.portStarField}>
        {geo.zenithStars.map((star, idx) => (
          <circle
            key={idx}
            cx={star.cx}
            cy={star.cy}
            r={star.r}
            opacity={star.opacity}
          />
        ))}
      </g>

      {/* Crescent moon + moonlight halo + lower stars */}
      <g transform="translate(254 -192)">
        <circle
          cx="738"
          cy="104"
          r="155"
          fill={`url(#${ids.moonlight})`}
          className={styles.portMoonGlow}
        />
        <g className={styles.portStarField} style={{ animationDelay: "-2.4s" }}>
          {geo.lowerStars.map((star, idx) => (
            <circle key={idx} cx={star.cx} cy={star.cy} r={star.r} fill="#fff5e5" />
          ))}
        </g>
        <path
          d="M747 57a39 39 0 1 0 29 59 42 42 0 0 1-29-59Z"
          fill="#fff3cb"
        />
      </g>

      {/* Faint night clouds */}
      <g opacity="0.1" className={styles.portClouds}>
        <path
          fill="#ffdac0"
          d="M455 61h159l-35-3-14-4-18 1-8-2-25 3-10 3-18-1Z M578 83h95l-13-2-17 1-11-4-8 2-23 1Z M695 46h46l11-2 16-1 8-3 10 1 21-4 29 6 38 3Z M825 107l44-6 7-4 29-2 9-4 20-1 18-6 25 2 45-2 8-4 22-2 48 10 18 4 40 1v5Z"
        />
        <path
          fill="#ffe6b7"
          d="M632 125h106l-19-1-26-3-13-3-13 2Z M780 134h147l-36-6h-25l-20 3-10-1-18 2Z M989 29h145l-8-2-20-1-31-7-10 2-12 3-29 1Z"
        />
        {geo.wispLines.map((line, idx) => (
          <rect
            key={idx}
            x={line.x}
            y={line.y}
            width={line.w}
            height="1"
            fill="#fff4cf80"
          />
        ))}
      </g>

      {/* Distant mountains */}
      <g style={{ filter: "brightness(0.65) hue-rotate(-28deg)" }}>
        <path fill="#bd78887f" d={geo.ridges[0]} />
        <path fill="#a15f7c93" d={geo.ridges[1]} />
        <path fill={`url(#${ids.cliff})`} d={geo.ridges[2]} />
        <path fill="#684462" d={geo.ridges[3]} />
      </g>

      {/* Distant city skyline & warm lights */}
      <g fill="#59385c">
        {geo.cityBuildings.map((b, idx) => (
          <rect
            key={idx}
            x={b.x}
            y={b.y}
            width={b.w}
            height={b.h}
            fill="#79506a"
          />
        ))}
        <path d="M520 208v-25h4v-7h2v7h6v25h10v-21h9v21zM963 210v-23h2v-9h2v9h3v23Z" />
        <path d="M556 216v-34h1v34m-5-25h9v1h-9zM532 209v-17h4v17z" />
        <g className={styles.portLights} style={{ animationDelay: "-1.2s" }}>
          {geo.cityWindows.map((win, idx) => (
            <rect
              key={idx}
              x={win.x}
              y={win.y}
              width={win.w}
              height="1.5"
              fill="#ffb277"
            />
          ))}
        </g>
      </g>

      {/* Sea & shimmering water reflections */}
      <rect x="0" y="215" width="1160" height="85" fill={`url(#${ids.sea})`} />
      <g opacity="0.38" className={styles.portRipples}>
        {geo.ripples.map((r, idx) => (
          <rect
            key={idx}
            x={r.x}
            y={r.y}
            width={r.w}
            height={r.h}
            fill={r.fill}
          />
        ))}
        {geo.moonRipples.map((r, idx) => (
          <rect
            key={idx}
            x={r.x}
            y={r.y}
            width={r.w}
            height={r.h}
            fill="#ffebacbd"
          />
        ))}
      </g>

      {/* Port cranes & pier */}
      <PortCrane x={981} y={118} scale={0.62} color="#774966" />
      <PortCrane x={1058} y={76} scale={0.94} color="#513651" />
      <PortCrane x={1145} y={22} scale={1.34} color="#392944" />
      <path
        fill={PORT_INK}
        d="M946 211h33v-12h15v10h15v-14h17v12h7v-11h21v-16h10v8h23v13h7v-18h43v14h43v37H970l-8-13h-16Z"
      />
      <g className={styles.portLights} style={{ animationDelay: "-2.6s" }}>
        {geo.pierWindows.map((win, idx) => (
          <rect
            key={idx}
            x={win.x}
            y={win.y}
            width={win.w}
            height="2"
            fill="#ffb373"
          />
        ))}
      </g>
      <path
        fill="#50375c"
        opacity="0.58"
        d="m961 232 213-3v71h-83l-4-6 21-3-48-7 38-4-83-8 69-6-71-3 34-9-65-7 28-3-20-4 38-3Z"
      />

      {/* Container ship */}
      <g className={styles.portShip} style={{ filter: "brightness(0.78)" }}>
        <path d="M625 249h329l33 3-277 2Z" fill="#ffe7b6" />
        <path
          d="M645 215v-21h1v21m2-17h9v.8h-9M656 215v-9h2v9M890 173v-21h1.4v21m-6-14h13v1h-13m-2 4h14v1h-14m17 17v-26h1v26m-5-22h10v1h-10"
          fill={PORT_INK}
        />
        <path d="M913 215v-29h19v30" fill="#673a54" />
        <path d="M913 186h19v5h-19z" fill="#352939" />
        <path d="M913 192h19v8h-19z" fill="#e9693e" />
        <path d="M873 218v-43h-6v-7h44v7h-5v43" fill="#ffe2b6" />
        <path d="M892 168h19v7h-5v43h-13Z" fill="#82617b" />
        <path d="M868 169h41v4h-41zM872 166h36v2h-36z" fill={PORT_INK} />
        {Array.from({ length: 5 }, (_, i) => (
          <path
            key={i}
            fill="#56405a"
            d={`M871 ${178 + i * 8}h35v1h-35zM875 ${179 + i * 8}h3v2h-3zm7 0h3v2h-3zm7 0h3v2h-3z`}
          />
        ))}
        {geo.shipContainers.map((box, idx) => (
          <g key={idx} transform={`translate(${box.x} ${box.y})`}>
            <path fill={box.color} d="M0 0H26V-12H0Z" />
            <path fill="#20213c" opacity="0.5" d="M19 0H26V-12H19Z" />
            <path
              fill="none"
              stroke="#381e3c"
              strokeWidth="0.6"
              opacity="0.5"
              d="M2-1V-10M5-1V-10M8-1V-10M11-1V-10M14-1V-10M17-1V-10"
            />
            <path stroke="#ffb67d" strokeWidth="0.85" d="M0-11.6H19" />
          </g>
        ))}
        <path fill="#714063" d="M862 201h14v26h-14zm34 2h32v20h-32z" />
        <path stroke="#f7a170" d="M897 206h16m-16 5h6m-31-1h6m-4 4h6" />
        <path
          d="M615 212 671 215 684 221 882 221 886 213 944 213 933 240 921 249 658 249 637 239Z"
          fill={PORT_INK}
        />
        <path d="M615 212 645 216 664 241 646 241Z" fill="#5c3756" />
        <path
          d="M634 234 698 238 938 231 930 244 921 249 655 249Z"
          fill="#bc554e"
        />
        <path
          d="M641 238 715 242H932L918 250H656Z"
          fill="#653454"
        />
        <path
          d="M616 212 671 215 685 221H859M879 221h4l4-7h46M630 218h8"
          stroke="#fb9b6b"
          fill="none"
          strokeWidth="1.15"
        />
        <path
          d="M898 220h5m3 0h3m5 0h6m3 0h5M665 222h9"
          stroke="#ffca8d"
          strokeWidth="1.6"
        />
        <path
          d="M660 250 633 247 614 249H581L622 251H869L950 249Z"
          fill="#ffd190"
        />
        <path
          opacity="0.45"
          d="M640 251 680 277 669 300H937L929 275 946 251Z"
          fill={`url(#${ids.shipShadow})`}
        />
        {geo.shipWaterMarks.map((mark, idx) => (
          <rect
            key={idx}
            x={mark.x}
            y={mark.y}
            width={mark.w}
            height={mark.h}
            fill="#52335480"
          />
        ))}
      </g>

      {/* Subtle atmospheric grain */}
      <rect
        width="1160"
        y="-320"
        height="620"
        filter={`url(#${ids.grain})`}
        opacity="0.18"
        style={{ mixBlendMode: "soft-light" }}
      />
    </svg>
  );
});
