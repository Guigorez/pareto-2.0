import api from '@/services/api';

/**
 * Tasks and Calendar Events API Client
 * =====================================
 * Functions for CRUD operations on tasks and calendar events.
 */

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
    const response = await api.get<TaskResponse[]>('/tasks/tasks', { params, headers });
    return response.data;
}

export async function fetchTask(taskId: number, headers?: Record<string, string>): Promise<TaskResponse> {
    const response = await api.get<TaskResponse>(`/tasks/tasks/${taskId}`, { headers });
    return response.data;
}

export async function createTask(task: TaskCreate, headers?: Record<string, string>): Promise<TaskResponse> {
    const response = await api.post<TaskResponse>('/tasks/tasks', task, { headers });
    return response.data;
}

export async function updateTask(taskId: number, task: TaskUpdate, headers?: Record<string, string>): Promise<TaskResponse> {
    const response = await api.put<TaskResponse>(`/tasks/tasks/${taskId}`, task, { headers });
    return response.data;
}

export async function deleteTask(taskId: number, headers?: Record<string, string>): Promise<void> {
    await api.delete(`/tasks/tasks/${taskId}`, { headers });
}

export async function lockTask(taskId: number, headers?: Record<string, string>): Promise<TaskResponse> {
    const response = await api.post<TaskResponse>(`/tasks/tasks/${taskId}/lock`, {}, { headers });
    return response.data;
}

export async function unlockTask(taskId: number, headers?: Record<string, string>): Promise<TaskResponse> {
    const response = await api.post<TaskResponse>(`/tasks/tasks/${taskId}/unlock`, {}, { headers });
    return response.data;
}

// =============================================================================
// CALENDAR EVENT CRUD
// =============================================================================

export async function fetchEvents(): Promise<CalendarEventResponse[]> {
    const response = await api.get<CalendarEventResponse[]>('/tasks/events');
    return response.data;
}

export async function fetchEvent(eventId: number): Promise<CalendarEventResponse> {
    const response = await api.get<CalendarEventResponse>(`/tasks/events/${eventId}`);
    return response.data;
}

export async function createEvent(event: CalendarEventCreate): Promise<CalendarEventResponse> {
    const response = await api.post<CalendarEventResponse>('/tasks/events', event);
    return response.data;
}

export async function updateEvent(eventId: number, event: CalendarEventUpdate): Promise<CalendarEventResponse> {
    const response = await api.put<CalendarEventResponse>(`/tasks/events/${eventId}`, event);
    return response.data;
}

export async function deleteEvent(eventId: number): Promise<void> {
    await api.delete(`/tasks/events/${eventId}`);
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
    const response = await api.get<BoardColumnResponse[]>('/tasks/columns');
    return response.data;
}

export async function createColumn(column: BoardColumnCreate): Promise<BoardColumnResponse> {
    const response = await api.post<BoardColumnResponse>('/tasks/columns', column);
    return response.data;
}

export async function updateColumn(columnId: string, column: BoardColumnUpdate): Promise<BoardColumnResponse> {
    const response = await api.put<BoardColumnResponse>(`/tasks/columns/${columnId}`, column);
    return response.data;
}

export async function deleteColumn(columnId: string): Promise<void> {
    await api.delete(`/tasks/columns/${columnId}`);
}
