import requests
import sys

URLS = [
    "http://localhost:8000/health",
    "http://127.0.0.1:8000/health",
    "http://localhost:8000/api/v1/purchase/operations",
    "http://127.0.0.1:8000/api/v1/purchase/operations"
]

for url in URLS:
    try:
        print(f"Checking {url}...")
        resp = requests.get(url, timeout=5)
        print(f"Status: {resp.status_code}")
        print(f"Headers: {resp.headers.get('Access-Control-Allow-Origin', 'No CORS Header')}")
        print(f"JSON: {resp.json() if 'application/json' in resp.headers.get('Content-Type', '') else 'Not JSON'}")
    except Exception as e:
        print(f"Error: {e}")
    print("-" * 20)
