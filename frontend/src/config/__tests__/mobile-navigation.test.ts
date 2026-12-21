import { describe, expect, it } from "vitest";
import { NAVIGATION_GROUPS, toMobileNavigation } from "../navigation";
import { isMobileSectionActive, mobileWorkspaceLinks, resolveMobileTab } from "../mobile-navigation";

describe("mobile navigation", () => {
  it("shares workspace links and their original permissions with search", () => {
    const links = mobileWorkspaceLinks(NAVIGATION_GROUPS);
    expect(links.map(item => item.label)).toEqual(["Início", "Caixa de entrada", "Canais"]);
    expect(links.map(item => item.href)).toEqual(["/home", "/tarefas?tab=entrada", "/tarefas?tab=colaboracao"]);
    expect(links.every(item => item.permission)).toBe(true);
    expect(mobileWorkspaceLinks([])).toEqual([]);
  });
  it.each([["/home", "home"], ["/vendas", "commercial"], ["/vendas/viabilidade-margem", "commercial"], ["/tarefas/meu-dia", "work"], ["/financeiro/lancamentos", "finance"], ["/compras", "menu"], ["/compras/planejamento", "menu"], ["/operacoes", "menu"], ["/marketing", "menu"], ["/configuracoes", "menu"]] as const)("resolves %s", (path, tab) => {
    expect(resolveMobileTab(path)).toBe(tab);
  });
  it("prioritizes the open menu", () => expect(resolveMobileTab("/home", true)).toBe("menu"));
  it("opens the section containing the active route", () => {
    const groups = toMobileNavigation(NAVIGATION_GROUPS);
    expect(groups.some((group) => group.category && isMobileSectionActive(group, "/financeiro/lancamentos"))).toBe(true);
    expect(groups.some((group) => group.category === "Administra\u00e7\u00e3o" && isMobileSectionActive(group, "/configuracoes"))).toBe(true);
    expect(groups.some((group) => group.category === "Importa\u00e7\u00f5es" && isMobileSectionActive(group, "/compras/embarques"))).toBe(true);
    expect(groups.some((group) => group.category === "Comercial" && isMobileSectionActive(group, "/vendas/luneta"))).toBe(true);
  });
});
