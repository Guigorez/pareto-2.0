import { describe, it, expect } from "vitest";
import {
  NAVIGATION_GROUPS,
  filterBetaNavigation,
  filterWebNavigation,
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
  it("renders Marketing as an expandable group with three children", () => {
    const items = NAVIGATION_GROUPS.flatMap((group) => group.items);

    const marketing = items.find((item) => item.label === "Marketing");

    expect(marketing).toBeDefined();
    expect(marketing?.id).toBeUndefined();
    expect(marketing?.href).toBe("/marketing");
    expect(marketing?.children?.map((child) => child.label)).toEqual([
      "Central de Ads",
      "Campanhas",
      "Calendário comercial",
    ]);
    expect(marketing?.children?.map((child) => child.href)).toEqual([
      "/marketing",
      "/marketing?secao=campanhas",
      "/marketing?secao=calendario",
    ]);
    expect(marketing?.children?.[0]?.synonyms).toEqual(
      expect.arrayContaining(["central de ads", "marketing", "ads", "visão geral"]),
    );
  });

  it("preserves Marketing sections in mobile navigation and beta filter", () => {
    const mobileSections = toMobileNavigation(NAVIGATION_GROUPS);
    const flatMobile = mobileSections.flatMap((section) => section.items);

    for (const id of ["nav_marketing", "nav_marketing_campaigns", "nav_marketing_calendar"]) {
      expect(flatMobile.some((item) => item.id === id)).toBe(true);
    }

    const marketingSection = mobileSections.find((section) => section.category === "Marketing");
    expect(marketingSection?.items.map((item) => item.label)).toEqual([
      "Central de Ads",
      "Campanhas",
      "Calendário comercial",
    ]);

    const betaLeaves = flattenNavigationItems(filterBetaNavigation(NAVIGATION_GROUPS));
    for (const id of ["nav_marketing", "nav_marketing_campaigns", "nav_marketing_calendar"]) {
      expect(betaLeaves.some((item) => item.id === id)).toBe(true);
    }
  });

  it("separates the Marketing sections by their secao parameter", () => {
    expect(isNavigationHrefActive("/marketing", "/marketing", params({}))).toBe(true);
    expect(isNavigationHrefActive("/marketing", "/marketing", params({ secao: "campanhas" }))).toBe(false);
    expect(isNavigationHrefActive("/marketing", "/marketing", params({ secao: "calendario" }))).toBe(false);
    expect(isNavigationHrefActive("/marketing", "/marketing/outra")).toBe(true);

    expect(isNavigationHrefActive("/marketing?secao=campanhas", "/marketing", params({ secao: "campanhas" }))).toBe(true);
    expect(isNavigationHrefActive("/marketing?secao=campanhas", "/marketing", params({}))).toBe(false);
    expect(isNavigationHrefActive("/marketing?secao=campanhas", "/marketing", params({ secao: "calendario" }))).toBe(false);
    expect(isNavigationHrefActive("/marketing?secao=campanhas", "/outra", params({ secao: "campanhas" }))).toBe(false);
    expect(isNavigationHrefActive("/marketing?secao=calendario", "/marketing", params({ secao: "calendario" }))).toBe(true);
    expect(isNavigationHrefActive("/marketing?secao=calendario", "/marketing", params({ secao: "campanhas" }))).toBe(false);

    expect(findActiveNavigationBreadcrumb(NAVIGATION_GROUPS, "/marketing", params({}))).toEqual({
      section: "Marketing",
      sectionHref: "/marketing",
      label: "Central de Ads",
      href: "/marketing",
    });
    expect(findActiveNavigationBreadcrumb(NAVIGATION_GROUPS, "/marketing", params({ secao: "campanhas" }))).toEqual({
      section: "Marketing",
      sectionHref: "/marketing",
      label: "Campanhas",
      href: "/marketing?secao=campanhas",
    });
    expect(findActiveNavigationBreadcrumb(NAVIGATION_GROUPS, "/marketing", params({ secao: "calendario" }))).toEqual({
      section: "Marketing",
      sectionHref: "/marketing",
      label: "Calendário comercial",
      href: "/marketing?secao=calendario",
    });
  });

  it("matches commercial, operations, and legacy operational routes accurately", () => {
    expect(isNavigationHrefActive("/vendas", "/vendas")).toBe(true);
    expect(isNavigationHrefActive("/vendas", "/vendas/marketplace")).toBe(true);
    expect(isNavigationHrefActive("/vendas", "/vendas/luneta")).toBe(false);
    expect(isNavigationHrefActive("/vendas/luneta", "/vendas/luneta/2026-11/weekly")).toBe(true);

    // Legacy sales logistics paths must activate Operações & Logística, not Comercial
    expect(isNavigationHrefActive("/vendas", "/vendas/inventario")).toBe(false);
    expect(isNavigationHrefActive("/vendas", "/vendas/lisalog")).toBe(false);

    expect(isNavigationHrefActive("/operacoes/inventario", "/operacoes")).toBe(true);
    expect(isNavigationHrefActive("/operacoes/inventario", "/operacoes/inventario/SKU-1")).toBe(true);
    expect(isNavigationHrefActive("/operacoes/inventario", "/vendas/inventario")).toBe(true);
    expect(isNavigationHrefActive("/operacoes/lisalog", "/vendas/lisalog")).toBe(true);
    expect(isNavigationHrefActive("/operacoes/correios", "/operacoes/correios")).toBe(true);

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

  it("includes Ficha do produto in operations navigation and removes Romaneio", () => {
    const operations = NAVIGATION_GROUPS.flatMap((group) => group.items)
      .find((item) => item.label === "Operações & Logística");
    expect(operations?.children?.map((child) => child.label)).toEqual([
      "Inventário",
      "Ficha do produto",
      "Expedição & Etiquetas",
      "Correios & Pré-Postagem",
    ]);
    expect(operations?.children?.some((child) => child.id === "nav_romaneio")).toBe(false);

    expect(isNavigationHrefActive("/operacoes/ficha-produto", "/operacoes/ficha-produto")).toBe(true);
    expect(isNavigationHrefActive("/operacoes/ficha-produto", "/operacoes/ficha-produto/SKU-1")).toBe(true);
    expect(isNavigationHrefActive("/operacoes", "/operacoes/ficha-produto")).toBe(false);
    expect(findActiveNavigationBreadcrumb(NAVIGATION_GROUPS, "/operacoes/ficha-produto")).toEqual({
      section: "Operações & Logística", sectionHref: "/operacoes/inventario", label: "Ficha do produto", href: "/operacoes/ficha-produto",
    });
    expect(toMobileNavigation(NAVIGATION_GROUPS).flatMap((section) => section.items).some((item) => item.id === "nav_product_ficha")).toBe(true);
    expect(flattenNavigationItems(filterBetaNavigation(NAVIGATION_GROUPS)).some((item) => item.id === "nav_product_ficha")).toBe(true);
    expect(flattenNavigationItems(filterBetaNavigation(NAVIGATION_GROUPS)).some((item) => item.id === "nav_romaneio")).toBe(false);
  });

  it("resolves purchases planning & tax aliases cleanly", () => {
    expect(isNavigationHrefActive("/compras", "/compras/planejamento")).toBe(true);
    expect(isNavigationHrefActive("/compras", "/compras/embarques")).toBe(false);
    expect(isNavigationHrefActive("/compras/embarques", "/compras/embarques")).toBe(true);
    expect(isNavigationHrefActive("/compras/catalogo", "/compras/impostos")).toBe(true);
    expect(isNavigationHrefActive("/compras", "/compras/catalogo")).toBe(false);

    expect(findActiveNavigationBreadcrumb(NAVIGATION_GROUPS, "/compras/planejamento")).toEqual({
      section: "Importações",
      sectionHref: "/compras",
      label: "Planejamento",
      href: "/compras/planejamento",
    });
    expect(findActiveNavigationBreadcrumb(NAVIGATION_GROUPS, "/compras/embarques")).toEqual({
      section: "Importações",
      sectionHref: "/compras",
      label: "Embarques",
      href: "/compras/embarques",
    });
  });

  it("renders Administração as a group with exactly the three reference items", () => {
    const admin = NAVIGATION_GROUPS.flatMap((group) => group.items)
      .find((item) => item.label === "Administração");

    expect(admin).toBeDefined();
    expect(admin?.href).toBe("/configuracoes?tab=geral");
    expect(admin?.children?.map((child) => child.label)).toEqual([
      "Pessoas e acessos",
      "Configurações",
      "Meu perfil",
    ]);
    expect(admin?.children?.map((child) => child.href)).toEqual([
      "/configuracoes?tab=organizacao",
      "/configuracoes?tab=geral",
      "/configuracoes?tab=perfil",
    ]);

    const mobileAdmin = toMobileNavigation(NAVIGATION_GROUPS)
      .find((section) => section.category === "Administração");
    expect(mobileAdmin?.items.map((item) => item.label)).toEqual([
      "Pessoas e acessos",
      "Configurações",
      "Meu perfil",
    ]);

    const betaAdminItems = flattenNavigationItems(filterBetaNavigation(NAVIGATION_GROUPS))
      .filter((item) => item.href?.startsWith("/configuracoes?tab="))
      .map((item) => item.id);
    expect(betaAdminItems).toEqual(["nav_organization_access", "nav_settings", "nav_profile"]);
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
    expect(
      isNavigationHrefActive(
        "/configuracoes?tab=organizacao",
        "/configuracoes",
        params({ tab: "organizacao-acessos" }),
      ),
    ).toBe(true);
    expect(
      isNavigationHrefActive(
        "/configuracoes?tab=organizacao",
        "/configuracoes",
        params({ tab: "organizacao" }),
      ),
    ).toBe(true);
    expect(
      isNavigationHrefActive(
        "/configuracoes?tab=perfil",
        "/configuracoes",
        params({ tab: "perfil" }),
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

  it("enables Início and the work tabs on desktop without changing web surfaces", () => {
    expect(findActiveNavigationBreadcrumb(NAVIGATION_GROUPS, "/home")).toEqual({
      label: "Início",
      href: "/home",
    });

    // Desktop-only leaves stay out of the web command palette, mobile drawer
    // and pinned list, while the native rail can still resolve them.
    expect(flattenNavigationItems(NAVIGATION_GROUPS).some((item) => item.href === "/home")).toBe(false);
    expect(flattenNavigationItems(NAVIGATION_GROUPS, { includeDesktopOnly: true }).some((item) => item.href === "/home")).toBe(true);
    expect(toMobileNavigation(NAVIGATION_GROUPS).flatMap((section) => section.items).some((item) => item.href === "/home")).toBe(false);
    expect(flattenNavigationItems(filterWebNavigation(NAVIGATION_GROUPS)).some((item) => item.desktopOnly)).toBe(false);

    const desktopWork = flattenNavigationItems(NAVIGATION_GROUPS, { includeDesktopOnly: true })
      .filter((item) => item.href?.startsWith("/tarefas"));
    expect(desktopWork.map((item) => item.href)).toContain("/tarefas?tab=entrada");
    expect(desktopWork.map((item) => item.href)).toContain("/tarefas?tab=colaboracao");
  });

  it("separates the work tabs by their tab parameter", () => {
    expect(isNavigationHrefActive("/tarefas", "/tarefas", params({}))).toBe(true);
    expect(isNavigationHrefActive("/tarefas", "/tarefas", params({ tab: "tarefas" }))).toBe(true);
    expect(isNavigationHrefActive("/tarefas", "/tarefas", params({ tab: "entrada" }))).toBe(false);
    expect(isNavigationHrefActive("/tarefas?tab=entrada", "/tarefas", params({ tab: "entrada" }))).toBe(true);
    expect(isNavigationHrefActive("/tarefas?tab=entrada", "/tarefas", params({ tab: "colaboracao" }))).toBe(false);
    expect(isNavigationHrefActive("/tarefas?tab=colaboracao", "/tarefas", params({ tab: "colaboracao" }))).toBe(true);

    expect(findActiveNavigationBreadcrumb(NAVIGATION_GROUPS, "/tarefas", params({ tab: "entrada" }))).toEqual({
      section: "Trabalho",
      sectionHref: "/tarefas",
      label: "Caixa de entrada",
      href: "/tarefas?tab=entrada",
    });
    expect(findActiveNavigationBreadcrumb(NAVIGATION_GROUPS, "/tarefas", params({ tab: "colaboracao" }))).toEqual({
      section: "Trabalho",
      sectionHref: "/tarefas",
      label: "Colaboração",
      href: "/tarefas?tab=colaboracao",
    });
    expect(findActiveNavigationBreadcrumb(NAVIGATION_GROUPS, "/tarefas", params({}))).toEqual({
      section: "Trabalho",
      sectionHref: "/tarefas",
      label: "Kanban",
      href: "/tarefas",
    });
  });
});
