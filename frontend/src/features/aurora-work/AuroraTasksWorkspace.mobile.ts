import type { AuroraTaskStatus } from "./types"

/**
 * Pointer drag is mouse-only. Touch devices use the card action menu so a
 * vertical scroll gesture is never captured or cancelled mid-scroll.
 */
export function shouldStartCardDrag(pointerType: string): boolean {
  return pointerType === "mouse"
}

/** Keeps the mobile single-column board on a status that still exists. */
export function resolveMobileLane(
  status: AuroraTaskStatus,
  statuses: readonly AuroraTaskStatus[],
): AuroraTaskStatus {
  if (statuses.includes(status)) return status
  return statuses[0] ?? "todo"
}
