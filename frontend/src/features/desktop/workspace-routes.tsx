"use client";

import { lazy, useMemo, type ComponentType, type ReactNode } from "react";
import { FileText, House, Megaphone, TrendingUp, type LucideIcon } from "lucide-react";
import { ModuleLayout } from "@/components/layout/ModuleLayout";
import {
  findActiveNavigationBreadcrumb,
  flattenNavigationItems,
  isNavigationHrefActive,
  NAVIGATION_GROUPS,
} from "@/config/navigation";
import { PERMISSIONS, type PermissionResource } from "@/config/permissions";
import { HOME } from "./workspace-state";

const routes: Record<string, ComponentType> = {
  "/vendas": lazy(() => import("@/app/vendas/page")),
  "/vendas/inventario": lazy(() => import("@/app/vendas/inventario/page")),
  "/vendas/lisalog": lazy(() => import("@/app/vendas/lisalog/page")),
  "/vendas/luneta": lazy(() => import("@/app/vendas/luneta/page")),
  "/vendas/viabilidade-margem": lazy(() => import("@/app/vendas/viabilidade-margem/page")),
  "/compras": lazy(() => import("@/app/compras/page")),
  "/compras/embarques": lazy(() => import("@/app/compras/embarques/page")),
  "/compras/catalogo": lazy(() => import("@/app/compras/catalogo/page")),
  "/compras/fabricas": lazy(() => import("@/app/compras/fabricas/page")),
  "/compras/planejamento": lazy(() => import("@/app/compras/planejamento/page")),
  "/configuracoes": lazy(() => import("@/app/configuracoes/page")),
  "/financeiro": lazy(() => import("@/app/financeiro/page")),
  "/financeiro/lancamentos": lazy(() => import("@/app/financeiro/lancamentos/page")),
  "/financeiro/marketplaces": lazy(() => import("@/app/financeiro/marketplaces/page")),
  "/home": lazy(() => import("@/app/home/page")),
  "/marketing": lazy(() => import("@/app/marketing/page")),
  "/operacoes/correios": lazy(() => import("@/app/operacoes/correios/page")),
  "/operacoes/ficha-produto": lazy(() => import("@/app/operacoes/ficha-produto/page")),
  "/operacoes/inventario": lazy(() => import("@/app/operacoes/inventario/page")),
  "/operacoes/lisalog": lazy(() => import("@/app/operacoes/lisalog/page")),
  "/sandbox/componentes": lazy(() => import("@/app/sandbox/componentes/page")),
  "/tarefas": lazy(() => import("@/app/tarefas/page")),
  "/tarefas/calendario": lazy(() => import("@/app/tarefas/calendario/page")),
  "/tarefas/meu-dia": lazy(() => import("@/app/tarefas/meu-dia/page")),
};

const inventory = lazy(() => import("@/app/vendas/inventario/[sku]/ProductDetailClient"));
const inventoryPattern = /^\/(?:vendas|operacoes)\/inventario\/([^/]+)$/;
const lunetaPattern = /^\/vendas\/luneta\/([^/]+)(?:\/(weekly|overview))?$/;
const modulePaths = new Set(["compras", "configuracoes", "financeiro", "marketing", "operacoes", "tarefas", "vendas"]);
const redirects: Record<string, string> = {
  "/": HOME,
  "/operacoes": "/operacoes/inventario",
  "/compras/impostos": "/compras/catalogo?tab=tributos",
  "/vendas/lisalog": "/operacoes/lisalog",
};

const trimSlash = (pathname: string) => pathname.replace(/\/+$/, "") || "/";
const decodeSegment = (value: string | undefined) => {
  if (!value) return undefined;
  try { return decodeURIComponent(value); } catch { return value; }
};

export function resolveDesktopHref(href: string, base: string, origin: string): string | null {
  try {
    const url = new URL(href, new URL(base, origin));
    if (url.origin !== origin || url.username || url.password) return null;
    const pathname = trimSlash(url.pathname);
    if (pathname === "/vendas/inventario" || pathname.startsWith("/vendas/inventario/")) {
      return "/operacoes" + pathname.slice("/vendas".length) + url.search + url.hash;
    }
    if (lunetaPattern.test(pathname)) {
      return `/vendas/luneta${url.search}${url.hash}`;
    }
    if (redirects[pathname]) {
      const redirected = new URL(redirects[pathname], url);
      if (!redirected.search) redirected.search = url.search;
      if (!redirected.hash) redirected.hash = url.hash;
      return redirected.pathname + redirected.search + redirected.hash;
    }
    if (!(Object.hasOwn(routes, pathname) || inventoryPattern.test(pathname) || lunetaPattern.test(pathname))) return null;
    return pathname + url.search + url.hash;
  } catch {
    return null;
  }
}

export function desktopTabTitle(url: URL) {
  // Two product sheets must be distinguishable in the tab strip.
  const sku = decodeSegment(inventoryPattern.exec(url.pathname)?.[1]);
  if (sku) return `SKU ${sku}`;
  const pathname = trimSlash(url.pathname);
  // The prototype names tabs by area, not by the longer page title the rail
  // uses for the same destination ("Comercial" instead of "Dashboard Comercial").
  if (pathname === "/vendas") return "Comercial";
  if (pathname === "/vendas/luneta" || pathname.startsWith("/vendas/luneta/")) return "Metas de venda";
  if (pathname === "/vendas/viabilidade-margem") return "Margem rápida";
  if (pathname === "/operacoes/inventario") return "Inventário";
  if (pathname === "/operacoes/ficha-produto") return "Ficha do produto";
  if (pathname === "/operacoes/lisalog") return "Expedição";
  if (pathname === "/operacoes/correios") return "Correios";
  if (pathname === "/compras/embarques") return "Importações";
  if (pathname === "/compras/planejamento") return "Planejamento";
  if (pathname === "/compras/catalogo") return "Catálogo";
  if (pathname === "/compras/fabricas") return "Fábricas";
  if (pathname === "/marketing") {
    const secao = url.searchParams.get("secao");
    if (secao === "campanhas") return "Campanhas";
    if (secao === "calendario") return "Calendário comercial";
    return "Marketing";
  }
  return findActiveNavigationBreadcrumb(NAVIGATION_GROUPS, pathname, url.searchParams)?.label
    ?? (pathname === "/sandbox/componentes" ? "Componentes" : "Pareto");
}

/**
 * Tab icons are the ones the rail already uses for the same destination, so a
 * tab and its menu entry can never disagree. Unknown routes fall back to a
 * neutral sheet instead of borrowing an unrelated module icon.
 */
export function desktopTabIcon(url: URL): LucideIcon {
  // Commerce is one area in the prototype: its dashboard tab carries the same
  // TrendingUp icon as the "Comercial" entry in the rail, not the child's chart.
  if (trimSlash(url.pathname) === "/vendas") return TrendingUp;
  if (trimSlash(url.pathname) === "/marketing") return Megaphone;
  for (const item of flattenNavigationItems(NAVIGATION_GROUPS, { includeDesktopOnly: true })) {
    if (!item.icon || !item.href) continue;
    if (isNavigationHrefActive(item.href, url.pathname, url.searchParams)) return item.icon;
  }
  return url.pathname === "/" || url.pathname === HOME ? House : FileText;
}

type SearchParamsLike = { get(name: string): string | null };

/**
 * Permission required to mount a desktop route, resolved from the existing
 * navigation tree. `null` means the route is registered without a page
 * permission (for example the local component sandbox).
 */
export function desktopRoutePermission(
  pathname: string,
  searchParams?: SearchParamsLike,
): PermissionResource | null {
  for (const item of flattenNavigationItems(NAVIGATION_GROUPS, { includeDesktopOnly: true })) {
    if (!item.href || !item.permission) continue;
    if (isNavigationHrefActive(item.href, pathname, searchParams)) return item.permission;
  }
  // Settings tabs are not individual leaves. "Meu Perfil" belongs to the
  // authenticated person, who reaches it from the account menu; company
  // settings keep the same permission the menu already enforces.
  if (pathname === "/configuracoes" || pathname.startsWith("/configuracoes/")) {
    const tab = searchParams?.get("tab");
    return !tab || tab === "perfil" ? null : PERMISSIONS.PAGE_SYSTEM_SETTINGS;
  }
  return null;
}

/**
 * The hub is the fallback entrance of every authenticated profile, matching
 * the PAGE_HOME rule used by the menu; other modules require their existing
 * permission to mount.
 */
export function desktopRouteAllowed(
  permission: PermissionResource | null,
  hasPermission: (permission: PermissionResource) => boolean,
): boolean {
  return permission === null || permission === PERMISSIONS.PAGE_HOME || hasPermission(permission);
}

export function desktopRouteParams(pathname: string): Record<string, string> {
  const sku = decodeSegment(inventoryPattern.exec(pathname)?.[1]);
  if (sku) return { sku };
  const period = decodeSegment(lunetaPattern.exec(pathname)?.[1]);
  return period ? { period } : {};
}

export function DesktopRoute({ url }: { url: URL }) {
  const pathname = url.pathname;
  const item = inventoryPattern.exec(pathname);
  const sku = decodeSegment(item?.[1]);
  const skuParams = useMemo(() => Promise.resolve({ sku: sku ?? "_" }), [sku]);
  let screen: ReactNode;
  if (item) {
    const Screen = inventory;
    screen = <Screen params={skuParams} />;
  } else {
    const Screen = routes[pathname];
    screen = Screen ? <Screen /> : <p className="p-6">Página indisponível.</p>;
  }
  if (!modulePaths.has(pathname.split("/")[1])) return screen;
  return <ModuleLayout>{screen}</ModuleLayout>;
}
