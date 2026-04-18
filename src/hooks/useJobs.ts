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

export const useJobApplicationCounts = (jobIds: string[]) => {
  return useQuery({
    queryKey: ["job-application-counts", jobIds.slice().sort().join(",")],
    enabled: jobIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("applications")
        .select("job_id")
        .in("job_id", jobIds);
      if (error) throw error;
      const counts: Record<string, number> = {};
      jobIds.forEach((id) => { counts[id] = 0; });
      (data || []).forEach((row: any) => {
        counts[row.job_id] = (counts[row.job_id] || 0) + 1;
      });
      return counts;
    },
  });
};

export const useJobHiredCounts = (jobIds: string[]) => {
  return useQuery({
    queryKey: ["job-hired-counts", jobIds.slice().sort().join(",")],
    enabled: jobIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("applications")
        .select("job_id")
        .in("job_id", jobIds)
        .eq("stage", "contratado");
      if (error) throw error;
      const counts: Record<string, number> = {};
      jobIds.forEach((id) => { counts[id] = 0; });
      (data || []).forEach((row: any) => {
        counts[row.job_id] = (counts[row.job_id] || 0) + 1;
      });
      return counts;
    },
  });
};
