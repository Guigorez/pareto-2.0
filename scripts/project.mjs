#!/usr/bin/env node
/** Cross-platform project commands for the Pareto monorepo. */

import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const BACKEND_RUST = path.join(ROOT, "backend-rust");
export const FRONTEND = path.join(ROOT, "frontend");

export function executable(name) {
  if (process.platform === "win32" && name === "npm") {
    return "npm.cmd";
  }
  return name;
}

export function run(command, cwd) {
  console.log(`\n[${path.basename(cwd)}] ${command.join(" ")}`);
  const result = spawnSync(command[0], command.slice(1), {
    cwd,
    stdio: "inherit",
  });
  if (result.error) {
    throw new Error(`Required command not found: ${command[0]} (${result.error.message})`);
  }
  if (result.status !== 0) {
    throw new Error(`Command failed with exit code ${result.status}: ${command.join(" ")}`);
  }
}

export function cargo(...args) {
  run([executable("cargo"), ...args], BACKEND_RUST);
}

export function npm(...args) {
  run([executable("npm"), ...args], FRONTEND);
}

export function frontend(...args) {
  npm("run", ...args);
}

export function setup() {
  cargo("fetch", "--locked");
  npm("ci");
}

export function lint() {
  cargo("fmt", "--check");
  cargo("clippy", "--locked", "--all-targets", "--all-features", "--", "-D", "warnings");
  frontend("lint");
}

export function test() {
  cargo("test", "--locked", "--all-targets");
  frontend("test");
}

export function typecheck() {
  cargo("check", "--locked", "--all-targets", "--all-features");
  frontend("typecheck");
}

export function build() {
  cargo("build", "--locked", "--bin", "pareto-sales-api");
  frontend("build");
}

export function hygiene() {
  run(
    [process.execPath, path.join(ROOT, "scripts", "check_repository_hygiene.mjs")],
    ROOT,
  );
  run(
    [process.execPath, path.join(ROOT, "scripts", "check_architecture_boundaries.mjs")],
    ROOT,
  );
}

export function migrate() {
  cargo("run", "--locked", "--bin", "pareto-migrate");
}

export function dbHygiene() {
  cargo("run", "--locked", "--bin", "pareto-db-hygiene");
}

export function check() {
  hygiene();
  lint();
  test();
  typecheck();
  build();
}

export const COMMANDS = {
  setup,
  lint,
  test,
  typecheck,
  build,
  hygiene,
  migrate,
  "db-hygiene": dbHygiene,
  check,
};

export function main(argv = process.argv.slice(2)) {
  const commandName = argv[0];
  if (!commandName || !Object.hasOwn(COMMANDS, commandName)) {
    const choices = Object.keys(COMMANDS).join(", ");
    console.error(`usage: node scripts/project.mjs <command>\n\ncommands: ${choices}`);
    return 2;
  }
  COMMANDS[commandName]();
  return 0;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  process.exitCode = main();
}
