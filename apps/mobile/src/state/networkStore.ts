import { create } from 'zustand';

interface NetworkState {
  isOnline: boolean;
  isInternetReachable: boolean | null;
  lastChangedAt: number | null;
  setStatus: (isOnline: boolean, isInternetReachable: boolean | null) => void;
}

export const useNetworkStore = create<NetworkState>((set) => ({
  isOnline: true,
  isInternetReachable: null,
  lastChangedAt: null,
  setStatus: (isOnline, isInternetReachable) =>
    set({ isOnline, isInternetReachable, lastChangedAt: Date.now() }),
}));
