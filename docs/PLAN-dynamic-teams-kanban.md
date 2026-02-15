# Dynamic Teams + Daily Kanban by Team

Replace hardcoded team data with real Roles from Settings, and redesign "All Task" to show fixed team-based kanban columns filtered by today's `dueDate`.

---

## Current State (Problems)

1. **Hardcoded teams** in `SecondaryHeader.tsx` (lines 314, 334): `['vendas', 'marketing']` and `['financeiro', 'importacao']`
2. **Hardcoded team map** in `page.tsx` (line 608): `teamNameById` object with static strings
3. **Hardcoded `TeamId` type** in `UserContext.tsx` (line 6): `'financeiro' | 'vendas' | 'marketing' | 'importacao'`
4. **No `teams` field** populated on `currentUser` — the `User.teams?: string[]` exists in the type but is never set
5. **"All Task" columns** are status-based (from API columns), not team-based
6. **No daily filtering** — all tasks show regardless of date

---

## Proposed Changes

### Phase 1: Wire Up Roles as Teams (Data Layer)

> [!IMPORTANT]
> This phase removes ALL hardcoded team data and replaces it with real data from the `useRoles()` hook (which calls `GET /api/v1/roles/`).

---

#### [MODIFY] [UserContext.tsx](file:///c:/Users/clara/OneDrive/Documentos/Pareto%20ERP/frontend/src/context/UserContext.tsx)

- **Remove** hardcoded `TeamId` type (line 6)
- **Add** `role_id?: number` field to `AppUser` interface
- When `currentUser` is resolved, derive `teams` from the user's `role_id` → role name

> [!NOTE]
> Since `currentUser` data is currently mocked (localStorage), we can add `role_id` to each user OR derive teams based on their `role` field mapping in the future. For now, the important thing is that the **team dropdown reads from `useRoles()`**, not from hardcoded strings.

---

#### [MODIFY] [types.ts](file:///c:/Users/clara/OneDrive/Documentos/Pareto%20ERP/frontend/src/components/modules/tasks/types.ts)

- Keep `teams?: string[]` on `User` interface (already there)
- Remove hardcoded `TeamId`-like constraints

---

### Phase 2: Dynamic Team Dropdown (SecondaryHeader)

#### [MODIFY] [SecondaryHeader.tsx](file:///c:/Users/clara/OneDrive/Documentos/Pareto%20ERP/frontend/src/components/layout/SecondaryHeader.tsx)

- **Import** `useRoles` from `@/hooks/use-roles`
- **Replace** hardcoded `['vendas', 'marketing']` and `['financeiro', 'importacao']` with:

```tsx
const { data: roles } = useRoles()

// "Minhas Equipes" = roles where currentUser belongs (by role_id match)
const myTeams = roles?.filter(r => currentUser.role_id === r.id) || []

// "Outras Equipes" = all other roles
const otherTeams = roles?.filter(r => currentUser.role_id !== r.id) || []
```

- Use `role.id` as `team_id` in URL params (converted to string)
- Use `role.name` as the display label (capitalized)
- Keep the ✏️ / 👁️ icon pattern

---

### Phase 3: Daily Team Kanban ("All Task" Section)

> [!IMPORTANT]
> The "All Task" section in `schedule` view currently shows status-based columns. It must change to **team-based fixed columns**, showing only today's tasks.

#### [MODIFY] [page.tsx](file:///c:/Users/clara/OneDrive/Documentos/Pareto%20ERP/frontend/src/app/tasks/page.tsx)

Changes in the `schedule` view section (lines 777-806):

1. **Import** `useRoles` hook
2. **Generate fixed columns** from roles:
   ```tsx
   const { data: roles } = useRoles()
   
   // Fixed columns: "Geral" + one per role
   const teamColumns = [
     { id: 'general', title: 'Geral', order: 0 },
     ...(roles || []).map((role, i) => ({
       id: String(role.id),
       title: role.name, // e.g., "Vendas", "Marketing"
       order: i + 1
     }))
   ]
   ```

3. **Filter tasks by today's `dueDate`**:
   ```tsx
   const today = new Date().toISOString().split('T')[0] // "2026-02-15"
   const todayTasks = visibleTasks.filter(task => 
     task.dueDate?.startsWith(today)
   )
   ```

4. **Assign tasks to columns by `teamId`**:
   - Tasks with `teamId` matching a `role.id` → go in that column
   - Tasks with `visibilityScope === 'general'` or no `teamId` → go in "Geral"

5. **Remove** `scheduleColumns` logic (lines 616-632) — no longer needed
6. **Remove** `teamNameById` hardcoded map (lines 608-614)

7. **Pass new data** to the `BoardView`:
   ```tsx
   <BoardView
     columns={teamColumns}
     externalTasks={todayTasks}
     // ... rest of props
     compact
     readOnly={readOnlyMode}
   />
   ```

8. **Columns are always visible** — even if empty (this is default `BoardView` behavior)

---

### Phase 4: Cleanup

#### [MODIFY] [UserContext.tsx](file:///c:/Users/clara/OneDrive/Documentos/Pareto%20ERP/frontend/src/context/UserContext.tsx)
- Remove `TeamId` type alias entirely

#### [MODIFY] [page.tsx](file:///c:/Users/clara/OneDrive/Documentos/Pareto%20ERP/frontend/src/app/tasks/page.tsx)
- Remove the `teamNameById` hardcoded map
- Remove `scheduleColumns` derived logic

---

## File Change Summary

| File | Change |
|------|--------|
| [UserContext.tsx](file:///c:/Users/clara/OneDrive/Documentos/Pareto%20ERP/frontend/src/context/UserContext.tsx) | Remove `TeamId`, keep dynamic |
| [SecondaryHeader.tsx](file:///c:/Users/clara/OneDrive/Documentos/Pareto%20ERP/frontend/src/components/layout/SecondaryHeader.tsx) | Replace hardcoded teams → `useRoles()` |
| [page.tsx](file:///c:/Users/clara/OneDrive/Documentos/Pareto%20ERP/frontend/src/app/tasks/page.tsx) | Team columns + today filter for "All Task" |
| [types.ts](file:///c:/Users/clara/OneDrive/Documentos/Pareto%20ERP/frontend/src/components/modules/tasks/types.ts) | Minor cleanup |

---

## Verification Plan

### Visual
- Open `/settings?tab=roles` and create roles: "Vendas", "Marketing", "Financeiro"
- Open `/tasks?tab=schedule` → verify "All Task" shows columns: `Geral | Vendas | Marketing | Financeiro`
- Verify columns are visible even when empty
- Create a task with `dueDate` = today → verify it appears in correct column
- Create a task with `dueDate` = yesterday → verify it does NOT appear
- Open team dropdown → verify it lists roles from Settings, not hardcoded values

### Edge Cases
- No roles created → "All Task" only shows "Geral" column
- Task with no `teamId` → defaults to "Geral" column
