import http.client
import json
import time

def trigger_sync(year):
    print(f"Triggering sync for {year}...")
    conn = http.client.HTTPConnection("localhost", 8000)
    conn.request("POST", f"/api/v1/sales/sync/{year}")
    res = conn.getresponse()
    print(f"Status: {res.status}")
    print(res.read().decode())

if __name__ == "__main__":
    trigger_sync(2026)
