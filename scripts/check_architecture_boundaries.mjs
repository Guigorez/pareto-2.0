#!/usr/bin/env node
/**
 * Enforce monorepo architectural and security boundaries mechanically.
 *
 * Replaces prose-only rules previously scattered across docs/ARCHITECTURE.md,
 * docs/PARETO_SALES_RECONCILIATION.md, DESIGN_SYSTEM.md, and frontend/docs/.
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const FRONTEND_FORBIDDEN_PATTERNS = [
  [
    "frontend must not import database drivers directly",
    /(?:from\s+["']|require\(\s*["'])(?:pg|postgres|sqlite3|better-sqlite3|mysql2|prisma|@prisma\/client|drizzle-orm)(?:["'/])/,
  ],
  [
    "frontend must not reference DATABASE_URL",
    /\bDATABASE_URL\b/,
  ],
  [
    "frontend must not import backend/ or backend-rust/ directly",
    /(?:from\s+["']|import\s+["'])(?:\.\.\/)+backend(?:-rust)?\//,
  ],
  [
    "frontend must not import uninstalled ghost library @astryxdesign/core",
    /(?:from\s+["']|import\s+["']|require\(\s*["'])@astryxdesign\/core/,
  ],
  [
    "frontend must not link to removed legacy English UI route /sales/goals",
    /(?:href=|router\.push\(|redirect\()\s*["'`]\/sales\/goals(?:\/|["'`?])/,
  ],
];

const DEFAULT_EXCLUDE_PARTS = ["__tests__", "node_modules", "__pycache__"];

function collectFiles(baseDir) {
  const files = [];
  const visit = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        visit(fullPath);
      } else if (entry.isFile()) {
        files.push(fullPath);
      }
    }
  };
  visit(baseDir);
  return files.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

function findMatches(pattern, text) {
  const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
  const globalPattern = new RegExp(pattern.source, flags);
  return [...text.matchAll(globalPattern)];
}

export function scanTree(
  baseDir,
  extensions,
  rules,
  excludeParts = DEFAULT_EXCLUDE_PARTS,
  root = ROOT,
) {
  const violations = [];
  if (!existsSync(baseDir) || !statSync(baseDir).isDirectory()) {
    return violations;
  }
  for (const filePath of collectFiles(baseDir)) {
    const parts = path.relative(root, filePath).split(path.sep);
    if (parts.some((part) => excludeParts.includes(part))) {
      continue;
    }
    if (!extensions.includes(path.extname(filePath).toLowerCase())) {
      continue;
    }
    let text;
    try {
      text = readFileSync(filePath, "utf8");
    } catch {
      continue;
    }
    const rel = path.relative(root, filePath).split(path.sep).join("/");
    for (const [message, pattern] of rules) {
      for (const match of findMatches(pattern, text)) {
        const lineNo = text.slice(0, match.index).split("\n").length;
        violations.push(`${rel}:${lineNo}: ${message}`);
      }
    }
  }
  return violations;
}

export function checkAll(root = ROOT) {
  return scanTree(
    path.join(root, "frontend", "src"),
    [".ts", ".tsx", ".js", ".jsx", ".mjs"],
    FRONTEND_FORBIDDEN_PATTERNS,
    DEFAULT_EXCLUDE_PARTS,
    root,
  );
}

export function main() {
  const violations = checkAll(ROOT);
  if (violations.length > 0) {
    console.log("Architecture boundary violations found:");
    for (const violation of violations) {
      console.log(`- ${violation}`);
    }
    return 1;
  }
  console.log("architecture boundary check passed");
  return 0;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  process.exitCode = main();
}
