import { describe, expect, it } from "vitest";
import {
  getCommandScopeLabel,
  matchesSearchQuery,
  nextCommandScope,
  normalizeSearchResultUrl,
  normalizeSearchText,
  splitHighlightSegments,
} from "../command-palette-utils";

describe("command-palette-utils", () => {
  it("normalizes accents and matches multi-word queries regardless of diacritics", () => {
    expect(normalizeSearchText("Operações & Logística")).toBe("operacoes & logistica");

    expect(
      matchesSearchQuery("operacoes", "Operações", "Operações de embarque"),
    ).toBe(true);
    expect(
      matchesSearchQuery("margem rapida", "Margem Rápida", "Simulação de preço", [
        "viabilidade",
      ].join(" ")),
    ).toBe(true);
    expect(
      matchesSearchQuery("conciliacao mkp", "Conciliação de Marketplaces", "mkp"),
    ).toBe(true);
    expect(
      matchesSearchQuery("financeiro dre", "Kanban", "Quadro de tarefas"),
    ).toBe(false);
  });

  it("splits highlight segments while preserving original casing and accents", () => {
    expect(splitHighlightSegments("Operações de Importação", "operacoes")).toEqual([
      { text: "Operações", matched: true },
      { text: " de Importação", matched: false },
    ]);

    expect(splitHighlightSegments("Dashboard Comercial", "comerc")).toEqual([
      { text: "Dashboard ", matched: false },
      { text: "Comerc", matched: true },
      { text: "ial", matched: false },
    ]);

    expect(splitHighlightSegments("Dashboard Comercial", "comercial dashboard")).toEqual([
      { text: "Dashboard", matched: true },
      { text: " ", matched: false },
      { text: "Comercial", matched: true },
    ]);

    expect(splitHighlightSegments("Início", "   ")).toEqual([
      { text: "Início", matched: false },
    ]);
  });

  it("maps legacy backend search URLs to canonical Next.js App Router paths", () => {
    expect(normalizeSearchResultUrl("/purchases/planning?operationId=42")).toBe(
      "/compras/planejamento?operationId=42",
    );
    expect(
      normalizeSearchResultUrl("/purchases/planning?operationId=42&tab=containers"),
    ).toBe("/compras/planejamento?operationId=42");
    expect(normalizeSearchResultUrl("/purchases")).toBe("/compras");
    expect(normalizeSearchResultUrl("/sales/products")).toBe("/operacoes/inventario");
    expect(normalizeSearchResultUrl("/sales")).toBe("/vendas");
    expect(normalizeSearchResultUrl("/tasks")).toBe("/tarefas");
    expect(normalizeSearchResultUrl("/compras/catalogo")).toBe("/compras/catalogo");
  });

  it("cycles filter scopes cleanly forwards and backwards", () => {
    expect(nextCommandScope("all")).toBe("pages");
    expect(nextCommandScope("pages")).toBe("records");
    expect(nextCommandScope("records")).toBe("actions");
    expect(nextCommandScope("actions")).toBe("all");

    expect(nextCommandScope("all", true)).toBe("actions");
    expect(nextCommandScope("pages", true)).toBe("all");

    expect(getCommandScopeLabel("records")).toBe("Registros");
  });
});
