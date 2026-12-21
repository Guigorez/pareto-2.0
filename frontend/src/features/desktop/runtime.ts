/**
 * Detecção de runtime do Pareto Aurora (desktop Tauri).
 *
 * Módulo isolado para ser importado por componentes de marca sem puxar o
 * workspace desktop inteiro (e sem criar ciclos de import).
 */
export function isDesktopRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}
