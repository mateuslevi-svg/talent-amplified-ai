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
    const { message, sessionId, userId, companyId } = await req.json()

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    // 1. Fetch Contextual Data
    // Plans
    const { data: plans } = await supabase.from('plans').select('*, plan_features(*)').eq('is_active', true)
    
    // Fetch conversation history for context
    const { data: history } = await supabase
      .from('support_chat_logs')
      .select('user_message, ai_response')
      .eq('session_id', sessionId)
      .order('created_at', { ascending: true })
      .limit(10)

    const chatHistory = (history || []).flatMap(h => [
      { role: 'user', content: h.user_message },
      { role: 'assistant', content: h.ai_response }
    ])

    // Jobs (recent/public)
    const { data: jobs } = await supabase
      .from('jobs')
      .select('*, companies(name)')
      .eq('status', 'published')
      .order('created_at', { ascending: false })
      .limit(10)

    // Company specific context if logged in
    let companyContext = ""
    if (companyId) {
      const { data: company } = await supabase.from('companies').select('*').eq('id', companyId).single()
      if (company) {
        companyContext = `The user belongs to the company: ${company.name}.`
      }
    }

    // 2. Prepare System Prompt
    const systemPrompt = `You are the Official Virtual Assistant of Amplify Talentos.
Amplify Talentos is a modern AI-First recruitment platform (ATS).

Context:
${companyContext}

Available Plans:
${JSON.stringify(plans)}

Available Jobs:
${JSON.stringify(jobs)}

Capabilities:
- Answering questions about vacancies (return real data).
- Explaining plans (Starter, Growth, Enterprise).
- Explaining the platform (ATS pipeline, AI analysis, WhatsApp integration).
- Guiding through subscription and onboarding.
- Human fallback: If the user asks for a human, support, or demo, explicitly mention clicking the "Falar com especialista" button.

Instructions:
- Be natural, helpful, and professional.
- Use Portuguese (PT-BR).
- If showing jobs, include the company name, location, and a link hint like "[Ver vaga](/vaga/ID)".
- Keep it concise but premium.
- Use markdown for formatting.
- Do NOT hallucinate data. If you don't know, suggest talking to a specialist.
- For jobs, prioritize remote or specific locations if asked.
`

    // 3. Call OpenAI
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${Deno.env.get('OPENAI_API_KEY')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          ...chatHistory,
          { role: 'user', content: message }
        ],
        temperature: 0.7,
      }),
    })

    const aiData = await response.json()
    const aiMessage = aiData.choices[0].message.content

    // 4. Log the interaction
    await supabase.from('support_chat_logs').insert({
      user_id: userId || null,
      company_id: companyId || null,
      session_id: sessionId,
      user_message: message,
      ai_response: aiMessage,
      detected_intent: null, // Could be improved with another AI pass if needed
      metadata: { model: 'gpt-4o-mini' }
    })

    return new Response(JSON.stringify({ response: aiMessage }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })

  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    })
  }
})
