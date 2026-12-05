import * as LocalAuthentication from 'expo-local-authentication';
import { resetLocalDatabase } from '@/db/client';
import { syncStateRepository } from '@/repositories/outboxRepository';
import { useAuthStore } from '@/state/authStore';
import { useSyncStore } from '@/state/syncStore';
import { API_BASE_URL } from '@/config/api';
import { verifyCredential } from '@/utils/credentials';
import { ApiClientError, NetworkError, apiClient } from './apiClient';
import { clearLocalAttachments } from './mediaService';
import {
  clearOfflineCredentials,
  clearSession,
  getOfflineCredentials,
  getStoredSession,
  getWorkspaceLockedFlag,
  persistOfflineCredentials,
  persistSession,
  setWorkspaceLockedFlag,
} from './sessionStorage';

export type BiometricUnlockResult = 'unlocked' | 'unavailable' | 'cancelled' | 'failed';

export const authService = {
  async bootstrap(): Promise<void> {
    const [session, locked] = await Promise.all([
      getStoredSession(),
      getWorkspaceLockedFlag(),
    ]);
    useAuthStore
      .getState()
      .setHydrated(
        session?.token ?? null,
        session?.refreshToken ?? null,
        session?.user ?? null,
        locked,
      );
  },

  async login(
    email: string,
    password: string,
    remember: boolean,
  ): Promise<{ mode: 'online' | 'offline' }> {
    const normalized = email.trim().toLowerCase();

    try {
      const res = await apiClient.login(normalized, password);

      const previousUserId = await syncStateRepository.getLastUserId();
      if (previousUserId && previousUserId !== res.user.id) {
        await resetLocalDatabase();
        await clearLocalAttachments();
        apiClient.clearCaches();
      }
      await syncStateRepository.setLastUserId(res.user.id);

      await persistSession(res.token, res.refreshToken, res.user);
      await setWorkspaceLockedFlag(false);
      if (remember) {
        await persistOfflineCredentials(normalized, password);
      } else {
        await clearOfflineCredentials();
      }

      useAuthStore.getState().signIn(res.token, res.refreshToken, res.user);
      return { mode: 'online' };
    } catch (error) {
      if (error instanceof NetworkError) {
        const outcome = await this.tryOfflineLogin(normalized, password);
        if (outcome === 'matched') return { mode: 'offline' };
        if (outcome === 'mismatch') {
          throw new ApiClientError(
            'The server is unreachable and the saved credentials on this device do not match. ' +
              'Sign in again once the server is reachable.',
            null,
            'OFFLINE_CREDENTIAL_MISMATCH',
          );
        }
        throw new ApiClientError(
          `Can't reach the OpsPilot server at ${API_BASE_URL}. ` +
            'Make sure the backend is running and this phone is on the same Wi-Fi as your computer, then try again.',
          null,
          'SERVER_UNREACHABLE',
        );
      }
      throw error;
    }
  },

  async tryOfflineLogin(
    email: string,
    password: string,
  ): Promise<'matched' | 'mismatch' | 'no-saved'> {
    const stored = await getOfflineCredentials();
    if (!stored || stored.email !== email) return 'no-saved';
    const valid = await verifyCredential(password, stored.credential);
    if (!valid) return 'mismatch';

    const session = await getStoredSession();
    if (!session || session.user.email.toLowerCase() !== email) return 'no-saved';
    await setWorkspaceLockedFlag(false);
    useAuthStore.getState().signIn(session.token, session.refreshToken, session.user);
    return 'matched';
  },

  async lockWorkspace(): Promise<void> {
    await setWorkspaceLockedFlag(true);
    useAuthStore.getState().lock();
  },

  async unlockWithBiometrics(): Promise<BiometricUnlockResult> {
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const isEnrolled = await LocalAuthentication.isEnrolledAsync();
      if (!hasHardware || !isEnrolled) {
        return 'unavailable';
      }

      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock OpsPilot workspace',
        fallbackLabel: 'Use device passcode',
        disableDeviceFallback: false,
      });

      if (res.success) {
        await setWorkspaceLockedFlag(false);
        useAuthStore.getState().unlock();
        return 'unlocked';
      }
      if (res.error === 'user_cancel' || res.error === 'system_cancel' || res.error === 'app_cancel') {
        return 'cancelled';
      }
      return 'failed';
    } catch {
      return 'unavailable';
    }
  },

  async unlockWithPassword(password: string): Promise<boolean> {
    const user = useAuthStore.getState().user;
    if (!user) return false;
    const normalized = user.email.toLowerCase();

    const stored = await getOfflineCredentials();
    if (stored && stored.email === normalized) {
      const ok = await verifyCredential(password, stored.credential);
      if (ok) {
        await setWorkspaceLockedFlag(false);
        useAuthStore.getState().unlock();
        return true;
      }
      return false;
    }

    try {
      const res = await apiClient.login(normalized, password);
      await persistSession(res.token, res.refreshToken, res.user);
      await setWorkspaceLockedFlag(false);
      useAuthStore.getState().signIn(res.token, res.refreshToken, res.user);
      return true;
    } catch {
      return false;
    }
  },

  /**
   * Explicit Sign Out: revokes refresh token server-side when reachable and
   * wipes all local SQLite records, cached files, and credentials so shared
   * devices leave zero residual operator data.
   */
  async logout(): Promise<void> {
    const refreshToken = useAuthStore.getState().refreshToken;
    if (refreshToken) {
      await apiClient.logout(refreshToken).catch(() => {});
    }
    await clearSession();
    await clearOfflineCredentials();
    await setWorkspaceLockedFlag(false);
    await resetLocalDatabase();
    await clearLocalAttachments();
    apiClient.clearCaches();

    const syncStore = useSyncStore.getState();
    syncStore.setStatus('idle');
    syncStore.setLastError(null);
    syncStore.setInitialSyncDone(true);
    await syncStore.refreshCounts();

    useAuthStore.getState().signOut();
  },

  /** Called when the server rejects both access and refresh tokens. */
  async expireSession(): Promise<void> {
    await clearSession();
    await setWorkspaceLockedFlag(false);
    apiClient.clearCaches();
    useAuthStore.getState().signOut();
  },
};
