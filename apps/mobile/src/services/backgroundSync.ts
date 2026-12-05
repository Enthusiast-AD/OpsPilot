import NetInfo from '@react-native-community/netinfo';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { useAuthStore } from '@/state/authStore';
import { useNetworkStore } from '@/state/networkStore';
import { isExpoGo } from '@/utils/environment';
import { authService } from './authService';
import { syncEngine } from './syncEngine';

const TASK_NAME = 'opspilot-background-sync';

TaskManager.defineTask(TASK_NAME, async () => {
  try {
    if (useAuthStore.getState().status === 'loading') {
      await authService.bootstrap();
    }

    const net = await NetInfo.fetch();
    const online = net.isConnected === true && net.isInternetReachable !== false;
    useNetworkStore.getState().setStatus(online, net.isInternetReachable ?? null);

    await syncEngine.syncNow('background');
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export async function setupBackgroundSync(): Promise<void> {
  if (isExpoGo()) return;
  try {
    await BackgroundTask.registerTaskAsync(TASK_NAME, { minimumInterval: 15 });
  } catch (error) {
    console.warn('Background sync task could not be registered:', error);
  }
}

export async function isBackgroundSyncRegistered(): Promise<boolean> {
  const status = await BackgroundTask.getStatusAsync();
  return status === BackgroundTask.BackgroundTaskStatus.Available;
}
