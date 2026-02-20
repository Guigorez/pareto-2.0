import sys
import os
from datetime import date

# Add the backend dir to path so we can import period_utils
sys.path.append(os.path.join(os.path.dirname(__file__), "backend"))

from app.modules.sales.period_utils import get_period_dates, get_periods_for_month, get_period_number

print("--- TESTING PYTHON PERIODS ---")
print("Period 1:", get_period_dates(1))
print("Period 283:", get_period_dates(283))
print("Period 284:", get_period_dates(284))
print("Period 292:", get_period_dates(292))
print("Current Period:", get_period_number(date.today()))

print("\n--- TESTING PERIODS FOR FEB 2026 ---")
periods = get_periods_for_month(2026, 2)
for p in periods:
    print(p)
