import axios, { type InternalAxiosRequestConfig } from 'axios';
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

type RetryableRequestConfig = InternalAxiosRequestConfig & { __retryCount?: number };

const RETRY_DELAYS_MS = [400, 1200];
const RETRYABLE_METHODS = new Set(['get', 'head']);
const RETRYABLE_STATUSES = new Set([502, 503, 504]);

function shouldRetryRequest(
    config: RetryableRequestConfig | undefined,
    hasResponse: boolean,
    status: number | undefined,
    code: string | undefined,
): boolean {
    if (!config) return false;
    const method = (config.method || 'get').toLowerCase();
    if (!RETRYABLE_METHODS.has(method)) return false;
    const retryCount = config.__retryCount ?? 0;
    if (retryCount >= RETRY_DELAYS_MS.length) return false;
    if (config.signal && (config.signal as AbortSignal).aborted) return false;
    const isNetworkFailure = !hasResponse || code === 'ECONNABORTED' || code === 'ERR_NETWORK';
    const isTransientStatus = status !== undefined && RETRYABLE_STATUSES.has(status);
    return isNetworkFailure || isTransientStatus;
}

api.interceptors.response.use(
    (response) => response,
    async (error) => {
        if (axios.isCancel(error)) {
            return Promise.reject(error)
        }
        const config = error?.config as RetryableRequestConfig | undefined;
        const status = error?.response?.status as number | undefined;
        if (shouldRetryRequest(config, Boolean(error?.response), status, error?.code)) {
            const retryCount = config!.__retryCount ?? 0;
            config!.__retryCount = retryCount + 1;
            await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[retryCount]));
            if (axios.isCancel(error)) {
                return Promise.reject(error);
            }
            if (config?.signal && (config.signal as AbortSignal).aborted) {
                return Promise.reject(error);
            }
            return api(config!);
        }
        const logStatus = status ?? 'Network Error';
        const data = error?.response?.data ?? error?.message;
        if (logStatus !== 404) {
            console.error("[API Error]", logStatus, data);
        }
        return Promise.reject(error)
    }
)

export default api
