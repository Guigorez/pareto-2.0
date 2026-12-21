import tempfile
import unittest
from pathlib import Path
import sys

SCRIPTS_DIR = Path(__file__).resolve().parents[1]
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import check_architecture_boundaries as cab


class ArchitectureBoundariesTests(unittest.TestCase):
    def test_current_repo_passes_boundaries(self) -> None:
        self.assertEqual(cab.check_all(cab.ROOT), [])

    def test_rejects_frontend_db_import_and_ghost_library(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            src = root / "frontend" / "src"
            src.mkdir(parents=True)
            (src / "bad.ts").write_text(
                'import pg from "pg";\nimport { Box } from "@astryxdesign/core";\nconst x = <a href="/sales/goals/294" />;\n',
                encoding="utf-8",
            )
            orig_root = cab.ROOT
            cab.ROOT = root
            try:
                violations = cab.check_all(root)
            finally:
                cab.ROOT = orig_root
            self.assertEqual(len(violations), 3)

    def test_rejects_monitor_cron_secret_and_sync_endpoint(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            mon = root / "technical_monitor"
            mon.mkdir(parents=True)
            (mon / "bad.py").write_text(
                'headers = {"X-Cron-Secret": os.environ["CRON_SECRET"]}\nurl = "/api/v1/sync/reconcile-recent"\n',
                encoding="utf-8",
            )
            orig_root = cab.ROOT
            cab.ROOT = root
            try:
                violations = cab.check_all(root)
            finally:
                cab.ROOT = orig_root
            self.assertGreaterEqual(len(violations), 2)


if __name__ == "__main__":
    unittest.main()
