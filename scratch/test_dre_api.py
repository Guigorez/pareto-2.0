import requests
import sys

def test_dre():
    url = "http://localhost:8000/api/v1/finance/dre"
    params = {
        "start_date": "2024-04-23",
        "end_date": "2024-04-30",
        "taxes_mode": "auto"
    }
    try:
        response = requests.get(url, params=params, timeout=5)
        print(f"Status: {response.status_code}")
        if response.status_code == 200:
            print("Success!")
        else:
            print(f"Error: {response.text}")
    except Exception as e:
        print(f"Request failed: {e}")

if __name__ == "__main__":
    test_dre()
