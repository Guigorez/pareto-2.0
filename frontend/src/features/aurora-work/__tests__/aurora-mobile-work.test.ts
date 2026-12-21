import { describe, expect, it } from "vitest"

import { formatMobileWeekRange } from "../AuroraMyDay.mobile"
import {
  resolveMobileLane,
  shouldStartCardDrag,
} from "../AuroraTasksWorkspace.mobile"

describe("Aurora mobile work helpers", () => {
  it("keeps touch scrolling free by starting pointer drag only for mouse", () => {
    expect(shouldStartCardDrag("mouse")).toBe(true)
    expect(shouldStartCardDrag("touch")).toBe(false)
    expect(shouldStartCardDrag("pen")).toBe(false)
  })

  it("falls back to an available column when the mobile lane disappears", () => {
    const statuses = ["todo", "doing", "done"] as const
    expect(resolveMobileLane("doing", statuses)).toBe("doing")
    expect(resolveMobileLane("waiting", statuses)).toBe("todo")
  })

  it("formats the compact mobile week range across months and years", () => {
    expect(
      formatMobileWeekRange([
        { key: "2026-12-14" },
        { key: "2026-12-15" },
        { key: "2026-12-20" },
      ]),
    ).toBe("14 – 20 dez")

    expect(
      formatMobileWeekRange([
        { key: "2026-12-28" },
        { key: "2027-01-03" },
      ]),
    ).toBe("28 dez – 3 jan 2027")
  })
})
