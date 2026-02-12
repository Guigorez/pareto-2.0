# Visual Refactoring of the Inventory Module

This plan outlines the steps to align the Inventory module with the "visual signature" of the Pareto ERP, specifically following the patterns established in the Sales module.

## Proposed Changes

### [Component] Inventory Page Refactoring
Summary: Update `src/app/sales/inventory/page.tsx` to use more premium components and layouts.

#### [MODIFY] [InventoryPage.tsx](file:///c:/Users/clara/OneDrive/Documentos/Pareto ERP/frontend/src/app/sales/inventory/page.tsx)
- Add animations to `TabsContent` (`animate-in fade-in-50 duration-500`).
- Refactor the KPI Grid:
    - Replace basic `Card` with a more refined layout.
    - Add icons with background boxes (e.g., `bg-emerald-50`, `bg-slate-50`).
    - Improve typography (tracking, weight, colors).
- Refactor the Product Table:
    - Match the `ProductRankingTable` style.
    - Update `TableHeader` to use a light background (slate-50) instead of solid black.
    - Use circular rank/badge styles for ABC classification.
    - Improve row hover and border styles.
- Refactor the Analytics Tab:
    - Improve the layout of the charts (spacing and margins).
    - Refine chart cards to match the Sales module dashboards.

## Verification Plan

### Manual Verification
- Verify that the Inventory page looks consistent with the Sales dashboard.
- Check tab transitions for the new fade-in animation.
- Ensure the table is readable and visually appealing in both tabs.
- Confirm that the KPI cards use the correct color palette and icons.
