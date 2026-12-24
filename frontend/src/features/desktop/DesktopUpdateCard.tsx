"use client";

import { useEffect, useState } from "react";
import { ArrowDownToLine, Check, Loader2, RefreshCw, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { isDesktopRuntime } from "@/features/desktop/runtime";
import { useDesktopUpdate } from "@/features/desktop/use-desktop-update";
import { cn } from "@/lib/utils";

export type UpdateDialState =
  | "idle"
  | "downloading"
  | "ready"
  | "applying"
  | "error";

const DIAL_SWEEP_MS: Record<"downloading" | "applying", number> = {
  downloading: 1900,
  applying: 1100,
};

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener?.("change", update);
    return () => query.removeEventListener?.("change", update);
  }, []);

  return reduced;
}

/**
 * GoalDial-style update progress. The background download does not expose a
 * numeric percentage, so the dial communicates the current phase instead: a
 * comet of ticks sweeping the 270° arc while downloading, a full gradient ring
 * once ready, and a calm wave while applying. Reduced motion renders a static,
 * still-legible frame of the same dial.
 */
export function UpdateDial({
  state,
  size = 28,
  className,
}: {
  state: UpdateDialState;
  size?: number;
  className?: string;
}) {
  const reduced = usePrefersReducedMotion();
  const tickCount = size <= 24 ? 18 : 28;
  const animating = !reduced && (state === "downloading" || state === "applying");
  const [head, setHead] = useState(0);

  useEffect(() => {
    if (!animating) return;
    const period = state === "applying" ? DIAL_SWEEP_MS.applying : DIAL_SWEEP_MS.downloading;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const progress = ((now - start) % period) / period;
      setHead(progress * tickCount);
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [animating, state, tickCount]);

  const ticks = Array.from({ length: tickCount }, (_, index) => {
    const gradient = `color-mix(in srgb, var(--aurora-purple) ${
      100 - (index / (tickCount - 1)) * 32
    }%, #ff9166)`;
    const track = "var(--aurora-line)";
    const angle = -135 + (index * 270) / (tickCount - 1);
    const major = index % 4 === 0;
    let stroke = track;
    let opacity = 0.55;

    if (state === "ready") {
      stroke = gradient;
      opacity = 1;
    } else if (state === "error") {
      if (index < Math.round(tickCount * 0.26)) {
        stroke = "color-mix(in srgb, #d64054 72%, var(--aurora-line))";
        opacity = 0.85;
      } else {
        opacity = 0.6;
      }
    } else if (reduced) {
      const lit =
        state === "applying"
          ? tickCount
          : state === "downloading"
            ? Math.round(tickCount * 0.34)
            : Math.round(tickCount * 0.22);
      if (index < lit) {
        stroke = gradient;
        opacity = 0.85;
      }
    } else if (state === "downloading" || state === "applying") {
      const tail = state === "applying" ? tickCount * 0.58 : tickCount * 0.4;
      const distance = (head - index + tickCount) % tickCount;
      const intensity = distance < tail ? 1 - distance / tail : 0;
      if (state === "applying") {
        stroke = gradient;
        opacity = 0.55 + 0.45 * intensity;
      } else if (intensity > 0) {
        stroke = gradient;
        opacity = 0.28 + 0.72 * intensity;
      }
    } else if (index < Math.round(tickCount * 0.22)) {
      stroke = gradient;
      opacity = 0.72;
    }

    return (
      <path
        key={index}
        transform={`rotate(${angle} 24 24)`}
        d={major ? "M24 4V10" : "M24 4V8"}
        stroke={stroke}
        strokeWidth={tickCount === 18 ? 2.6 : 2}
        strokeLinecap="round"
        opacity={opacity}
        style={
          animating
            ? undefined
            : { transition: "stroke 260ms ease, opacity 260ms ease" }
        }
      />
    );
  });

  return (
    <span
      aria-hidden="true"
      className={cn("pointer-events-none relative inline-grid shrink-0 place-items-center", className)}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 48 48"
        width={size}
        height={size}
        fill="none"
        className="overflow-visible"
        style={
          state === "ready"
            ? {
                filter:
                  "drop-shadow(0 0 5px color-mix(in srgb, var(--aurora-purple) 45%, transparent))",
              }
            : undefined
        }
      >
        {ticks}
      </svg>
    </span>
  );
}

const secondaryButtonClass =
  "group inline-flex h-[34px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] px-[13px] text-[13px] font-medium text-[var(--aurora-ink)] shadow-[0_1px_2px_#211e3010] outline-none transition-[background-color,color,border-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--aurora-hover)] hover:text-[var(--aurora-deep)] hover:shadow-[0_4px_12px_-6px_rgba(33,30,48,0.28)] motion-safe:active:scale-[0.97] motion-safe:active:duration-75 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:shadow-[0_1px_2px_#211e3010] disabled:hover:bg-[var(--aurora-canvas)] disabled:hover:text-[var(--aurora-ink)] disabled:active:scale-100";

const primaryButtonClass =
  "group relative inline-flex h-9 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-[9px] bg-[var(--aurora-purple)] px-3.5 text-[13px] font-medium text-[var(--aurora-canvas)] outline-none transition-[transform,filter,background-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:brightness-105 hover:shadow-[0_10px_24px_-12px_rgba(119,83,217,0.8)] motion-safe:active:scale-[0.97] motion-safe:active:duration-75 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)] disabled:cursor-wait disabled:opacity-45 disabled:hover:brightness-100 disabled:hover:shadow-none disabled:active:scale-100";

const shimmerStyle = {
  background:
    "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.34) 50%, transparent 100%)",
};

export function DesktopUpdateCard() {
  if (!isDesktopRuntime()) return null;
  return <DesktopUpdateCardContent />;
}

function DesktopUpdateCardContent() {
  const {
    status,
    currentVersion,
    lastCheckedAt,
    isChecking,
    isUpdating,
    error,
    downloadState,
    checkNow,
    applyUpdate,
  } = useDesktopUpdate();

  const hasUpdate = Boolean(status?.hasUpdate && status.latestVersion);
  const installedVersion = currentVersion ?? status?.currentVersion ?? null;
  const latestVersion = status?.latestVersion ?? "";
  const isDownloading = downloadState === "downloading";
  const isApplying = downloadState === "applying" || isUpdating;
  const isBusy = isDownloading || isApplying;
  const dialState: UpdateDialState = isApplying
    ? "applying"
    : isDownloading
      ? "downloading"
      : downloadState === "ready"
        ? "ready"
        : downloadState === "error"
          ? "error"
          : "idle";

  const updateStatusMessage = isDownloading
    ? `Baixando v${latestVersion} em segundo plano…`
    : downloadState === "ready"
      ? `v${latestVersion} pronta para instalar`
      : isApplying
        ? `Reiniciando para aplicar v${latestVersion}…`
        : downloadState === "error"
          ? "Não foi possível baixar a atualização em segundo plano. Tente novamente."
          : `Preparando atualização v${latestVersion} em segundo plano…`;

  async function handleCheck() {
    const result = await checkNow();
    if (!result) return;
    if (result.error) {
      toast.error("Não foi possível verificar atualizações", {
        description: result.error,
      });
      return;
    }
    if (!result.hasUpdate) {
      toast.success("Pareto Aurora está atualizado");
    }
  }

  async function handleInstall() {
    try {
      const result = await applyUpdate();
      if (result?.launched) {
        toast.success("Atualização iniciada", {
          description:
            "O aplicativo fechará automaticamente para concluir a atualização.",
        });
      }
    } catch (err) {
      toast.error("Não foi possível atualizar", {
        description:
          err instanceof Error ? err.message : "Tente novamente em instantes.",
      });
    }
  }

  return (
    <section
      aria-label="Atualizações do aplicativo"
      className="rounded-2xl border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] p-4 shadow-[0_1px_2px_#211e3010] motion-safe:animate-enter-smooth"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold leading-tight tracking-[-0.02em] text-[var(--aurora-ink)]">
            Atualizações do aplicativo
          </h3>
          <p className="mt-1 text-[12.5px] text-[var(--aurora-muted)]">
            Pareto Aurora v{installedVersion ?? "—"}
          </p>
        </div>

        <span
          className={cn(
            "inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
            hasUpdate
              ? "bg-[var(--aurora-tint)] text-[var(--aurora-deep)]"
              : "bg-[var(--aurora-mint)] text-[var(--aurora-green)]",
          )}
        >
          {hasUpdate ? (
            <>
              <span className="relative grid size-3 shrink-0 place-items-center" aria-hidden="true">
                <span className="absolute inline-flex size-2.5 rounded-full bg-[var(--aurora-purple)]/35 motion-safe:animate-sonar motion-reduce:hidden" />
                <ArrowDownToLine className="relative size-3" />
              </span>
              Nova versão v{latestVersion} disponível
            </>
          ) : (
            <>
              <Check className="size-3" aria-hidden="true" />
              Atualizado
            </>
          )}
        </span>
      </div>

      {hasUpdate && status?.notes ? (
        <p className="mt-3 max-h-36 overflow-y-auto whitespace-pre-line rounded-lg border border-[var(--aurora-line)] bg-[var(--aurora-panel)] p-3 text-xs leading-relaxed text-[var(--aurora-muted)] motion-safe:animate-enter-smooth">
          {status.notes}
        </p>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="mt-3 text-xs leading-relaxed text-[var(--aurora-muted)] motion-safe:animate-enter-smooth"
        >
          {error}
        </p>
      ) : null}

      {hasUpdate ? (
        <div className="mt-3 flex items-center gap-2.5">
          <UpdateDial state={dialState} size={30} />
          <p
            role="status"
            aria-live="polite"
            className="min-w-0 text-[11.5px] leading-relaxed text-[var(--aurora-muted)]"
          >
            {updateStatusMessage}
          </p>
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={isChecking || isBusy}
          onClick={() => void handleCheck()}
          className={secondaryButtonClass}
        >
          <span className="inline-flex items-center justify-center gap-1.5">
            {isChecking ? (
              <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : (
              <RefreshCw
                className="size-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:rotate-45 motion-reduce:transition-none"
                aria-hidden="true"
              />
            )}
            Verificar atualizações
          </span>
        </button>

        {hasUpdate ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleInstall()}
            className={primaryButtonClass}
          >
            {isBusy ? (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 motion-safe:animate-shimmer motion-reduce:hidden"
                style={shimmerStyle}
              />
            ) : null}
            <span className="relative z-10 inline-flex items-center justify-center gap-[7px]">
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
              ) : downloadState === "ready" ? (
                <>
                  <RotateCcw
                    className="size-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:-rotate-45 motion-reduce:transition-none"
                    aria-hidden="true"
                  />
                  Reiniciar para atualizar
                </>
              ) : (
                <>
                  <ArrowDownToLine
                    className="size-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:translate-y-0.5 motion-reduce:transition-none"
                    aria-hidden="true"
                  />
                  Baixar e atualizar
                </>
              )}
            </span>
          </button>
        ) : null}
      </div>

      {lastCheckedAt ? (
        <p className="mt-3 text-[11.5px] text-[var(--aurora-soft)]">
          Última verificação às{" "}
          {lastCheckedAt.toLocaleTimeString("pt-BR", {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </p>
      ) : null}
    </section>
  );
}
