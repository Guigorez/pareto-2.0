"use client";

import { BareButton } from "@/components/ui/button"
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { House, Search } from "lucide-react";

import { useUserContext } from "@/context/UserContext";
import { useRBAC } from "@/hooks/useRBAC";
import { cn } from "@/lib/utils";
import { useSidebar } from "@/providers/SidebarProvider";
import { useCommandPalette } from "@/providers/CommandPaletteProvider";
import { useTranslation } from "@/hooks/use-translation";
import { type PermissionResource } from "@/config/permissions";
import {
  NAVIGATION_GROUPS,
  filterBetaNavigation,
  flattenNavigationItems,
  isNavigationHrefActive,
  toMobileNavigation,
  type NavigationItem,
} from "@/config/navigation";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";
import { ParetoBrand } from "./ParetoBrand";
import { UserAccountMenu } from "./UserAccountMenu";

const IS_BETA = process.env.NEXT_PUBLIC_BETA_MODE === "true";
const rawGroups = IS_BETA
  ? filterBetaNavigation(NAVIGATION_GROUPS)
  : NAVIGATION_GROUPS;
const navGroups = toMobileNavigation(rawGroups);

export function MobileSidebar() {
  const { t } = useTranslation();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isMobileOpen, setMobileOpen } = useSidebar();
  const { hasPermission } = useRBAC();
  const { open: openCommandPalette } = useCommandPalette();
  const { currentUser } = useUserContext();

  // Filter items based on RBAC permissions
  const permittedGroups = useMemo(
    () =>
      navGroups
        .map((group) => {
          const allowedItems = group.items.filter(
            (item) =>
              item.href &&
              (!item.permission ||
                hasPermission(item.permission as PermissionResource)),
          );
          if (allowedItems.length === 0) return null;
          return {
            ...group,
            items: allowedItems,
          };
        })
        .filter((g): g is NonNullable<typeof g> => Boolean(g)),
    [hasPermission],
  );

  const pinnedItems = useMemo(() => {
    const favoriteIds = currentUser?.favoritePages ?? [];
    if (!favoriteIds.length) return [];
    const permittedLeaves = flattenNavigationItems(rawGroups).filter(
      (item) =>
        item.href &&
        (!item.permission ||
          hasPermission(item.permission as PermissionResource)),
    );
    return favoriteIds
      .map((id) => permittedLeaves.find((item) => item.id === id))
      .filter((item): item is NavigationItem => Boolean(item && item.href));
  }, [currentUser?.favoritePages, hasPermission]);

  const isActive = (href: string) =>
    isNavigationHrefActive(href, pathname, searchParams);

  return (
    <Sheet open={isMobileOpen} onOpenChange={setMobileOpen}>
      <SheetContent
        side="left"
        className="flex w-[88vw] flex-col border-r border-sidebar-border bg-sidebar p-0 shadow-none sm:w-[340px]"
      >
        <SheetHeader className="sr-only">
          <SheetTitle>Menu de navegação</SheetTitle>
        </SheetHeader>

        {/* Top Section: Pareto brand, company selection and search */}
        <div className="px-3.5 pt-[calc(0.875rem+env(safe-area-inset-top))] pb-3 flex flex-col gap-2.5 border-b border-sidebar-border">
          <div className="flex h-14 items-center pr-8">
            <ParetoBrand />
          </div>
          <WorkspaceSwitcher
            variant="mobile"
            onNavigate={() => setMobileOpen(false)}
          />

          <BareButton
            type="button"
            aria-label="Abrir busca"
            onClick={() => {
              setMobileOpen(false);
              window.setTimeout(() => {
                openCommandPalette();
              }, 60);
            }}
            className="group flex h-10 w-full items-center justify-between rounded-lg border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#252528] px-2.5 text-left shadow-2xs transition-colors hover:border-black/[0.16] dark:hover:border-white/[0.16] cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Search className="size-4 text-zinc-400 group-hover:text-zinc-950 dark:group-hover:text-zinc-50 stroke-[1.6]" />
              <span className="truncate text-[13px] font-medium text-zinc-600 dark:text-zinc-300 group-hover:text-zinc-950 dark:group-hover:text-zinc-50">
                {t("sidebar.search") as string}
              </span>
            </div>
            <kbd className="inline-flex h-5 items-center rounded border border-black/[0.08] dark:border-white/[0.08] bg-zinc-50 dark:bg-zinc-900/70 px-1.5 font-mono text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
              ⌘K
            </kbd>
          </BareButton>
        </div>

        {/* Navigation */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-3 space-y-5">
          {/* Quick access to Início (/home) */}
          <div className="space-y-0.5">
            <Link
              href="/home"
              onClick={() => setMobileOpen(false)}
              className={cn(
                "group flex min-h-10 items-center justify-between gap-2.5 rounded-lg px-2.5 text-[13px] transition-colors",
                isActive("/home")
                  ? "bg-sidebar-accent text-sidebar-accent-foreground font-semibold"
                  : "text-zinc-600 dark:text-zinc-400 font-medium hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]",
              )}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <House
                  className={cn(
                    "size-4 shrink-0 stroke-[1.6]",
                    isActive("/home")
                      ? "text-zinc-950 dark:text-zinc-50"
                      : "text-zinc-500 dark:text-zinc-400 group-hover:text-zinc-950 dark:group-hover:text-zinc-50",
                  )}
                />
                <span className="truncate">Início</span>
              </span>
              {isActive("/home") && (
                <span
                  className="size-1.5 rounded-full bg-indigo-500 dark:bg-indigo-400 shrink-0"
                  aria-hidden="true"
                />
              )}
            </Link>
          </div>

          {pinnedItems.length > 0 && (
            <div className="space-y-1">
              <h3 className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                Fixados
              </h3>
              <div className="space-y-0.5">
                {pinnedItems.map((item) => {
                  if (!item.href) return null;
                  const active = isActive(item.href);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={`mob-pin-${item.id}`}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        "group flex min-h-10 items-center justify-between gap-2.5 rounded-lg px-2.5 text-[13px] transition-colors",
                        active
                          ? "bg-sidebar-accent text-sidebar-accent-foreground font-semibold"
                          : "text-zinc-600 dark:text-zinc-400 font-normal hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]",
                      )}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        {Icon && (
                          <Icon
                            className={cn(
                              "size-4 shrink-0 stroke-[1.6]",
                              active
                                ? "text-zinc-950 dark:text-zinc-50"
                                : "text-zinc-500 dark:text-zinc-400",
                            )}
                          />
                        )}
                        <span className="truncate">{item.label}</span>
                      </span>
                      {active && (
                        <span
                          className="size-1.5 rounded-full bg-indigo-500 dark:bg-indigo-400 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          <nav aria-label="Navegação móvel" className="space-y-4">
            {permittedGroups.map((group, index) => (
              <div key={index} className="space-y-1">
                {group.category && (
                  <h3 className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mb-1">
                    {group.category}
                  </h3>
                )}
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    if (!item.href) return null;
                    const active = isActive(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className={cn(
                          "group flex min-h-10 items-center justify-between gap-2.5 rounded-lg px-2.5 text-[13px] transition-colors",
                          active
                            ? "bg-sidebar-accent text-sidebar-accent-foreground font-semibold"
                            : "text-zinc-600 dark:text-zinc-400 font-medium hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]",
                        )}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          {item.icon && (
                            <item.icon
                              className={cn(
                                "size-4 shrink-0 stroke-[1.6] transition-colors",
                                active
                                  ? "text-zinc-950 dark:text-zinc-50"
                                  : "text-zinc-500 dark:text-zinc-400 group-hover:text-zinc-950 dark:group-hover:text-zinc-50",
                              )}
                            />
                          )}
                          <span className="truncate">{item.label}</span>
                        </span>
                        {active && (
                          <span
                            className="size-1.5 rounded-full bg-indigo-500 dark:bg-indigo-400 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        {/* Bottom User Footer */}
        <div className="border-t border-sidebar-border px-2.5 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] bg-sidebar shrink-0">
          <UserAccountMenu
            variant="mobile-footer"
            insideSheet
            onNavigate={() => setMobileOpen(false)}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}
