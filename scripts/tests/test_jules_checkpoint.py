import unittest

from scripts.jules_checkpoint import find_secret_indicators, is_sensitive_path


class JulesCheckpointSafetyTests(unittest.TestCase):
    def test_rejects_sensitive_paths(self) -> None:
        self.assertTrue(is_sensitive_path(".env"))
        self.assertTrue(is_sensitive_path("config/production.pem"))
        self.assertTrue(is_sensitive_path("secrets/render.tfvars"))
        self.assertFalse(is_sensitive_path(".env.example"))
        self.assertFalse(is_sensitive_path("docs/README.md"))

    def test_detects_high_confidence_secret_markers(self) -> None:
        private_key = "-----BEGIN " + "PRIVATE KEY-----"
        github_token = "ghp_" + "1234567890abcdef"
        self.assertIn("private key", find_secret_indicators(private_key))
        self.assertIn("GitHub token", find_secret_indicators(f"token={github_token}"))
        self.assertEqual(find_secret_indicators("SENTRY_ORG=guigorez"), [])


if __name__ == "__main__":
    unittest.main()
