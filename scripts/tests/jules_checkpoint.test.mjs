import assert from "node:assert/strict";
import test from "node:test";

import { findSecretIndicators, isSensitivePath } from "../jules_checkpoint.mjs";

test("rejects sensitive paths", () => {
  assert.equal(isSensitivePath(".env"), true);
  assert.equal(isSensitivePath("config/production.pem"), true);
  assert.equal(isSensitivePath("secrets/render.tfvars"), true);
  assert.equal(isSensitivePath(".env.example"), false);
  assert.equal(isSensitivePath("docs/README.md"), false);
});

test("detects high-confidence secret markers", () => {
  const privateKey = "-----BEGIN " + "PRIVATE KEY-----";
  const githubToken = "ghp_" + "1234567890abcdef";
  assert.ok(findSecretIndicators(privateKey).includes("private key"));
  assert.ok(findSecretIndicators(`token=${githubToken}`).includes("GitHub token"));
  assert.deepEqual(findSecretIndicators("SENTRY_ORG=guigorez"), []);
});

test("rejects model weights and cache directories", () => {
  assert.equal(isSensitivePath("forecast-lab/models/model.safetensors"), true);
  assert.equal(isSensitivePath("weights/checkpoint.ckpt"), true);
  assert.equal(isSensitivePath("forecast-lab/.hf_cache/some_file"), true);
  assert.equal(isSensitivePath("node_modules/package/index.js"), true);
  assert.equal(isSensitivePath(".venv/lib/package.js"), true);
  assert.equal(isSensitivePath("src/main.rs"), false);
});
