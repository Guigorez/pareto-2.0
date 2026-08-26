import api from '@/services/api';

export interface HomeHubData {
    my_day: {
        pending_tasks: number;
        next_task: {
            title: string;
            due_date: string | null;
            priority: string;
        } | null;
        unread_notifications: number;
        recent_mentions: unknown[];
    };
    team: {
        active_imports: number;
        team_tasks_pending: number;
        sales_today: number;
        role_context: string;
    };
}

export const fetchHomeHub = async (): Promise<HomeHubData> => {
    const response = await api.get('/home/hub');
    return response.data;
};
