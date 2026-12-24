"use client";

import Image from "next/image";
import { useSyncExternalStore } from "react";
import { isDesktopRuntime } from "@/features/desktop/runtime";
import { cn } from "@/lib/utils";
import "./aurora-tokens.css";

export type AuroraProduct = "aurora" | "nala";
export type AuroraBrandVariant = "full" | "short" | "icon";
export type AuroraBrandSurface = "light" | "dark" | "auto";

type BrandAsset = {
  light: string;
  dark: string;
  width: number;
  height: number;
  label: string;
};

const BRAND_ASSETS: Record<AuroraProduct, Record<AuroraBrandVariant, BrandAsset>> = {
  aurora: {
    full: {
      light: "/logos/aurora/assinatura-claro.svg",
      dark: "/logos/aurora/assinatura-escuro.svg",
      width: 565,
      height: 100,
      label: "Pareto Aurora",
    },
    short: {
      light: "/logos/aurora/curta-claro.svg",
      dark: "/logos/aurora/curta-escuro.svg",
      width: 343,
      height: 100,
      label: "Aurora",
    },
    icon: {
      light: "/logos/aurora/simbolo-claro.svg",
      dark: "/logos/aurora/simbolo-escuro.svg",
      width: 100,
      height: 100,
      label: "Pareto Aurora",
    },
  },
  nala: {
    full: {
      light: "/logos/nala/assinatura-claro.svg",
      dark: "/logos/nala/assinatura-escuro.svg",
      width: 479,
      height: 100,
      label: "Pareto Nala",
    },
    // O conjunto Nala não possui versão curta: a assinatura completa é o
    // fallback para manter a mesma leitura de marca.
    short: {
      light: "/logos/nala/assinatura-claro.svg",
      dark: "/logos/nala/assinatura-escuro.svg",
      width: 479,
      height: 100,
      label: "Pareto Nala",
    },
    icon: {
      light: "/logos/nala/simbolo-claro.svg",
      dark: "/logos/nala/simbolo-escuro.svg",
      width: 100,
      height: 100,
      label: "Pareto Nala",
    },
  },
};

const DEFAULT_HEIGHT: Record<AuroraBrandVariant, number> = {
  full: 30,
  short: 28,
  icon: 28,
};

const subscribeProduct = () => () => {};
const getProduct = (): AuroraProduct => (isDesktopRuntime() ? "aurora" : "nala");
const getServerProduct = (): AuroraProduct => "nala";

const BRAND_MOTION =
  "motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:scale-[1.015] motion-safe:active:scale-[0.985]";
const BRAND_IMAGE_MOTION =
  "transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none";

/**
 * Assinatura da marca exibida no produto.
 *
 * - Desktop (Tauri) usa **Pareto Aurora**.
 * - Web usa **Pareto Nala**.
 *
 * A detecção de runtime é hidratação-segura; passe `product` para forçar uma
 * marca específica (por exemplo, em prévias de marketing).
 */
export function AuroraBrand({
  product,
  variant = "full",
  surface = "auto",
  height,
  className,
  decorative = false,
}: {
  product?: AuroraProduct;
  variant?: AuroraBrandVariant;
  surface?: AuroraBrandSurface;
  height?: number;
  className?: string;
  decorative?: boolean;
}) {
  const detected = useSyncExternalStore(subscribeProduct, getProduct, getServerProduct);
  const resolvedProduct = product ?? detected;
  const asset = BRAND_ASSETS[resolvedProduct][variant];
  const renderedHeight = height ?? DEFAULT_HEIGHT[variant];
  const renderedWidth = Math.round((renderedHeight * asset.width) / asset.height);
  const alt = decorative ? "" : asset.label;

  const image = (mode: "light" | "dark", extraClassName?: string) => (
    <Image
      src={mode === "light" ? asset.light : asset.dark}
      width={renderedWidth}
      height={renderedHeight}
      alt={alt}
      aria-hidden={decorative || undefined}
      priority={false}
      draggable={false}
      className={cn("block h-auto w-auto select-none", BRAND_IMAGE_MOTION, extraClassName)}
      style={{ height: renderedHeight, width: "auto" }}
    />
  );

  if (surface !== "auto") {
    return (
      <span
        className={cn("inline-flex shrink-0 items-center", BRAND_MOTION, className)}
        data-aurora-brand={resolvedProduct}
        data-aurora-variant={variant}
      >
        {image(surface)}
      </span>
    );
  }

  return (
    <span
      className={cn("inline-flex shrink-0 items-center", BRAND_MOTION, className)}
      data-aurora-brand={resolvedProduct}
      data-aurora-variant={variant}
    >
      {image("light", "dark:hidden")}
      {image("dark", "hidden dark:block")}
    </span>
  );
}
