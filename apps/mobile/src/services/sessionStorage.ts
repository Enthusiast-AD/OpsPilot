import * as SecureStore from 'expo-secure-store';
import type { UserProfile } from '@/types';
import { hashCredential, type CredentialHash } from '@/utils/credentials';

const SESSION_KEY = 'opspilot.session';
const CREDENTIALS_KEY = 'opspilot.credentials';
const LOCK_KEY = 'opspilot.locked';

export interface StoredSession {
  token: string;
  refreshToken: string;
  user: UserProfile;
  savedAt: string;
}

export interface StoredCredentials {
  email: string;
  credential: CredentialHash;
}

export async function persistSession(
  token: string,
  refreshToken: string,
  user: UserProfile,
): Promise<void> {
  const session: StoredSession = {
    token,
    refreshToken,
    user,
    savedAt: new Date().toISOString(),
  };
  await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session));
}

export async function getStoredSession(): Promise<StoredSession | null> {
  const raw = await SecureStore.getItemAsync(SESSION_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (!parsed.token || !parsed.refreshToken || !parsed.user) return null;
    return parsed as StoredSession;
  } catch {
    return null;
  }
}

export async function clearSession(): Promise<void> {
  await SecureStore.deleteItemAsync(SESSION_KEY);
}

export async function persistOfflineCredentials(email: string, password: string): Promise<void> {
  const credential = await hashCredential(password);
  await SecureStore.setItemAsync(CREDENTIALS_KEY, JSON.stringify({ email, credential }));
}

export async function getOfflineCredentials(): Promise<StoredCredentials | null> {
  const raw = await SecureStore.getItemAsync(CREDENTIALS_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredCredentials;
  } catch {
    return null;
  }
}

export async function clearOfflineCredentials(): Promise<void> {
  await SecureStore.deleteItemAsync(CREDENTIALS_KEY);
}

export async function setWorkspaceLockedFlag(locked: boolean): Promise<void> {
  if (locked) {
    await SecureStore.setItemAsync(LOCK_KEY, '1');
  } else {
    await SecureStore.deleteItemAsync(LOCK_KEY);
  }
}

export async function getWorkspaceLockedFlag(): Promise<boolean> {
  const val = await SecureStore.getItemAsync(LOCK_KEY);
  return val === '1';
}
