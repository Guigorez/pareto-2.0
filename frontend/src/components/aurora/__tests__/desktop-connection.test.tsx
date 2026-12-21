import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { startDesktopConnection } from "../DesktopConnection";

vi.mock("sonner", () => ({
  toast: {
    warning: vi.fn(),
    success: vi.fn(),
    dismiss: vi.fn(),
  },
}));

type Listener = (event: Event) => void;

type FakeWindow = {
  __TAURI_INTERNALS__: Record<string, never>;
  location: { origin: string };
  setTimeout: (handler: () => void, timeout?: number) => number;
  clearTimeout: (id: number) => void;
  addEventListener: (type: string, listener: Listener) => void;
  removeEventListener: (type: string, listener: Listener) => void;
  dispatchEvent: (event: Event) => boolean;
};

function createFakeWindow() {
  const listeners = new Map<string, Set<Listener>>();
  const dispatched: Array<{ type: string; detail?: unknown }> = [];
  const win: FakeWindow = {
    __TAURI_INTERNALS__: {},
    location: { origin: "http://localhost" },
    setTimeout: (handler, timeout) =>
      globalThis.setTimeout(handler, timeout) as unknown as number,
    clearTimeout: (id) => globalThis.clearTimeout(id),
    addEventListener: (type, listener) => {
      const set = listeners.get(type) ?? new Set<Listener>();
      set.add(listener);
      listeners.set(type, set);
    },
    removeEventListener: (type, listener) => {
      listeners.get(type)?.delete(listener);
    },
    dispatchEvent: (event) => {
      dispatched.push({ type: event.type, detail: (event as CustomEvent).detail });
      listeners.get(event.type)?.forEach((listener) => listener(event));
      return true;
    },
  };
  return { win, dispatched, listeners };
}

function createFakeDocument() {
  const listeners = new Map<string, Set<Listener>>();
  return {
    visibilityState: "visible" as DocumentVisibilityState,
    addEventListener: (type: string, listener: Listener) => {
      const set = listeners.get(type) ?? new Set<Listener>();
      set.add(listener);
      listeners.set(type, set);
    },
    removeEventListener: (type: string, listener: Listener) => {
      listeners.get(type)?.delete(listener);
    },
  };
}

const okResponse = () =>
  ({
    ok: true,
    json: async () => ({ status: "ok" }),
  }) as unknown as Response;

function failedProbe(): Promise<Response> {
  return Promise.reject(new Error("network error"));
}

describe("DesktopConnection", () => {
  let cleanup: (() => void) | undefined;
  let fetchMock: ReturnType<typeof vi.fn>;
  let dispatched: Array<{ type: string; detail?: unknown }>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    const fakeWindow = createFakeWindow();
    dispatched = fakeWindow.dispatched;
    vi.stubGlobal("window", fakeWindow.win);
    vi.stubGlobal("document", createFakeDocument());
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("não exibe alerta após uma falha transitória seguida de sucesso", async () => {
    fetchMock
      .mockImplementationOnce(failedProbe)
      .mockImplementationOnce(() => Promise.resolve(okResponse()));

    cleanup = startDesktopConnection();
    await vi.advanceTimersByTimeAsync(0);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(toast.warning).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(dispatched.some((event) => (event.detail as { status?: string })?.status === "offline")).toBe(false);

    await vi.advanceTimersByTimeAsync(2000);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(toast.warning).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(dispatched.at(-1)?.detail).toEqual({ status: "online" });
  });

  it("exibe aviso após duas falhas consecutivas e confirma a recuperação", async () => {
    fetchMock.mockImplementation(failedProbe);

    cleanup = startDesktopConnection();
    await vi.advanceTimersByTimeAsync(0);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(toast.warning).not.toHaveBeenCalled();
    expect(dispatched.at(-1)?.detail).toEqual({ status: "reconnecting" });

    await vi.advanceTimersByTimeAsync(2000);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(toast.warning).toHaveBeenCalledTimes(1);
    expect(toast.warning).toHaveBeenCalledWith(
      "Não foi possível conectar ao servidor",
      expect.objectContaining({ id: "aurora-api-unavailable" }),
    );
    expect(dispatched.at(-1)?.detail).toEqual({ status: "offline" });

    fetchMock.mockImplementation(() => Promise.resolve(okResponse()));
    await vi.advanceTimersByTimeAsync(15000);

    expect(toast.dismiss).toHaveBeenCalledWith("aurora-api-unavailable");
    expect(toast.success).toHaveBeenCalledWith("Conexão restabelecida", { duration: 3000 });
    expect(dispatched.at(-1)?.detail).toEqual({ status: "online" });
  });
});
