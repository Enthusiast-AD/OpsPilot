import { create } from 'zustand';
import type { SyncStatus } from '@/types';

export type SyncPhase = 'none' | 'push' | 'pull';

interface SyncState {
  status: SyncStatus;
  phase: SyncPhase;
  isRunning: boolean;
  pendingCount: number;
  conflictCount: number;
  failedCount: number;
  lastSyncedAt: string | null;
  lastAttemptAt: number | null;
  lastError: string | null;
  initialSyncDone: boolean;
  setStatus: (status: SyncStatus) => void;
  setPhase: (phase: SyncPhase) => void;
  setRunning: (running: boolean) => void;
  setInitialSyncDone: (done: boolean) => void;
  refreshCounts: () => Promise<void>;
  recordAttempt: () => void;
  setLastSyncedAt: (iso: string) => void;
  setLastError: (error: string | null) => void;
}

export const useSyncStore = create<SyncState>((set) => ({
  status: 'idle',
  phase: 'none',
  isRunning: false,
  pendingCount: 0,
  conflictCount: 0,
  failedCount: 0,
  lastSyncedAt: null,
  lastAttemptAt: null,
  lastError: null,
  initialSyncDone: true,
  setStatus: (status) => set({ status }),
  setPhase: (phase) => set({ phase }),
  setRunning: (isRunning) => set({ isRunning }),
  setInitialSyncDone: (initialSyncDone) => set({ initialSyncDone }),
  refreshCounts: async () => {
    const { outboxRepository, syncStateRepository } = await import('@/repositories/outboxRepository');
    const summary = await outboxRepository.getSummary();
    const lastSyncedAt = await syncStateRepository.getLastSyncedAt();
    set({
      pendingCount: summary.pending,
      conflictCount: summary.conflicts,
      failedCount: summary.failed,
      lastSyncedAt,
    });
  },
  recordAttempt: () => set({ lastAttemptAt: Date.now() }),
  setLastSyncedAt: (iso) => set({ lastSyncedAt: iso }),
  setLastError: (lastError) => set({ lastError }),
}));
