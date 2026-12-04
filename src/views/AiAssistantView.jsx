import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bot, Sparkles, Send, ArrowRight, HelpCircle, CheckCircle2, AlertCircle, TrendingUp, TrendingDown, DollarSign, Wallet } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { api } from '../services/api';
import { Card } from '../components/Card';

export function AiAssistantView() {
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      content: "Hello! Welcome to the AI Finance Command Center. I can handle all your record-keeping for you. What would you like to log today?",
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
    totals,
  } = useFinance();

  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const suggestions = [
    { text: "Spent $20 on coffee from cash", label: "Log Expense" },
    { text: "Received $2500 salary from Google", label: "Log Income" },
    { text: "I lent $120 to Mark due next week", label: "Log Debt/Loan" },
    { text: "Set my monthly budget to $2000", label: "Change Budget" },
  ];

  const handleSuggestionClick = (suggestionText) => {
    setInput(suggestionText);
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage = input.trim();
    setInput('');
    setIsLoading(true);

    const newMsgId = crypto.randomUUID();
    setMessages((prev) => [...prev, { id: newMsgId, role: 'user', content: userMessage }]);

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

      if (response.actions && response.actions.length > 0) {
        for (const action of response.actions) {
          try {
            if (action.type === 'add_transaction') {
              await addTransaction(action.data);
              actionsExecuted.push(`Added transaction: ${action.data.type} of $${action.data.amount} (${action.data.description || action.data.category})`);
            } else if (action.type === 'add_debt') {
              await addDebt(action.data);
              actionsExecuted.push(`Recorded loan/debt: ${action.data.type === 'receivable' ? 'Lent' : 'Borrowed'} $${action.data.amount} to/from ${action.data.person_name}`);
            } else if (action.type === 'add_asset') {
              await addAsset(action.data);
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
      console.error('AI Command Center Error:', error);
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
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-extrabold text-foreground tracking-tight flex items-center gap-2">
            <Bot className="w-8 h-8 text-primary" />
            AI Assistant Center
          </h2>
          <p className="text-muted-foreground text-sm mt-1">
            Talk directly with our system to perform transactions, adjust wallets, budget, and build logs.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        {/* Sidebar Info/Overview (Real-time tracking context) */}
        <div className="lg:col-span-1 space-y-6">
          <Card className="p-5 border border-border/50 bg-card/40 backdrop-blur-xl">
            <h3 className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
              <Wallet className="w-4 h-4 text-primary" /> Active Balances
            </h3>
            <div className="space-y-3.5">
              {walletAssets.map((asset) => (
                <div key={asset.id} className="flex justify-between items-center text-xs">
                  <span className="text-muted-foreground">{asset.name}</span>
                  <span className="font-semibold text-foreground">${asset.balance.toFixed(2)}</span>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5 border border-border/50 bg-card/40 backdrop-blur-xl">
            <h3 className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-primary" /> Monthly Summary
            </h3>
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-success/10 flex items-center justify-center">
                  <TrendingUp className="w-4 h-4 text-success" />
                </div>
                <div>
                  <p className="text-[10px] text-muted-foreground">Income</p>
                  <p className="text-sm font-semibold text-foreground">${totals.income.toFixed(2)}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-destructive/10 flex items-center justify-center">
                  <TrendingDown className="w-4 h-4 text-destructive" />
                </div>
                <div>
                  <p className="text-[10px] text-muted-foreground">Expenses</p>
                  <p className="text-sm font-semibold text-foreground">${totals.expenses.toFixed(2)}</p>
                </div>
              </div>
              <div className="pt-2.5 border-t border-border/50 flex justify-between text-xs">
                <span className="text-muted-foreground">Monthly Budget:</span>
                <span className="font-semibold text-foreground">${monthlyBudget.toFixed(2)}</span>
              </div>
            </div>
          </Card>
        </div>

        {/* Immersive Chat Panel */}
        <div className="lg:col-span-3 flex flex-col h-[600px] border border-border bg-card/50 backdrop-blur-xl rounded-2xl overflow-hidden shadow-xl">
          {/* Header */}
          <div className="px-6 py-4 border-b border-border/50 bg-primary/5 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-purple-500 flex items-center justify-center text-white">
                <Sparkles className="w-5 h-5 text-white animate-pulse" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-foreground">Finance-GPT Assistant</h3>
                <p className="text-xs text-muted-foreground">Connected to Gemini API Engine</p>
              </div>
            </div>
          </div>

          {/* Warning for fallback parser */}
          {isMockWarning && (
            <div className="px-6 py-2.5 bg-amber-500/10 border-b border-amber-500/20 text-xs text-amber-500 flex items-start gap-2 shrink-0 animate-fade-in">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                Running in Mock/Offline mode. Add <code className="bg-amber-500/20 px-1 py-0.5 rounded font-mono">GEMINI_API_KEY</code> to the backend <code className="bg-amber-500/20 px-1 py-0.5 rounded font-mono">.env</code> to unleash Gemini's full cognitive intelligence.
              </div>
            </div>
          )}

          {/* Messages List */}
          <div className="flex-1 overflow-y-auto p-6 space-y-5 scrollbar-thin">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3.5 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {msg.role !== 'user' && (
                  <div className="w-9 h-9 rounded-xl bg-secondary border border-border flex items-center justify-center shrink-0 shadow-sm">
                    <Bot className="w-5 h-5 text-primary" />
                  </div>
                )}
                <div className="space-y-2 max-w-[75%]">
                  <div
                    className={`px-4.5 py-3 rounded-2xl text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-primary text-primary-foreground rounded-tr-none shadow-md'
                        : 'bg-muted/50 border border-border/50 text-foreground rounded-tl-none shadow-sm'
                    }`}
                  >
                    {msg.content}
                  </div>

                  {/* Actions logs */}
                  {msg.actions && msg.actions.length > 0 && (
                    <div className="space-y-1.5 pl-1.5">
                      {msg.actions.map((act, idx) => (
                        <div key={idx} className="flex items-center gap-2 text-xs text-success bg-success/5 border border-success/15 px-3 py-1.5 rounded-xl animate-scale-in">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>{act}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {isLoading && (
              <div className="flex gap-3.5 justify-start">
                <div className="w-9 h-9 rounded-xl bg-secondary border border-border flex items-center justify-center shrink-0 shadow-sm">
                  <Bot className="w-5 h-5 text-primary" />
                </div>
                <div className="bg-muted/50 border border-border/50 rounded-2xl rounded-tl-none px-5 py-3.5 flex items-center gap-1.5 shadow-sm">
                  <span className="w-2 h-2 rounded-full bg-primary animate-bounce delay-75"></span>
                  <span className="w-2 h-2 rounded-full bg-primary animate-bounce [animation-delay:0.2s]"></span>
                  <span className="w-2 h-2 rounded-full bg-primary animate-bounce [animation-delay:0.4s]"></span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Suggestions container (visible when no input or just loaded) */}
          <div className="px-6 py-3 bg-secondary/20 border-t border-border/50 flex flex-wrap gap-2 shrink-0">
            {suggestions.map((sug, idx) => (
              <button
                key={idx}
                onClick={() => handleSuggestionClick(sug.text)}
                className="text-xs bg-muted border border-border/40 hover:bg-primary/5 hover:border-primary/30 px-3 py-1.5 rounded-full text-muted-foreground hover:text-foreground transition-all cursor-pointer flex items-center gap-1"
              >
                <span>{sug.text}</span>
                <ArrowRight className="w-3 h-3 text-muted-foreground/60" />
              </button>
            ))}
          </div>

          {/* Chat Form */}
          <form onSubmit={handleSend} className="p-4 border-t border-border bg-card flex gap-3 shrink-0">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Record a coffee, salary, or loan with John..."
              disabled={isLoading}
              className="flex-1 bg-secondary/50 border border-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary disabled:opacity-50 text-foreground"
            />
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              className="px-5 rounded-xl bg-primary text-primary-foreground flex items-center justify-center gap-2 shadow-lg hover:opacity-95 active:scale-95 disabled:opacity-50 disabled:scale-100 transition-all cursor-pointer font-medium text-sm"
            >
              Send
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
