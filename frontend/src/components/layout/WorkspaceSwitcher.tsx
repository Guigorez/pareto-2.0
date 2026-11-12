"use client";

import Image from "next/image";
import { useUserContext } from "@/context/UserContext";
import { SegmentedControl } from "@/components/ui/segmented-control";

function getCompanyLogo(slugOrName?: string) {
  const name = slugOrName?.toLowerCase() || "";
  return name.includes("animo") ? "/animoshop-logo.png" : "/novooon-logo.png";
}

type WorkspaceSwitcherVariant = "sidebar-expanded" | "sidebar-collapsed" | "mobile";

interface WorkspaceSwitcherProps {
  variant?: WorkspaceSwitcherVariant;
  onNavigate?: () => void;
}

export function WorkspaceSwitcher({
  variant = "sidebar-expanded",
  onNavigate,
}: WorkspaceSwitcherProps) {
  const { companies, activeCompany, handleCompanySwitch } = useUserContext();
  const collapsed = variant === "sidebar-collapsed";
  const mobile = variant === "mobile";

  if (companies.length === 0) return null;

  return (
    <SegmentedControl
      aria-label="Selecionar empresa"
      value={activeCompany?.slug || ""}
      onChange={(slug) => {
        handleCompanySwitch(slug);
        onNavigate?.();
      }}
      items={companies.map((company) => {
        const name = company.trading_name || company.name || company.slug;
        return {
          id: company.slug,
          title: name,
          label: (
            <span className="inline-flex w-full min-w-0 translate-y-[2px] items-center justify-center gap-1.5">
              <Image
                src={getCompanyLogo(company.slug || company.name)}
                width={16}
                height={16}
                alt=""
                className="shrink-0 rounded-full"
              />
              <span className={collapsed ? "sr-only" : "truncate"}>{name}</span>
            </span>
          ),
        };
      })}
      orientation={collapsed ? "vertical" : "horizontal"}
      fullWidth
      size="sm"
      className={collapsed ? "w-9" : mobile ? "h-11" : "h-9"}
      itemClassName={collapsed ? "h-8 w-8 flex-none px-0" : mobile ? "h-10 px-2" : "h-8 justify-center px-1.5"}
    />
  );
}
