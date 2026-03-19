import axios from 'axios';
import Cookies from 'js-cookie';

const api = axios.create({
    baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1',
    withCredentials: true,
})

api.interceptors.request.use(async (config) => {
    const companySlug = Cookies.get('pareto_company_slug');
    if (companySlug) {
        config.headers['X-Company-Slug'] = companySlug;
    }

    if (typeof window !== 'undefined') {
        const clerk = (window as any).Clerk;
        if (clerk && clerk.session) {
            try {
                const token = await clerk.session.getToken();
                if (token) {
                    config.headers['Authorization'] = `Bearer ${token}`;
                }
            } catch (e) {
                console.error("Failed to get Clerk token", e);
            }
        }
    }

    return config;
})

api.interceptors.response.use(
    (response) => response,
    (error) => {
        console.error("[API Error]", error.response?.status, error.response?.data);
        return Promise.reject(error)
    }
)

export default api
