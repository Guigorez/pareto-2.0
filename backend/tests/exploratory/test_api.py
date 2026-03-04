import requests
import json

response = requests.get("http://localhost:8000/api/v1/sales/analytics/top-products?top_n=2")
data = response.json()
print(json.dumps(data, indent=2))
