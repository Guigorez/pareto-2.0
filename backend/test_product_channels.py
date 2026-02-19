import requests
import json

def test():
    base = "http://localhost:8000/api/v1/sales"
    # 1. Get Top Products
    print("Getting top products...")
    try:
        r = requests.get(f"{base}/analytics/top-products?top_n=5")
        if r.status_code != 200:
            print(f"Error getting top products: {r.text}")
            return
        
        products = r.json()
        if not products:
            print("No products found.")
            return
            
        top = products[0]
        sku = top.get("product_sku")
        name = top.get("product_name")
        print(f"Top Product: {name}, SKU: {sku}")
        
        if not sku:
            print("SKU is missing in response!")
            print(json.dumps(top, indent=2))
            return
            
        # 2. Get Channels
        print(f"Getting channels for SKU '{sku}'...")
        r = requests.get(f"{base}/analytics/product/{sku}/channels")
        if r.status_code != 200:
            print(f"Error getting channels: {r.text}")
            return
            
        channels = r.json()
        print("Channels Breakdown:")
        print(json.dumps(channels, indent=2))
        
    except Exception as e:
        print(f"Test failed: {e}")

if __name__ == "__main__":
    test()
