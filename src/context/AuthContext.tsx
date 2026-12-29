import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  supabase,
  type AccessStateResponse,
  type UserProfile,
} from '../lib/supabase';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  accessState: AccessStateResponse | null;
  loading: boolean;
  refreshAccessState: () => Promise<AccessStateResponse | null>;
  signInWithGoogle: () => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [accessState, setAccessState] = useState<AccessStateResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshAccessState = useCallback(async (): Promise<AccessStateResponse | null> => {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      setAccessState(null);
      return null;
    }

    const { data, error } = await supabase.rpc('get_my_access_state');
    if (error || !data) {
      return null;
    }
    const parsed = data as AccessStateResponse;
    setAccessState(parsed);
    return parsed;
  }, []);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setUser(data.session?.user ?? null);
      if (data.session) {
        await refreshAccessState();
      }
      if (mounted) setLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession) {
        await refreshAccessState();
      } else {
        setAccessState(null);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [refreshAccessState]);

  const signInWithGoogle = useCallback(async () => {
    const redirectTo = `${window.location.origin}${import.meta.env.BASE_URL}dashboard`;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        queryParams: {
          prompt: 'select_account',
          access_type: 'offline',
        },
      },
    });
    return { error: error ? error.message : null };
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
    setAccessState(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile: accessState?.profile ?? null,
        accessState,
        loading,
        refreshAccessState,
        signInWithGoogle,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
