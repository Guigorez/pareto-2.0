import api from '@/services/api';

export interface SupplierFactory {
    id: number;
    company_id?: number;
    name: string;
    signatory_company?: string;
    authorized_signatory?: string;
    authorized_signatory_2?: string;
    
    shipper_name?: string;
    shipper_address?: string;
    shipper_contact?: string;
    shipper_email?: string;
    port_of_loading?: string;
    
    factory_name?: string;
    factory_email?: string;
    factory_address?: string;
    
    beneficiary_name?: string;
    beneficiary_address?: string;
    beneficiary_account_number?: string;
    swift_code?: string;
    beneficiary_bank?: string;
    beneficiary_bank_address?: string;

    created_at: string;
    updated_at: string;
}

export type SupplierFactoryCreate = Omit<SupplierFactory, 'id' | 'created_at' | 'updated_at'>;
export type SupplierFactoryUpdate = Partial<SupplierFactoryCreate>;

export const getFactories = async (search?: string): Promise<SupplierFactory[]> => {
    const params = search ? { search } : {};
    const response = await api.get(`/purchase/factories`, { params });
    return response.data;
};

export const getFactory = async (id: number): Promise<SupplierFactory> => {
    const response = await api.get(`/purchase/factories/${id}`);
    return response.data;
};

export const createFactory = async (data: SupplierFactoryCreate): Promise<SupplierFactory> => {
    const response = await api.post(`/purchase/factories`, data);
    return response.data;
};

export const updateFactory = async (id: number, data: SupplierFactoryUpdate): Promise<SupplierFactory> => {
    const response = await api.put(`/purchase/factories/${id}`, data);
    return response.data;
};

export const deleteFactory = async (id: number): Promise<void> => {
    await api.delete(`/purchase/factories/${id}`);
};

// --- Mold Factory ---

export interface MoldFactory {
    id: number;
    company_id?: number;
    name: string;
    logo_url?: string;
    signatory_company?: string;
    authorized_signatory?: string;
    authorized_signatory_2?: string;
    
    seller_name?: string;
    seller_address?: string;
    seller_phone?: string;
    port_of_loading?: string;
    
    beneficiary_name?: string;
    beneficiary_account?: string;
    beneficiary_address?: string;
    swift_code?: string;
    beneficiary_bank?: string;
    beneficiary_bank_address?: string;
    bank_code?: string;
    branch_code?: string;
}

export type MoldFactoryCreate = Omit<MoldFactory, 'id'>;
export type MoldFactoryUpdate = Partial<MoldFactoryCreate>;

export const getMoldFactories = async (search?: string): Promise<MoldFactory[]> => {
    const params = search ? { search } : {};
    const response = await api.get(`/purchase/mold-factories`, { params });
    return response.data;
};

export const getMoldFactory = async (id: number): Promise<MoldFactory> => {
    const response = await api.get(`/purchase/mold-factories/${id}`);
    return response.data;
};

export const createMoldFactory = async (data: MoldFactoryCreate): Promise<MoldFactory> => {
    const response = await api.post(`/purchase/mold-factories`, data);
    return response.data;
};

export const updateMoldFactory = async (id: number, data: MoldFactoryUpdate): Promise<MoldFactory> => {
    const response = await api.put(`/purchase/mold-factories/${id}`, data);
    return response.data;
};

export const deleteMoldFactory = async (id: number): Promise<void> => {
    await api.delete(`/purchase/mold-factories/${id}`);
};
