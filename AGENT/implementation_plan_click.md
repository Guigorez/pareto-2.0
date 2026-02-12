# Plan: Enable Task Click for Detailing

The goal is to allow users to click on any task card in the Kanban board to open the detail modal. Currently, the drag-and-drop sensors might be interfering with the click event, and there's a typo in the CSS class for the cursor.

## User Review Required

> [!IMPORTANT]
> I will be adding a small drag threshold (5 pixels). This means users need to move the mouse 5 pixels before a "drag" is registered, allowing normal clicks to pass through to the modal.

## Proposed Changes

### Task Module Components

#### [MODIFY] [BoardView.tsx](file:///c:/Users/clara/OneDrive/Documentos/Pareto%20ERP/frontend/src/components/modules/tasks/BoardView.tsx)
- Add `activationConstraint` to the `PointerSensor` so clicks are not immediately swallowed by the drag logic.
- Fix typo `cursor-point` to `cursor-pointer` in `TaskCard`.
- Ensure `onClick` is correctly handled.

## Verification Plan

### Manual Verification
- Clicking on a task card in the "All Task" Kanban board should open the `TaskModal` with the correct task data.
- Dragging a task card should still work normally after moving it slightly.
- The cursor should change to a pointer when hovering over a task card.
