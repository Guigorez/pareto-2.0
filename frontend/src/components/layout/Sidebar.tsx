"use client";

import { BareButton } from "@/components/ui/button"
import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useState, useEffect, useMemo, useCallback } from "react";
import {
  ArrowUpRight,
  Building2,
  ChartNoAxesCombined,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Columns3,
  Hash,
  House,
  Inbox,
  SquareCheckBig,
  PanelLeft,
  Pin,
  PinOff,
  Plus,
  Search,
  Settings,
} from "lucide-react";
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useReducedMotion,
  type Transition,
} from "framer-motion";
import { cn } from "@/lib/utils";

import { useUserContext } from "@/context/UserContext";
import { useSidebar } from "@/providers/SidebarProvider";
import { useCommandPalette } from "@/providers/CommandPaletteProvider";
import { useRBAC } from "@/hooks/useRBAC";
import { PERMISSIONS, type PermissionResource } from "@/config/permissions";
import {
  NAVIGATION_GROUPS,
  filterBetaNavigation,
  filterWebNavigation,
  flattenNavigationItems,
  isNavigationHrefActive,
  type NavigationGroup,
  type NavigationItem,
} from "@/config/navigation";
import { isDesktopRuntime } from "@/features/desktop/runtime";
import { buildAuroraInbox } from "@/features/aurora-work/aurora-inbox-model";
import {
  useAuroraPeopleMap,
  useAuroraWorkspace,
} from "@/features/aurora-work/use-aurora-work";
import type { AuroraChannel, AuroraPerson } from "@/features/aurora-work/types";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";
import { ParetoBrand } from "./ParetoBrand";
import { UserAccountMenu } from "./UserAccountMenu";

const DesktopUpdateButton = dynamic(
  () => import("@/features/desktop/DesktopUpdateButton").then((mod) => mod.DesktopUpdateButton),
  { ssr: false, loading: () => null },
);

const IS_BETA = process.env.NEXT_PUBLIC_BETA_MODE === "true";

// ---------------------------------------------------------------------------
// Aurora sidebar surface
// The rail is dark in both themes (frame #272336 / #191725) so the workspace
// panel reads as an inset canvas, matching the desktop shell. The desktop
// workspace paints a continuous gradient instead of a flat strip so the brand
// header never looks like a separate white band.
// ---------------------------------------------------------------------------
const SIDEBAR_SURFACE = "bg-[#272336] dark:bg-[#191725]";
const SIDEBAR_SURFACE_DESKTOP =
  "bg-gradient-to-b from-[#272336] to-[#211e30] dark:from-[#191725] dark:to-[#191623]";
const NAV_IDLE = "text-[#cdc7dc] hover:bg-white/[0.07] hover:text-white";
const NAV_ACTIVE = "text-white font-medium";
const NAV_ACTIVE_AURORA = "text-white font-[570]";
const NAV_ICON = "text-[#bbb5cb]";
const NAV_ICON_ACTIVE = "text-[#e0cdff]";
const GROUP_LABEL = "text-[11px] font-medium text-[#9a94ab]";
const AURORA_FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b095ff]/60";

// Desktop tree, measured against the approved prototype (pareto.css 83–108).
const AURORA_ROW =
  "aurora-nav-row rounded-[8px] font-[435]";
const AURORA_ROW_IDLE = "text-[#d9d5e4] hover:bg-white/[0.05] hover:text-white";
const AURORA_ROW_JOINED = "text-[#f3edff] font-medium";
const AURORA_GROUP_HEADER =
  "mb-1 ml-[12px] mr-[5px] flex h-[25px] items-center justify-between text-[12px] text-[#aaa4ba]";
const AURORA_GROUP_TITLE =
  "flex h-full items-center gap-[5px] text-[12px] font-medium transition-colors hover:text-white";
const AURORA_BADGE =
  "inline-flex h-[17px] min-w-[19px] items-center justify-center rounded-[6px] bg-[#fec6a6] px-[5px] text-[11px] font-bold leading-[17px] text-[#472c3c]";
const COLLABORATION_HREF = "/tarefas?tab=colaboracao";

const SIDEBAR_WIDTH = { collapsed: 60, expanded: 256 } as const;
const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
const EASE_IN: [number, number, number, number] = [0.4, 0, 0.2, 1];
const PILL_SPRING: Transition = { type: "spring", stiffness: 420, damping: 36, mass: 0.8 };
const PRESS_SPRING: Transition = { type: "spring", stiffness: 560, damping: 28, mass: 0.55 };
const PILL_NAV = "sidebar-active-pill-nav";
const PILL_PINS = "sidebar-active-pill-pins";
const PILL_CHANNELS = "sidebar-active-pill-channels";
const PILL_DMS = "sidebar-active-pill-dms";

const MotionLink = motion.create(Link);

/**
 * Pill que desliza entre os destinos ativos da sidebar via `layoutId`.
 * Fica atrás do conteúdo (z-0) e anima com spring; em reduced-motion troca
 * instantaneamente para não introduzir deslocamento.
 */
function ActivePill({
  layoutId,
  tone = "active",
}: {
  layoutId: string;
  tone?: "active" | "joined";
}) {
  const prefersReducedMotion = useReducedMotion();
  return (
    <motion.span
      layoutId={layoutId}
      aria-hidden="true"
      transition={prefersReducedMotion ? { duration: 0 } : PILL_SPRING}
      className={cn(
        "pointer-events-none absolute inset-0 z-0 rounded-[inherit]",
        tone === "joined"
          ? "bg-white/[0.06]"
          : "bg-[#4e4169] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.07)] dark:bg-[#44395f]",
      )}
    />
  );
}

const DESKTOP_AREA_ICONS: Record<string, typeof House> = {
  Comercial: ChartNoAxesCombined,
  "Administração": Building2,
};

const DESKTOP_AREA_LABELS: Record<string, string> = {
  "Operações & Logística": "Operações",
};

// Desktop tree labels, measured against the approved prototype
// (comercial.css 10–17). The tree reads better with short, sentence-case child
// names than with the canonical page titles used by the web navigation.
const DESKTOP_CHILD_LABELS: Record<string, string> = {
  "/vendas": "Vendas",
  "/vendas/luneta": "Metas de venda",
  "/vendas/viabilidade-margem": "Margem rápida",
  "/marketing": "Central de Ads",
  "/marketing?secao=campanhas": "Campanhas",
  "/marketing?secao=calendario": "Calendário comercial",
  "/operacoes/inventario": "Inventário",
  "/operacoes/ficha-produto": "Ficha do produto",
  "/operacoes/lisalog": "Expedição",
  "/operacoes/correios": "Correios",
  "/compras/embarques": "Embarques",
  "/compras/planejamento": "Planejamento",
  "/compras/catalogo": "Produtos e catálogo",
  "/compras/fabricas": "Fábricas e sourcing",
};

// Aurora tree connector: a 1px guide running from just below the parent down to
// the centre of the last child, with a 9px horizontal tick into every child.
// The active child replaces its tick with the 5px lilac node (comercial.css 17).
const AURORA_TREE_GUIDE =
  "relative before:absolute before:left-0 before:top-0 before:bottom-[16px] before:w-px before:bg-white/[0.19] before:content-['']";
const AURORA_TREE_TICK =
  "before:absolute before:left-[-11px] before:top-1/2 before:h-px before:w-[9px] before:bg-white/[0.19] before:content-['']";
const AURORA_TREE_NODE =
  "after:absolute after:left-[-13.5px] after:top-[calc(50%_-_2.5px)] after:size-[5px] after:rounded-full after:bg-[#c2a7fa] after:content-['']";

// ---------------------------------------------------------------------------
// NavItem Component
// ---------------------------------------------------------------------------
function NavItem({
  item,
  isActive,
  isCollapsed,
  favoriteIds,
  onToggleFavorite,
  variant = "web",
  showPin = true,
}: {
  item: NavigationItem;
  isActive: (href: string) => boolean;
  isCollapsed: boolean;
  favoriteIds: string[];
  onToggleFavorite: (id: string) => void;
  variant?: "web" | "aurora";
  showPin?: boolean;
}) {
  const aurora = variant === "aurora";
  const hasChildren = Boolean(item.children && item.children.length > 0);
  const isChildActive = Boolean(
    hasChildren &&
      item.children?.some((child) => child.href && isActive(child.href)),
  );
  const isSelfActive = item.href ? isActive(item.href) : false;

  const [isOpen, setIsOpen] = useState(isChildActive);

  useEffect(() => {
    if (isChildActive) setIsOpen(true);
  }, [isChildActive]);

  const prefersReducedMotion = useReducedMotion();
  const Icon = aurora ? DESKTOP_AREA_ICONS[item.label] ?? item.icon : item.icon;
  const desktopLabel = item.label;

  const activeClass = aurora ? NAV_ACTIVE_AURORA : NAV_ACTIVE;
  const idleClass = aurora ? AURORA_ROW_IDLE : NAV_IDLE;

  // Collapsible parent with sub-navigation
  if (hasChildren && item.children) {
    if (isCollapsed) {
      return (
        <li>
          <DropdownMenu>
            <Tooltip delayDuration={120}>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <BareButton
                    type="button"
                    aria-label={item.label}
                    className={cn(
                      "group relative flex items-center justify-center rounded-lg h-9 w-9 mx-auto transition-[color,background-color,transform] duration-200 cursor-pointer data-[state=open]:bg-[#4e4169] data-[state=open]:text-white motion-safe:active:scale-90",
                      AURORA_FOCUS,
                      isChildActive
                        ? activeClass
                        : "text-[#bbb5cb] hover:bg-white/[0.07] hover:text-white",
                    )}
                  >
                    {isChildActive && <ActivePill layoutId={PILL_NAV} />}
                    {Icon && (
                      <Icon className="relative z-10 size-4 shrink-0 stroke-[1.6] transition-transform duration-200 group-hover:scale-110 motion-reduce:transform-none" />
                    )}
                  </BareButton>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent
                side="right"
                sideOffset={8}
                className="font-medium text-xs"
              >
                {item.label}
              </TooltipContent>
            </Tooltip>
            <DropdownMenuContent
              side="right"
              align="start"
              sideOffset={10}
              className="w-56 shadow-xl"
            >
              <DropdownMenuLabel>
                {item.label}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {item.children.map((child) => {
                if (!child.href) return null;
                const childActive = isActive(child.href);
                const childLabel = aurora
                  ? (DESKTOP_CHILD_LABELS[child.href] ?? child.label)
                  : child.label;
                return (
                  <DropdownMenuItem key={child.href} asChild>
                    <Link
                      href={child.href}
                      className={cn(
                        "flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] cursor-pointer",
                        childActive
                          ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 font-medium"
                          : "text-zinc-600 dark:text-zinc-400 font-normal",
                      )}
                    >
                      <span className="truncate">{childLabel}</span>
                      {childActive && (
                        <span className="size-1.5 rounded-full bg-indigo-500 dark:bg-indigo-400 shrink-0" />
                      )}
                    </Link>
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        </li>
      );
    }

    return (
      <li className="flex flex-col">
        <BareButton
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          className={cn(
            "flex items-center rounded-lg transition-[color,background-color,transform] duration-200 w-full text-left group motion-safe:active:scale-[0.985]",
            aurora ? AURORA_ROW : "gap-2.5 px-2.5 h-8 font-medium",
            AURORA_FOCUS,
            aurora
              ? isChildActive
                ? "text-white hover:bg-white/[0.05]"
                : "text-[#d9d5e4] hover:bg-white/[0.05] hover:text-white"
              : isChildActive
                ? "text-white hover:bg-white/[0.07]"
                : "text-[#cdc7dc] hover:bg-white/[0.07] hover:text-white",
          )}
        >
          {Icon && (
            <Icon
              className={cn(
                "size-4 shrink-0 stroke-[1.6] transition-[color,transform] duration-200 group-hover:scale-110 motion-reduce:transform-none",
                isChildActive ? NAV_ICON_ACTIVE : cn(NAV_ICON, "group-hover:text-white"),
              )}
            />
          )}
          <span className={cn("truncate flex-1", !aurora && "text-[13px]")}>
            {item.label}
          </span>
          <ChevronRight
            className={cn(
              "shrink-0 text-[#8f88a4] transition-[transform,color] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none",
              aurora ? "size-[13px]" : "size-3.5",
              isOpen ? "rotate-90 text-[#d9d5e4]" : "rotate-0",
            )}
          />
        </BareButton>

        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.div
              key="subnav-accordion"
              initial={{ height: 0, opacity: 0 }}
              animate={{
                height: "auto",
                opacity: 1,
                transition: prefersReducedMotion
                  ? { duration: 0 }
                  : {
                      height: { duration: 0.28, ease: EASE_OUT },
                      opacity: { duration: 0.18, ease: "easeOut" },
                    },
              }}
              exit={{
                height: 0,
                opacity: 0,
                transition: prefersReducedMotion
                  ? { duration: 0 }
                  : {
                      height: { duration: 0.2, ease: EASE_IN },
                      opacity: { duration: 0.12, ease: "easeIn" },
                    },
              }}
              className="overflow-hidden"
            >
              <motion.ul
                initial={{ opacity: 0 }}
                animate={{
                  opacity: 1,
                  transition: prefersReducedMotion
                    ? { duration: 0 }
                    : { duration: 0.16, ease: "easeOut" },
                }}
                exit={{
                  opacity: 0,
                  transition: prefersReducedMotion
                    ? { duration: 0 }
                    : { duration: 0.1, ease: "easeIn" },
                }}
                className={cn(
                  "flex flex-col gap-0.5",
                  aurora
                    ? cn("mb-1 ml-[18px] mt-0.5 pl-[11px]", AURORA_TREE_GUIDE)
                    : "my-1 ml-4 border-l border-white/[0.10] pl-3",
                )}
              >
                {item.children.map((child, index) => {
                  if (!child.href) return null;
                  const childActive = isActive(child.href);
                  const childLabel = aurora
                    ? (DESKTOP_CHILD_LABELS[child.href] ?? child.label)
                    : child.label;
                  const isPinned = Boolean(child.id && favoriteIds.includes(child.id));
                  return (
                    <motion.li
                      key={child.href}
                      initial={prefersReducedMotion ? false : { opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { duration: 0.22, delay: index * 0.025, ease: EASE_OUT }
                      }
                      className={cn(
                        "group/sub relative",
                        aurora && (childActive ? AURORA_TREE_NODE : AURORA_TREE_TICK),
                      )}
                    >
                      <MotionLink
                        href={child.href}
                        whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                        transition={PRESS_SPRING}
                        className={cn(
                          "relative flex items-center justify-between gap-1.5 rounded-lg transition-colors w-full text-[13px]",
                          aurora ? "pl-[10px] h-[32px]" : "pl-2 h-8",
                          showPin
                            ? isPinned
                              ? "pr-7"
                              : "pr-2 group-hover/sub:pr-7"
                            : "pr-2.5",
                          childActive
                            ? activeClass
                            : "text-[#b9b3c9] font-normal hover:bg-white/[0.07] hover:text-white",
                        )}
                      >
                        {childActive && <ActivePill layoutId={PILL_NAV} />}
                        <span className="relative z-10 truncate">{childLabel}</span>
                      </MotionLink>
                      {showPin && child.id && (
                        <BareButton
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            onToggleFavorite(child.id!);
                          }}
                          title={isPinned ? "Remover dos fixados" : "Fixar na barra lateral"}
                          aria-label={isPinned ? `Remover ${child.label} dos fixados` : `Fixar ${child.label}`}
                          className={cn(
                            "absolute right-1 top-1/2 z-10 -translate-y-1/2 size-5 flex items-center justify-center rounded transition-opacity cursor-pointer",
                            isPinned
                              ? "opacity-75 hover:opacity-100 text-[#e0cdff]"
                              : "opacity-0 group-hover/sub:opacity-100 focus-visible:opacity-100 text-[#8f88a4] hover:text-white",
                          )}
                        >
                          <Pin className={cn("size-3", isPinned && "fill-current")} />
                        </BareButton>
                      )}
                    </motion.li>
                  );
                })}
              </motion.ul>
            </motion.div>
          )}
        </AnimatePresence>
      </li>
    );
  }

  if (!item.href) return null;

  // Collapsed single-destination link
  if (isCollapsed) {
    return (
      <li>
        <Tooltip delayDuration={120}>
          <TooltipTrigger asChild>
            <MotionLink
              href={item.href}
              whileHover={prefersReducedMotion ? undefined : { scale: 1.06 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.9 }}
              transition={PRESS_SPRING}
              className={cn(
                "relative flex items-center justify-center rounded-lg h-9 w-9 mx-auto transition-colors",
                AURORA_FOCUS,
                isSelfActive ? activeClass : "text-[#bbb5cb] hover:bg-white/[0.07] hover:text-white",
              )}
            >
              {isSelfActive && <ActivePill layoutId={PILL_NAV} />}
              {Icon && <Icon className="relative z-10 size-4 shrink-0 stroke-[1.6]" />}
            </MotionLink>
          </TooltipTrigger>
          <TooltipContent
            side="right"
            sideOffset={8}
            className="font-medium text-xs"
          >
            {desktopLabel}
          </TooltipContent>
        </Tooltip>
      </li>
    );
  }

  // Expanded single-destination link
  const isPinned = Boolean(item.id && favoriteIds.includes(item.id));
  return (
    <li className="group/leaf relative">
      <MotionLink
        href={item.href}
        whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
        transition={PRESS_SPRING}
        className={cn(
          "relative flex items-center rounded-lg transition-colors w-full",
          aurora ? AURORA_ROW : "gap-2.5 pl-2.5 h-8",
          AURORA_FOCUS,
          showPin
            ? isPinned
              ? "pr-7"
              : cn(aurora ? "pr-3" : "pr-2.5", "group-hover/leaf:pr-7")
            : aurora
              ? "pr-3"
              : "pr-2.5",
          isSelfActive ? activeClass : idleClass,
        )}
      >
        {isSelfActive && <ActivePill layoutId={PILL_NAV} />}
        {Icon && (
          <Icon
            className={cn(
              "relative z-10 size-4 shrink-0 stroke-[1.6] transition-[color,transform] duration-200 group-hover/leaf:scale-110 motion-reduce:transform-none",
              isSelfActive ? NAV_ICON_ACTIVE : cn(NAV_ICON, "group-hover/leaf:text-white"),
            )}
          />
        )}
        <span className={cn("relative z-10 truncate", !aurora && "text-[13px]")}>
          {desktopLabel}
        </span>
      </MotionLink>
      {showPin && item.id && (
        <BareButton
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onToggleFavorite(item.id!);
          }}
          title={isPinned ? "Remover dos fixados" : "Fixar na barra lateral"}
          aria-label={isPinned ? `Remover ${item.label} dos fixados` : `Fixar ${item.label}`}
          className={cn(
            "absolute right-1.5 top-1/2 z-10 -translate-y-1/2 size-5 flex items-center justify-center rounded transition-opacity cursor-pointer",
            isPinned
              ? "opacity-75 hover:opacity-100 text-[#e0cdff]"
              : "opacity-0 group-hover/leaf:opacity-100 focus-visible:opacity-100 text-[#8f88a4] hover:text-white",
          )}
        >
          <Pin className={cn("size-3", isPinned && "fill-current")} />
        </BareButton>
      )}
    </li>
  );
}

// ---------------------------------------------------------------------------
// Desktop-only navigation pieces
// ---------------------------------------------------------------------------

function AuroraNavLink({
  href,
  label,
  icon: Icon,
  active,
  badge,
  isCollapsed,
}: {
  href: string;
  label: string;
  icon: typeof House;
  active: boolean;
  badge?: number;
  isCollapsed: boolean;
}) {
  const prefersReducedMotion = useReducedMotion();

  if (isCollapsed) {
    return (
      <li>
        <Tooltip delayDuration={120}>
          <TooltipTrigger asChild>
            <MotionLink
              href={href}
              aria-label={label}
              aria-current={active ? "page" : undefined}
              whileHover={prefersReducedMotion ? undefined : { scale: 1.06 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.9 }}
              transition={PRESS_SPRING}
              className={cn(
                "relative flex items-center justify-center rounded-lg h-9 w-9 mx-auto transition-colors",
                AURORA_FOCUS,
                active
                  ? NAV_ACTIVE_AURORA
                  : "text-[#bbb5cb] hover:bg-white/[0.07] hover:text-white",
              )}
            >
              {active && <ActivePill layoutId={PILL_NAV} />}
              <Icon className="relative z-10 size-4 shrink-0 stroke-[1.6]" />
            </MotionLink>
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={8} className="font-medium text-xs">
            {label}
          </TooltipContent>
        </Tooltip>
      </li>
    );
  }

  return (
    <li>
      <MotionLink
        href={href}
        aria-current={active ? "page" : undefined}
        whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
        transition={PRESS_SPRING}
        className={cn(
          "relative flex items-center rounded-[8px] transition-colors w-full",
          AURORA_ROW,
          AURORA_FOCUS,
          active ? NAV_ACTIVE_AURORA : AURORA_ROW_IDLE,
        )}
      >
        {active && <ActivePill layoutId={PILL_NAV} />}
        <Icon
          className={cn(
            "relative z-10 size-4 shrink-0 stroke-[1.6] transition-[color,transform] duration-200",
            active ? NAV_ICON_ACTIVE : "text-[#bbb5cb]",
          )}
        />
        <span className="relative z-10 truncate flex-1">{label}</span>
        {typeof badge === "number" && badge > 0 && (
          <span className={cn(AURORA_BADGE, "relative z-10")} aria-label={`${badge} pendentes`}>
            {badge}
          </span>
        )}
      </MotionLink>
    </li>
  );
}

function DmAvatar({ person }: { person?: AuroraPerson }) {
  const initials =
    person?.initials ||
    (person?.name ?? "?")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("");

  return (
    <span
      className="relative z-10 inline-flex size-[22px] shrink-0 items-center justify-center rounded-full text-[9px] font-semibold text-white"
      style={{ backgroundColor: person?.color || "#4e4169" }}
      aria-hidden="true"
    >
      {initials}
      {person?.online && (
        <span className="absolute -bottom-px -right-px size-[8px] rounded-full bg-[#5fd5a5] ring-2 ring-[#211e30] dark:ring-[#191623]" />
      )}
    </span>
  );
}

function resolveDmPerson(
  channel: AuroraChannel,
  people: Map<string, AuroraPerson>,
  viewerId: string,
) {
  for (const memberId of channel.memberIds) {
    if (memberId === viewerId) continue;
    const person = people.get(memberId);
    if (person) return person;
  }
  return Array.from(people.values()).find((person) => person.name === channel.name);
}

/**
 * Channels and direct messages read the real Aurora workspace. It is mounted
 * only by the desktop rail (and only when the user can access tasks and has an
 * active company), so the web shell and provider-less tests never open a
 * workspace or attach listeners.
 */
function AuroraSidebarChannels({
  collapsed,
  onInboxUnreadChange,
}: {
  collapsed: boolean;
  onInboxUnreadChange: (count: number) => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const prefersReducedMotion = useReducedMotion();
  const [channelsOpen, setChannelsOpen] = useState(true);
  const [dmsOpen, setDmsOpen] = useState(true);
  const { channels, messages, people, viewer, isLoading, actions, companySlug } = useAuroraWorkspace();
  const router = useRouter();
  const [creatingFor, setCreatingFor] = useState<string | null>(null);
  const [roomName, setRoomName] = useState("");
  const roomSlug = roomName.trim().toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const existingRoom = channels.find(channel => channel.slug === roomSlug);
  const peopleById = useAuroraPeopleMap(people);

  const inbox = useMemo(
    () => buildAuroraInbox({ channels, messages, viewerId: viewer.id }),
    [channels, messages, viewer.id],
  );

  useEffect(() => {
    onInboxUnreadChange(inbox.total);
  }, [inbox.total, onInboxUnreadChange]);

  if (collapsed) return null;

  const rooms = channels.filter((channel) => channel.kind !== "dm");
  const directMessages = channels.filter((channel) => channel.kind === "dm");
  const activeRoom =
    pathname === "/tarefas" && searchParams.get("tab") === "colaboracao"
      ? searchParams.get("canal")
      : null;

  const roomHref = (channel: AuroraChannel) =>
    `${COLLABORATION_HREF}&canal=${encodeURIComponent(channel.slug || channel.id)}`;

  return (
    <>
      <section className="mt-[var(--nav-gap,19px)]" aria-label="Canais">
        <div className={AURORA_GROUP_HEADER}>
          <div className="flex h-full items-center">
            <Link href={COLLABORATION_HREF} className={cn(AURORA_GROUP_TITLE, "group")}>
              Canais
              <ArrowUpRight
                className="size-[13px] transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 motion-reduce:transform-none"
                aria-hidden="true"
              />
            </Link>
            <BareButton
              type="button"
              onClick={() => setChannelsOpen((value) => !value)}
              aria-expanded={channelsOpen}
              aria-label={channelsOpen ? "Recolher canais" : "Expandir canais"}
              className={cn(
                "ml-0.5 flex size-5 items-center justify-center rounded text-[#aaa4ba] transition-[color,background-color,transform] duration-200 hover:text-white motion-safe:active:scale-90 cursor-pointer",
                AURORA_FOCUS,
              )}
            >
              <ChevronDown
                className={cn(
                  "size-[13px] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none",
                  !channelsOpen && "-rotate-90",
                )}
              />
            </BareButton>
          </div>
          <Dialog open={!!companySlug && creatingFor === companySlug} onOpenChange={open => {
            setRoomName("");
            setCreatingFor(open ? companySlug : null);
          }}>
            <DialogTrigger asChild>
              <button type="button" title="Criar canal" aria-label="Criar canal" disabled={isLoading || !companySlug}
                className="flex size-6 items-center justify-center rounded text-[#aaa4ba] transition-colors hover:bg-white/[0.08] hover:text-white">
                <Plus className="size-[15px]" />
              </button>
            </DialogTrigger>
            <DialogContent className="rounded-[20px] p-[22px] sm:max-w-[500px]" overlayClassName="bg-[#160f2b]/[0.34] backdrop-blur-[3px]">
              <DialogTitle>Novo canal</DialogTitle>
              <DialogDescription>Organize as conversas da equipe por assunto ou projeto.</DialogDescription>
              <form className="grid gap-4 text-sm" onSubmit={event => {
                event.preventDefault();
                if (!roomSlug || roomSlug.length > 48 || creatingFor !== companySlug) return;
                const values = new FormData(event.currentTarget);
                const room = existingRoom ?? actions.createChannel({
                  name: roomName.trim(), sector: String(values.get("sector") || "Geral"),
                  description: String(values.get("description") || ""),
                });
                if (!room) return;
                setCreatingFor(null);
                setChannelsOpen(true);
                router.push(roomHref(room));
              }}>
                <label className="grid gap-1.5">Nome do canal
                  <input required maxLength={80} className="rounded-lg border bg-transparent px-3 py-2 focus:outline-[#7753d9]"
                    value={roomName} placeholder="Ex. Planejamento" onChange={event => setRoomName(event.target.value)} />
                  <span className="text-xs text-muted-foreground" aria-live="polite">
                    {roomSlug.length > 48 ? "Encurte o nome para até 48 caracteres no endereço." :
                      existingRoom ? `#${roomSlug} já existe.` : roomSlug ? `#${roomSlug}` : "Use letras ou números."}
                  </span>
                </label>
                {!existingRoom && <>
                  <label className="grid gap-1.5">Área
                    <input name="sector" maxLength={40} placeholder="Geral" className="rounded-lg border bg-transparent px-3 py-2" />
                  </label>
                  <label className="grid gap-1.5">Descrição · opcional
                    <textarea name="description" maxLength={500} rows={2} className="rounded-lg border bg-transparent px-3 py-2" />
                  </label>
                </>}
                <div className="flex justify-between">
                  <button type="button" onClick={() => setCreatingFor(null)}>Cancelar</button>
                  <button type="submit" disabled={!roomSlug || roomSlug.length > 48} className="rounded-lg bg-[#704acb] px-4 py-2 text-white disabled:opacity-50">
                    {existingRoom ? "Abrir canal" : "Criar canal →"}
                  </button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>
        <AnimatePresence initial={false}>
          {channelsOpen && (
            <motion.ul
              key="channels-list"
              initial={{ height: 0, opacity: 0 }}
              animate={{
                height: "auto",
                opacity: 1,
                transition: prefersReducedMotion
                  ? { duration: 0 }
                  : {
                      height: { duration: 0.26, ease: EASE_OUT },
                      opacity: { duration: 0.16, ease: "easeOut" },
                    },
              }}
              exit={{
                height: 0,
                opacity: 0,
                transition: prefersReducedMotion
                  ? { duration: 0 }
                  : {
                      height: { duration: 0.18, ease: EASE_IN },
                      opacity: { duration: 0.1, ease: "easeIn" },
                    },
              }}
              className="flex flex-col overflow-hidden"
            >
              {rooms.length === 0 ? (
                <li className="px-3 py-1 text-[12px] text-[#8f88a4]">
                  {isLoading ? "Carregando canais…" : "Nenhum canal ainda"}
                </li>
              ) : (
                rooms.map((channel) => {
                  const key = channel.slug || channel.id;
                  const joined = activeRoom === key;
                  return (
                    <li key={channel.id}>
                      <MotionLink
                        href={roomHref(channel)}
                        aria-current={joined ? "true" : undefined}
                        whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                        transition={PRESS_SPRING}
                        className={cn(
                          "flex items-center rounded-[8px] transition-colors w-full",
                          AURORA_ROW,
                          AURORA_FOCUS,
                          joined ? AURORA_ROW_JOINED : AURORA_ROW_IDLE,
                        )}
                      >
                        {joined && <ActivePill layoutId={PILL_CHANNELS} tone="joined" />}
                        <Hash
                          className={cn(
                            "relative z-10 size-4 shrink-0 stroke-[1.55]",
                            joined ? "text-[#c1a7ff]" : "text-[#9b95ad]",
                          )}
                        />
                        <span className="relative z-10 truncate flex-1">{key}</span>
                        {channel.unreadCount > 0 && (
                          <span className={cn(AURORA_BADGE, "relative z-10")}>
                            {channel.unreadCount}
                          </span>
                        )}
                      </MotionLink>
                    </li>
                  );
                })
              )}
            </motion.ul>
          )}
        </AnimatePresence>
      </section>

      <section className="mt-[var(--nav-gap,19px)]" aria-label="Mensagens diretas">
        <div className={AURORA_GROUP_HEADER}>
          <BareButton
            type="button"
            onClick={() => setDmsOpen((value) => !value)}
            aria-expanded={dmsOpen}
            className={cn(AURORA_GROUP_TITLE, "cursor-pointer", AURORA_FOCUS)}
          >
            Mensagens diretas
            <ChevronDown
              className={cn(
                "size-[13px] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none",
                !dmsOpen && "-rotate-90",
              )}
            />
          </BareButton>
          <Link
            href={COLLABORATION_HREF}
            title="Explorar pessoas"
            aria-label="Explorar pessoas"
            className="group flex size-6 items-center justify-center rounded text-[#aaa4ba] transition-[color,background-color,transform] duration-200 hover:bg-white/[0.08] hover:text-white motion-safe:active:scale-90"
          >
            <Plus className="size-[15px] transition-transform duration-200 group-hover:rotate-90 motion-reduce:transform-none" />
          </Link>
        </div>
        <AnimatePresence initial={false}>
          {dmsOpen && (
            <motion.ul
              key="dms-list"
              initial={{ height: 0, opacity: 0 }}
              animate={{
                height: "auto",
                opacity: 1,
                transition: prefersReducedMotion
                  ? { duration: 0 }
                  : {
                      height: { duration: 0.26, ease: EASE_OUT },
                      opacity: { duration: 0.16, ease: "easeOut" },
                    },
              }}
              exit={{
                height: 0,
                opacity: 0,
                transition: prefersReducedMotion
                  ? { duration: 0 }
                  : {
                      height: { duration: 0.18, ease: EASE_IN },
                      opacity: { duration: 0.1, ease: "easeIn" },
                    },
              }}
              className="flex flex-col overflow-hidden"
            >
              {directMessages.length === 0 ? (
                <li className="px-3 py-1 text-[12px] text-[#8f88a4]">
                  {isLoading ? "Carregando conversas…" : "Nenhuma conversa direta"}
                </li>
              ) : (
                directMessages.map((channel) => {
                  const key = channel.slug || channel.id;
                  const joined = activeRoom === key;
                  const person = resolveDmPerson(channel, peopleById, viewer.id);
                  return (
                    <li key={channel.id}>
                      <MotionLink
                        href={roomHref(channel)}
                        aria-current={joined ? "true" : undefined}
                        whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                        transition={PRESS_SPRING}
                        className={cn(
                          "flex items-center rounded-[8px] transition-colors w-full",
                          AURORA_ROW,
                          AURORA_FOCUS,
                          joined ? AURORA_ROW_JOINED : AURORA_ROW_IDLE,
                        )}
                      >
                        {joined && <ActivePill layoutId={PILL_DMS} tone="joined" />}
                        <DmAvatar person={person} />
                        <span className="relative z-10 truncate flex-1">
                          {channel.name || key}
                        </span>
                      </MotionLink>
                    </li>
                  );
                })
              )}
            </motion.ul>
          )}
        </AnimatePresence>
      </section>
    </>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export function Sidebar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isCollapsed, toggleSidebar } = useSidebar();
  const { open: openCommandPalette } = useCommandPalette();
  const { hasPermission } = useRBAC();
  const { currentUser, updateProfile, activeCompanySlug } = useUserContext();
  const prefersReducedMotion = useReducedMotion();

  const effectiveCollapsed = isCollapsed;
  const desktop = isDesktopRuntime();
  const canAccessHome = hasPermission(PERMISSIONS.PAGE_HOME);
  const canAccessTasks = hasPermission(PERMISSIONS.PAGE_TASKS);
  const workspaceSidebarEnabled =
    desktop && canAccessTasks && Boolean(activeCompanySlug);

  const [mounted, setMounted] = useState(false);
  const [areasOpen, setAreasOpen] = useState(true);
  const [inboxUnread, setInboxUnread] = useState(0);

  useEffect(() => {
    setMounted(true);
  }, []);

  // ---- RBAC filtering (recursive for children) ----
  const filterRbacItem = useCallback(
    (item: NavigationItem): NavigationItem | null => {
      const filter = (current: NavigationItem): NavigationItem | null => {
        if (current.children && current.children.length > 0) {
          const validChildren = current.children
            .map(filter)
            .filter(Boolean) as NavigationItem[];
          if (validChildren.length === 0) return null;
          return { ...current, children: validChildren };
        }
        if (
          current.permission &&
          !hasPermission(current.permission as PermissionResource)
        ) {
          return null;
        }
        return current;
      };

      return filter(item);
    },
    [hasPermission],
  );

  // Desktop-only destinations stay invisible on the web shell; the native
  // workspace mounts this same rail and opts into the extended tree.
  const navGroups = useMemo(() => {
    const groups = IS_BETA
      ? filterBetaNavigation(NAVIGATION_GROUPS)
      : NAVIGATION_GROUPS;
    return desktop ? groups : filterWebNavigation(groups);
  }, [desktop]);

  const permittedGroups = useMemo(() => {
    return navGroups
      .map((group) => {
        const allowedItems = group.items
          .map(filterRbacItem)
          .filter(Boolean) as NavigationItem[];
        if (allowedItems.length === 0) return null;
        return { ...group, items: allowedItems };
      })
      .filter(Boolean) as NavigationGroup[];
  }, [navGroups, filterRbacItem]);

  const favoriteIds = useMemo(
    () => currentUser?.favoritePages ?? [],
    [currentUser?.favoritePages],
  );

  const pinnedItems = useMemo(() => {
    if (!favoriteIds.length) return [];
    const leaves = flattenNavigationItems(permittedGroups, { includeDesktopOnly: desktop });
    return favoriteIds
      .map((id) => leaves.find((item) => item.id === id))
      .filter((item): item is NavigationItem => Boolean(item && item.href));
  }, [permittedGroups, favoriteIds, desktop]);

  // Desktop navigation: the personal block leads, then every remaining module
  // ("Áreas"). Início and Trabalho are promoted to the flat block above so they
  // never repeat inside the collapsible section, matching the prototype.
  const desktopAreaItems = useMemo(() => {
    return permittedGroups
      .flatMap((group) => group.items)
      .filter((item) => item.label !== "Início" && item.label !== "Trabalho")
      .map((item) =>
        DESKTOP_AREA_LABELS[item.label]
          ? { ...item, label: DESKTOP_AREA_LABELS[item.label] }
          : item,
      );
  }, [permittedGroups]);

  const handleToggleFavorite = useCallback(
    (id: string) => {
      if (!currentUser || !updateProfile) return;
      const nextFavs = favoriteIds.includes(id)
        ? favoriteIds.filter((favId) => favId !== id)
        : [...favoriteIds, id];
      void updateProfile(currentUser.id, { favoritePages: nextFavs });
    },
    [currentUser, updateProfile, favoriteIds],
  );

  // ---- Active route detection ----
  const isActive = useCallback(
    (href: string) => isNavigationHrefActive(href, pathname, searchParams),
    [pathname, searchParams],
  );

  if (!mounted) return null;

  return (
    <motion.aside
      initial={false}
      animate={{
        width: effectiveCollapsed ? SIDEBAR_WIDTH.collapsed : SIDEBAR_WIDTH.expanded,
      }}
      transition={
        prefersReducedMotion
          ? { duration: 0 }
          : { duration: 0.32, ease: EASE_OUT }
      }
      className={cn(
        "fixed left-0 top-0 bottom-0 z-30 hidden md:flex flex-col overflow-x-clip rounded-none shadow-none select-none will-change-[width]",
        desktop ? SIDEBAR_SURFACE_DESKTOP : SIDEBAR_SURFACE,
        "shadow-[1px_0_0_rgba(255,255,255,0.06)]",
      )}
    >
      {/* Zone 1: Pareto brand + Collapse Toggle */}
      <div
        data-pareto-sidebar-brand
        className={cn(
          "flex items-center h-14 min-h-14 shrink-0 mb-2 border-b border-white/[0.06]",
          effectiveCollapsed ? "px-2 justify-center" : "px-3 justify-between gap-2",
        )}
      >
        <div
          className={cn(
            !effectiveCollapsed && "min-w-0 flex-1 flex items-center",
            // The rail is dark in both themes. Using the dark brand asset keeps
            // the Aurora symbol colored instead of flipping it to pure white.
            "[&_a]:text-white [&_a:hover]:bg-white/[0.08]",
          )}
        >
          <ParetoBrand
            collapsed={effectiveCollapsed}
            surface="dark"
            variant={desktop ? (effectiveCollapsed ? "icon" : "short") : undefined}
          />
        </div>

        {!effectiveCollapsed && (
          <BareButton
            type="button"
            onClick={toggleSidebar}
            title="Recolher menu lateral"
            aria-label="Recolher menu lateral"
            className={cn(
              "group flex size-7 items-center justify-center rounded-md text-[#b9b3c9] hover:text-white hover:bg-white/[0.08] transition-[color,background-color,transform] duration-200 motion-safe:hover:scale-105 motion-safe:active:scale-90 cursor-pointer shrink-0",
              AURORA_FOCUS,
            )}
          >
            <PanelLeft className="size-4 stroke-[1.6] transition-transform duration-200 group-hover:-translate-x-0.5 motion-reduce:transform-none" />
          </BareButton>
        )}
      </div>

      {/* Web keeps its company switcher and ⌘K card. The desktop shell moved the
          search to the unified titlebar and the company switcher to the account
          footer, so rendering them here would duplicate both. */}
      {!desktop && (
        <>
          <div
            className={cn(
              "shrink-0 pb-2",
              effectiveCollapsed ? "px-2 flex justify-center" : "px-3",
            )}
          >
            <WorkspaceSwitcher
              variant={effectiveCollapsed ? "sidebar-collapsed" : "sidebar-expanded"}
            />
          </div>

          <div
            className={cn(
              "pt-0.5 pb-3 shrink-0",
              effectiveCollapsed ? "px-2 flex justify-center" : "px-3",
            )}
          >
            {effectiveCollapsed ? (
              <Tooltip delayDuration={120}>
                <TooltipTrigger asChild>
                  <BareButton
                    type="button"
                    aria-label="Abrir busca"
                    onClick={openCommandPalette}
                    className={cn(
                      "size-8 flex items-center justify-center rounded-lg border border-white/[0.10] bg-white/[0.06] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] hover:bg-white/[0.10] text-[#c3bcd2] hover:text-white transition-[color,background-color,transform] duration-200 motion-safe:hover:scale-105 motion-safe:active:scale-95 cursor-pointer",
                      AURORA_FOCUS,
                    )}
                  >
                    <Search className="size-4 shrink-0 stroke-[1.6]" />
                  </BareButton>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={8} className="font-medium text-xs">
                  Buscar
                  <kbd className="ml-1.5 inline-flex h-4 items-center rounded bg-white/[0.14] px-1 font-mono text-[10px] font-medium">
                    ⌘K
                  </kbd>
                </TooltipContent>
              </Tooltip>
            ) : (
              <BareButton
                type="button"
                aria-label="Abrir busca"
                onClick={openCommandPalette}
                className={cn(
                  "w-full h-8 px-2.5 gap-2 flex items-center rounded-lg border border-white/[0.10] bg-white/[0.06] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] hover:bg-white/[0.10] hover:border-white/[0.16] text-[#c3bcd2] transition-[color,background-color,border-color,transform] duration-200 motion-safe:active:scale-[0.985] cursor-pointer text-left group",
                  AURORA_FOCUS,
                )}
              >
                <Search className="size-4 shrink-0 text-[#aaa4ba] group-hover:text-white transition-[color,transform] duration-200 group-hover:scale-110 stroke-[1.6] motion-reduce:transform-none" />
                <span className="flex-1 text-[13px] font-medium text-[#d9d5e4] group-hover:text-white transition-colors truncate">
                  Buscar
                </span>
                <kbd className="pointer-events-none inline-flex h-5 select-none items-center rounded border border-white/[0.14] bg-white/[0.08] px-1.5 font-mono text-[10px] font-medium text-[#c8c1d8]">
                  ⌘K
                </kbd>
              </BareButton>
            )}
          </div>
        </>
      )}

      {/* Zone 3: Navigation Body + Pinned (Fixados) */}
      <nav
        aria-label="Navegação principal"
        className={cn(
          "flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar",
          desktop
            ? effectiveCollapsed
              ? "px-[10px] pt-[9px] pb-[12px]"
              : "px-[13px] pt-[9px] pb-[12px]"
            : "px-3 pb-4",
        )}
      >
        <LayoutGroup id="sidebar-nav">
        {desktop ? (
          <>
            {/* Personal block — flat, no group title. */}
            <ul className="flex flex-col">
              {canAccessHome && (
                <AuroraNavLink
                  href="/home"
                  label="Início"
                  icon={House}
                  active={isActive("/home")}
                  isCollapsed={effectiveCollapsed}
                />
              )}
              {canAccessTasks && (
                <>
                  <AuroraNavLink
                    href="/tarefas/meu-dia"
                    label="Meu dia"
                    icon={SquareCheckBig}
                    active={isActive("/tarefas/meu-dia")}
                    isCollapsed={effectiveCollapsed}
                  />
                  <AuroraNavLink
                    href="/tarefas"
                    label="Kanban"
                    icon={Columns3}
                    active={isActive("/tarefas")}
                    isCollapsed={effectiveCollapsed}
                  />
                  <AuroraNavLink
                    href="/tarefas/calendario"
                    label="Calendário"
                    icon={CalendarDays}
                    active={isActive("/tarefas/calendario")}
                    isCollapsed={effectiveCollapsed}
                  />
                  <AuroraNavLink
                    href="/tarefas?tab=entrada"
                    label="Caixa de entrada"
                    icon={Inbox}
                    active={isActive("/tarefas?tab=entrada")}
                    badge={workspaceSidebarEnabled ? inboxUnread : undefined}
                    isCollapsed={effectiveCollapsed}
                  />
                </>
              )}
            </ul>

            {/* Áreas — every remaining permitted module. */}
            {desktopAreaItems.length > 0 && (
              <section className="mt-[var(--nav-gap,19px)]" aria-label="Áreas">
                {!effectiveCollapsed && (
                  <div className={AURORA_GROUP_HEADER}>
                    <BareButton
                      type="button"
                      onClick={() => setAreasOpen((value) => !value)}
                      aria-expanded={areasOpen}
                      className={cn(
                        AURORA_GROUP_TITLE,
                        "cursor-pointer motion-safe:active:scale-95 transition-[color,transform] duration-200",
                        AURORA_FOCUS,
                      )}
                    >
                      Áreas
                      <ChevronDown
                        className={cn(
                          "size-[13px] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none",
                          !areasOpen && "-rotate-90",
                        )}
                      />
                    </BareButton>
                  </div>
                )}
                <AnimatePresence initial={false}>
                  {(effectiveCollapsed || areasOpen) && (
                    <motion.ul
                      key="areas-list"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{
                        height: "auto",
                        opacity: 1,
                        transition: prefersReducedMotion
                          ? { duration: 0 }
                          : {
                              height: { duration: 0.28, ease: EASE_OUT },
                              opacity: { duration: 0.18, ease: "easeOut" },
                            },
                      }}
                      exit={{
                        height: 0,
                        opacity: 0,
                        transition: prefersReducedMotion
                          ? { duration: 0 }
                          : {
                              height: { duration: 0.2, ease: EASE_IN },
                              opacity: { duration: 0.12, ease: "easeIn" },
                            },
                      }}
                      className="flex flex-col overflow-hidden"
                    >
                      {desktopAreaItems.map((item) => (
                        <NavItem
                          key={item.id ?? item.label}
                          item={item}
                          isActive={isActive}
                          isCollapsed={effectiveCollapsed}
                          favoriteIds={favoriteIds}
                          onToggleFavorite={handleToggleFavorite}
                          variant="aurora"
                          showPin={false}
                        />
                      ))}
                    </motion.ul>
                  )}
                </AnimatePresence>
              </section>
            )}

            {/* Real channels and DMs from the isolated company workspace. */}
            {workspaceSidebarEnabled && (
              <AuroraSidebarChannels
                collapsed={effectiveCollapsed}
                onInboxUnreadChange={setInboxUnread}
              />
            )}
          </>
        ) : (
          <>
            <div className="space-y-3">
              {permittedGroups.map((group, index) => (
                <div key={index} className="flex flex-col">
                  {!effectiveCollapsed && group.category && (
                    <span className={cn("px-2.5 mb-1.5", GROUP_LABEL)}>
                      {group.category}
                    </span>
                  )}
                  <ul className="flex flex-col gap-0.5">
                    {group.items.map((item) => (
                      <NavItem
                        key={item.id ?? item.label}
                        item={item}
                        isActive={isActive}
                        isCollapsed={effectiveCollapsed}
                        favoriteIds={favoriteIds}
                        onToggleFavorite={handleToggleFavorite}
                      />
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            {/* Fixados (synced with favoritePages) */}
            {pinnedItems.length > 0 && (
              <div className="mt-5">
                {!effectiveCollapsed ? (
                  <div className="flex items-center justify-between gap-2 px-2.5 mb-1.5">
                    <span className={GROUP_LABEL}>Fixados</span>
                    <span
                      className="inline-flex h-[17px] min-w-[19px] items-center justify-center rounded-md bg-[#fec6a6] px-1.5 text-[11px] font-semibold leading-none text-[#472c3c]"
                      aria-label={`${pinnedItems.length} páginas fixadas`}
                    >
                      {pinnedItems.length}
                    </span>
                  </div>
                ) : (
                  <div className="mx-2 my-2 h-px bg-white/[0.10]" />
                )}
                <ul className="flex flex-col gap-0.5">
                  {pinnedItems.map((pinned) => {
                    if (!pinned.href) return null;
                    const PinnedIcon = pinned.icon;
                    const active = isActive(pinned.href);

                    if (effectiveCollapsed) {
                      return (
                        <li key={`pin-${pinned.id}`}>
                          <Tooltip delayDuration={120}>
                            <TooltipTrigger asChild>
                              <MotionLink
                                href={pinned.href}
                                whileHover={prefersReducedMotion ? undefined : { scale: 1.06 }}
                                whileTap={prefersReducedMotion ? undefined : { scale: 0.9 }}
                                transition={PRESS_SPRING}
                                className={cn(
                                  "relative flex items-center justify-center rounded-lg h-9 w-9 mx-auto transition-colors",
                                  AURORA_FOCUS,
                                  active ? NAV_ACTIVE : "text-[#bbb5cb] hover:bg-white/[0.07] hover:text-white",
                                )}
                              >
                                {active && <ActivePill layoutId={PILL_PINS} />}
                                {PinnedIcon && (
                                  <PinnedIcon className="relative z-10 size-4 shrink-0 stroke-[1.6]" />
                                )}
                                {active && (
                                  <span
                                    className="absolute top-1.5 right-1.5 z-10 size-1.5 rounded-full bg-[#fec6a6]"
                                    aria-hidden="true"
                                  />
                                )}
                              </MotionLink>
                            </TooltipTrigger>
                            <TooltipContent side="right" sideOffset={8} className="text-xs font-medium">
                              {pinned.label}
                            </TooltipContent>
                          </Tooltip>
                        </li>
                      );
                    }

                    return (
                      <li key={`pin-${pinned.id}`} className="group/pin relative">
                        <MotionLink
                          href={pinned.href}
                          whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                          transition={PRESS_SPRING}
                          className={cn(
                            "relative flex items-center gap-2 rounded-lg transition-colors pl-2.5 pr-6 h-8 text-[13px]",
                            AURORA_FOCUS,
                            active ? NAV_ACTIVE : "text-[#b9b3c9] font-normal hover:bg-white/[0.07] hover:text-white",
                          )}
                        >
                          {active && <ActivePill layoutId={PILL_PINS} />}
                          <span className="relative z-10 truncate flex-1">{pinned.label}</span>
                          {active && (
                            <span
                              className="relative z-10 size-1.5 rounded-full bg-[#fec6a6] shrink-0 group-hover/pin:hidden"
                              aria-hidden="true"
                            />
                          )}
                        </MotionLink>
                        {pinned.id && (
                          <BareButton
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              handleToggleFavorite(pinned.id!);
                            }}
                            title="Desafixar"
                            aria-label={`Remover ${pinned.label} dos fixados`}
                            className="absolute right-1.5 top-1/2 z-10 -translate-y-1/2 size-5 hidden group-hover/pin:flex items-center justify-center rounded text-[#8f88a4] hover:text-white cursor-pointer"
                          >
                            <PinOff className="size-3" />
                          </BareButton>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </>
        )}
        </LayoutGroup>
      </nav>

      {/* Zone 4: Sidebar Footer — User Account Trigger */}
      {desktop ? (
        <div
          className={cn(
            "border-t border-white/[0.07] shrink-0 mx-[13px]",
            effectiveCollapsed
              ? "p-2 flex justify-center"
              : "pt-[11px] pb-[12px] pl-[2px] pr-[4px]",
          )}
        >
          {effectiveCollapsed ? (
            <div className="flex flex-col items-center gap-1.5">
              <DesktopUpdateButton />
              <UserAccountMenu variant="sidebar-collapsed" />
            </div>
          ) : (
            <div className="flex items-center justify-between gap-1">
              <UserAccountMenu variant="aurora-footer" />
              <div className="flex items-center gap-1">
                <DesktopUpdateButton />
                <Link
                  href="/configuracoes"
                  title="Configurações"
                  aria-label="Configurações"
                  className={cn(
                    "group flex size-8 shrink-0 items-center justify-center rounded-md text-[#aaa4ba] transition-[color,background-color,transform] duration-200 hover:bg-white/[0.08] hover:text-white motion-safe:active:scale-90",
                    AURORA_FOCUS,
                  )}
                >
                  <Settings className="size-[17px] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:rotate-45 motion-reduce:transform-none" />
                </Link>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div
          className={cn(
            "border-t border-white/[0.08] shrink-0",
            effectiveCollapsed ? "p-2 flex justify-center" : "p-2.5",
          )}
        >
          <UserAccountMenu
            variant={effectiveCollapsed ? "sidebar-collapsed" : "sidebar-expanded"}
          />
        </div>
      )}
    </motion.aside>
  );
}
