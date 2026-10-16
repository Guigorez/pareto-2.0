import axios from 'axios';
import Cookies from 'js-cookie';

type ClerkWindow = Window & {
    Clerk?: {
        session?: { getToken: () => Promise<string | null> };
        user?: { primaryEmailAddress?: { emailAddress?: string | null } | null } | null;
    };
};

export function getApiUrl(): string {
    const url = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';
    // Remove trailing slashes
    const baseUrl = url.replace(/\/+$/, '');

    // Check if the URL already ends with /api/v1
    if (baseUrl.endsWith('/api/v1')) {
        return baseUrl;
    }

    // Check if it ends with /api but not /api/v1
    if (baseUrl.endsWith('/api')) {
         return `${baseUrl}/v1`;
    }

    return `${baseUrl}/api/v1`;
}

const api = axios.create({
    baseURL: getApiUrl(),
    withCredentials: true,
})

type TokenProvider = () => Promise<string | null>;
type EmailProvider = () => string | null | undefined;

let customTokenProvider: TokenProvider | null = null;
let customEmailProvider: EmailProvider | null = null;

export function setApiAuthProviders(
    getToken: TokenProvider,
    getEmail?: EmailProvider
) {
    customTokenProvider = getToken;
    customEmailProvider = getEmail || null;
}

api.interceptors.request.use(async (config) => {
    const companySlug = Cookies.get('pareto_company_slug');
    if (companySlug && !config.headers['X-Company-Slug']) {
        config.headers['X-Company-Slug'] = companySlug;
    }

    // 1. Prioritize registered React auth provider (direct from useAuth/useUser)
    if (customTokenProvider && !config.headers['Authorization']) {
        try {
            const token = await customTokenProvider();
            if (token) {
                config.headers['Authorization'] = `Bearer ${token}`;
            }
        } catch (e) {
            console.error("[API] Failed to get Clerk token from provider", e);
        }
    }
    if (customEmailProvider && !config.headers['X-User-Email']) {
        try {
            const email = customEmailProvider();
            if (email) {
                config.headers['X-User-Email'] = email;
            }
        } catch (e) {
            console.error("[API] Failed to get email from provider", e);
        }
    }

    // 2. Fallback to window.Clerk if available
    if (typeof window !== 'undefined') {
        const clerk = (window as ClerkWindow).Clerk;
        if (clerk) {
            if (!config.headers['Authorization'] && clerk.session) {
                try {
                    const token = await clerk.session.getToken();
                    if (token) {
                        config.headers['Authorization'] = `Bearer ${token}`;
                    }
                } catch (e) {
                    console.error("[API] Failed to get Clerk token from window", e);
                }
            }
            if (!config.headers['X-User-Email'] && clerk.user) {
                const email = clerk.user.primaryEmailAddress?.emailAddress;
                if (email) config.headers['X-User-Email'] = email;
            }
        }
    }

    return config;
})

api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (axios.isCancel(error)) {
            return Promise.reject(error)
        }
        const status = error.response?.status ?? 'Network Error';
        const data = error.response?.data ?? error.message;
        if (status !== 404) {
            console.error("[API Error]", status, data);
        }
        return Promise.reject(error)
    }
)

export default api
