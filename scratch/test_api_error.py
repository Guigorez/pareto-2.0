import urllib.request
import urllib.error

req = urllib.request.Request('http://localhost:8000/api/v1/sales/goals/cycles')
req.add_header('x-company-slug', 'guigorez')

try:
    response = urllib.request.urlopen(req)
    print("SUCCESS STATUS:", response.status)
    print(response.read().decode('utf-8'))
except urllib.error.HTTPError as e:
    print("HTTP ERROR CODE:", e.code)
    print(e.read().decode('utf-8'))
except Exception as e:
    print("OTHER ERROR:", e)
