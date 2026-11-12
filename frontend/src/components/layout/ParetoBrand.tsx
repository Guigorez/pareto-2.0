import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function ParetoBrand({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <Link
      href="/vendas"
      aria-label="Pareto · Vendas"
      className={cn(
        "inline-flex h-10 min-w-0 items-center gap-1 rounded-md px-1 text-foreground transition-colors hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sidebar-ring",
        collapsed && "w-8 justify-center px-0",
      )}
    >
      <Image
        src="/logos/pareto.svg"
        width={collapsed ? 28 : 39.2}
        height={collapsed ? 28 : 39.2}
        alt=""
        className="shrink-0 dark:brightness-0 dark:invert"
      />
      {!collapsed && (
        <span className="truncate text-[28px] leading-none font-semibold tracking-tight">Pareto</span>
      )}
    </Link>
  );
}
