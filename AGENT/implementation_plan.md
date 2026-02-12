# Implementation Plan - Visual SQL Explorer

## Goal
Enable the user to visually explore the ERP (SQL Server) database schema using a node-based interface. This allows for easier understanding of table relationships and potentially future query building.

## User Review Required
> [!NOTE]
> We will be using `reactflow` (or `@xyflow/react`) for the visualization. This adds a new dependency to the frontend.
> The backend will query `INFORMATION_SCHEMA` on the SQL Server. This is a read-only operation but requires the existing connection to be stable.

## Proposed Changes

### Backend (`/backend/app`)

#### [NEW] `app/modules/config/meta_service.py`
- Function `get_database_schema()`:
    - Queries `INFORMATION_SCHEMA.TABLES` and `INFORMATION_SCHEMA.COLUMNS`.
    - Returns a structured JSON: `[{ table: "name", columns: [{ name: "col", type: "int" }] }]`.
    - Uses `read_erp_polars` or direct `cursor` execution if Polars overhead isn't needed (standard cursor is likely better for metadata).

#### [MODIFY] `app/modules/config/router.py`
- Add endpoint `GET /erp-schema`.
- Calls `meta_service.get_database_schema()`.

### Frontend (`/frontend/src`)

#### [NEW] `components/modules/config/VisualExplorer/`
- `ExplorerCanvas.tsx`: Main component wrapping React Flow.
- `TableNode.tsx`: Custom node component to render a database table (Header + Column List).
- `useSchema.ts`: Hook to fetch data from `/api/v1/config/erp-schema`.

#### [NEW] `app/config/explorer/page.tsx`
- New route for the explorer interface.

## Verification Plan

### Automated Tests
- N/A for this visual feature primarily.

### Manual Verification
1.  **Backend**: Call `GET /api/v1/config/erp-schema` via Browser/Swagger and verify JSON structure constitutes valid SQL Server tables.
2.  **Frontend**: Navigate to `/config/explorer`.
3.  **Visual**: Verify tables appear as nodes.
4.  **Interaction**: Verify dragging nodes works.
