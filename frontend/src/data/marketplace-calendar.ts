export type Marketplace = "Shopee" | "Magalu" | "Mercado Livre" | "Amazon" | "TikTok";

export type MarketplaceEvent = {
  date: string;
  title: string;
  marketplaces: Marketplace[];
  kind: string;
  certainty?: "confirmed" | "pending";
};

const all: Marketplace[] = ["Shopee", "Magalu", "Mercado Livre", "Amazon", "TikTok"];
const doubleDays = (year: number): MarketplaceEvent[] =>
  Array.from({ length: 12 }, (_, index) => {
    const month = String(index + 1).padStart(2, "0");
    const day = String(index + 1).padStart(2, "0");
    return {
      date: `${year}-${month}-${day}`,
      title: `${index + 1}.${index + 1} — data dupla`,
      marketplaces: all,
      kind: "marketplace" as const,
    };
  });

export const marketplaceEvents: MarketplaceEvent[] = [
  ...doubleDays(2026),
  {
    date: "2026-02-16",
    title: "Carnaval",
    marketplaces: all,
    kind: "seasonal",
  },
  {
    date: "2026-03-15",
    title: "Dia do Consumidor",
    marketplaces: all,
    kind: "seasonal",
  },
  { date: "2026-04-05", title: "Páscoa", marketplaces: all, kind: "seasonal" },
  {
    date: "2026-05-10",
    title: "Dia das Mães",
    marketplaces: all,
    kind: "seasonal",
  },
  {
    date: "2026-06-12",
    title: "Dia dos Namorados",
    marketplaces: all,
    kind: "seasonal",
  },
  {
    date: "2026-07-01",
    title: "Prime Day Amazon — 1 a 7 de julho",
    marketplaces: ["Amazon"] as Marketplace[],
    kind: "marketplace",
    certainty: "confirmed" as const,
  },
  {
    date: "2026-07-07",
    title: "7.7 — aniversário Shopee",
    marketplaces: ["Shopee"] as Marketplace[],
    kind: "marketplace",
    certainty: "confirmed" as const,
  },
  {
    date: "2026-08-09",
    title: "Dia dos Pais",
    marketplaces: all,
    kind: "seasonal",
  },
  {
    date: "2026-09-15",
    title: "Dia do Cliente",
    marketplaces: all,
    kind: "seasonal",
  },
  {
    date: "2026-10-12",
    title: "Dia das Crianças",
    marketplaces: all,
    kind: "seasonal",
  },
  {
    date: "2026-10-15",
    title: "Dia dos Professores",
    marketplaces: all,
    kind: "seasonal",
  },
  {
    date: "2026-11-27",
    title: "Black Friday",
    marketplaces: all,
    kind: "seasonal",
  },
  {
    date: "2026-11-30",
    title: "Cyber Monday",
    marketplaces: all,
    kind: "seasonal",
  },
  { date: "2026-12-25", title: "Natal", marketplaces: all, kind: "seasonal" },
  ...doubleDays(2027),
  {
    date: "2027-07-01",
    title: "Prime Day Amazon — data a confirmar",
    marketplaces: ["Amazon"] as Marketplace[],
    kind: "marketplace",
    certainty: "pending" as const,
  },
  {
    date: "2027-07-07",
    title: "7.7 — aniversário Shopee",
    marketplaces: ["Shopee"] as Marketplace[],
    kind: "marketplace",
    certainty: "pending" as const,
  },
  {
    date: "2027-02-08",
    title: "Carnaval",
    marketplaces: all,
    kind: "seasonal",
  },
  { date: "2027-03-28", title: "Páscoa", marketplaces: all, kind: "seasonal" },
  {
    date: "2027-03-15",
    title: "Dia do Consumidor",
    marketplaces: all,
    kind: "seasonal",
  },
  {
    date: "2027-05-09",
    title: "Dia das Mães",
    marketplaces: all,
    kind: "seasonal",
  },
  {
    date: "2027-06-12",
    title: "Dia dos Namorados",
    marketplaces: all,
    kind: "seasonal",
  },
  {
    date: "2027-08-08",
    title: "Dia dos Pais + 8.8",
    marketplaces: all,
    kind: "seasonal",
  },
  {
    date: "2027-09-15",
    title: "Dia do Cliente",
    marketplaces: all,
    kind: "seasonal",
  },
  {
    date: "2027-10-12",
    title: "Dia das Crianças",
    marketplaces: all,
    kind: "seasonal",
  },
  {
    date: "2027-10-15",
    title: "Dia dos Professores",
    marketplaces: all,
    kind: "seasonal",
  },
  {
    date: "2027-11-26",
    title: "Black Friday",
    marketplaces: all,
    kind: "seasonal",
  },
  {
    date: "2027-11-29",
    title: "Cyber Monday",
    marketplaces: all,
    kind: "seasonal",
  },
  { date: "2027-12-25", title: "Natal", marketplaces: all, kind: "seasonal" },
].sort((a, b) => a.date.localeCompare(b.date));
