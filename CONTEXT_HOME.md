# Home Module Context

## Overview
The Home module serves as the primary landing page or "Hub" for the user upon logging in. It aggregates key metrics and actionable items from various other modules into a unified 360-degree view, separated into "Individual" and "Team" layers.

## Core Domain & Logic
1. **Individual Layer ("My Day"):**
   - **Tasks:** Queries the `Task` module to show the count of pending tasks assigned to the current user, prioritizing those in "todo" or "in_progress".
   - **Next Actions:** Highlights the single most urgent task based on its `due_date`.
   - **Notifications:** Pulls unread notifications from the `Notification` module.
   - **Mentions:** Scans `OperationNote` from the Purchase module to highlight recent @mentions directed at the user, ensuring they don't miss important logistical updates.
2. **Team Layer:**
   - **Imports:** Queries the `ImportOperation` module for active imports (excluding completed/cancelled ones) to provide a high-level view of ongoing logistics.
   - **Sales:** Provides a real-time (or near real-time) snapshot of the current day's sales performance (integration placeholder in the code currently).

## Key Components
- `get_home_hub()` router: Aggregates data asynchronously from `Task`, `Notification`, `OperationNote`, and `ImportOperation` based on the user's ID and role.
