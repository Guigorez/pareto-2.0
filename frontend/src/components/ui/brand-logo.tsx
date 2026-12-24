import * as React from "react"
import Image from "next/image"
import { cn } from "@/lib/utils"

export type BrandIdentifier =
  | "ml"
  | "meli"
  | "mercado-livre"
  | "mercado-libre"
  | "mercado livre"
  | "shopee"
  | "amazon"
  | "magalu"
  | "site"
  | "santander"
  | "caixa"
  | "nubank"
  | "mastercard"
  | "visa"
  | "elo"
  | "whatsapp"
  | "teams"
  | "microsoft-teams"
  | "meet"
  | "google-meet"
  | "google"
  | "meta"
  | "tiktok"
  | "facebook"
  | "instagram"
  | "novoon"
  | "animoshop"
  | "pareto"
  | (string & {})

const BRAND_SRC_MAP: Record<string, string> = {
  // Marketplaces
  ml: "/logos/mercado-libre.svg",
  meli: "/logos/mercado-libre.svg",
  "mercado livre": "/logos/mercado-libre.svg",
  "mercado-livre": "/logos/mercado-libre.svg",
  "mercado-libre": "/logos/mercado-libre.svg",
  mercadolivre: "/logos/mercado-libre.svg",
  shopee: "/logos/shopee.svg",
  shop: "/logos/shopee.svg",
  amazon: "/logos/amazon.svg",
  amzn: "/logos/amazon.svg",
  magalu: "/logos/magalu.svg",
  "magazine luiza": "/logos/magalu.svg",
  site: "/logos/site.svg",

  // Banks & Payments
  santander: "/logos/santander.svg",
  caixa: "/logos/caixa.svg",
  cef: "/logos/caixa.svg",
  nubank: "/logos/nubank.svg",
  nu: "/logos/nubank.svg",
  mastercard: "/logos/mastercard.svg",
  master: "/logos/mastercard.svg",
  visa: "/logos/visa.svg",
  elo: "/logos/elo.svg",

  // Social & Work
  whatsapp: "/logos/whatsapp.svg",
  zap: "/logos/whatsapp.svg",
  teams: "/logos/microsoft-teams.svg",
  "microsoft-teams": "/logos/microsoft-teams.svg",
  meet: "/logos/google-meet.svg",
  "google-meet": "/logos/google-meet.svg",
  google: "/logos/google.svg",
  meta: "/logos/meta.svg",
  tiktok: "/logos/tiktok.svg",
  facebook: "/logos/facebook.svg",
  instagram: "/logos/instagram.svg",

  // Companies
  novoon: "/novooon-logo.png",
  animoshop: "/animoshop-logo.png",
  pareto: "/logos/pareto-focus.svg",
}

export function getBrandLogoSrc(brand?: string | null): string {
  if (!brand) return "/logos/amazon.svg"
  const normalized = brand.trim().toLowerCase()
  if (BRAND_SRC_MAP[normalized]) {
    return BRAND_SRC_MAP[normalized]
  }
  // Partial search
  for (const [key, path] of Object.entries(BRAND_SRC_MAP)) {
    if (normalized.includes(key)) return path
  }
  return brand.startsWith("/") ? brand : `/logos/${normalized}.svg`
}

export interface BrandLogoProps extends React.HTMLAttributes<HTMLDivElement> {
  brand?: BrandIdentifier
  src?: string
  alt?: string
  size?: number | string
  width?: number
  height?: number
  rounded?: "none" | "sm" | "md" | "lg" | "full"
  priority?: boolean
  imageClassName?: string
}

export function BrandLogo({
  brand,
  src,
  alt,
  size = 24,
  width,
  height,
  rounded = "none",
  priority = false,
  className,
  imageClassName,
  ...props
}: BrandLogoProps) {
  const resolvedSrc = src || getBrandLogoSrc(brand)
  const resolvedAlt = alt || brand || "Brand logo"
  const w = width ?? (typeof size === "number" ? size : 24)
  const h = height ?? (typeof size === "number" ? size : 24)

  const roundedClasses = {
    none: "",
    sm: "rounded-sm",
    md: "rounded-md",
    lg: "rounded-lg",
    full: "rounded-full",
  }[rounded]

  return (
    <div
      className={cn(
        "group/logo inline-flex items-center justify-center shrink-0 overflow-hidden select-none",
        roundedClasses,
        className
      )}
      style={{
        width: typeof size === "string" ? size : w,
        height: typeof size === "string" ? size : h,
      }}
      {...props}
    >
      <img
        src={resolvedSrc}
        alt={resolvedAlt}
        className={cn(
          "w-full h-full object-contain transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover/logo:scale-[1.06] motion-reduce:transition-none motion-reduce:transform-none",
          imageClassName
        )}
        loading={priority ? "eager" : "lazy"}
      />
    </div>
  )
}
