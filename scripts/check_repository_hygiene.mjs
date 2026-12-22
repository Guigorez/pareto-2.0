#!/usr/bin/env node
/**
 * Fail when local secrets, runtime data, or bloated/forbidden agent artifacts are tracked by Git.
 */

import { execFileSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const MAX_ROOT_AGENTS_BYTES = 2048;

export const FORBIDDEN = [
  /(^|\/)\.env($|\.)/,
  /(^|\/)(evolution_instances|evolution_store|postgres_data)(\/|$)/,
  /(^|\/)uploads(\/|$)/,
  /\.(db|sqlite|sqlite3|dump)$/i,
  /(^|\/)db_dump\.sql$/i,
  /(^|\/)(\.agents|\.codegraph)(\/|$)/,
  /^\.(?:agent|github\/skills|github\/agents)(\/|$)/,
  /^\.codex\/hooks\.json$/,
  /^\.(?:agent|agents|github\/skills)\/.*\.(?:exe|dll|so|dylib)$/i,
  /^(?:DESIGN_SYSTEM\.md|PROJECT\.md|TEST_INFRA\.md|TEST_READY\.md)$/,
  /^frontend\/DESIGN\.md$/,
  /^frontend\/\.claude\/CLAUDE\.md$/,
  /^frontend\/docs\/project_context\.md$/,
];

export function isForbidden(filePath) {
  if (filePath.endsWith(".example")) {
    return false;
  }
  return FORBIDDEN.some((pattern) => pattern.test(filePath));
}

export function checkRootAgentsBudget(root = ROOT) {
  const agentsFile = path.join(root, "AGENTS.md");
  if (!existsSync(agentsFile)) {
    return null;
  }
  const size = statSync(agentsFile).size;
  if (size > MAX_ROOT_AGENTS_BYTES) {
    return (
      `AGENTS.md is ${size} bytes (budget: <= ${MAX_ROOT_AGENTS_BYTES} bytes); ` +
      "move mechanical rules to code/tests/lints instead of prose."
    );
  }
  return null;
}

export function main() {
  const stdout = execFileSync("git", ["ls-files"], {
    cwd: ROOT,
    encoding: "utf8",
  });
  const violations = stdout
    .split(/\r?\n/)
    .filter((filePath) => isForbidden(filePath) && existsSync(path.join(ROOT, filePath)));
  const budgetErr = checkRootAgentsBudget(ROOT);
  if (budgetErr) {
    violations.push(budgetErr);
  }
  if (violations.length > 0) {
    console.log("Repository hygiene violations found:");
    for (const filePath of violations) {
      console.log(`- ${filePath}`);
    }
    return 1;
  }
  console.log("repository hygiene check passed");
  return 0;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  process.exitCode = main();
}
