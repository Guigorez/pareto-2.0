import { describe, expect, it } from "vitest";
import {
  countPendingConferenceRows,
  nextConferenceRowId,
  visibleConferenceRows,
  type AdsInvestmentConferenceRow,
} from "../AdsInvestmentConferenceDialog";

const rows: AdsInvestmentConferenceRow[] = [
  {
    id: "r1",
    sku: "SKU-1",
    productName: "Fritadeira",
    weekStart: "2026-01-19",
    channelId: "SHOPEE",
    amount: 0,
    pending: true,
    importer: "shopee",
  },
  {
    id: "r2",
    sku: "SKU-2",
    productName: "Liquidificador",
    weekStart: "2026-01-19",
    channelId: "ML",
    amount: 120.5,
    pending: false,
    importer: "meli",
  },
  {
    id: "r3",
    sku: "SKU-3",
    productName: "Air fryer",
    weekStart: "2026-01-26",
    channelId: "TIKTOK",
    amount: 0,
    pending: true,
    importer: "tiktok",
  },
];

describe("AdsInvestmentConferenceDialog · linhas", () => {
  it("mostra as linhas registradas quando não há pendências", () => {
    const settled = rows.map((row) => ({ ...row, pending: false }));

    expect(countPendingConferenceRows(settled)).toBe(0);
    expect(visibleConferenceRows(settled, true).map((row) => row.id)).toEqual([
      "r1",
      "r2",
      "r3",
    ]);
  });

  it("filtra somente pendências quando elas existem e o filtro está ligado", () => {
    expect(countPendingConferenceRows(rows)).toBe(2);
    expect(visibleConferenceRows(rows, true).map((row) => row.id)).toEqual(["r1", "r3"]);
    expect(visibleConferenceRows(rows, false).map((row) => row.id)).toEqual([
      "r1",
      "r2",
      "r3",
    ]);
  });

  it("navega pelas pendências e, sem pendências, pelas linhas visíveis", () => {
    expect(nextConferenceRowId(rows, null, "next")).toBe("r1");
    expect(nextConferenceRowId(rows, "r1", "next")).toBe("r3");
    expect(nextConferenceRowId(rows, "r1", "prev")).toBe("r3");

    const settled = rows.map((row) => ({ ...row, pending: false }));
    expect(nextConferenceRowId(settled, null, "next")).toBe("r1");
    expect(nextConferenceRowId(settled, "r3", "next")).toBe("r1");
    expect(nextConferenceRowId([], null, "next")).toBeNull();
  });
});
