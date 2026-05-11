-- Create support_chat_logs table
CREATE TABLE public.support_chat_logs (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id),
    company_id UUID REFERENCES public.companies(id),
    session_id TEXT NOT NULL,
    user_message TEXT NOT NULL,
    ai_response TEXT NOT NULL,
    detected_intent TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.support_chat_logs ENABLE ROW LEVEL SECURITY;

-- Policies for support_chat_logs
CREATE POLICY "Users can view their own chat logs" 
ON public.support_chat_logs 
FOR SELECT 
USING (auth.uid() = user_id);

CREATE POLICY "System can insert chat logs" 
ON public.support_chat_logs 
FOR INSERT 
WITH CHECK (true);

-- Add index for session search
CREATE INDEX idx_support_chat_logs_session ON public.support_chat_logs(session_id);
CREATE INDEX idx_support_chat_logs_user ON public.support_chat_logs(user_id);
