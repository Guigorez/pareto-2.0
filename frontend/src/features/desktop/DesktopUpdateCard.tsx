"use client";

import { ArrowDownToLine, Check, Loader2, RefreshCw, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { isDesktopRuntime } from "@/features/desktop/runtime";
import { useDesktopUpdate } from "@/features/desktop/use-desktop-update";
import { cn } from "@/lib/utils";

const secondaryButtonClass =
  "inline-flex h-[34px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] px-[13px] text-[13px] font-medium text-[var(--aurora-ink)] shadow-[0_1px_2px_#211e3010] transition-colors outline-none hover:bg-[var(--aurora-hover)] hover:text-[var(--aurora-deep)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)] disabled:cursor-not-allowed disabled:opacity-45";

const primaryButtonClass =
  "inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-[7px] rounded-[9px] bg-[var(--aurora-purple)] px-3.5 text-[13px] font-medium text-[var(--aurora-canvas)] transition-colors outline-none hover:bg-[var(--aurora-deep)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)] disabled:cursor-wait disabled:opacity-45";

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
      className="rounded-2xl border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] p-4 shadow-[0_1px_2px_#211e3010]"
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
            "inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-medium",
            hasUpdate
              ? "bg-[var(--aurora-tint)] text-[var(--aurora-deep)]"
              : "bg-[var(--aurora-mint)] text-[var(--aurora-green)]",
          )}
        >
          {hasUpdate ? (
            <>
              <ArrowDownToLine className="size-3" aria-hidden="true" />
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
        <p className="mt-3 max-h-36 overflow-y-auto whitespace-pre-line rounded-lg border border-[var(--aurora-line)] bg-[var(--aurora-panel)] p-3 text-xs leading-relaxed text-[var(--aurora-muted)]">
          {status.notes}
        </p>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="mt-3 text-xs leading-relaxed text-[var(--aurora-muted)]"
        >
          {error}
        </p>
      ) : null}

      {hasUpdate ? (
        <p
          role="status"
          aria-live="polite"
          className="mt-3 text-[11.5px] leading-relaxed text-[var(--aurora-muted)]"
        >
          {updateStatusMessage}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={isChecking || isBusy}
          onClick={() => void handleCheck()}
          className={secondaryButtonClass}
        >
          {isChecking ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="size-3.5" aria-hidden="true" />
          )}
          Verificar atualizações
        </button>

        {hasUpdate ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleInstall()}
            className={primaryButtonClass}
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
            ) : downloadState === "ready" ? (
              <>
                <RotateCcw className="size-3.5" aria-hidden="true" />
                Reiniciar para atualizar
              </>
            ) : (
              <>
                <ArrowDownToLine className="size-3.5" aria-hidden="true" />
                Baixar e atualizar
              </>
            )}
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
