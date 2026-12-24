"use client";

import { BareButton } from "@/components/ui/button"
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useTheme } from "next-themes";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Check,
  ChevronsUpDown,
  LogOut,
  Moon,
  Settings,
  Sun,
  User,
} from "lucide-react";

import { useUserContext } from "@/context/UserContext";
import {
  announceCompanyChanged,
  COMPANY_SWITCH_TOAST_ID,
} from "@/lib/company-events";
import { useSandbox } from "@/providers/SandboxProvider";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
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

/** Ponto de status com pulso orgânico (sonar) para presença/sandbox. */
function PulseDot({
  color,
  className,
  ringClassName,
  pulse = true,
}: {
  color: string;
  className?: string;
  ringClassName?: string;
  pulse?: boolean;
}) {
  return (
    <span
      className={cn(
        "pointer-events-none absolute flex items-center justify-center",
        className,
      )}
      aria-hidden="true"
    >
      {pulse && (
        <span
          className="absolute inline-flex h-full w-full rounded-full opacity-60 animate-sonar"
          style={{ backgroundColor: color }}
        />
      )}
      <span
        className={cn(
          "relative inline-flex h-full w-full rounded-full",
          ringClassName,
        )}
        style={{ backgroundColor: color }}
      />
    </span>
  );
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
  const shouldReduceMotion = useReducedMotion() ?? false;
  const { resolvedTheme, setTheme } = useTheme();
  const {
    currentUser,
    logout,
    companies,
    activeCompany,
    handleCompanySwitch,
  } = useUserContext();
  const queryClient = useQueryClient();
  const { isSandbox, currentScenarioMeta } = useSandbox();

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
            className="group relative flex h-9 w-9 md:h-8 md:w-8 items-center justify-center rounded-full p-0.5 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] data-[state=open]:bg-black/[0.06] dark:data-[state=open]:bg-white/[0.08] transition-[background-color,transform] duration-150 active:scale-95 cursor-pointer"
          >
            <Avatar className="size-7 border border-black/[0.08] dark:border-white/[0.12] transition-transform duration-200 ease-out group-hover:scale-[1.05] group-active:scale-95">
              <AvatarImage src={currentUser?.avatar} className="object-cover" />
              <AvatarFallback className="text-[11px] font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50">
                {userInitial}
              </AvatarFallback>
            </Avatar>
            {isSandbox && (
              <PulseDot
                color={currentScenarioMeta.dotColor || "#10b981"}
                className="bottom-0.5 right-0.5 size-2"
                ringClassName="ring-2 ring-white dark:ring-[#09090b]"
                pulse={!shouldReduceMotion}
              />
            )}
          </BareButton>
        ) : variant === "sidebar-collapsed" ? (
          <BareButton
            type="button"
            aria-label="Abrir menu do usuário"
            title={`${userName}${isSandbox ? ` · Modo Teste: ${currentScenarioMeta.label}` : ""}`}
            className="group relative flex size-8 items-center justify-center rounded-lg transition-[background-color,transform] duration-150 cursor-pointer active:scale-95 hover:bg-white/[0.08] data-[state=open]:bg-white/[0.10]"
          >
            <Avatar className="size-7 border border-white/[0.14] transition-transform duration-200 ease-out group-hover:scale-[1.05] group-active:scale-95">
              <AvatarImage src={currentUser?.avatar} className="object-cover" />
              <AvatarFallback className="text-[11px] font-semibold bg-[#4e4169] text-white">
                {userInitial}
              </AvatarFallback>
            </Avatar>
            {isSandbox && (
              <PulseDot
                color={currentScenarioMeta.dotColor || "#10b981"}
                className="bottom-0.5 right-0.5 size-2"
                ringClassName="ring-2 ring-[#272336] dark:ring-[#191725]"
                pulse={!shouldReduceMotion}
              />
            )}
          </BareButton>
        ) : variant === "aurora-footer" ? (
          <BareButton
            type="button"
            aria-label="Abrir menu do usuário"
            title={`${userName} · ${activeCompanyName}`}
            className="group flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1.5 py-1 text-left transition-[background-color,transform] duration-150 active:scale-[0.98] cursor-pointer hover:bg-white/[0.05] data-[state=open]:bg-white/[0.08]"
          >
            <span className="relative shrink-0 transition-transform duration-200 ease-out group-hover:scale-[1.05] group-active:scale-95">
              <Avatar className="size-8 border border-white/[0.14]">
                <AvatarImage src={currentUser?.avatar} className="object-cover" />
                <AvatarFallback className="text-[12px] font-semibold bg-[#4e4169] text-white">
                  {userInitial}
                </AvatarFallback>
              </Avatar>
              <PulseDot
                color={
                  isSandbox
                    ? currentScenarioMeta.dotColor || "#10b981"
                    : "#5fd5a5"
                }
                className="-bottom-0.5 -right-0.5 size-[10px]"
                ringClassName="ring-2 ring-[#211e30] dark:ring-[#191623]"
                pulse={!shouldReduceMotion}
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
              "flex items-center w-full gap-2.5 rounded-lg px-2 transition-[background-color,color,transform] duration-150 cursor-pointer text-left group active:scale-[0.98]",
              variant === "mobile-footer" ? "py-2 min-h-12" : "py-1.5",
              onDarkRail
                ? "hover:bg-white/[0.07] data-[state=open]:bg-white/[0.10] text-white"
                : "hover:bg-black/[0.05] dark:hover:bg-white/[0.06] data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground",
            )}
          >
            <div className="relative shrink-0 transition-transform duration-200 ease-out group-hover:scale-[1.05] group-active:scale-95">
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
                <PulseDot
                  color={currentScenarioMeta.dotColor || "#10b981"}
                  className="-bottom-0.5 -right-0.5 size-2.5"
                  ringClassName={cn(
                    "ring-2",
                    onDarkRail
                      ? "ring-[#272336] dark:ring-[#191725]"
                      : "ring-sidebar",
                  )}
                  pulse={!shouldReduceMotion}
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
                "size-3.5 shrink-0 transition-[color,transform] duration-200 group-hover:scale-110",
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
        className="w-[min(17.5rem,calc(100vw-1.5rem))] max-h-[calc(100dvh-6rem)] overflow-x-hidden overflow-y-auto rounded-2xl border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] p-0 text-[var(--aurora-ink)] shadow-[0_12px_32px_-12px_rgba(24,20,40,0.18),0_2px_8px_rgba(24,20,40,0.06)] dark:shadow-[0_16px_36px_-12px_rgba(0,0,0,0.55),0_2px_8px_rgba(0,0,0,0.3)] data-[state=open]:duration-200 data-[state=closed]:duration-150"
      >
        <DropdownMenuLabel className="p-0 font-normal">
          <div className="flex min-w-0 items-center gap-3 px-3.5 pb-3 pt-3.5">
            <Avatar className="size-10 shrink-0 border border-[var(--aurora-line)]">
              <AvatarImage src={currentUser?.avatar} className="object-cover" />
              <AvatarFallback className="bg-[var(--aurora-tint)] text-[13px] font-semibold text-[var(--aurora-deep)]">
                {userInitial}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="truncate text-[13.5px] font-semibold leading-none tracking-[-0.01em] text-[var(--aurora-ink)]">
                {userName}
              </p>
              <p className="truncate text-[11.5px] leading-none text-[var(--aurora-muted)]">
                {userEmail}
              </p>
            </div>
          </div>
        </DropdownMenuLabel>

        <DropdownMenuSeparator className="mx-0 my-0 h-px bg-[var(--aurora-line)]" />

        {showCompanySwitcher && (
          <>
            <div className="px-3.5 pb-1.5 pt-3">
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--aurora-soft)]">
                Empresa ativa
              </span>
            </div>
            <DropdownMenuRadioGroup
              value={activeCompany?.slug ?? ""}
              onValueChange={handleCompanyChange}
              className="space-y-0.5 px-1.5 pb-2"
            >
              {companies.map((company) => {
                const name = company.trading_name || company.name || company.slug;
                const isActive = company.slug === activeCompany?.slug;
                return (
                  <DropdownMenuRadioItem
                    key={company.slug}
                    value={company.slug}
                    className={cn(
                      "group relative flex cursor-pointer items-center gap-2.5 rounded-[10px] py-2 pl-2.5 pr-2.5 text-[13px] font-medium outline-hidden select-none transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.985] focus:text-[var(--aurora-ink)] [&>span:first-child]:hidden max-md:min-h-11",
                      isActive
                        ? "bg-[var(--aurora-tint)] text-[var(--aurora-deep)] focus:bg-[var(--aurora-tint)] focus:text-[var(--aurora-deep)]"
                        : "text-[var(--aurora-ink)] hover:bg-[var(--aurora-hover)] focus:bg-[var(--aurora-hover)] focus:text-[var(--aurora-ink)]",
                    )}
                  >
                    <Image
                      src={getCompanyLogo(company.slug || company.name)}
                      width={20}
                      height={20}
                      alt=""
                      className="size-5 shrink-0 rounded-full object-cover ring-1 ring-black/[0.06] transition-transform duration-200 ease-out group-hover:scale-110 group-active:scale-90 dark:ring-white/[0.12]"
                    />
                    <span className="min-w-0 flex-1 truncate text-left">{name}</span>
                    <span
                      className="flex size-4 shrink-0 items-center justify-center"
                      aria-hidden="true"
                    >
                      <AnimatePresence initial={false}>
                        {isActive && (
                          <motion.span
                            key="company-check"
                            initial={
                              shouldReduceMotion
                                ? false
                                : { scale: 0.4, opacity: 0, rotate: -20 }
                            }
                            animate={{ scale: 1, opacity: 1, rotate: 0 }}
                            exit={{
                              scale: shouldReduceMotion ? 1 : 0.4,
                              opacity: 0,
                            }}
                            transition={
                              shouldReduceMotion
                                ? { duration: 0 }
                                : {
                                    type: "spring",
                                    stiffness: 520,
                                    damping: 26,
                                    mass: 0.6,
                                  }
                            }
                            className="inline-flex"
                          >
                            <Check
                              className="size-3.5 text-[var(--aurora-deep)]"
                              strokeWidth={2.25}
                            />
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </span>
                  </DropdownMenuRadioItem>
                );
              })}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator className="mx-0 my-0 h-px bg-[var(--aurora-line)]" />
          </>
        )}

        <div className="space-y-0.5 p-1.5">
          <DropdownMenuItem
            asChild
            onSelect={handleNavigate}
            className="group flex cursor-pointer items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-[13px] font-medium text-[var(--aurora-ink)] outline-hidden select-none transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.98] hover:bg-[var(--aurora-hover)] focus:bg-[var(--aurora-hover)] focus:text-[var(--aurora-ink)] max-md:min-h-11"
          >
            <Link href="/configuracoes?tab=perfil">
              <User
                className="size-4 shrink-0 text-[var(--aurora-muted)] transition-[color,transform] duration-150 group-hover:scale-110 group-hover:text-[var(--aurora-deep)]"
                strokeWidth={1.75}
              />
              <span>Meu Perfil</span>
            </Link>
          </DropdownMenuItem>

          <DropdownMenuItem
            asChild
            onSelect={handleNavigate}
            className="group flex cursor-pointer items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-[13px] font-medium text-[var(--aurora-ink)] outline-hidden select-none transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.98] hover:bg-[var(--aurora-hover)] focus:bg-[var(--aurora-hover)] focus:text-[var(--aurora-ink)] max-md:min-h-11"
          >
            <Link href="/configuracoes?tab=geral">
              <Settings
                className="size-4 shrink-0 text-[var(--aurora-muted)] transition-[color,transform] duration-150 group-hover:scale-110 group-hover:text-[var(--aurora-deep)]"
                strokeWidth={1.75}
              />
              <span>Configurações</span>
            </Link>
          </DropdownMenuItem>
        </div>

        <DropdownMenuSeparator className="mx-0 my-0 h-px bg-[var(--aurora-line)]" />

        <div className="space-y-0.5 p-1.5">
          <DropdownMenuItem
            onSelect={handleToggleTheme}
            className="group flex cursor-pointer items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-[13px] font-medium text-[var(--aurora-ink)] outline-hidden select-none transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.98] hover:bg-[var(--aurora-hover)] focus:bg-[var(--aurora-hover)] focus:text-[var(--aurora-ink)] max-md:min-h-11"
          >
            <Moon
              className="size-4 shrink-0 text-[var(--aurora-muted)] transition-[color,transform] duration-150 group-hover:scale-110 group-hover:text-[var(--aurora-deep)] dark:hidden"
              strokeWidth={1.75}
            />
            <Sun
              className="hidden size-4 shrink-0 text-[var(--aurora-muted)] transition-[color,transform] duration-150 group-hover:scale-110 group-hover:text-[var(--aurora-deep)] dark:block"
              strokeWidth={1.75}
            />
            <span className="flex-1">
              <span className="dark:hidden">Modo escuro</span>
              <span className="hidden dark:inline">Modo claro</span>
            </span>
          </DropdownMenuItem>
        </div>

        <DropdownMenuSeparator className="mx-0 my-0 h-px bg-[var(--aurora-line)]" />

        <div className="p-1.5">
          <DropdownMenuItem
            onSelect={handleLogout}
            className="group flex cursor-pointer items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-[13px] font-medium text-[var(--aurora-ink)] outline-hidden select-none transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.98] hover:bg-rose-500/[0.08] focus:bg-rose-500/[0.08] hover:text-rose-600 focus:text-rose-600 dark:hover:bg-rose-500/[0.14] dark:focus:bg-rose-500/[0.14] dark:hover:text-rose-300 dark:focus:text-rose-300 max-md:min-h-11"
          >
            <LogOut
              className="size-4 shrink-0 text-[var(--aurora-muted)] transition-[color,transform] duration-150 group-hover:scale-110 group-hover:text-rose-600 dark:group-hover:text-rose-300"
              strokeWidth={1.75}
            />
            <span>Sair</span>
          </DropdownMenuItem>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
