import React, { useState, useMemo } from 'react';
import { useFinance } from '../context/FinanceContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/Card';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import { parseTransactionDate } from '../utils/parseTransactionDate';
import { formatCurrency } from '../utils/format';
import { format, isBefore, isAfter, addDays, startOfDay, subMonths, isSameMonth } from 'date-fns';
import {
  Plus, Edit2, Trash2, Check, X, Search, Filter,
  Calendar, AlertCircle, Sparkles, TrendingUp, TrendingDown,
  ArrowUpRight, ArrowDownLeft, Scale, Clock, CheckCircle, History
} from 'lucide-react';
import { BarChart, Bar, LineChart, Line, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

export function DebtsLoansView() {
  const {
    debts,
    walletAssets,
    addDebt,
    updateDebt,
    deleteDebt,
    repayDebt,
    undoRepayDebt,
    totalReceivable,
    totalPayable,
    netPosition,
    selectedMonth
  } = useFinance();

  const [activeTab, setActiveTab] = useState('receivable'); // 'receivable' or 'payable'

  // Modals state
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [isRepayModalOpen, setIsRepayModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState(null);
  const [repayDebtItem, setRepayDebtItem] = useState(null);
  const [deletingDebtId, setDeletingDebtId] = useState(null);
  const [selectedAssetId, setSelectedAssetId] = useState('');
  const [adjustBalance, setAdjustBalance] = useState(true);

  // Form State
  const [personName, setPersonName] = useState('');
  const [amount, setAmount] = useState('');
  const [dateGiven, setDateGiven] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [debtType, setDebtType] = useState('receivable');
  const [formStatus, setFormStatus] = useState('pending');
  const [formWalletId, setFormWalletId] = useState('');

  // Search & Filters State
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all', 'pending', 'repaid'
  const [dueDateFilter, setDueDateFilter] = useState('all'); // 'all', 'overdue', 'due_soon', 'no_due'

  const today = startOfDay(new Date());

  // Filtered debts lists
  const filteredDebts = useMemo(() => {
    return debts.filter((d) => {
      // Exclude soft-deleted debts from active list
      if (d.is_deleted === 1 || d.is_deleted) return false;

      // Tab filter
      if (d.type !== activeTab) return false;

      // Search filter
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        if (!d.person_name.toLowerCase().includes(query)) return false;
      }

      // Status filter
      if (statusFilter !== 'all') {
        if (d.status !== statusFilter) return false;
      }

      // Due date filter
      if (dueDateFilter !== 'all' && d.status === 'pending') {
        if (!d.due_date) {
          return dueDateFilter === 'no_due';
        }
        const dDate = startOfDay(parseTransactionDate(d.due_date));
        const overdue = isBefore(dDate, today);
        const dueSoon = isAfter(dDate, today) || dDate.getTime() === today.getTime() ? isBefore(dDate, addDays(today, 7)) : false;

        if (dueDateFilter === 'overdue' && !overdue) return false;
        if (dueDateFilter === 'due_soon' && !dueSoon) return false;
      } else if (dueDateFilter === 'no_due' && d.status === 'pending' && d.due_date) {
        return false;
      }

      return true;
    });
  }, [debts, activeTab, searchQuery, statusFilter, dueDateFilter, today]);

  // Analytics Metrics
  const metrics = useMemo(() => {
    let settledThisMonth = 0;
    let overdueDebts = 0;
    let overdueLoans = 0;

    debts.forEach((d) => {
      const amt = parseFloat(d.amount) || 0;

      // Settled This Month (repaid in selected month)
      if (d.status === 'repaid' && d.repaid_at) {
        const repaidDate = parseTransactionDate(d.repaid_at);
        if (isSameMonth(repaidDate, selectedMonth)) {
          settledThisMonth += amt;
        }
      }

      // Overdue status check (status pending and due date in the past)
      if (d.status === 'pending' && d.due_date) {
        const dDate = startOfDay(parseTransactionDate(d.due_date));
        if (isBefore(dDate, today)) {
          if (d.type === 'receivable') {
            overdueDebts += amt;
          } else {
            overdueLoans += amt;
          }
        }
      }
    });

    return {
      settledThisMonth,
      overdueDebts,
      overdueLoans,
      outstandingAmount: totalReceivable + totalPayable
    };
  }, [debts, selectedMonth, today, totalReceivable, totalPayable]);

  // Lend & Borrow Monthly Trends Data
  const trendChartData = useMemo(() => {
    // Generate last 6 months
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const monthDate = subMonths(new Date(), i);
      months.push({
        key: format(monthDate, 'yyyy-MM'),
        name: format(monthDate, 'MMM yy'),
        receivable: 0,
        payable: 0,
      });
    }

    debts.forEach((d) => {
      const dDate = parseTransactionDate(d.date_given);
      const mKey = format(dDate, 'yyyy-MM');
      const chartMonth = months.find((m) => m.key === mKey);
      if (chartMonth) {
        const amt = parseFloat(d.amount) || 0;
        if (d.type === 'receivable') {
          chartMonth.receivable += amt;
        } else {
          chartMonth.payable += amt;
        }
      }
    });

    return months;
  }, [debts]);

  // Settlement History Chart Data
  const settlementChartData = useMemo(() => {
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const monthDate = subMonths(new Date(), i);
      months.push({
        key: format(monthDate, 'yyyy-MM'),
        name: format(monthDate, 'MMM yy'),
        settledReceivables: 0,
        settledPayables: 0,
        totalSettled: 0,
      });
    }

    debts.forEach((d) => {
      if (d.status === 'repaid' && d.repaid_at) {
        const rDate = parseTransactionDate(d.repaid_at);
        const mKey = format(rDate, 'yyyy-MM');
        const chartMonth = months.find((m) => m.key === mKey);
        if (chartMonth) {
          const amt = parseFloat(d.amount) || 0;
          if (d.type === 'receivable') {
            chartMonth.settledReceivables += amt;
          } else {
            chartMonth.settledPayables += amt;
          }
          chartMonth.totalSettled += amt;
        }
      }
    });

    return months;
  }, [debts]);

  // Asset mapping for displaying repayment asset name
  const assetMap = useMemo(() => {
    const map = {};
    walletAssets.forEach((a) => {
      map[a.id] = a.name;
    });
    return map;
  }, [walletAssets]);

  // Modal Actions
  const handleOpenFormModal = (debt = null) => {
    if (debt) {
      setEditingDebt(debt);
      setPersonName(debt.person_name);
      setAmount(debt.amount.toString());
      setDateGiven(format(parseTransactionDate(debt.date_given), 'yyyy-MM-dd'));
      setDueDate(debt.due_date ? format(parseTransactionDate(debt.due_date), 'yyyy-MM-dd') : '');
      setNotes(debt.notes || '');
      setDebtType(debt.type);
      setFormStatus(debt.status);
      setFormWalletId(debt.walletId || '');
    } else {
      setEditingDebt(null);
      setPersonName('');
      setAmount('');
      setDateGiven(format(new Date(), 'yyyy-MM-dd'));
      setDueDate('');
      setNotes('');
      setDebtType(activeTab);
      setFormStatus('pending');
      setFormWalletId(walletAssets.length > 0 ? walletAssets[0].id : '');
    }
    setIsFormModalOpen(true);
  };

  const handleCloseFormModal = () => {
    setIsFormModalOpen(false);
    setEditingDebt(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (formStatus === 'repaid' && !formWalletId) {
      alert("Please select a settlement asset/wallet.");
      return;
    }

    const data = {
      type: debtType,
      person_name: personName,
      amount: parseFloat(amount) || 0,
      date_given: dateGiven,
      due_date: dueDate || null,
      notes: notes || null,
      status: formStatus,
      walletId: formStatus === 'repaid' ? formWalletId : null
    };

    try {
      if (editingDebt) {
        await updateDebt(editingDebt.id, data);
      } else {
        await addDebt(data);
      }
      handleCloseFormModal();
    } catch (err) {
      alert(err.message || 'Error saving debt details');
    }
  };

  const handleOpenDeleteModal = (id) => {
    setDeletingDebtId(id);
    setIsDeleteModalOpen(true);
  };

  const handleCloseDeleteModal = () => {
    setIsDeleteModalOpen(false);
    setDeletingDebtId(null);
  };

  const handleConfirmDelete = async () => {
    if (!deletingDebtId) return;
    try {
      await deleteDebt(deletingDebtId);
      handleCloseDeleteModal();
    } catch (err) {
      alert(err.message || 'Error deleting debt entry');
    }
  };

  const handleOpenRepayModal = (debt) => {
    setRepayDebtItem(debt);
    setAdjustBalance(true);
    if (walletAssets.length > 0) {
      setSelectedAssetId(walletAssets[0].id);
    } else {
      setSelectedAssetId('');
    }
    setIsRepayModalOpen(true);
  };

  const handleCloseRepayModal = () => {
    setIsRepayModalOpen(false);
    setRepayDebtItem(null);
    setSelectedAssetId('');
    setAdjustBalance(true);
  };

  const handleRepaySubmit = async (e) => {
    e.preventDefault();
    if (adjustBalance && !selectedAssetId) {
      alert("Please select a wallet/asset first.");
      return;
    }
    try {
      await repayDebt(repayDebtItem.id, selectedAssetId, adjustBalance);
      handleCloseRepayModal();
    } catch (err) {
      alert(err.message || 'Error marking repayment');
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500 relative">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-bold tracking-tight">Debts & Loans</h1>
          <p className="text-muted-foreground">Track receivables lended to friends and payables borrowed from lenders.</p>
        </div>
        <Button
          onClick={() => handleOpenFormModal()}
          className="bg-primary hover:bg-primary/90 text-primary-foreground shadow-[0_0_20px_rgba(139,92,246,0.3)]"
        >
          <Plus className="w-4 h-4 mr-2" />
          Add Entry
        </Button>
      </div>

      {/* Grid of Dashboard Totals */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="bg-card/50 backdrop-blur-xl border border-success/20 shadow-[0_0_20px_rgba(16,185,129,0.05)] relative overflow-hidden group">
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-success/20 to-transparent" />
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-widest">Total Receivable</CardTitle>
            <div className="p-2 bg-success/10 rounded-lg shadow-[0_0_15px_rgba(16,185,129,0.1)]">
              <ArrowDownLeft className="h-5 w-5 text-success" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-black text-success tracking-tight drop-shadow-[0_0_12px_rgba(16,185,129,0.2)]">
              {formatCurrency(totalReceivable)}
            </div>
            <p className="text-xs text-muted-foreground mt-2">Money lended to others (receivables)</p>
          </CardContent>
        </Card>

        <Card className="bg-card/50 backdrop-blur-xl border border-destructive/20 shadow-[0_0_20px_rgba(244,63,94,0.05)] relative overflow-hidden group">
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-destructive/20 to-transparent" />
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-widest">Total Payable</CardTitle>
            <div className="p-2 bg-destructive/10 rounded-lg shadow-[0_0_15px_rgba(244,63,94,0.1)]">
              <ArrowUpRight className="h-5 w-5 text-destructive" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-black text-destructive tracking-tight drop-shadow-[0_0_12px_rgba(244,63,94,0.2)]">
              {formatCurrency(totalPayable)}
            </div>
            <p className="text-xs text-muted-foreground mt-2">Money borrowed from others (payables)</p>
          </CardContent>
        </Card>

        <Card className={`bg-card/50 backdrop-blur-xl border relative overflow-hidden group transition-all duration-500 ${
          netPosition >= 0 ? 'border-primary/20 shadow-[0_0_20px_rgba(139,92,246,0.05)]' : 'border-amber-500/20 shadow-[0_0_20px_rgba(245,158,11,0.05)]'
        }`}>
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/20 to-transparent" />
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-widest">Net Position</CardTitle>
            <div className={`p-2 rounded-lg shadow-[0_0_15px_rgba(139,92,246,0.1)] ${netPosition >= 0 ? 'bg-primary/10' : 'bg-amber-500/10'}`}>
              <Scale className={`h-5 w-5 ${netPosition >= 0 ? 'text-primary' : 'text-amber-500'}`} />
            </div>
          </CardHeader>
          <CardContent>
            <div className={`text-3xl font-black tracking-tight transition-colors ${
              netPosition >= 0
                ? 'text-primary drop-shadow-[0_0_12px_rgba(139,92,246,0.2)]'
                : 'text-amber-500 drop-shadow-[0_0_12px_rgba(245,158,11,0.2)]'
            }`}>
              {netPosition >= 0 ? '+' : ''}{formatCurrency(netPosition)}
            </div>
            <p className="text-xs text-muted-foreground mt-2">Receivable minus Payable</p>
          </CardContent>
        </Card>
      </div>

      {/* Analytics Rows */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-card/30 border-border/40 p-4 flex flex-col justify-center">
          <p className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">Outstanding Amount</p>
          <p className="text-xl font-bold text-white mt-1">{formatCurrency(metrics.outstandingAmount)}</p>
        </Card>
        <Card className="bg-card/30 border-border/40 p-4 flex flex-col justify-center">
          <p className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">Settled This Month</p>
          <p className="text-xl font-bold text-success mt-1">{formatCurrency(metrics.settledThisMonth)}</p>
        </Card>
        <Card className="bg-card/30 border-border/40 p-4 flex flex-col justify-center">
          <p className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">Overdue Debts</p>
          <p className="text-xl font-bold text-red-400 mt-1">{formatCurrency(metrics.overdueDebts)}</p>
        </Card>
        <Card className="bg-card/30 border-border/40 p-4 flex flex-col justify-center">
          <p className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">Overdue Loans</p>
          <p className="text-xl font-bold text-amber-500 mt-1">{formatCurrency(metrics.overdueLoans)}</p>
        </Card>
      </div>

      {/* Charts section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Trend Chart */}
        <Card className="bg-card/40 backdrop-blur-md border border-border/40">
          <CardHeader>
            <CardTitle className="text-sm font-bold flex items-center gap-2 text-muted-foreground uppercase tracking-wider">
              <Sparkles className="w-4 h-4 text-primary" />
              Lending & Borrowing Trends (Last 6 Months)
            </CardTitle>
          </CardHeader>
          <CardContent className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trendChartData} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" opacity={0.12} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} tickFormatter={(v) => formatCurrency(v)} />
                <Tooltip
                  contentStyle={{ backgroundColor: 'var(--card)', borderColor: 'var(--border)', borderRadius: '12px', color: 'var(--foreground)' }}
                  formatter={(value) => [formatCurrency(value)]}
                />
                <Legend verticalAlign="top" align="right" wrapperStyle={{ fontSize: 11, paddingBottom: 12 }} />
                <Bar dataKey="receivable" name="Lended (Receivables)" fill="#10b981" radius={[4, 4, 0, 0]} opacity={0.8} />
                <Bar dataKey="payable" name="Borrowed (Payables)" fill="#f43f5e" radius={[4, 4, 0, 0]} opacity={0.8} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Settlement History Chart */}
        <Card className="bg-card/40 backdrop-blur-md border border-border/40">
          <CardHeader>
            <CardTitle className="text-sm font-bold flex items-center gap-2 text-muted-foreground uppercase tracking-wider">
              <History className="w-4 h-4 text-success" />
              Settlement History (Monthly Settlements)
            </CardTitle>
          </CardHeader>
          <CardContent className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={settlementChartData} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorSettled" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.4}/>
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.01}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" opacity={0.12} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} tickFormatter={(v) => formatCurrency(v)} />
                <Tooltip
                  contentStyle={{ backgroundColor: 'var(--card)', borderColor: 'var(--border)', borderRadius: '12px', color: 'var(--foreground)' }}
                  formatter={(value) => [formatCurrency(value)]}
                />
                <Legend verticalAlign="top" align="right" wrapperStyle={{ fontSize: 11, paddingBottom: 12 }} />
                <Area type="monotone" dataKey="totalSettled" name="Total Settled Flow" stroke="#10b981" strokeWidth={2.5} fillOpacity={1} fill="url(#colorSettled)" />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Main Tabbed List Area */}
      <div className="space-y-6">
        {/* Tab switcher & Search & Filter panel */}
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 border-b border-border/50 pb-4">
          <div className="flex bg-slate-900/60 p-1 rounded-xl border border-white/5">
            <button
              onClick={() => { setActiveTab('receivable'); setStatusFilter('all'); }}
              className={`px-6 py-2 rounded-lg text-sm font-bold transition-all ${
                activeTab === 'receivable'
                  ? 'bg-primary text-white shadow-[0_0_15px_rgba(139,92,246,0.3)]'
                  : 'text-muted-foreground hover:text-white'
              }`}
            >
              Money I Gave (Receivables)
            </button>
            <button
              onClick={() => { setActiveTab('payable'); setStatusFilter('all'); }}
              className={`px-6 py-2 rounded-lg text-sm font-bold transition-all ${
                activeTab === 'payable'
                  ? 'bg-primary text-white shadow-[0_0_15px_rgba(139,92,246,0.3)]'
                  : 'text-muted-foreground hover:text-white'
              }`}
            >
              Money I Took (Payables)
            </button>
          </div>

          {/* Filters Row */}
          <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
            {/* Search Input */}
            <div className="relative flex-1 sm:flex-initial">
              <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search person..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 pr-4 py-2 w-full sm:w-48 bg-slate-900/50 border border-white/10 rounded-xl text-sm placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all text-white"
              />
            </div>

            {/* Status Filter */}
            <div className="relative">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="pl-3 pr-8 py-2 bg-slate-900/50 border border-white/10 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all text-white appearance-none cursor-pointer"
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="repaid">Repaid</option>
              </select>
              <Filter className="absolute right-3 top-3 w-3 h-3 text-muted-foreground pointer-events-none" />
            </div>

            {/* Due Date Status Filter */}
            <div className="relative">
              <select
                value={dueDateFilter}
                onChange={(e) => setDueDateFilter(e.target.value)}
                className="pl-3 pr-8 py-2 bg-slate-900/50 border border-white/10 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all text-white appearance-none cursor-pointer"
              >
                <option value="all">All Due Dates</option>
                <option value="overdue">Overdue Only</option>
                <option value="due_soon">Due Soon (7 Days)</option>
                <option value="no_due">No Due Date</option>
              </select>
              <Calendar className="absolute right-3 top-3 w-3 h-3 text-muted-foreground pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Debts List Cards Grid */}
        {filteredDebts.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-center border border-dashed border-border/50 rounded-2xl bg-card/10">
            <AlertCircle className="w-12 h-12 text-muted-foreground mb-4 opacity-50" />
            <p className="text-muted-foreground font-medium">No matching records found.</p>
            <p className="text-xs text-muted-foreground mt-1">Try resetting filters or add a new entry to get started.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredDebts.map((item) => {
              const isRepaid = item.status === 'repaid';
              const amt = parseFloat(item.amount) || 0;
              const hasDueDate = !!item.due_date;
              const dDate = hasDueDate ? startOfDay(parseTransactionDate(item.due_date)) : null;
              const isOverdue = !isRepaid && hasDueDate && isBefore(dDate, today);
              const isDueSoon = !isRepaid && hasDueDate && (isAfter(dDate, today) || dDate.getTime() === today.getTime()) && isBefore(dDate, addDays(today, 7));

              return (
                <Card key={item.id} className={`relative group transition-all duration-300 ${
                  isRepaid
                    ? 'border-white/5 opacity-80'
                    : isOverdue
                      ? 'border-red-500/30 hover:border-red-500/50 hover:shadow-[0_8px_30px_rgba(244,63,94,0.12)]'
                      : isDueSoon
                        ? 'border-amber-500/30 hover:border-amber-500/50 hover:shadow-[0_8px_30px_rgba(245,158,11,0.12)]'
                        : 'hover:border-primary/40 hover:shadow-[0_8px_30px_rgba(139,92,246,0.12)]'
                }`}>
                  {/* Action row visible on card group hover */}
                  <div className="absolute top-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex space-x-2 z-10">
                    <button
                      onClick={() => handleOpenFormModal(item)}
                      className="p-1.5 rounded-md bg-slate-800/80 hover:bg-primary/80 text-gray-300 hover:text-white transition-colors border border-white/10"
                      title="Edit Entry"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleOpenDeleteModal(item.id)}
                      className="p-1.5 rounded-md bg-slate-800/80 hover:bg-destructive/80 text-gray-300 hover:text-white transition-colors border border-white/10"
                      title="Delete Entry"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <CardContent className="p-6 flex flex-col h-full justify-between gap-4">
                    <div className="space-y-3">
                      {/* Top Badges & status */}
                      <div className="flex items-center justify-between">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          isRepaid
                            ? 'bg-success/10 text-success border border-success/20'
                            : 'bg-amber-400/10 text-amber-400 border border-amber-400/20'
                        }`}>
                          {isRepaid ? <CheckCircle className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                          {isRepaid ? 'Repaid' : 'Pending'}
                        </span>

                        {!isRepaid && isOverdue && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-500/10 text-red-400 border border-red-500/20 animate-pulse">
                            <AlertCircle className="w-3 h-3" />
                            Overdue
                          </span>
                        )}
                        {!isRepaid && isDueSoon && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/10 text-amber-500 border border-amber-500/20">
                            <AlertCircle className="w-3 h-3" />
                            Due Soon
                          </span>
                        )}
                      </div>

                      {/* Content Body */}
                      <div className="space-y-1">
                        <h4 className="text-lg font-bold text-white tracking-tight">{item.person_name}</h4>
                        <div className="text-2xl font-black mt-1 text-slate-100">{formatCurrency(amt)}</div>
                      </div>

                      {/* Dates */}
                      <div className="space-y-1 text-xs text-muted-foreground pt-1">
                        <div className="flex justify-between">
                          <span>{activeTab === 'receivable' ? 'Date Given' : 'Date Borrowed'}:</span>
                          <span className="font-semibold text-slate-300">
                            {format(parseTransactionDate(item.date_given), 'MMM dd, yyyy')}
                          </span>
                        </div>
                        {hasDueDate && (
                          <div className="flex justify-between">
                            <span>Due Date:</span>
                            <span className={`font-semibold ${
                              isOverdue ? 'text-red-400 font-black' : 'text-slate-300'
                            }`}>
                              {format(parseTransactionDate(item.due_date), 'MMM dd, yyyy')}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Notes */}
                      {item.notes && (
                        <p className="text-xs text-muted-foreground bg-slate-900/30 p-2.5 rounded-lg border border-white/5 mt-2 line-clamp-2">
                          {item.notes}
                        </p>
                      )}
                    </div>

                    {/* Footer action button or settled display */}
                    <div className="pt-2 border-t border-white/5 mt-auto">
                      {isRepaid ? (
                        <div className="space-y-3">
                          <div className="space-y-1.5 text-xs bg-slate-900/40 p-2.5 rounded-lg border border-success/15 mt-2">
                            <div className="flex justify-between text-success">
                              <span className="font-semibold flex items-center gap-1"><Check className="w-3.5 h-3.5" /> Status:</span>
                              <span className="font-bold">Repaid</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Settled On:</span>
                              <span className="font-semibold text-slate-300">
                                {item.repaid_at ? format(parseTransactionDate(item.repaid_at), 'dd MMM yyyy, HH:mm') : '—'}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Settled Via:</span>
                              <span className="font-semibold text-slate-300">
                                {item.walletId ? (assetMap[item.walletId] || 'Wallet Asset') : 'Direct Settlement (No balance update)'}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Amount:</span>
                              <span className="font-semibold text-slate-300">
                                {formatCurrency(amt)}
                              </span>
                            </div>
                          </div>
                          <Button
                            onClick={async () => {
                              if (window.confirm("Undo repayment settlement? This will reverse the asset balance update.")) {
                                try {
                                  await undoRepayDebt(item.id);
                                } catch (err) {
                                  alert(err.message || 'Error undoing repayment');
                                }
                              }
                            }}
                            className="w-full bg-slate-800 border border-white/10 text-slate-300 hover:bg-slate-700 hover:text-white transition-all font-bold text-xs gap-1.5 py-2.5"
                          >
                            <Clock className="w-3.5 h-3.5" />
                            Undo Settlement
                          </Button>
                        </div>
                      ) : (
                        <Button
                          onClick={() => handleOpenRepayModal(item)}
                          className="w-full bg-success/20 border border-success/30 text-success hover:bg-success hover:text-white hover:shadow-[0_0_15px_rgba(16,185,129,0.3)] transition-all font-bold text-xs gap-1.5 py-2.5"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Mark as Repaid
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Debt Entry Modal */}
      <Modal
        isOpen={isFormModalOpen}
        onClose={handleCloseFormModal}
        title={editingDebt ? 'Edit Debt/Loan Entry' : 'Add New Debt/Loan Entry'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-300 block">Entry Type</label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setDebtType('receivable')}
                className={`py-2 rounded-xl text-xs font-bold border transition-all ${
                  debtType === 'receivable'
                    ? 'bg-success/10 text-success border-success/30 shadow-[0_0_10px_rgba(16,185,129,0.15)]'
                    : 'bg-slate-800/30 border-white/10 text-muted-foreground'
                }`}
              >
                Money I Gave (Receivable)
              </button>
              <button
                type="button"
                onClick={() => setDebtType('payable')}
                className={`py-2 rounded-xl text-xs font-bold border transition-all ${
                  debtType === 'payable'
                    ? 'bg-destructive/10 text-destructive border-destructive/30 shadow-[0_0_10px_rgba(244,63,94,0.15)]'
                    : 'bg-slate-800/30 border-white/10 text-muted-foreground'
                }`}
              >
                Money I Took (Payable)
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-300 block">Person Name</label>
            <input
              type="text"
              required
              value={personName}
              onChange={(e) => setPersonName(e.target.value)}
              className="w-full bg-slate-800/50 border border-white/10 rounded-xl px-4 py-2.5 text-white placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all text-sm"
              placeholder="e.g. John Doe"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-300 block">Amount (INR)</label>
              <input
                type="number"
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full bg-slate-800/50 border border-white/10 rounded-xl px-4 py-2.5 text-white placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all text-sm"
                placeholder="0.00"
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-300 block">Date Given/Borrowed</label>
              <input
                type="date"
                required
                value={dateGiven}
                onChange={(e) => setDateGiven(e.target.value)}
                className="w-full bg-slate-800/50 border border-white/10 rounded-xl px-4 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all text-sm"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-300 block">Due Date (Optional)</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full bg-slate-800/50 border border-white/10 rounded-xl px-4 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all text-sm"
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-300 block">Notes (Optional)</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows="3"
              className="w-full bg-slate-800/50 border border-white/10 rounded-xl px-4 py-2.5 text-white placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all text-sm resize-none"
              placeholder="Add extra context..."
            />
          </div>

          {/* Edit status support */}
          {editingDebt && (
            <div className="space-y-2 border-t border-white/5 pt-4">
              <label className="text-sm font-medium text-gray-300 block">Settlement Status</label>
              <select
                value={formStatus}
                onChange={(e) => {
                  setFormStatus(e.target.value);
                  if (e.target.value === 'repaid' && !formWalletId && walletAssets.length > 0) {
                    setFormWalletId(walletAssets[0].id);
                  }
                }}
                className="w-full bg-slate-800/50 border border-white/10 rounded-xl px-4 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all text-sm cursor-pointer"
              >
                <option value="pending">Pending</option>
                <option value="repaid">Repaid</option>
              </select>
            </div>
          )}

          {/* Select settlement wallet if status is repaid and was previously pending */}
          {formStatus === 'repaid' && (!editingDebt || editingDebt.status === 'pending') && (
            <div className="space-y-2 animate-in slide-in-from-top-2 duration-200">
              <label className="text-sm font-medium text-gray-300 block">Select Asset/Wallet to update balance</label>
              {walletAssets.length === 0 ? (
                <div className="text-destructive text-xs border border-destructive/20 bg-destructive/10 p-3 rounded-lg">
                  Please create a Wallet / Asset in the "My Wallet" module before marking debts as repaid.
                </div>
              ) : (
                <select
                  required
                  value={formWalletId}
                  onChange={(e) => setFormWalletId(e.target.value)}
                  className="w-full bg-slate-800/50 border border-white/10 rounded-xl px-4 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all text-sm cursor-pointer"
                >
                  <option value="" disabled>-- Select Asset --</option>
                  {walletAssets.map((asset) => (
                    <option key={asset.id} value={asset.id}>
                      {asset.name} ({formatCurrency(asset.balance)})
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          <div className="pt-4 flex justify-end space-x-3 border-t border-white/5">
            <Button type="button" variant="ghost" onClick={handleCloseFormModal}>
              Cancel
            </Button>
            <Button type="submit" className="bg-primary hover:bg-primary/90 text-white font-bold px-6">
              {editingDebt ? 'Save Changes' : 'Create Entry'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Repay Confirmation & Wallet Selector Modal */}
      <Modal
        isOpen={isRepayModalOpen}
        onClose={handleCloseRepayModal}
        title={repayDebtItem && repayDebtItem.type === 'receivable'
          ? "Where was the repayment received?"
          : "From which asset was the payment made?"}
      >
        {repayDebtItem && (
          <form onSubmit={handleRepaySubmit} className="space-y-4">
            <div className="p-4 rounded-xl bg-slate-900/60 border border-white/5 space-y-1.5">
              <p className="text-xs text-muted-foreground uppercase font-semibold">Repaying Settlement for</p>
              <h4 className="text-lg font-bold text-white">{repayDebtItem.person_name}</h4>
              <p className="text-2xl font-black text-slate-100">{formatCurrency(parseFloat(repayDebtItem.amount))}</p>
              <p className="text-xs text-muted-foreground mt-1">
                {repayDebtItem.type === 'receivable'
                  ? "This will credit lended money back into your selected asset balance."
                  : "This will debit borrowed money from your selected asset balance."}
              </p>
            </div>

            <div className="flex items-center gap-2.5 py-1">
              <input
                type="checkbox"
                id="adjustBalanceCheckbox"
                checked={adjustBalance}
                onChange={(e) => setAdjustBalance(e.target.checked)}
                className="w-4 h-4 rounded border-white/10 text-primary focus:ring-primary/20 bg-slate-800/50 cursor-pointer"
              />
              <label htmlFor="adjustBalanceCheckbox" className="text-sm font-medium text-gray-300 cursor-pointer select-none">
                {repayDebtItem.type === 'receivable'
                  ? "Credit repayment back into my wallet / asset balance?"
                  : "Debit repayment from my wallet / asset balance?"}
              </label>
            </div>

            {adjustBalance && (
              <div className="space-y-2 animate-in fade-in slide-in-from-top-1 duration-200">
                <label className="text-sm font-medium text-gray-300 block">
                  {repayDebtItem.type === 'receivable'
                    ? "Select asset / wallet to receive repayment"
                    : "Select asset / wallet to pay from"}
                </label>
                {walletAssets.length === 0 ? (
                  <div className="text-destructive text-sm border border-destructive/20 bg-destructive/10 p-3 rounded-lg">
                    Please create a Wallet / Asset in the "My Wallet" module before marking debts as repaid.
                  </div>
                ) : (
                  <select
                    required
                    value={selectedAssetId}
                    onChange={(e) => setSelectedAssetId(e.target.value)}
                    className="w-full bg-slate-800/50 border border-white/10 rounded-xl px-4 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all text-sm appearance-none cursor-pointer"
                  >
                    {walletAssets.map((asset) => (
                      <option key={asset.id} value={asset.id}>
                        {asset.name} ({formatCurrency(asset.balance)})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            <div className="pt-4 flex justify-end space-x-3 border-t border-white/5">
              <Button type="button" variant="ghost" onClick={handleCloseRepayModal}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={adjustBalance && !selectedAssetId}
                className="bg-success hover:bg-success/90 text-white font-bold px-6 shadow-[0_0_15px_rgba(16,185,129,0.3)]"
              >
                Confirm Settlement
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Custom Delete Confirmation Modal */}
      <Modal
        isOpen={isDeleteModalOpen}
        onClose={handleCloseDeleteModal}
        title="Delete Entry"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-300">
            Are you sure you want to permanently delete this debt/loan entry? This action cannot be undone.
          </p>
          <div className="pt-4 flex justify-end space-x-3 border-t border-white/5">
            <Button variant="ghost" onClick={handleCloseDeleteModal}>
              Cancel
            </Button>
            <Button
              onClick={handleConfirmDelete}
              className="bg-destructive hover:bg-destructive/90 text-white font-bold px-6 shadow-[0_0_15px_rgba(244,63,94,0.3)]"
            >
              Confirm Delete
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
