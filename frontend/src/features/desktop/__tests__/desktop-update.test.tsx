import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  toastInfo: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  useDesktopUpdate: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: {
    info: mocks.toastInfo,
    success: mocks.toastSuccess,
    error: mocks.toastError,
  },
}));

vi.mock("@/features/desktop/use-desktop-update", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../use-desktop-update")>();
  return {
    ...actual,
    useDesktopUpdate: mocks.useDesktopUpdate,
  };
});

import { DesktopUpdateCard } from "../DesktopUpdateCard";
import {
  createUpdateNotifier,
  invokeApplyDownloadedUpdate,
  invokeDownloadAndInstall,
  runBackgroundUpdateDownload,
  type AppUpdateStatus,
} from "../use-desktop-update";

const readyStatus: AppUpdateStatus = {
  currentVersion: "0.1.0",
  latestVersion: "0.2.0",
  hasUpdate: true,
  downloadUrl: "https://updates.pareto.example/pareto-0.2.0.exe",
  notes: "Correções e melhorias.",
  publishedAt: "2026-12-20T12:00:00Z",
  sha256: "a".repeat(64),
  error: null,
};

const downloadedPath = "C:/temp/pareto-update-0.2.0.exe";

function mockDesktopHook(overrides: Record<string, unknown> = {}) {
  mocks.useDesktopUpdate.mockReturnValue({
    status: null,
    appInfo: { version: "0.2.0" },
    currentVersion: "0.2.0",
    lastCheckedAt: null,
    isChecking: false,
    isUpdating: false,
    error: null,
    downloadState: "idle",
    downloadedFilePath: null,
    checkNow: vi.fn(),
    applyUpdate: vi.fn(),
    downloadAndInstall: vi.fn(),
    ...overrides,
  });
}

function createNative(invoke: ReturnType<typeof vi.fn>) {
  return { invoke } as unknown as Parameters<typeof invokeApplyDownloadedUpdate>[0];
}

describe("download automático em segundo plano", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("inicia download_update_in_background com expectedSha256 e só notifica ao concluir", async () => {
    let resolveDownload!: (value: { filePath: string }) => void;
    const invoke = vi.fn((command: string) => {
      if (command === "download_update_in_background") {
        return new Promise<{ filePath: string }>((resolve) => {
          resolveDownload = resolve;
        });
      }
      return Promise.resolve({ filePath: downloadedPath, launched: true });
    });
    const native = createNative(invoke);
    const notifiedVersions = new Set<string>();
    let readyFilePath: string | null = null;
    const notify = createUpdateNotifier(() => {
      void invokeApplyDownloadedUpdate(native, readyFilePath ?? "");
    }, notifiedVersions);
    const onDownloading = vi.fn();
    const onReady = vi.fn();

    const flow = runBackgroundUpdateDownload(native, readyStatus, {
      onDownloading,
      onReady: (filePath) => {
        readyFilePath = filePath;
        onReady(filePath);
      },
      onReadyNotify: (version) => {
        notify(version);
      },
    });

    expect(onDownloading).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith("download_update_in_background", {
      downloadUrl: readyStatus.downloadUrl,
      version: "0.2.0",
      expectedSha256: readyStatus.sha256,
    });
    expect(onReady).not.toHaveBeenCalled();
    expect(mocks.toastInfo).not.toHaveBeenCalled();

    resolveDownload({ filePath: downloadedPath });
    await expect(flow).resolves.toBe(downloadedPath);

    expect(onReady).toHaveBeenCalledWith(downloadedPath);
    expect(mocks.toastInfo).toHaveBeenCalledTimes(1);
    expect(mocks.toastInfo).toHaveBeenCalledWith(
      "Atualização v0.2.0 pronta",
      expect.objectContaining({
        id: "pareto-app-update",
        description: "Baixada em segundo plano. Reinicie para aplicar sem instalador.",
        action: expect.objectContaining({ label: "Reiniciar para atualizar" }),
      }),
    );

    const options = mocks.toastInfo.mock.calls[0][1] as {
      action: { onClick: () => void };
    };
    options.action.onClick();
    await Promise.resolve();

    expect(invoke).toHaveBeenCalledWith("apply_downloaded_update", {
      filePath: downloadedPath,
    });
  });

  it("não baixa nem notifica quando não há atualização disponível", async () => {
    const invoke = vi.fn();
    const native = createNative(invoke);
    const onDownloading = vi.fn();

    await expect(
      runBackgroundUpdateDownload(
        native,
        { ...readyStatus, hasUpdate: false },
        { onDownloading },
      ),
    ).resolves.toBeNull();
    await expect(
      runBackgroundUpdateDownload(
        native,
        { ...readyStatus, downloadUrl: null },
        { onDownloading },
      ),
    ).resolves.toBeNull();

    expect(invoke).not.toHaveBeenCalled();
    expect(onDownloading).not.toHaveBeenCalled();
    expect(mocks.toastInfo).not.toHaveBeenCalled();
  });

  it("não notifica de novo a mesma versão pronta e envia expectedSha256 no fallback", async () => {
    const invoke = vi.fn().mockResolvedValue({
      filePath: downloadedPath,
      launched: true,
    });
    const native = createNative(invoke);
    const notify = createUpdateNotifier(() => {});

    expect(notify("0.2.0")).toBe(true);
    expect(notify("v0.2.0")).toBe(false);
    expect(notify("")).toBe(false);
    expect(mocks.toastInfo).toHaveBeenCalledTimes(1);

    await invokeDownloadAndInstall(native, readyStatus);

    expect(invoke).toHaveBeenCalledWith("download_and_install_update", {
      downloadUrl: readyStatus.downloadUrl,
      version: "0.2.0",
      expectedSha256: readyStatus.sha256,
    });

    expect(notify("0.3.0")).toBe(true);
    expect(mocks.toastInfo).toHaveBeenCalledTimes(2);
  });
});

describe("DesktopUpdateCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDesktopHook();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renderiza a versão instalada e o botão de verificação no modo desktop", () => {
    vi.stubGlobal("window", {
      __TAURI_INTERNALS__: { invoke: vi.fn() },
    });

    const html = renderToStaticMarkup(<DesktopUpdateCard />);

    expect(html).toContain("Pareto Aurora v0.2.0");
    expect(html).toContain("Verificar atualizações");
    expect(html).toContain("Atualizado");
  });

  it("mostra o download em segundo plano quando há update", () => {
    vi.stubGlobal("window", {
      __TAURI_INTERNALS__: { invoke: vi.fn() },
    });
    mockDesktopHook({
      status: readyStatus,
      currentVersion: "0.1.0",
      downloadState: "downloading",
    });

    const html = renderToStaticMarkup(<DesktopUpdateCard />);

    expect(html).toContain("Pareto Aurora v0.1.0");
    expect(html).toContain("Nova versão v0.2.0 disponível");
    expect(html).toContain("Baixando v0.2.0 em segundo plano…");
    expect(html).not.toContain("Reiniciar para atualizar");
  });

  it("exibe estado pronto e o botão Reiniciar para atualizar", () => {
    vi.stubGlobal("window", {
      __TAURI_INTERNALS__: { invoke: vi.fn() },
    });
    mockDesktopHook({
      status: readyStatus,
      currentVersion: "0.1.0",
      downloadState: "ready",
      downloadedFilePath: downloadedPath,
      applyUpdate: vi.fn(),
    });

    const html = renderToStaticMarkup(<DesktopUpdateCard />);

    expect(html).toContain("Pareto Aurora v0.1.0");
    expect(html).toContain("Nova versão v0.2.0 disponível");
    expect(html).toContain("Correções e melhorias.");
    expect(html).toContain("v0.2.0 pronta para instalar");
    expect(html).toContain("Reiniciar para atualizar");
    expect(html).not.toContain("Baixar e atualizar");
  });

  it("retorna null fora do runtime desktop", () => {
    expect(renderToStaticMarkup(<DesktopUpdateCard />)).toBe("");

    vi.stubGlobal("window", {});
    expect(renderToStaticMarkup(<DesktopUpdateCard />)).toBe("");
  });
});
