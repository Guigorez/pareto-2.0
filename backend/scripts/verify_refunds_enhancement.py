import json
import urllib.request
import urllib.error

BASE_URL = "http://127.0.0.1:8000/api/v1"

def verify_refunds():
    print("🚀 Verifying Refunds Enhancement (Standard Lib)...")

    # 1. Create a Refund with Product/SKU
    new_refund = {
        "customer_name": "Test Customer",
        "order_id": "ORD-999",
        "product_name": "Problematic Product X",
        "sku": "PROD-X-001",
        "amount": 150.00,
        "reason": "Defeito",
        "details": "Verification Test"
    }
    
    try:
        print(f"   POST {BASE_URL}/refunds/")
        req = urllib.request.Request(
            f"{BASE_URL}/refunds/",
            data=json.dumps(new_refund).encode('utf-8'),
            headers={'Content-Type': 'application/json'}
        )
        
        with urllib.request.urlopen(req) as response:
            if response.status != 200:
                print(f"❌ Failed to create refund: {response.status}")
                return
            
            data = json.loads(response.read().decode('utf-8'))
            print(f"✅ Refund created! ID: {data['id']}")

        # 2. Check Offenders Analytics
        print(f"   GET {BASE_URL}/refunds/analytics/offenders")
        with urllib.request.urlopen(f"{BASE_URL}/refunds/analytics/offenders") as response:
            if response.status != 200:
                print(f"❌ Failed to get offenders: {response.status}")
                return
            
            offenders = json.loads(response.read().decode('utf-8'))
            print(f"✅ Offenders retrieved: {len(offenders)}")
            for o in offenders:
                if o['product_name'] == "Problematic Product X":
                     print(f"   - FOUND {o['product_name']}: {o['count']} refunds, R$ {o['total_amount']}")
                else:
                     print(f"   - {o['product_name']}: {o['count']} refunds, R$ {o['total_amount']}")

    except urllib.error.URLError as e:
        print(f"❌ Connection Error: {e}")
    except Exception as e:
        print(f"❌ Error: {e}")

if __name__ == "__main__":
    verify_refunds()
