"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

/**
 * Estado compartilhado da Mesa de Planilhas.
 *
 * A mesa ocupa a largura útil: ao abrir, o banner ilustrado e o painel de chat
 * recolhem temporariamente. As pílulas da própria mesa chamam `toggleBanner` /
 * `toggleChat` para devolver cada um deles. Ao fechar, o layout volta ao normal.
 */
export interface SpreadsheetWorkbenchControls {
  /** A mesa está aberta/expandida. */
  isOpen: boolean;
  /** O banner superior foi recolhido para dar largura à conferência. */
  bannerCollapsed: boolean;
  /** O chat lateral foi recolhido para dar largura à conferência. */
  chatCollapsed: boolean;
  /** Abre a mesa e recolhe banner + chat (reversível). */
  openWorkbench: () => void;
  /** Fecha a mesa e devolve banner + chat ao layout normal. */
  closeWorkbench: () => void;
  /** Alterna o banner entre recolhido e visível, sem fechar a mesa. */
  toggleBanner: () => void;
  /** Alterna o chat entre recolhido e visível, sem fechar a mesa. */
  toggleChat: () => void;
}

const SpreadsheetWorkbenchContext = createContext<SpreadsheetWorkbenchControls | null>(null);

export function SpreadsheetWorkbenchProvider({
  children,
  defaultOpen = false,
}: {
  children: ReactNode;
  /** Útil em testes e em telas que abrem a mesa por deep link. */
  defaultOpen?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [bannerCollapsed, setBannerCollapsed] = useState(defaultOpen);
  const [chatCollapsed, setChatCollapsed] = useState(defaultOpen);

  const openWorkbench = useCallback(() => {
    setIsOpen(true);
    setBannerCollapsed(true);
    setChatCollapsed(true);
  }, []);

  const closeWorkbench = useCallback(() => {
    setIsOpen(false);
    setBannerCollapsed(false);
    setChatCollapsed(false);
  }, []);

  const toggleBanner = useCallback(() => {
    setBannerCollapsed((collapsed) => !collapsed);
  }, []);

  const toggleChat = useCallback(() => {
    setChatCollapsed((collapsed) => !collapsed);
  }, []);

  const value = useMemo<SpreadsheetWorkbenchControls>(
    () => ({
      isOpen,
      bannerCollapsed,
      chatCollapsed,
      openWorkbench,
      closeWorkbench,
      toggleBanner,
      toggleChat,
    }),
    [isOpen, bannerCollapsed, chatCollapsed, openWorkbench, closeWorkbench, toggleBanner, toggleChat],
  );

  return (
    <SpreadsheetWorkbenchContext.Provider value={value}>
      {children}
    </SpreadsheetWorkbenchContext.Provider>
  );
}

/**
 * Lê os controles da Mesa sem exigir o provider.
 *
 * Útil para componentes reutilizáveis (banners, cabeçalhos) que também rodam
 * em testes isolados ou fora do layout principal: devolve `null` em vez de
 * lançar, e o consumidor decide o comportamento padrão.
 */
export function useOptionalSpreadsheetWorkbench(): SpreadsheetWorkbenchControls | null {
  return useContext(SpreadsheetWorkbenchContext);
}

/** Lê os controles da Mesa. Só pode ser usado dentro do provider. */
export function useSpreadsheetWorkbench(): SpreadsheetWorkbenchControls {
  const controls = useContext(SpreadsheetWorkbenchContext);
  if (!controls) {
    throw new Error(
      "useSpreadsheetWorkbench precisa estar dentro de <SpreadsheetWorkbenchProvider>.",
    );
  }
  return controls;
}
