export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      addons: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          price: number
          slug: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          price?: number
          slug: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          price?: number
          slug?: string
        }
        Relationships: []
      }
      application_audit_logs: {
        Row: {
          candidate_id: string | null
          created_at: string | null
          error_message: string | null
          id: string
          job_id: string | null
          metadata: Json | null
          status: string
          step: string | null
        }
        ComputedFields: never
        Insert: {
          candidate_id?: string | null
          created_at?: string | null
          error_message?: string | null
          id?: string
          job_id?: string | null
          metadata?: Json | null
          status: string
          step?: string | null
        }
        Update: {
          candidate_id?: string | null
          created_at?: string | null
          error_message?: string | null
          id?: string
          job_id?: string | null
          metadata?: Json | null
          status?: string
          step?: string | null
        }
        Relationships: []
      }
      application_notes: {
        Row: {
          application_id: string
          author_id: string
          content: string
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          author_id: string
          content: string
          created_at?: string
          id?: string
        }
        Update: {
          application_id?: string
          author_id?: string
          content?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "application_notes_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
        ]
      }
      applications: {
        Row: {
          ai_analysis: Json | null
          ai_score: number | null
          behavioral_attempt_id: string | null
          candidate_id: string
          cover_letter: string | null
          created_at: string
          evaluation_data: Json | null
          id: string
          job_id: string
          resume_snapshot_url: string | null
          skill_responses: Json | null
          stage: Database["public"]["Enums"]["application_stage"]
          stage_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_analysis?: Json | null
          ai_score?: number | null
          behavioral_attempt_id?: string | null
          candidate_id: string
          cover_letter?: string | null
          created_at?: string
          evaluation_data?: Json | null
          id?: string
          job_id: string
          resume_snapshot_url?: string | null
          skill_responses?: Json | null
          stage?: Database["public"]["Enums"]["application_stage"]
          stage_id?: string | null
          updated_at?: string
        }
        Update: {
          ai_analysis?: Json | null
          ai_score?: number | null
          behavioral_attempt_id?: string | null
          candidate_id?: string
          cover_letter?: string | null
          created_at?: string
          evaluation_data?: Json | null
          id?: string
          job_id?: string
          resume_snapshot_url?: string | null
          skill_responses?: Json | null
          stage?: Database["public"]["Enums"]["application_stage"]
          stage_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "applications_behavioral_attempt_id_fkey"
            columns: ["behavioral_attempt_id"]
            isOneToOne: false
            referencedRelation: "behavioral_assessment_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      behavioral_assessment_attempts: {
        Row: {
          candidate_id: string
          completed_at: string | null
          id: string
          last_updated_at: string
          started_at: string
          status: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          candidate_id: string
          completed_at?: string | null
          id?: string
          last_updated_at?: string
          started_at?: string
          status?: string
          version_id: string
        }
        Update: {
          candidate_id?: string
          completed_at?: string | null
          id?: string
          last_updated_at?: string
          started_at?: string
          status?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "behavioral_assessment_attempts_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "behavioral_instrument_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      behavioral_assessment_responses: {
        Row: {
          answered_at: string
          attempt_id: string
          id: string
          item_id: string
          value: number
        }
        ComputedFields: never
        Insert: {
          answered_at?: string
          attempt_id: string
          id?: string
          item_id: string
          value: number
        }
        Update: {
          answered_at?: string
          attempt_id?: string
          id?: string
          item_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "behavioral_assessment_responses_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "behavioral_assessment_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "behavioral_assessment_responses_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "behavioral_instrument_items"
            referencedColumns: ["id"]
          },
        ]
      }
      behavioral_assessment_results: {
        Row: {
          attempt_id: string
          calculated_at: string
          calculation_rule: string
          id: string
          index_c: number
          index_d: number
          index_i: number
          index_s: number
          version_id: string
        }
        ComputedFields: never
        Insert: {
          attempt_id: string
          calculated_at?: string
          calculation_rule: string
          id?: string
          index_c: number
          index_d: number
          index_i: number
          index_s: number
          version_id: string
        }
        Update: {
          attempt_id?: string
          calculated_at?: string
          calculation_rule?: string
          id?: string
          index_c?: number
          index_d?: number
          index_i?: number
          index_s?: number
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "behavioral_assessment_results_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: true
            referencedRelation: "behavioral_assessment_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "behavioral_assessment_results_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "behavioral_instrument_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      behavioral_instrument_interpretations: {
        Row: {
          description: string
          dimension: string
          id: string
          suggested_questions: string[]
          updated_at: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          description: string
          dimension: string
          id?: string
          suggested_questions?: string[]
          updated_at?: string
          version_id: string
        }
        Update: {
          description?: string
          dimension?: string
          id?: string
          suggested_questions?: string[]
          updated_at?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "behavioral_instrument_interpretations_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "behavioral_instrument_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      behavioral_instrument_items: {
        Row: {
          created_at: string
          dimension: string
          id: string
          is_active: boolean
          item_code: string
          order_index: number
          statement: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dimension: string
          id?: string
          is_active?: boolean
          item_code: string
          order_index: number
          statement: string
          version_id: string
        }
        Update: {
          created_at?: string
          dimension?: string
          id?: string
          is_active?: boolean
          item_code?: string
          order_index?: number
          statement?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "behavioral_instrument_items_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "behavioral_instrument_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      behavioral_instrument_versions: {
        Row: {
          archived_at: string | null
          calculation_rule: string
          created_at: string
          created_by: string | null
          id: string
          methodology_notes: string
          published_at: string | null
          published_by: string | null
          status: string
          version_number: number
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          calculation_rule: string
          created_at?: string
          created_by?: string | null
          id?: string
          methodology_notes: string
          published_at?: string | null
          published_by?: string | null
          status?: string
          version_number: number
        }
        Update: {
          archived_at?: string | null
          calculation_rule?: string
          created_at?: string
          created_by?: string | null
          id?: string
          methodology_notes?: string
          published_at?: string | null
          published_by?: string | null
          status?: string
          version_number?: number
        }
        Relationships: []
      }
      billing_events: {
        Row: {
          company_id: string | null
          created_at: string
          id: string
          payload: Json | null
          type: string
        }
        ComputedFields: never
        Insert: {
          company_id?: string | null
          created_at?: string
          id?: string
          payload?: Json | null
          type: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          id?: string
          payload?: Json | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "billing_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      candidate_assessments: {
        Row: {
          created_at: string
          id: string
          profile_summary: string | null
          recommendation: string | null
          responses: NonNullable<Json>
          score_comportamento: number | null
          score_habilidades: number | null
          score_profissional: number | null
          score_total: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          profile_summary?: string | null
          recommendation?: string | null
          responses?: NonNullable<Json>
          score_comportamento?: number | null
          score_habilidades?: number | null
          score_profissional?: number | null
          score_total?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          profile_summary?: string | null
          recommendation?: string | null
          responses?: NonNullable<Json>
          score_comportamento?: number | null
          score_habilidades?: number | null
          score_profissional?: number | null
          score_total?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      candidate_certifications: {
        Row: {
          created_at: string
          credential_url: string | null
          expiry_date: string | null
          id: string
          issue_date: string | null
          issuing_organization: string | null
          name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credential_url?: string | null
          expiry_date?: string | null
          id?: string
          issue_date?: string | null
          issuing_organization?: string | null
          name: string
          user_id: string
        }
        Update: {
          created_at?: string
          credential_url?: string | null
          expiry_date?: string | null
          id?: string
          issue_date?: string | null
          issuing_organization?: string | null
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      candidate_education: {
        Row: {
          created_at: string
          degree: string
          description: string | null
          end_date: string | null
          field_of_study: string | null
          id: string
          institution: string
          start_date: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          degree: string
          description?: string | null
          end_date?: string | null
          field_of_study?: string | null
          id?: string
          institution: string
          start_date?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          degree?: string
          description?: string | null
          end_date?: string | null
          field_of_study?: string | null
          id?: string
          institution?: string
          start_date?: string | null
          user_id?: string
        }
        Relationships: []
      }
      candidate_experience: {
        Row: {
          company_name: string
          created_at: string
          description: string | null
          end_date: string | null
          id: string
          is_current: boolean | null
          location: string | null
          start_date: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_name: string
          created_at?: string
          description?: string | null
          end_date?: string | null
          id?: string
          is_current?: boolean | null
          location?: string | null
          start_date?: string | null
          title: string
          user_id: string
        }
        Update: {
          company_name?: string
          created_at?: string
          description?: string | null
          end_date?: string | null
          id?: string
          is_current?: boolean | null
          location?: string | null
          start_date?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      candidate_languages: {
        Row: {
          id: string
          language: string
          proficiency: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          language: string
          proficiency?: string | null
          user_id: string
        }
        Update: {
          id?: string
          language?: string
          proficiency?: string | null
          user_id?: string
        }
        Relationships: []
      }
      candidate_skills: {
        Row: {
          id: string
          proficiency_level: string | null
          skill_name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          proficiency_level?: string | null
          skill_name: string
          user_id: string
        }
        Update: {
          id?: string
          proficiency_level?: string | null
          skill_name?: string
          user_id?: string
        }
        Relationships: []
      }
      companies: {
        Row: {
          canceled_at: string | null
          city: string | null
          created_at: string
          current_period_end: string | null
          description: string | null
          employee_count: string | null
          id: string
          industry: string | null
          logo_url: string | null
          name: string
          plan_code: string
          slug: string
          state: string | null
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          subscription_active: boolean
          subscription_status: string
          trial_ends_at: string | null
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          canceled_at?: string | null
          city?: string | null
          created_at?: string
          current_period_end?: string | null
          description?: string | null
          employee_count?: string | null
          id?: string
          industry?: string | null
          logo_url?: string | null
          name: string
          plan_code?: string
          slug: string
          state?: string | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          subscription_active?: boolean
          subscription_status?: string
          trial_ends_at?: string | null
          updated_at?: string
          website?: string | null
        }
        Update: {
          canceled_at?: string | null
          city?: string | null
          created_at?: string
          current_period_end?: string | null
          description?: string | null
          employee_count?: string | null
          id?: string
          industry?: string | null
          logo_url?: string | null
          name?: string
          plan_code?: string
          slug?: string
          state?: string | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          subscription_active?: boolean
          subscription_status?: string
          trial_ends_at?: string | null
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      company_addons: {
        Row: {
          addon_id: string | null
          company_id: string | null
          created_at: string
          expires_at: string | null
          id: string
          is_active: boolean
        }
        ComputedFields: never
        Insert: {
          addon_id?: string | null
          company_id?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
        }
        Update: {
          addon_id?: string | null
          company_id?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "company_addons_addon_id_fkey"
            columns: ["addon_id"]
            isOneToOne: false
            referencedRelation: "addons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_addons_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_audit_logs: {
        Row: {
          action: string
          company_id: string
          created_at: string
          entity_id: string | null
          entity_type: string | null
          id: string
          metadata: Json | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          company_id: string
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          metadata?: Json | null
          user_id: string
        }
        Update: {
          action?: string
          company_id?: string
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          metadata?: Json | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_audit_logs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_invitations: {
        Row: {
          company_id: string
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string
          role: Database["public"]["Enums"]["app_role"]
          status: Database["public"]["Enums"]["invitation_status"]
          token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invited_by: string
          role?: Database["public"]["Enums"]["app_role"]
          status?: Database["public"]["Enums"]["invitation_status"]
          token?: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string
          role?: Database["public"]["Enums"]["app_role"]
          status?: Database["public"]["Enums"]["invitation_status"]
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_invitations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_plans: {
        Row: {
          ai_analyses_used: number
          company_id: string
          created_at: string
          expires_at: string | null
          id: string
          is_active: boolean
          max_ai_analyses_per_month: number
          max_candidates_per_job: number
          max_jobs: number
          plan_name: string
          started_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_analyses_used?: number
          company_id: string
          created_at?: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
          max_ai_analyses_per_month?: number
          max_candidates_per_job?: number
          max_jobs?: number
          plan_name?: string
          started_at?: string
          updated_at?: string
        }
        Update: {
          ai_analyses_used?: number
          company_id?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
          max_ai_analyses_per_month?: number
          max_candidates_per_job?: number
          max_jobs?: number
          plan_name?: string
          started_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_plans_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_messages: {
        Row: {
          created_at: string
          email: string
          id: string
          message: string
          name: string
          phone: string | null
          source: string | null
          subject: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          message: string
          name: string
          phone?: string | null
          source?: string | null
          subject?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          message?: string
          name?: string
          phone?: string | null
          source?: string | null
          subject?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      coupon_redemptions: {
        Row: {
          company_id: string
          coupon_id: string
          created_at: string
          id: string
          redeemed_at: string
          status: string
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          coupon_id: string
          created_at?: string
          id?: string
          redeemed_at?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
        }
        Update: {
          company_id?: string
          coupon_id?: string
          created_at?: string
          id?: string
          redeemed_at?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "coupon_redemptions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coupon_redemptions_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupons"
            referencedColumns: ["id"]
          },
        ]
      }
      coupons: {
        Row: {
          active: boolean
          applicable_plans: string[]
          code: string
          created_at: string
          created_by: string
          current_redemptions: number
          discount_value: number | null
          duration_in_months: number | null
          duration_type: Database["public"]["Enums"]["coupon_duration"]
          expires_at: string | null
          id: string
          max_redemptions: number | null
          stripe_coupon_id: string | null
          stripe_promotion_code_id: string | null
          trial_days: number | null
          type: Database["public"]["Enums"]["coupon_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          applicable_plans?: string[]
          code: string
          created_at?: string
          created_by: string
          current_redemptions?: number
          discount_value?: number | null
          duration_in_months?: number | null
          duration_type?: Database["public"]["Enums"]["coupon_duration"]
          expires_at?: string | null
          id?: string
          max_redemptions?: number | null
          stripe_coupon_id?: string | null
          stripe_promotion_code_id?: string | null
          trial_days?: number | null
          type?: Database["public"]["Enums"]["coupon_type"]
          updated_at?: string
        }
        Update: {
          active?: boolean
          applicable_plans?: string[]
          code?: string
          created_at?: string
          created_by?: string
          current_redemptions?: number
          discount_value?: number | null
          duration_in_months?: number | null
          duration_type?: Database["public"]["Enums"]["coupon_duration"]
          expires_at?: string | null
          id?: string
          max_redemptions?: number | null
          stripe_coupon_id?: string | null
          stripe_promotion_code_id?: string | null
          trial_days?: number | null
          type?: Database["public"]["Enums"]["coupon_type"]
          updated_at?: string
        }
        Relationships: []
      }
      demo_requests: {
        Row: {
          company: string | null
          created_at: string
          email: string
          id: string
          message: string | null
          name: string
          phone: string | null
          preferred_date: string | null
          source: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          company?: string | null
          created_at?: string
          email: string
          id?: string
          message?: string | null
          name: string
          phone?: string | null
          preferred_date?: string | null
          source?: string | null
          user_id?: string | null
        }
        Update: {
          company?: string | null
          created_at?: string
          email?: string
          id?: string
          message?: string | null
          name?: string
          phone?: string | null
          preferred_date?: string | null
          source?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      favorites: {
        Row: {
          candidate_id: string
          company_id: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          candidate_id: string
          company_id: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          candidate_id?: string
          company_id?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorites_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_usage: {
        Row: {
          company_id: string | null
          created_at: string
          current_usage: number
          feature_key: string
          id: string
          reset_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id?: string | null
          created_at?: string
          current_usage?: number
          feature_key: string
          id?: string
          reset_at?: string | null
          updated_at?: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          current_usage?: number
          feature_key?: string
          id?: string
          reset_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "feature_usage_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      impersonation_logs: {
        Row: {
          action: string
          company_id: string
          created_at: string
          id: string
          super_admin_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          company_id: string
          created_at?: string
          id?: string
          super_admin_id: string
        }
        Update: {
          action?: string
          company_id?: string
          created_at?: string
          id?: string
          super_admin_id?: string
        }
        Relationships: []
      }
      jobs: {
        Row: {
          area: string | null
          closed_at: string | null
          company_id: string
          contract_type: Database["public"]["Enums"]["contract_type"] | null
          created_at: string
          created_by: string
          description: string | null
          experience_level:
            | Database["public"]["Enums"]["experience_level"]
            | null
          id: string
          is_remote: boolean | null
          job_type: string
          location: string | null
          published_at: string | null
          requirements: string[] | null
          requires_behavioral_assessment: boolean
          responsibilities: string[] | null
          salary_max: number | null
          salary_min: number | null
          skills: string[] | null
          slug: string
          status: Database["public"]["Enums"]["job_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area?: string | null
          closed_at?: string | null
          company_id: string
          contract_type?: Database["public"]["Enums"]["contract_type"] | null
          created_at?: string
          created_by: string
          description?: string | null
          experience_level?:
            | Database["public"]["Enums"]["experience_level"]
            | null
          id?: string
          is_remote?: boolean | null
          job_type?: string
          location?: string | null
          published_at?: string | null
          requirements?: string[] | null
          requires_behavioral_assessment?: boolean
          responsibilities?: string[] | null
          salary_max?: number | null
          salary_min?: number | null
          skills?: string[] | null
          slug?: string
          status?: Database["public"]["Enums"]["job_status"]
          title: string
          updated_at?: string
        }
        Update: {
          area?: string | null
          closed_at?: string | null
          company_id?: string
          contract_type?: Database["public"]["Enums"]["contract_type"] | null
          created_at?: string
          created_by?: string
          description?: string | null
          experience_level?:
            | Database["public"]["Enums"]["experience_level"]
            | null
          id?: string
          is_remote?: boolean | null
          job_type?: string
          location?: string | null
          published_at?: string | null
          requirements?: string[] | null
          requires_behavioral_assessment?: boolean
          responsibilities?: string[] | null
          salary_max?: number | null
          salary_min?: number | null
          skills?: string[] | null
          slug?: string
          status?: Database["public"]["Enums"]["job_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "jobs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          link: string | null
          message: string
          read: boolean
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          link?: string | null
          message: string
          read?: boolean
          title: string
          type?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          link?: string | null
          message?: string
          read?: boolean
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      pipeline_audit_logs: {
        Row: {
          action: string
          company_id: string
          created_at: string
          details: Json | null
          id: string
          stage_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          company_id: string
          created_at?: string
          details?: Json | null
          id?: string
          stage_id?: string | null
          user_id: string
        }
        Update: {
          action?: string
          company_id?: string
          created_at?: string
          details?: Json | null
          id?: string
          stage_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pipeline_audit_logs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      pipeline_stages: {
        Row: {
          color: string
          company_id: string
          created_at: string
          id: string
          is_active: boolean
          is_default_initial: boolean
          is_final_negative: boolean
          is_final_positive: boolean
          name: string
          order_index: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          company_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_default_initial?: boolean
          is_final_negative?: boolean
          is_final_positive?: boolean
          name: string
          order_index?: number
          updated_at?: string
        }
        Update: {
          color?: string
          company_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_default_initial?: boolean
          is_final_negative?: boolean
          is_final_positive?: boolean
          name?: string
          order_index?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pipeline_stages_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_features: {
        Row: {
          created_at: string
          feature_key: string
          id: string
          limit_value: Json | null
          plan_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          feature_key: string
          id?: string
          limit_value?: Json | null
          plan_id?: string | null
        }
        Update: {
          created_at?: string
          feature_key?: string
          id?: string
          limit_value?: Json | null
          plan_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "plan_features_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          price_monthly: number
          price_yearly: number
          slug: string
          stripe_price_id: string | null
          stripe_price_id_yearly: string | null
          stripe_product_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          price_monthly?: number
          price_yearly?: number
          slug: string
          stripe_price_id?: string | null
          stripe_price_id_yearly?: string | null
          stripe_product_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          price_monthly?: number
          price_yearly?: number
          slug?: string
          stripe_price_id?: string | null
          stripe_price_id_yearly?: string | null
          stripe_product_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          city: string | null
          company_id: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          instagram: string | null
          linkedin_url: string | null
          phone: string | null
          portfolio_url: string | null
          resume_url: string | null
          updated_at: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          city?: string | null
          company_id?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          instagram?: string | null
          linkedin_url?: string | null
          phone?: string | null
          portfolio_url?: string | null
          resume_url?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          city?: string | null
          company_id?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          instagram?: string | null
          linkedin_url?: string | null
          phone?: string | null
          portfolio_url?: string | null
          resume_url?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      public_job_links: {
        Row: {
          company_id: string
          created_at: string | null
          created_by: string | null
          expires_at: string | null
          id: string
          is_active: boolean
          token: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string | null
          created_by?: string | null
          expires_at?: string | null
          id?: string
          is_active?: boolean
          token?: string
        }
        Update: {
          company_id?: string
          created_at?: string | null
          created_by?: string | null
          expires_at?: string | null
          id?: string
          is_active?: boolean
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "public_job_links_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_events: {
        Row: {
          company_id: string | null
          created_at: string
          id: string
          payload_summary: Json | null
          processed: boolean
          stripe_event_id: string
          stripe_event_type: string
        }
        ComputedFields: never
        Insert: {
          company_id?: string | null
          created_at?: string
          id?: string
          payload_summary?: Json | null
          processed?: boolean
          stripe_event_id: string
          stripe_event_type: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          id?: string
          payload_summary?: Json | null
          processed?: boolean
          stripe_event_id?: string
          stripe_event_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          billing_cycle: string | null
          cancel_at_period_end: boolean
          canceled_at: string | null
          company_id: string
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          id: string
          is_trial: boolean | null
          last_payment_status: string | null
          latest_invoice_id: string | null
          plan_id: string | null
          status: string
          stripe_customer_id: string
          stripe_price_id: string | null
          stripe_subscription_id: string
          trial_ends_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billing_cycle?: string | null
          cancel_at_period_end?: boolean
          canceled_at?: string | null
          company_id: string
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          is_trial?: boolean | null
          last_payment_status?: string | null
          latest_invoice_id?: string | null
          plan_id?: string | null
          status?: string
          stripe_customer_id: string
          stripe_price_id?: string | null
          stripe_subscription_id: string
          trial_ends_at?: string | null
          updated_at?: string
        }
        Update: {
          billing_cycle?: string | null
          cancel_at_period_end?: boolean
          canceled_at?: string | null
          company_id?: string
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          is_trial?: boolean | null
          last_payment_status?: string | null
          latest_invoice_id?: string | null
          plan_id?: string | null
          status?: string
          stripe_customer_id?: string
          stripe_price_id?: string | null
          stripe_subscription_id?: string
          trial_ends_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      support_chat_logs: {
        Row: {
          ai_response: string
          company_id: string | null
          created_at: string
          detected_intent: string | null
          id: string
          metadata: Json | null
          session_id: string
          user_id: string | null
          user_message: string
        }
        ComputedFields: never
        Insert: {
          ai_response: string
          company_id?: string | null
          created_at?: string
          detected_intent?: string | null
          id?: string
          metadata?: Json | null
          session_id: string
          user_id?: string | null
          user_message: string
        }
        Update: {
          ai_response?: string
          company_id?: string | null
          created_at?: string
          detected_intent?: string | null
          id?: string
          metadata?: Json | null
          session_id?: string
          user_id?: string | null
          user_message?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_chat_logs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      talent_tags: {
        Row: {
          candidate_id: string
          company_id: string
          created_at: string
          id: string
          tag: string
        }
        ComputedFields: never
        Insert: {
          candidate_id: string
          company_id: string
          created_at?: string
          id?: string
          tag: string
        }
        Update: {
          candidate_id?: string
          company_id?: string
          created_at?: string
          id?: string
          tag?: string
        }
        Relationships: [
          {
            foreignKeyName: "talent_tags_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      team_job_profile_versions: {
        Row: {
          activities_description: string | null
          ai_profile: NonNullable<Json>
          approved_at: string | null
          approved_by: string | null
          assumptions: string[]
          company_id: string
          context_notes: string | null
          created_at: string
          created_by: string | null
          generated_by: string
          id: string
          reviewed_profile: NonNullable<Json>
          role_title_input: string
          sector: string | null
          status: string
          time_in_role: string | null
        }
        ComputedFields: never
        Insert: {
          activities_description?: string | null
          ai_profile: NonNullable<Json>
          approved_at?: string | null
          approved_by?: string | null
          assumptions?: string[]
          company_id: string
          context_notes?: string | null
          created_at?: string
          created_by?: string | null
          generated_by: string
          id?: string
          reviewed_profile: NonNullable<Json>
          role_title_input: string
          sector?: string | null
          status?: string
          time_in_role?: string | null
        }
        Update: {
          activities_description?: string | null
          ai_profile?: NonNullable<Json>
          approved_at?: string | null
          approved_by?: string | null
          assumptions?: string[]
          company_id?: string
          context_notes?: string | null
          created_at?: string
          created_by?: string | null
          generated_by?: string
          id?: string
          reviewed_profile?: NonNullable<Json>
          role_title_input?: string
          sector?: string | null
          status?: string
          time_in_role?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "team_job_profile_versions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      team_role_comparisons: {
        Row: {
          analysis_error: string | null
          analysis_locked_at: string | null
          company_id: string
          compared_role_title: string
          comparison_history: NonNullable<Json>
          comparison_result: Json | null
          comparison_version: number
          context_notes: string | null
          created_at: string
          created_by: string | null
          id: string
          job_profile_version_id: string | null
          participation_id: string
          segment: string | null
          seniority: string | null
          status: string
          supplement_test_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          analysis_error?: string | null
          analysis_locked_at?: string | null
          company_id: string
          compared_role_title: string
          comparison_history?: NonNullable<Json>
          comparison_result?: Json | null
          comparison_version?: number
          context_notes?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          job_profile_version_id?: string | null
          participation_id: string
          segment?: string | null
          seniority?: string | null
          status?: string
          supplement_test_id?: string | null
          updated_at?: string
        }
        Update: {
          analysis_error?: string | null
          analysis_locked_at?: string | null
          company_id?: string
          compared_role_title?: string
          comparison_history?: NonNullable<Json>
          comparison_result?: Json | null
          comparison_version?: number
          context_notes?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          job_profile_version_id?: string | null
          participation_id?: string
          segment?: string | null
          seniority?: string | null
          status?: string
          supplement_test_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_role_comparisons_job_profile_version_id_fkey"
            columns: ["job_profile_version_id"]
            isOneToOne: false
            referencedRelation: "team_job_profile_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_role_comparisons_participation_id_fkey"
            columns: ["participation_id"]
            isOneToOne: false
            referencedRelation: "team_test_participations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_role_comparisons_supplement_test_id_fkey"
            columns: ["supplement_test_id"]
            isOneToOne: false
            referencedRelation: "team_tests"
            referencedColumns: ["id"]
          },
        ]
      }
      team_test_participations: {
        Row: {
          activities_description: string | null
          analysis_error: string | null
          analysis_locked_at: string | null
          behavioral_attempt_id: string | null
          behavioral_status: string
          collaborator_user_id: string
          company_id: string
          completed_at: string | null
          created_at: string
          email: string | null
          experience_confirmation: Json | null
          full_name: string
          id: string
          interests: Json | null
          job_profile_version_id: string
          manager_assessment: Json | null
          phone: string | null
          profile_confirmation: Json | null
          report: Json | null
          report_generated_at: string | null
          report_history: NonNullable<Json>
          report_input_snapshot: Json | null
          report_version: number
          resume_url: string | null
          role_title_input: string
          sector: string | null
          self_assessment: Json | null
          started_at: string
          status: string
          technical_quiz: Json | null
          test_id: string
          time_in_role: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activities_description?: string | null
          analysis_error?: string | null
          analysis_locked_at?: string | null
          behavioral_attempt_id?: string | null
          behavioral_status?: string
          collaborator_user_id: string
          company_id: string
          completed_at?: string | null
          created_at?: string
          email?: string | null
          experience_confirmation?: Json | null
          full_name: string
          id?: string
          interests?: Json | null
          job_profile_version_id: string
          manager_assessment?: Json | null
          phone?: string | null
          profile_confirmation?: Json | null
          report?: Json | null
          report_generated_at?: string | null
          report_history?: NonNullable<Json>
          report_input_snapshot?: Json | null
          report_version?: number
          resume_url?: string | null
          role_title_input: string
          sector?: string | null
          self_assessment?: Json | null
          started_at?: string
          status?: string
          technical_quiz?: Json | null
          test_id: string
          time_in_role?: string | null
          updated_at?: string
        }
        Update: {
          activities_description?: string | null
          analysis_error?: string | null
          analysis_locked_at?: string | null
          behavioral_attempt_id?: string | null
          behavioral_status?: string
          collaborator_user_id?: string
          company_id?: string
          completed_at?: string | null
          created_at?: string
          email?: string | null
          experience_confirmation?: Json | null
          full_name?: string
          id?: string
          interests?: Json | null
          job_profile_version_id?: string
          manager_assessment?: Json | null
          phone?: string | null
          profile_confirmation?: Json | null
          report?: Json | null
          report_generated_at?: string | null
          report_history?: NonNullable<Json>
          report_input_snapshot?: Json | null
          report_version?: number
          resume_url?: string | null
          role_title_input?: string
          sector?: string | null
          self_assessment?: Json | null
          started_at?: string
          status?: string
          technical_quiz?: Json | null
          test_id?: string
          time_in_role?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_test_participations_behavioral_attempt_id_fkey"
            columns: ["behavioral_attempt_id"]
            isOneToOne: false
            referencedRelation: "behavioral_assessment_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_test_participations_job_profile_version_id_fkey"
            columns: ["job_profile_version_id"]
            isOneToOne: false
            referencedRelation: "team_job_profile_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_test_participations_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "team_tests"
            referencedColumns: ["id"]
          },
        ]
      }
      team_tests: {
        Row: {
          closed_at: string | null
          closed_by: string | null
          company_id: string
          created_at: string
          created_by: string | null
          deadline: string | null
          description: string | null
          fixed_role_title: string | null
          id: string
          job_profile_version_id: string | null
          role_mode: string
          sector: string | null
          share_token: string
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          closed_by?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          deadline?: string | null
          description?: string | null
          fixed_role_title?: string | null
          id?: string
          job_profile_version_id?: string | null
          role_mode: string
          sector?: string | null
          share_token?: string
          status?: string
          title: string
        }
        Update: {
          closed_at?: string | null
          closed_by?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          deadline?: string | null
          description?: string | null
          fixed_role_title?: string | null
          id?: string
          job_profile_version_id?: string | null
          role_mode?: string
          sector?: string | null
          share_token?: string
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_tests_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_tests_job_profile_version_id_fkey"
            columns: ["job_profile_version_id"]
            isOneToOne: false
            referencedRelation: "team_job_profile_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_invitation: { Args: { _token: string }; Returns: Json }
      can_company_access: { Args: { _company_id: string }; Returns: boolean }
      claim_team_scores_backfill_batch: {
        Args: { p_limit?: number }
        Returns: {
          activities_description: string | null
          analysis_error: string | null
          analysis_locked_at: string | null
          behavioral_attempt_id: string | null
          behavioral_status: string
          collaborator_user_id: string
          company_id: string
          completed_at: string | null
          created_at: string
          email: string | null
          experience_confirmation: Json | null
          full_name: string
          id: string
          interests: Json | null
          job_profile_version_id: string
          manager_assessment: Json | null
          phone: string | null
          profile_confirmation: Json | null
          report: Json | null
          report_generated_at: string | null
          report_history: NonNullable<Json>
          report_input_snapshot: Json | null
          report_version: number
          resume_url: string | null
          role_title_input: string
          sector: string | null
          self_assessment: Json | null
          started_at: string
          status: string
          technical_quiz: Json | null
          test_id: string
          time_in_role: string | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "team_test_participations"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      complete_behavioral_attempt: {
        Args: { p_attempt_id: string }
        Returns: Json
      }
      count_team_scores_backfill_pending: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      create_default_pipeline_stages: {
        Args: { p_company_id: string }
        Returns: undefined
      }
      fn_build_team_participation_state: {
        Args: { p_participation_id: string }
        Returns: Json
      }
      get_company_feature_limit: {
        Args: { p_company_id: string; p_feature_key: string }
        Returns: string
      }
      get_invitation_by_token: {
        Args: { _token: string }
        Returns: {
          company_id: string
          company_logo_url: string
          company_name: string
          email: string
          expires_at: string
          id: string
          role: string
          status: string
        }[]
      }
      get_public_platform_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          candidate_count: number
          company_count: number
          job_count: number
        }[]
      }
      get_team_test_participation_state: {
        Args: { p_share_token: string }
        Returns: Json
      }
      get_team_test_preview: { Args: { p_share_token: string }; Returns: Json }
      get_user_company_id: { Args: { _user_id: string }; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      increment_coupon_redemptions: {
        Args: { _coupon_id: string }
        Returns: undefined
      }
      increment_feature_usage: {
        Args: {
          company_id: string
          feature_key: string
          increment_val?: number
        }
        Returns: undefined
      }
      manage_team_member: {
        Args: {
          _action: string
          _new_role?: Database["public"]["Enums"]["app_role"]
          _target_user_id: string
        }
        Returns: Json
      }
      record_team_behavioral_catchup: {
        Args: { p_participation_id: string }
        Returns: Json
      }
      register_company: {
        Args: {
          _city?: string
          _company_name: string
          _industry?: string
          _slug: string
          _state?: string
          _website?: string
        }
        Returns: string
      }
      reset_ai_analyses_monthly: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      save_behavioral_responses: {
        Args: { p_attempt_id: string; p_responses: Json }
        Returns: Json
      }
      save_team_participation_step: {
        Args: { p_data: Json; p_participation_id: string; p_step: string }
        Returns: Json
      }
      slugify: { Args: { title: string }; Returns: string }
      start_behavioral_attempt: { Args: { p_job_id: string }; Returns: Json }
      start_team_behavioral_attempt: {
        Args: { p_participation_id: string }
        Returns: Json
      }
      start_team_test_participation: {
        Args: {
          p_activities_description: string
          p_ai_profile?: Json
          p_email: string
          p_full_name: string
          p_phone: string
          p_profile_confirmation: Json
          p_role_title: string
          p_sector: string
          p_share_token: string
          p_time_in_role: string
        }
        Returns: Json
      }
    }
    Enums: {
      app_role: "admin" | "empresa" | "candidato" | "super_admin"
      application_stage:
        | "candidatura_recebida"
        | "triagem_automatica"
        | "analise_rh"
        | "teste_tecnico"
        | "entrevista"
        | "proposta"
        | "contratado"
        | "reprovado"
      contract_type: "CLT" | "PJ" | "Estagio" | "Temporario" | "Freelancer"
      coupon_duration: "once" | "repeating" | "forever"
      coupon_type: "percentage" | "fixed" | "trial" | "hybrid"
      experience_level:
        | "Estagio"
        | "Junior"
        | "Pleno"
        | "Senior"
        | "Especialista"
        | "Gestor"
      invitation_status: "pending" | "accepted" | "expired" | "cancelled"
      job_status: "rascunho" | "publicada" | "pausada" | "fechada"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "empresa", "candidato", "super_admin"],
      application_stage: [
        "candidatura_recebida",
        "triagem_automatica",
        "analise_rh",
        "teste_tecnico",
        "entrevista",
        "proposta",
        "contratado",
        "reprovado",
      ],
      contract_type: ["CLT", "PJ", "Estagio", "Temporario", "Freelancer"],
      coupon_duration: ["once", "repeating", "forever"],
      coupon_type: ["percentage", "fixed", "trial", "hybrid"],
      experience_level: [
        "Estagio",
        "Junior",
        "Pleno",
        "Senior",
        "Especialista",
        "Gestor",
      ],
      invitation_status: ["pending", "accepted", "expired", "cancelled"],
      job_status: ["rascunho", "publicada", "pausada", "fechada"],
    },
  },
} as const
