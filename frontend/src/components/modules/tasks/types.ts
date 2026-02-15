/**
 * @file types.ts
 * @description Tipos e interfaces do módulo de Tarefas.
 *              Dados mock foram movidos para mockData.ts.
 */

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'done';
export type TaskScope = 'general' | 'team' | 'personal';

export interface User {
    id: string;
    name: string;
    email?: string;
    avatar: string;
    teams?: string[];
    role?: 'admin' | 'supervisor' | 'user' | 'gerente';
}

export interface Subtask {
    id: string;
    title: string;
    description?: string;
    completed: boolean;
}

export interface Comment {
    id: string;
    userId: string;
    text: string;
    createdAt: string;
}

export interface Attachment {
    id: string;
    name: string;
    url: string;
    size?: string;
    type: 'image' | 'file';
}

export interface Task {
    id: string;
    title: string;
    description?: string;
    status: TaskStatus;
    priority: TaskPriority;
    startDate: string; // ISO Date "2024-02-11"
    dueDate: string;   // ISO Date "2024-02-14"
    completedAt?: string; // ISO DateTime when task was completed
    visibilityScope?: TaskScope;
    ownerId?: string;
    teamId?: string;
    editLockUserId?: string;
    editLockAt?: string;
    assignees: User[];
    tags: string[];
    project?: string;
    subtasks?: Subtask[];
    comments?: Comment[];
    attachments?: Attachment[];
    recurrence?: string; // 'none', 'daily', 'weekly', 'monthly'
}

// --- Calendar Types ---
export type CalendarViewMode = 'day' | 'week' | 'month';

export interface CalendarEvent {
    id: string;
    title: string;
    description?: string;
    startDate: string; // ISO DateTime
    endDate: string;   // ISO DateTime
    type: 'meeting' | 'reminder' | 'task' | 'other';
    color?: string;    // Optional custom color
    recurrence?: string; // 'none', 'daily', 'weekly', 'monthly'
}

// --- Usuário Atual (Placeholder até integração Auth) ---
export const CURRENT_USER: User = {
    id: 'current',
    name: 'Clara',
    avatar: 'https://github.com/shadcn.png',
    teams: ['marketing']
};

// --- Tarefas Iniciais (Estado vazio por padrão) ---
// Em produção, isso virá de uma API ou contexto global
export const INITIAL_TASKS: Task[] = [];

// Re-export para compatibilidade temporária durante migração
export { LEGACY_MOCK_USERS as MOCK_USERS, LEGACY_MOCK_TASKS as MOCK_TASKS } from './mockData';
