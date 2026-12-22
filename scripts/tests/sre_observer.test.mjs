import assert from "node:assert/strict";
import test from "node:test";

import {
  GitHubIssues,
  Observation,
  incidentFingerprint,
  overallSeverity,
  redact,
} from "../sre_observer.mjs";

class FakeGitHubIssues extends GitHubIssues {
  constructor(existing) {
    super("token", "owner/repo", "https://api.github.test");
    this.existing = existing;
    this.requests = [];
  }

  async ensureLabel() {
    return undefined;
  }

  async findInbox() {
    return this.existing;
  }

  async request(requestPath, { method = "GET", payload = null } = {}) {
    this.requests.push([requestPath, method, payload]);
    return [200, { html_url: "https://github.example/issue/1" }];
  }
}

test("redact removes email and common secrets", () => {
  const value = "user@example.com Bearer abc123 token=secret password=hunter2";
  const cleaned = redact(value);
  assert.ok(!cleaned.includes("user@example.com"));
  assert.ok(!cleaned.includes("abc123"));
  assert.ok(!cleaned.includes("secret"));
  assert.ok(!cleaned.includes("hunter2"));
});

test("severity ignores unconfigured optional sources", () => {
  const observations = [
    new Observation("Health", "ok", "ok"),
    new Observation("Sentry", "not_configured", "missing"),
  ];
  assert.equal(overallSeverity(observations), "healthy");
});

test("critical actionable observation wins", () => {
  const observations = [
    new Observation("Sentry", "warning", "warning", true),
    new Observation("Health", "critical", "down", true),
  ];
  assert.equal(overallSeverity(observations), "critical");
});

test("fingerprint is stable when counts change", () => {
  const first = new Observation("Sentry", "critical", "1 issue", true, [
    { id: "123", count: "10" },
  ]);
  const second = new Observation("Sentry", "critical", "1 issue", true, [
    { id: "123", count: "99" },
  ]);
  assert.equal(incidentFingerprint([first]), incidentFingerprint([second]));
});

test("fingerprint changes for a new issue", () => {
  const first = new Observation("Sentry", "critical", "issue", true, [{ id: "123" }]);
  const second = new Observation("Sentry", "critical", "issue", true, [{ id: "456" }]);
  assert.notEqual(incidentFingerprint([first]), incidentFingerprint([second]));
});

test("same incident does not reopen or update issue", async () => {
  const github = new FakeGitHubIssues({
    number: 1,
    html_url: "https://github.example/issue/1",
    body: "<!-- sre-fingerprint:abc123 -->",
    state: "closed",
  });
  const result = await github.publish(
    "<!-- sre-fingerprint:abc123 -->\nreport",
    "abc123",
    "critical",
  );
  assert.equal(result, "unchanged:https://github.example/issue/1");
  assert.deepEqual(github.requests, []);
});

test("new incident reopens existing inbox", async () => {
  const github = new FakeGitHubIssues({
    number: 1,
    html_url: "https://github.example/issue/1",
    body: "<!-- sre-fingerprint:old123 -->",
    state: "closed",
  });
  const result = await github.publish(
    "<!-- sre-fingerprint:new456 -->\nreport",
    "new456",
    "warning",
  );
  assert.equal(result, "updated:https://github.example/issue/1");
  assert.equal(github.requests[0][0], "/issues/1");
  assert.equal(github.requests[0][1], "PATCH");
  assert.equal(github.requests[0][2].state, "open");
});
