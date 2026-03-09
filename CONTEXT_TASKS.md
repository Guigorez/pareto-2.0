# Tasks Module Context

## Overview
The Tasks module provides a robust Kanban-style project management and calendar event system, integrated deeply into the rest of the application. It serves as the primary tool for individual and team organization, allowing tasks to be assigned, tracked, and prioritized.

## Core Domain & Logic
1. **Kanban Boards (`Task`, `BoardColumn`):** A fully-featured Kanban board system. Tasks have priority (low, medium, high, urgent), status (todo, in_progress, review, done), and can be grouped by project or tagged.
2. **Access Control & Visibility:** Tasks can be personal, team-oriented, or generally visible (`visibility_scope`). It supports task assignment via a JSON array (`assignees`) to multiple users.
3. **Edit Locks:** Prevents concurrent modification of a task by implementing a lock mechanism (`edit_lock_user_id`, `edit_lock_at`), ensuring data consistency when multiple people interact with the board.
4. **Subtasks:** Supports granular task breakdown via JSON arrays (`subtasks`), allowing for detailed tracking of a complex issue without cluttering the main board.
5. **Calendar Events (`CalendarEvent`):** Manages meetings, reminders, and deadline visualization on a calendar view. Includes start/end datetimes, event types, and color coding.

## Key Models
- `Task`: A single actionable item in the system.
- `BoardColumn`: Defines the workflow stages of the Kanban board.
- `CalendarEvent`: Time-bound items for meetings or reminders.
