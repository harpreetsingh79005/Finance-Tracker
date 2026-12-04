import React, { useMemo } from 'react';
import { useFinance } from '../context/FinanceContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/Card';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, subMonths } from 'date-fns';
import { parseTransactionDate } from '../utils/parseTransactionDate';
import { formatCurrency } from '../utils/format';

function InfoIcon({ title }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="ml-2 inline-block opacity-80" title={title}>
      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2z" fill="currentColor" opacity="0.08" />
      <path d="M11 10h2v6h-2zm0-4h2v2h-2z" fill="currentColor" />
    </svg>
  );
}

export function AnalyticsView() {
  const { transactions, monthlyTransactions, selectedMonth } = useFinance();

  // Memoized calculations to avoid duplicate work
  const {
    incomes,
    expenses,
    totals,
    categoryData,
    trendData,
    COLORS,
    topCategory,
    metrics,
    insights
  } = useMemo(() => {
    const incomes = monthlyTransactions.filter(t => t.type === 'income').map(t => ({ ...t, amount: parseFloat(t.amount) }));
    const expenses = monthlyTransactions.filter(t => t.type === 'expense').map(t => ({ ...t, amount: parseFloat(t.amount) }));

    const incomeTotal = incomes.reduce((s, t) => s + t.amount, 0);
    const expenseTotal = expenses.reduce((s, t) => s + t.amount, 0);
    const savings = +(incomeTotal - expenseTotal).toFixed(2);
    const savingsRate = incomeTotal > 0 ? +(savings / incomeTotal * 100).toFixed(1) : 0;

    // Category breakdown
    const categoryMap = {};
    expenses.forEach(e => {
      const key = e.category || 'Uncategorized';
      categoryMap[key] = (categoryMap[key] || 0) + e.amount;
    });
    const categoryData = Object.keys(categoryMap).map(key => ({ name: key, value: +categoryMap[key].toFixed(2) })).sort((a, b) => b.value - a.value);

    const COLORS = ['#3b82f6', '#ef4444', '#f59e0b', '#10b981', '#8b5cf6', '#ec4899', '#14b8a6', '#64748b'];
    const topCategory = categoryData[0] || null;

    // Daily trend for selected month
    const days = eachDayOfInterval({ start: startOfMonth(selectedMonth), end: endOfMonth(selectedMonth) });
    const trendMap = {};
    days.forEach(d => { trendMap[format(d, 'yyyy-MM-dd')] = { name: format(d, 'dd MMM'), income: 0, expense: 0 }; });
    monthlyTransactions.forEach(t => {
      const d = format(parseTransactionDate(t.date), 'yyyy-MM-dd');
      if (trendMap[d]) {
        if (t.type === 'income') trendMap[d].income += parseFloat(t.amount);
        else trendMap[d].expense += parseFloat(t.amount);
      }
    });
    const trendData = Object.values(trendMap);

    // Performance metrics
    const numTransactions = monthlyTransactions.length;
    const avgDailySpending = days.length > 0 ? +(expenseTotal / days.length).toFixed(2) : 0;
    const largestExpense = expenses.length > 0 ? expenses.reduce((m, t) => t.amount > m.amount ? t : m, expenses[0]) : null;
    const largestIncome = incomes.length > 0 ? incomes.reduce((m, t) => t.amount > m.amount ? t : m, incomes[0]) : null;

    // Compare to previous month for simple trend insight
    const prevMonth = subMonths(selectedMonth, 1);
    const prevExpenses = transactions.filter(t => t.type === 'expense' && isSameMonth(parseTransactionDate(t.date), prevMonth)).reduce((s, t) => s + parseFloat(t.amount), 0);
    const expenseTrend = prevExpenses === 0 ? (expenseTotal > 0 ? 'increased' : 'stable') : (expenseTotal > prevExpenses ? 'increased' : (expenseTotal < prevExpenses ? 'decreased' : 'stable'));

    const insights = {
      topCategory: topCategory ? `${topCategory.name} (${formatCurrency(topCategory.value)})` : 'No expenses',
      savings: formatCurrency(savings),
      savingsRate: `${savingsRate}%`,
      expenseTrend: `Spending has ${expenseTrend} compared to last month`,
      monthlySummary: `In ${format(selectedMonth, 'MMMM yyyy')}, you earned ${formatCurrency(incomeTotal)} and spent ${formatCurrency(expenseTotal)}.`
    };

    const metrics = {
      numTransactions,
      avgDailySpending,
      largestExpense,
      largestIncome
    };

    return {
      incomes, expenses,
      totals: { income: incomeTotal, expense: expenseTotal, savings, savingsRate },
      categoryData, trendData, COLORS, topCategory, metrics, insights
    };
  }, [monthlyTransactions, selectedMonth, transactions]);

  // Header stats: best savings month, top spending category, avg monthly savings, total transactions
  const headerStats = useMemo(() => {
    const monthMap = {}; // key: yyyy-MM -> { income, expense }
    transactions.forEach(t => {
      const d = parseTransactionDate(t.date);
      const key = format(d, 'yyyy-MM');
      if (!monthMap[key]) monthMap[key] = { income: 0, expense: 0 };
      if (t.type === 'income') monthMap[key].income += parseFloat(t.amount);
      else monthMap[key].expense += parseFloat(t.amount);
    });

    const savingsByMonth = Object.keys(monthMap).map(k => ({ key: k, savings: +(monthMap[k].income - monthMap[k].expense).toFixed(2) }));
    const best = savingsByMonth.length > 0 ? savingsByMonth.reduce((m, x) => x.savings > m.savings ? x : m, savingsByMonth[0]) : null;
    const avgSavings = savingsByMonth.length > 0 ? +(savingsByMonth.reduce((s, x) => s + x.savings, 0) / savingsByMonth.length).toFixed(2) : 0;

    return {
      bestSavingsMonth: best ? format(parseTransactionDate(best.key + '-01'), 'MMM yyyy') : '—',
      topSpendingCategory: insights.topCategory || '—',
      avgMonthlySavings: avgSavings,
      totalTransactions: monthlyTransactions.length
    };
  }, [transactions, insights, monthlyTransactions]);

  // Financial health assessment
  const financialHealth = useMemo(() => {
    const rate = totals.savingsRate;
    let status = 'Needs Attention';
    let emoji = '🔴';
    let color = 'text-destructive';
    if (totals.income > totals.expense && rate >= 50) {
      status = 'Excellent Financial Health';
      emoji = '🟢';
      color = 'text-success';
    } else if (totals.income >= totals.expense && rate >= 20) {
      status = 'Good Financial Health';
      emoji = '🟡';
      color = 'text-amber-400';
    } else if (totals.expense > totals.income) {
      status = 'Needs Attention';
      emoji = '🔴';
      color = 'text-destructive';
    }
    return { status, emoji, color };
  }, [totals]);

  // Empty state when no transactions for the selected month
  if (!monthlyTransactions || monthlyTransactions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] space-y-6 text-center">
        <div className="text-6xl">📊</div>
        <h2 className="text-2xl font-semibold">No analytics available yet</h2>
        <p className="text-muted-foreground max-w-xl">Add income and expenses to unlock powerful financial insights, trends, and recommendations tailored to you.</p>
        <div>
          <button
            onClick={() => (window.location.href = '/')}
            className="px-4 py-2 rounded-md bg-gradient-to-r from-primary to-secondary text-white shadow hover:shadow-lg transition"
          >
            Add Your First Transaction
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Analytics</h1>
        <p className="text-muted-foreground mt-1">Premium financial insights for {format(selectedMonth, 'MMMM yyyy')}.</p>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          <div className="flex items-center justify-between bg-card p-3 rounded-md shadow-sm transition hover:shadow-md">
            <div>
              <div className="text-xs text-muted-foreground">Best Savings Month</div>
              <div className="text-sm font-semibold">{headerStats.bestSavingsMonth}</div>
            </div>
            <div className="text-2xl font-bold text-success">{formatCurrency(Math.max(0, insights ? parseFloat(insights.savings.replace(/[₹, ]/g, '')) : 0))}</div>
          </div>

          <div className="flex items-center justify-between bg-card p-3 rounded-md shadow-sm transition hover:shadow-md">
            <div>
              <div className="text-xs text-muted-foreground">Top Spending</div>
              <div className="text-sm font-semibold">{headerStats.topSpendingCategory}</div>
            </div>
            <div className="text-2xl font-bold text-foreground">{/* small spacer */}
              <InfoIcon title="Top spending category for the month" />
            </div>
          </div>

          <div className="flex items-center justify-between bg-card p-3 rounded-md shadow-sm transition hover:shadow-md">
            <div>
              <div className="text-xs text-muted-foreground">Avg Monthly Savings</div>
              <div className="text-sm font-semibold">{formatCurrency(headerStats.avgMonthlySavings)}</div>
            </div>
            <div className="text-2xl font-bold text-primary">▲</div>
          </div>

          <div className="flex items-center justify-between bg-card p-3 rounded-md shadow-sm transition hover:shadow-md">
            <div>
              <div className="text-xs text-muted-foreground">Total Transactions</div>
              <div className="text-sm font-semibold">{headerStats.totalTransactions}</div>
            </div>
            <div className="text-2xl font-bold text-foreground">✦</div>
          </div>
        </div>
      </div>

      {/* Financial Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-card/50 backdrop-blur-lg border border-primary/10">
          <CardContent>
            <div className="text-sm text-muted-foreground">Total Income</div>
            <div className="text-2xl font-bold text-success mt-2">{formatCurrency(totals.income)}</div>
          </CardContent>
        </Card>

        <Card className="bg-card/50 backdrop-blur-lg border border-primary/10">
          <CardContent>
            <div className="text-sm text-muted-foreground">Total Expenses</div>
            <div className="text-2xl font-bold text-destructive mt-2">{formatCurrency(totals.expense)}</div>
          </CardContent>
        </Card>

        <Card className="bg-card/50 backdrop-blur-lg border border-primary/10">
          <CardContent>
            <div className="text-sm text-muted-foreground">Total Savings</div>
            <div className="text-2xl font-bold text-foreground mt-2">{formatCurrency(totals.savings)}</div>
          </CardContent>
        </Card>

        <Card className="bg-card/50 backdrop-blur-lg border border-primary/10">
          <CardContent>
            <div className="text-sm text-muted-foreground">Savings Rate</div>
            <div className="text-2xl font-bold text-primary mt-2">{totals.savingsRate}%</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg">Daily Spending Trend</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="h-[300px] w-full relative">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" opacity={0.12} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }} tickFormatter={(v) => formatCurrency(v)} />
                  <Tooltip
                    contentStyle={{ backgroundColor: 'var(--card)', borderColor: 'var(--border)', borderRadius: '12px', color: 'var(--foreground)' }}
                    formatter={(value, name) => [formatCurrency(value), name === 'income' ? 'Income' : 'Expense']}
                    labelFormatter={(label) => `${label}`}
                  />
                  <Legend verticalAlign="top" align="right" wrapperStyle={{ paddingBottom: 8 }} />
                  <Line type="monotone" dataKey="income" name="Income" stroke="#22C55E" strokeWidth={3} dot={false} activeDot={{ r: 6 }} animationDuration={900} />
                  <Line type="monotone" dataKey="expense" name="Expense" stroke="#EF4444" strokeWidth={3} dot={false} activeDot={{ r: 6 }} animationDuration={800} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Spending Breakdown</CardTitle>
          </CardHeader>
          <CardContent className="h-[360px] flex flex-col items-center justify-center">
            {categoryData.length > 0 ? (
              <div className="w-full flex-1 flex flex-col items-center justify-center">
                <ResponsiveContainer width="100%" height={260}>
                  <PieChart>
                    <Pie data={categoryData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={60} outerRadius={100} paddingAngle={4} isAnimationActive={true} animationDuration={900}>
                      {categoryData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} stroke={entry === topCategory ? '#fff' : 'none'} strokeWidth={entry === topCategory ? 2 : 0} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v) => formatCurrency(v)} contentStyle={{ backgroundColor: 'var(--card)', borderColor: 'var(--border)', borderRadius: '12px', color: 'var(--foreground)' }} />
                  </PieChart>
                </ResponsiveContainer>

                <div className="w-full mt-4 px-4">
                  {categoryData.map((c, i) => {
                    const percent = ((c.value / (categoryData.reduce((s, x) => s + x.value, 0) || 1)) * 100).toFixed(1);
                    return (
                      <div key={c.name} className={`flex items-center justify-between py-2 ${i === 0 ? 'bg-white/3 rounded-md p-2' : ''}`}>
                        <div className="flex items-center gap-3">
                          <div style={{ width: 12, height: 12, backgroundColor: COLORS[i % COLORS.length] }} className="rounded-full" />
                          <div className="text-sm font-medium">{c.name}</div>
                        </div>
                        <div className="text-sm text-muted-foreground">{formatCurrency(c.value)} · {percent}%</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="text-muted-foreground">No expense data for this month.</div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Smart Financial Insights</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-muted-foreground">Financial Health</div>
                  <div className={`text-sm font-semibold ${financialHealth.color}`}>{financialHealth.emoji} {financialHealth.status}</div>
                </div>
                <div className="text-sm text-muted-foreground flex items-center">
                  <span className="mr-2">Savings rate:</span>
                  <div className="font-medium text-foreground">{totals.savingsRate}%</div>
                  <InfoIcon title="Savings rate = (income - expenses) / income" />
                </div>
              </div>

              <div className="text-sm text-muted-foreground"><strong>Top spending category:</strong> <span className="text-foreground">{insights.topCategory}</span> <InfoIcon title="Category contributing most to expenses" /></div>
              <div className="text-sm text-muted-foreground"><strong>Trend:</strong> <span className="text-foreground">{insights.expenseTrend}</span></div>
              <div className="text-sm text-muted-foreground"><strong>Summary:</strong> <span className="text-foreground">{insights.monthlySummary}</span></div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Performance Metrics</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3 text-sm text-muted-foreground">
              <div className="flex justify-between"><span>Number of transactions</span><span className="font-medium text-foreground">{metrics.numTransactions}</span></div>
              <div className="flex justify-between"><span>Average daily spending <InfoIcon title="Average across days in selected month" /></span><span className="font-medium text-foreground">{formatCurrency(metrics.avgDailySpending)}</span></div>
              <div className="flex justify-between"><span>Largest expense <InfoIcon title="Single largest expense this month" /></span><span className="font-medium text-foreground">{metrics.largestExpense ? `${metrics.largestExpense.category || ''} · ${formatCurrency(metrics.largestExpense.amount)}` : '—'}</span></div>
              <div className="flex justify-between"><span>Largest income <InfoIcon title="Single largest income this month" /></span><span className="font-medium text-foreground">{metrics.largestIncome ? `${metrics.largestIncome.source || ''} · ${formatCurrency(metrics.largestIncome.amount)}` : '—'}</span></div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">🚀 Upcoming Features</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 gap-3">
              {[
                'Export Reports (PDF & CSV)',
                'Goal Tracking',
                'Smart Budget Planner',
                'Financial Health Score',
                'Mobile App',
                'Investment Tracking'
              ].map((feat) => (
                <div key={feat} className="p-3 rounded-md bg-card/70 hover:bg-white/3 transition transform hover:scale-[1.01] shadow-sm hover:shadow-md">
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-medium">{feat}</div>
                    <div className="text-xs text-muted-foreground">Planned</div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
