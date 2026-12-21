import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
}));

vi.mock('@/services/api', () => ({
    default: mocks,
    getApiUrl: () => 'http://localhost:8000/api/v1',
}));

import {
    deleteOperationDocument,
    getOperationDocuments,
    uploadOperationDocument,
} from '@/api/purchase';

describe('purchase operation documents API client', () => {
    beforeEach(() => {
        mocks.get.mockReset();
        mocks.post.mockReset();
        mocks.delete.mockReset();
    });

    it('lists documents with the existing operation document contract', async () => {
        const document = {
            id: 3,
            operation_id: 5,
            doc_type: 'bl',
            file_name: 'bl.pdf',
            file_url: '/api/v1/purchase/operations/documents/file/bl.pdf',
            uploaded_at: '2026-12-14T10:00:00Z',
        };
        mocks.get.mockResolvedValue({ data: [document] });

        await expect(getOperationDocuments(5)).resolves.toEqual([document]);
        expect(mocks.get).toHaveBeenCalledWith('/purchase/operations/5/documents');
    });

    it('uploads the file with doc_type as query and multipart body', async () => {
        const file = new File(['conteudo'], 'pi.pdf', { type: 'application/pdf' });
        const uploaded = {
            id: 4,
            operation_id: 5,
            doc_type: 'proforma',
            file_name: 'pi.pdf',
            file_url: '/api/v1/purchase/operations/documents/file/pi.pdf',
            uploaded_at: '2026-12-14T11:00:00Z',
        };
        mocks.post.mockResolvedValue({ data: uploaded });

        await expect(uploadOperationDocument(5, 'proforma', file)).resolves.toEqual(uploaded);

        const [url, body, config] = mocks.post.mock.calls[0];
        expect(url).toBe('/purchase/operations/5/documents/upload?doc_type=proforma');
        expect(body).toBeInstanceOf(FormData);
        expect((body as FormData).get('file')).toBe(file);
        expect(config).toEqual({ headers: { 'Content-Type': 'multipart/form-data' } });
    });

    it('deletes documents by id using the shared document endpoint', async () => {
        mocks.delete.mockResolvedValue({ data: { ok: true } });

        await deleteOperationDocument(9);

        expect(mocks.delete).toHaveBeenCalledWith('/purchase/operations/documents/9');
    });
});
