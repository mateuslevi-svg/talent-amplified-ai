import { createContext, useContext, useEffect, useState, useRef, ReactNode, useCallback } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type AppRole = 'super_admin' | 'admin' | 'empresa' | 'candidato';
export type SubscriptionPlan = 'free' | 'pro' | 'enterprise';

interface SubscriptionState {
  subscribed: boolean;
  plan: SubscriptionPlan;
  subscriptionEnd: string | null;
  loading: boolean;
}

interface AuthContextType {
  session: Session | null;
  user: User | null;
  roles: AppRole[];
  loading: boolean;
  initialized: boolean;
  isEmpresa: boolean;
  isCandidato: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  subscription: SubscriptionState;
  checkSubscription: () => Promise<void>;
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
  subscription: { subscribed: false, plan: 'free', subscriptionEnd: null, loading: false },
  checkSubscription: async () => {},
  signOut: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export const STRIPE_PLANS = {
  pro: {
    price_id: "price_1THFlUCXR5sNBWQD8RUkn5up",
    product_id: "prod_UFlIs7sl0Uq0FJ",
    name: "Pro",
    price: 199,
  },
  enterprise: {
    price_id: "price_1THG0eCXR5sNBWQDvt46WYp2",
    product_id: "prod_UFlXVBNcbEmZEL",
    name: "Enterprise",
    price: 499,
  },
} as const;

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [initialized, setInitialized] = useState(false);
  const [subscription, setSubscription] = useState<SubscriptionState>({
    subscribed: false, plan: 'free', subscriptionEnd: null, loading: false,
  });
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

  const checkSubscription = useCallback(async () => {
    try {
      setSubscription(prev => ({ ...prev, loading: true }));
      const { data, error } = await supabase.functions.invoke('check-subscription');
      if (error) {
        console.warn("[Auth] Subscription check failed:", error.message);
        setSubscription(prev => ({ ...prev, loading: false }));
        return;
      }
      setSubscription({
        subscribed: data?.subscribed ?? false,
        plan: (data?.plan as SubscriptionPlan) ?? 'free',
        subscriptionEnd: data?.subscription_end ?? null,
        loading: false,
      });
    } catch (err) {
      console.warn("[Auth] Error checking subscription:", err);
      setSubscription(prev => ({ ...prev, loading: false }));
    }
  }, []);

  useEffect(() => {
    if (initRef.current) return;
    initRef.current = true;

    let isMounted = true;

    const { data: { subscription: authSub } } = supabase.auth.onAuthStateChange(
      async (event, newSession) => {
        console.log("[Auth] Event:", event);
        if (!isMounted) return;

        setSession(newSession);
        setUser(newSession?.user ?? null);

        if (newSession?.user) {
          setTimeout(async () => {
            if (!isMounted) return;
            const fetchedRoles = await fetchRoles(newSession.user.id);
            if (isMounted) {
              setRoles(fetchedRoles);
              setLoading(false);
              setInitialized(true);
              // Check subscription for empresa/admin users
              if (fetchedRoles.some(r => ['empresa', 'admin', 'super_admin'].includes(r))) {
                checkSubscription();
              }
            }
          }, 0);
        } else {
          setRoles([]);
          setSubscription({ subscribed: false, plan: 'free', subscriptionEnd: null, loading: false });
          setLoading(false);
          setInitialized(true);
        }
      }
    );

    supabase.auth.getSession().then(async ({ data: { session: existingSession } }) => {
      if (!isMounted) return;
      if (existingSession?.user) {
        setSession(existingSession);
        setUser(existingSession.user);
        const fetchedRoles = await fetchRoles(existingSession.user.id);
        if (isMounted) {
          setRoles(fetchedRoles);
          setLoading(false);
          setInitialized(true);
          if (fetchedRoles.some(r => ['empresa', 'admin', 'super_admin'].includes(r))) {
            checkSubscription();
          }
        }
      } else if (!initialized) {
        setLoading(false);
        setInitialized(true);
      }
    });

    return () => {
      isMounted = false;
      authSub.unsubscribe();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const signOut = useCallback(async () => {
    console.log("[Auth] Signing out");
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
    setRoles([]);
    setSubscription({ subscribed: false, plan: 'free', subscriptionEnd: null, loading: false });
  }, []);

  const isSuperAdmin = roles.includes("super_admin");
  const isAdmin = roles.includes("admin") || isSuperAdmin;
  const isEmpresa = roles.includes("empresa") || isAdmin;
  const isCandidato = roles.includes("candidato");

  return (
    <AuthContext.Provider value={{ session, user, roles, loading, initialized, isEmpresa, isCandidato, isAdmin, isSuperAdmin, subscription, checkSubscription, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};
