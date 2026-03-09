import urllib.request
import urllib.parse
import urllib.error
import json

url = "http://127.0.0.1:8000/api/v1/ads/spend/weekly"
params = {
    "product_sku": "5L 7 em 1 RA4",
    "channel": "GLOBAL",
    "week_start_date": "2026-03-02"
}
query_string = urllib.parse.urlencode(params)
full_url = f"{url}?{query_string}"

req = urllib.request.Request(full_url, method="DELETE")
# We need to simulate the auth header or middleware context.
# In the test environment, maybe we can use a mock user or token?
print("Trying URL:", full_url)

