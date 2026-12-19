import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type AdminTheme = 'dark' | 'light';

interface AdminThemeState {
  theme: AdminTheme;
  toggle: () => void;
}

const systemTheme = (): AdminTheme =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches
    ? 'light'
    : 'dark';

/** Admin light/dark choice; starts from the OS setting and is remembered after the first toggle. */
export const useAdminTheme = create<AdminThemeState>()(
  persist(
    (set, get) => ({
      theme: systemTheme(),
      toggle: () => set({ theme: get().theme === 'dark' ? 'light' : 'dark' }),
    }),
    { name: 'cinego_admin_theme' }
  )
);
