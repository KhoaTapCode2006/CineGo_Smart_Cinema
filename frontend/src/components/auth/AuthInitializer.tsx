import React, { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../store/authStore';
import { me } from '../../api/auth';
import { clearProfileQueryCache } from '../../utils/profile';

export const AuthInitializer: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const access_token = useAuthStore((state) => state.access_token);
  const token_expires_at = useAuthStore((state) => state.token_expires_at);
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const logout = useAuthStore((state) => state.logout);
  const setUser = useAuthStore((state) => state.setUser);
  const previousIdentityRef = useRef<string | null>(null);

  // Evict prior account caches whenever the active user/token changes
  useEffect(() => {
    const identityKey = access_token ? `${userId ?? 'anon'}:${access_token}` : null;
    if (previousIdentityRef.current !== null && previousIdentityRef.current !== identityKey) {
      clearProfileQueryCache(queryClient, access_token ? userId : null);
    } else if (!access_token) {
      clearProfileQueryCache(queryClient);
    }
    previousIdentityRef.current = identityKey;
  }, [access_token, userId, queryClient]);

  // Synchronize auth/cache across tabs when cinego_token changes in localStorage
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== 'cinego_token' && event.key !== 'access_token') return;
      clearProfileQueryCache(queryClient);
      if (!event.newValue) {
        logout();
      } else {
        void useAuthStore.persist.rehydrate();
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [queryClient, logout]);

  // Re-validate initial persisted session with backend
  useEffect(() => {
    if (!access_token) return;

    if (token_expires_at && Date.now() >= token_expires_at) {
      clearProfileQueryCache(queryClient);
      logout();
      return;
    }

    let cancelled = false;
    const tokenAtRequest = access_token;

    me()
      .then((userData) => {
        if (cancelled) return;
        if (useAuthStore.getState().access_token !== tokenAtRequest) return;
        setUser(userData);
      })
      .catch((error) => {
        if (cancelled) return;
        if (useAuthStore.getState().access_token !== tokenAtRequest) return;
        const status = (error as { status?: number } | null)?.status;
        if (status === 401 || status === 403) {
          console.warn('Session revalidation failed, logging out:', error);
          clearProfileQueryCache(queryClient);
          logout();
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return <>{children}</>;
};

export default AuthInitializer;
