"use client";

import { useEffect, useState } from "react";
import { Minus, X } from "lucide-react";

import { cn } from "@/lib/utils";

const captionButtonClass =
  "group relative overflow-hidden outline-none transition-[background-color,color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.95] motion-safe:active:duration-75 motion-reduce:transition-none motion-reduce:active:scale-100";

const captionGlyphClass =
  "relative z-10 grid place-items-center transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:scale-[1.06] motion-safe:group-active:scale-[0.86] motion-reduce:transition-none";

const captionSheenClass =
  "pointer-events-none absolute inset-0 z-0 opacity-0 transition-opacity duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:opacity-100 motion-reduce:transition-none";

const captionSheenStyle = {
  background:
    "linear-gradient(180deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0) 70%)",
};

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
        <button type="button" className={cn("pareto-win-min", captionButtonClass)} title="Minimizar" aria-label="Minimizar"
          onClick={() => void invokeWindow("minimize").catch(console.error)}>
          <span aria-hidden="true" className={captionSheenClass} style={captionSheenStyle} />
          <span aria-hidden="true" className={captionGlyphClass}>
            <Minus aria-hidden="true" />
          </span>
        </button>
        <button type="button" className={cn("pareto-win-max", captionButtonClass)} title={maximizeLabel}
          aria-label={maximizeLabel} aria-pressed={maximized}
          data-maximized={maximized ? "true" : undefined} onClick={toggleMaximize}>
          <span aria-hidden="true" className={captionSheenClass} style={captionSheenStyle} />
          <span aria-hidden="true" className={captionGlyphClass}>
            <span
              key={maximized ? "restore" : "maximize"}
              className="grid place-items-center motion-safe:animate-pop-in"
            >
              <MaximizeGlyph restored={maximized} />
            </span>
          </span>
        </button>
        <button type="button" className={cn("pareto-win-close", captionButtonClass)} title="Fechar janela" aria-label="Fechar janela"
          onClick={() => void invokeWindow("close").catch(console.error)}>
          <span aria-hidden="true" className={captionSheenClass} style={captionSheenStyle} />
          <span aria-hidden="true" className={captionGlyphClass}>
            <X aria-hidden="true" />
          </span>
        </button>
      </div>
    </div>
  );
}
