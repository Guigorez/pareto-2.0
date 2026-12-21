"use client";

import { useEffect, useRef } from "react";
import {
  useSpreadsheetWorkbench,
  type SpreadsheetWorkbenchControls,
} from "./SpreadsheetWorkbenchContext";

/**
 * Recolhe o banner ilustrado enquanto uma conferência de planilha está ativa e
 * devolve o banner ao layout quando a conferência termina.
 *
 * A Mesa de Planilhas continua mandando: se a mesa estiver aberta
 * (`isOpen`), o banner segue recolhido e a restauração fica com
 * `closeWorkbench()` — a pílula da própria mesa segue sendo a saída previsível.
 * O banner só volta sozinho quando foi este hook quem o recolheu.
 */
export function useAuroraBannerConference(
  active: boolean,
): SpreadsheetWorkbenchControls {
  const controls = useSpreadsheetWorkbench();
  const previous = useRef(false);
  const collapsedByHook = useRef(false);
  const { bannerCollapsed, isOpen, toggleBanner } = controls;

  useEffect(() => {
    if (previous.current === active) return;
    previous.current = active;

    if (active) {
      if (!bannerCollapsed) {
        collapsedByHook.current = true;
        toggleBanner();
      }
      return;
    }

    if (!collapsedByHook.current) return;
    collapsedByHook.current = false;
    if (!bannerCollapsed || isOpen) return;
    toggleBanner();
  }, [active, bannerCollapsed, isOpen, toggleBanner]);

  // Trocar de tela não pode deixar o banner recolhido nas outras superfícies.
  useEffect(
    () => () => {
      if (!collapsedByHook.current) return;
      collapsedByHook.current = false;
      toggleBanner();
    },
    [toggleBanner],
  );

  return controls;
}
