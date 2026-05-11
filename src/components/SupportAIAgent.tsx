import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageCircle, X, Send, Bot, User, Loader2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { toast } from 'sonner';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

const SupportAIAgent = () => {
  const { user } = useAuth();
  const [profile, setProfile] = useState<any>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState('');
  const initialMessages = (): Message[] => [
    {
      id: 'initial',
      role: 'assistant',
      content: 'Olá 👋\nSou o assistente virtual do Amplify Talentos.\nPosso ajudar você com vagas, planos, recrutamento, assinaturas e dúvidas da plataforma.',
      timestamp: new Date(),
    },
  ];
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState(() => Math.random().toString(36).substring(7));

  const resetConversation = () => {
    setMessages(initialMessages());
    setMessage('');
    setSessionId(Math.random().toString(36).substring(7));
  };
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (user) {
      supabase
        .from('profiles')
        .select('company_id')
        .eq('id', user.id)
        .maybeSingle()
        .then(({ data }) => setProfile(data));
    }
  }, [user]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!message.trim() || isLoading) return;

    const currentMsg = message;
    const userMsg: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: currentMsg,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setMessage('');
    setIsLoading(true);

    try {
      const { data, error } = await supabase.functions.invoke('support-ai-agent', {
        body: {
          message: currentMsg,
          sessionId,
          userId: user?.id,
          companyId: profile?.company_id,
        },
      });

      if (error) throw error;

      const aiMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: data.response,
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      console.error('Error calling AI agent:', err);
      toast.error('Erro ao conectar com o assistente. Tente novamente.');
    } finally {
      setIsLoading(false);
    }
  };

  const quickActions = [
    { label: 'Ver vagas', query: 'Quais vagas estão disponíveis?' },
    { label: 'Conhecer planos', query: 'Quais são os planos?' },
    { label: 'Suporte', query: 'Preciso de ajuda com minha conta' },
  ];

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="mb-4 w-[90vw] sm:w-[400px] h-[600px] max-h-[80vh] flex flex-col shadow-2xl rounded-3xl overflow-hidden border bg-card"
          >
            {/* Header */}
            <div className="bg-primary p-4 text-primary-foreground flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="bg-white/20 p-2 rounded-xl backdrop-blur-sm">
                  <Bot className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="font-bold text-sm">Amplify Assistant</h3>
                  <div className="flex items-center gap-1.5">
                    <div className="h-2 w-2 rounded-full bg-green-400 animate-pulse" />
                    <span className="text-[10px] opacity-80 uppercase tracking-wider font-bold">Online agora</span>
                  </div>
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => { setIsOpen(false); resetConversation(); }}
                className="text-primary-foreground hover:bg-white/10 rounded-full"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>

            {/* Chat Body */}
            <ScrollArea className="flex-1 p-4 bg-slate-50/50 dark:bg-slate-900/50">
              <div className="space-y-4 pr-4" ref={scrollRef}>
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] flex gap-2 ${
                        msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'
                      }`}
                    >
                      <Avatar className="h-8 w-8 border">
                        <AvatarFallback className={msg.role === 'assistant' ? 'bg-primary/10' : 'bg-slate-100'}>
                          {msg.role === 'assistant' ? <Bot className="h-4 w-4 text-primary" /> : <User className="h-4 w-4" />}
                        </AvatarFallback>
                      </Avatar>
                      <div
                        className={`rounded-2xl px-4 py-2 text-sm shadow-sm whitespace-pre-wrap ${
                          msg.role === 'user'
                            ? 'bg-primary text-primary-foreground rounded-tr-none'
                            : 'bg-white dark:bg-slate-800 border rounded-tl-none'
                        }`}
                      >
                        {msg.content}
                        {msg.content.includes('Falar com especialista') && (
                          <div className="mt-3">
                            <Button 
                              size="sm" 
                              className="w-full bg-primary hover:bg-primary/90 text-white gap-2 font-bold"
                              onClick={() => handleSendMessage({ preventDefault: () => {} } as any)}
                            >
                              <MessageCircle className="h-4 w-4" />
                              Solicitar Suporte
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
                {isLoading && (
                  <div className="flex justify-start">
                    <div className="flex gap-2 max-w-[85%]">
                      <Avatar className="h-8 w-8 border">
                        <AvatarFallback className="bg-primary/10">
                          <Bot className="h-4 w-4 text-primary" />
                        </AvatarFallback>
                      </Avatar>
                      <div className="bg-white dark:bg-slate-800 border rounded-2xl rounded-tl-none px-4 py-3 shadow-sm">
                        <div className="flex gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-primary/40 animate-bounce [animation-delay:-0.3s]" />
                          <span className="w-1.5 h-1.5 rounded-full bg-primary/40 animate-bounce [animation-delay:-0.15s]" />
                          <span className="w-1.5 h-1.5 rounded-full bg-primary/40 animate-bounce" />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </ScrollArea>

            {/* Quick Actions */}
            <div className="px-4 py-2 bg-slate-50/50 dark:bg-slate-900/50 border-t flex gap-2 overflow-x-auto no-scrollbar">
              {quickActions.map((action) => (
                <button
                  key={action.label}
                  type="button"
                  onClick={() => {
                    const userMsg: Message = {
                      id: Date.now().toString(),
                      role: 'user',
                      content: action.query,
                      timestamp: new Date(),
                    };
                    setMessages((prev) => [...prev, userMsg]);
                    setIsLoading(true);
                    supabase.functions.invoke('support-ai-agent', {
                      body: {
                        message: action.query,
                        sessionId,
                        userId: user?.id,
                        companyId: profile?.company_id,
                      },
                    }).then(({ data, error }) => {
                      if (!error) {
                        setMessages((prev) => [...prev, {
                          id: (Date.now() + 1).toString(),
                          role: 'assistant',
                          content: data.response,
                          timestamp: new Date(),
                        }]);
                      }
                    }).finally(() => setIsLoading(false));
                  }}
                  className="whitespace-nowrap px-3 py-1.5 rounded-full bg-white dark:bg-slate-800 border text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:border-primary hover:text-primary transition-all shadow-sm shrink-0"
                >
                  {action.label}
                </button>
              ))}
            </div>

            {/* Footer / Input */}
            <form onSubmit={handleSendMessage} className="p-4 bg-white dark:bg-slate-950 border-t flex gap-2 items-center">
              <input
                type="text"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Como posso ajudar?"
                className="flex-1 bg-slate-100 dark:bg-slate-900 border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-primary/20 outline-none"
              />
              <Button 
                type="submit" 
                size="icon" 
                disabled={!message.trim() || isLoading}
                className="rounded-xl shadow-lg shadow-primary/20"
              >
                <Send className="h-4 w-4" />
              </Button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => { if (isOpen) resetConversation(); setIsOpen(!isOpen); }}
        className={`h-14 w-14 rounded-full flex items-center justify-center shadow-2xl transition-all duration-300 ${
          isOpen ? 'bg-slate-200 dark:bg-slate-800 text-slate-600' : 'bg-primary text-primary-foreground'
        }`}
      >
        {isOpen ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
        {!isOpen && (
          <div className="absolute -top-1 -right-1">
            <div className="relative">
              <div className="h-4 w-4 rounded-full bg-orange-500 border-2 border-white animate-pulse" />
            </div>
          </div>
        )}
      </motion.button>
    </div>
  );
};

export default SupportAIAgent;
