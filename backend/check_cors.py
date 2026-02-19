import requests
try:
    url = 'http://127.0.0.1:8000/api/v1/sales/dashboard?start_date=2026-02-01&end_date=2026-02-28'
    headers = {'Origin': 'http://localhost:3000'}
    r = requests.get(url, headers=headers)
    print(f'Status: {r.status_code}')
    print(f'CORS Header: {r.headers.get("access-control-allow-origin")}')
    print(f'Body Length: {len(r.content)}')
except Exception as e:
    print(f'Error: {e}')
