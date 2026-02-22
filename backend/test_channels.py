import sys
import os

sys.path.append(os.getcwd())

from app.modules.sales.integrations.erp_repository import get_product_channel_performance
from datetime import date

start_date = date(2025, 1, 1)
end_date = date(2025, 2, 28)

try:
    print("Testing SKU 418...")
    channels = get_product_channel_performance("418", start_date, end_date)
    print(channels)
    
    print("Testing SKU 387...")
    channels = get_product_channel_performance("387", start_date, end_date)
    print(channels)
except Exception as e:
    print(f"Error: {e}")
