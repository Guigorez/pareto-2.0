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

    // Fallback pass token directly as header to avoid cross-origin cookie drops
    const sessionToken = Cookies.get('better-auth.session_token');
    if (sessionToken) {
        config.headers['Authorization'] = `Bearer ${sessionToken}`;
    }

    return config;
})

// Interceptor para lidar com erro de autenticação (401)
api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response?.status === 401) {
            // Se a API retornar 401, redireciona para login
            if (typeof window !== 'undefined') {
                window.location.href = '/login'
            }
        }
        return Promise.reject(error)
    }
)

export default api
