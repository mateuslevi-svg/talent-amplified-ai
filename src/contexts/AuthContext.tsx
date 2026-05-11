import { createContext, useContext, useEffect, useState, useRef, ReactNode, useCallback } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type AppRole = 'super_admin' | 'admin' | 'empresa' | 'candidato';
export type PlanCode = 'starter' | 'growth' | 'enterprise';

interface SubscriptionLimits {
  max_jobs: number;
  max_candidates_per_job: number;
  max_ai: number;
  ai_used: number;
}

export interface SubscriptionState {
  subscribed: boolean;
  plan: PlanCode;
  subscription_status: string;
  subscription_active: boolean;
  current_period_end: string | null;
  canceled_at: string | null;
  trial_ends_at: string | null;
  can_access: boolean;
  limits: SubscriptionLimits | null;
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

const defaultSubscription: SubscriptionState = {
  subscribed: false,
  plan: 'starter',
  subscription_status: 'free',
  subscription_active: false,
  current_period_end: null,
  canceled_at: null,
  trial_ends_at: null,
  can_access: true,
  limits: null,
  loading: false,
};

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
  subscription: defaultSubscription,
  checkSubscription: async () => {},
  signOut: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export const STRIPE_PLANS = {
  starter: {
    price_id: "price_1THGSRCXR5sNBWQDgEZLjwSw",
    product_id: "prod_UFm0X9tBgCZSx6",
    name: "Starter",
    price: 147,
    features: ["Até 3 vagas ativas", "Até 2 usuários", "Score simples de candidatos", "50 análises IA/mês", "Dashboard básico"],
  },
  growth: {
    price_id: "price_1THGSnCXR5sNBWQDczSp2EWJ",
    product_id: "prod_UFm0kHXxcxZOtD",
    name: "Growth",
    price: 497,
    features: ["Até 10 vagas ativas", "Até 5 usuários", "Pipeline ATS completo", "Pipeline personalizável", "500 análises IA/mês", "Automação completa", "Suporte prioritário"],
  },
  enterprise: {
    price_id: "price_1R9Z...CXR5sNBWQD", // Custom price for enterprise
    product_id: "prod_EnterpriseID",
    name: "Enterprise",
    price: 1497,
    features: ["Vagas e usuários ilimitados", "IA Enterprise avançada", "Analytics executivo", "Webhooks e API Pública", "Onboarding especializado", "SLA Premium"],
  },
} as const;



export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [initialized, setInitialized] = useState(false);
  const [subscription, setSubscription] = useState<SubscriptionState>(defaultSubscription);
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
        plan: (data?.plan as PlanCode) ?? 'starter',
        subscription_status: data?.subscription_status ?? 'free',
        subscription_active: data?.subscription_active ?? false,
        current_period_end: data?.current_period_end ?? null,
        canceled_at: data?.canceled_at ?? null,
        trial_ends_at: data?.trial_ends_at ?? null,
        can_access: data?.can_access ?? true,
        limits: data?.limits ?? null,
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
              if (fetchedRoles.some(r => ['empresa', 'admin', 'super_admin'].includes(r))) {
                checkSubscription();
              }
            }
          }, 0);
        } else {
          setRoles([]);
          setSubscription(defaultSubscription);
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
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
    setRoles([]);
    setSubscription(defaultSubscription);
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
