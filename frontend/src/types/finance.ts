export type PostingType = 'payable' | 'receivable';
export type PostingStatus = 'pending' | 'paid' | 'overdue';

export interface Attachment {
    name: string;
    url: string;
}

export interface FinancialPosting {
    id: number;
    type: PostingType;
    title: string;
    category: string;
    due_date: string; // ISO Date
    payment_date?: string | null; // ISO Date
    amount: number;
    fines?: number;
    interest?: number;
    status: PostingStatus;
    barcode?: string | null;
    beneficiary: string;
    observation?: string | null;
    attachments: Attachment[];
    created_at: string;
    updated_at: string;
}

export interface RecurrenceCreate {
    count: number;
    period: string;
}

export interface PostingCreate {
    type: PostingType;
    title: string;
    category: string;
    due_date: string;
    payment_date?: string | null;
    amount: number;
    fines?: number;
    interest?: number;
    status?: PostingStatus;
    barcode?: string | null;
    beneficiary: string;
    observation?: string | null;
    recurrence?: RecurrenceCreate;
    attachments?: Attachment[];
}

export interface PostingUpdate {
    type?: PostingType;
    title?: string;
    category?: string;
    due_date?: string;
    payment_date?: string | null;
    amount?: number;
    fines?: number;
    interest?: number;
    status?: PostingStatus;
    barcode?: string | null;
    beneficiary?: string;
    observation?: string | null;
    recurrence?: RecurrenceCreate;
    attachments?: Attachment[];
}

export interface PostingFilters {
    status?: PostingStatus;
    type?: PostingType;
    start_date?: string;
    end_date?: string;
    offset?: number;
    limit?: number;
}
