import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useFinance } from '../context/FinanceContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/Card';
import { DataTable } from '../components/DataTable';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import { Wallet, TrendingUp, TrendingDown } from 'lucide-react';
import { MonthSelector } from '../components/MonthSelector';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { formatCurrency } from '../utils/format';

export function DashboardView() {
  const { 
    monthlyTransactions, 
    totals, 
    walletTotal,
    deleteTransaction,
    monthlyBudget,
    budgetUsage,
    budgetRemaining,
    budgetStatus,
    setMonthlyBudget,
    totalReceivable,
    totalPayable,
    netPosition
  } = useFinance();

  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);
  const [budgetInput, setBudgetInput] = useState(monthlyBudget ? monthlyBudget.toString() : '');

  const handleOpenBudgetModal = () => {
    setBudgetInput(monthlyBudget ? monthlyBudget.toString() : '');
    setIsBudgetModalOpen(true);
  };

  const handleSaveBudget = () => {
    const value = parseFloat(budgetInput);
    setMonthlyBudget(Number.isFinite(value) && value > 0 ? value : 0);
    setIsBudgetModalOpen(false);
  };

  // Prepare data for the quick chart
  const incomeTotal = totals.income;
  const expenseTotal = totals.expenses;
  const chartData = [
    { name: 'Income', amount: incomeTotal, fill: 'var(--success)' },
    { name: 'Expenses', amount: expenseTotal, fill: 'var(--destructive)' }
  ];

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-muted-foreground mt-1">Here's your financial overview.</p>
        </div>
        <MonthSelector />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Total Balance</CardTitle>
            <div className="p-2 bg-primary/10 rounded-lg shadow-[0_0_15px_rgba(139,92,246,0.15)]">
              <Wallet className="h-5 w-5 text-primary" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold tracking-tight">{formatCurrency(walletTotal)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Total Income</CardTitle>
            <div className="p-2 bg-success/10 rounded-lg shadow-[0_0_15px_rgba(16,185,129,0.15)]">
              <TrendingUp className="h-5 w-5 text-success" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold tracking-tight text-success drop-shadow-[0_0_10px_rgba(16,185,129,0.3)]">+{formatCurrency(totals.income)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Total Expenses</CardTitle>
            <div className="p-2 bg-destructive/10 rounded-lg shadow-[0_0_15px_rgba(244,63,94,0.15)]">
              <TrendingDown className="h-5 w-5 text-destructive" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold tracking-tight text-destructive drop-shadow-[0_0_10px_rgba(244,63,94,0.3)]">-{formatCurrency(totals.expenses)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Monthly Budget</CardTitle>
            <Button variant="outline" size="sm" onClick={handleOpenBudgetModal}>
              {monthlyBudget > 0 ? 'Edit' : 'Set'}
            </Button>
          </CardHeader>
          <CardContent>
            {monthlyBudget > 0 ? (
              <>
                <div className="text-3xl font-bold tracking-tight">{formatCurrency(monthlyBudget)}</div>
                <div className="mt-4 text-sm text-muted-foreground">Spent {budgetUsage.toFixed(1)}%</div>
                <div className="mt-2 h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full"
                    style={{
                      width: `${budgetUsage > 0 && budgetUsage < 1 ? 1 : budgetUsage}%`,
                      backgroundColor: budgetStatus === 'overspent' ? 'var(--destructive)' : 'var(--success)',
                      minWidth: budgetUsage > 0 ? '1%' : '0%',
                      transition: 'width 0.5s ease'
                    }}
                  />
                </div>
                <div className={`mt-3 text-sm font-medium ${budgetStatus === 'overspent' ? 'text-destructive' : 'text-success'}`}>
                  {budgetStatus === 'overspent'
                    ? `Over budget by ${formatCurrency(Math.abs(budgetRemaining))}`
                    : `Remaining ${formatCurrency(Math.max(budgetRemaining, 0))}`}
                </div>
              </>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">No monthly budget set yet. Set a spending target for better tracking.</p>
                <Button onClick={handleOpenBudgetModal}>Create budget</Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Debts & Loans Summary Card */}
      <Card className="bg-card/30 backdrop-blur-md border-primary/10 relative overflow-hidden group">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4">
          <div>
            <CardTitle className="text-lg font-bold text-white">Debts & Loans Summary</CardTitle>
            <p className="text-xs text-muted-foreground mt-0.5">Summary of outstanding lended and borrowed funds.</p>
          </div>
          <Link to="/debts-loans">
            <Button variant="outline" size="sm" className="text-xs font-bold">
              Manage Debts & Loans
            </Button>
          </Link>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 divide-y sm:divide-y-0 sm:divide-x divide-border/30">
            <div className="pt-4 sm:pt-0 sm:pr-6">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-widest block mb-1">Outstanding Receivable</span>
              <span className="text-xl font-bold text-success drop-shadow-[0_0_8px_rgba(16,185,129,0.2)]">
                {formatCurrency(totalReceivable)}
              </span>
            </div>
            <div className="pt-4 sm:pt-0 sm:px-6">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-widest block mb-1">Outstanding Payable</span>
              <span className="text-xl font-bold text-destructive drop-shadow-[0_0_8px_rgba(244,63,94,0.2)]">
                {formatCurrency(totalPayable)}
              </span>
            </div>
            <div className="pt-4 sm:pt-0 sm:pl-6">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-widest block mb-1">Net Flow Position</span>
              <span className={`text-xl font-bold ${
                netPosition >= 0
                  ? 'text-primary drop-shadow-[0_0_8px_rgba(139,92,246,0.2)]'
                  : 'text-amber-500 drop-shadow-[0_0_8px_rgba(245,158,11,0.2)]'
              }`}>
                {netPosition >= 0 ? '+' : ''}{formatCurrency(netPosition)}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg">Recent Transactions</CardTitle>
          </CardHeader>
          <CardContent>
            <DataTable 
              data={monthlyTransactions.slice(0, 5)} 
              type="mixed" 
              onDelete={deleteTransaction} 
            />
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Overview</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="h-[250px] w-full relative">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 20, right: 0, left: 0, bottom: 0 }}>
                  <defs>
                    <filter id="neonGlow" x="-20%" y="-20%" width="140%" height="140%">
                      <feGaussianBlur stdDeviation="4" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" opacity={0.3} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted-foreground)' }} />
                  <Tooltip
                    cursor={{fill: 'var(--muted)', opacity: 0.2}}
                    contentStyle={{ backgroundColor: 'var(--card)', borderColor: 'var(--border)', borderRadius: '12px', backdropFilter: 'blur(8px)', color: 'var(--foreground)' }}
                    formatter={(value) => formatCurrency(value)}
                  />
                  <Bar dataKey="amount" radius={[6, 6, 0, 0]} filter="url(#neonGlow)" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      <Modal
        isOpen={isBudgetModalOpen}
        onClose={() => setIsBudgetModalOpen(false)}
        title="Set Monthly Budget"
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="block text-sm font-medium text-muted-foreground">Monthly spending goal</label>
            <div className="relative">
              <span className="absolute left-3 top-3 text-muted-foreground">₹</span>
              <input
                type="number"
                min="0"
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
                className="w-full rounded-md border border-border bg-background px-10 py-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                placeholder="Enter amount"
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2 border-t border-border/50">
            <Button variant="outline" onClick={() => setIsBudgetModalOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveBudget}>Save Budget</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
