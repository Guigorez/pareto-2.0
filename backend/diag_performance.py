"""
Test script to run get_goal_performance_detail.
"""
import sys
import os
sys.path.insert(0, os.path.join(os.path.dirname(__file__)))

from sqlmodel import Session
from app.modules.sales.goals_service import GoalsService
from app.core.database import engine

with Session(engine) as session:
    print("Testing get_goal_performance_detail for 2026/4...")
    # SmartGoal 5 has company_id 1
    res = GoalsService.get_goal_performance_detail(session, 2026, 4, 1)
    
    print(f"Goal Status: {res.get('goal_status')}")
    print(f"Products count: {len(res.get('products', []))}")
    
    for p in res.get("products", []):
        if "5018" in p.get("product_code", ""):
            print(f"\nProduct: {p.get('product_name')} ({p.get('product_code')})")
            print(f"  Periods count: {len(p.get('periods', []))}")
            
            for p_data in p.get("periods", []):
                print(f"    Period {p_data.get('period')}: PlanVol={p_data.get('plan_vol')} -> RealVol={p_data.get('real_vol')} | RealRev={p_data.get('real_rev')}")
    
    print("\nTotal performance details generated successfully.")
