"use client";

import { useState } from "react";
import { ArrowDownToLine, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useDesktopUpdate } from "@/features/desktop/use-desktop-update";
import { cn } from "@/lib/utils";

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b095ff]/60";

export function DesktopUpdateButton() {
  const { status, isUpdating, downloadState, applyUpdate } = useDesktopUpdate();
  const [open, setOpen] = useState(false);

  if (!status?.hasUpdate) return null;

  const latestVersion = status.latestVersion;
  const isDownloading = downloadState === "downloading";
  const isReady = downloadState === "ready";
  const isApplying = downloadState === "applying" || isUpdating;
  const isBusy = isDownloading || isApplying;

  const statusMessage = isDownloading
    ? `Baixando v${latestVersion} em segundo plano…`
    : isReady
      ? "A atualização já foi baixada. O Pareto Aurora será fechado, atualizado silenciosamente e reaberto em segundos."
      : isApplying
        ? "Reiniciando o Pareto Aurora para aplicar a atualização…"
        : downloadState === "error"
          ? "Não foi possível baixar a atualização em segundo plano. Tente novamente."
          : "A atualização será baixada em segundo plano. Você pode continuar trabalhando normalmente.";

  async function handleInstall() {
    try {
      const result = await applyUpdate();
      if (result?.launched) {
        setOpen(false);
        toast.success("Atualização iniciada", {
          description:
            "O aplicativo fechará automaticamente para concluir a atualização.",
        });
      }
    } catch (err) {
      toast.error("Não foi possível atualizar", {
        description:
          err instanceof Error
            ? err.message
            : "Tente novamente em instantes.",
      });
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title={`Atualização disponível: v${status.currentVersion} → v${latestVersion}`}
          aria-label={`Atualização disponível: v${status.currentVersion} para v${latestVersion}`}
          className={cn(
            "relative flex size-8 shrink-0 items-center justify-center rounded-md text-[#c9bfe8] transition-colors hover:bg-white/[0.08] hover:text-white",
            FOCUS,
          )}
        >
          <ArrowDownToLine className="size-[17px]" aria-hidden="true" />
          <span
            className="pointer-events-none absolute right-1 top-1 flex size-2"
            aria-hidden="true"
          >
            <span className="absolute inline-flex size-full rounded-full bg-emerald-400/60 motion-safe:animate-ping motion-reduce:hidden" />
            <span className="relative inline-flex size-2 rounded-full bg-emerald-400 motion-safe:animate-pulse motion-reduce:animate-none" />
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        sideOffset={10}
        className="w-80 rounded-2xl border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] p-4 text-[var(--aurora-ink)] shadow-xl"
      >
        <div className="flex flex-col gap-1">
          <h2 className="text-[13px] font-semibold tracking-[-0.01em] text-[var(--aurora-ink)]">
            Atualização disponível
          </h2>
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[var(--aurora-tint)] px-2 py-0.5 text-[11px] font-medium text-[var(--aurora-deep)]">
            <span>v{status.currentVersion}</span>
            <span aria-hidden="true">→</span>
            <span>v{latestVersion}</span>
          </span>
        </div>

        {status.notes ? (
          <p className="mt-3 max-h-36 overflow-y-auto whitespace-pre-line text-xs leading-relaxed text-[var(--aurora-muted)]">
            {status.notes}
          </p>
        ) : (
          <p className="mt-3 text-xs leading-relaxed text-[var(--aurora-muted)]">
            A atualização será baixada em segundo plano. Você pode continuar
            trabalhando normalmente.
          </p>
        )}

        <p
          role="status"
          aria-live="polite"
          className="mt-3 text-[11.5px] leading-relaxed text-[var(--aurora-muted)]"
        >
          {statusMessage}
        </p>

        <button
          type="button"
          disabled={isBusy}
          onClick={() => void handleInstall()}
          className={cn(
            "mt-4 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-[var(--aurora-purple)] px-3 text-[12.5px] font-semibold text-white transition-[filter] hover:brightness-110 disabled:cursor-wait disabled:opacity-70 disabled:hover:brightness-100 dark:text-[#221a3a]",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aurora-purple)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--aurora-canvas)]",
          )}
        >
          {isApplying ? (
            <>
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              Reiniciando…
            </>
          ) : isDownloading ? (
            <>
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              Baixando em segundo plano…
            </>
          ) : isReady ? (
            <>
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Reiniciar para atualizar
            </>
          ) : (
            "Baixar e atualizar"
          )}
        </button>
      </PopoverContent>
    </Popover>
  );
}
