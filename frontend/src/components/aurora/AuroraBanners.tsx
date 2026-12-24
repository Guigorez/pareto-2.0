"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";
import styles from "./AuroraBanners.module.css";
import "./aurora-tokens.css";

export type AuroraBannerVariant =
  | "porto"
  | "vendas"
  | "sop"
  | "operacoes"
  | "financeiro"
  | "marketing"
  | "colaboracao";

const VARIANT_SEED: Record<AuroraBannerVariant, number> = {
  porto: 4928,
  vendas: 1171,
  sop: 8823,
  operacoes: 3314,
  financeiro: 6605,
  marketing: 4470,
  colaboracao: 9042,
};

function seeded(seed: number) {
  let state = seed % 2147483647;
  if (state <= 0) state += 2147483646;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

const ink = "var(--aurora-edge)";
const amber = "var(--aurora-amber)";

function Crane({
  x,
  y,
  scale = 1,
  color = ink,
}: {
  x: number;
  y: number;
  scale?: number;
  color?: string;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} fill="none" stroke={color} strokeLinejoin="round">
      <path d="M-22 159 -14 5H-6L19 159M-13 56 28 159M8 129H-20L5 64" strokeWidth={4.6} />
      <path d="M-10 6 -132 54H64L-10 6M-10 8 -78 54M2 152 40 68" strokeWidth={1.25} />
      <path d="M-144 54H66V59H-134ZM-22 144H32V150H-22Z" fill={color} stroke="none" />
      <path d="M-137 51H58M-124 62H39M-10 0V-6M-90 61V108M-76 61V108M-25 67H25M-20 76H10" strokeWidth={1} />
      <path d="M-100 108H-67V112H-100ZM-90 60H-75V65H-90ZM-15 0H-6V7H-15ZM24 43H55V55H24ZM34 59H60V69H34Z" fill={color} stroke="none" />
      <path d="M-17 1H-8M-124 55H-18M25 44H43" stroke={amber} strokeWidth={1.8} />
      <circle cx={-10} cy={-6} r={2.1} fill="#ff8751" stroke="none" />
    </g>
  );
}

function House({
  x,
  y,
  width = 46,
  height = 34,
  wall = "#b56662",
  roof = "#4a3755",
  windows = [10, 26],
}: {
  x: number;
  y: number;
  width?: number;
  height?: number;
  wall?: string;
  roof?: string;
  windows?: number[];
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d={`M0 ${height}V9L${width / 2} 0L${width} 9V${height}Z`} fill={wall} />
      <path d={`M-4 9L${width / 2} 0L${width + 4} 9`} stroke={roof} strokeWidth={6} fill="none" />
      <rect x={width / 2 - 6} y={height - 11} width={12} height={11} fill="#3a2b44" />
      {windows.map((wx) => (
        <rect key={wx} x={wx} y={14} width={8} height={8} fill={amber} opacity={0.85} />
      ))}
    </g>
  );
}

function Pine({ x, y, height = 40, color = "#473556" }: { x: number; y: number; height?: number; color?: string }) {
  const w = height * 0.32;
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d={`M0 -${height}L${w} 0H-${w}Z`} fill={color} />
      <path d={`M0 -${height * 0.72}L${w * 0.82} ${-height * 0.22}H-${w * 0.82}Z`} fill={color} />
      <path d={`M0 -${height * 0.42}L${w * 0.62} ${-height * 0.04}H-${w * 0.62}Z`} fill={color} />
    </g>
  );
}

function CableCar({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M-5 0H6M0 0V9L-4 12V17" stroke="#30253e" strokeWidth={3} fill="none" />
      <rect x={-16} y={14} rx={5} width={32} height={29} fill="#ee7048" />
      <path d="M-16 19H16V33H-16Z" fill="#3a3151" />
      <path d="M-14 20H3V31H-14Z" fill="#a88fa0" />
      <path d="M-6 19V33M4 19V33" stroke="#413154" strokeWidth={2} />
      <path d="M-15 35H13" stroke={amber} strokeWidth={3} />
    </g>
  );
}

function Ship({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  const colors = ["#b44f50", "#55395b", "#e88858", "#c06559", "#584064", "#7c506e", "#eb975a"];
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M0 0 44 4 56 12H318L330 2H388L368 34H58Z" fill="#382b4a" />
      <path d="M22 28H374L366 38H10Z" fill="#bc554e" />
      <path d="M14 38H362L356 46H20Z" fill="#653454" />
      <path d="M300 8V-26H322V-8H328V8Z" fill="#ffe2b6" />
      <path d="M316 8V-24H322V-6H327V8Z" fill="#82617b" />
      <path d="M310 -26H334V-21H310Z" fill="#352939" />
      <path d="M310 2H330V8H310Z" fill="#e9693e" />
      {[0, 1, 2, 3].map((row) =>
        [0, 1, 2, 3, 4].map((col) => (
          <rect
            key={`${row}-${col}`}
            x={62 + col * 43}
            y={12 - row * 11}
            width={40}
            height={9}
            fill={colors[(row * 5 + col * 3) % colors.length]}
          />
        )),
      )}
      <path d="M60 30H360" stroke="#ffb67d" strokeWidth={1.4} opacity={0.8} />
    </g>
  );
}

function Birds() {
  return (
    <g fill="none" stroke="var(--aurora-bird)" strokeLinecap="round" strokeLinejoin="round">
      <path d="M583 79q9 1 13 8 2-8 13-11M535 112q6 0 9 4 3-6 9-6" strokeWidth={2.5} />
      <path d="M621 59q6-1 9 3 2-4 9-5M647 98q5 0 8 4 2-4 7-5M843 64q6 0 9 4 2-5 8-5M868 47q4 0 6 3 2-4 6-5" strokeWidth={1.9} />
      <path d="M569 131q4 0 6 3 1-3 5-3M793 78q4 0 5 2 1-3 6-3" strokeWidth={1.4} />
    </g>
  );
}

/**
 * Paisagens do litoral Aurora, inspiradas nas gravuras de
 * `prototipos/pareto-desktop/porto.js` e `setores/paisagens.js`.
 *
 * As cores vêm dos tokens (`--aurora-sky-*`, `--aurora-sea*`), então a mesma
 * cena troca de clima no tema escuro. Sol, lua e estrelas fazem crossfade
 * suave via CSS.
 */
export function AuroraBanners({
  variant = "porto",
  className,
  title,
  grain = true,
}: {
  variant?: AuroraBannerVariant;
  className?: string;
  title?: string;
  grain?: boolean;
}) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, "") || "scene";
  const id = (name: string) => `aurora-${uid}-${name}`;
  const rand = seeded(VARIANT_SEED[variant]);

  const stars = Array.from({ length: 58 }, () => ({
    x: 120 + rand() * 960,
    y: rand() * 190,
    r: 0.6 + rand() * 0.9,
    o: 0.45 + rand() * 0.55,
  }));

  const ripples = Array.from({ length: 78 }, () => ({
    x: 60 + rand() * 1080,
    y: 220 + rand() * 74,
    w: 4 + rand() * 52,
    h: 1 + rand() * 1.6,
    fill: ["#684571", "#ffdfa3", "#523b74", "#fde0bb"][Math.floor(rand() * 4)],
  }));

  return (
    <div className={cn(styles.frame, className)} data-aurora-banner={variant}>
      <svg
        className={styles.scene}
        viewBox="0 0 1160 300"
        preserveAspectRatio="xMidYMax slice"
        role={title ? "img" : "presentation"}
        aria-hidden={title ? undefined : true}
        aria-label={title}
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id={id("sky")} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--aurora-sky-top)" />
            <stop offset="34%" stopColor="var(--aurora-sky-mid)" />
            <stop offset="75%" stopColor="var(--aurora-sky-horizon)" />
            <stop offset="100%" stopColor="var(--aurora-sky-glow)" />
          </linearGradient>
          <linearGradient id={id("sea")} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--aurora-sea1)" />
            <stop offset="34%" stopColor="var(--aurora-sea2)" />
            <stop offset="100%" stopColor="var(--aurora-sea3)" />
          </linearGradient>
          <linearGradient id={id("mist")} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--aurora-haze)" stopOpacity="0.98" />
            <stop offset="36%" stopColor="var(--aurora-haze)" stopOpacity="0.7" />
            <stop offset="70%" stopColor="var(--aurora-haze)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={id("cliff")} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#694364" />
            <stop offset="100%" stopColor="#b76970" />
          </linearGradient>
          <radialGradient id={id("aureole")}>
            <stop stopColor="#fff191" />
            <stop offset="32%" stopColor="#ffbb62" stopOpacity="0.92" />
            <stop offset="70%" stopColor="#ff9554" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#ff8569" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={id("moonlight")}>
            <stop stopColor="#fcf1d6" stopOpacity="0.7" />
            <stop offset="60%" stopColor="#c9b5fb" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#eabfff" stopOpacity="0" />
          </radialGradient>
          <filter id={id("grain")} x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.76" numOctaves="3" stitchTiles="stitch" />
            <feColorMatrix type="saturate" values="0" />
          </filter>
        </defs>

        <rect width="1160" height="300" fill={`url(#${id("sky")})`} />

        <g className={styles.starlight}>
          <g className={styles.starfield}>
            {stars.map((star, index) => (
              <circle key={index} cx={star.x} cy={star.y} r={star.r} fill="#fff5e5" opacity={star.o} />
            ))}
          </g>
        </g>

        <g className={styles.daylight}>
          <ellipse className={styles.sunGlow} cx="737" cy="151" rx="365" ry="230" fill={`url(#${id("aureole")})`} />
          <circle cx="737" cy="141" r="50" fill="#fff5bf" />
        </g>

        <g className={styles.starlight}>
          <g className={styles.moon}>
            <circle cx="738" cy="104" r="155" fill={`url(#${id("moonlight")})`} />
            <path d="M747 57a39 39 0 1 0 29 59 42 42 0 0 1-29-59Z" fill="#fff3cb" />
          </g>
        </g>

        {/* Nuvens altas */}
        <g className={styles.wisps} fill="#ffdac0" opacity={0.55}>
          <path d="M455 61h159l-35-3-14-4-18 1-8-2-25 3-10 3-18-1Z" />
          <path d="M578 83h95l-13-2-17 1-11-4-8 2-23 1Z" />
          <path d="M825 107l44-6 7-4 29-2 9-4 20-1 18-6 25 2 45-2 8-4 22-2 48 10 18 4 40 1v5Z" />
        </g>

        {/* Serra ao fundo */}
        <g className={styles.hills}>
          <path
            d="M0 148 351 126 421 90 457 100 502 129 529 130 568 144 616 130 650 157 688 158 747 185 798 179 831 154 844 157 869 142 881 143 959 96 1044 153 1087 138 1160 91V300H0Z"
            fill="#bd7888"
            opacity={0.45}
          />
          <path
            d="M0 179 438 144 549 158 583 160 630 166 707 191 763 193 785 181 820 171 864 166 886 150 943 147 993 131 1024 116 1055 117 1121 154 1160 132V300H0Z"
            fill="#a15f7c"
            opacity={0.55}
          />
          <path
            d="M0 146 313 96 358 107 380 125 431 134 464 146 495 143 569 179 608 185 625 182 701 211 749 211 824 189 870 187 952 150 1022 166 1103 130 1137 132 1160 124V300H0Z"
            fill={`url(#${id("cliff")})`}
            opacity={0.9}
          />
          <path
            d="M0 137 263 120 306 158 409 168 477 191 522 190 574 198 625 218 917 211 992 183 1028 179 1080 164 1128 164 1160 147V300H0Z"
            fill="#684462"
          />
        </g>

        <SeaRipples ripples={ripples} id={id} />

        {variant === "porto" && <PortoScene />}
        {variant === "vendas" && <VendasScene rand={rand} />}
        {variant === "sop" && <SopScene rand={rand} />}
        {variant === "operacoes" && <OperacoesScene rand={rand} />}
        {variant === "financeiro" && <FinanceiroScene rand={rand} />}
        {variant === "marketing" && <MarketingScene />}
        {variant === "colaboracao" && <ColaboracaoScene rand={rand} />}

        <g className={styles.birds}>
          <Birds />
        </g>

        <rect width="1160" height="300" fill={`url(#${id("mist")})`} opacity={0.35} />
        {grain && (
          <rect
            width="1160"
            height="300"
            filter={`url(#${id("grain")})`}
            opacity={0.16}
            style={{ mixBlendMode: "soft-light" }}
          />
        )}
      </svg>
    </div>
  );
}

function SeaRipples({
  ripples,
  id,
}: {
  ripples: { x: number; y: number; w: number; h: number; fill: string }[];
  id: (name: string) => string;
}) {
  return (
    <>
      <rect y={215} width="1160" height={85} fill={`url(#${id("sea")})`} />
      <g className={styles.ripples}>
        {ripples.map((ripple, index) => (
          <rect
            key={index}
            x={ripple.x}
            y={ripple.y}
            width={ripple.w}
            height={ripple.h}
            fill={ripple.fill}
            opacity={0.55}
          />
        ))}
      </g>
    </>
  );
}

function PortoScene() {
  return (
    <g>
      <Crane x={981} y={118} scale={0.62} color="#774966" />
      <Crane x={1058} y={76} scale={0.94} color="#513651" />
      <Crane x={1145} y={22} scale={1.34} color="#392944" />
      <path
        d="M946 211h33v-12h15v10h15v-14h17v12h7v-11h21v-16h10v8h23v13h7v-18h43v14h43v37H970l-8-13h-16Z"
        fill={ink}
      />
      <g className={styles.ship}>
        <Ship x={598} y={236} scale={0.92} />
      </g>
      {Array.from({ length: 18 }, (_, index) => (
        <rect key={index} x={968 + index * 10} y={213 + (index % 3) * 3} width={4} height={2} fill={amber} opacity={0.7} />
      ))}
    </g>
  );
}

function VendasScene({ rand }: { rand: () => number }) {
  const houses = Array.from({ length: 7 }, (_, index) => ({
    x: 300 + index * 74 + rand() * 8,
    y: 176 - (index % 3) * 8,
    width: 44 + rand() * 12,
    height: 32 + rand() * 16,
  }));
  return (
    <g>
      <g className={styles.pines}>
        {Array.from({ length: 16 }, (_, index) => (
          <Pine key={index} x={280 + index * 18} y={188 - (index % 4) * 5} height={20 + rand() * 22} color="#58426c" />
        ))}
      </g>
      <path d="M222 205H1160V300H222Z" fill="#423450" opacity={0.85} />
      {houses.map((house, index) => (
        <House key={index} {...house} />
      ))}
      <path d="M270 216H1080" stroke="#c08a84" strokeWidth={2} strokeDasharray="41 28" opacity={0.7} />
      <g transform="translate(760 226)">
        <path d="M0 0H150L140 14H8Z" fill="#3a2b44" />
        <path d="M66 -2V-44H70V-2" stroke="#3a2b44" strokeWidth={3} />
        <path d="M70 -44 132 -30 70 -18Z" fill="#ffcd9f" />
        <path d="M70 -24 10 -14 70 -4Z" fill="#e88366" />
      </g>
      {[0, 1, 2].map((index) => (
        <circle key={index} cx={540 + index * 26} cy={232} r={3} fill={amber} />
      ))}
    </g>
  );
}

function SopScene({ rand }: { rand: () => number }) {
  return (
    <g>
      <path d="M290 92Q504 132 800 -12M290 101Q504 141 800 -1" stroke="#423253" strokeWidth={1.75} fill="none" />
      <path d="M671 130 682 28H691L705 120M660 33 704 22M676 96 694 62 682 33 680 65 697 90" stroke="#30283e" fill="none" strokeWidth={5} />
      <g className={styles.pines}>
        {Array.from({ length: 26 }, (_, index) => (
          <Pine
            key={index}
            x={560 + index * 22}
            y={196 - (index % 5) * 7}
            height={26 + rand() * 38}
            color="#473556"
          />
        ))}
      </g>
      <path d="M322 205 442 186 455 192 555 176 615 162 680 130 760 113V300H322Z" fill="#302940" />
      <g className={styles.cableCar}>
        <CableCar x={427} y={103} scale={0.58} />
      </g>
      <g className={styles.cableCar}>
        <CableCar x={548} y={78} scale={0.77} />
      </g>
      <g className={styles.cableCar}>
        <CableCar x={629} y={49} scale={1.05} />
      </g>
      <g className={styles.cableCar}>
        <CableCar x={756} y={14} scale={0.9} />
      </g>
    </g>
  );
}

function OperacoesScene({ rand }: { rand: () => number }) {
  const crates = ["#914365", "#334160", "#b4544b", "#f09662", "#236d78", "#73354c"];
  return (
    <g>
      <Crane x={720} y={120} scale={0.85} color="#553957" />
      <Crane x={782} y={112} scale={1.1} color="#4a3453" />
      <g className={styles.ship}>
        <Ship x={300} y={210} scale={0.85} />
      </g>
      <g>
        {Array.from({ length: 20 }, (_, index) => (
          <rect
            key={index}
            x={880 + (index % 10) * 26}
            y={214 - Math.floor(index / 10) * 14}
            width={22}
            height={12}
            fill={crates[index % crates.length]}
            opacity={0.9}
          />
        ))}
      </g>
      <path d="M860 226H1160V300H860Z" fill="#3a2a49" />
      {Array.from({ length: 10 }, (_, index) => (
        <rect key={index} x={872 + index * 28} y={232 + rand() * 6} width={12} height={3} fill={amber} opacity={0.55} />
      ))}
    </g>
  );
}

function FinanceiroScene({ rand }: { rand: () => number }) {
  return (
    <g>
      <g>
        {Array.from({ length: 34 }, (_, index) => {
          const x = 250 + index * 26;
          const height = (x < 470 ? 30 : x < 640 ? 46 : 62) + rand() * 46;
          const width = 18 + (index % 3) * 4;
          return (
            <g key={index} transform={`translate(${x} ${214 - height})`}>
              <rect width={width} height={height} fill={["#9c5774", "#794e77", "#583d67", "#996383"][index % 4]} />
              <rect width={4} height={height} fill="#efa086" opacity={0.55} />
              {Array.from({ length: Math.floor((height - 8) / 10) }, (_, row) => (
                <rect key={row} x={6} y={6 + row * 10} width={9} height={3} fill={amber} opacity={0.65} />
              ))}
            </g>
          );
        })}
      </g>
      <path d="M240 149Q541 109 830 104" stroke="#412e51" strokeWidth={6} fill="none" />
      <path d="M240 149Q541 109 830 104" stroke={amber} strokeDasharray="2 7" strokeWidth={2} fill="none" opacity={0.8} />
      <g opacity={0.5}>
        {Array.from({ length: 26 }, (_, index) => (
          <rect key={index} x={560 + rand() * 260} y={222 + rand() * 50} width={8 + rand() * 34} height={1.6} fill={index % 2 ? amber : "#523452"} />
        ))}
      </g>
    </g>
  );
}

function MarketingScene() {
  return (
    <g>
      <path d="M200 208H1160V300H200Z" fill="#3f3150" />
      {[0, 1, 2].map((index) => (
        <g key={index} transform={`translate(${430 + index * 96} ${150 - index * 12})`}>
          <path d="M-9 15 41-5 104 13V109H-9Z" fill="#b56662" />
          <path d="M43-5 110 10V110H43Z" fill="#70475e" />
          <path d="M-14 15 40-7 116 11" stroke="#4a3755" strokeWidth={6} fill="none" />
          <path d="M-3 30H73" stroke={amber} strokeWidth={10} strokeDasharray="5 3" />
          <path d="M-2 92V50H35V92Z" fill="#47304b" />
        </g>
      ))}
      <path d="M250 74Q500 130 900 24" stroke="#423253" strokeWidth={1.6} fill="none" />
      {[0, 1, 2, 3, 4, 5, 6].map((index) => (
        <path
          key={index}
          d={`M${300 + index * 80} ${index % 2 ? 92 : 100}l16 24h-32Z`}
          fill={index % 2 ? "#ee7048" : "#ffcd9f"}
          opacity={0.9}
        />
      ))}
      <g className={styles.ship}>
        <Ship x={640} y={232} scale={0.6} />
      </g>
      <path d="M250 226H1100" stroke="#c08a84" strokeWidth={2} strokeDasharray="30 22" opacity={0.55} />
    </g>
  );
}

function ColaboracaoScene({ rand }: { rand: () => number }) {
  return (
    <g>
      <g className={styles.pines}>
        {Array.from({ length: 12 }, (_, index) => (
          <Pine key={index} x={250 + index * 26} y={196 - (index % 3) * 6} height={22 + rand() * 30} color="#453553" />
        ))}
      </g>
      {[0, 1, 2, 3, 4].map((index) => (
        <House
          key={index}
          x={370 + index * 82}
          y={182 - (index % 2) * 6}
          width={42 + (index % 3) * 6}
          height={34 + (index % 2) * 8}
          windows={[10, 26]}
        />
      ))}
      <path d="M320 226H1100V300H320Z" fill="#3a2b44" opacity={0.8} />
      <g transform="translate(560 236)">
        <path d="M0 0H190L176 18H14Z" fill="#4a3552" />
        <path d="M40 0V-26M150 0V-26" stroke="#35283f" strokeWidth={4} />
        <path d="M34-26H156" stroke="#35283f" strokeWidth={4} />
        {[0, 1, 2, 3, 4].map((index) => (
          <circle key={index} cx={50 + index * 24} cy={-28} r={3} fill={amber} />
        ))}
      </g>
      {[0, 1].map((index) => (
        <g key={index} transform={`translate(${880 + index * 120} ${248 - index * 8})`}>
          <path d="M0 0H70L62 12H8Z" fill="#5c3b58" />
          <path d="M34 0V-28" stroke="#3a2b44" strokeWidth={2.5} />
          <path d="M35-28 66-18 35-10Z" fill="#ffcd9f" />
        </g>
      ))}
    </g>
  );
}
