import urllib.request
import json

URLS = [
    "http://localhost:8000/health",
    "http://127.0.0.1:8000/health",
    "http://localhost:8000/api/v1/purchase/operations",
    "http://127.0.0.1:8000/api/v1/purchase/operations"
]

for url in URLS:
    try:
        print(f"Checking {url}...")
        with urllib.request.urlopen(url, timeout=5) as response:
            print(f"Status: {response.getcode()}")
            headers = response.info()
            print(f"Access-Control-Allow-Origin: {headers.get('Access-Control-Allow-Origin', 'None')}")
            content = response.read().decode('utf-8')
            print(f"Content (first 100 char): {content[:100]}")
    except Exception as e:
        print(f"Error: {e}")
    print("-" * 20)
