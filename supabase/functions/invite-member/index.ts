import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { corsHeaders } from "https://esm.sh/@supabase/supabase-js@2.95.0/cors";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Não autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Create client with user's token
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Não autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { email, role } = body;

    // Validate input
    if (!email || typeof email !== "string" || !email.includes("@")) {
      return new Response(JSON.stringify({ error: "Email inválido" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const validRoles = ["empresa", "admin"];
    if (role && !validRoles.includes(role)) {
      return new Response(JSON.stringify({ error: "Role inválida" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get user's company
    const { data: profile } = await userClient
      .from("profiles")
      .select("company_id")
      .eq("id", user.id)
      .single();

    if (!profile?.company_id) {
      return new Response(JSON.stringify({ error: "Usuário não pertence a nenhuma empresa" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check if there's already a pending invitation
    const { data: existing } = await userClient
      .from("company_invitations")
      .select("id")
      .eq("company_id", profile.company_id)
      .eq("email", email.toLowerCase().trim())
      .eq("status", "pending")
      .maybeSingle();

    if (existing) {
      return new Response(JSON.stringify({ error: "Já existe um convite pendente para este email" }), {
        status: 409,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Create invitation
    const { data: invitation, error: insertError } = await userClient
      .from("company_invitations")
      .insert({
        company_id: profile.company_id,
        email: email.toLowerCase().trim(),
        role: role || "empresa",
        invited_by: user.id,
      })
      .select()
      .single();

    if (insertError) {
      console.error("Insert error:", insertError);
      return new Response(JSON.stringify({ error: "Erro ao criar convite" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get company name for the email
    const { data: company } = await userClient
      .from("companies")
      .select("name")
      .eq("id", profile.company_id)
      .single();

    // Try to send invite email via Supabase admin
    const adminClient = createClient(supabaseUrl, supabaseServiceKey);
    
    // Use Supabase's built-in invite to send an email
    // The redirect URL includes the invitation token
    const siteUrl = req.headers.get("origin") || req.headers.get("referer")?.replace(/\/$/, "") || "https://talent-amplified-ai.lovable.app";
    const redirectUrl = `${siteUrl}/aceitar-convite?token=${invitation.token}`;

    const { error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(
      email.toLowerCase().trim(),
      {
        redirectTo: redirectUrl,
        data: {
          full_name: "",
          invitation_token: invitation.token,
          company_name: company?.name || "",
        },
      }
    );

    // If user already exists, that's ok - they can still use the invite link
    if (inviteError && !inviteError.message.includes("already been registered")) {
      console.warn("Invite email error (non-fatal):", inviteError.message);
    }

    // Log the action
    await userClient.from("company_audit_logs").insert({
      company_id: profile.company_id,
      user_id: user.id,
      action: "member_invited",
      entity_type: "invitation",
      entity_id: invitation.id,
      metadata: { email: email.toLowerCase().trim(), role: role || "empresa" },
    });

    return new Response(
      JSON.stringify({
        success: true,
        invitation: {
          id: invitation.id,
          email: invitation.email,
          role: invitation.role,
          status: invitation.status,
          token: invitation.token,
          expires_at: invitation.expires_at,
        },
        invite_link: redirectUrl,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    console.error("Unexpected error:", err);
    return new Response(JSON.stringify({ error: "Erro interno" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
