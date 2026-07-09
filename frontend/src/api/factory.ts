import api from '@/services/api';

export interface SupplierFactory {
    id: number;
    name: string;
    signatory_company?: string;
    authorized_signatory?: string;
    authorized_signatory_2?: string;
    
    shipper_name?: string;
    shipper_address?: string;
    shipper_contact?: string;
    shipper_email?: string;
    
    factory_name?: string;
    factory_email?: string;
    factory_address?: string;
    
    beneficiary_name?: string;
    beneficiary_address?: string;
    beneficiary_account_number?: string;
    swift_code?: string;
    beneficiary_bank?: string;
    beneficiary_bank_address?: string;

    // Mold Fields
    mold_signatory_company?: string;
    mold_authorized_signatory?: string;
    mold_authorized_signatory_2?: string;
    mold_seller_name?: string;
    mold_seller_address?: string;
    mold_seller_phone?: string;
    mold_beneficiary_name?: string;
    mold_beneficiary_account?: string;
    mold_beneficiary_address?: string;
    mold_swift_code?: string;
    mold_beneficiary_bank?: string;
    mold_beneficiary_bank_address?: string;
    mold_bank_code?: string;
    mold_branch_code?: string;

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
