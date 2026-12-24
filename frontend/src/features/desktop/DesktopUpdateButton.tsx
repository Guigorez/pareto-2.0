"use client";

import { useState } from "react";
import { ArrowDownToLine, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  UpdateDial,
  type UpdateDialState,
} from "@/features/desktop/DesktopUpdateCard";
import { useDesktopUpdate } from "@/features/desktop/use-desktop-update";
import { cn } from "@/lib/utils";

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b095ff]/60";

const buttonShimmerStyle = {
  background:
    "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.34) 50%, transparent 100%)",
};

export function DesktopUpdateButton() {
  const { status, isUpdating, downloadState, applyUpdate } = useDesktopUpdate();
  const [open, setOpen] = useState(false);

  if (!status?.hasUpdate) return null;

  const latestVersion = status.latestVersion;
  const isDownloading = downloadState === "downloading";
  const isReady = downloadState === "ready";
  const isApplying = downloadState === "applying" || isUpdating;
  const isBusy = isDownloading || isApplying;
  const dialState: UpdateDialState = isApplying
    ? "applying"
    : isDownloading
      ? "downloading"
      : isReady
        ? "ready"
        : downloadState === "error"
          ? "error"
          : "idle";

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
            "group relative flex size-8 shrink-0 items-center justify-center rounded-md text-[#c9bfe8] outline-none",
            "transition-[color,background-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
            "hover:bg-white/[0.08] hover:text-white hover:shadow-[0_0_0_1px_rgba(176,149,255,0.16),0_8px_20px_-10px_rgba(176,149,255,0.65)]",
            "motion-safe:active:scale-[0.9] motion-safe:active:duration-75 motion-reduce:transition-none motion-reduce:active:scale-100",
            FOCUS,
          )}
        >
          {dialState === "idle" ? (
            <ArrowDownToLine
              className="size-[17px] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:translate-y-px motion-safe:group-hover:scale-105 motion-reduce:transition-none"
              aria-hidden="true"
            />
          ) : (
            <UpdateDial
              key={dialState}
              state={dialState}
              size={22}
              className="motion-safe:animate-pop-in"
            />
          )}
          {dialState !== "applying" ? (
            <span
              className="pointer-events-none absolute right-1 top-1 flex size-2"
              aria-hidden="true"
            >
              <span className="absolute inline-flex size-full rounded-full bg-emerald-400/55 motion-safe:animate-sonar motion-reduce:hidden" />
              <span className="relative inline-flex size-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.65)] motion-safe:animate-pulse-soft motion-reduce:animate-none" />
            </span>
          ) : null}
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        sideOffset={10}
        className="w-80 rounded-2xl border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] p-4 text-[var(--aurora-ink)] shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="text-[13px] font-semibold tracking-[-0.01em] text-[var(--aurora-ink)]">
              Atualização disponível
            </h2>
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[var(--aurora-tint)] px-2 py-0.5 text-[11px] font-medium text-[var(--aurora-deep)]">
              <span>v{status.currentVersion}</span>
              <span aria-hidden="true">→</span>
              <span>v{latestVersion}</span>
            </span>
          </div>
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl border border-[var(--aurora-line)] bg-[var(--aurora-panel)]">
            <UpdateDial state={dialState} size={36} className="motion-safe:animate-pop-in" />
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
            "group relative mt-4 inline-flex h-9 w-full items-center justify-center overflow-hidden rounded-lg bg-[var(--aurora-purple)] px-3 text-[12.5px] font-semibold text-white outline-none",
            "transition-[filter,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
            "hover:brightness-110 hover:shadow-[0_10px_24px_-12px_rgba(119,83,217,0.85)]",
            "motion-safe:active:scale-[0.98] motion-safe:active:duration-75 motion-reduce:transition-none",
            "disabled:cursor-wait disabled:opacity-70 disabled:hover:brightness-100 disabled:hover:shadow-none disabled:active:scale-100",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aurora-purple)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--aurora-canvas)]",
            "dark:text-[#221a3a]",
          )}
        >
          {isBusy ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 motion-safe:animate-shimmer motion-reduce:hidden"
              style={buttonShimmerStyle}
            />
          ) : null}
          <span className="relative z-10 inline-flex items-center justify-center gap-2">
            {isApplying ? (
              <>
                <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                Reiniciando…
              </>
            ) : isDownloading ? (
              <>
                <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                Baixando em segundo plano…
              </>
            ) : isReady ? (
              <>
                <RotateCcw
                  className="size-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:-rotate-45 motion-reduce:transition-none"
                  aria-hidden="true"
                />
                Reiniciar para atualizar
              </>
            ) : (
              "Baixar e atualizar"
            )}
          </span>
        </button>
      </PopoverContent>
    </Popover>
  );
}
