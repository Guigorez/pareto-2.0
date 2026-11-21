import asyncio
import os
import sys

BACKEND_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../"))
os.chdir(BACKEND_ROOT)
sys.path.insert(0, BACKEND_ROOT)

from dotenv import load_dotenv

env_path = os.path.join(BACKEND_ROOT, ".env")
if os.path.exists(env_path):
    load_dotenv(env_path, override=True)

from app.core.scheduler import sync_sales_all_companies  # noqa: E402


def run() -> None:
    print("Iniciando sync manual completo via sync_engine...")
    asyncio.run(sync_sales_all_companies(sync_type="full", triggered_by="manual_script"))
    print("Sync manual concluído.")


if __name__ == "__main__":
    run()
