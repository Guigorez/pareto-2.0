
import httpx
import json

url = "https://pareto-2-0.onrender.com/api/v1/cron/diag/erp-sales"
# Using the NEW secure secret key we just set (assuming it's used as CRON_SECRET too or similar)
# Wait, let's try calling it. If CRON_SECRET is not set, it will 500.
secret = "7e9f2b8a3c1d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9t0u1v2w3x4y5z6a7b8c9d"

params = {"target_date": "2026-03-25", "company_id": 2}
headers = {"X-Cron-Secret": secret}

print(f"Calling diagnostic endpoint: {url}")
try:
    with httpx.Client(timeout=30) as client:
        response = client.get(url, params=params, headers=headers)
        print(f"Status Code: {response.status_code}")
        if response.status_code == 200:
            data = response.json()
            print(json.dumps(data, indent=2))
        else:
            print(f"Error: {response.text}")
except Exception as e:
    print(f"Failed to call endpoint: {e}")
