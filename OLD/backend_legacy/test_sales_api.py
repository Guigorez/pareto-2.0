import http.client
import json
import sys

sys.stdout.reconfigure(encoding="utf-8")

try:
    conn = http.client.HTTPConnection("localhost", 8000, timeout=10)
    conn.request(
        "GET", "/api/v1/sales/dashboard?start_date=2026-02-03&end_date=2026-02-03"
    )
    res = conn.getresponse()
    print(f"Status: {res.status}")
    data = json.loads(res.read().decode("utf-8"))
    print(json.dumps(data, indent=2, ensure_ascii=False))
except Exception as e:
    print(f"Error: {e}")
