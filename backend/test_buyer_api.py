import requests
import json

def test_api():
    url = "http://127.0.0.1:8000/api/v1/sales/analytics/buyer-profile"
    params = {
        "start_date": "2024-01-01",
        "end_date": "2026-12-31"
    }
    headers = {"Origin": "http://localhost:3000"}
    
    print(f"Testing API: {url}")
    try:
        r = requests.get(url, params=params, headers=headers)
        print(f"Status: {r.status_code}")
        if r.status_code == 200:
            data = r.json()
            print("\nMetrics Summary:")
            print(f"Gender Distribution: {data.get('gender_distribution')}")
            print(f"Total States: {len(data.get('state_performance', []))}")
            if data.get('state_performance'):
                print(f"Top States: {data.get('state_performance')[:3]}")
            print(f"Logistics Metrics: {data.get('logistics_metrics')}")
        else:
            print(f"Error Body: {r.text}")
    except Exception as e:
        print(f"Request failed: {e}")

if __name__ == "__main__":
    test_api()
