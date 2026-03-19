import { createContext, useContext, useEffect, useState, useRef, ReactNode, useCallback } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type AppRole = 'super_admin' | 'admin' | 'empresa' | 'candidato';

interface AuthContextType {
  session: Session | null;
  user: User | null;
  roles: AppRole[];
  loading: boolean;
  /** True once initial session + roles have been resolved at least once */
  initialized: boolean;
  isEmpresa: boolean;
  isCandidato: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  roles: [],
  loading: true,
  initialized: false,
  isEmpresa: false,
  isCandidato: false,
  isAdmin: false,
  isSuperAdmin: false,
  signOut: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [initialized, setInitialized] = useState(false);
  const initRef = useRef(false);

  const fetchRoles = useCallback(async (userId: string): Promise<AppRole[]> => {
    try {
      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId);
      if (error) {
        console.warn("[Auth] Failed to fetch roles:", error.message);
        return [];
      }
      return (data || []).map((r) => r.role as AppRole);
    } catch (err) {
      console.warn("[Auth] Error fetching roles:", err);
      return [];
    }
  }, []);

  useEffect(() => {
    // Prevent double initialization in StrictMode
    if (initRef.current) return;
    initRef.current = true;

    let isMounted = true;

    // 1. Set up listener FIRST (as per Supabase docs)
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, newSession) => {
        console.log("[Auth] Event:", event);

        if (!isMounted) return;

        setSession(newSession);
        setUser(newSession?.user ?? null);

        if (newSession?.user) {
          // Defer Supabase calls to avoid deadlock in auth callback
          setTimeout(async () => {
            if (!isMounted) return;
            const fetchedRoles = await fetchRoles(newSession.user.id);
            if (isMounted) {
              setRoles(fetchedRoles);
              setLoading(false);
              setInitialized(true);
            }
          }, 0);
        } else {
          setRoles([]);
          setLoading(false);
          setInitialized(true);
        }
      }
    );

    // 2. Then check existing session
    supabase.auth.getSession().then(async ({ data: { session: existingSession } }) => {
      if (!isMounted) return;

      // Only process if no auth event has already handled this
      if (existingSession?.user) {
        setSession(existingSession);
        setUser(existingSession.user);
        const fetchedRoles = await fetchRoles(existingSession.user.id);
        if (isMounted) {
          setRoles(fetchedRoles);
          setLoading(false);
          setInitialized(true);
        }
      } else if (!initialized) {
        setLoading(false);
        setInitialized(true);
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const signOut = useCallback(async () => {
    console.log("[Auth] Signing out");
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
    setRoles([]);
  }, []);

  const isSuperAdmin = roles.includes("super_admin");
  const isAdmin = roles.includes("admin") || isSuperAdmin;
  const isEmpresa = roles.includes("empresa") || isAdmin;
  const isCandidato = roles.includes("candidato");

  return (
    <AuthContext.Provider value={{ session, user, roles, loading, initialized, isEmpresa, isCandidato, isAdmin, isSuperAdmin, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};
