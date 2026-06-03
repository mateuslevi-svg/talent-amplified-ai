import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
    const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? ''

    // Auth check — derive userId/companyId from token, never trust body
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Não autenticado' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }
    const userClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    })
    const { data: { user: authedUser } } = await userClient.auth.getUser()
    if (!authedUser) {
      return new Response(JSON.stringify({ error: 'Não autenticado' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const { message, sessionId } = await req.json()
    const userId = authedUser.id

    const supabase = createClient(SUPABASE_URL, SERVICE_KEY)

    // Resolve companyId from authenticated profile
    const { data: profile } = await supabase
      .from('profiles').select('company_id').eq('id', userId).maybeSingle()
    const companyId = profile?.company_id ?? null

    // 1. Fetch contextual data
    const { data: plans } = await supabase
      .from('plans')
      .select('name, slug, description, price_monthly, price_yearly, plan_features(feature_key, limit_value, is_enabled)')
      .eq('is_active', true)

    const { data: history } = await supabase
      .from('support_chat_logs')
      .select('user_message, ai_response')
      .eq('session_id', sessionId)
      .order('created_at', { ascending: true })
      .limit(10)

    const chatHistory = (history || []).flatMap((h: any) => [
      { role: 'user', content: h.user_message },
      { role: 'assistant', content: h.ai_response },
    ])

    const { data: jobs } = await supabase
      .from('jobs')
      .select('id, title, location, work_model, contract_type, companies(name)')
      .eq('status', 'publicada')
      .order('created_at', { ascending: false })
      .limit(10)

    let companyContext = ''
    if (companyId) {
      const { data: company } = await supabase.from('companies').select('name').eq('id', companyId).maybeSingle()
      if (company) companyContext = `O usuário pertence à empresa: ${company.name}.`
    }

    const systemPrompt = `Você é o Assistente Virtual oficial do Amplify Talentos, uma plataforma moderna de recrutamento (ATS) com IA.

Contexto:
${companyContext}

Planos disponíveis:
${JSON.stringify(plans ?? [])}

Vagas em aberto (amostra recente):
${JSON.stringify(jobs ?? [])}

Capacidades:
- Responder dúvidas sobre vagas (use os dados reais acima).
- Explicar planos (Starter, Growth, Enterprise).
- Explicar a plataforma (pipeline ATS, análise por IA, gestão de candidatos).
- Orientar sobre cadastro, assinatura e onboarding.
- Para falar com um humano, oriente o usuário a acessar a página /contato.

Instruções:
- Seja natural, prestativo e profissional.
- Sempre responda em Português (PT-BR).
- Ao mostrar vagas, inclua o nome da empresa, localização e link no formato [Ver vaga](/vaga/ID).
- Use markdown para formatar listas e destaques.
- Não invente dados. Se não souber, sugira acessar /contato.
- Seja conciso e direto.`

    // 2. Call Lovable AI Gateway
    const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY')
    if (!LOVABLE_API_KEY) {
      throw new Error('LOVABLE_API_KEY not configured')
    }

    const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${LOVABLE_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash',
        messages: [
          { role: 'system', content: systemPrompt },
          ...chatHistory,
          { role: 'user', content: message },
        ],
      }),
    })

    if (!response.ok) {
      const errText = await response.text()
      console.error('AI Gateway error:', response.status, errText)
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ response: 'Estamos com muitas solicitações no momento. Tente novamente em instantes.' }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ response: 'Créditos de IA esgotados. Por favor, entre em contato em /contato.' }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
      throw new Error(`AI Gateway returned ${response.status}: ${errText}`)
    }

    const aiData = await response.json()
    const aiMessage = aiData?.choices?.[0]?.message?.content
      ?? 'Desculpe, não consegui gerar uma resposta agora. Tente novamente.'

    // 3. Log
    await supabase.from('support_chat_logs').insert({
      user_id: userId || null,
      company_id: companyId || null,
      session_id: sessionId,
      user_message: message,
      ai_response: aiMessage,
      detected_intent: null,
      metadata: { model: 'google/gemini-2.5-flash' },
    })

    return new Response(JSON.stringify({ response: aiMessage }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (error: any) {
    console.error('support-ai-agent error:', error)
    return new Response(JSON.stringify({ error: error?.message ?? 'Internal error' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    })
  }
})
