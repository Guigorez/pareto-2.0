#!/usr/bin/env python3
"""Run the isolated labels-export core tests (no ERP or external database)."""

import argparse
import os
from pathlib import Path
import subprocess


ROOT = Path(__file__).resolve().parents[2]
RUST = ROOT / "backend-rust"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--rust-bin",
        type=Path,
        help="prebuilt Rust unit-test executable (not the API server binary)",
    )
    args = parser.parse_args()
    if args.rust_bin:
        test_bin = args.rust_bin.resolve(strict=True)
        command = [str(test_bin), "labels_export::tests", "--nocapture"]
    else:
        env = os.environ.copy()
        for name, folder in (("CARGO_HOME", ".cargo-vendas"), ("RUSTUP_HOME", ".rustup-vendas")):
            path = ROOT / folder
            if path.is_dir():
                env[name] = str(path)
        command = [
            "cargo",
            "test",
            "--locked",
            "--offline",
            "--bin",
            "pareto-sales-api",
            "labels_export::tests",
            "--",
            "--nocapture",
        ]
        subprocess.run(command, cwd=RUST, env=env, check=True)
        return
    subprocess.run(command, cwd=RUST, check=True)


if __name__ == "__main__":
    main()
