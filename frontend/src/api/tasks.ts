/**
 * Tasks and Calendar Events API Client
 * =====================================
 * Functions for CRUD operations on tasks and calendar events.
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api/v1';

// =============================================================================
// TYPES (matching backend schemas)
// =============================================================================

export interface UserSchema {
    id: string;
    name: string;
    avatar?: string;
}

export interface SubtaskSchema {
    id: string;
    title: string;
    completed: boolean;
}

export interface TaskResponse {
    id: number;
    title: string;
    description?: string;
    status: string;
    priority: string;
    start_date?: string;
    due_date?: string;
    completed_at?: string;
    project?: string;
    visibility_scope?: string;
    owner_id?: string;
    team_id?: string;
    edit_lock_user_id?: string;
    edit_lock_at?: string;
    tags: string[];
    assignees: UserSchema[];
    subtasks: SubtaskSchema[];
    created_at: string;
    updated_at: string;
}

export interface TaskCreate {
    title: string;
    description?: string;
    status?: string;
    priority?: string;
    start_date?: string;
    due_date?: string;
    project?: string;
    visibility_scope?: string;
    owner_id?: string;
    team_id?: string;
    tags?: string[];
    assignees?: UserSchema[];
    subtasks?: SubtaskSchema[];
}

export interface TaskUpdate {
    title?: string;
    description?: string;
    status?: string;
    priority?: string;
    start_date?: string;
    due_date?: string;
    project?: string;
    visibility_scope?: string;
    owner_id?: string;
    team_id?: string;
    tags?: string[];
    assignees?: UserSchema[];
    subtasks?: SubtaskSchema[];
}

export interface CalendarEventResponse {
    id: number;
    title: string;
    description?: string;
    start_date: string;
    end_date: string;
    event_type: string;
    color?: string;
    created_at: string;
    updated_at: string;
}

export interface CalendarEventCreate {
    title: string;
    description?: string;
    start_date: string;
    end_date: string;
    event_type?: string;
    color?: string;
}

export interface CalendarEventUpdate {
    title?: string;
    description?: string;
    start_date?: string;
    end_date?: string;
    event_type?: string;
    color?: string;
}

// =============================================================================
// TASK CRUD
// =============================================================================

export async function fetchTasks(
    params?: { status?: string; scope?: string; owner_id?: string; team_id?: string },
    headers?: Record<string, string>
): Promise<TaskResponse[]> {
    const url = new URL(`${API_BASE}/tasks/tasks`);
    if (params?.status) url.searchParams.set('status', params.status);
    if (params?.scope) url.searchParams.set('scope', params.scope);
    if (params?.owner_id) url.searchParams.set('owner_id', params.owner_id);
    if (params?.team_id) url.searchParams.set('team_id', params.team_id);

    const response = await fetch(url.toString(), { headers });
    if (!response.ok) throw new Error('Failed to fetch tasks');
    return response.json();
}

export async function fetchTask(taskId: number, headers?: Record<string, string>): Promise<TaskResponse> {
    const response = await fetch(`${API_BASE}/tasks/tasks/${taskId}`, { headers });
    if (!response.ok) throw new Error('Task not found');
    return response.json();
}

export async function createTask(task: TaskCreate, headers?: Record<string, string>): Promise<TaskResponse> {
    const response = await fetch(`${API_BASE}/tasks/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(headers || {}) },
        body: JSON.stringify(task),
    });
    if (!response.ok) throw new Error('Failed to create task');
    return response.json();
}

export async function updateTask(taskId: number, task: TaskUpdate, headers?: Record<string, string>): Promise<TaskResponse> {
    const response = await fetch(`${API_BASE}/tasks/tasks/${taskId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...(headers || {}) },
        body: JSON.stringify(task),
    });
    if (!response.ok) throw new Error('Failed to update task');
    return response.json();
}

export async function deleteTask(taskId: number, headers?: Record<string, string>): Promise<void> {
    const response = await fetch(`${API_BASE}/tasks/tasks/${taskId}`, {
        method: 'DELETE',
        headers,
    });
    if (!response.ok) throw new Error('Failed to delete task');
}

export async function lockTask(taskId: number, headers?: Record<string, string>): Promise<TaskResponse> {
    const response = await fetch(`${API_BASE}/tasks/tasks/${taskId}/lock`, {
        method: 'POST',
        headers,
    });

    if (!response.ok) {
        throw new Error('Failed to lock task');
    }

    return response.json();
}

export async function unlockTask(taskId: number, headers?: Record<string, string>): Promise<TaskResponse> {
    const response = await fetch(`${API_BASE}/tasks/tasks/${taskId}/unlock`, {
        method: 'POST',
        headers,
    });

    if (!response.ok) {
        throw new Error('Failed to unlock task');
    }

    return response.json();
}

// =============================================================================
// CALENDAR EVENT CRUD
// =============================================================================

export async function fetchEvents(): Promise<CalendarEventResponse[]> {
    const response = await fetch(`${API_BASE}/tasks/events`);
    if (!response.ok) throw new Error('Failed to fetch events');
    return response.json();
}

export async function fetchEvent(eventId: number): Promise<CalendarEventResponse> {
    const response = await fetch(`${API_BASE}/tasks/events/${eventId}`);
    if (!response.ok) throw new Error('Event not found');
    return response.json();
}

export async function createEvent(event: CalendarEventCreate): Promise<CalendarEventResponse> {
    const response = await fetch(`${API_BASE}/tasks/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(event),
    });
    if (!response.ok) throw new Error('Failed to create event');
    return response.json();
}

export async function updateEvent(eventId: number, event: CalendarEventUpdate): Promise<CalendarEventResponse> {
    const response = await fetch(`${API_BASE}/tasks/events/${eventId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(event),
    });
    if (!response.ok) throw new Error('Failed to update event');
    return response.json();
}

export async function deleteEvent(eventId: number): Promise<void> {
    const response = await fetch(`${API_BASE}/tasks/events/${eventId}`, {
        method: 'DELETE',
    });
    if (!response.ok) throw new Error('Failed to delete event');
}

// =============================================================================
// BOARD COLUMN CRUD
// =============================================================================

export interface BoardColumnResponse {
    id: string;
    title: string;
    order: number;
    color?: string;
    created_at: string;
    updated_at: string;
}

export interface BoardColumnCreate {
    id: string;
    title: string;
    order: number;
    color?: string;
}

export interface BoardColumnUpdate {
    title?: string;
    order?: number;
    color?: string;
}

export async function fetchColumns(): Promise<BoardColumnResponse[]> {
    const response = await fetch(`${API_BASE}/tasks/columns`);
    if (!response.ok) throw new Error('Failed to fetch columns');
    return response.json();
}

export async function createColumn(column: BoardColumnCreate): Promise<BoardColumnResponse> {
    const response = await fetch(`${API_BASE}/tasks/columns`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(column),
    });
    if (!response.ok) throw new Error('Failed to create column');
    return response.json();
}

export async function updateColumn(columnId: string, column: BoardColumnUpdate): Promise<BoardColumnResponse> {
    const response = await fetch(`${API_BASE}/tasks/columns/${columnId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(column),
    });
    if (!response.ok) throw new Error('Failed to update column');
    return response.json();
}

export async function deleteColumn(columnId: string): Promise<void> {
    const response = await fetch(`${API_BASE}/tasks/columns/${columnId}`, {
        method: 'DELETE',
    });
    if (!response.ok) throw new Error('Failed to delete column');
}
