import { isExpoGo } from '@/utils/environment';
import { useAuthStore } from '@/state/authStore';
import type { Task } from '@/types';

/**
 * Wraps expo-notifications behind an Expo Go guard.
 *
 * Android Expo Go removed expo-notifications entirely in SDK 53, so every API
 * call throws there. We lazily import the module only when we are NOT in Expo
 * Go, which keeps the app running cleanly inside Expo Go on both platforms
 * while preserving full notification behavior in development/production builds.
 */

export async function ensureNotificationPermissions(): Promise<boolean> {
  if (isExpoGo()) return false;
  try {
    const Notifications = await import('expo-notifications');
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    const requested = await Notifications.requestPermissionsAsync();
    return requested.granted;
  } catch {
    return false;
  }
}

export async function getExpoPushToken(): Promise<string | null> {
  if (isExpoGo()) return null;
  try {
    const Notifications = await import('expo-notifications');
    const token = await Notifications.getExpoPushTokenAsync();
    return token.data;
  } catch {
    return null;
  }
}

export async function setupNotificationHandler(): Promise<void> {
  if (isExpoGo()) return;
  try {
    const Notifications = await import('expo-notifications');
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // no-op
  }
}

/**
 * Presents a local notification when a sync pull discovers a task that was
 * assigned to the current worker after our previous sync. This keeps the
 * "supervisor assigned a new task" experience working without depending on a
 * remote push-pipeline: the app learns about the change during the next pull
 * and surfaces it immediately. No-ops inside Expo Go.
 */
export async function notifyNewTasks(lastSyncedAt: string | null, tasks: Task[]): Promise<void> {
  if (isExpoGo()) return;
  if (!lastSyncedAt) return;

  const user = useAuthStore.getState().user;
  if (!user) return;

  const cutoff = new Date(lastSyncedAt).getTime();
  const assigned = tasks.filter(
    (task) => task.userId === user.id && new Date(task.createdAt).getTime() > cutoff,
  );
  if (assigned.length === 0) return;

  const granted = await ensureNotificationPermissions();
  if (!granted) return;

  try {
    const Notifications = await import('expo-notifications');
    for (const task of assigned.slice(0, 3)) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: assigned.length === 1 ? 'New task assigned' : 'New tasks assigned',
          body: task.title,
          data: { taskId: task.id },
        },
        trigger: null,
      });
    }
  } catch {
    // no-op
  }
}

export function subscribeToNotificationResponses(onTaskTap: (taskId: string) => void): () => void {
  if (isExpoGo()) return () => {};

  let subscription: { remove: () => void } | null = null;
  let cancelled = false;

  void import('expo-notifications')
    .then((Notifications) => {
      if (cancelled) return;
      subscription = Notifications.addNotificationResponseReceivedListener((response) => {
        const taskId = response.notification.request.content.data?.taskId as string | undefined;
        if (taskId) onTaskTap(taskId);
      });
    })
    .catch(() => {});

  return () => {
    cancelled = true;
    subscription?.remove();
  };
}
