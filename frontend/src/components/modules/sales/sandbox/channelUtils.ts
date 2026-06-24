/**
 * Shared channel utilities for Sandbox components.
 * Maps channel names to logos, background colors, and brand colors.
 */

export interface ChannelBrand {
  logo: string | null;
  fallbackName: string;
  /** bg-* tailwind class for the channel brand */
  bgClass: string;
  /** Hex color for inline styles (glows, borders) */
  hex: string;
  /** Light text or dark text on this background */
  textOnBg: "dark" | "light";
}

export function getChannelBrand(channelName: string): ChannelBrand {
  const n = channelName.toLowerCase();

  if (n.includes("mercado livre") || n.includes("meli") || n.includes("ml ") || n === "ml")
    return { logo: "/images/meli_logo_cropped.png", fallbackName: "Mercado Livre", bgClass: "bg-[#FFE600]", hex: "#FFE600", textOnBg: "dark" };

  if (n.includes("shopee"))
    return { logo: "/images/shopee_logo2_cropped.png", fallbackName: "Shopee", bgClass: "bg-[#EE4D2D]", hex: "#EE4D2D", textOnBg: "light" };

  if (n.includes("amazon"))
    return { logo: "/images/amazon_logo2_cropped.png", fallbackName: "Amazon", bgClass: "bg-[#FF9900]", hex: "#FF9900", textOnBg: "dark" };

  if (n.includes("magalu") || n.includes("magazine"))
    return { logo: "/images/magalu_logo_cropped.png", fallbackName: "Magalu", bgClass: "bg-[#0086FF]", hex: "#0086FF", textOnBg: "light" };

  if (n.includes("novoon") || n.includes("site") || n.includes("loja") || n.includes("manual") || n.includes("venda"))
    return { logo: "/images/novoon_logo.png", fallbackName: "Loja Própria", bgClass: "bg-white", hex: "#ffffff", textOnBg: "dark" };

  return { logo: null, fallbackName: channelName, bgClass: "bg-white/10", hex: "#ffffff", textOnBg: "light" };
}

export function formatBRL(value: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value || 0);
}
