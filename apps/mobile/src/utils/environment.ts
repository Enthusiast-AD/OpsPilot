import { isRunningInExpoGo } from 'expo';

let cached: boolean | null = null;

/**
 * True when the app is running inside the Expo Go client (as opposed to a
 * development or production build). Several native features - Android push
 * notifications since SDK 53, background tasks, and the notification response
 * listener - are unavailable in Expo Go, so callers short-circuit.
 */
export function isExpoGo(): boolean {
  if (cached === null) {
    cached = isRunningInExpoGo();
  }
  return cached;
}
