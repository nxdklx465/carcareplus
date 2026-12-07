'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  getMemberSession,
  listMemberVehicles,
  setMemberSession,
  subscribeAuthChange,
} from '@/lib/member-store';
import type { MemberAccount, MemberVehicle } from '@/types/booking';

interface AuthContextValue {
  member: MemberAccount | null;
  vehicles: MemberVehicle[];
  loading: boolean;
  refreshVehicles: () => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  member: null,
  vehicles: [],
  loading: true,
  refreshVehicles: async () => {},
  logout: () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [member, setMember] = useState<MemberAccount | null>(null);
  const [vehicles, setVehicles] = useState<MemberVehicle[]>([]);
  const [loading, setLoading] = useState(true);

  const loadVehicles = useCallback(async (memberId: string) => {
    try {
      const list = await listMemberVehicles(memberId);
      setVehicles(list);
    } catch {
      setVehicles([]);
    }
  }, []);

  const syncFromStorage = useCallback(() => {
    const session = getMemberSession();
    setMember(session);
    if (session) {
      void loadVehicles(session.id);
    } else {
      setVehicles([]);
    }
    setLoading(false);
  }, [loadVehicles]);

  useEffect(() => {
    syncFromStorage();
    return subscribeAuthChange(syncFromStorage);
  }, [syncFromStorage]);

  const refreshVehicles = useCallback(async () => {
    if (!member) {
      setVehicles([]);
      return;
    }
    await loadVehicles(member.id);
  }, [member, loadVehicles]);

  const logout = useCallback(() => {
    setMemberSession(null);
    setVehicles([]);
  }, []);

  return (
    <AuthContext.Provider value={{ member, vehicles, loading, refreshVehicles, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
