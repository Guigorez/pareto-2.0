import http.client
import time

def sync_full_history():
    years = [2022, 2023, 2024, 2025, 2026]
    
    conn = http.client.HTTPConnection("localhost", 8000)
    
    print(f"=== Starting Full History Sync (2022-2026) ===")
    
    for year in years:
        print(f"\n[Syncing {year}]...")
        try:
            conn.request("POST", f"/api/v1/sales/sync/{year}")
            res = conn.getresponse()
            print(f"  Status: {res.status}")
            print(f"  Response: {res.read().decode()}")
            
            # Pequena pausa para não sobrecarregar
            time.sleep(1) 
            
        except Exception as e:
            print(f"  Error syncing {year}: {e}")
            # Tenta reconectar se falhar
            conn.close()
            conn = http.client.HTTPConnection("localhost", 8000)
            
    print("\n=== Sync Triggered for All Years! ===")
    print("Check backend logs for progress.")

if __name__ == "__main__":
    sync_full_history()
