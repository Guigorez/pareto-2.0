import axios from 'axios';
import Cookies from 'js-cookie';

const api = axios.create({
    baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1',
    withCredentials: true, // Importante: envia cookies de sessão
})

// Intercept request to add headers
api.interceptors.request.use((config) => {
    const companySlug = Cookies.get('pareto_company_slug');
    if (companySlug) {
        config.headers['X-Company-Slug'] = companySlug;
    }

    return config;
})

// Interceptor para tratamento de erros genéricos
api.interceptors.response.use(
    (response) => response,
    (error) => {
        // Log de erro centralizado
        console.error("[API Error]", error.response?.status, error.response?.data);
        return Promise.reject(error)
    }
)

export default api
