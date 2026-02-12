# Performance Investigation Plan

## Problem Summary
- **INP (Interaction to Next Paint)**: 720ms (should be < 200ms)
- **LCP**: 0.42s (good)
- **CLS**: 0.00 (good)
- **Trigger**: "keyboard" interaction

The high INP on keyboard interactions suggests the bottleneck is in **React re-renders during typing**, not in initial page load or API calls.

---

## Layer Analysis

### 1. Database Layer (SQLite)
**Status**: Likely NOT the bottleneck
- Using aiosqlite (async, non-blocking)
- Simple CRUD operations on small tables
- No N+1 queries detected in service.py

**Diagnostic**: Added timing middleware to log slow requests

### 2. Backend Layer (FastAPI)
**Status**: Likely NOT the bottleneck
- Async handlers with proper session management
- No heavy computation in endpoints

**Diagnostic Added**:
```python
# main.py - Logs requests > 100ms
@app.middleware("http")
async def timing_middleware(request, call_next):
    # ... logs [SLOW] if > 100ms
```

### 3. Frontend Layer (React/Next.js)
**Status**: LIKELY BOTTLENECK 🎯
- `ChecklistView.tsx` uses controlled input (`useState`)
- Every keystroke triggers:
  1. `setInputValue()` → re-render
  2. Parent component re-renders all children
  3. Task list re-renders even when unchanged

---

## Proposed Fixes

### Fix 1: Memoize Task List Components
Wrap task items with `React.memo()` to prevent re-renders when only input changes.

```tsx
// ChecklistView.tsx
const TaskItem = React.memo(({ task, onCheck, onClick, onDelete }) => {
    // ... task rendering
});
```

### Fix 2: Debounce Input State
Reduce state updates frequency during typing:

```tsx
import { useDeferredValue } from 'react'

const [inputValue, setInputValue] = useState('')
const deferredInput = useDeferredValue(inputValue)
```

### Fix 3: Use `useTransition` for Non-Urgent Updates
Mark task filtering/sorting as non-urgent:

```tsx
const [isPending, startTransition] = useTransition()

const handleInputChange = (e) => {
    setInputValue(e.target.value) // Urgent
    startTransition(() => {
        // Non-urgent filtering
    })
}
```

### Fix 4: Remove Multiple Backend Instances
**Observed**: 4 uvicorn instances running simultaneously!
This wastes resources and may cause DB lock contention.

---

## Immediate Actions

1. **Kill extra backend instances** (keep only 1)
2. **Add React.memo to task items**
3. **Monitor backend timing logs**
4. **Re-test INP after fixes**

---

## Verification

After applying fixes, INP should drop to < 200ms.
Use Chrome DevTools Performance panel to confirm.
