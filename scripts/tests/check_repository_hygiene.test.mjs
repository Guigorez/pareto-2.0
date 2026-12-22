import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  MAX_ROOT_AGENTS_BYTES,
  checkRootAgentsBudget,
  isForbidden,
} from "../check_repository_hygiene.mjs";

test("rejects binaries in skill dirs", () => {
  assert.equal(
    isForbidden(".github/skills/impeccable/scripts/bin/windows-x64/impeccable.exe"),
    true,
  );
  assert.equal(isForbidden(".agent/skills/foo/tool.dll"), true);
});

test("rejects duplicate or ghost agent docs", () => {
  assert.equal(isForbidden("frontend/DESIGN.md"), true);
  assert.equal(isForbidden("frontend/.claude/CLAUDE.md"), true);
  assert.equal(isForbidden("frontend/docs/project_context.md"), true);
});

test("allows env example", () => {
  assert.equal(isForbidden(".env.example"), false);
  assert.equal(isForbidden("backend-rust/.env.example"), false);
});

test("root agents budget", () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "pareto-hygiene-"));
  try {
    writeFileSync(path.join(root, "AGENTS.md"), "x".repeat(MAX_ROOT_AGENTS_BYTES + 1), "utf8");
    assert.notEqual(checkRootAgentsBudget(root), null);
    writeFileSync(path.join(root, "AGENTS.md"), "x".repeat(100), "utf8");
    assert.equal(checkRootAgentsBudget(root), null);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
