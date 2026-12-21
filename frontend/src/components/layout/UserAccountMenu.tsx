"use client";

import { BareButton } from "@/components/ui/button"
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useTheme } from "next-themes";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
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

import { useMediaQuery } from "@/hooks/use-media-query";
import { useUserContext } from "@/context/UserContext";
import { useCommandPalette } from "@/providers/CommandPaletteProvider";
import {
  announceCompanyChanged,
  COMPANY_SWITCH_TOAST_ID,
} from "@/lib/company-events";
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
  | "aurora-footer"
  | "header"
  | "mobile-footer";

function getCompanyLogo(slugOrName?: string) {
  const name = slugOrName?.toLowerCase() || "";
  return name.includes("animo") ? "/animoshop-logo.png" : "/novooon-logo.png";
}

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
  const [scenarioExpanded, setScenarioExpanded] = useState(false);
  const isMobile = useMediaQuery("(max-width: 767px)");
  const inlineScenario = variant === "mobile-footer" || insideSheet || isMobile;
  const { resolvedTheme, setTheme } = useTheme();
  const {
    currentUser,
    logout,
    companies,
    activeCompany,
    handleCompanySwitch,
  } = useUserContext();
  const queryClient = useQueryClient();
  const { open: openCommandPalette } = useCommandPalette();
  const { isSandbox, scenario, setScenario, currentScenarioMeta } = useSandbox();

  const userName = currentUser?.name || "Usuário";
  const userEmail = currentUser?.email || "Conta corporativa";
  const userInitial = userName[0]?.toUpperCase() || "U";
  const activeCompanyName =
    activeCompany?.trading_name || activeCompany?.name || "Selecionar empresa";
  const showCompanySwitcher =
    (variant === "aurora-footer" || variant === "sidebar-collapsed") &&
    companies.length > 0;

  // The Aurora sidebar rail is dark in both themes; header/mobile variants keep
  // the regular theme surfaces.
  const onDarkRail =
    variant === "sidebar-expanded" ||
    variant === "sidebar-collapsed" ||
    variant === "aurora-footer";

  const handleCompanyChange = (slug: string) => {
    const previousSlug = activeCompany?.slug ?? null;
    if (slug === previousSlug) {
      setOpen(false);
      onNavigate?.();
      return;
    }

    const company = companies.find((item) => item.slug === slug);
    const name = company?.trading_name || company?.name || slug;

    // Same isolation protocol as WorkspaceSwitcher: cached records and queries
    // belong to the company that is being left behind.
    queryClient.clear();
    announceCompanyChanged({
      companyId: slug,
      companyName: name,
      previousCompanyId: previousSlug,
    });
    toast.info(`Trocando para ${name}`, {
      id: COMPANY_SWITCH_TOAST_ID,
      description:
        "Abrindo um ambiente isolado: abas, painéis e caches da empresa anterior foram limpos.",
      duration: 3200,
    });

    setOpen(false);
    handleCompanySwitch(slug);
    onNavigate?.();
  };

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
            className="relative flex size-8 items-center justify-center rounded-lg transition-colors cursor-pointer hover:bg-white/[0.08] data-[state=open]:bg-white/[0.10]"
          >
            <Avatar className="size-7 border border-white/[0.14]">
              <AvatarImage src={currentUser?.avatar} className="object-cover" />
              <AvatarFallback className="text-[11px] font-semibold bg-[#4e4169] text-white">
                {userInitial}
              </AvatarFallback>
            </Avatar>
            {isSandbox && (
              <span
                className="absolute bottom-0.5 right-0.5 size-2 rounded-full ring-2 ring-[#272336] dark:ring-[#191725]"
                style={{ backgroundColor: currentScenarioMeta.dotColor || "#10b981" }}
                aria-hidden="true"
              />
            )}
          </BareButton>
        ) : variant === "aurora-footer" ? (
          <BareButton
            type="button"
            aria-label="Abrir menu do usuário"
            title={`${userName} · ${activeCompanyName}`}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1.5 py-1 text-left transition-colors cursor-pointer hover:bg-white/[0.05] data-[state=open]:bg-white/[0.08]"
          >
            <span className="relative shrink-0">
              <Avatar className="size-8 border border-white/[0.14]">
                <AvatarImage src={currentUser?.avatar} className="object-cover" />
                <AvatarFallback className="text-[12px] font-semibold bg-[#4e4169] text-white">
                  {userInitial}
                </AvatarFallback>
              </Avatar>
              <span
                className="absolute -bottom-0.5 -right-0.5 size-[10px] rounded-full ring-2 ring-[#211e30] dark:ring-[#191623]"
                style={{
                  backgroundColor: isSandbox
                    ? currentScenarioMeta.dotColor || "#10b981"
                    : "#5fd5a5",
                }}
                aria-hidden="true"
              />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-semibold leading-tight text-[#f9f8ff]">
                {userName}
              </span>
              <span className="mt-0.5 block truncate text-[11.5px] font-normal leading-tight text-[#b5aec6]">
                {activeCompanyName}
              </span>
            </span>
          </BareButton>
        ) : (
          <BareButton
            type="button"
            aria-label="Abrir menu do usuário"
            className={cn(
              "flex items-center w-full gap-2.5 rounded-lg px-2 transition-colors cursor-pointer text-left group",
              variant === "mobile-footer" ? "py-2 min-h-12" : "py-1.5",
              onDarkRail
                ? "hover:bg-white/[0.07] data-[state=open]:bg-white/[0.10] text-white"
                : "hover:bg-black/[0.05] dark:hover:bg-white/[0.06] data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground",
            )}
          >
            <div className="relative shrink-0">
              <Avatar
                className={cn(
                  "size-8 border",
                  onDarkRail
                    ? "border-white/[0.14]"
                    : "border-black/[0.08] dark:border-white/[0.12]",
                )}
              >
                <AvatarImage src={currentUser?.avatar} className="object-cover" />
                <AvatarFallback
                  className={cn(
                    "text-[11px] font-semibold",
                    onDarkRail
                      ? "bg-[#4e4169] text-white"
                      : "bg-zinc-200/80 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50",
                  )}
                >
                  {userInitial}
                </AvatarFallback>
              </Avatar>
              {isSandbox && (
                <span
                  className={cn(
                    "absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full ring-2",
                    onDarkRail
                      ? "ring-[#272336] dark:ring-[#191725]"
                      : "ring-sidebar",
                  )}
                  style={{ backgroundColor: currentScenarioMeta.dotColor || "#10b981" }}
                  aria-hidden="true"
                />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p
                className={cn(
                  "text-[13px] font-medium truncate leading-tight",
                  onDarkRail ? "text-white" : "text-zinc-950 dark:text-zinc-50",
                )}
              >
                {userName}
              </p>
              <p
                className={cn(
                  "text-[11px] truncate leading-tight",
                  onDarkRail ? "text-[#aaa4ba]" : "text-zinc-500 dark:text-zinc-400",
                )}
              >
                {userEmail}
              </p>
            </div>
            <ChevronsUpDown
              className={cn(
                "size-3.5 shrink-0 transition-colors",
                onDarkRail
                  ? "text-[#8f88a4] group-hover:text-white"
                  : "text-zinc-400 dark:text-zinc-500 group-hover:text-zinc-950 dark:group-hover:text-zinc-50",
              )}
            />
          </BareButton>
        )}
      </DropdownMenuTrigger>

      <DropdownMenuContent
        side={contentSide}
        align={contentAlign}
        sideOffset={8}
        collisionPadding={12}
        usePortal={!insideSheet}
        className="w-60 max-h-[calc(100dvh-6rem)] overflow-y-auto shadow-xl"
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

        {showCompanySwitcher && (
          <>
            <DropdownMenuLabel className="px-2.5 pt-1 pb-1 text-[11px] font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              Empresa ativa
            </DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={activeCompany?.slug ?? ""}
              onValueChange={handleCompanyChange}
            >
              {companies.map((company) => {
                const name = company.trading_name || company.name || company.slug;
                return (
                  <DropdownMenuRadioItem
                    key={company.slug}
                    value={company.slug}
                    className="text-[13px]"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Image
                        src={getCompanyLogo(company.slug || company.name)}
                        width={16}
                        height={16}
                        alt=""
                        className="size-4 shrink-0 rounded-full ring-1 ring-black/[0.06] dark:ring-white/[0.12]"
                      />
                      <span className="truncate">{name}</span>
                    </span>
                  </DropdownMenuRadioItem>
                );
              })}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
          </>
        )}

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

        {inlineScenario ? (
          <>
            <DropdownMenuItem onSelect={(event) => { event.preventDefault(); setScenarioExpanded((value) => !value); }} aria-expanded={scenarioExpanded}>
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
              <ChevronsUpDown className="size-3.5 text-zinc-400 dark:text-zinc-500 shrink-0" />
            </DropdownMenuItem>
            {scenarioExpanded && (
              <div className="pl-3">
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
              </div>
            )}
          </>
        ) : (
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
        )}

        <DropdownMenuItem
          onSelect={(e) => {
            e.preventDefault();
            handleOpenSearch();
          }}
        >
          <Search className="size-4" />
          <span className="flex-1">Busca rápida</span>
          {!inlineScenario && <DropdownMenuShortcut>⌘K</DropdownMenuShortcut>}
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
