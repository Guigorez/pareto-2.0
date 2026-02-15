import sys
import urllib.request
import urllib.error

def check(url):
    print(f"Testing {url}...")
    try:
        with urllib.request.urlopen(url, timeout=5) as response:
            print(f"Status: {response.status}")
            body = response.read()
            print(f"Body length: {len(body)}")
            print("First 100 chars:", body[:100])
    except urllib.error.HTTPError as e:
        print(f"HTTP Error: {e.code} {e.reason}")
        print(e.read())
    except urllib.error.URLError as e:
        print(f"URL Error: {e.reason}")
        # sys.exit(1) 
    except Exception as e:
        print(f"Error: {e}")
        # sys.exit(1)

check("http://127.0.0.1:8000/docs")
check("http://127.0.0.1:8000/api/v1/purchase/operations/")
