"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { isDesktopRuntime } from "@/features/desktop/runtime";
import { getApiUrl } from "@/services/api";

const INITIAL_CHECK_DELAY_MS = 3000;
const CHECK_INTERVAL_MS = 30 * 60 * 1000;
const DEBUG_UPDATE_STORAGE_KEY = "pareto_debug_update";
const UPDATE_TOAST_ID = "pareto-app-update";

export type DesktopDownloadState =
  | "idle"
  | "downloading"
  | "ready"
  | "applying"
  | "error";

export interface AppUpdateStatus {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  downloadUrl: string | null;
  notes: string | null;
  publishedAt: string | null;
  sha256?: string | null;
  error: string | null;
}

export interface AppInfo {
  version: string;
  os?: string;
  arch?: string;
  desktopMode?: boolean;
}

export interface UpdateInstallResult {
  filePath: string;
  launched: boolean;
}

export interface BackgroundDownloadResult {
  filePath: string;
}

interface TauriInvoke {
  invoke: <T>(command: string, args?: Record<string, unknown>) => Promise<T>;
}

function getTauriInternals(): TauriInvoke | null {
  if (typeof window === "undefined") return null;
  return (
    (window as Window & { __TAURI_INTERNALS__?: TauriInvoke })
      .__TAURI_INTERNALS__ ?? null
  );
}

function resolveManifestUrl(): string {
  const configured = process.env.NEXT_PUBLIC_DESKTOP_UPDATE_URL?.trim();
  if (configured) return configured;
  return `${getApiUrl().replace(/\/+$/, "")}/desktop/update`;
}

/**
 * Optional local override for visual testing: set
 * `localStorage.pareto_debug_update` to a JSON object shaped like
 * `AppUpdateStatus`. Without it the hook only trusts the native command.
 */
function readDebugStatus(): AppUpdateStatus | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DEBUG_UPDATE_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const value = parsed as Partial<AppUpdateStatus>;
    return {
      currentVersion:
        typeof value.currentVersion === "string" ? value.currentVersion : "0.0.0",
      latestVersion:
        typeof value.latestVersion === "string" ? value.latestVersion : "0.0.0",
      hasUpdate: Boolean(value.hasUpdate),
      downloadUrl: typeof value.downloadUrl === "string" ? value.downloadUrl : null,
      notes: typeof value.notes === "string" ? value.notes : null,
      publishedAt: typeof value.publishedAt === "string" ? value.publishedAt : null,
      sha256: typeof value.sha256 === "string" ? value.sha256 : null,
      error: typeof value.error === "string" ? value.error : null,
    };
  } catch {
    return null;
  }
}

function normalizeVersion(version: string): string {
  return version.trim().replace(/^[vV]/, "");
}

const sessionNotifiedVersions = new Set<string>();

/**
 * Builds a notifier that shows a discreet Sonner toast once per ready version
 * during the session, offering a one-click restart to apply the update.
 */
export function createUpdateNotifier(
  onApply: () => void,
  notifiedVersions: Set<string> = new Set<string>(),
) {
  return (version: string | null | undefined): boolean => {
    if (!version?.trim()) return false;
    const normalized = normalizeVersion(version);
    if (!normalized) return false;
    if (notifiedVersions.has(normalized)) return false;
    notifiedVersions.add(normalized);
    toast.info(`Atualização v${normalized} pronta`, {
      id: UPDATE_TOAST_ID,
      description: "Baixada em segundo plano. Reinicie para aplicar sem instalador.",
      action: {
        label: "Reiniciar para atualizar",
        onClick: onApply,
      },
    });
    return true;
  };
}

/**
 * Downloads and verifies the update in the background without launching an
 * installer, so the user can keep working until they decide to restart.
 */
export async function invokeDownloadUpdateInBackground(
  native: TauriInvoke,
  status: AppUpdateStatus | null,
): Promise<BackgroundDownloadResult> {
  const downloadUrl = status?.downloadUrl?.trim();
  if (!downloadUrl) {
    throw new Error("Nenhum instalador disponível para esta atualização.");
  }
  return native.invoke<BackgroundDownloadResult>("download_update_in_background", {
    downloadUrl,
    version: status?.latestVersion ?? null,
    expectedSha256: status?.sha256 ?? null,
  });
}

/**
 * Applies an update that was already downloaded and checksum-verified in the
 * background, restarting the application without opening a manual installer.
 */
export async function invokeApplyDownloadedUpdate(
  native: TauriInvoke,
  filePath: string,
): Promise<UpdateInstallResult> {
  const trimmedPath = filePath.trim();
  if (!trimmedPath) {
    throw new Error("Arquivo da atualização não encontrado.");
  }
  return native.invoke<UpdateInstallResult>("apply_downloaded_update", {
    filePath: trimmedPath,
  });
}

/**
 * Invokes the legacy native installer command, forwarding the manifest
 * checksum so the Rust side can verify the downloaded binary before launching it.
 */
export async function invokeDownloadAndInstall(
  native: TauriInvoke,
  status: AppUpdateStatus | null,
): Promise<UpdateInstallResult> {
  const downloadUrl = status?.downloadUrl?.trim();
  if (!downloadUrl) {
    throw new Error("Nenhum instalador disponível para esta atualização.");
  }
  return native.invoke<UpdateInstallResult>("download_and_install_update", {
    downloadUrl,
    version: status?.latestVersion ?? null,
    expectedSha256: status?.sha256 ?? null,
  });
}

export interface BackgroundUpdateCallbacks {
  onDownloading?: () => void;
  onReady?: (filePath: string) => void;
  onError?: (message: string) => void;
  onReadyNotify?: (version: string) => void;
}

/**
 * Orchestrates the background download flow: starts the native download and
 * only notifies once the download + checksum verification actually completed.
 */
export async function runBackgroundUpdateDownload(
  native: TauriInvoke,
  status: AppUpdateStatus,
  callbacks: BackgroundUpdateCallbacks = {},
): Promise<string | null> {
  if (!status.hasUpdate || !status.downloadUrl?.trim()) return null;

  callbacks.onDownloading?.();
  try {
    const result = await invokeDownloadUpdateInBackground(native, status);
    const filePath = result?.filePath;
    if (typeof filePath !== "string" || !filePath.trim()) {
      throw new Error("O download da atualização não retornou o arquivo baixado.");
    }
    callbacks.onReady?.(filePath);
    callbacks.onReadyNotify?.(status.latestVersion);
    return filePath;
  } catch (err) {
    callbacks.onError?.(err instanceof Error ? err.message : String(err));
    return null;
  }
}

export function useDesktopUpdate() {
  const [status, setStatus] = useState<AppUpdateStatus | null>(null);
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<Date | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloadState, setDownloadState] = useState<DesktopDownloadState>("idle");
  const [downloadedFilePath, setDownloadedFilePath] = useState<string | null>(null);

  const mountedRef = useRef(false);
  const checkingRef = useRef(false);
  const updatingRef = useRef(false);
  const statusRef = useRef<AppUpdateStatus | null>(null);
  const downloadStateRef = useRef<DesktopDownloadState>("idle");
  const downloadedFilePathRef = useRef<string | null>(null);
  const downloadKeyRef = useRef<string | null>(null);
  const applyUpdateRef = useRef<(() => Promise<UpdateInstallResult | null>) | null>(null);
  const notifierRef = useRef<ReturnType<typeof createUpdateNotifier> | null>(null);

  if (!notifierRef.current) {
    notifierRef.current = createUpdateNotifier(() => {
      void applyUpdateRef.current?.();
    }, sessionNotifiedVersions);
  }

  const setDownloadPhase = useCallback((next: DesktopDownloadState) => {
    downloadStateRef.current = next;
    if (mountedRef.current) setDownloadState(next);
  }, []);

  const startBackgroundDownload = useCallback(
    (current: AppUpdateStatus) => {
      const downloadUrl = current.downloadUrl?.trim();
      if (!current.hasUpdate || !downloadUrl || !current.latestVersion) return;
      if (!isDesktopRuntime()) return;

      const activeState = downloadStateRef.current;
      if (activeState === "downloading" || activeState === "applying") return;

      const native = getTauriInternals();
      if (!native) return;

      const key = `${current.latestVersion}|${downloadUrl}|${current.sha256 ?? ""}`;
      if (
        downloadKeyRef.current === key &&
        (activeState === "ready" || activeState === "error")
      ) {
        return;
      }

      downloadKeyRef.current = key;
      downloadedFilePathRef.current = null;
      if (mountedRef.current) setDownloadedFilePath(null);

      void runBackgroundUpdateDownload(native, current, {
        onDownloading: () => {
          setDownloadPhase("downloading");
        },
        onReady: (filePath) => {
          downloadedFilePathRef.current = filePath;
          if (mountedRef.current) setDownloadedFilePath(filePath);
          setDownloadPhase("ready");
        },
        onError: (message) => {
          downloadKeyRef.current = null;
          setDownloadPhase("error");
          if (mountedRef.current) setError(message);
        },
      });
    },
    [setDownloadPhase],
  );

  const checkNow = useCallback(async (): Promise<AppUpdateStatus | null> => {
    if (!isDesktopRuntime()) return null;

    const debugStatus = readDebugStatus();
    if (debugStatus) {
      statusRef.current = debugStatus;
      setStatus(debugStatus);
      setError(debugStatus.error);
      if (mountedRef.current) setLastCheckedAt(new Date());
      startBackgroundDownload(debugStatus);
      return debugStatus;
    }

    if (checkingRef.current) return statusRef.current;
    const native = getTauriInternals();
    if (!native) return null;

    checkingRef.current = true;
    setIsChecking(true);
    try {
      const result = await native.invoke<AppUpdateStatus>("check_app_update", {
        manifestUrl: resolveManifestUrl(),
      });
      if (!mountedRef.current) return result;
      statusRef.current = result;
      setStatus(result);
      setError(result.error ?? null);
      setLastCheckedAt(new Date());
      startBackgroundDownload(result);
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (mountedRef.current) setError(message);
      return null;
    } finally {
      checkingRef.current = false;
      if (mountedRef.current) setIsChecking(false);
    }
  }, [startBackgroundDownload]);

  const applyUpdate = useCallback(async (): Promise<UpdateInstallResult | null> => {
    if (!isDesktopRuntime()) return null;
    if (updatingRef.current) return null;

    const native = getTauriInternals();
    if (!native) {
      const message = "Atualização disponível apenas no aplicativo desktop.";
      if (mountedRef.current) setError(message);
      throw new Error(message);
    }

    const current = statusRef.current;
    const filePath = downloadedFilePathRef.current;
    if (!filePath && !current?.downloadUrl?.trim()) {
      const message = "Nenhum instalador disponível para esta atualização.";
      if (mountedRef.current) setError(message);
      throw new Error(message);
    }

    updatingRef.current = true;
    if (mountedRef.current) {
      setIsUpdating(true);
      setError(null);
    }
    setDownloadPhase("applying");
    try {
      const result = filePath
        ? await invokeApplyDownloadedUpdate(native, filePath)
        : await invokeDownloadAndInstall(native, current);
      if (!result?.launched) {
        setDownloadPhase(filePath ? "ready" : "idle");
      }
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setDownloadPhase("error");
      if (mountedRef.current) setError(message);
      throw err instanceof Error ? err : new Error(message);
    } finally {
      updatingRef.current = false;
      if (mountedRef.current) setIsUpdating(false);
    }
  }, [setDownloadPhase]);

  // Backwards-compatible alias: existing callers keep working while the UI
  // migrates to the background-download + restart flow.
  const downloadAndInstall = applyUpdate;

  applyUpdateRef.current = applyUpdate;

  useEffect(() => {
    if (downloadState === "ready") {
      notifierRef.current?.(status?.latestVersion ?? null);
    }
  }, [downloadState, status?.latestVersion]);

  useEffect(() => {
    mountedRef.current = true;
    if (!isDesktopRuntime()) {
      return () => {
        mountedRef.current = false;
      };
    }

    const native = getTauriInternals();
    if (native) {
      void native
        .invoke<AppInfo>("get_app_info")
        .then((info) => {
          if (mountedRef.current && info?.version) setAppInfo(info);
        })
        .catch(() => {
          // Native metadata is best-effort; the update check still reports versions.
        });
    }

    const initialTimer = window.setTimeout(() => {
      void checkNow();
    }, INITIAL_CHECK_DELAY_MS);
    const interval = window.setInterval(() => {
      void checkNow();
    }, CHECK_INTERVAL_MS);

    return () => {
      mountedRef.current = false;
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, [checkNow]);

  const currentVersion = status?.currentVersion ?? appInfo?.version ?? null;

  return {
    status,
    appInfo,
    currentVersion,
    lastCheckedAt,
    isChecking,
    isUpdating,
    error,
    downloadState,
    downloadedFilePath,
    checkNow,
    applyUpdate,
    downloadAndInstall,
  };
}
