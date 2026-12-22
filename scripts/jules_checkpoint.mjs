#!/usr/bin/env node
/**
 * Create a safe local checkpoint for the Jules synchronization branch.
 *
 * The command builds a commit from the current working tree using a temporary
 * Git index. It does not change the active branch, the working tree, or the
 * user's regular index. The resulting commit is pushed only to a dedicated
 * `codex/*` branch, never to `main`.
 */

import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const DEFAULT_BRANCH = "codex/jules-sync";
export const MAX_CHECKPOINT_FILE_SIZE = 5_000_000; // 5 MB
const MAX_BUFFER = 64 * 1024 * 1024;

export const SECRET_PATTERNS = [
  ["private key", /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/],
  ["GitHub token", /\b(?:ghp_|github_pat_)[A-Za-z0-9_\-]{12,}\b/],
  ["Stripe live key", /\bsk_live_[A-Za-z0-9]{16,}\b/],
  ["Google API key", /\bAIza[0-9A-Za-z_\-]{20,}\b/],
  [
    "credential assignment",
    /\b(?:aws_secret_access_key|client_secret|private_key)\s*[:=]\s*["']?(?!\$\{|\{\{|<|YOUR_|CHANGEME|example|placeholder|None|null)[^\s"']{12,}/im,
  ],
];

export const BLOCKED_EXTENSIONS = [
  ".safetensors",
  ".ckpt",
  ".pt",
  ".pth",
  ".h5",
  ".bin",
  ".onnx",
  ".dump",
  ".weights",
];

export const BLOCKED_DIR_PATTERNS = [
  ".hf_cache",
  ".cache",
  "node_modules",
  ".venv",
  "venv",
  "postgres_data",
];

export class CheckpointError extends Error {
  constructor(message) {
    super(message);
    this.name = "CheckpointError";
  }
}

function rawGit(args, { env = process.env } = {}) {
  return spawnSync("git", args, {
    cwd: ROOT,
    env,
    encoding: "utf8",
    maxBuffer: MAX_BUFFER,
  });
}

function git(args, { env = process.env } = {}) {
  const result = spawnSync("git", args, {
    cwd: ROOT,
    env,
    encoding: "utf8",
    maxBuffer: MAX_BUFFER,
  });
  if (result.error) {
    throw new CheckpointError(`git ${args.join(" ")} falhou: ${result.error.message}`);
  }
  if (result.status !== 0) {
    const detail = (result.stderr || "").trim() || (result.stdout || "").trim();
    throw new CheckpointError(`git ${args.join(" ")} falhou: ${detail}`);
  }
  return result;
}

/** Return whether a path is too risky for unattended publication. */
export function isSensitivePath(filePath) {
  const normalized = filePath.replace(/\\/g, "/").toLowerCase();
  const name = path.posix.basename(normalized);

  if ([".env", ".env.local", ".env.production", ".env.development"].includes(name)) {
    return true;
  }
  if (name.startsWith(".env.") && !name.endsWith(".example")) {
    return true;
  }
  if ([".pem", ".key", ".p12", ".pfx", ".tfvars"].some((ext) => name.endsWith(ext))) {
    return true;
  }
  if (name.startsWith("id_rsa") || name.startsWith("id_ed25519")) {
    return true;
  }
  if (["credentials.json", "service-account.json", "serviceaccount.json"].includes(name)) {
    return true;
  }
  if (`/${normalized}/`.includes("/secrets/")) {
    return true;
  }
  if (BLOCKED_EXTENSIONS.some((ext) => name.endsWith(ext))) {
    return true;
  }
  const parts = new Set(normalized.split("/"));
  if (BLOCKED_DIR_PATTERNS.some((blocked) => parts.has(blocked))) {
    return true;
  }
  return false;
}

/** Return high-confidence secret indicators found in text. */
export function findSecretIndicators(text) {
  return SECRET_PATTERNS.filter(([, pattern]) => pattern.test(text)).map(([label]) => label);
}

function changedPaths(env) {
  const raw = git(["diff", "--cached", "--name-only", "-z"], { env }).stdout;
  return raw.split("\0").filter(Boolean);
}

function stagedText(filePath, env) {
  const result = spawnSync("git", ["show", `:${filePath}`], {
    cwd: ROOT,
    env,
    maxBuffer: MAX_BUFFER,
  });
  if (result.error || result.status !== 0) {
    return "";
  }
  return result.stdout.toString("utf8");
}

function stagedFileSize(filePath, env) {
  const result = spawnSync("git", ["cat-file", "-s", `:${filePath}`], {
    cwd: ROOT,
    env,
    encoding: "utf8",
    maxBuffer: MAX_BUFFER,
  });
  if (!result.error && result.status === 0) {
    const raw = (result.stdout || "").trim();
    if (/^\d+$/.test(raw)) {
      return Number.parseInt(raw, 10);
    }
  }
  return 0;
}

function scanStaged(paths, env) {
  const findings = [];
  for (const filePath of paths) {
    if (isSensitivePath(filePath)) {
      findings.push(`arquivo sensível ou bloqueado: ${filePath}`);
      continue;
    }
    const fileSize = stagedFileSize(filePath, env);
    if (fileSize > MAX_CHECKPOINT_FILE_SIZE) {
      findings.push(
        `arquivo excede tamanho máximo (${fileSize} bytes > ${MAX_CHECKPOINT_FILE_SIZE} bytes): ${filePath}`,
      );
      continue;
    }
    for (const indicator of findSecretIndicators(stagedText(filePath, env))) {
      findings.push(`${indicator}: ${filePath}`);
    }
  }
  return findings;
}

export function validateBranch(branch) {
  if (["main", "master"].includes(branch) || !branch.startsWith("codex/")) {
    throw new CheckpointError(
      `branch de sincronização inválida: '${branch}'; use uma branch codex/* dedicada`,
    );
  }
}

function workingTreeHasChanges() {
  const result = git(["status", "--porcelain=v1", "--untracked-files=all"]);
  return Boolean(result.stdout.trim());
}

function remoteHead(remote, branch) {
  const result = git(["ls-remote", "--heads", remote, `refs/heads/${branch}`]);
  const output = result.stdout.trim();
  return output ? output.split(/\s+/)[0] : null;
}

function hasCommit(ref) {
  const result = rawGit(["cat-file", "-e", `${ref}^{commit}`]);
  return !result.error && result.status === 0;
}

function isAncestor(ancestor, descendant) {
  if (ancestor === descendant) {
    return true;
  }
  const result = rawGit(["merge-base", "--is-ancestor", ancestor, descendant]);
  return !result.error && result.status === 0;
}

function checkpointParents(head, remoteHeadValue) {
  if (remoteHeadValue === null || remoteHeadValue === head) {
    return [head];
  }
  if (isAncestor(remoteHeadValue, head)) {
    return [head];
  }
  if (isAncestor(head, remoteHeadValue)) {
    return [remoteHeadValue];
  }
  // A merge checkpoint keeps both histories without force-pushing either one.
  return [remoteHeadValue, head];
}

/** Collect changed and untracked paths without writing Git objects. */
function workingTreePaths() {
  const outputs = [
    git(["diff", "--name-only", "-z"]).stdout,
    git(["diff", "--cached", "--name-only", "-z"]).stdout,
    git(["ls-files", "--others", "--exclude-standard", "-z"]).stdout,
  ];
  const paths = new Set();
  for (const output of outputs) {
    for (const filePath of output.split("\0")) {
      if (filePath) {
        paths.add(filePath);
      }
    }
  }
  return [...paths].sort();
}

function isPathInsideRoot(candidate) {
  const relative = path.relative(ROOT, candidate);
  return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);
}

/** Scan the current files for the same risks used by the staged scan. */
function scanWorkingTree(paths) {
  const findings = [];
  for (const filePath of paths) {
    if (isSensitivePath(filePath)) {
      findings.push(`arquivo sensível ou bloqueado: ${filePath}`);
      continue;
    }
    const candidate = path.resolve(ROOT, filePath);
    if (!isPathInsideRoot(candidate) || !existsSync(candidate) || !statSync(candidate).isFile()) {
      continue;
    }
    const fileSize = statSync(candidate).size;
    if (fileSize > MAX_CHECKPOINT_FILE_SIZE) {
      findings.push(
        `arquivo excede tamanho máximo (${fileSize} bytes > ${MAX_CHECKPOINT_FILE_SIZE} bytes): ${filePath}`,
      );
      continue;
    }
    if (fileSize > 2_000_000) {
      continue;
    }
    const text = readFileSync(candidate).toString("utf8");
    for (const indicator of findSecretIndicators(text)) {
      findings.push(`${indicator}: ${filePath}`);
    }
  }
  return findings;
}

function formatTimestamp(date = new Date()) {
  const pad = (value) => String(value).padStart(2, "0");
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const absOffset = Math.abs(offsetMinutes);
  const offsetHours = pad(Math.floor(absOffset / 60));
  const offsetRemainder = pad(absOffset % 60);
  return `${year}-${month}-${day} ${hours}:${minutes} ${sign}${offsetHours}${offsetRemainder}`;
}

function checkpointCommit(remote, branch, { dryRun }) {
  const head = git(["rev-parse", "HEAD"]).stdout.trim();

  if (dryRun) {
    const paths = workingTreePaths();
    const findings = scanWorkingTree(paths);
    if (findings.length > 0) {
      const formatted = findings.map((finding) => `- ${finding}`).join("\n");
      throw new CheckpointError(
        `dry-run interrompido: possível segredo ou arquivo sensível detectado:\n${formatted}`,
      );
    }
    return { commit: head, paths, created: Boolean(paths.length) };
  }

  let remoteHeadValue = remoteHead(remote, branch);
  if (remoteHeadValue && !hasCommit(remoteHeadValue)) {
    git(["fetch", "--no-tags", remote, branch]);
  }

  const hasChanges = workingTreeHasChanges();

  if (!hasChanges && remoteHeadValue === null) {
    return { commit: head, paths: [], created: false };
  }
  if (!hasChanges && remoteHeadValue === head) {
    return { commit: head, paths: [], created: false };
  }
  if (!hasChanges && remoteHeadValue && isAncestor(remoteHeadValue, head)) {
    return { commit: head, paths: [], created: false };
  }
  if (!hasChanges && remoteHeadValue && isAncestor(head, remoteHeadValue)) {
    return { commit: remoteHeadValue, paths: [], created: false };
  }

  const tempDir = mkdtempSync(path.join(os.tmpdir(), "pareto-jules-index-"));
  try {
    const env = {
      ...process.env,
      GIT_INDEX_FILE: path.join(tempDir, "index"),
    };
    git(["read-tree", "HEAD"], { env });
    git(["add", "--all", "--", "."], { env });

    const paths = changedPaths(env);
    const findings = scanStaged(paths, env);
    if (findings.length > 0) {
      const formatted = findings.map((finding) => `- ${finding}`).join("\n");
      throw new CheckpointError(
        `checkpoint interrompido: possível segredo ou arquivo sensível detectado:\n${formatted}`,
      );
    }

    const tree = git(["write-tree"], { env }).stdout.trim();
    const timestamp = formatTimestamp();
    const messageKind = hasChanges
      ? "checkpoint local para Jules"
      : "reconciliação do checkpoint Jules";
    const message = `chore(sync): ${messageKind} (${timestamp})`;
    const commitArgs = ["commit-tree", tree];
    for (const parent of checkpointParents(head, remoteHeadValue)) {
      commitArgs.push("-p", parent);
    }
    commitArgs.push("-m", message);
    const commit = git(commitArgs, { env }).stdout.trim();
    return { commit, paths, created: true };
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

function parseArgs(argv) {
  const args = {
    branch: DEFAULT_BRANCH,
    remote: "origin",
    push: false,
    dryRun: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--push") {
      args.push = true;
    } else if (token === "--dry-run") {
      args.dryRun = true;
    } else if (token === "--branch" || token === "--remote") {
      const value = argv[index + 1];
      if (value === undefined) {
        throw new CheckpointError(`argumento ${token} requer um valor`);
      }
      index += 1;
      if (token === "--branch") {
        args.branch = value;
      } else {
        args.remote = value;
      }
    } else if (token.startsWith("--branch=")) {
      args.branch = token.slice("--branch=".length);
    } else if (token.startsWith("--remote=")) {
      args.remote = token.slice("--remote=".length);
    } else {
      throw new CheckpointError(`argumento desconhecido: ${token}`);
    }
  }
  return args;
}

export function main(argv = process.argv.slice(2)) {
  let args;
  let commit;
  let paths;
  let created;
  try {
    args = parseArgs(argv);
    validateBranch(args.branch);
    git(["rev-parse", "--show-toplevel"]);
    ({ commit, paths, created } = checkpointCommit(args.remote, args.branch, {
      dryRun: args.dryRun,
    }));
  } catch (error) {
    if (error instanceof CheckpointError) {
      console.error(`ERRO: ${error.message}`);
      return 2;
    }
    throw error;
  }

  if (args.dryRun) {
    console.log(
      `DRY-RUN: branch atual preservada; destino planejado: ${args.remote}/${args.branch}`,
    );
    console.log(`DRY-RUN: ${paths.length} arquivo(s) versionável(is) encontrado(s).`);
    for (const filePath of paths.slice(0, 80)) {
      console.log(`  - ${filePath}`);
    }
    if (paths.length > 80) {
      console.log(`  ... e mais ${paths.length - 80}`);
    }
    return 0;
  }

  if (created) {
    console.log(`Checkpoint criado: ${commit}`);
  } else {
    console.log("Nenhuma alteração versionável encontrada; usando o HEAD atual.");
  }

  if (!args.push) {
    console.log(
      `Nenhum push executado. Use --push para publicar em ${args.remote}/${args.branch}.`,
    );
    return 0;
  }

  try {
    git(["push", args.remote, `${commit}:refs/heads/${args.branch}`]);
  } catch (error) {
    if (error instanceof CheckpointError) {
      console.error(`ERRO: ${error.message}`);
      return 2;
    }
    throw error;
  }
  console.log(`Publicado em ${args.remote}/${args.branch}: ${commit}`);
  return 0;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  process.exitCode = main();
}
