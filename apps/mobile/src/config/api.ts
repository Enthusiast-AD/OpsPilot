import Constants from 'expo-constants';
import { Platform } from 'react-native';

const DEFAULT_HOST = Platform.select({
  android: 'http://10.0.2.2:3000',
  default: 'http://localhost:3000',
});

/**
 * Derives the dev machine's LAN IP from the Metro host (e.g. `192.168.1.5:8081`),
 * so a physical phone running the app via `expo start` automatically targets
 * the computer that is serving the API - no manual IP needed.
 */
function hostFromMetro(): string | null {
  const hostUri = Constants.expoConfig?.hostUri;
  if (!hostUri) return null;
  const withoutScheme = hostUri.replace(/^[a-z][a-z\d+\-.]*:\/\//i, '');
  const host = withoutScheme.split(':')[0];
  return host && host.length > 0 ? host : null;
}

function resolveApiUrl(): string {
  // 1. Explicit override wins.
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/+$/, '');

  // 2. Development convenience: target the machine running the Metro dev server.
  if (__DEV__) {
    const metroHost = hostFromMetro();
    if (metroHost) return `http://${metroHost}:3000/api/v1`;
  }

  // 3. Explicitly configured URL (e.g. a deployed backend).
  const fromAppConfig = Constants.expoConfig?.extra?.apiUrl as string | undefined;
  if (fromAppConfig) return fromAppConfig.replace(/\/+$/, '');

  // 4. Emulator / simulator fallbacks.
  return `${DEFAULT_HOST}/api/v1`;
}

export const API_BASE_URL = resolveApiUrl();

export const SYNC = {
  // How long a sync attempt waits for the network before giving up.
  timeoutMs: 20_000,
  // Minimum delay between two automatic sync loops.
  minIntervalMs: 8_000,
} as const;
