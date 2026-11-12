"use client";

import { BareButton } from "@/components/ui/button"
import Link from "next/link";
import { useState } from "react";
import { useTheme } from "next-themes";
import {
  ChevronsUpDown,
  FlaskConical,
  LogOut,
  Moon,
  Search,
  Settings,
  Sun,
  User,
} from "lucide-react";

import { useUserContext } from "@/context/UserContext";
import { useCommandPalette } from "@/providers/CommandPaletteProvider";
import {
  SANDBOX_SCENARIOS,
  useSandbox,
  type SandboxScenario,
} from "@/providers/SandboxProvider";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { TagBadge } from "@/components/ui/tag-badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export type UserAccountMenuVariant =
  | "sidebar-expanded"
  | "sidebar-collapsed"
  | "header"
  | "mobile-footer";

interface UserAccountMenuProps {
  variant?: UserAccountMenuVariant;
  insideSheet?: boolean;
  onNavigate?: () => void;
}

export function UserAccountMenu({
  variant = "sidebar-expanded",
  insideSheet = false,
  onNavigate,
}: UserAccountMenuProps) {
  const [open, setOpen] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();
  const { currentUser, logout } = useUserContext();
  const { open: openCommandPalette } = useCommandPalette();
  const { isSandbox, scenario, setScenario, currentScenarioMeta } = useSandbox();

  const userName = currentUser?.name || "Usuário";
  const userEmail = currentUser?.email || "Conta corporativa";
  const userInitial = userName[0]?.toUpperCase() || "U";

  const handleToggleTheme = () => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
    setOpen(false);
  };

  const handleOpenSearch = () => {
    setOpen(false);
    onNavigate?.();
    window.setTimeout(() => {
      openCommandPalette();
    }, 60);
  };

  const handleNavigate = () => {
    setOpen(false);
    onNavigate?.();
  };

  const handleLogout = () => {
    setOpen(false);
    onNavigate?.();
    void logout();
  };

  const contentSide =
    variant === "sidebar-collapsed"
      ? "right"
      : variant === "header"
        ? "bottom"
        : "top";
  const contentAlign =
    variant === "sidebar-collapsed" || variant === "header" ? "end" : "start";

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        {variant === "header" ? (
          <BareButton
            type="button"
            aria-label="Abrir menu do usuário"
            className="relative flex h-9 w-9 md:h-8 md:w-8 items-center justify-center rounded-full p-0.5 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] data-[state=open]:bg-black/[0.06] dark:data-[state=open]:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <Avatar className="size-7 border border-black/[0.08] dark:border-white/[0.12]">
              <AvatarImage src={currentUser?.avatar} className="object-cover" />
              <AvatarFallback className="text-[11px] font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50">
                {userInitial}
              </AvatarFallback>
            </Avatar>
            {isSandbox && (
              <span
                className="absolute bottom-0.5 right-0.5 size-2 rounded-full ring-2 ring-white dark:ring-[#09090b]"
                style={{ backgroundColor: currentScenarioMeta.dotColor || "#10b981" }}
                aria-hidden="true"
              />
            )}
          </BareButton>
        ) : variant === "sidebar-collapsed" ? (
          <BareButton
            type="button"
            aria-label="Abrir menu do usuário"
            title={`${userName}${isSandbox ? ` · Modo Teste: ${currentScenarioMeta.label}` : ""}`}
            className="relative flex size-8 items-center justify-center rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.06] data-[state=open]:bg-sidebar-accent transition-colors cursor-pointer"
          >
            <Avatar className="size-7 border border-black/[0.08] dark:border-white/[0.12]">
              <AvatarImage src={currentUser?.avatar} className="object-cover" />
              <AvatarFallback className="text-[11px] font-semibold bg-zinc-200/80 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50">
                {userInitial}
              </AvatarFallback>
            </Avatar>
            {isSandbox && (
              <span
                className="absolute bottom-0.5 right-0.5 size-2 rounded-full ring-2 ring-sidebar"
                style={{ backgroundColor: currentScenarioMeta.dotColor || "#10b981" }}
                aria-hidden="true"
              />
            )}
          </BareButton>
        ) : (
          <BareButton
            type="button"
            aria-label="Abrir menu do usuário"
            className={cn(
              "flex items-center w-full gap-2.5 rounded-lg px-2 transition-colors cursor-pointer text-left group",
              variant === "mobile-footer" ? "py-2 min-h-12" : "py-1.5",
              "hover:bg-black/[0.05] dark:hover:bg-white/[0.06] data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground",
            )}
          >
            <div className="relative shrink-0">
              <Avatar className="size-8 border border-black/[0.08] dark:border-white/[0.12]">
                <AvatarImage src={currentUser?.avatar} className="object-cover" />
                <AvatarFallback className="text-[11px] font-semibold bg-zinc-200/80 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50">
                  {userInitial}
                </AvatarFallback>
              </Avatar>
              {isSandbox && (
                <span
                  className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full ring-2 ring-sidebar"
                  style={{ backgroundColor: currentScenarioMeta.dotColor || "#10b981" }}
                  aria-hidden="true"
                />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium text-zinc-950 dark:text-zinc-50 truncate leading-tight">
                {userName}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate leading-tight">
                {userEmail}
              </p>
            </div>
            <ChevronsUpDown className="size-3.5 text-zinc-400 dark:text-zinc-500 group-hover:text-zinc-950 dark:group-hover:text-zinc-50 shrink-0 transition-colors" />
          </BareButton>
        )}
      </DropdownMenuTrigger>

      <DropdownMenuContent
        side={contentSide}
        align={contentAlign}
        sideOffset={8}
        collisionPadding={12}
        usePortal={!insideSheet}
        className="w-60 shadow-xl"
      >
        <DropdownMenuLabel className="font-normal px-2.5 py-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar className="size-8 shrink-0 border border-black/[0.08] dark:border-white/[0.12]">
              <AvatarImage src={currentUser?.avatar} className="object-cover" />
              <AvatarFallback className="text-[11px] font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50">
                {userInitial}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-[13px] font-medium leading-none text-zinc-950 dark:text-zinc-50 truncate">
                {userName}
              </p>
              <p className="text-[11px] leading-none text-zinc-500 dark:text-zinc-400 truncate">
                {userEmail}
              </p>
            </div>
          </div>
        </DropdownMenuLabel>

        <DropdownMenuSeparator />

        <DropdownMenuItem asChild onSelect={handleNavigate}>
          <Link href="/configuracoes?tab=perfil">
            <User className="size-4" />
            <span>Meu Perfil</span>
          </Link>
        </DropdownMenuItem>

        <DropdownMenuItem asChild onSelect={handleNavigate}>
          <Link href="/configuracoes?tab=geral">
            <Settings className="size-4" />
            <span>Configurações</span>
          </Link>
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem onSelect={handleToggleTheme}>
          <Moon className="size-4 dark:hidden" />
          <Sun className="hidden size-4 dark:block" />
          <span className="flex-1">
            <span className="dark:hidden">Modo escuro</span>
            <span className="hidden dark:inline">Modo claro</span>
          </span>
        </DropdownMenuItem>

        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <FlaskConical
              className={cn(
                "size-4",
                isSandbox
                  ? "text-emerald-600 dark:text-emerald-400"
                  : undefined,
              )}
            />
            <span className="flex-1">Modo Teste</span>
            {isSandbox && (
              <TagBadge color={currentScenarioMeta.dotColor || "#10b981"}>
                <span
                  className="size-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: currentScenarioMeta.dotColor || "#10b981" }}
                />
                {currentScenarioMeta.badge || "Ativo"}
              </TagBadge>
            )}
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent
            collisionPadding={12}
            className="w-64 shadow-xl"
          >
            <DropdownMenuLabel>
              Cenário de simulação
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuRadioGroup
              value={scenario}
              onValueChange={(value) => {
                setScenario(value as SandboxScenario);
                if (value === "off") {
                  setOpen(false);
                }
              }}
            >
              {SANDBOX_SCENARIOS.map((sc) => (
                <DropdownMenuRadioItem
                  key={sc.id}
                  value={sc.id}
                  className="text-[12px]"
                >
                  <div className="flex items-center justify-between gap-2 w-full min-w-0">
                    <span className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                      {sc.shortLabel}
                    </span>
                    <span
                      className="size-2 rounded-full shrink-0"
                      style={{ backgroundColor: sc.dotColor || "#71717a" }}
                      aria-hidden="true"
                    />
                  </div>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>

        <DropdownMenuItem
          onSelect={(e) => {
            e.preventDefault();
            handleOpenSearch();
          }}
        >
          <Search className="size-4" />
          <span className="flex-1">Busca rápida</span>
          <DropdownMenuShortcut>⌘K</DropdownMenuShortcut>
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem onSelect={handleLogout}>
          <LogOut className="size-4" />
          <span>Sair</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
