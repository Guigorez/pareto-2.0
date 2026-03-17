import axios from 'axios';
import Cookies from 'js-cookie';
import { toast } from 'sonner';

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

// Interceptor para lidar com erro de autenticação (401) e erros de rede
let networkErrorToastShown = false;

api.interceptors.response.use(
    (response) => {
        // Reset the flag on successful request
        networkErrorToastShown = false;
        return response;
    },
    (error) => {
        if (error.response?.status === 401) {
            // Se a API retornar 401, redireciona para login
            if (typeof window !== 'undefined') {
                window.location.replace('/login')
            }
        } else if (error.isAxiosError && error.message === 'Network Error') {
            if (!networkErrorToastShown) {
                toast.error('Erro de conexão', {
                    description: 'Não foi possível conectar ao servidor. Verifique sua internet ou tente novamente mais tarde.'
                });
                networkErrorToastShown = true;

                // Reset after 5 seconds to allow showing it again if the error persists
                setTimeout(() => {
                    networkErrorToastShown = false;
                }, 5000);
            }
        }

        return Promise.reject(error)
    }
)

export default api
