import { describe, it, expect } from "vitest";
import {
  NAVIGATION_GROUPS,
  filterBetaNavigation,
  findActiveNavigationBreadcrumb,
  flattenNavigationItems,
  isNavigationHrefActive,
  toMobileNavigation,
} from "../navigation";

function params(record: Record<string, string>) {
  const sp = new URLSearchParams(record);
  return {
    get: (name: string) => sp.get(name),
  };
}

describe("navigation contract", () => {
  it("renders S&OP and Central de ADS as direct top-level links without redundant single-child accordions", () => {
    const items = NAVIGATION_GROUPS.flatMap((group) => group.items);

    const sop = items.find((item) => item.id === "nav_sop");
    const ads = items.find((item) => item.id === "nav_marketing");

    expect(sop).toBeDefined();
    expect(sop?.label).toBe("S&OP");
    expect(sop?.href).toBe("/vendas/planejamento");
    expect(sop?.children).toBeUndefined();

    expect(ads).toBeDefined();
    expect(ads?.label).toBe("Central de ADS");
    expect(ads?.href).toBe("/marketing");
    expect(ads?.children).toBeUndefined();
  });

  it("preserves direct leaves in mobile navigation and beta filter", () => {
    const mobileSections = toMobileNavigation(NAVIGATION_GROUPS);
    const flatMobile = mobileSections.flatMap((section) => section.items);

    expect(flatMobile.some((item) => item.id === "nav_sop")).toBe(true);
    expect(flatMobile.some((item) => item.id === "nav_marketing")).toBe(true);

    // Consecutive direct links (S&OP + Central de ADS) merge cleanly into one uncategorized group
    const mergedDirectSection = mobileSections.find(
      (section) =>
        section.category === "" &&
        section.items.some((item) => item.id === "nav_sop") &&
        section.items.some((item) => item.id === "nav_marketing"),
    );
    expect(mergedDirectSection).toBeDefined();

    const betaLeaves = flattenNavigationItems(filterBetaNavigation(NAVIGATION_GROUPS));
    expect(betaLeaves.some((item) => item.id === "nav_sop")).toBe(true);
    expect(betaLeaves.some((item) => item.id === "nav_marketing")).toBe(true);
  });

  it("matches commercial, operations, and legacy operational routes accurately", () => {
    expect(isNavigationHrefActive("/vendas", "/vendas")).toBe(true);
    expect(isNavigationHrefActive("/vendas", "/vendas/marketplace")).toBe(true);
    expect(isNavigationHrefActive("/vendas", "/vendas/luneta")).toBe(false);
    expect(isNavigationHrefActive("/vendas/luneta", "/vendas/luneta/2026-11/weekly")).toBe(true);

    // Legacy sales logistics paths must activate Operações & Logística, not Comercial
    expect(isNavigationHrefActive("/vendas", "/vendas/inventario")).toBe(false);
    expect(isNavigationHrefActive("/vendas", "/vendas/lisalog")).toBe(false);
    expect(isNavigationHrefActive("/vendas", "/vendas/assistencia")).toBe(false);

    expect(isNavigationHrefActive("/operacoes/inventario", "/operacoes")).toBe(true);
    expect(isNavigationHrefActive("/operacoes/inventario", "/operacoes/inventario/SKU-1")).toBe(true);
    expect(isNavigationHrefActive("/operacoes/inventario", "/vendas/inventario")).toBe(true);
    expect(isNavigationHrefActive("/operacoes/lisalog", "/vendas/lisalog")).toBe(true);
    expect(isNavigationHrefActive("/operacoes/correios", "/operacoes/correios")).toBe(true);
    expect(isNavigationHrefActive("/operacoes/assistencia", "/vendas/assistencia")).toBe(true);

    expect(findActiveNavigationBreadcrumb(NAVIGATION_GROUPS, "/operacoes/correios")).toEqual({
      section: "Operações & Logística",
      sectionHref: "/operacoes/inventario",
      label: "Correios & Pré-Postagem",
      href: "/operacoes/correios",
    });

    const legacyInvCrumb = findActiveNavigationBreadcrumb(NAVIGATION_GROUPS, "/vendas/inventario/ABC-1");
    expect(legacyInvCrumb).toEqual({
      section: "Operações & Logística",
      sectionHref: "/operacoes/inventario",
      label: "Inventário",
      href: "/operacoes/inventario",
    });
  });

  it("resolves purchases planning & tax aliases cleanly", () => {
    expect(isNavigationHrefActive("/compras", "/compras/planejamento")).toBe(true);
    expect(isNavigationHrefActive("/compras/catalogo", "/compras/impostos")).toBe(true);
    expect(isNavigationHrefActive("/compras", "/compras/catalogo")).toBe(false);

    expect(findActiveNavigationBreadcrumb(NAVIGATION_GROUPS, "/compras/planejamento")).toEqual({
      section: "Importações",
      sectionHref: "/compras",
      label: "Operações",
      href: "/compras",
    });
  });

  it("resolves all /configuracoes tabs including default profile without falsely highlighting geral", () => {
    expect(isNavigationHrefActive("/configuracoes?tab=geral", "/configuracoes", params({}))).toBe(false);
    expect(
      isNavigationHrefActive("/configuracoes?tab=geral", "/configuracoes", params({ tab: "geral" })),
    ).toBe(true);
    expect(
      isNavigationHrefActive(
        "/configuracoes?tab=organizacao-acessos",
        "/configuracoes",
        params({ tab: "organizacao-acessos" }),
      ),
    ).toBe(true);

    expect(findActiveNavigationBreadcrumb(NAVIGATION_GROUPS, "/configuracoes", params({}))).toEqual({
      section: "Configurações",
      sectionHref: "/configuracoes?tab=geral",
      label: "Meu Perfil",
      href: "/configuracoes?tab=perfil",
    });

    expect(
      findActiveNavigationBreadcrumb(NAVIGATION_GROUPS, "/configuracoes", params({ tab: "financeiro" })),
    ).toEqual({
      section: "Configurações",
      sectionHref: "/configuracoes?tab=geral",
      label: "Taxas & Marketplaces",
      href: "/configuracoes?tab=financeiro",
    });

  });

  it("returns crisp single-level breadcrumbs for direct modules", () => {
    expect(findActiveNavigationBreadcrumb(NAVIGATION_GROUPS, "/vendas/planejamento")).toEqual({
      label: "S&OP",
      href: "/vendas/planejamento",
    });
    expect(findActiveNavigationBreadcrumb(NAVIGATION_GROUPS, "/marketing")).toEqual({
      label: "Central de ADS",
      href: "/marketing",
    });
    // Home stays implemented but is temporarily absent from desktop/mobile/search.
    expect(findActiveNavigationBreadcrumb(NAVIGATION_GROUPS, "/home")).toBeNull();
    expect(flattenNavigationItems(NAVIGATION_GROUPS).some((item) => item.href === "/home")).toBe(false);
    expect(toMobileNavigation(NAVIGATION_GROUPS).flatMap((section) => section.items).some((item) => item.href === "/home")).toBe(false);
  });
});
