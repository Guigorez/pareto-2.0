"use client";

import { useEffect, useState } from "react";
import { Minus, X } from "lucide-react";

function invokeWindow(command: string) {
  const native = (window as Window & {
    __TAURI_INTERNALS__?: { invoke: <T>(command: string, args: object) => Promise<T> };
  }).__TAURI_INTERNALS__;
  if (!native) return Promise.reject(new Error("Controles de janela disponíveis apenas no desktop."));
  return native.invoke<boolean>(`plugin:window|${command}`, { label: "main" });
}

/**
 * Windows-style maximize / restore glyph drawn on the same 10px grid so the
 * two states keep identical weight and optical centering.
 */
function MaximizeGlyph({ restored }: { restored: boolean }) {
  if (restored) {
    return (
      <svg viewBox="0 0 10 10" width="10" height="10" fill="none" stroke="currentColor"
        strokeWidth="1" aria-hidden="true">
        <rect x="0.5" y="2.5" width="7" height="7" rx="0.5" />
        <path d="M2.5 2.5V1a.5.5 0 0 1 .5-.5h6a.5.5 0 0 1 .5.5v7a.5.5 0 0 1-.5.5H7.5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 10 10" width="10" height="10" fill="none" stroke="currentColor"
      strokeWidth="1" aria-hidden="true">
      <rect x="0.5" y="0.5" width="9" height="9" rx="0.5" />
    </svg>
  );
}

/**
 * Windows caption buttons.
 *
 * The glyphs are inline SVGs instead of Segoe MDL2 codepoints so they keep the
 * same weight and centering in any OS/font combination — the font fallback used
 * to render stray boxes on machines without the Fluent icon font.
 */
export function WindowControls({ tone = "theme" }: {
  /**
   * Entrance lock screens and the Aurora titlebar paint their own dark frame in
   * both themes, so the caption icons cannot inherit the page foreground there.
   */
  tone?: "theme" | "dark";
}) {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    let active = true;
    const sync = () => void invokeWindow("is_maximized")
      .then(value => { if (active) setMaximized(value); })
      .catch(console.error);
    sync();
    // Maximize, restore and snap all resize the viewport, so this mirrors the
    // native window state without polling.
    window.addEventListener("resize", sync);
    return () => {
      active = false;
      window.removeEventListener("resize", sync);
    };
  }, []);

  const maximizeLabel = maximized ? "Restaurar" : "Maximizar";

  function toggleMaximize() {
    void invokeWindow("toggle_maximize")
      .then(() => invokeWindow("is_maximized"))
      .then(setMaximized)
      .catch(console.error);
  }

  return (
    <div className="pareto-window-bar" data-tone={tone === "dark" ? "dark" : undefined}>
      <div className="pareto-window-controls" role="group" aria-label="Controles da janela">
        <button type="button" className="pareto-win-min" title="Minimizar" aria-label="Minimizar"
          onClick={() => void invokeWindow("minimize").catch(console.error)}>
          <Minus aria-hidden="true" />
        </button>
        <button type="button" className="pareto-win-max" title={maximizeLabel}
          aria-label={maximizeLabel} aria-pressed={maximized}
          data-maximized={maximized ? "true" : undefined} onClick={toggleMaximize}>
          <MaximizeGlyph restored={maximized} />
        </button>
        <button type="button" className="pareto-win-close" title="Fechar janela" aria-label="Fechar janela"
          onClick={() => void invokeWindow("close").catch(console.error)}>
          <X aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
