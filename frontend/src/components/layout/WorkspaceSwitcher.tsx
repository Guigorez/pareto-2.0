"use client";

import Image from "next/image";
import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useUserContext } from "@/context/UserContext";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { announceCompanyChanged, COMPANY_SWITCH_TOAST_ID } from "@/lib/company-events";
import { cn } from "@/lib/utils";

function getCompanyLogo(slugOrName?: string) {
  const name = slugOrName?.toLowerCase() || "";
  return name.includes("animo") ? "/animoshop-logo.png" : "/novooon-logo.png";
}

type WorkspaceSwitcherVariant = "sidebar-expanded" | "sidebar-collapsed" | "mobile";

interface WorkspaceSwitcherProps {
  variant?: WorkspaceSwitcherVariant;
  onNavigate?: () => void;
}

/**
 * Aurora surface tokens for the company rail. The switcher lives on the dark
 * sidebar in both themes, so colors are explicit instead of theme utilities.
 */
const AURORA_ITEM_IDLE = "text-[#c9c3d8] hover:text-white";
const AURORA_ITEM_SELECTED = "text-white font-semibold";

export function WorkspaceSwitcher({
  variant = "sidebar-expanded",
  onNavigate,
}: WorkspaceSwitcherProps) {
  const { companies, activeCompany, handleCompanySwitch } = useUserContext();
  const queryClient = useQueryClient();
  const [pendingSlug, setPendingSlug] = useState<string | null>(null);
  const shouldReduceMotion = useReducedMotion() ?? false;
  const collapsed = variant === "sidebar-collapsed";
  const mobile = variant === "mobile";

  if (companies.length === 0) return null;

  const handleChange = (slug: string) => {
    const previousSlug = activeCompany?.slug ?? null;
    if (slug === previousSlug) {
      onNavigate?.();
      return;
    }

    const company = companies.find((item) => item.slug === slug);
    const name = company?.trading_name || company?.name || slug;

    setPendingSlug(slug);
    // Cached records/queries belong to the company that is being left behind.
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

    handleCompanySwitch(slug);
    onNavigate?.();
  };

  const pending = pendingSlug !== null && pendingSlug !== activeCompany?.slug;
  const pendingPulse = pending && !shouldReduceMotion;

  return (
    <motion.div
      aria-busy={pending}
      data-company-switcher
      data-pending={pending || undefined}
      initial={false}
      animate={
        pendingPulse
          ? { scale: [1, 0.985, 1], opacity: [1, 0.88, 1] }
          : { scale: 1, opacity: 1 }
      }
      whileTap={shouldReduceMotion || pending ? undefined : { scale: 0.985 }}
      transition={
        pendingPulse
          ? { duration: 1.3, repeat: Infinity, ease: "easeInOut" }
          : { type: "spring", stiffness: 520, damping: 30, mass: 0.7 }
      }
    >
      <SegmentedControl
        aria-label="Selecionar empresa"
        value={activeCompany?.slug || ""}
        onChange={handleChange}
        disabled={pending}
        items={companies.map((company) => {
          const name = company.trading_name || company.name || company.slug;
          return {
            id: company.slug,
            title: name,
            selectedClassName: AURORA_ITEM_SELECTED,
            inactiveClassName: AURORA_ITEM_IDLE,
            indicatorClassName: collapsed
              ? "bg-[#4e4169] ring-white/[0.10] dark:bg-[#44395f]"
              : "bg-[#4e4169] ring-white/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.35)] dark:bg-[#44395f]",
            label: (
              <span className="inline-flex w-full min-w-0 translate-y-[2px] items-center justify-center gap-1.5">
                <Image
                  src={getCompanyLogo(company.slug || company.name)}
                  width={16}
                  height={16}
                  alt=""
                  className="shrink-0 rounded-full ring-1 ring-white/[0.16] transition-transform duration-200 ease-out group-hover:scale-110 group-active:scale-90"
                />
                <span className={collapsed ? "sr-only" : "truncate"}>{name}</span>
              </span>
            ),
          };
        })}
        orientation={collapsed ? "vertical" : "horizontal"}
        fullWidth
        size="sm"
        className={cn(
          "bg-white/[0.06] text-[#aaa4ba] ring-1 ring-inset ring-white/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]",
          "dark:bg-white/[0.05] dark:ring-white/[0.07]",
          collapsed ? "w-9" : mobile ? "h-11" : "h-9",
        )}
        itemClassName={
          collapsed
            ? "h-8 w-8 flex-none px-0 transition-[color,background-color,transform] duration-150 active:scale-95"
            : mobile
              ? "h-10 px-2 transition-[color,background-color,transform] duration-150 active:scale-95"
              : "h-8 justify-center px-1.5 transition-[color,background-color,transform] duration-150 active:scale-95"
        }
      />
    </motion.div>
  );
}
