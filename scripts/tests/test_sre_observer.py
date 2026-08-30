from __future__ import annotations

import sys
import unittest
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SCRIPTS))

from sre_observer import (  # noqa: E402
    GitHubIssues,
    Observation,
    incident_fingerprint,
    overall_severity,
    redact,
)


class FakeGitHubIssues(GitHubIssues):
    def __init__(self, existing: dict[str, object] | None) -> None:
        self.existing = existing
        self.requests: list[tuple[str, str, dict[str, object] | None]] = []

    def ensure_label(self, name: str, color: str, description: str) -> None:
        return None

    def find_inbox(self) -> dict[str, object] | None:
        return self.existing

    def request(
        self,
        path: str,
        *,
        method: str = "GET",
        payload: dict[str, object] | None = None,
    ) -> tuple[int, object]:
        self.requests.append((path, method, payload))
        return 200, {"html_url": "https://github.example/issue/1"}


class SreObserverTests(unittest.TestCase):
    def test_redact_removes_email_and_common_secrets(self) -> None:
        value = "user@example.com Bearer abc123 token=secret password=hunter2"
        cleaned = redact(value)
        self.assertNotIn("user@example.com", cleaned)
        self.assertNotIn("abc123", cleaned)
        self.assertNotIn("secret", cleaned)
        self.assertNotIn("hunter2", cleaned)

    def test_severity_ignores_unconfigured_optional_sources(self) -> None:
        observations = [
            Observation("Health", "ok", "ok"),
            Observation("Sentry", "not_configured", "missing"),
        ]
        self.assertEqual(overall_severity(observations), "healthy")

    def test_critical_actionable_observation_wins(self) -> None:
        observations = [
            Observation("Sentry", "warning", "warning", actionable=True),
            Observation("Health", "critical", "down", actionable=True),
        ]
        self.assertEqual(overall_severity(observations), "critical")

    def test_fingerprint_is_stable_when_counts_change(self) -> None:
        first = Observation(
            "Sentry",
            "critical",
            "1 issue",
            actionable=True,
            details=[{"id": "123", "count": "10"}],
        )
        second = Observation(
            "Sentry",
            "critical",
            "1 issue",
            actionable=True,
            details=[{"id": "123", "count": "99"}],
        )
        self.assertEqual(incident_fingerprint([first]), incident_fingerprint([second]))

    def test_fingerprint_changes_for_a_new_issue(self) -> None:
        first = Observation(
            "Sentry",
            "critical",
            "issue",
            actionable=True,
            details=[{"id": "123"}],
        )
        second = Observation(
            "Sentry",
            "critical",
            "issue",
            actionable=True,
            details=[{"id": "456"}],
        )
        self.assertNotEqual(incident_fingerprint([first]), incident_fingerprint([second]))

    def test_same_incident_does_not_reopen_or_update_issue(self) -> None:
        github = FakeGitHubIssues(
            {
                "number": 1,
                "html_url": "https://github.example/issue/1",
                "body": "<!-- sre-fingerprint:abc123 -->",
                "state": "closed",
            }
        )
        result = github.publish(
            "<!-- sre-fingerprint:abc123 -->\nreport", "abc123", "critical"
        )
        self.assertEqual(result, "unchanged:https://github.example/issue/1")
        self.assertEqual(github.requests, [])

    def test_new_incident_reopens_existing_inbox(self) -> None:
        github = FakeGitHubIssues(
            {
                "number": 1,
                "html_url": "https://github.example/issue/1",
                "body": "<!-- sre-fingerprint:old123 -->",
                "state": "closed",
            }
        )
        result = github.publish(
            "<!-- sre-fingerprint:new456 -->\nreport", "new456", "warning"
        )
        self.assertEqual(result, "updated:https://github.example/issue/1")
        self.assertEqual(github.requests[0][0], "/issues/1")
        self.assertEqual(github.requests[0][1], "PATCH")
        self.assertEqual(github.requests[0][2]["state"], "open")


if __name__ == "__main__":
    unittest.main()
