import axios from 'axios';

const api = axios.create({
    baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1',
    withCredentials: true, // Importante: envia cookies de sessão
})

// Interceptor para lidar com erro de autenticação (401)
api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response?.status === 401) {
            // Se a API retornar 401, redireciona para login
            if (typeof window !== 'undefined') {
                window.location.replace('/login')
            }
        }
        return Promise.reject(error)
    }
)

export default api
