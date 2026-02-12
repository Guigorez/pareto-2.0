# Walkthrough: Reviving Inventory Analytics

I have connected the "Strategic Analysis" tab in the Inventory module to real data, fixing the issue where charts were displaying random/dead information.

## The Fix

### 1. Real Sales Data
- **Problem**: The page was using `Math.random()` to simulate daily sales.
- **Solution**: Connected to the `sales_period` field from the backend, which aggregates the last 30 days of sales.
- **Impact**: "Daily Sales" and "Coverage" metrics are now accurate.

### 2. Dynamic ABC Classification
- **Problem**: Products were assigned A/B/C randomly based on their index.
- **Solution**: Implemented a standard Pareto algorithm on the frontend:
    - **Step 1**: Sort products by Total Value (Stock * Cost).
    - **Step 2**: Calculate accumulated % of total inventory value.
    - **Step 3**: Assign Class A (up to 80%), Class B (80-95%), Class C (95-100%).
- **Impact**: The "Value Distribution" chart now reflects your actual capital concentration.

### 3. Opportunity Matrix (Scatter)
- **Problem**: Bubbles were plotted randomly.
- **Solution**: Now plots **Real Coverage** (X-axis) vs **Est. Margin** (Y-axis), with bubble size representing **Investment**.
- **Utility**: Instantly spot "Cash Traps" (High Investment, Low Turn) vs "Winners" (High Margin, Opt. Coverage).
