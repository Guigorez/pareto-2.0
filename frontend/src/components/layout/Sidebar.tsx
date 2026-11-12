"use client";

import { BareButton } from "@/components/ui/button"
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState, useEffect, useMemo, useCallback } from "react";
import {
  ChevronRight,
  PanelLeft,
  Pin,
  PinOff,
  Search,
} from "lucide-react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

import { useUserContext } from "@/context/UserContext";
import { useSidebar } from "@/providers/SidebarProvider";
import { useCommandPalette } from "@/providers/CommandPaletteProvider";
import { useRBAC } from "@/hooks/useRBAC";
import { type PermissionResource } from "@/config/permissions";
import {
  NAVIGATION_GROUPS,
  filterBetaNavigation,
  flattenNavigationItems,
  isNavigationHrefActive,
  type NavigationGroup,
  type NavigationItem,
} from "@/config/navigation";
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

const IS_BETA = process.env.NEXT_PUBLIC_BETA_MODE === "true";

// ---------------------------------------------------------------------------
// NavItem Component
// ---------------------------------------------------------------------------
function NavItem({
  item,
  isActive,
  isCollapsed,
  favoriteIds,
  onToggleFavorite,
}: {
  item: NavigationItem;
  isActive: (href: string) => boolean;
  isCollapsed: boolean;
  favoriteIds: string[];
  onToggleFavorite: (id: string) => void;
}) {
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
  const Icon = item.icon;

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
                      "flex items-center justify-center rounded-lg h-9 w-9 mx-auto transition-colors cursor-pointer data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground",
                      isChildActive
                        ? "bg-sidebar-accent text-sidebar-accent-foreground"
                        : "text-zinc-500 dark:text-zinc-400 hover:bg-black/[0.05] dark:hover:bg-white/[0.06] hover:text-zinc-950 dark:hover:text-zinc-50",
                    )}
                  >
                    {Icon && <Icon className="size-4 shrink-0 stroke-[1.6]" />}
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
                      <span className="truncate">{child.label}</span>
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
            "flex items-center gap-2.5 rounded-lg transition-colors w-full text-left font-medium px-2.5 h-8 cursor-pointer group",
            "hover:bg-black/[0.04] dark:hover:bg-white/[0.05]",
            isChildActive
              ? "text-zinc-950 dark:text-zinc-50"
              : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50",
          )}
        >
          {Icon && (
            <Icon
              className={cn(
                "size-4 shrink-0 stroke-[1.6] transition-colors",
                isChildActive
                  ? "text-zinc-950 dark:text-zinc-50"
                  : "text-zinc-500 dark:text-zinc-400 group-hover:text-zinc-800 dark:group-hover:text-zinc-200",
              )}
            />
          )}
          <span className="text-[13px] truncate flex-1">{item.label}</span>
          <ChevronRight
            className={cn(
              "size-3.5 shrink-0 text-zinc-400 dark:text-zinc-500 transition-transform duration-200 ease-out",
              isOpen ? "rotate-90 text-zinc-600 dark:text-zinc-300" : "rotate-0",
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
                      height: { duration: 0.18, ease: [0.16, 1, 0.3, 1] },
                      opacity: { duration: 0.14, ease: "easeOut" },
                    },
              }}
              exit={{
                height: 0,
                opacity: 0,
                transition: prefersReducedMotion
                  ? { duration: 0 }
                  : {
                      height: { duration: 0.15, ease: [0.16, 1, 0.3, 1] },
                      opacity: { duration: 0.1, ease: "easeIn" },
                    },
              }}
              className="overflow-hidden"
            >
              <motion.ul
                initial={{ y: -4, opacity: 0 }}
                animate={{
                  y: 0,
                  opacity: 1,
                  transition: prefersReducedMotion
                    ? { duration: 0 }
                    : { duration: 0.16, ease: [0.16, 1, 0.3, 1] },
                }}
                exit={{
                  y: -4,
                  opacity: 0,
                  transition: prefersReducedMotion
                    ? { duration: 0 }
                    : { duration: 0.12, ease: "easeIn" },
                }}
                className="my-1 flex flex-col gap-0.5 ml-4 pl-3 border-l border-black/[0.08] dark:border-white/[0.10]"
              >
                {item.children.map((child) => {
                  if (!child.href) return null;
                  const childActive = isActive(child.href);
                  const isPinned = Boolean(child.id && favoriteIds.includes(child.id));
                  return (
                    <li key={child.href} className="group/sub relative">
                      <Link
                        href={child.href}
                        className={cn(
                          "flex items-center justify-between gap-1.5 rounded-lg transition-colors pl-2 h-8 w-full text-[13px]",
                          isPinned ? "pr-7" : "pr-2 group-hover/sub:pr-7",
                          childActive
                            ? "border border-black/[0.10] bg-white text-zinc-950 shadow-2xs dark:border-white/[0.06] dark:bg-[#343438] dark:text-zinc-50 font-medium"
                            : "text-zinc-500 dark:text-zinc-400 font-normal hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:text-zinc-950 dark:hover:text-zinc-50",
                        )}
                      >
                        <span className="truncate">{child.label}</span>
                      </Link>
                      {child.id && (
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
                            "absolute right-1 top-1/2 -translate-y-1/2 size-5 flex items-center justify-center rounded transition-opacity cursor-pointer",
                            isPinned
                              ? "opacity-75 hover:opacity-100 text-indigo-600 dark:text-indigo-400"
                              : "opacity-0 group-hover/sub:opacity-100 focus-visible:opacity-100 text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50",
                          )}
                        >
                          <Pin className={cn("size-3", isPinned && "fill-current")} />
                        </BareButton>
                      )}
                    </li>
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
            <Link
              href={item.href}
              className={cn(
                "flex items-center justify-center rounded-lg h-9 w-9 mx-auto transition-colors",
                isSelfActive
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-zinc-500 dark:text-zinc-400 hover:bg-black/[0.05] dark:hover:bg-white/[0.06] hover:text-zinc-950 dark:hover:text-zinc-50",
              )}
            >
              {Icon && <Icon className="size-4 shrink-0 stroke-[1.6]" />}
            </Link>
          </TooltipTrigger>
          <TooltipContent
            side="right"
            sideOffset={8}
            className="font-medium text-xs"
          >
            {item.label}
          </TooltipContent>
        </Tooltip>
      </li>
    );
  }

  // Expanded single-destination link (Início, S&OP, Central de ADS)
  const isPinned = Boolean(item.id && favoriteIds.includes(item.id));
  return (
    <li className="group/leaf relative">
      <Link
        href={item.href}
        className={cn(
          "flex items-center gap-2.5 rounded-lg transition-colors w-full pl-2.5 h-8",
          isPinned ? "pr-7" : "pr-2.5 group-hover/leaf:pr-7",
          isSelfActive
            ? "border border-black/[0.10] bg-white text-zinc-950 shadow-2xs dark:border-white/[0.06] dark:bg-[#343438] dark:text-zinc-50 font-medium"
            : "text-zinc-600 dark:text-zinc-400 font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:text-zinc-950 dark:hover:text-zinc-50",
        )}
      >
        {Icon && (
          <Icon
            className={cn(
              "size-4 shrink-0 stroke-[1.6] transition-colors",
              isSelfActive
                ? "text-zinc-950 dark:text-zinc-50"
                : "text-zinc-500 dark:text-zinc-400 group-hover/leaf:text-zinc-800 dark:group-hover/leaf:text-zinc-200",
            )}
          />
        )}
        <span className="text-[13px] truncate">{item.label}</span>
      </Link>
      {item.id && (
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
            "absolute right-1.5 top-1/2 -translate-y-1/2 size-5 flex items-center justify-center rounded transition-opacity cursor-pointer",
            isPinned
              ? "opacity-75 hover:opacity-100 text-indigo-600 dark:text-indigo-400"
              : "opacity-0 group-hover/leaf:opacity-100 focus-visible:opacity-100 text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50",
          )}
        >
          <Pin className={cn("size-3", isPinned && "fill-current")} />
        </BareButton>
      )}
    </li>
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
  const { currentUser, updateProfile } = useUserContext();

  const effectiveCollapsed = isCollapsed;

  const [mounted, setMounted] = useState(false);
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

  const navGroups = useMemo(() => {
    return IS_BETA
      ? filterBetaNavigation(NAVIGATION_GROUPS)
      : NAVIGATION_GROUPS;
  }, []);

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
    const leaves = flattenNavigationItems(permittedGroups);
    return favoriteIds
      .map((id) => leaves.find((item) => item.id === id))
      .filter((item): item is NavigationItem => Boolean(item && item.href));
  }, [permittedGroups, favoriteIds]);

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
    <aside
      className={cn(
        "fixed left-0 top-0 bottom-0 z-30 hidden md:flex flex-col bg-sidebar border-r border-sidebar-border rounded-none shadow-none transition-all duration-200 select-none",
        effectiveCollapsed ? "w-[60px]" : "w-64",
      )}
    >
      {/* Zone 1: Pareto brand + Collapse Toggle */}
      <div
        className={cn(
          "flex items-center h-14 min-h-14 shrink-0",
          effectiveCollapsed ? "px-2 justify-center" : "px-3 justify-between gap-2",
        )}
      >
        <div className={cn(!effectiveCollapsed && "min-w-0 flex-1 flex items-center")}>
          <ParetoBrand collapsed={effectiveCollapsed} />
        </div>

        {!effectiveCollapsed && (
          <BareButton
            type="button"
            onClick={toggleSidebar}
            title="Recolher menu lateral"
            aria-label="Recolher menu lateral"
            className="flex size-7 items-center justify-center rounded-md text-zinc-400 dark:text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-black/[0.05] dark:hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
          >
            <PanelLeft className="size-4 stroke-[1.6]" />
          </BareButton>
        )}
      </div>

      {/* Company selection stays above search, including in the collapsed rail. */}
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

      {/* Zone 2: Quick Search Trigger Card (⌘K) */}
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
                className="size-8 flex items-center justify-center rounded-lg border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#252528] shadow-2xs hover:border-black/[0.16] dark:hover:border-white/[0.16] text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50 transition-colors cursor-pointer"
              >
                <Search className="size-4 shrink-0 stroke-[1.6]" />
              </BareButton>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={8} className="font-medium text-xs">
              Buscar
              <kbd className="ml-1.5 inline-flex h-4 items-center rounded bg-zinc-700/80 px-1 font-mono text-[10px] font-medium">
                ⌘K
              </kbd>
            </TooltipContent>
          </Tooltip>
        ) : (
          <BareButton
            type="button"
            aria-label="Abrir busca"
            onClick={openCommandPalette}
            className="w-full h-8 px-2.5 gap-2 flex items-center rounded-lg border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#303034] shadow-2xs hover:border-black/[0.16] dark:hover:border-white/[0.16] text-zinc-500 dark:text-zinc-400 transition-colors cursor-pointer text-left group"
          >
            <Search className="size-4 shrink-0 text-zinc-400 dark:text-zinc-400 group-hover:text-zinc-950 dark:group-hover:text-zinc-50 transition-colors stroke-[1.6]" />
            <span className="flex-1 text-[13px] font-medium text-zinc-600 dark:text-zinc-300 group-hover:text-zinc-950 dark:group-hover:text-zinc-50 transition-colors truncate">
              Buscar
            </span>
            <kbd className="pointer-events-none inline-flex h-5 select-none items-center rounded border border-black/[0.08] dark:border-white/[0.08] bg-zinc-50 dark:bg-zinc-900/70 px-1.5 font-mono text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
              ⌘K
            </kbd>
          </BareButton>
        )}
      </div>

      {/* Zone 3: Navigation Body + Pinned (Fixados) */}
      <nav
        aria-label="Navegação principal"
        className="flex-1 overflow-y-auto overflow-x-hidden px-3 pb-4 custom-scrollbar"
      >
        <div className="space-y-3">
          {permittedGroups.map((group, index) => (
            <div key={index} className="flex flex-col">
              {!effectiveCollapsed && group.category && (
                <span className="px-2.5 mb-1.5 text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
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
              <div className="px-2.5 mb-1.5">
                <span className="text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
                  Fixados
                </span>
              </div>
            ) : (
              <div className="mx-2 my-2 h-px bg-black/[0.08] dark:bg-white/[0.08]" />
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
                          <Link
                            href={pinned.href}
                            className={cn(
                              "relative flex items-center justify-center rounded-lg h-9 w-9 mx-auto transition-colors",
                              active
                                ? "bg-sidebar-accent text-sidebar-accent-foreground"
                                : "text-zinc-500 dark:text-zinc-400 hover:bg-black/[0.05] dark:hover:bg-white/[0.06] hover:text-zinc-950 dark:hover:text-zinc-50",
                            )}
                          >
                            {PinnedIcon && (
                              <PinnedIcon className="size-4 shrink-0 stroke-[1.6]" />
                            )}
                            {active && (
                              <span
                                className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-indigo-500 dark:bg-indigo-400"
                                aria-hidden="true"
                              />
                            )}
                          </Link>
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
                    <Link
                      href={pinned.href}
                      className={cn(
                        "flex items-center gap-2 rounded-lg transition-colors pl-2.5 pr-6 h-8 text-[13px]",
                        active
                          ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                          : "text-zinc-600 dark:text-zinc-400 font-normal hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:text-zinc-950 dark:hover:text-zinc-50",
                      )}
                    >
                      <span className="truncate flex-1">{pinned.label}</span>
                      {active && (
                        <span
                          className="size-1.5 rounded-full bg-indigo-500 dark:bg-indigo-400 shrink-0 group-hover/pin:hidden"
                          aria-hidden="true"
                        />
                      )}
                    </Link>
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
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 size-5 hidden group-hover/pin:flex items-center justify-center rounded text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50 cursor-pointer"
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
      </nav>

      {/* Zone 4: Sidebar Footer — User Account Trigger */}
      <div
        className={cn(
          "border-t border-sidebar-border shrink-0",
          effectiveCollapsed ? "p-2 flex justify-center" : "p-2.5",
        )}
      >
        <UserAccountMenu
          variant={effectiveCollapsed ? "sidebar-collapsed" : "sidebar-expanded"}
        />
      </div>
    </aside>
  );
}
