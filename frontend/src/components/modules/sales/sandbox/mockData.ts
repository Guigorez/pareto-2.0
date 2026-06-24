/**
 * Mock data for the Sandbox — zero API dependency.
 */

export interface MockProduct {
  sku: string;
  name: string;
  imageUrl: string;
  stock: number;
  reserved: number;
  coverageDays: number;
  costPrice: number;
}

export interface MockChannelData {
  channel: string;
  logo: string;
  brandHex: string;
  textOnBg: "dark" | "light";
  revenue: number;
  margin: number;
  marginPercent: number;
  qtySold: number;
  orders: number;
  ticket: number;
  topCities: string[];
}

export interface MockTrendPoint {
  date: string;
  revenue: number;
  orders: number;
}

export const MOCK_PRODUCTS: MockProduct[] = [
  {
    sku: "5024PAI",
    name: "Kit Air Fryer 4,5L Digital e Mixer Inox Completo",
    imageUrl: "https://http2.mlstatic.com/D_NQ_NP_2X_756188-MLU75365074053_032024-F.webp",
    stock: 1842,
    reserved: 312,
    coverageDays: 45,
    costPrice: 189.9,
  },
  {
    sku: "7091MOB",
    name: "Robô Aspirador Mop Pro com Mapeamento Laser",
    imageUrl: "https://http2.mlstatic.com/D_NQ_NP_2X_903035-MLU74523068571_022024-F.webp",
    stock: 523,
    reserved: 87,
    coverageDays: 22,
    costPrice: 649.0,
  },
  {
    sku: "3310ELT",
    name: "Fone Bluetooth TWS ANC com Estojo de Carga",
    imageUrl: "https://http2.mlstatic.com/D_NQ_NP_2X_863974-MLU72557535897_102023-F.webp",
    stock: 4210,
    reserved: 890,
    coverageDays: 67,
    costPrice: 42.5,
  },
];

export const MOCK_CHANNELS: MockChannelData[] = [
  {
    channel: "Mercado Livre",
    logo: "/images/meli_logo_cropped.png",
    brandHex: "#FFE600",
    textOnBg: "dark",
    revenue: 187420.50,
    margin: 38219.30,
    marginPercent: 20.4,
    qtySold: 1243,
    orders: 1089,
    ticket: 172.10,
    topCities: ["São Paulo", "Rio de Janeiro", "Belo Horizonte", "Curitiba", "Porto Alegre"],
  },
  {
    channel: "Shopee",
    logo: "/images/shopee_logo2_cropped.png",
    brandHex: "#EE4D2D",
    textOnBg: "light",
    revenue: 94310.80,
    margin: 14146.62,
    marginPercent: 15.0,
    qtySold: 872,
    orders: 810,
    ticket: 116.43,
    topCities: ["São Paulo", "Recife", "Fortaleza", "Salvador", "Manaus"],
  },
  {
    channel: "Amazon",
    logo: "/images/amazon_logo2_cropped.png",
    brandHex: "#FF9900",
    textOnBg: "dark",
    revenue: 62840.20,
    margin: 15710.05,
    marginPercent: 25.0,
    qtySold: 412,
    orders: 390,
    ticket: 161.13,
    topCities: ["São Paulo", "Campinas", "Brasília", "Goiânia"],
  },
  {
    channel: "Magalu",
    logo: "/images/magalu_logo_cropped.png",
    brandHex: "#0086FF",
    textOnBg: "light",
    revenue: 41200.00,
    margin: 7416.00,
    marginPercent: 18.0,
    qtySold: 298,
    orders: 271,
    ticket: 152.03,
    topCities: ["São Paulo", "Uberlândia", "Ribeirão Preto"],
  },
  {
    channel: "Loja Própria",
    logo: "/images/novoon_logo.png",
    brandHex: "#ffffff",
    textOnBg: "dark",
    revenue: 18450.00,
    margin: 7380.00,
    marginPercent: 40.0,
    qtySold: 95,
    orders: 88,
    ticket: 209.66,
    topCities: ["São Paulo", "Rio de Janeiro"],
  },
];

// 30 days of trend data
export const MOCK_TREND: MockTrendPoint[] = Array.from({ length: 30 }, (_, i) => {
  const d = new Date(2025, 5, i + 1); // June 2025
  const base = 12000 + Math.sin(i * 0.5) * 4000 + Math.random() * 2000;
  const orders = Math.round(60 + Math.sin(i * 0.4) * 20 + Math.random() * 15);
  return {
    date: `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`,
    revenue: Math.round(base * 100) / 100,
    orders,
  };
});

export const MOCK_TOTALS = {
  revenue: MOCK_CHANNELS.reduce((s, c) => s + c.revenue, 0),
  margin: MOCK_CHANNELS.reduce((s, c) => s + c.margin, 0),
  get marginPercent() { return this.revenue > 0 ? (this.margin / this.revenue) * 100 : 0; },
  qtySold: MOCK_CHANNELS.reduce((s, c) => s + c.qtySold, 0),
  orders: MOCK_CHANNELS.reduce((s, c) => s + c.orders, 0),
  get ticket() { return this.orders > 0 ? this.revenue / this.orders : 0; },
};

export function formatBRL(value: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
}
