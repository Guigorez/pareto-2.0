# Implementation Plan: Advanced Inventory Analytics 🧠

**Goal**: Implement 5 key retail insights to transform the "Inventory" module from a simple list into a strategic command center.

## 1. Backend Implementation (Logic & API)

We will create a new endpoint `/analytics` in `inventory/router.py` to return a consolidated `InventoryAnalytics` object.

### Schema (`inventory/schemas.py`)
Create `InventoryAnalytics` model:
```python
class GlobalKPI(BaseModel):
    value: float
    unit: str
    trend: float # % change vs previous period (if possible, or just 0)
    status: str # "good", "neutral", "bad"

class InventoryAnalytics(BaseModel):
    gmroi: GlobalKPI
    sell_through_rate: GlobalKPI
    opportunity_cost: float # Total estimated lost revenue
    aging_breakdown: Dict[str, float] # {"0-30d": 12000.00, "31-90d": 5000.00...}
    stock_coverage: float # Avg Days of Inventory
```

### Service Logic (`inventory/service.py` / `router.py`)
Need to calculate:

1.  **GMROI**:
    *   `Total Revenue` (30d) = `Sum(RawSales.total_value)` (Need to ensure raw sales has value, or sum items * price)
        *   *Correction*: `RawSales` currently returns `issue_date` and `items` JSON. Items JSON has `quantity` and `price` (usually).
    *   `Total Cost` (30d) = `Sum(RawSales items * cost_price)`
    *   `Avg Inventory Cost` = `Sum(Inventory.cost_price * Inventory.quantity)`
    *   `GMROI = (Revenue - Cost) / Avg Inventory Cost`

2.  **Sell-Through**:
    *   `Units Sold` (30d)
    *   `Ending Inventory` (Current)
    *   `Beginning Inventory` = `Ending + Units Sold`
    *   `Rate = Units Sold / Beginning Inventory`

3.  **Lost Sales (Opportunity Cost)**:
    *   Identify items with `Quantity = 0` AND `SalesVelocity > 0`.
    *   `Lost Days` = 7 (conservative estimate) or `Days since last sale`?
    *   *Simplification*: Assume stuck at 0 for X days?
    *   *Better approach*: `Daily Avg Revenue` * `Days Out of Stock`.
    *   For MVP: Calculate `potential_daily_revenue` of all stockout items. Display "You are losing R$ X / day".

4.  **Aging Inventory (DOI)**:
    *   For each item: `DOI = Current Stock / (Sales 30d / 30)`.
    *   Bin values:
        *   Fresh (< 30d supply)
        *   Normal (30-90d supply)
        *   Slow (90-180d supply)
        *   Dead (> 180d supply)
    *   Sum `cost_price * quantity` for each bin.

## 2. Frontend Implementation (Visuals)

Update `InventoryPage.tsx` or create `InventoryAnalytics.tsx`.

### Components
1.  **GMROI (Gauge)**
    *   Use a half-circle pie chart or specific Gauge component.
    *   Color zones: Red (< 1), Yellow (1-2), Green (> 2).

2.  **Sell-Through (Timeline)**
    *   Line chart showing Sell-Through % per week (requires weekly buckets).
    *   *MVP*: Single Big Number (Card) first.

3.  **Lost Sales (Alert Card)**
    *   Red Card: "R$ X.XXX em vendas perdidas/dia".
    *   Action: "Ver produtos em ruptura".

4.  **Aging Inventory (Stacked Bar)**
    *   Simple Bar Chart: X=Categories (Fresh, Normal..), Y=Value (R$).

5.  **Price Simulator (Interactive)**
    *   Modal or Side Panel.
    *   Select a product -> Slider for Price Change (-10% to +10%).
    *   Updates "Projected Margin" and "Projected Volume" based on elasticity (default -1.5).

## 3. Integration Steps

1.  **Update Backend**: define schemas and implement calculation logic in `router.py`.
2.  **Update Frontend**: create API hook `useInventoryAnalytics` and components.
3.  **Verify**: Compare numbers with raw data.
