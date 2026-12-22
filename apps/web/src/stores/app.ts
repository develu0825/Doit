import { create } from 'zustand';

type ServerStatus = 'unknown' | 'checking' | 'ok' | 'error';

interface AppState {
  uid: string | null;
  serverStatus: ServerStatus;
  serverMessage: string;
  setUid: (uid: string | null) => void;
  setServer: (status: ServerStatus, message?: string) => void;
}

export const useAppStore = create<AppState>((set) => ({
  uid: null,
  serverStatus: 'unknown',
  serverMessage: '',
  setUid: (uid) => set({ uid }),
  setServer: (serverStatus, serverMessage = '') => set({ serverStatus, serverMessage }),
}));
