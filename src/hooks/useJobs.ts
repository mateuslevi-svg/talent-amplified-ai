import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type JobWithCompany = Tables<"jobs"> & {
  companies: Pick<Tables<"companies">, "name" | "logo_url"> | null;
};

export const usePublishedJobs = () => {
  return useQuery({
    queryKey: ["published-jobs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("jobs")
        .select("*, companies(name, logo_url)")
        .eq("status", "publicada")
        .order("published_at", { ascending: false });
      if (error) throw error;
      return data as JobWithCompany[];
    },
  });
};

export const useJobById = (id: string | undefined) => {
  return useQuery({
    queryKey: ["job", id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("jobs")
        .select("*, companies(name, logo_url)")
        .eq("id", id!)
        .single();
      if (error) throw error;
      return data as JobWithCompany;
    },
  });
};

export const useCompanyJobs = () => {
  return useQuery({
    queryKey: ["company-jobs"],
    queryFn: async () => {
      const { data: { user } } = await (supabase.auth as any).getUser();
      if (!user) throw new Error("Not authenticated");
      
      const { data: profile } = await supabase
        .from("profiles")
        .select("company_id")
        .eq("id", user.id)
        .single();
      
      if (!profile?.company_id) return [];

      const { data, error } = await supabase
        .from("jobs")
        .select("*, companies(name, logo_url)")
        .eq("company_id", profile.company_id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as JobWithCompany[];
    },
  });
};
