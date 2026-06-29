/**
 * Shared channel utilities for Product Panel components.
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
  const raw = channelName || "";
  const n = raw.toLowerCase().trim();

  if (!n || n === "..." || n === "-" || n === "null")
    return { logo: null, fallbackName: "OUTROS", bgClass: "bg-slate-200", hex: "#e2e8f0", textOnBg: "dark" };

  if (n.includes("mercado livre") || n.includes("meli") || n.includes("ml ") || n === "ml")
    return { logo: "/images/meli_logo_cropped.png", fallbackName: "Mercado Livre", bgClass: "bg-[#FFF159]", hex: "#FFF159", textOnBg: "dark" };

  if (n.includes("shopee"))
    return { logo: "/images/shopee_logo2_cropped.png", fallbackName: "Shopee", bgClass: "bg-[#FF7E5B]", hex: "#FF7E5B", textOnBg: "light" };

  if (n.includes("amazon"))
    return { logo: "/images/amazon_logo2_cropped.png", fallbackName: "Amazon", bgClass: "bg-[#515B67]", hex: "#515B67", textOnBg: "light" };

  if (n.includes("magalu") || n.includes("magazine"))
    return { logo: "/images/magalu_logo_cropped.png", fallbackName: "Magalu", bgClass: "bg-[#467DF4]", hex: "#467DF4", textOnBg: "light" };

  if (n.includes("olist"))
    return { logo: null, fallbackName: "Olist", bgClass: "bg-[#47CA7E]", hex: "#47CA7E", textOnBg: "light" };

  if (n.includes("madeira") || n.includes("madeiramadeira"))
    return { logo: null, fallbackName: "MadeiraMadeira", bgClass: "bg-[#FF8D4B]", hex: "#FF8D4B", textOnBg: "light" };

  if (n.includes("novoon") || n.includes("site") || n.includes("loja") || n.includes("manual") || n.includes("venda"))
    return { logo: "/images/novoon_logo_preto.png", fallbackName: "Loja Própria", bgClass: "bg-white", hex: "#ffffff", textOnBg: "dark" };

  return { logo: null, fallbackName: channelName, bgClass: "bg-slate-200", hex: "#e2e8f0", textOnBg: "dark" };
}

export function formatBRL(value: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value || 0);
}
