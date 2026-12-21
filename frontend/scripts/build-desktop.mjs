import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(__dirname, "..");

const nextBin = path.resolve(
  frontendDir,
  "node_modules",
  "next",
  "dist",
  "bin",
  "next"
);

const result = spawnSync(process.execPath, [nextBin, "build"], {
  cwd: frontendDir,
  stdio: "inherit",
  env: {
    ...process.env,
    TAURI_BUILD: "1",
    NEXT_PUBLIC_TAURI_BUILD: "1",
  },
});

if (result.error) {
  console.error(result.error);
  process.exit(1);
}

if (result.status !== 0) process.exit(result.status ?? 1);

function* staticEntries(root, segments = []) {
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (entry.name === "page.tsx") yield path.join(...segments, "index.html");
    if (!entry.isDirectory() || entry.name.startsWith("_")) continue;
    // Inventory and goal details export a representative "_" path.
    const segment = /^\[.+\]$/.test(entry.name) ? "_" : entry.name;
    const next = /^\(.+\)$/.test(segment) ? segments : [...segments, segment];
    yield* staticEntries(path.join(root, entry.name), next);
  }
}

const output = path.join(frontendDir, "out");
const pages = [...staticEntries(path.join(frontendDir, "src/app"))];
for (const page of pages) {
  if (!existsSync(path.join(output, page))) {
    throw new Error(`A exportação do desktop está sem ${page}.`);
  }
}
const scenes = ["vendas", "metas", "marketing", "sop", "operacoes", "porto", "financeiro", "colaboracao", "trabalho"];
for (const scene of scenes) {
  for (const theme of ["claro", "escuro"]) {
    const asset = `aurora/paisagens/${scene}-${theme}.svg`;
    const source = readFileSync(path.join(frontendDir, "public", asset));
    if (!source.length || !readFileSync(path.join(output, asset)).equals(source)) {
      throw new Error(`A paisagem ${asset} diverge da arte do aplicativo.`);
    }
  }
}
console.log(`Aurora · ${pages.length} páginas e ${scenes.length * 2} paisagens conferidas.`);
