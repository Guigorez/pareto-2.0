/**
 * @file mockData.ts
 * @description Arquivo de referência com dados mock originais.
 *              Preservado para documentação da lógica inicial.
 *              NÃO DEVE SER IMPORTADO EM PRODUÇÃO.
 */

import { Task, User, TaskStatus, TaskPriority } from './types';

// --- MOCK USERS (Referência) ---
// Esses usuários eram usados como placeholder antes da integração com autenticação.
export const LEGACY_MOCK_USERS: User[] = [
    { id: '1', name: 'Sarah Smither', avatar: 'https://i.pravatar.cc/150?u=1' },
    { id: '2', name: 'Kiara Laras', avatar: 'https://i.pravatar.cc/150?u=2' },
    { id: '3', name: 'Joe Tesla', avatar: 'https://i.pravatar.cc/150?u=3' },
    { id: '4', name: 'Tania', avatar: 'https://i.pravatar.cc/150?u=4' },
];

// --- MOCK TASKS (Referência) ---
// Tarefas de exemplo usadas durante o desenvolvimento do conceito.
// Lógica de campos:
//   - id: identificador único (ex: 't1', 't2')
//   - title: título da tarefa
//   - status: 'todo' | 'in_progress' | 'review' | 'done'
//   - priority: 'low' | 'medium' | 'high' | 'urgent'
//   - startDate / dueDate: datas ISO (ex: '2024-06-05')
//   - assignees: array de User[]
//   - tags: categorias (ex: ['Design', 'Dev'])
//   - project: nome do projeto associado

export const LEGACY_MOCK_TASKS: Task[] = [
    {
        id: 't1',
        title: 'Submit Final Screens',
        status: 'done',
        priority: 'high',
        startDate: '2024-06-05',
        dueDate: '2024-06-07',
        assignees: [LEGACY_MOCK_USERS[0], LEGACY_MOCK_USERS[1]],
        tags: ['Design'],
        project: 'ABC Dashboard'
    },
    {
        id: 't2',
        title: 'Client Feedback Meeting',
        status: 'done',
        priority: 'medium',
        startDate: '2024-06-06',
        dueDate: '2024-06-06',
        assignees: [LEGACY_MOCK_USERS[2]],
        tags: ['Meeting'],
        project: 'ABC Dashboard'
    },
    {
        id: 't3',
        title: 'UI Testing',
        status: 'in_progress',
        priority: 'urgent',
        startDate: '2024-06-07',
        dueDate: '2024-06-09',
        assignees: [LEGACY_MOCK_USERS[1]],
        tags: ['Dev'],
        project: 'Sinen Dashboard'
    },
    {
        id: 't4',
        title: 'Prototype Testing',
        status: 'todo',
        priority: 'urgent',
        startDate: '2024-06-08',
        dueDate: '2024-06-10',
        assignees: [LEGACY_MOCK_USERS[0], LEGACY_MOCK_USERS[2], LEGACY_MOCK_USERS[3]],
        tags: ['Testing'],
        project: 'Tringle Website'
    },
    {
        id: 't5',
        title: 'Finalize UI Screens',
        status: 'in_progress',
        priority: 'medium',
        startDate: '2024-06-09',
        dueDate: '2024-06-12',
        assignees: [LEGACY_MOCK_USERS[0]],
        tags: ['Design'],
        project: 'Sosro Mobile App'
    },
    {
        id: 't6',
        title: 'Update Style Guide',
        status: 'todo',
        priority: 'low',
        startDate: '2024-06-11',
        dueDate: '2024-06-13',
        assignees: [LEGACY_MOCK_USERS[1]],
        tags: ['Design'],
        project: 'ABC Dashboard'
    }
];

/**
 * Lógica de Progresso (baseada no status):
 * - todo: 0%
 * - in_progress: 25%
 * - review: 55%
 * - done: 100%
 */
export const getProgressByStatus = (status: TaskStatus): number => {
    switch (status) {
        case 'done': return 100;
        case 'review': return 55;
        case 'in_progress': return 25;
        default: return 0;
    }
};

/**
 * Cores das colunas (referência):
 * - todo: slate/gray
 * - in_progress: blue
 * - review: orange
 * - done: green
 */
