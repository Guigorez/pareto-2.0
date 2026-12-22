import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  ROOT,
  checkAll,
} from "../check_architecture_boundaries.mjs";

test("current repo passes boundaries", () => {
  assert.deepEqual(checkAll(ROOT), []);
});

test("rejects frontend db import and ghost library", () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "pareto-boundaries-"));
  try {
    const src = path.join(root, "frontend", "src");
    mkdirSync(src, { recursive: true });
    writeFileSync(
      path.join(src, "bad.ts"),
      'import pg from "pg";\nimport { Box } from "@astryxdesign/core";\nconst x = <a href="/sales/goals/294" />;\n',
      "utf8",
    );
    const violations = checkAll(root);
    assert.equal(violations.length, 3);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
