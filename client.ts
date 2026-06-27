// ============================================================
// API CLIENT — Axios with automatic token refresh
// apps/web/src/shared/api/client.ts
// ============================================================

import axios, { type AxiosInstance, type AxiosRequestConfig } from 'axios';

class ApiClient {
  private readonly instance: AxiosInstance;
  private isRefreshing = false;
  private refreshSubscribers: Array<(token: string) => void> = [];

  constructor() {
    this.instance = axios.create({
      baseURL: import.meta.env.VITE_API_URL ?? '',
      timeout: 30_000,
      headers: { 'Content-Type': 'application/json' },
    });

    this.setupInterceptors();
  }

  private setupInterceptors(): void {
    // Request: attach token
    this.instance.interceptors.request.use((config) => {
      const token = this.getStoredToken();
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      return config;
    });

    // Response: handle 401 with refresh
    this.instance.interceptors.response.use(
      (response) => response,
      async (error) => {
        const originalRequest = error.config as AxiosRequestConfig & { _retry?: boolean };

        if (error.response?.status === 401 && !originalRequest._retry) {
          if (this.isRefreshing) {
            return new Promise((resolve) => {
              this.refreshSubscribers.push((token: string) => {
                if (originalRequest.headers) {
                  originalRequest.headers.Authorization = `Bearer ${token}`;
                }
                resolve(this.instance(originalRequest));
              });
            });
          }

          originalRequest._retry = true;
          this.isRefreshing = true;

          try {
            // Dynamic import to avoid circular dependency
            const { useAuthStore } = await import('@/features/auth/hooks/use-auth-store.js');
            await useAuthStore.getState().refreshSession();
            const newToken = this.getStoredToken();

            if (newToken) {
              this.refreshSubscribers.forEach((cb) => cb(newToken));
              this.refreshSubscribers = [];
            }

            return this.instance(originalRequest);
          } catch {
            this.refreshSubscribers = [];
            return Promise.reject(error);
          } finally {
            this.isRefreshing = false;
          }
        }

        return Promise.reject(error);
      }
    );
  }

  private getStoredToken(): string | null {
    try {
      const stored = localStorage.getItem('ycos-auth');
      if (!stored) return null;
      const parsed = JSON.parse(stored);
      return parsed.state?.tokens?.accessToken ?? null;
    } catch {
      return null;
    }
  }

  setAuthToken(token: string): void {
    this.instance.defaults.headers.common['Authorization'] = `Bearer ${token}`;
  }

  clearAuthToken(): void {
    delete this.instance.defaults.headers.common['Authorization'];
  }

  get<T>(url: string, config?: AxiosRequestConfig) {
    return this.instance.get<T>(url, config);
  }

  post<T>(url: string, data?: unknown, config?: AxiosRequestConfig) {
    return this.instance.post<T>(url, data, config);
  }

  put<T>(url: string, data?: unknown, config?: AxiosRequestConfig) {
    return this.instance.put<T>(url, data, config);
  }

  patch<T>(url: string, data?: unknown, config?: AxiosRequestConfig) {
    return this.instance.patch<T>(url, data, config);
  }

  delete<T>(url: string, config?: AxiosRequestConfig) {
    return this.instance.delete<T>(url, config);
  }
}

export const apiClient = new ApiClient();
