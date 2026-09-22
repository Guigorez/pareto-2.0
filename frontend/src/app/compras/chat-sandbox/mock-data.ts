export interface SandboxUser {
    id: string;
    name: string;
    email: string;
    role: string;
    avatar?: string;
    isCurrentUser?: boolean;
    status: 'online' | 'idle' | 'offline';
}

export interface SandboxAttachment {
    id: string;
    name: string;
    docType: 'ci' | 'pl' | 'bl' | 'comprovante' | 'geral';
    size: string;
    url?: string;
}

export interface SandboxSystemEvent {
    title: string;
    badge: string;
    highlightValue?: string;
}

export interface SandboxReaction {
    emoji: string;
    count: number;
    hasReacted?: boolean;
}

export interface SandboxMessage {
    id: number;
    author: SandboxUser;
    content: string;
    createdAt: string;
    isSystemEvent?: boolean;
    systemEvent?: SandboxSystemEvent;
    attachment?: SandboxAttachment;
    reactions?: SandboxReaction[];
    replyTo?: {
        authorName: string;
        snippet: string;
    };
}

export interface OperationContextSummary {
    id: number;
    name: string;
    containerType: string;
    supplier: string;
    status: string;
    totalFobUsd: number;
    exchangeRate: number;
    freightUsd: number;
}

export const REAL_OPERATION_CONTEXT: OperationContextSummary = {
    id: 38,
    name: 'Container #5',
    containerType: '40\' HC',
    supplier: 'Ningbo Juxing Import & Export Co.',
    status: 'Estufagem',
    totalFobUsd: 68400.0,
    exchangeRate: 5.60,
    freightUsd: 14000.0,
};

export const MOCK_USERS: SandboxUser[] = [
    {
        id: 'user_matheus',
        name: 'Matheus Sampaio',
        email: 'matheus.sampaio@animoshop.com.br',
        role: 'Coordenador de Compras',
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
        isCurrentUser: true,
        status: 'online',
    },
    {
        id: 'user_fernando',
        name: 'Fernando Nery',
        email: 'fernando.nery@animoshop.com.br',
        role: 'Compras & Suprimentos',
        avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
        status: 'online',
    },
    {
        id: 'user_camila',
        name: 'Camila Oliveira',
        email: 'camila.oliveira@animoshop.com.br',
        role: 'Operações & Financeiro',
        avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
        status: 'online',
    },
    {
        id: 'user_diretoria',
        name: 'Diretoria',
        email: 'diretoria@animoshop.com.br',
        role: 'Alçada Executiva',
        avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80',
        status: 'idle',
    },
];

export const INITIAL_MESSAGES: SandboxMessage[] = [
    {
        id: 301,
        author: {
            id: 'system',
            name: 'Sistema Pareto',
            email: 'system@pareto.io',
            role: 'Sistema',
            status: 'online',
        },
        content: 'Operação iniciada por Fernando Nery · 15 Set 2026, 09:14',
        createdAt: '2026-09-15T09:14:00Z',
        isSystemEvent: true,
    },
    {
        id: 302,
        author: MOCK_USERS[0], // Matheus Sampaio (Current User)
        content: 'Obrigado por sinalizar a grade de produção, Fernando. Conferimos os volumes do Container #5 (64.8 m³) e o frete de US$ 14.000,00 cotado com a Maersk. Vamos manter a atualização a cada 2 dias até o embarque.',
        createdAt: '2026-09-15T09:37:00Z',
        reactions: [
            { emoji: '👍', count: 2, hasReacted: true },
        ],
    },
    {
        id: 303,
        author: MOCK_USERS[1], // Fernando Nery
        content: 'Perfeito. A fábrica de Ningbo confirmou que a estufagem finaliza amanhã cedo. O transfer do sinal de 30% precisa ser liquidado hoje para liberarem o Bill of Lading (BL) sem atrasos.',
        createdAt: '2026-09-15T09:49:00Z',
    },
    {
        id: 304,
        author: {
            id: 'system',
            name: 'Sistema Pareto',
            email: 'system@pareto.io',
            role: 'Sistema',
            status: 'online',
        },
        content: 'Aprovação executiva concedida por Diretoria · 15 Set 2026, 14:40',
        createdAt: '2026-09-15T14:40:00Z',
        isSystemEvent: true,
        systemEvent: {
            title: 'Operação Aprovada',
            badge: 'Aprovada',
            highlightValue: 'Total FOB Aprovado: US$ 68.400,00',
        },
    },
    {
        id: 305,
        author: MOCK_USERS[2], // Camila Oliveira
        content: 'Acabei de enviar a ordem de fechamento de câmbio dos 30% (US$ 20.520,00). Anexei aqui o Packing List emitido pelo fornecedor para conferência.',
        createdAt: '2026-09-16T10:20:00Z',
        attachment: {
            id: 'doc_pl_05',
            name: 'Packing_List_Container_05.pdf',
            docType: 'pl',
            size: '284 KB',
            url: '#',
        },
        reactions: [
            { emoji: '📄', count: 2, hasReacted: true },
        ],
    },
    {
        id: 306,
        author: MOCK_USERS[0], // Matheus Sampaio (Current User)
        content: 'Excelente, Camila. Já autorizei o pagamento no sistema bancário. Assim que receber o comprovante Swift, anexe aqui no diário para registrarmos o marco financeiro.',
        createdAt: '2026-09-16T11:05:00Z',
        reactions: [
            { emoji: '✅', count: 2 },
        ],
    },
];
