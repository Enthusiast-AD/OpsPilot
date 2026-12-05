import { create } from 'zustand';
import type { UserProfile } from '@/types';

interface AuthState {
  status: 'loading' | 'signedOut' | 'signedIn';
  user: UserProfile | null;
  token: string | null;
  refreshToken: string | null;
  isLocked: boolean;
  hydratedAt: number | null;
  signIn: (token: string, refreshToken: string, user: UserProfile) => void;
  setTokens: (token: string, refreshToken: string, user?: UserProfile) => void;
  signOut: () => void;
  lock: () => void;
  unlock: () => void;
  setHydrated: (
    token: string | null,
    refreshToken: string | null,
    user: UserProfile | null,
    isLocked?: boolean,
  ) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  status: 'loading',
  user: null,
  token: null,
  refreshToken: null,
  isLocked: false,
  hydratedAt: null,
  signIn: (token, refreshToken, user) =>
    set({
      status: 'signedIn',
      token,
      refreshToken,
      user,
      isLocked: false,
      hydratedAt: Date.now(),
    }),
  setTokens: (token, refreshToken, user) =>
    set((state) => ({
      token,
      refreshToken,
      user: user ?? state.user,
    })),
  signOut: () =>
    set({
      status: 'signedOut',
      token: null,
      refreshToken: null,
      user: null,
      isLocked: false,
      hydratedAt: Date.now(),
    }),
  lock: () => set({ isLocked: true }),
  unlock: () => set({ isLocked: false }),
  setHydrated: (token, refreshToken, user, isLocked = false) =>
    set({
      token,
      refreshToken,
      user,
      isLocked: Boolean(token && user && isLocked),
      hydratedAt: Date.now(),
      status: token && user ? 'signedIn' : 'signedOut',
    }),
}));
