import { describe, expect, it } from "vitest";
import { Columns3, FileText, House, Inbox, Megaphone, Package, PackageSearch, Settings, TrendingUp } from "lucide-react";
import { PERMISSIONS } from "@/config/permissions";
import {
  desktopRouteAllowed,
  desktopRouteParams,
  desktopRoutePermission,
  desktopTabIcon,
  desktopTabTitle,
  resolveDesktopHref,
} from "../workspace-routes";
import { desktopShellState, HOME, initialWorkspace, tabHref, workspaceReducer } from "../workspace-state";

const origin = "https://pareto.test";

describe("desktop route resolution", () => {
  it("opens Início as the intentional entrance and keeps the hub route", () => {
    expect(HOME).toBe("/home");
    expect(resolveDesktopHref("/", HOME, origin)).toBe("/home");
    expect(resolveDesktopHref("/home", HOME, origin)).toBe("/home");
    expect(resolveDesktopHref("/home?tab=hoje", HOME, origin)).toBe("/home?tab=hoje");
  });

  it("resolves internal pages, redirects and dynamic route parameters", () => {
    expect(resolveDesktopHref("/vendas/inventario/SKU%201?tab=detalhes", HOME, origin))
      .toBe("/operacoes/inventario/SKU%201?tab=detalhes");
    expect(resolveDesktopHref("/compras/impostos", HOME, origin)).toBe("/compras/catalogo?tab=tributos");
    expect(resolveDesktopHref("/compras/embarques", HOME, origin)).toBe("/compras/embarques");
    expect(resolveDesktopHref("/vendas/lisalog?period=2026-01", HOME, origin))
      .toBe("/operacoes/lisalog?period=2026-01");
    expect(resolveDesktopHref("/operacoes/inventario/SKU%201", HOME, origin))
      .toBe("/operacoes/inventario/SKU%201");
    expect(desktopRouteParams("/operacoes/inventario/SKU%201")).toEqual({ sku: "SKU 1" });
    expect(desktopRouteParams("/vendas/luneta/2026-01/weekly")).toEqual({ period: "2026-01" });
    expect(resolveDesktopHref("/operacoes/ficha-produto", HOME, origin)).toBe("/operacoes/ficha-produto");
    expect(resolveDesktopHref("/operacoes/romaneio", HOME, origin)).toBeNull();
  });

  it("accepts the work tabs already backed by the shared /tarefas page", () => {
    expect(resolveDesktopHref("/tarefas?tab=entrada", HOME, origin)).toBe("/tarefas?tab=entrada");
    expect(resolveDesktopHref("/tarefas?tab=colaboracao", HOME, origin)).toBe("/tarefas?tab=colaboracao");
    expect(resolveDesktopHref("/tarefas?tab=tarefas", HOME, origin)).toBe("/tarefas?tab=tarefas");
  });

  it("keeps unsupported and external links out of the local route registry", () => {
    expect(resolveDesktopHref("/rota-inexistente", HOME, origin)).toBeNull();
    expect(resolveDesktopHref("https://example.com", HOME, origin)).toBeNull();
  });
});

describe("desktop tab identity", () => {
  it("tells two product tabs apart by their SKU", () => {
    expect(desktopTabTitle(new URL("/operacoes/inventario/PT-100", origin))).toBe("SKU PT-100");
    expect(desktopTabTitle(new URL("/operacoes/inventario/PT-200", origin))).toBe("SKU PT-200");
    expect(desktopTabTitle(new URL("/operacoes/inventario/PT-100", origin)))
      .not.toBe(desktopTabTitle(new URL("/operacoes/inventario/PT-200", origin)));
  });

  it("distinguishes the hub and the work tabs", () => {
    expect(desktopTabTitle(new URL("/home", origin))).toBe("Início");
    expect(desktopTabTitle(new URL("/tarefas?tab=entrada", origin))).toBe("Caixa de entrada");
    expect(desktopTabTitle(new URL("/tarefas?tab=colaboracao", origin))).toBe("Colaboração");
    expect(desktopTabTitle(new URL("/tarefas", origin))).toBe("Kanban");
  });

  it("names Commerce and Marketing tabs the way the prototype does", () => {
    expect(desktopTabTitle(new URL("/vendas", origin))).toBe("Comercial");
    expect(desktopTabTitle(new URL("/vendas/luneta", origin))).toBe("Metas de venda");
    expect(desktopTabTitle(new URL("/vendas/luneta/2026-01/weekly", origin))).toBe("Metas de venda");
    expect(desktopTabTitle(new URL("/vendas/viabilidade-margem", origin))).toBe("Margem rápida");
    expect(desktopTabTitle(new URL("/marketing", origin))).toBe("Marketing");
    expect(desktopTabTitle(new URL("/marketing?secao=campanhas", origin))).toBe("Campanhas");
    expect(desktopTabTitle(new URL("/marketing?secao=calendario", origin))).toBe("Calendário comercial");
  });

  it("names the operations tabs the way the rail does", () => {
    expect(desktopTabTitle(new URL("/operacoes/inventario", origin))).toBe("Inventário");
    expect(desktopTabTitle(new URL("/operacoes/ficha-produto", origin))).toBe("Ficha do produto");
    expect(desktopTabTitle(new URL("/operacoes/lisalog", origin))).toBe("Expedição");
    expect(desktopTabTitle(new URL("/operacoes/correios", origin))).toBe("Correios");
  });

  it("names the Importações tabs", () => {
    expect(desktopTabTitle(new URL("/compras/embarques", origin))).toBe("Importações");
    expect(desktopTabTitle(new URL("/compras/planejamento", origin))).toBe("Planejamento");
    expect(desktopTabTitle(new URL("/compras/catalogo", origin))).toBe("Catálogo");
    expect(desktopTabTitle(new URL("/compras/fabricas", origin))).toBe("Fábricas");
  });
});

describe("desktop tab icons", () => {
  it("borrows the same icon the rail uses for the destination", () => {
    expect(desktopTabIcon(new URL("/home", origin))).toBe(House);
    expect(desktopTabIcon(new URL("/tarefas", origin))).toBe(Columns3);
    expect(desktopTabIcon(new URL("/tarefas?tab=entrada", origin))).toBe(Inbox);
    expect(desktopTabIcon(new URL("/configuracoes?tab=geral", origin))).toBe(Settings);
  });

  it("keeps the inventory sheet icon for a product tab", () => {
    expect(desktopTabIcon(new URL("/operacoes/inventario/PT-100", origin))).toBe(Package);
  });

  it("uses the product sheet icon for the product ficha tab", () => {
    expect(desktopTabIcon(new URL("/operacoes/ficha-produto", origin))).toBe(PackageSearch);
  });

  it("gives the Commerce tab the area icon instead of its chart child", () => {
    expect(desktopTabIcon(new URL("/vendas", origin))).toBe(TrendingUp);
  });

  it("gives every Marketing tab the megaphone icon", () => {
    expect(desktopTabIcon(new URL("/marketing", origin))).toBe(Megaphone);
    expect(desktopTabIcon(new URL("/marketing?secao=campanhas", origin))).toBe(Megaphone);
    expect(desktopTabIcon(new URL("/marketing?secao=calendario", origin))).toBe(Megaphone);
  });

  it("falls back to a neutral sheet for routes outside the navigation tree", () => {
    expect(desktopTabIcon(new URL("/sandbox/componentes", origin))).toBe(FileText);
    expect(desktopTabIcon(new URL("/rota-inexistente", origin))).toBe(FileText);
  });
});

describe("desktop route access", () => {
  it("maps each module to the permission already used by the navigation", () => {
    expect(desktopRoutePermission("/home", new URLSearchParams())).toBe(PERMISSIONS.PAGE_HOME);
    expect(desktopRoutePermission("/tarefas", new URLSearchParams())).toBe(PERMISSIONS.PAGE_TASKS);
    expect(desktopRoutePermission("/tarefas", new URLSearchParams({ tab: "entrada" })))
      .toBe(PERMISSIONS.PAGE_TASKS);
    expect(desktopRoutePermission("/tarefas", new URLSearchParams({ tab: "colaboracao" })))
      .toBe(PERMISSIONS.PAGE_TASKS);
    expect(desktopRoutePermission("/configuracoes", new URLSearchParams({ tab: "perfil" }))).toBeNull();
    expect(desktopRoutePermission("/configuracoes", new URLSearchParams({ tab: "geral" })))
      .toBe(PERMISSIONS.PAGE_SYSTEM_SETTINGS);
    expect(desktopRoutePermission("/configuracoes", new URLSearchParams({ tab: "organizacao-acessos" })))
      .toBe(PERMISSIONS.PAGE_SYSTEM_SETTINGS);
    expect(desktopRoutePermission("/compras/planejamento", new URLSearchParams()))
      .toBe(PERMISSIONS.PAGE_PURCHASES_IMPORT);
    expect(desktopRoutePermission("/compras/embarques", new URLSearchParams()))
      .toBe(PERMISSIONS.PAGE_PURCHASES_IMPORT);
    expect(desktopRoutePermission("/vendas/luneta/2026-01", new URLSearchParams()))
      .toBe(PERMISSIONS.PAGE_SALES_GOALS);
    expect(desktopRoutePermission("/operacoes/inventario/SKU-1", new URLSearchParams()))
      .toBe(PERMISSIONS.PAGE_SALES_INVENTORY);
    expect(desktopRoutePermission("/operacoes/ficha-produto", new URLSearchParams()))
      .toBe(PERMISSIONS.PAGE_SALES_INVENTORY);
    expect(desktopRoutePermission("/marketing", new URLSearchParams()))
      .toBe(PERMISSIONS.PAGE_MARKETING_DASHBOARD);
    expect(desktopRoutePermission("/marketing", new URLSearchParams({ secao: "campanhas" })))
      .toBe(PERMISSIONS.PAGE_MARKETING_DASHBOARD);
    expect(desktopRoutePermission("/marketing", new URLSearchParams({ secao: "calendario" })))
      .toBe(PERMISSIONS.PAGE_MARKETING_DASHBOARD);
    expect(desktopRoutePermission("/sandbox/componentes", new URLSearchParams())).toBeNull();
  });

  it("keeps Início as the fallback entrance without weakening other modules", () => {
    expect(desktopRouteAllowed(null, () => false)).toBe(true);
    expect(desktopRouteAllowed(PERMISSIONS.PAGE_HOME, () => false)).toBe(true);
    expect(desktopRouteAllowed(PERMISSIONS.PAGE_TASKS, () => false)).toBe(false);
    expect(desktopRouteAllowed(PERMISSIONS.PAGE_TASKS, (permission) => permission === PERMISSIONS.PAGE_TASKS))
      .toBe(true);
  });
});

describe("desktop shell readiness", () => {
  const base = {
    isLoading: false,
    hasUser: true,
    companyResolved: true,
    activeCompanySlug: "novoon",
    companiesError: null,
    isSuperuser: false,
    accessLoading: false,
  };

  it("waits for identity and the company list before mounting tabs", () => {
    expect(desktopShellState({ ...base, isLoading: true })).toBe("loading");
    expect(desktopShellState({ ...base, hasUser: false })).toBe("loading");
    expect(desktopShellState({ ...base, companyResolved: false })).toBe("loading");
  });

  it("reports a settled user without a company instead of loading forever", () => {
    expect(desktopShellState({ ...base, activeCompanySlug: "" })).toBe("missing-company");
  });

  it("never reports a failed company request as a missing company", () => {
    const failed = { ...base, activeCompanySlug: "", companiesError: "Não foi possível conectar ao servidor." };
    expect(desktopShellState(failed)).toBe("api-unreachable");
    // A 5xx answer is still a failure, not an empty company list.
    expect(desktopShellState({ ...failed, companiesError: "O servidor respondeu com erro 503." }))
      .toBe("api-unreachable");
  });

  it("keeps an already selected company even while the list request reports an error", () => {
    expect(desktopShellState({ ...base, companiesError: "O servidor respondeu com erro 503." })).toBe("ready");
  });

  it("keeps loading while a retry is still in flight", () => {
    expect(desktopShellState({
      ...base, companyResolved: false, activeCompanySlug: "", companiesError: "Timeout",
    })).toBe("loading");
  });

  it("waits for existing permissions for regular users, not for superusers", () => {
    expect(desktopShellState({ ...base, accessLoading: true })).toBe("resolving-access");
    expect(desktopShellState({ ...base, accessLoading: true, isSuperuser: true })).toBe("ready");
    expect(desktopShellState(base)).toBe("ready");
  });
});

describe("desktop tab navigation", () => {
  it("keeps separate history stacks for split tabs", () => {
    let state = initialWorkspace(HOME);
    state = workspaceReducer(state, { type: "add", pane: "left", split: true, href: "/compras" });
    const leftId = state.active.left!;
    const rightId = state.active.right!;

    state = workspaceReducer(state, { type: "navigate", id: leftId, href: "/vendas?period=2026-01" });
    state = workspaceReducer(state, { type: "navigate", id: rightId, href: "/financeiro" });
    expect(tabHref(state.tabs.find(tab => tab.id === leftId)!)).toBe("/vendas?period=2026-01");
    expect(tabHref(state.tabs.find(tab => tab.id === rightId)!)).toBe("/financeiro");

    state = workspaceReducer(state, { type: "history", id: leftId, offset: -1 });
    expect(tabHref(state.tabs.find(tab => tab.id === leftId)!)).toBe(HOME);
    expect(tabHref(state.tabs.find(tab => tab.id === rightId)!)).toBe("/financeiro");
  });

  it("closes the last tab in a pane and returns to a single pane", () => {
    let state = initialWorkspace(HOME);
    state = workspaceReducer(state, { type: "add", pane: "left", split: true });
    const rightId = state.active.right!;
    state = workspaceReducer(state, { type: "close", id: rightId });

    expect(state.active.right).toBeNull();
    expect(state.tabs.map(tab => tab.pane)).toEqual(["left"]);
  });

  it("swaps active panes without discarding either tab", () => {
    let state = initialWorkspace(HOME);
    state = workspaceReducer(state, { type: "add", pane: "left", split: true, href: "/compras" });
    const leftId = state.active.left!;
    const rightId = state.active.right!;
    state = workspaceReducer(state, { type: "swap" });

    expect(state.active.left).toBe(rightId);
    expect(state.active.right).toBe(leftId);
    expect(state.tabs).toHaveLength(2);
  });

  it("resets tabs and panes so a previous company never leaks into the next", () => {
    let state = initialWorkspace(HOME);
    state = workspaceReducer(state, { type: "add", pane: "left", split: true, href: "/compras" });
    state = workspaceReducer(state, { type: "navigate", id: state.active.left!, href: "/financeiro" });

    state = workspaceReducer(state, { type: "reset" });

    expect(state.tabs).toHaveLength(1);
    expect(state.active.right).toBeNull();
    expect(state.maximized).toBeNull();
    expect(tabHref(state.tabs[0])).toBe(HOME);
  });

  it("opens a new tab on Início and keeps it selected in its own pane", () => {
    let state = initialWorkspace("/vendas");
    state = workspaceReducer(state, { type: "add", pane: "left" });
    const created = state.tabs[state.tabs.length - 1];

    expect(tabHref(created)).toBe(HOME);
    expect(created.pane).toBe("left");
    expect(state.active.left).toBe(created.id);
  });
});
