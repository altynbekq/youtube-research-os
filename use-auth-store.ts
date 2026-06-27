// ============================================================
// AUTH STORE — Zustand
// apps/web/src/features/auth/hooks/use-auth-store.ts
// ============================================================

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { User, AuthTokens } from '@ycos/shared-types';
import { apiClient } from '@/shared/api/client.js';

interface AuthState {
  user: User | null;
  tokens: AuthTokens | null;
  isAuthenticated: boolean;
  isLoading: boolean;

  // Actions
  loginWithGoogle: (code: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  setUser: (user: User) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      tokens: null,
      isAuthenticated: false,
      isLoading: false,

      loginWithGoogle: async (code: string) => {
        set({ isLoading: true });
        try {
          const response = await apiClient.post<{ data: { user: User; tokens: AuthTokens } }>(
            '/api/v1/auth/google',
            {
              code,
              redirectUri: window.location.origin + '/auth/callback',
            }
          );

          const { user, tokens } = response.data.data;
          apiClient.setAuthToken(tokens.accessToken);

          set({ user, tokens, isAuthenticated: true, isLoading: false });
        } catch (error) {
          set({ isLoading: false });
          throw error;
        }
      },

      logout: async () => {
        const { tokens } = get();
        if (tokens?.refreshToken) {
          await apiClient
            .post('/api/v1/auth/logout', { refreshToken: tokens.refreshToken })
            .catch(() => {}); // Silent fail — still log out locally
        }
        apiClient.clearAuthToken();
        set({ user: null, tokens: null, isAuthenticated: false });
      },

      refreshSession: async () => {
        const { tokens } = get();
        if (!tokens?.refreshToken) {
          set({ user: null, tokens: null, isAuthenticated: false });
          return;
        }

        try {
          const response = await apiClient.post<{ data: { tokens: AuthTokens } }>(
            '/api/v1/auth/refresh',
            { refreshToken: tokens.refreshToken }
          );

          const newTokens = response.data.data.tokens;
          apiClient.setAuthToken(newTokens.accessToken);
          set((state) => ({ tokens: { ...state.tokens!, ...newTokens } }));
        } catch {
          set({ user: null, tokens: null, isAuthenticated: false });
        }
      },

      setUser: (user: User) => set({ user }),
    }),
    {
      name: 'ycos-auth',
      partialize: (state) => ({
        user: state.user,
        tokens: state.tokens,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
);
