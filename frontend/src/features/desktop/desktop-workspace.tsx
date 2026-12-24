"use client";

import {
  Fragment, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState,
  type CSSProperties, type Dispatch, type MouseEvent, type RefObject,
} from "react";
import { useRouter } from "next/navigation";
import { AppRouterContext, type AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext, PathParamsContext, SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { useQueryClient } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import {
  ArrowLeft, ArrowRight, Maximize2, Minimize2, Moon, PanelLeft, PanelRightClose, PanelRightOpen,
  Plus, Search, ShieldAlert, Sun, X,
} from "lucide-react";
import { AuroraFocusOverlay } from "@/features/aurora-work/AuroraFocusOverlay";
import { AuroraBrand } from "@/components/aurora/AuroraBrand";
import MainLayoutWrapper from "@/components/layout/MainLayoutWrapper";
import { Sidebar } from "@/components/layout/Sidebar";
import { StartupCurtain } from "@/components/layout/StartupCurtain";
import { BareButton } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useUserContext } from "@/context/UserContext";
import { useRBAC } from "@/hooks/useRBAC";
import { COMPANY_CHANGED_EVENT, COMPANY_SWITCH_TOAST_ID, type CompanyChangedDetail } from "@/lib/company-events";
import { useCommandPalette } from "@/providers/CommandPaletteProvider";
import { useSidebar } from "@/providers/SidebarProvider";
import { getApiUrl } from "@/services/api";
import {
  DesktopRoute, desktopRouteAllowed, desktopRouteParams, desktopRoutePermission, desktopTabIcon,
  desktopTabTitle, resolveDesktopHref,
} from "./workspace-routes";
import {
  desktopShellState, HOME, initialWorkspace, otherPane, tabHref, workspaceReducer,
  type Pane, type Tab, type WorkspaceAction, type WorkspaceState,
} from "./workspace-state";
import { useDesktopAuroraScale } from "./use-desktop-aurora-scale";
import { WindowControls } from "./window-controls";

type Send = Dispatch<WorkspaceAction>;
type Menu = { x: number; y: number; items: { label: string; action: WorkspaceAction }[] };
type OpenMenu = (event: MouseEvent, items: Menu["items"]) => void;

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const INDICATOR_TRANSITION =
  `transform 300ms ${EASE}, width 300ms ${EASE}, height 300ms ${EASE}, opacity 180ms ${EASE}`;

function prefersReducedMotion() {
  return typeof window !== "undefined"
    && typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(prefersReducedMotion);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    if (typeof query.addEventListener === "function") {
      query.addEventListener("change", update);
      return () => query.removeEventListener("change", update);
    }
    query.addListener(update);
    return () => query.removeListener(update);
  }, []);
  return reduced;
}

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

function PageLoading() {
  return <div className="grid min-h-40 place-items-center"><Spinner label="Carregando página…" /></div>;
}

function TabStrip({ tabs, active, pane, canClose, split, focused, send, openMenu }: {
  tabs: Tab[];
  active: number;
  pane: Pane;
  canClose: boolean;
  split: boolean;
  focused: boolean;
  send: Send;
  openMenu: OpenMenu;
}) {
  const dragType = "application/x-pareto-tab";
  const list = useRef<HTMLDivElement>(null);
  const indicator = useRef<HTMLDivElement>(null);
  const placed = useRef(false);
  const tabNodes = useRef(new Map<number, HTMLDivElement>());
  const tabAnimations = useRef(new Map<number, Animation>());
  const positions = useRef<Map<number, number> | null>(null);
  const reduced = usePrefersReducedMotion();

  // Keep the focused tab reachable even when the strip overflows or the split
  // shrinks: scroll only the strip, never the page, so the module keeps its
  // own scroll position.
  useEffect(() => {
    const strip = list.current;
    if (!strip) return;
    const reveal = () => {
      const current = strip.querySelector<HTMLElement>('[aria-current="page"]');
      if (!current) return;
      const start = current.offsetLeft;
      const end = start + current.offsetWidth;
      const scroll = (left: number) => {
        if (typeof strip.scrollTo === "function" && !prefersReducedMotion()) {
          strip.scrollTo({ left, behavior: "smooth" });
        } else {
          strip.scrollLeft = left;
        }
      };
      if (start < strip.scrollLeft) scroll(Math.max(0, start - 6));
      else if (end > strip.scrollLeft + strip.clientWidth) scroll(end - strip.clientWidth + 6);
    };
    reveal();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(reveal);
    observer.observe(strip);
    return () => observer.disconnect();
  }, [active]);

  const measureIndicator = useCallback((snap = false) => {
    const strip = list.current;
    const pill = indicator.current;
    if (!strip || !pill) return;
    const current = strip.querySelector<HTMLElement>('[aria-current="page"]')
      ?.closest<HTMLElement>(".pareto-pane-tab");
    if (!current) {
      pill.style.opacity = "0";
      return;
    }
    const instant = snap || reduced || !placed.current;
    if (instant) pill.style.transition = "none";
    pill.style.width = `${current.offsetWidth}px`;
    pill.style.height = `${current.offsetHeight}px`;
    pill.style.transform = `translate3d(${current.offsetLeft}px, ${current.offsetTop}px, 0)`;
    pill.style.opacity = "1";
    if (instant) {
      // Commit the snapped geometry before the next switch animates from it.
      void pill.offsetWidth;
      pill.style.transition = reduced ? "none" : INDICATOR_TRANSITION;
    }
    placed.current = true;
  }, [reduced]);

  // The active pill follows the current tab without re-rendering the strip.
  useIsomorphicLayoutEffect(() => {
    measureIndicator(false);
  });

  useEffect(() => {
    const strip = list.current;
    if (!strip) return;
    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => measureIndicator(false));
      observer.observe(strip);
      strip.querySelectorAll<HTMLElement>(".pareto-pane-tab")
        .forEach(node => observer?.observe(node));
    }
    const fonts = typeof document === "undefined" ? undefined : document.fonts;
    let cancelled = false;
    if (fonts) {
      void fonts.ready.then(() => { if (!cancelled) measureIndicator(false); }).catch(() => undefined);
    }
    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, [tabs.length, measureIndicator]);

  // Opening, closing and reordering share one FLIP pass over the tab row.
  useIsomorphicLayoutEffect(() => {
    const next = new Map<number, number>();
    for (const tab of tabs) {
      const node = tabNodes.current.get(tab.id);
      if (!node) continue;
      const left = node.offsetLeft;
      next.set(tab.id, left);
      const previous = positions.current;
      if (!previous || reduced || typeof node.animate !== "function") {
        tabAnimations.current.get(tab.id)?.cancel();
        tabAnimations.current.delete(tab.id);
        continue;
      }
      if (!previous.has(tab.id)) {
        // Newly mounted tabs get their entrance from the shared CSS timeline.
        continue;
      }
      const before = previous.get(tab.id);
      if (before !== undefined && Math.abs(before - left) > 0.5) {
        tabAnimations.current.get(tab.id)?.cancel();
        const animation = node.animate(
          [
            { transform: `translate3d(${before - left}px, 0, 0)` },
            { transform: "translate3d(0, 0, 0)" },
          ],
          { duration: 260, easing: EASE },
        );
        tabAnimations.current.set(tab.id, animation);
        animation.onfinish = () => {
          if (tabAnimations.current.get(tab.id) === animation) tabAnimations.current.delete(tab.id);
        };
      }
    }
    for (const [id, animation] of tabAnimations.current) {
      if (!next.has(id)) {
        animation.cancel();
        tabAnimations.current.delete(id);
      }
    }
    positions.current = next;
  });

  function drop(event: React.DragEvent, before?: number) {
    if (!event.dataTransfer.types.includes(dragType)) return;
    event.preventDefault();
    event.stopPropagation();
    const id = Number(event.dataTransfer.getData(dragType));
    if (id) send({ type: "move", id, pane, before });
  }

  function closeTab(event: MouseEvent<HTMLButtonElement>, tab: Tab) {
    const strip = list.current;
    const node = event.currentTarget.closest<HTMLElement>(".pareto-pane-tab");
    if (strip && node && !prefersReducedMotion() && typeof node.animate === "function") {
      const width = node.offsetWidth;
      const active = Boolean(node.querySelector('[aria-current="page"]'));
      const ghost = node.cloneNode(true) as HTMLElement;
      const computed = window.getComputedStyle(node);
      ghost.className = "";
      for (const property of [
        "display", "boxSizing", "alignItems", "gap", "padding", "borderRadius", "overflow",
        "maxWidth", "backgroundColor", "color", "boxShadow", "fontSize", "fontWeight",
        "letterSpacing", "height",
      ] as const) {
        ghost.style[property] = computed[property];
      }
      if (active) {
        ghost.style.backgroundColor = "#ffffff20";
        ghost.style.boxShadow = "inset 0 0 0 1px #ffffff08, 0 4px 14px -10px rgb(0 0 0 / 80%)";
        const icon = ghost.querySelector<HTMLElement>(".pareto-pane-tab-icon");
        if (icon) icon.style.color = "#d3c1ff";
      }
      for (const button of ghost.querySelectorAll("button")) {
        button.tabIndex = -1;
        button.disabled = true;
        button.removeAttribute("aria-current");
      }
      ghost.setAttribute("aria-hidden", "true");
      ghost.removeAttribute("draggable");
      ghost.style.position = "absolute";
      ghost.style.left = `${node.offsetLeft}px`;
      ghost.style.top = `${node.offsetTop}px`;
      ghost.style.width = `${width}px`;
      ghost.style.height = `${node.offsetHeight}px`;
      ghost.style.margin = "0";
      ghost.style.pointerEvents = "none";
      ghost.style.zIndex = "2";
      ghost.style.transformOrigin = "left center";
      ghost.style.transition = "none";
      strip.appendChild(ghost);
      const animation = ghost.animate(
        [
          { width: `${width}px`, opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" },
          { width: "0px", opacity: 0, transform: "translate3d(-6px, 0, 0) scale(0.9)" },
        ],
        { duration: 200, easing: EASE, fill: "forwards" },
      );
      animation.onfinish = () => ghost.remove();
      animation.oncancel = () => ghost.remove();
    }
    send({ type: "close", id: tab.id });
  }

  return (
    <div ref={list} className="pareto-pane-tab-list" role="group" aria-label="Abas do painel"
      data-focused={focused ? "true" : "false"}
      style={{ position: "relative" }}
      onDragOver={event => { if (event.dataTransfer.types.includes(dragType)) event.preventDefault(); }}
      onDrop={event => drop(event)}>
      {tabs.map((tab, index) => {
        const url = new URL(tabHref(tab), window.location.href);
        const title = desktopTabTitle(url);
        const Icon = desktopTabIcon(url);
        const current = active === tab.id;
        return (
          <div key={tab.id} ref={node => {
            if (node) tabNodes.current.set(tab.id, node);
            else tabNodes.current.delete(tab.id);
          }} className="pareto-pane-tab" data-tab-id={tab.id} draggable
            style={{
              zIndex: 1,
              ...(current ? { background: "transparent", boxShadow: "none" } : null),
            }}
            onDragStart={event => {
              event.dataTransfer.setData(dragType, String(tab.id));
              event.dataTransfer.effectAllowed = "move";
            }}
            onDrop={event => {
              const bounds = event.currentTarget.getBoundingClientRect();
              drop(event, event.clientX < bounds.left + bounds.width / 2 ? tab.id : tabs[index + 1]?.id);
            }}
            onContextMenu={event => openMenu(event, [
              ...(split ? [{ label: "Trocar painéis", action: { type: "swap" as const } }] : []),
              ...(tabs.length > 1 || split ? [{
                label: split ? "Mover para o outro painel" : "Abrir esta aba em tela dividida",
                action: split
                  ? { type: "move" as const, id: tab.id, pane: otherPane(pane) }
                  : { type: "split-tab" as const, id: tab.id },
              }] : []),
              ...(index > 0 ? [{
                label: "Mover para a esquerda",
                action: { type: "move" as const, id: tab.id, pane, before: tabs[index - 1].id },
              }] : []),
              ...(index < tabs.length - 1 ? [{
                label: "Mover para a direita",
                action: { type: "move" as const, id: tab.id, pane, before: tabs[index + 2]?.id },
              }] : []),
              ...(canClose ? [{ label: "Fechar aba", action: { type: "close" as const, id: tab.id } }] : []),
            ])}>
            <button type="button" className="pareto-pane-tab-select" title={title}
              aria-current={current ? "page" : undefined}
              onClick={() => send({ type: "select", id: tab.id })}>
              <Icon className="pareto-pane-tab-icon" aria-hidden="true" />
              <span className="pareto-pane-tab-name">{title}</span>
            </button>
            {canClose && (
              <button type="button" title="Fechar aba" aria-label={`Fechar aba: ${title}`}
                className="pareto-pane-tab-close" onClick={event => closeTab(event, tab)}>
                <X aria-hidden="true" />
              </button>
            )}
          </div>
        );
      })}
      <div ref={indicator} aria-hidden="true"
        style={{
          position: "absolute", top: 0, left: 0, zIndex: 0, width: 0, height: 0,
          borderRadius: 8, background: "#ffffff20",
          boxShadow: "inset 0 0 0 1px #ffffff08, 0 4px 14px -10px rgb(0 0 0 / 80%)",
          opacity: 0, pointerEvents: "none", transform: "translate3d(0, 0, 0)",
          willChange: "transform, width, opacity",
          transition: reduced ? "none" : INDICATOR_TRANSITION,
        }} />
    </div>
  );
}

/**
 * Navigation shared by a tab and the sidebar that mirrors the focused pane.
 * It refuses destinations the current profile cannot access before the route
 * is mounted, so hidden menu items are not the only protection.
 */
function useTabNavigation(
  tab: Tab,
  href: string,
  url: URL,
  send: Send,
  section: RefObject<HTMLElement | null>,
) {
  const appRouter = useRouter();
  const queryClient = useQueryClient();
  const { hasPermission } = useRBAC();

  const navigate = useCallback((destination: string, replace: boolean, scroll = true) => {
    const next = resolveDesktopHref(destination, href, window.location.origin);
    if (!next) {
      const fallback = new URL(destination, url);
      if (fallback.origin === window.location.origin && fallback.pathname.startsWith("/login")) {
        appRouter.replace(fallback.pathname + fallback.search + fallback.hash);
      }
      return;
    }
    const destinationUrl = new URL(next, url);
    const required = desktopRoutePermission(destinationUrl.pathname, destinationUrl.searchParams);
    if (!desktopRouteAllowed(required, hasPermission)) {
      toast.error("Acesso não autorizado", {
        description: "Seu perfil não tem permissão para abrir esta página.",
      });
      return;
    }
    // Links in the shared rail do not own the pane ref; resolve the focused
    // pane by its data attribute so the new page still starts at the top.
    const pane = section.current
      ?? (typeof document === "undefined"
        ? null
        : document.querySelector<HTMLElement>(`[data-desktop-tab="${tab.id}"]`));
    if (scroll && next.split(/[?#]/)[0] !== url.pathname) {
      pane?.querySelector(".app-main-content")?.scrollTo(0, 0);
    }
    send({ type: "navigate", id: tab.id, href: next, replace });
    if (scroll && destinationUrl.pathname === url.pathname && destinationUrl.search === url.search) {
      requestAnimationFrame(() => {
        const target = destinationUrl.hash
          ? Array.from(pane?.querySelectorAll<HTMLElement>("[id]") ?? [])
              .find(element => element.id === destinationUrl.hash.slice(1))
          : null;
        if (target) target.scrollIntoView();
        else if (!destinationUrl.hash) pane?.querySelector(".app-main-content")?.scrollTo(0, 0);
      });
    }
  }, [appRouter, hasPermission, href, section, send, tab.id, url]);

  const router = useMemo<AppRouterInstance>(() => ({
    push: (to, options) => navigate(to, false, options?.scroll),
    replace: (to, options) => navigate(to, true, options?.scroll),
    back: () => send({ type: "history", id: tab.id, offset: -1 }),
    forward: () => send({ type: "history", id: tab.id, offset: 1 }),
    refresh: () => { void queryClient.invalidateQueries({ type: "active" }); },
    prefetch: () => {},
    bfcacheId: `desktop-${tab.id}-${url.pathname}`,
  }), [navigate, queryClient, send, tab.id, url.pathname]);

  return { navigate, router, hasPermission };
}

function editableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT";
}

function resolvedLink(event: MouseEvent, href: string) {
  const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
  if (!(anchor instanceof HTMLAnchorElement) || anchor.hasAttribute("download")) return null;
  const destination = resolveDesktopHref(anchor.getAttribute("href") ?? "", href, window.location.origin);
  return destination ? { anchor, destination } : null;
}

/** Blocked route: no module component, query hook or cached panel is mounted. */
function RouteAccessDenied({ title }: { title: string }) {
  return (
    <div className="grid min-h-60 place-items-center px-6 py-10">
      <div role="alert" className="max-w-md space-y-3 text-center">
        <span className="mx-auto grid size-10 place-items-center rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
          <ShieldAlert className="size-5" aria-hidden="true" />
        </span>
        <h2 className="font-serif text-lg">Acesso não autorizado</h2>
        <p className="text-sm text-muted-foreground">
          Seu perfil não tem permissão para abrir “{title}”. Nenhum dado deste módulo foi
          carregado. Fale com um administrador se precisar deste acesso.
        </p>
      </div>
    </div>
  );
}

function CompanyUnavailable({ state, apiHost, companiesError, hasCompanies, onRetry, onSignOut }: {
  state: "missing-company" | "api-unreachable";
  apiHost: string;
  companiesError: string | null;
  hasCompanies: boolean;
  onRetry: () => Promise<void>;
  onSignOut: () => void;
}) {
  const [retrying, setRetrying] = useState(false);
  const unreachable = state === "api-unreachable";

  const retry = async () => {
    if (retrying) return;
    setRetrying(true);
    try {
      await onRetry();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-gradient-to-b from-[#272336] to-[#211e30] px-6 text-white dark:from-[#191725] dark:to-[#191623]">
      <div className="absolute inset-x-0 top-0 flex h-9 items-center justify-end pr-1" data-tauri-drag-region="">
        <WindowControls tone="dark" />
      </div>
      <div role="alert"
        className="w-full max-w-md rounded-xl border border-white/10 bg-[#1e1b2c]/90 p-6 text-center shadow-2xl ring-1 ring-white/[0.04]">
        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#b095ff]">Pareto Aurora</p>
        <h1 className="mt-3 font-serif text-xl">
          {unreachable ? "Servidor indisponível" : "Nenhuma empresa ativa"}
        </h1>
        {unreachable ? (
          <>
            <p className="mt-2 text-sm leading-relaxed text-[#cdc7dc]">
              Não foi possível carregar suas empresas a partir da API configurada em{" "}
              <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[12px] text-white/90">{apiHost}</span>.
              O servidor pode estar offline ou inacessível. As abas ficam protegidas até a conexão
              voltar, para que nada seja aberto com dados incompletos.
            </p>
            {companiesError && (
              <p className="mt-2 text-[11px] leading-relaxed text-[#a9a2bb]">{companiesError}</p>
            )}
          </>
        ) : (
          <p className="mt-2 text-sm leading-relaxed text-[#cdc7dc]">
            {hasCompanies
              ? "Não foi possível determinar qual empresa usar neste ambiente."
              : "Sua conta está autenticada, mas nenhuma empresa foi encontrada para este ambiente."}{" "}
            As abas ficam indisponíveis até uma empresa ser resolvida, para que nenhum dado de outra
            empresa apareça aqui.
          </p>
        )}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <BareButton type="button" onClick={() => void retry()} disabled={retrying} aria-busy={retrying}
            className="rounded-md bg-[#b095ff] px-3 py-1.5 text-sm font-medium text-[#241a3a] transition-colors hover:bg-[#c0a9ff] disabled:cursor-progress disabled:opacity-70">
            {retrying ? "Tentando…" : "Tentar novamente"}
          </BareButton>
          <BareButton type="button" onClick={onSignOut}
            className="rounded-md border border-white/15 px-3 py-1.5 text-sm font-medium text-white/90 transition-colors hover:bg-white/10">
            Sair da conta
          </BareButton>
        </div>
      </div>
    </div>
  );
}

function TabView({ tab, visible, commandPalette, send, openMenu, left, right }: {
  tab: Tab;
  visible: boolean;
  commandPalette: boolean;
  send: Send;
  openMenu: OpenMenu;
  left: string;
  right: string;
}) {
  const href = tabHref(tab);
  const url = useMemo(() => new URL(href, window.location.href), [href]);
  const params = useMemo(() => desktopRouteParams(url.pathname), [url.pathname]);
  const section = useRef<HTMLElement>(null);
  const { navigate, router, hasPermission } = useTabNavigation(tab, href, url, send, section);
  const permission = useMemo(
    () => desktopRoutePermission(url.pathname, url.searchParams),
    [url],
  );
  const permitted = desktopRouteAllowed(permission, hasPermission);
  const reduced = usePrefersReducedMotion();
  const paneAnimation = useRef<Animation | null>(null);
  const wasVisible = useRef(false);
  const lastRoute = useRef({ href, index: tab.index });

  // Switching tabs reveals the pane with a short rise; navigating inside it
  // slides in from the direction the history moved.
  useIsomorphicLayoutEffect(() => {
    const el = section.current;
    const previous = lastRoute.current;
    const becameVisible = visible && !wasVisible.current;
    const routeChanged = href !== previous.href;
    const forward = tab.index >= previous.index;
    wasVisible.current = visible;
    lastRoute.current = { href, index: tab.index };
    if (!el) return;
    if (!visible) {
      paneAnimation.current?.cancel();
      paneAnimation.current = null;
      return;
    }
    if (!becameVisible && !routeChanged) return;
    paneAnimation.current?.cancel();
    paneAnimation.current = null;
    if (reduced || typeof el.animate !== "function") return;
    const routed = routeChanged && !becameVisible;
    // The CSS timeline fades a re-shown pane; this layer adds direction and
    // lift, and owns the whole fade when only the route inside changed.
    const frames = routed
      ? [
          { opacity: 0, transform: `translate3d(${forward ? 10 : -10}px, 2px, 0) scale(0.998)` },
          { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" },
        ]
      : [
          { transform: "translate3d(0, 5px, 0) scale(0.996)" },
          { transform: "translate3d(0, 0, 0) scale(1)" },
        ];
    const animation = el.animate(frames, { duration: routed ? 240 : 280, easing: EASE });
    paneAnimation.current = animation;
    animation.onfinish = () => {
      if (paneAnimation.current === animation) paneAnimation.current = null;
    };
  }, [visible, href, tab.index, reduced]);

  const getLink = (event: MouseEvent) => resolvedLink(event, href);

  function clickLink(event: MouseEvent) {
    const link = getLink(event);
    if (!link || event.defaultPrevented || event.altKey || event.shiftKey) return;
    if (event.type === "auxclick" && event.button !== 1) return;
    event.preventDefault();
    if (event.ctrlKey || event.metaKey || event.button === 1 || link.anchor.target === "_blank") {
      send({ type: "add", pane: tab.pane, href: link.destination });
    } else {
      navigate(link.destination, false);
    }
  }

  const frame = (
    <AppRouterContext.Provider value={router}>
      <PathnameContext.Provider value={url.pathname}>
        <SearchParamsContext.Provider value={url.searchParams}>
          <PathParamsContext.Provider value={params}>
            {/* The shell owns the frame, the rail and the tab strip: a pane is
                only the page, so no second white header is painted inside it. */}
            <MainLayoutWrapper desktopShell showSidebar={false} commandPalette={commandPalette}>
              <Suspense fallback={<PageLoading />}>
                {permitted
                  ? <DesktopRoute url={url} />
                  : <RouteAccessDenied title={desktopTabTitle(url)} />}
              </Suspense>
            </MainLayoutWrapper>
          </PathParamsContext.Provider>
        </SearchParamsContext.Provider>
      </PathnameContext.Provider>
    </AppRouterContext.Provider>
  );

  return (
    <section ref={section} data-desktop-tab={tab.id} className="pareto-desktop-pane" hidden={!visible}
      style={{ left, right }}
      onPointerDownCapture={() => send({ type: "focus", pane: tab.pane })}
      onFocusCapture={() => send({ type: "focus", pane: tab.pane })}
      onClickCapture={clickLink} onAuxClickCapture={clickLink}
      onContextMenu={event => {
        if (event.defaultPrevented) return;
        const link = getLink(event);
        if (!link) return;
        openMenu(event, [
          { label: "Abrir em nova aba", action: { type: "add", pane: tab.pane, href: link.destination } },
          { label: "Abrir em tela dividida", action: { type: "add", pane: tab.pane, href: link.destination, split: true } },
        ]);
      }}>
      {frame}
    </section>
  );
}

/**
 * One sidebar for the whole workspace, bound to the focused pane. Links and
 * active states follow that pane's tab, so a split view never shows two rails
 * or highlights a module that belongs to the other pane.
 */
function FocusedSidebar({ tab, send, openMenu }: { tab: Tab; send: Send; openMenu: OpenMenu }) {
  const href = tabHref(tab);
  const url = useMemo(() => new URL(href, window.location.href), [href]);
  const params = useMemo(() => desktopRouteParams(url.pathname), [url.pathname]);
  const section = useRef<HTMLElement>(null);
  const { navigate, router } = useTabNavigation(tab, href, url, send, section);

  function clickLink(event: MouseEvent) {
    const link = resolvedLink(event, href);
    if (!link || event.defaultPrevented || event.altKey || event.shiftKey) return;
    if (event.type === "auxclick" && event.button !== 1) return;
    event.preventDefault();
    if (event.ctrlKey || event.metaKey || event.button === 1 || link.anchor.target === "_blank") {
      send({ type: "add", pane: tab.pane, href: link.destination });
    } else {
      navigate(link.destination, false);
    }
  }

  return (
    <AppRouterContext.Provider value={router}>
      <PathnameContext.Provider value={url.pathname}>
        <SearchParamsContext.Provider value={url.searchParams}>
          <PathParamsContext.Provider value={params}>
            <div className="pareto-desktop-rail" onClickCapture={clickLink} onAuxClickCapture={clickLink}
              onContextMenu={event => {
                if (event.defaultPrevented) return;
                const link = resolvedLink(event, href);
                if (!link) return;
                openMenu(event, [
                  { label: "Abrir em nova aba", action: { type: "add", pane: tab.pane, href: link.destination } },
                  { label: "Abrir em tela dividida", action: { type: "add", pane: tab.pane, href: link.destination, split: true } },
                ]);
              }}>
              <Sidebar />
            </div>
          </PathParamsContext.Provider>
        </SearchParamsContext.Provider>
      </PathnameContext.Provider>
    </AppRouterContext.Provider>
  );
}

/**
 * Left side of the single 50px bar: the Aurora signature over the frame's own
 * gradient (never a white box), the focused tab's back/forward controls and
 * the rail collapse toggle. The logo returns the focused pane to Início using
 * that pane's own router.
 */
function AuroraBrandBar({
  collapsed, canGoBack, canGoForward, onBack, onForward, onHome, onToggle,
}: {
  collapsed: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  onBack: () => void;
  onForward: () => void;
  onHome: () => void;
  onToggle: () => void;
}) {
  return (
    <div className="pareto-aurora-brand" data-collapsed={collapsed ? "true" : undefined}
      data-tauri-drag-region="">
      <button type="button" className="pareto-aurora-brand-name" onClick={onHome}
        title="Pareto Aurora · Início" aria-label="Ir para o Início">
        <AuroraBrand
          product="aurora"
          variant={collapsed ? "icon" : "full"}
          surface="dark"
          height={collapsed ? 24 : 21}
          decorative
        />
      </button>
      {!collapsed && (
        <div className="pareto-aurora-brand-actions">
          <div className="pareto-aurora-nav" role="group" aria-label="Histórico de navegação">
            <button type="button" className="pareto-aurora-nav-button" onClick={onBack}
              disabled={!canGoBack} title="Voltar" aria-label="Voltar"
              aria-keyshortcuts="Alt+ArrowLeft">
              <ArrowLeft aria-hidden="true" />
            </button>
            <button type="button" className="pareto-aurora-nav-button" onClick={onForward}
              disabled={!canGoForward} title="Avançar" aria-label="Avançar"
              aria-keyshortcuts="Alt+ArrowRight">
              <ArrowRight aria-hidden="true" />
            </button>
          </div>
          <button type="button" className="pareto-aurora-tool" onClick={onToggle}
            title="Recolher navegação" aria-label="Recolher navegação">
            <PanelLeft aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Right side of the bar: dark tab strips (one per pane in split mode), the
 * Aurora search pill anchored to the theme and layout toggles, and the caption
 * buttons. The empty spacer stays draggable so the window can still be moved.
 */
function AuroraTitlebar({ state, divided, split, collapsed, send, openMenu, onToggleSidebar }: {
  state: WorkspaceState;
  divided: boolean;
  split: boolean;
  collapsed: boolean;
  send: Send;
  openMenu: OpenMenu;
  onToggleSidebar: () => void;
}) {
  const { resolvedTheme, setTheme } = useTheme();
  const { open } = useCommandPalette();
  const panes: Pane[] = divided ? ["left", "right"] : [state.maximized ?? "left"];
  const dark = resolvedTheme === "dark";

  return (
    <div className="pareto-aurora-titlebar" data-tauri-drag-region="">
      {collapsed && (
        <button type="button" className="pareto-aurora-tool" onClick={onToggleSidebar}
          title="Expandir navegação" aria-label="Expandir navegação">
          <PanelLeft aria-hidden="true" />
        </button>
      )}
      <div className="pareto-aurora-tabs">
        {panes.map((pane, index) => (
          <Fragment key={pane}>
            {index > 0 && <span className="pareto-aurora-tabs-divider" aria-hidden="true" />}
            <TabStrip tabs={state.tabs.filter(tab => tab.pane === pane)}
              active={state.active[pane] ?? -1} pane={pane} canClose={state.tabs.length > 1}
              split={split} focused={!divided || state.focused === pane}
              send={send} openMenu={openMenu} />
          </Fragment>
        ))}
      </div>
      <button type="button" className="pareto-aurora-tab-add" title="Nova aba" aria-label="Nova aba"
        onClick={() => send({ type: "add", pane: state.focused })}>
        <Plus aria-hidden="true" />
      </button>
      <span className="pareto-aurora-drag" data-tauri-drag-region="" aria-hidden="true" />
      <button type="button" className="pareto-aurora-search" onClick={open}
        title="Buscar no Pareto (Ctrl K)" aria-label="Buscar no Pareto">
        <Search className="pareto-aurora-search-icon" aria-hidden="true" />
        <span className="pareto-aurora-search-label">Buscar no Pareto</span>
        <kbd>Ctrl K</kbd>
      </button>
      <span className="pareto-aurora-drag" data-tauri-drag-region="" aria-hidden="true" />
      <button type="button" className="pareto-aurora-tool"
        onClick={() => setTheme(dark ? "light" : "dark")}
        title="Alternar tema claro e escuro" aria-label="Alternar tema claro e escuro">
        {dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
      </button>
      <button type="button" className="pareto-aurora-tool" aria-pressed={split}
        onClick={() => send({ type: "toggle-split" })}
        title={split ? "Sair da tela dividida" : "Dividir tela"}
        aria-label={split ? "Sair da tela dividida" : "Dividir tela"}>
        {split ? <PanelRightClose aria-hidden="true" /> : <PanelRightOpen aria-hidden="true" />}
      </button>
      {split && (
        <button type="button" className="pareto-aurora-tool" aria-pressed={Boolean(state.maximized)}
          onClick={() => send({ type: "toggle-maximize" })}
          title={state.maximized ? "Restaurar divisão" : "Maximizar painel em foco"}
          aria-label={state.maximized ? "Restaurar divisão" : "Maximizar painel em foco"}>
          {state.maximized ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
        </button>
      )}
      <WindowControls tone="dark" />
    </div>
  );
}

/**
 * Remounting by user/company is the reset: tabs, panes, split ratio, history
 * and menus never survive an account or company change.
 */
export function DesktopWorkspace({ initialPath }: { initialPath: string }) {
  const { currentUser, activeCompanySlug } = useUserContext();
  const shellScale = useDesktopAuroraScale();
  return (
    <DesktopWorkspaceSurface
      key={`${currentUser?.id ?? "anon"}:${activeCompanySlug || "pending"}`}
      initialPath={initialPath}
      shellScale={shellScale}
    />
  );
}

function DesktopWorkspaceSurface({ initialPath, shellScale }: {
  initialPath: string;
  shellScale: ReturnType<typeof useDesktopAuroraScale>;
}) {
  const realRouter = useRouter();
  const {
    isLoading, currentUser, activeCompanySlug, companies, companiesError, isCompanyResolved,
    retryCompanies, logout,
  } = useUserContext();
  const { isLoading: rbacLoading } = useRBAC();
  const { isCollapsed, toggleSidebar } = useSidebar();
  const [state, send] = useReducer(workspaceReducer, initialPath, pathname => initialWorkspace(
    resolveDesktopHref(pathname + window.location.search + window.location.hash, HOME, window.location.origin) ?? HOME,
  ));
  const [ratio, setRatio] = useState(50);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [resizing, setResizing] = useState(false);
  const [switching, setSwitching] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const pages = useRef<HTMLDivElement>(null);
  const lastCompanyEvent = useRef<string | null>(null);
  const split = state.active.right !== null;
  const divided = split && !state.maximized;
  // The lock screen keeps a fixed frame in both themes, so the entrance can
  // name the API it tried to reach instead of a generic "server".
  const apiHost = useMemo(() => {
    try {
      return new URL(getApiUrl(), window.location.origin).host;
    } catch {
      return getApiUrl();
    }
  }, []);
  // Tabs only mount once identity, company and permissions are resolved.
  const shellState = desktopShellState({
    isLoading,
    hasUser: Boolean(currentUser),
    companyResolved: isCompanyResolved,
    activeCompanySlug,
    companiesError,
    isSuperuser: Boolean(currentUser?.is_superuser),
    accessLoading: rbacLoading,
  });
  const ready = shellState === "ready";
  const focusedTab = state.tabs.find(tab => tab.id === state.active[state.focused]) ?? state.tabs[0];
  // The brand lives outside the rail but must still navigate the focused pane.
  const brandSection = useRef<HTMLElement>(null);
  const brandHref = tabHref(focusedTab);
  const brandUrl = useMemo(() => new URL(brandHref, window.location.href), [brandHref]);
  const { navigate: navigateFocused } = useTabNavigation(
    focusedTab, brandHref, brandUrl, send, brandSection,
  );

  useEffect(() => {
    if (!isLoading && !currentUser) realRouter.replace("/login");
  }, [isLoading, currentUser, realRouter]);

  useEffect(() => {
    if (!ready) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const id = state.active[state.focused];
      if (id === null) return;
      const key = event.key.toLowerCase();
      let action: WorkspaceAction | undefined;
      if (event.ctrlKey && !event.altKey && key === "t") action = { type: "add", pane: state.focused };
      if (event.ctrlKey && !event.altKey && key === "w") action = { type: "close", id };
      if (event.ctrlKey && key === "tab") {
        const tabs = state.tabs.filter(tab => tab.pane === state.focused);
        const index = tabs.findIndex(tab => tab.id === id);
        action = { type: "select", id: tabs[(index + tabs.length + (event.shiftKey ? -1 : 1)) % tabs.length].id };
      }
      if (event.altKey && !event.ctrlKey && !event.metaKey
        && (key === "arrowleft" || key === "arrowright")) {
        // Inputs own Alt+Arrow for caret movement; only navigate outside them.
        if (editableTarget(event.target)) return;
        action = { type: "history", id, offset: key === "arrowleft" ? -1 : 1 };
      }
      if (!action) return;
      event.preventDefault();
      send(action);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ready, state]);

  // Switching companies must not carry tabs, split layout or history over:
  // the sidebar announces the change and this shell resets itself.
  useEffect(() => {
    const onCompanyChanged = (event: Event) => {
      const detail = (event as CustomEvent<CompanyChangedDetail>).detail;
      if (!detail?.companyId || lastCompanyEvent.current === detail.companyId) return;
      lastCompanyEvent.current = detail.companyId;
      // Hide the panes before the reload so the previous company's screens
      // cannot be read while the new environment is being prepared.
      setSwitching(true);
      send({ type: "reset" });
      setRatio(50);
      setMenu(null);
      setResizing(false);
      toast.info(
        detail.companyName ? `Ambiente de ${detail.companyName} pronto` : "Ambiente da nova empresa pronto",
        {
          id: COMPANY_SWITCH_TOAST_ID,
          description: "Abas, painéis e dados da empresa anterior foram limpos.",
          duration: 3200,
        },
      );
    };
    window.addEventListener(COMPANY_CHANGED_EVENT, onCompanyChanged);
    return () => window.removeEventListener(COMPANY_CHANGED_EVENT, onCompanyChanged);
  }, []);

  if (shellState === "missing-company" || shellState === "api-unreachable") {
    return (
      <CompanyUnavailable
        state={shellState}
        apiHost={apiHost}
        companiesError={companiesError}
        hasCompanies={companies.length > 0}
        onRetry={retryCompanies}
        onSignOut={() => { void logout(); }}
      />
    );
  }

  const openMenu: OpenMenu = (event, items) => {
    if (!items.length) return;
    event.preventDefault();
    event.stopPropagation();
    const zoom = shellScale.zoom || 1;
    setMenu({
      x: Math.max(0, Math.min(event.clientX / zoom, shellScale.scaledWidth - 226)),
      y: Math.max(0, Math.min(event.clientY / zoom, shellScale.scaledHeight - 12 - items.length * 34)),
      items,
    });
  };
  const closeMenu = () => setMenu(null);
  /** Panel bounds (the inset workspace), not the outer frame, define the drag range. */
  const measure = () => pages.current?.getBoundingClientRect() ?? container.current?.getBoundingClientRect();
  const adjustRatio = (next: number) => {
    const zoom = shellScale.zoom || 1;
    const width = (measure()?.width ?? 1024) / zoom;
    const minimum = Math.min(45, 28_000 / width);
    setRatio(Math.max(minimum, Math.min(100 - minimum, next)));
  };
  /** Magnetic center: the divider locks to 50% while inside the 48–52% band. */
  const dragRatio = (next: number) => adjustRatio(next >= 48 && next <= 52 ? 50 : next);
  const stopResizing = () => setResizing(false);

  const shellReady = ready && !switching;

  return (
    <StartupCurtain ready={shellReady} collapsed={isCollapsed}>
      <div className="pareto-desktop-workspace" ref={container} data-split={divided}
        data-resizing={resizing || undefined}
        data-size={shellScale.size}
        data-short={shellScale.short || undefined}
        data-low={shellScale.low || undefined}
        data-compact={shellScale.compact || undefined}
        style={{
          zoom: shellScale.zoom !== 1 ? shellScale.zoom : undefined,
          width: shellScale.zoom !== 1 ? `${shellScale.scaledWidth}px` : undefined,
          height: shellScale.zoom !== 1 ? `${shellScale.scaledHeight}px` : undefined,
          "--desktop-sidebar-width": isCollapsed ? "60px" : `${shellScale.sideWidth}px`,
          "--aurora-bar": `${shellScale.barHeight}px`,
          "--gap": `${shellScale.gap}px`,
          "--plot": `${shellScale.plotHeight}px`,
          "--banner": `${shellScale.bannerHeight}px`,
        } as CSSProperties}>
        <AuroraBrandBar collapsed={isCollapsed}
          canGoBack={focusedTab.index > 0}
          canGoForward={focusedTab.index < focusedTab.history.length - 1}
          onBack={() => send({ type: "history", id: focusedTab.id, offset: -1 })}
          onForward={() => send({ type: "history", id: focusedTab.id, offset: 1 })}
          onHome={() => navigateFocused(HOME, false)}
          onToggle={toggleSidebar} />
        <AuroraTitlebar state={state} divided={divided} split={split} collapsed={isCollapsed}
          send={send} openMenu={openMenu} onToggleSidebar={toggleSidebar} />
        {shellReady && <FocusedSidebar tab={focusedTab} send={send} openMenu={openMenu} />}
        {shellReady && (
          <div key={activeCompanySlug ?? ""} ref={pages} className="pareto-desktop-pages">
            {state.tabs.map(tab => {
              const visible = state.active[tab.pane] === tab.id && (!state.maximized || state.maximized === tab.pane);
              return (
                <TabView key={tab.id} tab={tab} visible={visible} send={send} openMenu={openMenu}
                  commandPalette={state.focused === tab.pane && visible}
                  left={divided && tab.pane === "right" ? `calc(${ratio}% + 3px)` : "0"}
                  right={divided && tab.pane === "left" ? `calc(${100 - ratio}% + 3px)` : "0"} />
              );
            })}
          </div>
        )}
        {shellReady && divided && (
          <div className="pareto-desktop-divider" role="separator" tabIndex={0}
            style={{
              left: `calc(var(--desktop-sidebar-width, 0px) + (100% - var(--desktop-sidebar-width, 0px) - 8px) * ${ratio / 100})`,
            }}
            data-active={resizing || undefined}
            aria-orientation="vertical" aria-label="Redimensionar painéis" aria-valuenow={Math.round(ratio)}
            aria-valuemin={20} aria-valuemax={80}
            onPointerDown={event => {
              if (event.button !== 0) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              setResizing(true);
            }}
            onPointerMove={event => {
              const bounds = measure();
              if (bounds && event.currentTarget.hasPointerCapture(event.pointerId)) {
                dragRatio((event.clientX - bounds.left) / bounds.width * 100);
              }
            }}
            onPointerUp={stopResizing}
            onPointerCancel={stopResizing}
            onLostPointerCapture={stopResizing}
            onDoubleClick={() => setRatio(50)}
            onKeyDown={event => {
              if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
              event.preventDefault();
              adjustRatio(ratio + (event.key === "ArrowLeft" ? -2 : 2));
            }} />
        )}
        {menu && (
          <div className="pareto-desktop-menu-backdrop" onPointerDown={closeMenu}
            onContextMenu={event => { event.preventDefault(); closeMenu(); }}
            onKeyDown={event => { if (event.key === "Escape") closeMenu(); }}>
            <div className="pareto-desktop-menu" style={{ left: menu.x, top: menu.y }}
              role="group" aria-label="Ações da aba" onPointerDown={event => event.stopPropagation()}>
              {menu.items.map(({ label, action }, index) => (
                <button key={label} autoFocus={index === 0} type="button" onClick={() => { closeMenu(); send(action); }}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
        {shellReady && <AuroraFocusOverlay />}
      </div>
    </StartupCurtain>
  );
}
