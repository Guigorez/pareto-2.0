import asyncio
import os
import sys

# Add current directory to path
sys.path.append(os.getcwd())

from app.core.sync_engine import sync_inventory_from_erp


async def main():
    print("Forçando sincronização de inventário com os novos custos...")
    try:
        await sync_inventory_from_erp()
        print("Sincronização concluída com sucesso!")
    except Exception as e:
        print(f"Erro na sincronização: {e}")

if __name__ == "__main__":
    asyncio.run(main())
