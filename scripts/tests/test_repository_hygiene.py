import tempfile
import unittest
from pathlib import Path
import sys

SCRIPTS_DIR = Path(__file__).resolve().parents[1]
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import check_repository_hygiene as crh


class RepositoryHygieneTests(unittest.TestCase):
    def test_rejects_binaries_in_skill_dirs(self) -> None:
        self.assertTrue(crh.is_forbidden(".github/skills/impeccable/scripts/bin/windows-x64/impeccable.exe"))
        self.assertTrue(crh.is_forbidden(".agent/skills/foo/tool.dll"))

    def test_rejects_duplicate_or_ghost_agent_docs(self) -> None:
        self.assertTrue(crh.is_forbidden("frontend/DESIGN.md"))
        self.assertTrue(crh.is_forbidden("frontend/.claude/CLAUDE.md"))
        self.assertTrue(crh.is_forbidden("frontend/docs/project_context.md"))

    def test_allows_env_example(self) -> None:
        self.assertFalse(crh.is_forbidden(".env.example"))
        self.assertFalse(crh.is_forbidden("backend/.env.example"))

    def test_root_agents_budget(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "AGENTS.md").write_text("x" * (crh.MAX_ROOT_AGENTS_BYTES + 1), encoding="utf-8")
            self.assertIsNotNone(crh.check_root_agents_budget(root))
            (root / "AGENTS.md").write_text("x" * 100, encoding="utf-8")
            self.assertIsNone(crh.check_root_agents_budget(root))


if __name__ == "__main__":
    unittest.main()
