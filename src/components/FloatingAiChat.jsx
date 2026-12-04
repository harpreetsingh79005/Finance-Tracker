import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageSquare, Send, X, Bot, Sparkles, AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { api } from '../services/api';

export function FloatingAiChat() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      content: "Hi! I'm your AI Finance Assistant. You can tell me to log transactions, manage debts, set budgets, and more. Try typing: 'Spent $45 on groceries today' or 'Lent $100 to Alex'.",
    },
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isMockWarning, setIsMockWarning] = useState(false);

  const {
    addTransaction,
    addDebt,
    addAsset,
    setMonthlyBudget,
    walletAssets,
    debts,
    monthlyBudget,
  } = useFinance();

  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [messages, isOpen]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage = input.trim();
    setInput('');
    setIsLoading(true);

    const newMsgId = crypto.randomUUID();
    setMessages((prev) => [...prev, { id: newMsgId, role: 'user', content: userMessage }]);

    // Prepare context to send to backend AI
    const financeContext = {
      assets: walletAssets.map((a) => ({ id: a.id, name: a.name, type: a.type, balance: a.balance })),
      debts: debts.map((d) => ({ id: d.id, person_name: d.person_name, type: d.type, amount: d.amount, status: d.status })),
      monthlyBudget,
    };

    try {
      const response = await api.aiChat(userMessage, financeContext);

      if (response.isMock) {
        setIsMockWarning(true);
      } else {
        setIsMockWarning(false);
      }

      const assistantMsgId = crypto.randomUUID();
      const actionsExecuted = [];

      // Execute structured actions
      if (response.actions && response.actions.length > 0) {
        for (const action of response.actions) {
          try {
            if (action.type === 'add_transaction') {
              const res = await addTransaction(action.data);
              actionsExecuted.push(`Added transaction: ${action.data.type} of $${action.data.amount} (${action.data.description || action.data.category})`);
            } else if (action.type === 'add_debt') {
              const res = await addDebt(action.data);
              actionsExecuted.push(`Recorded loan/debt: ${action.data.type === 'receivable' ? 'Lent' : 'Borrowed'} $${action.data.amount} to/from ${action.data.person_name}`);
            } else if (action.type === 'add_asset') {
              const res = await addAsset(action.data);
              actionsExecuted.push(`Created wallet: ${action.data.name} with balance $${action.data.amount}`);
            } else if (action.type === 'set_budget') {
              await setMonthlyBudget(action.data.amount);
              actionsExecuted.push(`Updated monthly budget to $${action.data.amount}`);
            }
          } catch (actionErr) {
            console.error('Failed to execute AI action:', actionErr);
            actionsExecuted.push(`⚠️ Failed to execute action: ${actionErr.message}`);
          }
        }
      }

      setMessages((prev) => [
        ...prev,
        {
          id: assistantMsgId,
          role: 'assistant',
          content: response.response,
          actions: actionsExecuted,
        },
      ]);
    } catch (error) {
      console.error('AI Assistant Error:', error);
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: `Sorry, I encountered an error: ${error.message || 'Cannot process request.'}. Make sure the backend is running.`,
          error: true,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end">
      {/* Chat Window */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 50, scale: 0.95 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="w-[380px] h-[520px] rounded-2xl border border-border bg-card/75 backdrop-blur-2xl shadow-[0_20px_50px_rgba(0,0,0,0.3)] flex flex-col overflow-hidden mb-4"
          >
            {/* Header */}
            <div className="p-4 border-b border-border/50 bg-primary/10 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-purple-500 flex items-center justify-center shadow-lg shadow-primary/20">
                  <Bot className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-foreground flex items-center gap-1.5">
                    Finance AI
                    <span className="flex h-2 w-2 relative">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-success"></span>
                    </span>
                  </h3>
                  <p className="text-[10px] text-muted-foreground">Ask anything in natural language</p>
                </div>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="w-7 h-7 rounded-lg hover:bg-muted/50 flex items-center justify-center transition-colors text-muted-foreground hover:text-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Warning for fallback parser */}
            {isMockWarning && (
              <div className="px-4 py-2 bg-amber-500/10 border-b border-amber-500/20 text-[11px] text-amber-500 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  Running in offline/mock mode. Set <code className="bg-amber-500/20 px-1 py-0.5 rounded font-mono">GEMINI_API_KEY</code> in the backend <code className="bg-amber-500/20 px-1 py-0.5 rounded font-mono">.env</code> to unlock full Gemini natural language capabilities.
                </div>
              </div>
            )}

            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0 scrollbar-thin">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex gap-2.5 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {msg.role !== 'user' && (
                    <div className="w-7 h-7 rounded-lg bg-secondary/80 border border-border flex items-center justify-center shrink-0">
                      <Sparkles className="w-4 h-4 text-primary" />
                    </div>
                  )}
                  <div className="space-y-1.5 max-w-[80%]">
                    <div
                      className={`px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-primary text-primary-foreground rounded-tr-none'
                          : 'bg-muted/50 border border-border/50 text-foreground rounded-tl-none'
                      }`}
                    >
                      {msg.content}
                    </div>

                    {/* Action Logs */}
                    {msg.actions && msg.actions.length > 0 && (
                      <div className="space-y-1 pl-1">
                        {msg.actions.map((act, index) => (
                          <div key={index} className="flex items-center gap-1.5 text-xs text-success bg-success/5 border border-success/10 px-2 py-1 rounded-lg">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{act}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {isLoading && (
                <div className="flex gap-2.5 justify-start">
                  <div className="w-7 h-7 rounded-lg bg-secondary/80 border border-border flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4 text-primary" />
                  </div>
                  <div className="bg-muted/50 border border-border/50 rounded-2xl rounded-tl-none px-4 py-3 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce delay-75"></span>
                    <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:0.2s]"></span>
                    <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:0.4s]"></span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input Form */}
            <form onSubmit={handleSend} className="p-3 border-t border-border/50 bg-card flex gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask me to do something..."
                disabled={isLoading}
                className="flex-1 bg-secondary/50 border border-border rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary disabled:opacity-50 text-foreground"
              />
              <button
                type="submit"
                disabled={!input.trim() || isLoading}
                className="w-10 h-10 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shadow-lg hover:opacity-95 active:scale-95 disabled:opacity-50 disabled:scale-100 transition-all cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Toggle Button */}
      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => setIsOpen(!isOpen)}
        className="w-14 h-14 rounded-full bg-gradient-to-br from-primary to-purple-600 flex items-center justify-center shadow-[0_8px_30px_rgb(139,92,246,0.3)] border border-primary/20 text-white relative group cursor-pointer"
      >
        <AnimatePresence mode="wait">
          {isOpen ? (
            <motion.div
              key="close"
              initial={{ rotate: -45, opacity: 0 }}
              animate={{ rotate: 0, opacity: 1 }}
              exit={{ rotate: 45, opacity: 0 }}
              transition={{ duration: 0.15 }}
            >
              <X className="w-6 h-6" />
            </motion.div>
          ) : (
            <motion.div
              key="open"
              initial={{ rotate: 45, opacity: 0 }}
              animate={{ rotate: 0, opacity: 1 }}
              exit={{ rotate: -45, opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="flex items-center justify-center"
            >
              <Sparkles className="w-6 h-6 animate-pulse" />
            </motion.div>
          )}
        </AnimatePresence>
        {!isOpen && (
          <span className="absolute -top-1 -right-1 w-4.5 h-4.5 bg-success border-2 border-background rounded-full flex items-center justify-center shadow">
            <span className="w-1.5 h-1.5 bg-white rounded-full animate-ping"></span>
          </span>
        )}
      </motion.button>
    </div>
  );
}
